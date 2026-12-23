let ac; const DO = {
  release: [700, 180, 0.2, "sawtooth", 0.07], hit: [170, 45, 0.25, "square", 0.14], super: [90, 30, 0.6, "sawtooth", 0.2],
  cut: [1200, 60, 0.45, "sawtooth", 0.16], stamp: [140, 40, 0.3, "square", 0.18], clash: [500, 90, 0.35, "square", 0.14], tick: [700, 700, 0.05, "square", 0.05], show: [980, 980, 0.18, "square", 0.08], locked: [520, 660, 0.09, "triangle", 0.12],
  reflect: [900, 1500, 0.14, "triangle", 0.14], block: [600, 500, 0.1, "triangle", 0.1], superReady: [520, 1040, 0.35, "triangle", 0.12], land: [110, 32, 0.28, "square", 0.2], roundEnd: [660, 220, 0.7, "triangle", 0.15],
};
export const unlock = () => { ac ??= new AudioContext(); ac.resume(); };
export function sound(e) {
  const s = DO[e.type === "hit" && e.super ? "super" : e.type]; if (!ac || !s) return;
  const [a, b, d, type, v] = s, o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
}
