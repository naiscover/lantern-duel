// Sockets for online duels: the queue, the match itself with automatic reconnects, and the leaderboard.
// VITE_DUEL_SERVER is the server's https address. Without one, a published build simply has no online button.
export const SERVER = import.meta.env.VITE_DUEL_SERVER || (import.meta.env.DEV ? "http://127.0.0.1:8787" : "");
const KEY = "lantern-duel-player", ws = (path) => new WebSocket(SERVER.replace(/^http/, "ws") + path);
const read = (e) => { try { return JSON.parse(e.data); } catch { return {}; } };
export const me = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const remember = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private window: a new name next time */ } };
export const finished = (rating) => { const p = me(); remember({ ...p, rating: rating ?? p.rating, games: (p.games ?? 0) + 1 }); };
/** Save a chosen name. Returns an error to show, or null. */
export async function rename(name) {
  const { id, secret } = me();
  try {
    const r = await (await fetch(`${SERVER}/name`, { method: "POST", body: JSON.stringify({ id, secret, name }), signal: AbortSignal.timeout(8000) })).json();
    if (!r.name) return r.error ?? "That didn't save. Try again."; remember({ ...me(), name: r.name, chosen: true }); return null;
  } catch { return "The server isn't answering. Try again soon."; }
}

export async function board() {
  const r = await fetch(`${SERVER}/leaderboard`, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`Leaderboard: ${r.status}`);
  return r.json();
}

/** Wait for an opponent. on: { queued(player), matched({ room, ticket }), failed(message) }. Returns a cancel function. */
export function queue(on) {
  const s = ws("/queue"); let done = false;
  const finish = (fn, arg) => { if (done) return; done = true; clearTimeout(slow); fn(arg); s.close(); };
  const slow = setTimeout(() => finish(on.failed, "The server isn't answering. Try again soon."), 10000);
  s.onopen = () => { const p = me(); s.send(JSON.stringify({ type: "queue", id: p?.id, secret: p?.secret })); };
  s.onmessage = (e) => {
    const m = read(e);
    if (m.type === "queued") { clearTimeout(slow); const was = me(); remember({ ...m.player, secret: m.secret, chosen: was?.id === m.player.id && was.chosen }); if (!done) on.queued(m.player); }
    if (m.type === "matched") finish(on.matched, m);
    if (m.type === "elsewhere") finish(on.failed, "You're looking for a duel in another tab.");
    if (m.type === "error") finish(on.failed, "That duel couldn't start. Try again.");
  };
  s.onclose = s.onerror = () => finish(on.failed, "Lost the connection. Try again.");
  return () => { done = true; clearTimeout(slow); s.close(); };
}

/** One duel. Reconnects by itself for as long as the server would hold the seat. */
export function joinDuel({ room, ticket }, { message, lost }) {
  let s, over = false, since = 0, quiet, retry;
  const stop = () => { over = true; clearTimeout(quiet); clearTimeout(retry); s.close(); };
  const listen = () => { clearTimeout(quiet); quiet = setTimeout(() => dropped(s), 12000); }; // the server is never silent this long
  function dropped(from) {
    if (over || from !== s) return; clearTimeout(quiet); from.onclose = null; from.close(); since ||= Date.now();
    if (Date.now() - since > 15000) { stop(); return message({ type: "gone" }); }
    lost(); retry = setTimeout(open, 800);
  }
  function open() {
    const mine = (s = ws(`/duel/${room}`)); listen();
    mine.onopen = () => mine.send(JSON.stringify({ type: "join", ticket }));
    mine.onmessage = (e) => { if (over || mine !== s) return; since = 0; listen(); const m = read(e); if (m.type === "result" || m.type === "gone") stop(); message(m); };
    mine.onclose = () => dropped(mine);
  }
  open();
  return { send: (msg) => { if (s.readyState === 1) s.send(JSON.stringify(msg)); }, leave() { if (s.readyState === 1) { s.send(JSON.stringify({ type: "leave" })); return true; } stop(); return false; } };
}
