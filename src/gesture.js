// Turns MediaPipe's 21 hand points into "sign" | "palm" | "fist" | null.
// "sign" covers both the fox (middle fingers pinched to the thumb) and the horns (middle fingers folded).
const WRIST = 0, THUMB = 4, MIDDLE_KNUCKLE = 9;
const FINGERS = { index: [6, 8], middle: [10, 12], ring: [14, 16], pinky: [18, 20] };

export function classify(lm, aspect = 4 / 3) {
  if (!lm || lm.length < 21) return null;
  const d = (a, b) => Math.hypot((lm[a].x - lm[b].x) * aspect, lm[a].y - lm[b].y);
  const size = d(WRIST, MIDDLE_KNUCKLE);
  if (size < 0.03) return null; // too small or too far to trust
  // Fingertip reach against its middle joint: above 1 is straight, below 1 is folded.
  const reach = {};
  for (const [k, [pip, tip]] of Object.entries(FINGERS)) reach[k] = d(WRIST, tip) / d(WRIST, pip);
  const up = (k) => reach[k] > 1.13;
  const outer = Math.min(reach.index, reach.pinky), inner = Math.max(reach.middle, reach.ring);
  const pinch = d(THUMB, FINGERS.middle[1]) < size * 0.4;
  if (up("index") && up("pinky") && (inner < outer - 0.12 || pinch)) return "sign";
  if (Object.keys(FINGERS).every(up)) return "palm";
  if (Object.values(reach).every((r) => r < 1.02)) return "fist";
  return null;
}

/** Needs the same answer for a few frames, so one bad frame can't cast a spell. */
export function createStabilizer(frames = 3) {
  let current = null, candidate = null, count = 0;
  return (raw) => {
    if (raw === candidate) count++;
    else { candidate = raw; count = 1; }
    const before = current;
    if (count >= frames) current = candidate;
    return { sign: current, entered: current !== before ? current : null };
  };
}
