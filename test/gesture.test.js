import test from "node:test";
import assert from "node:assert/strict";
import { classify, createStabilizer } from "../src/gesture.js";
// A synthetic upright hand: each finger is straight, folded, or pinched forward to the thumb.
function hand(state, { mirror = false, angle = 0, scale = 1 } = {}) {
  const p = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
  const xs = { index: -0.05, middle: -0.015, ring: 0.02, pinky: 0.05 }, base = { index: 5, middle: 9, ring: 13, pinky: 17 };
  p[1] = { x: -0.04, y: -0.04 }; p[2] = { x: -0.07, y: -0.08 }; p[3] = { x: -0.08, y: -0.11 }; p[4] = { x: -0.07, y: -0.14 };
  for (const k in xs) {
    const b = base[k], x = xs[k], ys = { up: [-0.2, -0.29, -0.34, -0.38], down: [-0.2, -0.25, -0.2, -0.16], pinch: [-0.2, -0.26, -0.27, -0.26] }[state[k]];
    ys.forEach((y, i) => (p[b + i] = { x: state[k] === "pinch" ? x - i * 0.015 : x, y }));
  }
  if (state.middle === "pinch") p[4] = { x: -0.06, y: -0.25 };
  const c = Math.cos(angle), s = Math.sin(angle), A = 4 / 3;
  return p.map(({ x, y }) => { x *= mirror ? -scale : scale; y *= scale; return { x: 0.5 + (x * c - y * s) / A, y: 0.8 + x * s + y * c }; });
}
const all = (v) => ({ index: v, middle: v, ring: v, pinky: v });
const horns = { ...all("down"), index: "up", pinky: "up" }, fox = { ...all("pinch"), index: "up", pinky: "up" };
for (const [name, st, want] of [["fox sign", fox, "sign"], ["devil horns", horns, "sign"], ["open palm", all("up"), "palm"], ["fist", all("down"), "fist"], ["pointing", { ...all("down"), index: "up" }, null], ["peace sign", { ...all("down"), index: "up", middle: "up" }, null]])
  test(`${name} at any tilt, side and distance`, () => {
    for (const mirror of [false, true]) for (const angle of [-0.6, 0, 0.6]) for (const scale of [0.4, 1])
      assert.equal(classify(hand(st, { mirror, angle, scale })), want);
  });
test("missing hands give no sign", () => { assert.equal(classify(undefined), null); });
test("the stabilizer ignores one bad frame and reports each entry once", () => {
  const s = createStabilizer(3); const out = ["sign", "sign", "sign", "sign", "fist", "sign", "sign"].map((r) => s(r).entered);
  assert.deepEqual(out, [null, null, "sign", null, null, null, null]);
});
