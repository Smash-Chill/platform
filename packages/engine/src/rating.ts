// Rating (ENGINE.md section 4, D-15).
//
// An Elo-style number per player, used as draw strength so groups come out balanced.
// Pure arithmetic: ratings are recalculated when a tournament closes and can be rebuilt
// from all history, which is what makes a player merge safe.
//
// One tension in the document, resolved here. "K is 32 for players with fewer than 30
// rated matches, 24 after that" is a per-player rule, while the doubles bullet says
// "both players receive the same change". Those disagree when partners straddle 30
// matches. Read as: the change is not split or weighted between partners, each receives
// the full change for the side's result, using their own K. Partners with the same
// experience therefore move identically, which is the common case and what the listed
// test checks; a newcomer partnered with a veteran moves further than the veteran, which
// is the point of the K rule.

import type { Level, MatchSide, MatchStatus } from './types/common.ts';

/** Starting rating by self-declared level. */
export const STARTING_RATINGS: Readonly<Record<Level, number>> = {
  A: 1600,
  B: 1400,
  C: 1200,
  D: 1000,
};

/** Used when history mentions a player whose level is unknown. */
export const DEFAULT_LEVEL: Level = 'C';

export function startingRating(level: Level): number {
  return STARTING_RATINGS[level];
}

export interface PlayerRating {
  readonly rating: number;
  /** Rated matches played, which drives K. */
  readonly ratingMatches: number;
}

export interface RatedMatch {
  /** Player IDs on side A: one for singles, two for doubles. */
  readonly sideA: readonly string[];
  readonly sideB: readonly string[];
  readonly winner: MatchSide;
  readonly status: MatchStatus;
  /**
   * False when a retirement happened before the first point. A retirement after play
   * started is rated; a walkover never is.
   */
  readonly pointsPlayed: boolean;
}

/** Expected score for the first rating against the second. */
export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
}

export function kFactor(ratingMatches: number): number {
  return ratingMatches < 30 ? 32 : 24;
}

/** Walkovers, retirements before the first point, and anything unfinished are not rated. */
export function isRatedMatch(match: RatedMatch): boolean {
  switch (match.status) {
    case 'done':
      return true;
    case 'retired':
      return match.pointsPlayed;
    case 'walkover':
    case 'cancelled':
    case 'scheduled':
    case 'live':
      return false;
  }
}

function sideRating(
  ids: readonly string[],
  ratings: ReadonlyMap<string, PlayerRating>,
): number {
  let total = 0;
  for (const id of ids) {
    const entry = ratings.get(id);
    if (entry === undefined) {
      throw new Error(`Cannot rate the match: no rating for player "${id}" (missing)`);
    }
    total += entry.rating;
  }
  // A pair's rating is the average of its two players.
  return ids.length === 0 ? 0 : total / ids.length;
}

/**
 * Applies one match and returns a new map. An unrated match returns an unchanged copy,
 * so a caller can fold a whole tournament without checking first.
 */
export function applyRatedMatch(
  ratings: ReadonlyMap<string, PlayerRating>,
  match: RatedMatch,
): Map<string, PlayerRating> {
  const next = new Map(ratings);
  if (!isRatedMatch(match)) return next;

  const ratingA = sideRating(match.sideA, ratings);
  const ratingB = sideRating(match.sideB, ratings);
  const expectedA = expectedScore(ratingA, ratingB);

  const actualA = match.winner === 'A' ? 1 : 0;

  for (const [ids, expected, actual] of [
    [match.sideA, expectedA, actualA],
    [match.sideB, 1 - expectedA, 1 - actualA],
  ] as const) {
    for (const id of ids) {
      const current = ratings.get(id);
      if (current === undefined) continue;
      const change = kFactor(current.ratingMatches) * (actual - expected);
      next.set(id, {
        rating: current.rating + change,
        ratingMatches: current.ratingMatches + 1,
      });
    }
  }

  return next;
}

/**
 * Rebuilds every rating from the level baselines and the full match history, in the
 * order given. Used after a player merge, where the merged player's history changes and
 * stepwise updates can no longer be trusted (FR-PLY, P6.7).
 *
 * Order matters: Elo is path dependent, so matches must arrive in finish order.
 */
export function recalculateRatings(
  levels: ReadonlyMap<string, Level>,
  matches: readonly RatedMatch[],
): Map<string, PlayerRating> {
  let ratings = new Map<string, PlayerRating>();

  const start = (id: string): PlayerRating => ({
    rating: startingRating(levels.get(id) ?? DEFAULT_LEVEL),
    ratingMatches: 0,
  });

  for (const [id] of levels) ratings.set(id, start(id));

  for (const match of matches) {
    // History can mention a player with no level on record, for example one created by
    // an import. They begin at the baseline for DEFAULT_LEVEL rather than being skipped,
    // because dropping them would silently change their opponents' ratings too.
    for (const id of [...match.sideA, ...match.sideB]) {
      if (!ratings.has(id)) ratings.set(id, start(id));
    }
    ratings = applyRatedMatch(ratings, match);
  }

  return ratings;
}

/** Draw strength for an entry: the player's rating, or the pair's average. */
export function entryStrength(
  playerIds: readonly string[],
  ratings: ReadonlyMap<string, PlayerRating>,
): number {
  return sideRating(playerIds, ratings);
}
