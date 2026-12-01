// Seeded randomness.
//
// Every random choice in the engine takes a seed (CLAUDE.md conventions), so a draw can
// be reproduced from the seed stored on the group (`drawSeed` in DATA_MODEL.md). An
// admin who re-rolls a draw and an admin who reloads the page must see the same result,
// and a backup must be replayable years later. `Math.random` cannot do either.
//
// mulberry32: small, fast, and good enough for shuffling a draw. It is not for anything
// security-related; court PINs must come from a cryptographic source instead.

export type Random = () => number;

/** A generator for a seed. The same seed always yields the same sequence. */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let drawn = Math.imul(state ^ (state >>> 15), 1 | state);
    drawn = (drawn + Math.imul(drawn ^ (drawn >>> 7), 61 | drawn)) ^ drawn;
    return ((drawn ^ (drawn >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates, returning a new array and leaving the input untouched. */
export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i] as T;
    const b = result[j] as T;
    result[i] = b;
    result[j] = a;
  }
  return result;
}
