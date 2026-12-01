// Fixtures for league and group stages (ENGINE.md section 2).
//
// The circle method: fix one slot and rotate the rest, which pairs every entry with
// every other exactly once over n-1 rounds. Taking the first k rounds therefore gives
// each entry k matches without any pair repeating.

import { createRandom, shuffle } from './random.ts';
import type { MatchesPerEntry } from './types/stage.ts';

export interface FixtureMatch {
  /** 1-based round number. */
  readonly round: number;
  readonly a: string;
  readonly b: string;
}

export interface FixtureReport {
  readonly matches: readonly FixtureMatch[];
  /** Rounds actually produced, after k was capped at the rounds available. */
  readonly rounds: number;
  /** Every entry appears, including one that rested in every round produced. */
  readonly matchesPerEntry: Readonly<Record<string, number>>;
  /** Highest count minus lowest. */
  readonly countSpread: number;
  /** Set when counts differ by more than one, for the admin to see before locking. */
  readonly warning: string | null;
}

/** An odd number of entries gets a bye placeholder, represented by null. */
type Slot = string | null;

function spreadOf(counts: Readonly<Record<string, number>>): number {
  const values = Object.values(counts);
  if (values.length === 0) return 0;
  return Math.max(...values) - Math.min(...values);
}

function warningFor(counts: Readonly<Record<string, number>>, spread: number): string | null {
  if (spread <= 1) return null;
  const values = Object.values(counts);
  return (
    `Entries play between ${String(Math.min(...values))} and ${String(Math.max(...values))} ` +
    'matches. Counts differ by more than one, so the stage is uneven.'
  );
}

/**
 * Round-by-round pairings for `entryIds`.
 *
 * The entry order is shuffled with the seed first, so a draw position does not decide
 * who you meet. The same seed always gives the same fixtures, which is what makes a
 * locked draw reproducible from `drawSeed`.
 *
 * `matchesPerEntry` of 'full' plays every round; a number k takes the first k rounds and
 * is capped at the rounds available.
 */
export function generateFixtures(
  entryIds: readonly string[],
  matchesPerEntry: MatchesPerEntry,
  seed: number,
): FixtureReport {
  const counts: Record<string, number> = {};
  for (const id of entryIds) counts[id] = 0;

  if (entryIds.length < 2) {
    return {
      matches: [],
      rounds: 0,
      matchesPerEntry: counts,
      countSpread: spreadOf(counts),
      warning: null,
    };
  }

  const random = createRandom(seed);
  const order: Slot[] = shuffle(entryIds, random);
  // Odd count: one entry rests each round, and its pairing with the bye is dropped.
  if (order.length % 2 === 1) order.push(null);

  const slots = order.length;
  const roundsAvailable = slots - 1;
  const roundsWanted =
    matchesPerEntry === 'full'
      ? roundsAvailable
      : Math.max(0, Math.min(matchesPerEntry, roundsAvailable));

  const matches: FixtureMatch[] = [];
  const list = [...order];

  for (let round = 1; round <= roundsWanted; round += 1) {
    for (let i = 0; i < slots / 2; i += 1) {
      const home = list[i] ?? null;
      const away = list[slots - 1 - i] ?? null;
      if (home !== null && away !== null) {
        matches.push({ round, a: home, b: away });
        counts[home] = (counts[home] ?? 0) + 1;
        counts[away] = (counts[away] ?? 0) + 1;
      }
    }

    // Rotate everything except the first slot: the circle method's single step.
    const popped = list.pop();
    list.splice(1, 0, popped === undefined ? null : popped);
  }

  const countSpread = spreadOf(counts);

  return {
    matches,
    rounds: roundsWanted,
    matchesPerEntry: counts,
    countSpread,
    warning: warningFor(counts, countSpread),
  };
}
