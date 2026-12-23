// The browser's copy of an online duel. It runs the same engine for smooth animation, but never gets ahead of the
// server: it waits at each choice for the server to open it, and at the end of each choice for the reveal.
import { step, RULES } from "./engine.js";
const DT = 1 / 60, NO = [null, null], CATCH_UP = 1.5;
const same = (a, b) => a.round === b.round && a.f.every((f, i) => f.hp === b.f[i].hp && f.meter === b.f[i].meter && f.wins === b.f[i].wins);

export function createReplica(side, start) {
  let match = structuredClone(start), opened = -1, revealed = null, foeLocked = false;
  const turn = () => match.history[0].length;
  const waiting = (dt) => (match.phase === "intro" && match.t + dt >= RULES.intro && opened < turn())
    || (match.phase === "clash" && match.t + dt >= RULES.clash && match.f.every((f) => f.hp > 0) && opened < turn())
    || (match.phase === "pick" && match.t + dt >= RULES.pick);
  function tick(dt) {
    if (match.phase === "pick" && revealed?.n === turn()) {
      const { picks } = revealed; revealed = null; match.f.forEach((f, i) => { f.pick = picks[i]; }); match.t = RULES.pick; // the server's word is final, even over your own late pick
      return step(match, NO, dt);
    }
    if (waiting(dt)) { match.f.forEach((f) => { f.t += dt; }); return []; }
    return step(match, NO, dt);
  }
  /** Play quickly up to a point, or give up if it is too far away. */
  function hurry(done) { const ev = []; for (let s = 0; s < CATCH_UP && !done(); s += DT) ev.push(...tick(DT)); return ev; }
  return {
    get match() { return match; }, get foeLocked() { return foeLocked; }, side, step: tick,
    /** Lock in locally and return what to tell the server, or null if it is not the time. */
    pick(move) {
      const f = match.f[side]; if (!move || f.pick || match.phase !== "pick" || opened !== turn() || revealed) return null;
      f.pick = move; return { type: "pick", n: turn(), move };
    },
    /** Take in a server message. Returns engine events that happened while catching up. */
    apply(msg) {
      if (msg.type === "locked" && msg.n === turn() && msg.who !== side) foeLocked = true;
      if (msg.type === "reveal") revealed = msg;
      if (msg.type === "pick") {
        const again = opened === msg.n; opened = msg.n; foeLocked = msg.locked[1 - side];
        const there = () => match.phase === "pick" && turn() === msg.n, ev = again ? [] : hurry(there), mine = there() ? match.f[side].pick : null;
        revealed = null;
        if (!there() || !same(match, msg.m)) { match = structuredClone(msg.m); if (!ev.some((e) => e.type === "pick")) ev.push({ type: "pick" }); }
        match.t = RULES.pick - msg.left; match.f[side].pick = msg.locked[side] ? mine : null; // a pick lost with the connection can be made again
        return ev;
      }
      if (msg.type === "result" && msg.reason === "ko") return hurry(() => match.phase === "matchEnd");
      return [];
    },
  };
}
