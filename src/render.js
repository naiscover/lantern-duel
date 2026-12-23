import { RULES } from "./engine.js";
export const W = 320, H = 180;
const GROUND = 160, FW = 128, FH = 96, FEET = 81;
const NAMES = ["mizore", "vesper"], X = [4, W - FW - 4];
export const STAMP = 0.7; // seconds into the reveal when the picks appear
const HAND = [104, W - 104], BODY = [70, W - 70], HAND_Y = GROUND - 34;
const FX = {
  "hit-ice": { w: 216, h: 136, px: 84, py: 106, cols: 5, n: 28 },
  "hit-purple": { w: 216, h: 136, px: 84, py: 106, cols: 5, n: 28 },
  "snowflake-burst": { w: 140, h: 120, px: 70, py: 106, cols: 10, n: 97 },
  "flame-pillar": { w: 184, h: 256, px: 92, py: 232, cols: 15, n: 151 },
};
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(`Could not load ${src}`)); i.src = src; });

export async function createRenderer(canvas, base) {
  const ctx = canvas.getContext("2d"); ctx.imageSmoothingEnabled = false;
  const sprites = {}, sheets = {};
  await Promise.all([
    ...NAMES.flatMap((n) => ["idle", "strike", "guard", "charge", "hurt", "down", "cutin"].map(async (a) => { sprites[n + a] = await load(`${base}sprites/${n}_${a}.png`); })),
    ...Object.keys(FX).map(async (k) => { sheets[k] = await load(`${base}fx/${k}.png`); }),
  ]);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const tint = document.createElement("canvas"); tint.width = FW; tint.height = FH; const tc = tint.getContext("2d");
  const back = paintBackground(), sky = createFestival();
  let effects = [], shake = 0, now = 0, sway = 0.5;
  const sparks = Array.from({ length: 42 }, (_, i) => ({ x: (i * 73) % W, y: (i * 41) % 150, v: 8 + (i % 5) * 4 }));

  const play = (name, x, y, o = {}) => effects.push({ name, x, y, t: 0, ...o });

  function onEvent(e) {
    if (e.type === "hit") {
      const src = 1 - e.who, dir = src === 0 ? 1 : -1;
      play(src ? "hit-purple" : "hit-ice", BODY[e.who] - dir * 14, GROUND - 2, { flip: src === 1 });
      if (src === 0) play("snowflake-burst", BODY[1], GROUND + 4, { t: 0.2 });
      if (e.super) src ? play("flame-pillar", BODY[0], GROUND, { behind: true, speed: 2, t: 0.3 }) : [-34, 4, 36].forEach((d, i) => play("snowflake-burst", BODY[1] + d, GROUND - 8 + i * 6, { t: 0.1 - i * 0.05 }));
      shake = e.super ? 0.35 : 0.16;
    }
    if (e.type === "reflect" || e.type === "block") { play(e.who ? "hit-purple" : "hit-ice", HAND[e.who], GROUND - 2, { flip: e.who === 1, speed: 1.6 }); shake = 0.12; }
    if (e.type === "clash") { play("hit-ice", W / 2, GROUND - 2); play("hit-purple", W / 2, GROUND - 2, { flip: true }); shake = 0.25; }
    if (e.type === "land") shake = 0.22;
    if (e.type === "reveal") effects = [];
  }

  function frameOf(f, i) {
    const t = f.t;
    if (f.act === "strike") return ["strike", t < 0.13 ? 0 : t < RULES.releaseAt ? 1 : t < 0.34 ? 2 : t < 0.47 ? 3 : 4];
    if (f.act === "charge") return ["charge", Math.floor(now * 7) % 2];
    if (f.act === "guard" || f.act === "hurt") return [f.act, 0];
    if (f.act === "fall") return ["down", t < 0.14 ? 0 : t < RULES.landAt ? 1 : t < 0.42 ? 2 : t < 0.56 ? 3 : 4];
    const k = Math.floor(now * 6 + i * 3) % 24;
    return ["idle", k === 20 ? 4 : k % 4];
  }

  function drawFighter(f, i) {
    const [act, k] = frameOf(f, i), fell = f.act === "fall", img = sprites[NAMES[i] + act];
    let x = X[i]; if (act === "hurt") x += (i ? 1 : -1) * Math.round(5 * Math.sin(Math.min(1, f.t / RULES.hurtTime) * Math.PI));
    if (f.act === "guard") shield(i);
    if (f.act === "charge") aura(i, f.meter);
    const y = GROUND - FEET;
    ctx.fillStyle = "#0d0c1c66"; ctx.fillRect(BODY[i] - (fell ? (i ? 28 : 44) : 24), GROUND + (fell ? 1 : 0), fell ? 72 : 48, fell ? 4 : 2);
    if ((f.act === "hurt" || fell) && f.t < 0.08) {
      tc.globalCompositeOperation = "source-over"; tc.clearRect(0, 0, FW, FH); tc.drawImage(img, k * FW, 0, FW, FH, 0, 0, FW, FH);
      tc.globalCompositeOperation = "source-atop"; tc.fillStyle = "#ffffffd0"; tc.fillRect(0, 0, FW, FH); ctx.drawImage(tint, x, y);
    } else ctx.drawImage(img, k * FW, 0, FW, FH, x, y, FW, FH);
  }
  /** Dust kicked up by the landing, then stars circling a dizzy head. */
  function knockout(f, i) {
    const dir = i ? 1 : -1, p = (f.t - RULES.landAt) / 0.6, cx = BODY[i] + dir * 8, hx = BODY[i] + dir * 26;
    if (p >= 0 && p < 1) for (let j = 0; j < 18; j++) {
      const s = j % 2 ? 1 : -1, d = (1 - (1 - p) ** 3) * (22 + (j * 7) % 26), r = Math.max(1, Math.round((3 + (j % 3)) * (1 - p)));
      ctx.fillStyle = j % 3 ? "#7d75a8" : "#b9b2d8"; ctx.fillRect(Math.round(cx + s * d), Math.round(GROUND - r - p * ((j * 5) % 12)), r, r);
    }
    if (f.t > 0.8) for (let j = 0; j < 3; j++) {
      const a = (calm.matches ? 0 : now * 4) + (j * Math.PI * 2) / 3, x = Math.round(hx + Math.cos(a) * 14), y = Math.round(GROUND - 32 + Math.sin(a) * 4);
      ctx.fillStyle = "#ffb067"; ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); ctx.fillStyle = "#fff3dc"; ctx.fillRect(x, y, 1, 1);
    }
  }
  function shield(i) {
    const c = i ? ["#6c28bd", "#c98bff", "#efd0ff"] : ["#3a8bd8", "#a6ecff", "#ffffff"], cx = HAND[i] - (i ? -2 : 2), dir = i ? -1 : 1;
    for (let a = -10; a <= 10; a++) {
      const y = HAND_Y + a * 2.6, x = cx + dir * Math.round(Math.sqrt(1 - (a / 11) ** 2) * 11), p = (a + Math.floor(now * 14)) % 5;
      ctx.fillStyle = c[p === 0 ? 2 : 1]; ctx.fillRect(x, Math.round(y), 2, 3); ctx.fillStyle = c[0]; ctx.fillRect(x - dir * 2, Math.round(y), 1, 3);
    }
  }
  function aura(i, meter) {
    const c = i ? ["#8436d6", "#c98bff", "#ffffff"] : ["#3a8bd8", "#a6ecff", "#ffffff"], n = 8 + Math.round(meter * 14);
    for (let j = 0; j < n; j++) {
      const p = (now * (0.7 + (j % 4) * 0.15) + j * 0.37) % 1, x = BODY[i] + Math.round(Math.sin(j * 2.4) * (34 - p * 14)), y = GROUND - Math.round(p * 74);
      ctx.fillStyle = c[j % 3]; ctx.fillRect(x, y, 1, p > 0.7 ? 1 : 3);
    }
  }
  function drawShot(s) {
    const dir = s.from ? -1 : 1, a = HAND[s.from] + dir * 4, b = BODY[1 - s.from] - dir * 16, x = Math.round(a + (b - a) * s.x), y = HAND_Y, big = s.super ? 2 : 1;
    const c = s.from ? ["#5a1fa0", "#a34ff2", "#efd0ff", "#ffffff"] : ["#2c58aa", "#62c8f4", "#dcfbff", "#ffffff"];
    for (let j = 1; j < 9 * big; j++) { ctx.fillStyle = c[j % 2]; const h = Math.max(1, Math.round((5 * big) * (1 - j / (9 * big)))); ctx.fillRect(x - dir * j * 3, y - (h >> 1) + Math.round(Math.sin(now * 22 + j)), 3, h); }
    [[7, 0], [5, 1], [3, 2], [1, 3]].forEach(([r, k]) => { r *= big; ctx.fillStyle = c[k]; for (let q = -r; q <= r; q++) { const w = Math.round(Math.sqrt(r * r - q * q)); ctx.fillRect(x - w, y + q, w * 2 + 1, 1); } });
  }
  function drawEffects(behind, dt) {
    for (const e of effects) if (!!e.behind === behind) {
      const s = FX[e.name], k = Math.floor(e.t * 30); e.t += dt * (e.speed || 1); if (k >= s.n) { e.dead = true; continue; }
      ctx.save(); ctx.translate(Math.round(e.x), Math.round(e.y)); if (e.flip) ctx.scale(-1, 1);
      ctx.drawImage(sheets[e.name], (k % s.cols) * s.w, Math.floor(k / s.cols) * s.h, s.w, s.h, -s.px, -s.py, s.w, s.h); ctx.restore();
    }
  }

  // Attack cut-in: two torn panels slam in over black ink, then the picks are stamped on.
  function drawCut(t) {
    const out = Math.max(0, (t - (RULES.reveal - 0.22)) / 0.22), snap = (d) => 1 - (1 - Math.min(1, Math.max(0, (t - d) / 0.16))) ** 3;
    ctx.fillStyle = "#07060f"; ctx.fillRect(-20, -20, W + 40, H + 40);
    for (let i = 0; i < 34; i++) { // speed lines, ice above and fire below
      const y = (i * 53) % H, len = 30 + ((i * 29) % 70), dir = y < H / 2 ? 1 : -1, v = 420 + ((i * 97) % 380), span = W + len * 2, x = (((i * 71 + t * v) % span) + span) % span - len;
      ctx.fillStyle = y < H / 2 ? (i % 3 ? "#2c58aa" : "#a6ecff") : i % 3 ? "#5a1fa0" : "#c98bff"; ctx.fillRect(Math.round(dir > 0 ? x : W - x - len), y, len, i % 4 ? 1 : 2);
    }
    const grow = snap(0.1); ctx.fillStyle = "#ffffff"; // cracks running out from the middle
    for (let k = 0; k < 9; k++) { let x = W / 2 + (k - 4) * 9, y = H / 2; const a = (k / 9) * Math.PI * 2 + 0.35; for (let s = 0; s < 100 * grow; s++) { const bend = Math.floor(s / 5); x += Math.cos(a) * 2 + (((bend * 7 + k * 5) % 5) - 2) * 0.6; y += Math.sin(a) * 2 + (((bend * 3 + k * 7) % 5) - 2) * 0.6; const w = s < 30 ? 3 : 2; ctx.fillRect(Math.round(x), Math.round(y), w, w); } }
    const a = snap(0), b = snap(0.08), slide = out * out;
    const n = sprites.mizorecutin.height / 92, k = calm.matches ? 0 : Math.floor(t * 8) % n; // idle frames, stacked downwards
    const panel = (img, x, y) => ctx.drawImage(img, 0, k * 92, 400, 92, Math.round(x), y, 400, 92);
    panel(sprites.mizorecutin, -60 - (1 - a) * 380 - slide * 380 + t * 5, 0);
    panel(sprites.vespercutin, (1 - b) * 380 + slide * 380 - t * 5, 89);
    if (t < 0.05 && !calm.matches) { ctx.fillStyle = "#ffffff"; ctx.fillRect(-20, -20, W + 40, H + 40); }
  }
  /** Two slams: the panels landing, then the picks being shown. */
  const cutShake = (t) => 9 * Math.exp(-t * 6) + (t > STAMP ? 6 * Math.exp(-(t - STAMP) * 8) : 0);

  /** `look` tilts the camera: 0 is the stage, 1 is the open sky one screen above it. */
  function draw(m, dt, look = 0) {
    now += dt; shake = Math.max(0, shake - dt);
    if (m.phase === "reveal") {
      const k = calm.matches ? 0 : cutShake(m.t); ctx.setTransform(1, 0, 0, 1, Math.round(Math.sin(now * 95) * k), Math.round(Math.cos(now * 77) * k * 0.8));
      return drawCut(m.t);
    }
    const total = m.f[0].hp + m.f[1].hp, lead = total ? m.f[0].hp / total : 0.5; sway += (lead - sway) * Math.min(1, dt * 2);
    ctx.setTransform(1, 0, 0, 1, 0, Math.round(look * H)); ctx.drawImage(back, 0, -H); sky(ctx, calm.matches ? 0 : now);
    // The night leans towards whoever is winning.
    const tilt = (sway - 0.5) * 2; ctx.fillStyle = tilt > 0 ? `rgba(90,190,255,${tilt * 0.22})` : `rgba(140,50,220,${-tilt * 0.26})`; ctx.fillRect(0, 0, W, GROUND);
    if (shake > 0 && !calm.matches) ctx.translate(Math.round(Math.sin(now * 90) * shake * 12), Math.round(Math.cos(now * 70) * shake * 6));
    sparks.forEach((p, i) => {
      if (i / sparks.length > 0.3 + Math.abs(tilt) * 0.7) return;
      const snow = tilt >= 0; p.y += (snow ? 1 : -1) * p.v * dt; if (p.y > GROUND) p.y = 0; if (p.y < 0) p.y = GROUND;
      ctx.fillStyle = snow ? "#dcfbff" : "#a34ff2"; ctx.fillRect(Math.round(p.x + Math.sin(now + i) * 5), Math.round(p.y), 1, 1);
    });
    drawEffects(true, dt);
    [1, 0].forEach((i) => { drawFighter(m.f[i], i); if (m.f[i].act === "fall") knockout(m.f[i], i); });
    m.shots.forEach(drawShot); drawEffects(false, dt); effects = effects.filter((e) => !e.dead);
  }
  return { draw, onEvent, clear() { effects = []; shake = 0; } };
}

function paintBackground() {
  const c = document.createElement("canvas"); c.width = W; c.height = H * 2; const g = c.getContext("2d"); g.translate(0, H); // the top half is the open sky
  const r = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  const deep = ["#0b0a1b", "#0d0c1f", "#0f0e23", "#121128", "#14132b", "#17162f"]; // night, thinning towards the horizon
  deep.forEach((col, k) => { const y = -H + k * 34; r(0, y, W, H, col); if (k) for (let d = 1; d < 9; d++) for (let x = (d * 3) % 5; x < W; x += 1 + d) r(x, y - d, 1, 1, col); });
  for (let i = 0; i < 900; i++) { // milky way
    const a = ((i * 0.618034) % 1) * W, n = Math.sin(i * 12.9898) * 43758.5453, m = Math.sin(i * 78.233) * 12543.123, d = (n - Math.floor(n)) + (m - Math.floor(m)) - 1;
    r(Math.round(a), Math.round(-40 - a * 0.33 + d * 34), i % 5 ? 1 : 2, 1, Math.abs(d) < 0.3 ? (i % 9 ? "#2b2857" : "#4d4a86") : "#1d1b3d");
  }
  r(0, 0, W, 60, "#17162f"); r(0, 60, W, 50, "#1e1c3d"); r(0, 110, W, 50, "#29254f");
  for (let y = -15; y <= 15; y++) { const w = Math.round(Math.sqrt(225 - y * y)); r(160 - w, 58 + y, w * 2, 1, "#f1e4bd"); } r(152, 50, 5, 3, "#dccb9c"); r(163, 62, 7, 4, "#dccb9c");
  for (let x = 0; x < W; x++) { const a = Math.round(112 - 16 * Math.sin(x / 38) - 7 * Math.sin(x / 13 + 1)); r(x, a, 1, GROUND - a, "#221f45"); }
  // festival stalls
  [[6, "#8f3140"], [58, "#2f4a78"], [226, "#5b2f86"], [278, "#8f3140"]].forEach(([x, col]) => {
    r(x + 2, 128, 32, 32, "#1a1734"); r(x + 6, 136, 24, 12, "#6b4a3a"); r(x + 8, 138, 20, 8, "#f0a45a"); r(x, 122, 36, 7, col);
    for (let k = 0; k < 6; k++) r(x + k * 6, 129, 3, 3, k % 2 ? col : "#e9dcc4"); r(x + 2, 149, 32, 3, "#3f3160");
  });
  // gate
  r(128, 104, 5, 56, "#7a2b3a"); r(187, 104, 5, 56, "#7a2b3a"); r(120, 98, 80, 5, "#a53a43"); r(117, 95, 86, 3, "#4a1c30"); r(126, 109, 68, 3, "#a53a43");
  r(0, GROUND, W, 20, "#3a3059"); r(0, GROUND, W, 1, "#75649f"); for (let y = 0; y < 3; y++) for (let x = (y % 2) * 14; x < W; x += 28) r(x, GROUND + 2 + y * 6, 1, 6, "#2d2549"); for (let y = 1; y < 4; y++) r(0, GROUND + 2 + y * 6, W, 1, "#2d2549");
  return c;
}

/** Everything in the festival that moves. Drawn from the clock alone, so it never drifts. */
function createFestival() {
  const wire = (x, t) => 76 + 6 * Math.sin((x / 80) * Math.PI) ** 2 + Math.sin(t * 1.3 + x / 50) * 1.2;
  return (g, t) => {
    const r = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(Math.round(x), Math.round(y), w, h); };
    for (let i = 0; i < 60; i++) { const b = Math.sin(t * (1 + (i % 5) * 0.5) + i * 2.1); if (b > -0.5) r((i * 97) % W, (i * 37) % 88, 1, 1, b > 0.6 ? "#f4f2ff" : i % 3 ? "#5c5a8c" : "#a9a6d4"); }
    for (let i = 0; i < 110; i++) { const b = Math.sin(t * (0.8 + (i % 5) * 0.4) + i * 1.7), x = (i * 89) % W, y = -((i * 67) % H) - 1; if (b < -0.6) continue; r(x, y, 1, 1, b > 0.5 ? "#f4f2ff" : i % 3 ? "#6b68a0" : "#a9a6d4"); if (i % 13 === 0 && b > 0.3) { r(x - 1, y, 3, 1, "#c9c6f0"); r(x, y - 1, 1, 3, "#c9c6f0"); r(x, y, 1, 1, "#ffffff"); } }
    { const n = Math.floor(t / 4.3), p = (t - n * 4.3) / 0.7, x = 40 + ((n * 113) % 200), y = -170 + ((n * 47) % 80); if (t && p < 1) for (let j = 0; j < 16; j++) r(x + p * 90 - j * 2, y + p * 36 - j * 0.8, 2, 1, j < 3 ? "#ffffff" : j < 8 ? "#a9a6d4" : "#4d4a86"); } // shooting star
    for (let k = 0; k < 2; k++) { // fireworks, each on its own beat
      const T = 5.5 + k * 1.7, n = Math.floor((t + k * 2.6) / T), p = (t + k * 2.6) - n * T, x = 50 + ((n * 83 + k * 131) % 220), y = 26 + ((n * 17 + k * 9) % 26), c = [["#ffd08a", "#ef7d48"], ["#a6ecff", "#3a8bd8"], ["#efd0ff", "#a34ff2"]][(n + k) % 3];
      if (p < 0.8) r(x, 110 - (110 - y) * (p / 0.8), 1, 4, c[0]);
      else if (p < 2.1) { const q = (p - 0.8) / 1.3, e = 1 - (1 - q) ** 3; for (let j = 0; j < 26; j++) { const a = (j / 26) * Math.PI * 2, d = e * (j % 2 ? 24 : 15); if (q < 0.65 || (j + Math.floor(t * 20)) % 3) r(x + Math.cos(a) * d, y + Math.sin(a) * d + q * q * 10, q < 0.5 ? 2 : 1, q < 0.5 ? 2 : 1, c[q < 0.45 ? 0 : 1]); } }
    }
    [[0, 48, 74, 3], [130, 66, 96, 4.5], [250, 36, 60, 2.4], [40, -28, 110, 5], [210, -62, 80, 3.4], [120, -128, 70, 2.2]].forEach(([o, y, w, v]) => { const x = ((o + t * v) % (W + w)) - w; g.globalAlpha = 0.55; r(x, y, w, 3, "#3b3768"); r(x + 9, y - 3, w * 0.55, 3, "#3b3768"); r(x + 16, y + 3, w * 0.6, 2, "#322e5b"); g.globalAlpha = 1; });
    for (let i = 0; i < 20; i++) { const p = (t * (0.01 + (i % 3) * 0.0032) + i * 0.137) % 1, x = 18 + ((i * 47) % 290) + Math.sin(t * 0.6 + i) * 6, y = 108 - p * 300; r(x - 1, y, 3, 4, "#ef7d48"); r(x, y + 1, 1, 2, "#ffe2a6"); } // sky lanterns
    [96, 105, 113, 200, 209, 217].forEach((x, i) => { const y = 145 - Math.max(0, Math.round(Math.sin(t * (2 + (i % 3) * 0.4) + i * 1.9) * 2)); r(x, y, 6, 6, "#17142f"); r(x - 1, y + 6, 8, GROUND - y - 6, "#17142f"); if (i % 3 === 1) r(x + 7, y - 3 + Math.round(Math.sin(t * 5 + i)), 2, 6, "#17142f"); }); // crowd
    [6, 58, 226, 278].forEach((x, i) => { const f = 0.12 + 0.1 * Math.sin(t * 7 + i * 2) * Math.sin(t * 3.1 + i); g.globalAlpha = Math.max(0, f); r(x + 6, 136, 24, 12, "#ffe2a6"); g.globalAlpha = 1; const s = (t * 0.5 + i * 0.3) % 1; r(x + 18 + Math.sin(t * 2 + i) * 2, 121 - s * 14, 2, 2, s < 0.6 ? "#4d4377" : "#3b3768"); });
    for (let x = 0; x < W; x++) r(x, wire(x, t), 1, 1, "#4d4377");
    for (let x = 12, i = 0; x < W; x += 24, i++) {
      const y = wire(x, t) + 2, s = Math.round(Math.sin(t * 1.7 + i * 0.8) * 2), lit = Math.sin(t * 9 + i * 4) * Math.sin(t * 2.3 + i) > 0.55;
      r(x - 2, y - 1, 5, 1, "#3a2140"); r(x - 3 + (s >> 1), y, 7, 5, "#c64b38"); r(x - 3 + s, y + 5, 7, 4, "#c64b38"); r(x - 2 + (s >> 1), y + 1, 5, 4, "#ef7d48"); r(x - 2 + s, y + 5, 5, 3, "#ef7d48"); r(x - 1 + s, y + 2, 2, 5, lit ? "#fff3c4" : "#ffd08a"); r(x + s + Math.sign(s), y + 9, 1, 3, "#c64b38");
    }
  };
}
