// Bracket with slot references (ENGINE.md section 7, D-06).
//
// Every knockout match exists from draw lock, with each side stored as a reference
// rather than an entry: "winner of match 12", "group A, 2nd", "overall seed 3". Screens
// resolve them from results (P2.8), so a corrected result fixes the whole bracket and no
// winner is ever copied into another document (non-negotiable 5).
//
// Match keys and real document IDs: this module emits its own stable keys (r1m1, r2m1,
// 3rd) and `winnerOf` and `loserOf` reference those keys. The caller creating the
// documents at draw lock (P6.8) substitutes the real match IDs as it writes them, since
// Firestore assigns IDs only on write.
//
// Readings the document left open:
//
// 1. With random seeding, byes still go to the top seed slots; only the qualifiers are
//    shuffled among the remaining slots. "Byes go to the top seeds" is stated for the
//    bracket, not for one seeding method.
// 2. A third-place match needs two semi-finals. With fewer entries there is no such
//    round, so it is skipped and a warning says so rather than inventing a reference.
// 3. Crossover places each runner-up in the half opposite its own group winner. That
//    alone guarantees no same-group pair in the first round, because a runner-up only
//    ever meets a winner from the other half or another runner-up from the other half.

import { createRandom, shuffle } from './random.ts';
import type { SlotRef } from './types/firestore.ts';
import type { Seeding } from './types/stage.ts';

export interface BracketQualifier {
  /** Overall seed from qualification (P2.6), 1 is the best. */
  readonly seed: number;
  readonly groupId: string;
  readonly groupRank: number;
}

export interface BracketOptions {
  readonly stageId: string;
  /** In seed order. */
  readonly qualifiers: readonly BracketQualifier[];
  readonly seeding: Seeding;
  readonly thirdPlace: boolean;
  /** Used by random seeding, so a locked bracket is reproducible. */
  readonly drawSeed: number;
}

export interface BracketMatch {
  /** Stable within this bracket; the caller maps it to a document ID at draw lock. */
  readonly key: string;
  /** 1 is the first knockout round. */
  readonly round: number;
  /** Final, SF, QF, R16, "Round of 32", or "3rd place". */
  readonly roundName: string;
  readonly bracketPosition: number;
  readonly slotA: SlotRef;
  readonly slotB: SlotRef;
}

export interface Placement {
  readonly seedSlot: number;
  readonly groupId: string;
  readonly groupRank: number;
  /** Which half of the draw, so crossover placement can be checked. */
  readonly half: 'A' | 'B';
}

export interface Bracket {
  readonly matches: readonly BracketMatch[];
  readonly bracketSize: number;
  /** Who sits in which seed slot; empty for standard seeding, which needs no mapping. */
  readonly placements: readonly Placement[];
  readonly warnings: readonly string[];
}

/**
 * Seed pairings for a bracket, in bracket order.
 *
 * Each match at size M splits into two at size 2M, taken in alternating order. For 16
 * this gives exactly the placement in ENGINE.md section 7: 1 v 16, 8 v 9, 5 v 12,
 * 4 v 13, 3 v 14, 6 v 11, 7 v 10, 2 v 15.
 */
export function seedPairs(size: number): [number, number][] {
  if (size < 2) return [];
  if (size === 2) return [[1, 2]];
  const half = size / 2;
  const previous = seedPairs(half);
  const result: [number, number][] = [];
  previous.forEach(([top], index) => {
    const first: [number, number] = [top, size + 1 - top];
    const second: [number, number] = [half + 1 - top, half + top];
    result.push(...(index % 2 === 0 ? [first, second] : [second, first]));
  });
  return result;
}

/** The bracket size a given number of qualifiers is padded up to. */
export function nextPowerOfTwo(count: number): number {
  let size = 2;
  while (size < count) size *= 2;
  return size;
}

/** Round names by the number of entries in that round. */
export function roundName(entries: number): string {
  switch (entries) {
    case 2:
      return 'Final';
    case 4:
      return 'SF';
    case 8:
      return 'QF';
    case 16:
      return 'R16';
    default:
      return `Round of ${String(entries)}`;
  }
}

/** Assigns qualifiers to seed slots, which is where the seeding methods differ. */
function placeQualifiers(
  options: BracketOptions,
  pairs: readonly [number, number][],
): { readonly bySeedSlot: Map<number, BracketQualifier>; readonly warnings: string[] } {
  const warnings: string[] = [];
  const bySeedSlot = new Map<number, BracketQualifier>();
  const count = options.qualifiers.length;

  const halfOfSlot = (slot: number): 'A' | 'B' => {
    const index = pairs.findIndex(([a, b]) => a === slot || b === slot);
    return index < pairs.length / 2 ? 'A' : 'B';
  };

  if (options.seeding === 'standard') {
    options.qualifiers.forEach((qualifier, index) => bySeedSlot.set(index + 1, qualifier));
    return { bySeedSlot, warnings };
  }

  if (options.seeding === 'random') {
    // Byes stay with the top slots; the qualifiers are shuffled among the rest.
    const random = createRandom(options.drawSeed);
    shuffle(options.qualifiers, random).forEach((qualifier, index) =>
      bySeedSlot.set(index + 1, qualifier),
    );
    return { bySeedSlot, warnings };
  }

  // Crossover: winners take the top slots, each runner-up goes to the opposite half.
  const winners = options.qualifiers.filter((q) => q.groupRank === 1);
  const others = options.qualifiers.filter((q) => q.groupRank !== 1);

  const slotOfGroupWinner = new Map<string, number>();
  winners.forEach((winner, index) => {
    const slot = index + 1;
    bySeedSlot.set(slot, winner);
    slotOfGroupWinner.set(winner.groupId, slot);
  });

  const available: number[] = [];
  for (let slot = winners.length + 1; slot <= count; slot += 1) available.push(slot);

  for (const qualifier of others) {
    const winnerSlot = slotOfGroupWinner.get(qualifier.groupId);
    const wanted =
      winnerSlot === undefined ? null : halfOfSlot(winnerSlot) === 'A' ? 'B' : 'A';

    let chosenIndex = wanted === null ? -1 : available.findIndex((slot) => halfOfSlot(slot) === wanted);
    if (chosenIndex === -1) {
      chosenIndex = 0;
      if (wanted !== null) {
        warnings.push(
          `No slot left in half ${wanted} for ${qualifier.groupId} rank ` +
            `${String(qualifier.groupRank)}; it shares a half with its group winner.`,
        );
      }
    }
    const slot = available.splice(chosenIndex, 1)[0];
    if (slot !== undefined) bySeedSlot.set(slot, qualifier);
  }

  return { bySeedSlot, warnings };
}

/** Builds every knockout match for a stage, with slot references. */
export function buildBracket(options: BracketOptions): Bracket {
  const count = options.qualifiers.length;
  if (count < 2) {
    return {
      matches: [],
      bracketSize: 0,
      placements: [],
      warnings: [`A knockout stage needs at least 2 qualifiers; got ${String(count)}.`],
    };
  }

  const bracketSize = nextPowerOfTwo(count);
  const pairs = seedPairs(bracketSize);
  const { bySeedSlot, warnings } = placeQualifiers(options, pairs);

  const halfOfSlot = (slot: number): 'A' | 'B' => {
    const index = pairs.findIndex(([a, b]) => a === slot || b === slot);
    return index < pairs.length / 2 ? 'A' : 'B';
  };

  const placements: Placement[] =
    options.seeding === 'standard'
      ? []
      : [...bySeedSlot.entries()]
          .sort(([x], [y]) => x - y)
          .map(([seedSlot, qualifier]) => ({
            seedSlot,
            groupId: qualifier.groupId,
            groupRank: qualifier.groupRank,
            half: halfOfSlot(seedSlot),
          }));

  /** The reference for a seed slot: a bye when nobody qualified into it. */
  const slotRef = (seedSlot: number): SlotRef => {
    const qualifier = bySeedSlot.get(seedSlot);
    if (qualifier === undefined) return { type: 'bye' };
    if (options.seeding === 'crossover') {
      return { type: 'groupRank', groupId: qualifier.groupId, rank: qualifier.groupRank };
    }
    return { type: 'seedRank', stageId: options.stageId, seed: qualifier.seed };
  };

  const matches: BracketMatch[] = [];

  // Round 1 from the seed pairs; later rounds from the previous round's outcomes.
  let round = 1;
  let entering = bracketSize;
  let outcomes: SlotRef[] = pairs.map(([a, b]) => {
    const left = slotRef(a);
    const right = slotRef(b);
    // A match against a bye is not created: the real side advances directly.
    if (left.type === 'bye') return right;
    if (right.type === 'bye') return left;
    const key = `r1m${String(matches.length + 1)}`;
    matches.push({
      key,
      round: 1,
      roundName: roundName(entering),
      bracketPosition: matches.length + 1,
      slotA: left,
      slotB: right,
    });
    return { type: 'winnerOf', matchId: key };
  });

  const semiFinalKeys: string[] = [];
  if (entering === 4) {
    for (const outcome of outcomes) {
      if (outcome.type === 'winnerOf') semiFinalKeys.push(outcome.matchId);
    }
  }

  while (outcomes.length > 1) {
    round += 1;
    entering /= 2;
    const name = roundName(entering);
    const next: SlotRef[] = [];
    let positionInRound = 0;

    for (let i = 0; i < outcomes.length; i += 2) {
      const left = outcomes[i] ?? { type: 'bye' as const };
      const right = outcomes[i + 1] ?? { type: 'bye' as const };
      if (left.type === 'bye') {
        next.push(right);
        continue;
      }
      if (right.type === 'bye') {
        next.push(left);
        continue;
      }
      positionInRound += 1;
      const key = `r${String(round)}m${String(positionInRound)}`;
      matches.push({
        key,
        round,
        roundName: name,
        bracketPosition: positionInRound,
        slotA: left,
        slotB: right,
      });
      next.push({ type: 'winnerOf', matchId: key });
    }

    if (name === 'SF') {
      semiFinalKeys.length = 0;
      for (const outcome of next) {
        if (outcome.type === 'winnerOf') semiFinalKeys.push(outcome.matchId);
      }
    }

    outcomes = next;
  }

  if (options.thirdPlace) {
    if (semiFinalKeys.length === 2) {
      const [first, second] = semiFinalKeys as [string, string];
      matches.push({
        key: '3rd',
        round: round + 1,
        roundName: '3rd place',
        bracketPosition: 1,
        slotA: { type: 'loserOf', matchId: first },
        slotB: { type: 'loserOf', matchId: second },
      });
    } else {
      warnings.push(
        'No third-place match: this bracket does not have two semi-finals to take ' +
          'losers from.',
      );
    }
  }

  return { matches, bracketSize, placements, warnings };
}
