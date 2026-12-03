// Seeded random number generator (mulberry32). Every deal in Vowel Tax comes
// from one of these, so a ?seed= in the URL reproduces the exact same rack
// sequence — that is what makes the staged screenshots deterministic.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickFrom(rng, pool) {
  return pool[Math.floor(rng() * pool.length)];
}
