import { classify, createStabilizer } from "./gesture.js";
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const LINKS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
export const MOVE = { sign: "strike", palm: "guard", fist: "charge" };
const LABEL = { sign: "Strike", palm: "Guard", fist: "Charge" };

export async function loadTracker(base) {
  const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks(`${base}wasm`);
  const make = (delegate) => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numHands: 2 });
  const tracker = await make("GPU").catch(() => make("CPU"));
  // The first detection compiles everything and can take seconds, so do it here and not mid-duel.
  const blank = document.createElement("canvas"); blank.width = 640; blank.height = 480; blank.getContext("2d").fillRect(0, 0, 640, 480);
  tracker.detectForVideo(blank, performance.now());
  return tracker;
}

/** Video never leaves the page: frames go straight from the camera to the local tracker. */
export async function createVision({ video, dots, base }) {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });
  let tracker;
  try { tracker = await loadTracker(base); video.srcObject = stream; await video.play(); }
  catch (e) { stream.getTracks().forEach((t) => t.stop()); throw e; }
  const g = dots.getContext("2d"), stable = [createStabilizer(), createStabilizer()];
  let last = -1, held = [null, null];

  function update(twoPlayers) {
    if (video.readyState < 2 || video.currentTime === last) return;
    last = video.currentTime;
    const hands = tracker.detectForVideo(video, performance.now()).landmarks, aspect = video.videoWidth / video.videoHeight;
    // The preview is mirrored, so the player on the left of the picture is on the right of the raw frame.
    const pick = [null, null];
    for (const h of hands) { const i = twoPlayers && h[9].x < 0.5 ? 1 : 0, s = classify(h, aspect); if (!pick[i] || (!pick[i].s && s)) pick[i] = { s }; }
    [0, 1].forEach((i) => { const r = stable[i](pick[i]?.s ?? null); held[i] = r.sign; });
    g.clearRect(0, 0, dots.width, dots.height); g.lineWidth = 3;
    for (const h of hands) {
      g.strokeStyle = twoPlayers && h[9].x < 0.5 ? "#b56bff" : "#7fd8ff"; g.fillStyle = "#fff3dc";
      for (const l of LINKS) { g.beginPath(); l.forEach((k, j) => g[j ? "lineTo" : "moveTo"](h[k].x * dots.width, h[k].y * dots.height)); g.stroke(); }
      for (const p of h) g.fillRect(p.x * dots.width - 2, p.y * dots.height - 2, 5, 5);
    }
  }
  return {
    update, held,
    /** The move being signed right now, or null. */
    move: (i) => MOVE[held[i]] ?? null,
    text: (two) => (two ? [0, 1] : [0]).map((i) => LABEL[held[i]] || "...").join("  |  "),
  };
}
