// A small seeded random number generator (mulberry32): the same seed gives the same circuit
// decoration, the same rival pace jitter and the same screenshot, which is what makes the
// screenshot scenes repeatable.

export function createSeededRandom(seed) {
  let state = seed | 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number in [min, max) from a seeded generator. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min));
}

/** Pick one entry of an array from a seeded generator. */
export function randomPick(random, entries) {
  return entries[Math.floor(random() * entries.length)];
}
