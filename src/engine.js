// Duel rules. Pure logic: no DOM, no timers, so it can be tested and replayed.
// Each turn both fighters pick in secret, then both picks are revealed at once.
// Strike beats Charge, Guard beats Strike, Charge beats Guard.
export const MOVES = ["strike", "guard", "charge"];
export const BEATS = { strike: "charge", guard: "strike", charge: "guard" };
export const RULES = {
  hp: 100, winsNeeded: 2, damage: 25, superMul: 1.6, meterPerCharge: 0.5,
  intro: 1.6, pick: 4, showAt: 3, reveal: 1.9, clash: 1.7, roundEnd: 2.4,
  releaseAt: 0.2, strikeTime: 0.6, travel: 0.35, hurtTime: 0.45, landAt: 0.32,
};

const fighter = () => ({ hp: RULES.hp, meter: 0, wins: 0, act: "idle", t: 0, pick: null });
export const createMatch = () => ({ phase: "intro", t: 0, round: 1, turn: 1, f: [fighter(), fighter()], shots: [], history: [[], []], winner: null, script: [], outcome: null });

/** 0 or 1 for the side that wins the exchange, null when nobody does. */
export function judge(a, b) {
  if (a && BEATS[a] === b) return 0;
  if (b && BEATS[b] === a) return 1;
  if (a === "strike" && !b) return 0;
  if (b === "strike" && !a) return 1;
  return null;
}

const go = (m, phase) => { m.phase = phase; m.t = 0; };
const act = (f, a) => { f.act = a; f.t = 0; };

/** Lay out the exchange as timed cues, so picture and damage always agree. */
function plan(m) {
  const [a, b] = m.f.map((f) => f.pick), win = judge(a, b), q = [], land = RULES.releaseAt + RULES.travel;
  m.f.forEach((f, i) => { if (f.pick) q.push({ at: 0, do: "act", who: i, act: f.pick }); });
  if (win === null) {
    if (a === "strike" && b === "strike") { [0, 1].forEach((i) => q.push({ at: RULES.releaseAt, do: "shoot", who: i, end: 0.5 })); q.push({ at: RULES.releaseAt + RULES.travel / 2, do: "clash" }); }
  } else {
    const lose = 1 - win, sup = m.f[win].meter >= 1, hit = { do: "hit", who: lose, super: sup };
    if (m.f[win].pick === "guard") {
      q.push({ at: RULES.releaseAt, do: "shoot", who: lose }, { at: land, do: "reflect", who: win }, { at: land, do: "shoot", who: win, super: sup, reflected: true }, { at: land + RULES.travel, ...hit });
    } else {
      const wait = m.f[win].pick === "charge" ? 0.35 : 0; // gather power first, then break the guard
      if (wait) q.push({ at: wait, do: "act", who: win, act: "strike" });
      q.push({ at: wait + RULES.releaseAt, do: "shoot", who: win, super: sup }, { at: wait + land, ...hit });
    }
  }
  m.f.forEach((f, i) => { if (f.pick === "charge" && m.f[1 - i].pick !== "strike") q.push({ at: 0.3, do: "meter", who: i }); });
  m.outcome = win; m.script = q.sort((x, y) => x.at - y.at);
}

function cue(m, c, ev) {
  const f = m.f[c.who];
  if (c.do === "act") act(f, c.act);
  if (c.do === "shoot") { m.shots.push({ from: c.who, x: 0, end: c.end ?? 1, super: !!c.super, reflected: !!c.reflected }); ev.push({ type: "release", who: c.who, super: !!c.super }); }
  if (c.do === "reflect") ev.push({ type: "reflect", who: c.who });
  if (c.do === "clash") ev.push({ type: "clash" });
  if (c.do === "land") ev.push({ type: "land", who: c.who });
  if (c.do === "meter") { const was = f.meter; f.meter = Math.min(1, f.meter + RULES.meterPerCharge); if (was < 1 && f.meter === 1) ev.push({ type: "superReady", who: c.who }); }
  if (c.do === "hit") {
    const dmg = RULES.damage * (c.super ? RULES.superMul : 1);
    if (c.super) m.f[1 - c.who].meter = 0;
    f.hp = Math.max(0, f.hp - dmg); act(f, f.hp ? "hurt" : "fall"); ev.push({ type: "hit", who: c.who, dmg, super: c.super });
    if (!f.hp) m.script.push({ at: m.t + RULES.landAt, do: "land", who: c.who }); // knocked out: they stay down until the next round
  }
}

/** Advance by dt seconds. picks: a move or null for each side; only read while picking. Returns events. */
export function step(m, picks, dt) {
  const ev = []; m.t += dt;
  m.f.forEach((f) => { f.t += dt; });
  if (m.phase === "intro" && m.t >= RULES.intro) { go(m, "pick"); ev.push({ type: "pick" }); }
  else if (m.phase === "pick") {
    m.f.forEach((f, i) => { if (!f.pick && MOVES.includes(picks[i])) { f.pick = picks[i]; ev.push({ type: "locked", who: i }); } });
    if (m.f.every((f) => f.pick) || m.t >= RULES.pick) { m.f.forEach((f, i) => m.history[i].push(f.pick)); go(m, "reveal"); ev.push({ type: "reveal", picks: m.f.map((f) => f.pick) }); }
  } else if (m.phase === "reveal" && m.t >= RULES.reveal) { plan(m); go(m, "clash"); ev.push({ type: "outcome", winner: m.outcome }); }
  else if (m.phase === "clash") {
    m.shots.forEach((s) => { s.x += dt / RULES.travel; }); m.shots = m.shots.filter((s) => s.x < s.end);
    while (m.script.length && m.script[0].at <= m.t) cue(m, m.script.shift(), ev);
    m.f.forEach((f) => { if ((f.act === "strike" && f.t >= RULES.strikeTime) || (f.act === "hurt" && f.t >= RULES.hurtTime)) act(f, "idle"); });
    if (m.t >= RULES.clash) {
      m.shots = []; m.f.forEach((f) => { f.pick = null; if (f.hp) act(f, "idle"); });
      const down = m.f.findIndex((f) => f.hp <= 0);
      if (down >= 0) { m.winner = 1 - down; m.f[m.winner].wins++; go(m, "roundEnd"); ev.push({ type: "roundEnd", winner: m.winner }); }
      else { m.turn++; go(m, "pick"); ev.push({ type: "pick" }); }
    }
  } else if (m.phase === "roundEnd" && m.t >= RULES.roundEnd) {
    if (m.f[m.winner].wins >= RULES.winsNeeded) { go(m, "matchEnd"); ev.push({ type: "matchEnd", winner: m.winner }); }
    else { m.f = m.f.map((f) => ({ ...fighter(), wins: f.wins })); m.round++; m.turn = 1; m.winner = null; go(m, "intro"); ev.push({ type: "round" }); }
  }
  return ev;
}

/** The computer decides as the timer starts, from past turns only. It never looks at your current pick. */
export function createAI(me, rng = Math.random) {
  let key = "", move = null, wait = 0;
  const counter = Object.fromEntries(MOVES.map((k) => [BEATS[k], k]));
  return (m) => {
    if (m.phase !== "pick") return null;
    if (key !== `${m.round}.${m.turn}`) {
      key = `${m.round}.${m.turn}`; wait = 0.4 + rng() * 1.6;
      const past = m.history[1 - me].filter(Boolean).slice(-6), habit = past.length ? past[Math.floor(rng() * past.length)] : null;
      move = habit && rng() < 0.15 + 0.15 * Math.min(3, m.round) ? counter[habit] : MOVES[Math.floor(rng() * 3)];
    }
    return m.t >= wait ? move : null;
  };
}
