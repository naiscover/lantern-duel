import "@fontsource/pixelify-sans/400.css"; import "@fontsource/pixelify-sans/600.css"; import "@fontsource/pixelify-sans/700.css"; import "./style.css";
import { createMatch, step, createAI, MOVES, RULES } from "./engine.js";
import { createRenderer, STAMP, H } from "./render.js";
import { createVision, loadTracker } from "./vision.js";
import { sound, unlock } from "./sound.js";
import { createReplica } from "./replica.js";
import * as online from "./online.js";
const $ = (s) => document.querySelector(s), BASE = import.meta.env.BASE_URL, NAMES = ["Mizore", "Vesper"], WORD = { strike: "Strike", guard: "Guard", charge: "Charge" };
const hud = $("#hud"), menu = $("#menu"), call = $("#call"), clock = $("#clock"), note = $("#note"), cut = $("#cut"), pads = $("#pads"), title = $("h1");
const sides = [...document.querySelectorAll(".side")].map((s) => ({ hp: s.querySelector(".hp i"), meter: s.querySelector(".meter"), who: s.querySelector(".who"), pips: s.querySelector(".pips"), state: s.querySelector(".state") }));
const KEYS = [["KeyA", "KeyS", "KeyD"], ["KeyJ", "KeyK", "KeyL"]];
const TIP = { keys: "Pick in secret before the timer ends. No camera needed.", hands: "Hide your hand, then hold your sign when it says Show!" };
// Online: `net` follows the server's match, `link` is the connection, `lead` is the pause before round 1.
let net = null, link = null, stopQueue = null, players = null, foeHere = true, lead = 0, quitOpen = false;
let match = createMatch(), mode = null, ai = null, vision = null, hands = false, paused = false, freeze = 0, callLeft = 0, chosen = [null, null], lastTick = 0, stamped = false;
// The camera opens on the sky (look 1) and tilts down to the stage (look 0) for the first duel.
const PAN = 1.8, calm = matchMedia("(prefers-reduced-motion: reduce)"); let look = 1, panLeft = 0, pauseAfterPan = false;

const picking = () => mode && !paused && !panLeft && !lead && match.phase === "pick";
function choose(i, move) { if (net) i = net.side; if (picking() && !(i === 1 && ai) && !match.f[i].pick) chosen[i] ??= move; }
const padButtons = [...document.querySelectorAll(".pad")].map((pad, i) => MOVES.map((move, k) => {
  const b = document.createElement("button"); b.type = "button"; b.innerHTML = `${WORD[move]}<kbd>${KEYS[i][k].at(-1)}</kbd>`; b.onclick = () => choose(i, move); pad.append(b); return b;
}));
addEventListener("keydown", (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (mode === "online" && e.code === "Escape") return void quit(!quitOpen);
  if (mode && e.code === "Escape") return void (paused ? resume() : pause());
  KEYS.forEach((k, i) => { const n = k.indexOf(e.code); if (n >= 0) choose(i, MOVES[n]); });
});
addEventListener("blur", () => { if (mode && !net) pause(); }); // nobody can pause a duel against someone else

const say = (text, secs = 1) => { call.textContent = text; callLeft = secs; };
// The menu's heading doubles as the result, so nothing overlaps.
const view = (name) => ["home", "lobby", "quit"].forEach((v) => { $(`#${v}`).hidden = v !== name; });
function openMenu(heading, text, show = "home") { view(show); quitOpen = false; document.body.classList.toggle("quitting", show === "quit"); say("", 0); title.textContent = heading; note.textContent = text; hud.hidden = pads.hidden = cut.hidden = true; menu.classList.remove("up"); document.body.classList.remove("playing", "revealing"); }
function closeMenu() { menu.classList.add("up"); hud.hidden = false; pads.hidden = hands; document.body.classList.add("playing"); document.activeElement?.blur(); }
function pause() { if (paused) return; if (panLeft) { pauseAfterPan = true; return; } paused = true; openMenu("Paused", "Press Esc to go on, or start a new duel."); }
function resume() { paused = false; closeMenu(); }
function start(kind) {
  unlock(); mode = kind; net = null; lead = 0; match = createMatch(); names(); ai = kind === "solo" ? createAI(1) : null; chosen = [null, null]; paused = false; freeze = 0; renderer.clear();
  pads.children[0].hidden = false; pads.children[1].hidden = !!ai; document.body.classList.toggle("solo", !!ai); document.activeElement?.blur();
  toStage();
}
function toStage() {
  if (look) { panLeft = PAN; menu.classList.add("pan"); } else enter();
}
function enter() { closeMenu(); if (net && lead) say(`You are ${NAMES[net.side]}`, lead); else if (match.phase === "intro") say("Round 1", RULES.intro); }
function names() { sides.forEach((s, i) => { s.who.textContent = players && net ? `${players[i].name}${i === net.side ? " (you)" : ""}` : NAMES[i]; }); }

// ---- Online ----
async function showBoard() {
  const rows = $("#board tbody"), line = (t) => { const tr = document.createElement("tr"), td = document.createElement("td"); td.colSpan = 5; td.textContent = t; tr.append(td); rows.replaceChildren(tr); };
  const p = online.me(); $("#me").innerHTML = p ? "You are <b></b>" : "You'll get a name when you find your first duel."; if (p) { $("#me b").textContent = p.name; $("#me").append(`, rating ${p.rating}`); }
  $("#rename").hidden = !p?.games; $("#rename").textContent = p?.chosen ? "Change name" : "Choose a name"; naming(false);
  if (!rows.children.length) line("Loading...");
  try {
    const list = await online.board(); if (!list.length) return line("No duels yet. Be the first.");
    rows.replaceChildren(...list.map((r, i) => { const tr = document.createElement("tr"); tr.className = r.id === p?.id ? "mine" : ""; tr.append(...[i + 1, r.name, r.rating, r.wins, r.losses].map((v) => { const td = document.createElement("td"); td.textContent = v; return td; })); return tr; }));
  } catch (e) { console.warn(e); line("The leaderboard can't be reached right now."); }
}
function naming(open) { $("#nameForm").hidden = !open; $("#meRow").hidden = open; if (open) { $("#nameBox").value = online.me().name; $("#nameBox").select(); } }
$("#rename").onclick = () => { $("#status").textContent = ""; naming(true); }; $("#nameCancel").onclick = () => { $("#status").textContent = ""; naming(false); $("#rename").focus(); };
$("#nameForm").onsubmit = async (e) => {
  e.preventDefault(); const save = $("#nameSave"); if (save.disabled) return; save.disabled = true;
  const error = await online.rename($("#nameBox").value); save.disabled = false; $("#status").textContent = error ?? "Name saved.";
  if (error) $("#nameBox").focus(); else { await showBoard(); if (!$("#lobby").hidden) $("#rename").focus(); }
};
function idle(text = "") { $("#rename").hidden = !online.me()?.games; stopQueue?.(); stopQueue = null; $("#status").textContent = text; $("#find").textContent = "Find a duel"; }
function openLobby(heading, text) { openMenu(heading, note.textContent, "lobby"); idle(text); showBoard(); }
function find() {
  if (stopQueue) return idle();
  unlock(); naming(false); $("#rename").hidden = true; $("#find").textContent = "Stop looking"; $("#status").textContent = "Connecting...";
  const hint = setTimeout(() => { if (stopQueue) $("#status").textContent = "Still looking. Someone else has to be online: send a friend the link."; }, 15000);
  stopQueue = online.queue({
    queued() { $("#status").textContent = "Looking for an opponent..."; showBoard(); $("#rename").hidden = true; },
    matched(seat) { clearTimeout(hint); stopQueue = null; $("#status").textContent = "Found one!"; $("#find").disabled = $("#back").disabled = true; link = online.joinDuel(seat, { message: fromServer, lost: () => { if (net) say("Reconnecting...", 30); } }); },
    failed(text) { clearTimeout(hint); idle(text); },
  });
}
function fromServer(msg) {
  if (msg.type === "start") {
    sound({ type: "show" }); if (document.hidden) document.title = "Duel found!";
    mode = "online"; players = msg.players; net = createReplica(msg.side, msg.m); match = net.match; ai = null; chosen = [null, null]; paused = false; freeze = bank = 0; lead = msg.lead; foeHere = true; renderer.clear(); names();
    [...pads.children].forEach((p, i) => { p.hidden = i !== net.side; }); document.body.classList.add("solo"); return toStage();
  }
  if (msg.type === "result" || msg.type === "gone") return finishOnline(msg);
  if (!net) return;
  if (msg.type === "foe") { foeHere = msg.here; if (foeHere) sound({ type: "locked" }); }
  if (msg.type === "back") say("", 0);
  const before = net.match, events = net.apply(msg); match = net.match; if (match !== before) renderer.clear();
  events.forEach(handle); if (events.length) freeze = 0;
  if (msg.type === "locked" && msg.who !== net.side) sound({ type: "locked" });
}
const WHY = { left: ["Your opponent left.", "You left the duel."], idle: ["Your opponent stopped playing.", "You missed three turns in a row."], ko: ["Good duel.", "Good duel."] };
function finishOnline(msg) {
  $("#find").disabled = $("#back").disabled = false; if (!net) return openLobby("Play online", "Your opponent never arrived. Try again.");
  if (panLeft) { panLeft = 1e-9; pan(1); }
  net.apply(msg).forEach(handle); match = net.match; const won = msg.winner === net.side, side = net.side; mode = null; net = link = null; lead = freeze = 0;
  if (msg.type === "gone") return openLobby("Connection lost", "The duel couldn't be recovered.");
  if (msg.winner === null) return openLobby("No winner", "That one doesn't count.");
  if (msg.points !== null) online.finished(msg.rating);
  openLobby(`${NAMES[msg.winner]} wins!`, `${WHY[msg.reason][won ? 0 : 1]} ${msg.points === null ? "The rating couldn't be saved." : `${msg.points > 0 ? "+" : ""}${msg.points} rating.`}`);
}
function quit(open) { if (panLeft) return; if (!open) { quitOpen = false; document.body.classList.remove("quitting"); closeMenu(); return; } openMenu("Leave?", note.textContent, "quit"); quitOpen = true; }
const TITLE = document.title; document.addEventListener("visibilitychange", () => { if (!document.hidden) document.title = TITLE; });
$("#online").hidden = !online.SERVER; $("#online").onclick = () => openLobby("Play online", "");
$("#find").onclick = find; $("#stay").onclick = () => quit(false);
$("#back").onclick = () => { idle(); title.textContent = "Lantern Duel"; view("home"); };
$("#leave").onclick = () => { if (!link.leave()) finishOnline({ type: "gone" }); }; // the server answers with the result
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
  if (hands && match.phase === "pick" && match.t >= RULES.showAt) return chosen[i] ?? vision.move(net ? 0 : i); // only what you show on "Show!" counts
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
  if (e.type === "matchEnd" && !net) { openMenu(`${NAMES[e.winner]} wins!`, "Good duel. Go again?"); mode = null; }
}
function paintHud() {
  const choosing = match.phase === "pick", left = RULES.pick - match.t, show = choosing && match.t >= RULES.showAt;
  match.f.forEach((f, i) => {
    const s = sides[i]; s.hp.style.transform = `scaleX(${f.hp / RULES.hp})`; s.meter.firstChild.style.transform = `scaleX(${f.meter})`; s.meter.classList.toggle("full", f.meter >= 1); s.pips.textContent = "●".repeat(f.wins);
    s.state.textContent = net && i !== net.side && !foeHere ? "Lost connection..." : choosing ? (f.pick || (net?.foeLocked && i !== net.side) ? "Locked in" : "Choosing...") : f.meter >= 1 ? "Super ready" : ""; s.state.classList.toggle("in", choosing && (!!f.pick || (!!net?.foeLocked && i !== net.side)));
    padButtons[i].forEach((b) => { b.disabled = !choosing || !!f.pick; });
  });
  const n = Math.max(1, Math.ceil(left)); clock.textContent = choosing ? (hands && show ? "Show!" : n) : ""; clock.classList.toggle("show", show);
  if (choosing && n !== lastTick) { lastTick = n; sound({ type: hands && show ? "show" : "tick" }); }
  const on = match.phase === "reveal" && match.t >= STAMP; document.body.classList.toggle("revealing", match.phase === "reveal"); hud.hidden = pads.hidden = match.phase === "reveal"; if (hands || quitOpen) pads.hidden = true; if (quitOpen) hud.hidden = true;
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
function stepOnline() { const out = net.pick(pickFor(net.side)); if (out) { link.send(out); sound({ type: "locked" }); } return net.step(DT); }
let prev = performance.now(), bank = 0; const DT = 1 / 60;
function loop(t) {
  const real = Math.max(0, (t - prev) / 1000), dt = Math.min(0.1, real); prev = t; // online, the clock keeps running while the tab is in the background
  if (hands) { const two = mode === "versus"; vision.update(two); $("#seen").textContent = two && match.phase === "pick" ? "Hidden" : vision.text(two); }
  if (!paused) {
    if (lead && (lead = Math.max(0, lead - real)) === 0 && !panLeft && match.phase === "intro") say("Round 1", RULES.intro);
    if (panLeft) pan(net ? real : dt);
    else if (lead) { /* both sides are getting ready */ }
    else if (freeze > 0) freeze -= dt;
    else if (mode) { bank += dt; while (bank >= DT && mode) { bank -= DT; (net ? stepOnline() : step(match, [pickFor(0), pickFor(1)], DT)).forEach(handle); if (freeze > 0) { bank = 0; break; } } }
    if (callLeft > 0 && (callLeft -= dt) <= 0) call.textContent = "";
    renderer.draw(match, freeze > 0 ? dt * 0.3 : dt, look);
  }
  if (mode && !paused && !panLeft) paintHud(); requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
if (import.meta.env.DEV) window.__duel = { get match() { return match; }, loadTracker: () => loadTracker(BASE) };
