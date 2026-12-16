// Doomsday Showdown format (ENGINE.md section 12).
//
// 16 teams play four round-robin groups, the top three of each go into a second round of
// three groups, and the top two of those six play knockouts 1 v 6, 2 v 5, 3 v 4. The
// three winners and the best losing team reach the semi-finals.
//
// Two things here are specific to this format and not covered by the general engine:
//
// 1. The Round 2 draw. Twelve teams go into three groups of four, and each group must hold
//    teams from four different Round 1 groups. With four winners and three groups, two
//    winners must share a group; a seeded shuffle decides which two, and which Round 2 group
//    they land in, rather than always placing the same two Round 1 groups together.
// 2. The bracket. Six qualifiers do not fit the standard seeding, which would give seeds 1
//    and 2 a bye, so it is built here.

import { createRandom, shuffle } from './random.ts';
import type { BracketMatch } from './bracket.ts';

/** Round 1 groups drawn into Round 2, and teams taken from each. */
export const ROUND_ONE_GROUPS = 4;
export const ROUND_ONE_QUALIFIERS = 3;
export const ROUND_TWO_GROUPS = 3;

/**
 * The shape of the three Round 2 groups, in terms of four Round 1 groups L0..L3.
 * Each entry is [Round 1 group, rank] with rank 1 for the winner. Every Round 2 group
 * holds four different Round 1 groups, and ranks are spread: one group holds two winners,
 * one two runners-up, one two thirds.
 */
const ROUND_TWO_SHAPE: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 1], [3, 1], [1, 2], [2, 3]],
  [[1, 1], [2, 2], [0, 2], [3, 3]],
  [[2, 1], [3, 2], [0, 3], [1, 3]],
];

/**
 * Proposes the three Round 2 groups.
 *
 * `roundOneGroups` is each Round 1 group's entry IDs in final rank order; only the top
 * three of each are used. The same seed always gives the same proposal.
 */
export function proposeRoundTwoGroups(
  roundOneGroups: readonly (readonly string[])[],
  seed: number,
): string[][] {
  if (roundOneGroups.length !== ROUND_ONE_GROUPS) {
    throw new Error(`Round 2 needs ${String(ROUND_ONE_GROUPS)} Round 1 groups, got ${String(roundOneGroups.length)}.`);
  }
  for (const group of roundOneGroups) {
    if (group.length < ROUND_ONE_QUALIFIERS) {
      throw new Error(`Each Round 1 group needs at least ${String(ROUND_ONE_QUALIFIERS)} teams.`);
    }
  }

  const random = createRandom(seed);
  // Which Round 1 group plays the part of L0..L3 decides which two winners share a group.
  const labelled = shuffle(roundOneGroups, random);
  // Which of the three Round 2 groups each shape becomes.
  const placement = shuffle([0, 1, 2], random);

  const built = ROUND_TWO_SHAPE.map((shape) =>
    shape.map(([label, rank]) => {
      const entryId = labelled[label]?.[rank - 1];
      if (entryId === undefined) throw new Error('Round 2 draw is missing a qualifier.');
      return entryId;
    }),
  );
  return placement.map((shapeIndex) => [...(built[shapeIndex] ?? [])]);
}

/**
 * The knockout rounds after Round 2, as bracket matches with slot references.
 *
 * `stageId` is the Round 2 groups stage, whose overall seed order seeds the six teams.
 * The semi-finals take the three quarter-final winners and the best losing team.
 */
export function buildDoomsdayKnockout(stageId: string): BracketMatch[] {
  const seed = (value: number) => ({ type: 'seedRank' as const, stageId, seed: value });
  const quarterFinals = ['r1m1', 'r1m2', 'r1m3'];
  return [
    { key: 'r1m1', round: 1, roundName: 'QF', bracketPosition: 1, slotA: seed(1), slotB: seed(6) },
    { key: 'r1m2', round: 1, roundName: 'QF', bracketPosition: 2, slotA: seed(2), slotB: seed(5) },
    { key: 'r1m3', round: 1, roundName: 'QF', bracketPosition: 3, slotA: seed(3), slotB: seed(4) },
    {
      key: 'r2m1',
      round: 2,
      roundName: 'SF',
      bracketPosition: 1,
      slotA: { type: 'winnerOf', matchId: 'r1m1' },
      slotB: { type: 'bestLoserOf', matchIds: quarterFinals, stageId },
    },
    {
      key: 'r2m2',
      round: 2,
      roundName: 'SF',
      bracketPosition: 2,
      slotA: { type: 'winnerOf', matchId: 'r1m2' },
      slotB: { type: 'winnerOf', matchId: 'r1m3' },
    },
    {
      key: 'r3m1',
      round: 3,
      roundName: 'Final',
      bracketPosition: 1,
      slotA: { type: 'winnerOf', matchId: 'r2m1' },
      slotB: { type: 'winnerOf', matchId: 'r2m2' },
    },
  ];
}
