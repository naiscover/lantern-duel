// Who plays whom, and what it does to their ratings. Pure functions.
export const START = 1000, K = 32;
/** The rating gap someone accepts grows with waiting, and after 10 seconds anyone will do. */
export const reach = (secs) => (secs >= 10 ? Infinity : 100 + 40 * secs);

/** queue: [{ id, rating, since }], times in seconds. Longest wait goes first and takes the closest rating in reach.
 *  Returns the pairs, and when to look again if people are still waiting apart. */
export function pair(queue, now) {
  const left = [...queue].sort((a, b) => a.since - b.since), pairs = [];
  for (let i = 0; i < left.length; i++) {
    const a = left[i], gap = (b) => Math.abs(a.rating - b.rating), limit = reach(now - a.since);
    const b = left.slice(i + 1).filter((x) => x.id !== a.id && gap(x) <= limit).sort((x, y) => gap(x) - gap(y))[0];
    if (b) { pairs.push([a, b]); left.splice(left.indexOf(b), 1); left.splice(i--, 1); }
  }
  return { pairs, again: new Set(left.map((p) => p.id)).size > 1 ? now + 1 : null };
}

/** Elo: points the winner takes from the loser. Beating someone stronger is worth more. */
export const stake = (winner, loser) => Math.max(1, Math.round(K * (1 - 1 / (1 + 10 ** ((loser - winner) / 400)))));

const A = ["Quiet", "Amber", "Paper", "Misty", "Velvet", "Silver", "Sleepy", "Brave", "Crimson", "Frosty", "Hidden", "Lucky", "Moonlit", "Restless", "Gentle", "Wild"];
const B = ["Lantern", "Fox", "Ember", "Comet", "Moth", "Drum", "Maple", "Crane", "Shrine", "Candle", "Raven", "Koi", "Mask", "Willow", "Spark", "Tanuki"];
/** Names are dealt out, not typed, so the public board needs no moderation and holds nothing personal. */
export const guestName = (rng = Math.random) => `${A[Math.floor(rng() * A.length)]} ${B[Math.floor(rng() * B.length)]} ${10 + Math.floor(rng() * 90)}`;
