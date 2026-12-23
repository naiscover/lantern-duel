// Cloudflare Worker. One Lobby object holds the queue, players and leaderboard; each match gets its own Duel object.
import { DurableObject } from "cloudflare:workers";
import { createRoom } from "./room.js";
import { pair, stake, guestName, START } from "./matchmaking.js";
import { checkName } from "./names.js";

const SEASON = "season-1"; // a new name starts a new leaderboard with new players
const read = (data) => { if (typeof data !== "string" || data.length > 500) return {}; try { const v = JSON.parse(data); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
const say = (ws, msg) => { try { ws.send(JSON.stringify(msg)); } catch { /* already gone */ } };
const hash = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin"), ok = !origin || env.ORIGINS.split(",").includes(origin), { pathname } = new URL(req.url);
    if (!ok) return new Response("Origin not allowed", { status: 403 });
    if (!(await env.LIMIT.limit({ key: req.headers.get("CF-Connecting-IP") ?? "local" })).success) return new Response("Too many requests", { status: 429 });
    const lobby = env.LOBBY.getByName(SEASON), room = pathname.match(/^\/duel\/([0-9a-f-]{36})$/)?.[1];
    const cors = { "Access-Control-Allow-Origin": origin ?? "*", Vary: "Origin" };
    if (pathname === "/leaderboard" && req.method === "GET") return Response.json(await lobby.board(), { headers: { ...cors, "Cache-Control": "no-cache" } });
    if (pathname === "/name" && req.method === "POST") { const r = await lobby.rename(read(await req.text())); return Response.json(r, { status: r.error ? 400 : 200, headers: cors }); }
    if (pathname !== "/queue" && !room) return new Response("Not found", { status: 404 });
    if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected a WebSocket", { status: 426 });
    return (room ? env.DUELS.getByName(room) : lobby).fetch(req);
  },
};

export class Lobby extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, secret TEXT NOT NULL, name TEXT NOT NULL, rating INTEGER NOT NULL, wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS by_rating ON players(rating DESC);
      CREATE INDEX IF NOT EXISTS by_name ON players(name COLLATE NOCASE);
      CREATE TABLE IF NOT EXISTS results(room TEXT PRIMARY KEY, winner TEXT NOT NULL, loser TEXT NOT NULL, points INTEGER NOT NULL, at INTEGER NOT NULL);`);
  }
  // Hibernating sockets: people can wait in the queue while this object sleeps. Their place lives in the attachment.
  fetch() { const [client, server] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(server); return new Response(null, { status: 101, webSocket: client }); }
  async webSocketMessage(ws, data) {
    const msg = read(data); if (msg.type !== "queue" || ws.deserializeAttachment()) return;
    ws.serializeAttachment({ id: null }); // one request per socket, even while the lines below wait
    const { player, secret } = await this.player(msg.id, msg.secret);
    for (const old of this.ctx.getWebSockets()) if (old !== ws && old.deserializeAttachment()?.id === player.id) { old.serializeAttachment({ id: null }); say(old, { type: "elsewhere" }); old.close(1000); }
    ws.serializeAttachment({ id: player.id, name: player.name, rating: player.rating, since: Date.now() / 1000 });
    say(ws, { type: "queued", player, secret }); await this.match();
  }
  webSocketClose() {}
  webSocketError() {}
  alarm() { return this.match(); }

  async player(id, secret) {
    if (typeof id === "string" && typeof secret === "string") {
      const [row] = this.sql.exec("SELECT id, name, rating, wins + losses AS games FROM players WHERE id = ? AND secret = ?", id, await hash(secret)); if (row) return { player: row, secret };
    }
    const player = { id: crypto.randomUUID(), name: guestName(), rating: START, games: 0 }; secret = crypto.randomUUID();
    this.sql.exec("INSERT INTO players(id, secret, name, rating) VALUES(?, ?, ?, ?)", player.id, await hash(secret), player.name, player.rating);
    return { player, secret };
  }
  /** Only the holder of the secret can rename a player, and only once they have finished a duel. */
  async rename({ id, secret, name: wanted }) {
    if (typeof id !== "string" || typeof secret !== "string") return { error: "Play a duel first." };
    const { name, error } = checkName(wanted); if (error) return { error };
    const key = await hash(secret), [me] = this.sql.exec("SELECT wins + losses AS games FROM players WHERE id = ? AND secret = ?", id, key);
    if (!me?.games) return { error: "Play a duel first." };
    const [taken] = this.sql.exec("SELECT 1 FROM players WHERE name = ? COLLATE NOCASE AND id <> ?", name, id); if (taken) return { error: "Someone already has that name." };
    this.sql.exec("UPDATE players SET name = ? WHERE id = ?", name, id); return { name };
  }
  async match() {
    const queue = this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN).map((ws) => ({ ws, ...ws.deserializeAttachment() })).filter((p) => p.id);
    const { pairs, again } = pair(queue, Date.now() / 1000);
    pairs.flat().forEach((p) => p.ws.serializeAttachment({ id: null })); // taken, before anything can interleave
    if (again) await this.ctx.storage.setAlarm(again * 1000);
    await Promise.all(pairs.map(async (two) => {
      const room = crypto.randomUUID(), seats = two.map(({ id, name, rating }) => ({ id, name, rating, ticket: crypto.randomUUID() }));
      if (Math.random() < 0.5) { seats.reverse(); two.reverse(); }
      try { await this.env.DUELS.getByName(room).setup(room, seats); two.forEach((p, i) => say(p.ws, { type: "matched", room, ticket: seats[i].ticket })); }
      catch (e) { console.error("setup failed", e); two.forEach((p) => say(p.ws, { type: "error" })); }
      two.forEach((p) => p.ws.close(1000));
    }));
  }
  /** Called once per finished duel. Safe to repeat: a room only ever counts once. */
  report(room, winner, loser) {
    return this.ctx.storage.transactionSync(() => {
      const rating = (id) => this.sql.exec("SELECT rating FROM players WHERE id = ?", id).one().rating;
      const [done] = this.sql.exec("SELECT points FROM results WHERE room = ?", room); if (done) return { points: done.points, winner: rating(winner), loser: rating(loser) };
      const points = stake(rating(winner), rating(loser));
      this.sql.exec("INSERT INTO results VALUES(?, ?, ?, ?, ?)", room, winner, loser, points, Date.now());
      this.sql.exec("UPDATE players SET rating = rating + ?, wins = wins + 1 WHERE id = ?", points, winner);
      this.sql.exec("UPDATE players SET rating = rating - ?, losses = losses + 1 WHERE id = ?", points, loser);
      return { points, winner: rating(winner), loser: rating(loser) };
    });
  }
  board() { return this.sql.exec("SELECT id, name, rating, wins, losses FROM players WHERE wins + losses > 0 ORDER BY rating DESC, wins DESC, id LIMIT 8").toArray(); }
}

export class Duel extends DurableObject {
  seats = null; room = null; sockets = [null, null];
  setup(id, seats) {
    this.seats = seats;
    this.room = createRoom({
      now: () => Date.now() / 1000, later: (fn, secs) => { const t = setTimeout(fn, secs * 1000); return () => clearTimeout(t); },
      send: (i, msg) => { if (this.sockets[i]) say(this.sockets[i], msg.type === "start" ? { ...msg, players: seats.map(({ id, name, rating }) => ({ id, name, rating })) } : msg); },
      finish: ({ winner, reason }) => this.finish(id, winner, reason).catch((e) => console.error("finish failed", e)),
    });
  }
  async finish(id, winner, reason) {
    let score = null;
    if (winner !== null) try { score = await this.env.LOBBY.getByName(SEASON).report(id, this.seats[winner].id, this.seats[1 - winner].id); } catch (e) { console.error("report failed", e); }
    this.sockets.forEach((ws, i) => { if (!ws) return; say(ws, { type: "result", winner, reason, points: score && (i === winner ? score.points : -score.points), rating: score && (i === winner ? score.winner : score.loser) }); ws.close(1000); });
    this.sockets = [null, null]; this.room = null;
  }
  // These sockets stay awake on purpose: a match is short and always has a timer running.
  fetch() {
    const [client, ws] = Object.values(new WebSocketPair()); ws.accept(); let side = -1, count = 0;
    const late = setTimeout(() => { if (side < 0) ws.close(1000); }, 5000);
    ws.addEventListener("message", ({ data }) => {
      if (++count > 400) return ws.close(1008);
      const msg = read(data);
      if (side < 0) {
        if (msg.type !== "join") return;
        side = this.room ? this.seats.findIndex((s) => s.ticket === msg.ticket) : -1; clearTimeout(late);
        if (side < 0) { say(ws, { type: "gone" }); return ws.close(1000); }
        const old = this.sockets[side]; this.sockets[side] = ws; old?.close(1000); this.room.join(side); return;
      }
      if (this.sockets[side] !== ws || !this.room) return;
      if (msg.type === "pick") this.room.pick(side, msg.n, msg.move);
      if (msg.type === "leave") this.room.leave(side);
    });
    const gone = () => { clearTimeout(late); if (side >= 0 && this.sockets[side] === ws) { this.sockets[side] = null; this.room?.drop(side); } };
    ws.addEventListener("close", gone); ws.addEventListener("error", gone);
    return new Response(null, { status: 101, webSocket: client });
  }
}
