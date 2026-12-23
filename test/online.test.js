import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, NET } from "../server/room.js";
import { pair, stake, reach, guestName } from "../server/matchmaking.js";
import { createReplica } from "../src/replica.js";
import { MOVES, RULES } from "../src/engine.js";

/** A server room and two browsers on a fake clock. lag: one-way delay per side. choose(side, n) gives [move, seconds into the turn]. */
function play({ lag = [0.05, 0.05], choose, fps = [60, 60], secs = 400, script = () => {} }) {
  let now = 0, id = 0; const jobs = new Map(), log = [[], []], events = [[], []]; let result = null;
  const later = (fn, s) => { const k = ++id; jobs.set(k, { at: now + s, fn }); return () => jobs.delete(k); };
  const clients = [0, 1].map((side) => ({ side, on: true, net: null, wait: 0, acc: 0, at: 0, key: -1 }));
  const room = createRoom({ now: () => now, later, finish: (r) => { result = { ...r, at: now }; }, send(side, msg) {
    const text = JSON.stringify(msg); log[side].push({ at: now, ...JSON.parse(text) });
    later(() => { const c = clients[side], got = JSON.parse(text); if (!c.on) return; if (got.type === "start") { c.net = createReplica(side, got.m); c.wait = got.lead; } else if (c.net) events[side].push(...c.net.apply(got)); }, lag[side]);
  } });
  const send = (side, msg) => later(() => room.pick(side, msg.n, msg.move), lag[side]);
  room.join(0); room.join(1); const api = { room, clients, log, send, later };
  for (; now < secs && !result; now += 1 / 240) {
    for (const [k, j] of [...jobs].sort((a, b) => a[1].at - b[1].at)) if (j.at <= now && jobs.delete(k)) j.fn();
    script(api, now);
    clients.forEach((c) => {
      if (!c.on || !c.net) return; c.acc += 1 / 240; if (c.acc < 1 / fps[c.side]) return; let dt = Math.min(0.1, c.acc); c.acc = 0;
      if (c.wait > 0) { c.wait -= dt; return; }
      for (; dt > 1e-6; dt -= 1 / 60) events[c.side].push(...c.net.step(Math.min(dt, 1 / 60)));
      const m = c.net.match, n = m.history[0].length; if (m.phase !== "pick") return;
      const [move, at] = choose(c.side, n) ?? []; if (move && m.t >= at) { const out = c.net.pick(move); if (out) send(c.side, out); }
    });
  }
  for (let i = 0; i < 2; i++) if (clients[i].net && result) events[i].push(...clients[i].net.apply({ type: "result", ...result }));
  return { result, log, events, clients };
}
const mixed = (s, n) => [MOVES[(n * (s ? 2 : 1) + s + (n >> 2)) % 3], 0.3 + ((n * 7 + s * 3) % 10) / 5];

test("a whole match plays out the same on both screens", () => {
  for (const [lag, fps] of [[[0.02, 0.02], [60, 60]], [[0.02, 0.35], [60, 60]], [[0.1, 0.1], [144, 24]], [[0.3, 0.3], [12, 60]]]) {
    const { result, events, clients } = play({ lag, fps, choose: mixed });
    assert.equal(result?.reason, "ko");
    const [a, b] = clients.map((c) => c.net.match); assert.deepEqual(a.f.map((f) => [f.hp, f.wins]), b.f.map((f) => [f.hp, f.wins])); assert.deepEqual(a.history, b.history);
    assert.equal(a.phase, "matchEnd"); assert.equal(a.winner, result.winner);
    const hits = events.map((e) => e.filter((x) => x.type === "hit")); assert.deepEqual(hits[0], hits[1]); assert.ok(hits[0].length >= 6);
  }
});
test("the other pick is never sent before the reveal", () => {
  const { log } = play({ choose: mixed });
  for (const side of [0, 1]) {
    let open = -1; for (const e of log[side]) {
      if (e.type === "pick") { open = e.n; assert.deepEqual(e.m.f.map((f) => f.pick), [null, null]); assert.equal(e.m.history[0].length, e.n); }
      if (e.type === "locked") { assert.equal(e.n, open); assert.deepEqual(Object.keys(e).sort(), ["at", "n", "type", "who"]); }
    }
  }
});
test("bad, late, early and changed picks are ignored", () => {
  const seen = []; let asked = false;
  const { log } = play({ secs: 30, choose: () => null, script({ room, log }, now) {
    room.pick(0, 0, "nonsense"); room.pick(0, 5, "strike"); room.pick(0, "0", "strike"); room.pick(0, 0, null);
    const open = log[0].some((e) => e.type === "pick"); if (!open) room.pick(0, 0, "strike"); // before the timer opens
    if (open && !asked) { asked = true; room.pick(0, 0, "guard"); room.pick(0, 0, "strike"); room.pick(1, 0, "charge"); room.pick(1, 0, "guard"); }
  } });
  log[0].filter((e) => e.type === "reveal").forEach((e) => seen.push(e.picks)); assert.deepEqual(seen[0], ["guard", "charge"]);
});
test("a pick made on the last frame still counts on a slow connection", () => {
  const { log } = play({ lag: [0.15, 0.15], secs: 14, choose: (s) => (s ? ["guard", 0.5] : ["strike", RULES.pick - 0.05]) });
  assert.deepEqual(log[0].find((e) => e.type === "reveal").picks, ["strike", "guard"]);
});
test("someone who stops playing loses, and two of them void the duel", () => {
  assert.deepEqual((({ winner, reason }) => ({ winner, reason }))(play({ choose: (s) => (s ? null : ["guard", 0.5]) }).result), { winner: 0, reason: "idle" });
  assert.equal(play({ choose: () => null }).result.winner, null);
});
test("a stalemate ends as a draw", () => { const { result } = play({ secs: 900, choose: () => ["guard", 0.1] }); assert.deepEqual([result.winner, result.reason], [null, "draw"]); });
test("dropping out and coming back carries on in step", () => {
  let off = 0, back = 0;
  const { result, clients, log } = play({ choose: mixed, script({ room, clients }, now) {
    if (!off && now > 8) { off = now; clients[1].on = false; room.drop(1); } if (off && !back && now > off + 6) { back = now; clients[1].on = true; room.join(1); }
  } });
  assert.equal(result.reason, "ko"); assert.deepEqual(log[0].filter((e) => e.type === "foe").map((e) => e.here), [false, true]);
  assert.deepEqual(clients[0].net.match.f.map((f) => [f.hp, f.wins]), clients[1].net.match.f.map((f) => [f.hp, f.wins]));
});
test("staying away forfeits, leaving forfeits at once, and a no-show voids", () => {
  let off = 0; const r = play({ choose: (s, n) => [MOVES[(n + 1) % 3], 3.5], script({ room, clients }, now) { if (!off && now > 5) { off = now; clients[0].on = false; room.drop(0); } } }).result;
  assert.equal(r.winner, 1); assert.ok(["left", "idle"].includes(r.reason)); assert.ok(r.at - off <= NET.awayFor + 0.1);
  let left = false; const q = play({ choose: mixed, script({ room }, now) { if (!left && now > 6) { left = true; room.leave(1); } } }).result; assert.deepEqual([q.winner, q.reason], [0, "left"]); assert.ok(q.at < 6.1);
  const jobs = []; let end; const room = createRoom({ now: () => 0, send() {}, later: (fn, s) => { jobs.push([fn, s]); return () => {}; }, finish: (x) => { end = x; } });
  room.join(0); assert.equal(jobs[0][1], NET.joinBy); jobs[0][0](); assert.deepEqual(end, { winner: null, reason: "noshow" }); assert.equal(room.join(1), false);
});

const P = (id, rating, since) => ({ id, rating, since }), ids = (r) => r.pairs.map((p) => p.map((x) => x.id).join(""));
test("matchmaking takes the closest rating in reach, longest wait first", () => {
  assert.deepEqual(ids(pair([P("a", 1000, 0), P("b", 1090, 0), P("c", 1010, 0)], 0)), ["ac"]);
  assert.deepEqual(ids(pair([P("a", 1000, 0), P("b", 1500, 0), P("c", 1520, 0), P("d", 1020, 0)], 0)), ["ad", "bc"]);
});
test("far apart ratings wait, then play anyway", () => {
  const q = [P("a", 800, 0), P("b", 1600, 0)]; assert.deepEqual(pair(q, 1), { pairs: [], again: 2 }); assert.deepEqual(ids(pair(q, 10)), ["ab"]); assert.ok(reach(5) > reach(1));
});
test("nobody is matched with themselves or left ticking alone", () => {
  assert.deepEqual(pair([P("a", 1000, 0), P("a", 1000, 0)], 20), { pairs: [], again: null }); assert.equal(pair([P("a", 1000, 0)], 5).again, null); assert.deepEqual(pair([], 0), { pairs: [], again: null });
});
test("ratings: even is 16, an upset is worth more, and a win is always worth something", () => {
  assert.equal(stake(1000, 1000), 16); assert.ok(stake(1000, 1400) > 28); assert.ok(stake(1400, 1000) < 4); assert.equal(stake(3000, 100), 1);
});
test("guest names fit the board", () => { for (let i = 0; i < 200; i++) assert.match(guestName(), /^[A-Z][a-z]+ [A-Z][a-z]+ \d\d$/); });

test("chosen names are tidied, and bad ones are turned away", async () => {
  const { checkName } = await import("../server/names.js");
  for (const [raw, name] of [["  Ivan  ", "Ivan"], ["Fox   Fan", "Fox Fan"], ["x_Vesper-99", "x_Vesper-99"], ["O'Neil Jr.", "O'Neil Jr."], ["Scunthorpe", "Scunthorpe"], ["Cassandra", "Cassandra"], ["ＦＯＸ", "FOX"]]) assert.deepEqual(checkName(raw), { name });
  for (const raw of ["", " ", "a", "a".repeat(17), "12345", "...", "<b>hi</b>", "名前です", "a\u200bb", "😀😀", null, 42, {}, ["ab"], "fuck", "FuCk you", "f u c k", "sh1t", "n1gger", "f.u.c.k"]) assert.ok(checkName(raw).error, `should refuse ${JSON.stringify(raw)}`);
});
