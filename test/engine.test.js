import test from "node:test";
import assert from "node:assert/strict";
import { createMatch, step, createAI, judge, MOVES, RULES } from "../src/engine.js";
const DT = 1 / 60, no = [null, null];
const until = (m, phase, picks = no) => { const ev = []; for (let i = 0; m.phase !== phase; i++) { assert.ok(i < 6000, `never reached ${phase}`); ev.push(...step(m, picks, DT)); } return ev; };
const begin = () => { const m = createMatch(); until(m, "pick"); return m; };
const turn = (m, a, b) => { const ev = until(m, "clash", [a, b]); while (m.phase === "clash") ev.push(...step(m, no, DT)); return ev; };

test("each move beats one and loses to one", () => {
  for (const a of MOVES) { const r = MOVES.map((b) => judge(a, b)); assert.deepEqual([...r].sort(), [0, 1, null]); }
});
for (const [a, b] of [["strike", "charge"], ["guard", "strike"], ["charge", "guard"]])
  test(`${a} beats ${b} from either side`, () => {
    let m = begin(); turn(m, a, b); assert.deepEqual(m.f.map((f) => f.hp), [100, 100 - RULES.damage]);
    m = begin(); turn(m, b, a); assert.deepEqual(m.f.map((f) => f.hp), [100 - RULES.damage, 100]);
  });
test("matching moves hurt nobody", () => { for (const a of MOVES) { const m = begin(); turn(m, a, a); assert.deepEqual(m.f.map((f) => f.hp), [100, 100]); } });
test("locking in says who, never what", () => {
  const m = begin(), ev = step(m, ["guard", null], DT); assert.deepEqual(ev, [{ type: "locked", who: 0 }]); assert.equal(m.phase, "pick");
});
test("a locked pick cannot be changed", () => { const m = begin(); step(m, ["guard", null], DT); step(m, ["strike", null], DT); assert.equal(m.f[0].pick, "guard"); });
test("picks made outside the timer are ignored", () => { const m = createMatch(); step(m, ["strike", "strike"], DT); assert.deepEqual(m.f.map((f) => f.pick), no); });
test("the timer runs out, and a missed pick only loses to Strike", () => {
  let m = begin(); turn(m, "strike", null); assert.equal(m.f[1].hp, 75);
  m = begin(); turn(m, "guard", null); assert.equal(m.f[1].hp, 100);
  m = begin(); let t = 0; while (m.phase === "pick") { step(m, no, DT); t += DT; } assert.ok(Math.abs(t - RULES.pick) < 0.05);
});
test("two safe charges make the next win a super, which is then spent", () => {
  const m = begin(); turn(m, "charge", "charge"); const ev = turn(m, "charge", null); assert.ok(ev.some((e) => e.type === "superReady" && e.who === 0));
  const hit = turn(m, "strike", null).find((e) => e.type === "hit"); assert.ok(hit.super); assert.equal(m.f[1].hp, 100 - 40); assert.equal(m.f[0].meter, 0);
});
test("best of three ends with a match winner", () => { const m = begin(); const ev = until(m, "matchEnd", ["strike", "charge"]); assert.equal(ev.at(-1).winner, 0); assert.equal(m.f[0].wins, 2); });
test("the loser is knocked down, lands once, stays down, and gets up next round", () => {
  const m = begin(); let ev = []; for (let i = 0; i < 3; i++) turn(m, "strike", "charge"); assert.equal(m.f[1].act, "idle");
  ev = turn(m, "strike", "charge"); assert.equal(m.phase, "roundEnd"); assert.equal(m.f[1].act, "fall"); assert.equal(m.f[0].act, "idle");
  assert.deepEqual(ev.filter((e) => e.type === "land"), [{ type: "land", who: 1 }]);
  until(m, "intro"); assert.equal(m.f[1].act, "idle"); assert.equal(m.f[1].hp, 100);
  until(m, "matchEnd", ["strike", "charge"]); assert.equal(m.f[1].act, "fall");
});
test("the computer never uses your current pick", () => {
  for (const mine of MOVES) { let s = 9; const rng = () => (s = (s * 16807) % 2147483647) / 2147483647; const m = begin(), ai = createAI(1, rng); m.f[0].pick = mine; m.t = 3; assert.equal(ai(m), (() => { let q = 9; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; const n = begin(); n.t = 3; return createAI(1, r)(n); })()); }
});
test("computer against computer always finishes, and neither side is hopeless", () => {
  let s = 7; const rng = () => (s = (s * 16807) % 2147483647) / 2147483647, wins = [0, 0];
  for (let g = 0; g < 60; g++) { const m = createMatch(), ai = [createAI(0, rng), createAI(1, rng)]; for (let t = 0; m.phase !== "matchEnd"; t += DT) { assert.ok(t < 1500); step(m, ai.map((a) => a(m)), DT); } wins[m.winner]++; }
  assert.ok(Math.min(...wins) > 12, `lopsided: ${wins}`);
});
