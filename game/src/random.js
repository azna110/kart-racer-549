// Deterministic seeded RNG (mulberry32). The whole race — item rolls, AI
// wobble, decoration scatter — draws from seeded streams, never Math.random
// or the wall clock, so a given seed always plays the same race.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function rngRange(rng, lo, hi) { return lo + rng() * (hi - lo); }
export function rngPick(rng, list) { return list[Math.floor(rng() * list.length) % list.length]; }
