import "@fontsource/pixelify-sans/400.css"; import "@fontsource/pixelify-sans/600.css"; import "@fontsource/pixelify-sans/700.css"; import "./style.css";
import { createMatch, step, createAI, MOVES, RULES } from "./engine.js";
import { createRenderer, STAMP, H } from "./render.js";
import { createVision, loadTracker } from "./vision.js";
import { sound, unlock } from "./sound.js";
const $ = (s) => document.querySelector(s), BASE = import.meta.env.BASE_URL, NAMES = ["Mizore", "Vesper"], WORD = { strike: "Strike", guard: "Guard", charge: "Charge" };
const hud = $("#hud"), menu = $("#menu"), call = $("#call"), clock = $("#clock"), note = $("#note"), cut = $("#cut"), pads = $("#pads"), title = $("h1");
const sides = [...document.querySelectorAll(".side")].map((s) => ({ hp: s.querySelector(".hp i"), meter: s.querySelector(".meter"), pips: s.querySelector(".pips"), state: s.querySelector(".state") }));
const KEYS = [["KeyA", "KeyS", "KeyD"], ["KeyJ", "KeyK", "KeyL"]];
const TIP = { keys: "Pick in secret before the timer ends. No camera needed.", hands: "Hide your hand, then hold your sign when it says Show!" };
let match = createMatch(), mode = null, ai = null, vision = null, hands = false, paused = false, freeze = 0, callLeft = 0, chosen = [null, null], lastTick = 0, stamped = false;
// The camera opens on the sky (look 1) and tilts down to the stage (look 0) for the first duel.
const PAN = 1.8, calm = matchMedia("(prefers-reduced-motion: reduce)"); let look = 1, panLeft = 0, pauseAfterPan = false;

const picking = () => mode && !paused && !panLeft && match.phase === "pick";
function choose(i, move) { if (picking() && !(i === 1 && ai) && !match.f[i].pick) chosen[i] ??= move; }
const padButtons = [...document.querySelectorAll(".pad")].map((pad, i) => MOVES.map((move, k) => {
  const b = document.createElement("button"); b.type = "button"; b.innerHTML = `${WORD[move]}<kbd>${KEYS[i][k].at(-1)}</kbd>`; b.onclick = () => choose(i, move); pad.append(b); return b;
}));
addEventListener("keydown", (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (mode && e.code === "Escape") return void (paused ? resume() : pause());
  KEYS.forEach((k, i) => { const n = k.indexOf(e.code); if (n >= 0) choose(i, MOVES[n]); });
});
addEventListener("blur", () => { if (mode) pause(); });

const say = (text, secs = 1) => { call.textContent = text; callLeft = secs; };
// The menu's heading doubles as the result, so nothing overlaps.
function openMenu(heading, text) { say("", 0); title.textContent = heading; note.textContent = text; hud.hidden = pads.hidden = cut.hidden = true; menu.classList.remove("up"); document.body.classList.remove("playing", "revealing"); }
function closeMenu() { menu.classList.add("up"); hud.hidden = false; pads.hidden = hands; document.body.classList.add("playing"); document.activeElement?.blur(); }
function pause() { if (paused) return; if (panLeft) { pauseAfterPan = true; return; } paused = true; openMenu("Paused", "Press Esc to go on, or start a new duel."); }
function resume() { paused = false; closeMenu(); }
function start(kind) {
  unlock(); mode = kind; match = createMatch(); ai = kind === "solo" ? createAI(1) : null; chosen = [null, null]; paused = false; freeze = 0; renderer.clear();
  document.querySelector('.pad[data-p="1"]').hidden = !!ai; document.body.classList.toggle("solo", !!ai); document.activeElement?.blur();
  if (look) { panLeft = PAN; menu.classList.add("pan"); } else enter();
}
function enter() { closeMenu(); say("Round 1", RULES.intro); }
/** Tilt down. The menu moves by the same whole pixels as the scene, so it stays put in the sky. */
function pan(dt) {
  panLeft = calm.matches ? 0 : Math.max(0, panLeft - dt); const p = 1 - panLeft / PAN;
  look = 1 - (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);
  menu.style.transform = `translateY(${(Math.round(look * H) / H - 1) * 100}%)`; menu.style.opacity = Math.max(0, (look - 0.3) / 0.7); // gone before the last button leaves the screen
  if (panLeft) return;
  look = 0; enter(); menu.classList.remove("pan"); menu.style.transform = menu.style.opacity = "";
  if (pauseAfterPan) { pauseAfterPan = false; pause(); }
}
function pickFor(i) {
  if (i === 1 && ai) return ai(match);
  if (hands && match.phase === "pick" && match.t >= RULES.showAt) return chosen[i] ?? vision.move(i); // only what you show on "Show!" counts
  return chosen[i];
}
function handle(e) {
  sound(e.type === "reveal" ? { type: "cut" } : e); renderer.onEvent(e);
  if (e.type === "pick") { chosen = [null, null]; lastTick = 0; say("Choose!", 0.7); }
  if (e.type === "reveal") { say("", 0); stamped = false; }
  if (e.type === "outcome" && e.winner === null) say(match.f.some((f) => f.pick) ? "Even!" : "Too slow!", 1.2);
  if (e.type === "hit") { freeze = e.super ? 0.18 : 0.09; say(e.super ? "Super!" : "Hit!", 0.7); }
  if (e.type === "superReady") sides[e.who].meter.classList.add("full");
  if (e.type === "round") say(`Round ${match.round}`, RULES.intro);
  if (e.type === "roundEnd") say(`${NAMES[e.winner]} takes it`, RULES.roundEnd);
  if (e.type === "matchEnd") { openMenu(`${NAMES[e.winner]} wins!`, "Good duel. Go again?"); mode = null; }
}
function paintHud() {
  const choosing = match.phase === "pick", left = RULES.pick - match.t, show = choosing && match.t >= RULES.showAt;
  match.f.forEach((f, i) => {
    const s = sides[i]; s.hp.style.transform = `scaleX(${f.hp / RULES.hp})`; s.meter.firstChild.style.transform = `scaleX(${f.meter})`; s.meter.classList.toggle("full", f.meter >= 1); s.pips.textContent = "●".repeat(f.wins);
    s.state.textContent = choosing ? (f.pick ? "Locked in" : "Choosing...") : f.meter >= 1 ? "Super ready" : ""; s.state.classList.toggle("in", choosing && !!f.pick);
    padButtons[i].forEach((b) => { b.disabled = !choosing || !!f.pick; });
  });
  const n = Math.ceil(left); clock.textContent = choosing ? (hands && show ? "Show!" : n) : ""; clock.classList.toggle("show", show);
  if (choosing && n !== lastTick) { lastTick = n; sound({ type: hands && show ? "show" : "tick" }); }
  const on = match.phase === "reveal" && match.t >= STAMP; document.body.classList.toggle("revealing", match.phase === "reveal"); hud.hidden = pads.hidden = match.phase === "reveal"; if (hands) pads.hidden = true;
  if (on && !stamped) { stamped = true; sound({ type: "stamp" }); [...cut.children].forEach((p, i) => { const f = match.f[i]; p.innerHTML = `<small>${NAMES[i]}</small>${WORD[f.pick] ?? "Too slow"}`; }); }
  cut.hidden = !on;
}
function setControls(useHands, text) { hands = useHands; $("#useKeys").setAttribute("aria-pressed", !hands); $("#useHands").setAttribute("aria-pressed", hands); $("#cam").hidden = !hands; note.textContent = text ?? TIP[hands ? "hands" : "keys"]; }
$("#useKeys").onclick = () => setControls(false);
$("#useHands").onclick = async () => {
  if (vision) return setControls(true);
  const b = $("#useHands"); b.disabled = true; note.textContent = "Loading hand tracking. Allow the camera if your browser asks.";
  try { vision = await createVision({ video: $("#video"), dots: $("#dots"), base: BASE }); setControls(true); }
  catch (e) { console.warn(e); setControls(false, e.name === "NotAllowedError" ? "The camera is blocked, so you're on buttons." : e.name === "NotFoundError" ? "No camera found, so you're on buttons." : "Hand tracking couldn't load, so you're on buttons."); }
  b.disabled = false;
};
$("#solo").onclick = () => start("solo"); $("#versus").onclick = () => start("versus");

const renderer = await createRenderer($("#game"), BASE);
let prev = performance.now(), bank = 0; const DT = 1 / 60;
function loop(t) {
  const dt = Math.min(0.1, (t - prev) / 1000); prev = t;
  if (hands) { const two = mode === "versus"; vision.update(two); $("#seen").textContent = two && match.phase === "pick" ? "Hidden" : vision.text(two); }
  if (!paused) {
    if (panLeft) pan(dt);
    else if (freeze > 0) freeze -= dt;
    else if (mode) { bank += dt; while (bank >= DT && mode) { bank -= DT; step(match, [pickFor(0), pickFor(1)], DT).forEach(handle); if (freeze > 0) { bank = 0; break; } } }
    if (callLeft > 0 && (callLeft -= dt) <= 0) call.textContent = "";
    renderer.draw(match, freeze > 0 ? dt * 0.3 : dt, look);
  }
  if (mode && !paused && !panLeft) paintHud(); requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
if (import.meta.env.DEV) window.__duel = { get match() { return match; }, loadTracker: () => loadTracker(BASE) };
