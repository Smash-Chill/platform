// Standings (ENGINE.md section 5).
//
// Standings are derived, never stored (ARCHITECTURE.md section 3), so every screen
// computes them from results with this function and they cannot drift apart.
//
// Readings the document left open:
//
// 1. A tied bucket shares the top rank, competition style: three entries level at the
//    front are all rank 1 and the next is rank 4. The `tied` flag says the order within
//    a bucket is not meaningful.
// 2. Within a tied bucket, entries are listed by seed and then by ID. That is what makes
//    "a group with no finished matches lists entries in seed order" fall out naturally,
//    and it keeps the table stable rather than depending on the caller's array order.
// 3. A tie-break of 'admin' stops further refinement: anything after it in the list is
//    unreachable, because the admin's decision is the last word.
// 4. Admin tie decisions are applied only to a bucket they fully cover. A partial
//    decision cannot order a bucket, so the tie stands and the admin is asked again.
// 5. For a retirement, every recorded game counts to whoever had more points in it,
//    including the game that was abandoned, and all recorded points count. That is the
//    document's "points as played".

import type { MatchSide, ScorePair } from './types/common.ts';
import type { ScoringRules, TieBreak, WalkoverScoring } from './types/stage.ts';

export interface StandingsEntry {
  readonly id: string;
  /** Admin-set seed, used to order entries that are still tied. */
  readonly seed?: number;
}

export interface StandingsMatch {
  readonly stageId: string;
  /** Empty for knockout matches, which never reach standings. */
  readonly groupId: string;
  /** The entries that actually played (`playedEntryA` and `playedEntryB`). */
  readonly entryA: string;
  readonly entryB: string;
  readonly status: string;
  /** Games as recorded. */
  readonly games: readonly ScorePair[];
  readonly winner: MatchSide | null;
  /** The match's rules snapshot, needed to credit a "full games" walkover. */
  readonly rules: ScoringRules;
}

export interface StandingsOptions {
  readonly stageId: string;
  readonly groupId: string;
  readonly tieBreaks: readonly TieBreak[];
  readonly walkoverScoring: WalkoverScoring;
  /** Entry IDs in the final order an admin chose, from `group.tieDecisions`. */
  readonly tieDecisions?: readonly string[];
}

export interface StandingsRow {
  readonly entryId: string;
  readonly played: number;
  readonly won: number;
  readonly lost: number;
  readonly gamesFor: number;
  readonly gamesAgainst: number;
  readonly pointsFor: number;
  readonly pointsAgainst: number;
  readonly pointDifference: number;
  /** Shared by every entry in a tied bucket. */
  readonly rank: number;
  /** True when this row's position within its rank is not decided. */
  readonly tied: boolean;
}

export interface StandingsResult {
  readonly rows: readonly StandingsRow[];
  /** True when 'admin' is a tie-break, a tie remains, and no decision covers it. */
  readonly needsAdminDecision: boolean;
}

interface Stats {
  entryId: string;
  played: number;
  won: number;
  lost: number;
  gamesFor: number;
  gamesAgainst: number;
  pointsFor: number;
  pointsAgainst: number;
}

const COUNTED_STATUSES = new Set(['done', 'walkover', 'retired']);

function emptyStats(entryId: string): Stats {
  return {
    entryId,
    played: 0,
    won: 0,
    lost: 0,
    gamesFor: 0,
    gamesAgainst: 0,
    pointsFor: 0,
    pointsAgainst: 0,
  };
}

/** Games a side must win, so a "full games" walkover credits the right number. */
function gamesNeeded(rules: ScoringRules): number {
  return Math.floor(rules.bestOf / 2) + 1;
}

/**
 * Matches that belong to this group and count towards the table. Anything else is
 * ignored rather than rejected: a screen holds every match of the tournament and must
 * never fail because an unrelated one looks odd.
 */
function relevantMatches(
  matches: readonly StandingsMatch[],
  options: StandingsOptions,
  known: ReadonlySet<string>,
): StandingsMatch[] {
  return matches.filter(
    (match) =>
      match.stageId === options.stageId &&
      match.groupId === options.groupId &&
      COUNTED_STATUSES.has(match.status) &&
      match.winner !== null &&
      known.has(match.entryA) &&
      known.has(match.entryB),
  );
}

function accumulate(
  stats: Map<string, Stats>,
  matches: readonly StandingsMatch[],
  walkoverScoring: WalkoverScoring,
): void {
  for (const match of matches) {
    const a = stats.get(match.entryA);
    const b = stats.get(match.entryB);
    if (a === undefined || b === undefined) continue;

    a.played += 1;
    b.played += 1;

    const winner = match.winner === 'A' ? a : b;
    const loser = match.winner === 'A' ? b : a;
    winner.won += 1;
    loser.lost += 1;

    if (match.status === 'walkover') {
      if (walkoverScoring === 'fullGames') {
        const needed = gamesNeeded(match.rules);
        const points = match.rules.pointsToWin * needed;
        winner.gamesFor += needed;
        winner.pointsFor += points;
        loser.gamesAgainst += needed;
        loser.pointsAgainst += points;
      }
      // "Win only" adds no games and no points, so a walkover cannot distort point
      // difference (D-12).
      continue;
    }

    for (const [scoreA, scoreB] of match.games) {
      a.pointsFor += scoreA;
      a.pointsAgainst += scoreB;
      b.pointsFor += scoreB;
      b.pointsAgainst += scoreA;
      if (scoreA > scoreB) {
        a.gamesFor += 1;
        b.gamesAgainst += 1;
      } else if (scoreB > scoreA) {
        b.gamesFor += 1;
        a.gamesAgainst += 1;
      }
    }
  }
}

function seedThenId(entries: readonly StandingsEntry[]): StandingsEntry[] {
  return [...entries].sort((x, y) => {
    const xSeed = x.seed ?? Number.POSITIVE_INFINITY;
    const ySeed = y.seed ?? Number.POSITIVE_INFINITY;
    if (xSeed !== ySeed) return xSeed - ySeed;
    return x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
  });
}

function numericKey(stats: Stats, tieBreak: TieBreak): number {
  switch (tieBreak) {
    case 'wins':
      return stats.won;
    case 'pointDiff':
      return stats.pointsFor - stats.pointsAgainst;
    case 'pointsFor':
      return stats.pointsFor;
    case 'gameDiff':
      return stats.gamesFor - stats.gamesAgainst;
    case 'headToHead':
    case 'admin':
      return 0;
  }
}

/** Splits a bucket by a numeric criterion, highest first, keeping the existing order. */
function splitByKey(bucket: readonly string[], key: (id: string) => number): string[][] {
  const sorted = [...bucket].sort((x, y) => key(y) - key(x));
  const result: string[][] = [];
  let current: string[] = [];
  let currentKey: number | null = null;

  for (const id of sorted) {
    const value = key(id);
    if (currentKey === null || value === currentKey) {
      current.push(id);
    } else {
      result.push(current);
      current = [id];
    }
    currentKey = value;
  }
  if (current.length > 0) result.push(current);
  return result;
}

/**
 * Head-to-head between exactly two entries: who won their meetings, then the point
 * difference in those meetings. The document restricts this to two entries, because with
 * three a cycle has no winner and the next tie-break is the honest answer.
 */
function splitByHeadToHead(bucket: readonly string[], matches: readonly StandingsMatch[]): string[][] {
  if (bucket.length !== 2) return [[...bucket]];
  const [first, second] = bucket as [string, string];

  let firstWins = 0;
  let secondWins = 0;
  let firstPoints = 0;
  let secondPoints = 0;

  for (const match of matches) {
    const pair = [match.entryA, match.entryB];
    if (!pair.includes(first) || !pair.includes(second)) continue;

    const firstIsA = match.entryA === first;
    const firstWon = (match.winner === 'A') === firstIsA;
    if (firstWon) firstWins += 1;
    else secondWins += 1;

    for (const [scoreA, scoreB] of match.games) {
      firstPoints += firstIsA ? scoreA : scoreB;
      secondPoints += firstIsA ? scoreB : scoreA;
    }
  }

  if (firstWins !== secondWins) {
    return firstWins > secondWins ? [[first], [second]] : [[second], [first]];
  }
  if (firstPoints !== secondPoints) {
    return firstPoints > secondPoints ? [[first], [second]] : [[second], [first]];
  }
  return [[...bucket]];
}

/** Applies an admin decision to any bucket it fully covers. */
function applyTieDecisions(buckets: string[][], decisions: readonly string[]): string[][] {
  const position = new Map(decisions.map((id, index) => [id, index]));
  const result: string[][] = [];

  for (const bucket of buckets) {
    if (bucket.length < 2 || !bucket.every((id) => position.has(id))) {
      result.push(bucket);
      continue;
    }
    const ordered = [...bucket].sort(
      (x, y) => (position.get(x) ?? 0) - (position.get(y) ?? 0),
    );
    for (const id of ordered) result.push([id]);
  }

  return result;
}

/** The ranked table for one group. */
export function computeStandings(
  entries: readonly StandingsEntry[],
  matches: readonly StandingsMatch[],
  options: StandingsOptions,
): StandingsResult {
  const known = new Set(entries.map((e) => e.id));
  const counted = relevantMatches(matches, options, known);

  const stats = new Map<string, Stats>();
  for (const e of entries) stats.set(e.id, emptyStats(e.id));
  accumulate(stats, counted, options.walkoverScoring);

  let buckets: string[][] = [seedThenId(entries).map((e) => e.id)];
  let adminRequested = false;

  for (const tieBreak of options.tieBreaks) {
    if (tieBreak === 'admin') {
      // Nothing after 'admin' can apply: the admin's decision is the last word.
      adminRequested = true;
      break;
    }

    const next: string[][] = [];
    for (const bucket of buckets) {
      if (bucket.length < 2) {
        next.push(bucket);
      } else if (tieBreak === 'headToHead') {
        next.push(...splitByHeadToHead(bucket, counted));
      } else {
        next.push(
          ...splitByKey(bucket, (id) => {
            const row = stats.get(id);
            return row === undefined ? 0 : numericKey(row, tieBreak);
          }),
        );
      }
    }
    buckets = next;
  }

  if (options.tieDecisions !== undefined && options.tieDecisions.length > 0) {
    buckets = applyTieDecisions(buckets, options.tieDecisions);
  }

  const rows: StandingsRow[] = [];
  let position = 0;
  for (const bucket of buckets) {
    const rank = position + 1;
    for (const id of bucket) {
      const row = stats.get(id) ?? emptyStats(id);
      rows.push({
        entryId: id,
        played: row.played,
        won: row.won,
        lost: row.lost,
        gamesFor: row.gamesFor,
        gamesAgainst: row.gamesAgainst,
        pointsFor: row.pointsFor,
        pointsAgainst: row.pointsAgainst,
        pointDifference: row.pointsFor - row.pointsAgainst,
        rank,
        tied: bucket.length > 1,
      });
    }
    position += bucket.length;
  }

  return {
    rows,
    needsAdminDecision: adminRequested && buckets.some((bucket) => bucket.length > 1),
  };
}
