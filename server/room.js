// One online duel. The server owns the match: browsers only send picks, and never learn the other pick early.
// No sockets or real timers in here, so whole matches can be tested in milliseconds.
import { createMatch, step, MOVES, RULES } from "../src/engine.js";
const DT = 1 / 60;
export const NET = { lead: 2.2, grace: 0.4, joinBy: 10, awayFor: 15, missLimit: 3, turnLimit: 80 };

/** io: send(side, msg), later(fn, secs) -> cancel, now() in seconds, finish({ winner, reason }) */
export function createRoom(io) {
  const m = createMatch(), here = [false, false], missed = [0, 0], away = [null, null];
  let state = "waiting", open = false, endsAt = 0, picks = [null, null];
  let cancel = io.later(() => end(null, "noshow"), NET.joinBy);
  const turn = () => m.history[0].length, all = (msg) => { io.send(0, msg); io.send(1, msg); };
  const next = (fn, secs) => { cancel(); cancel = io.later(fn, secs); };

  function end(winner, reason) {
    if (state === "over") return;
    state = "over"; open = false; cancel(); away.forEach((stop) => stop?.()); io.finish({ winner, reason });
  }
  /** Play the engine forward to the next choice and return how long that takes to watch. */
  function run() { let secs = 0; while (m.phase !== "pick" && m.phase !== "matchEnd") { step(m, [null, null], DT); secs += DT; } return secs; }
  const pickMsg = () => ({ type: "pick", n: turn(), left: Math.max(0, endsAt - io.now()), locked: picks.map(Boolean), m });

  function openPick() {
    if (m.phase === "matchEnd") return end(m.winner, "ko");
    if (turn() >= NET.turnLimit) return end(null, "draw");
    open = true; picks = [null, null]; endsAt = io.now() + RULES.pick; all(pickMsg());
    next(reveal, RULES.pick + NET.grace); // grace: a pick made in time may still be on its way
  }
  function reveal() {
    open = false; picks.forEach((p, i) => { missed[i] = p ? 0 : missed[i] + 1; });
    const idle = missed.map((n) => n >= NET.missLimit);
    if (idle[0] || idle[1]) return end(idle[0] && idle[1] ? null : idle[0] ? 1 : 0, "idle");
    all({ type: "reveal", n: turn(), picks });
    m.t = RULES.pick; step(m, picks, DT); next(openPick, run());
  }

  return {
    join(side) {
      if (state === "over") return false;
      here[side] = true; away[side]?.(); away[side] = null;
      if (state === "playing") { io.send(side, { type: "back" }); io.send(1 - side, { type: "foe", here: true }); if (open) io.send(side, pickMsg()); }
      else if (here[0] && here[1]) { state = "playing"; [0, 1].forEach((i) => io.send(i, { type: "start", side: i, lead: NET.lead, m })); next(openPick, NET.lead + run()); }
      return true;
    },
    pick(side, n, move) {
      if (!open || n !== turn() || picks[side] || !MOVES.includes(move)) return;
      picks[side] = move; all({ type: "locked", n, who: side }); if (picks[0] && picks[1]) reveal();
    },
    drop(side) {
      here[side] = false; if (state !== "playing") return;
      io.send(1 - side, { type: "foe", here: false });
      away[side]?.(); away[side] = io.later(() => end(here[1 - side] ? 1 - side : null, "left"), NET.awayFor);
    },
    leave(side) { if (state === "playing") end(1 - side, "left"); else end(null, "noshow"); },
  };
}
