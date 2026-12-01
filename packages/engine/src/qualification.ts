// Qualification (ENGINE.md section 6).
//
// Who goes through from the group stage, and in what overall seed order, so the bracket's
// seedRank slot references can resolve (D-06).
//
// Comparisons across groups are per match, not raw totals. Groups differ in size (46
// entries in 6 groups gives four groups of 8 and two of 7), so a raw point difference
// would reward whoever had an extra match to run up.
//
// Readings the document left open:
//
// 1. Only finalized groups count. An unfinalized group is reported in `pendingGroups`
//    rather than guessed at, which is what lets a screen show provisional marks
//    separately (ENGINE.md section 5).
// 2. A finalized group whose qualifying places are still tied is reported in
//    `unresolvedGroups` and contributes nobody. Finalizing is meant to resolve ties, so
//    this is a data problem an admin must see, not something to break arbitrarily.
// 3. When two records are identical in every compared figure, the order falls back to
//    group ID then entry ID, so the seeding is reproducible rather than dependent on the
//    order the caller passed the tables in.

import type { StandingsRow } from './standings.ts';
import type { QualifyConfig } from './types/stage.ts';

export interface GroupTable {
  readonly groupId: string;
  /** Group positions resolve only after an admin finalizes the group (FR-RES-4). */
  readonly finalized: boolean;
  /** Rows from `computeStandings`, in rank order. */
  readonly rows: readonly StandingsRow[];
}

export interface Qualifier {
  readonly entryId: string;
  readonly groupId: string;
  readonly groupRank: number;
  /** 1-based overall seed, which `seedRank` slot references point at. */
  readonly seed: number;
  /** True when this entry came through on record rather than on group position. */
  readonly viaBestRunnerUp: boolean;
}

export interface QualificationResult {
  readonly qualifiers: readonly Qualifier[];
  /** Groups not yet finalized, so their entries cannot qualify. */
  readonly pendingGroups: readonly string[];
  /** Finalized groups whose qualifying places are still tied. */
  readonly unresolvedGroups: readonly string[];
}

interface Candidate {
  readonly row: StandingsRow;
  readonly groupId: string;
}

/** Per-match figures, in the order the document states them. */
function comparisonKeys(row: StandingsRow): readonly number[] {
  const played = row.played;
  if (played === 0) return [0, 0, 0];
  return [
    row.won / played,
    (row.pointsFor - row.pointsAgainst) / played,
    row.pointsFor / played,
  ];
}

/** Better record first; identical records fall back to group then entry ID. */
function byRecord(x: Candidate, y: Candidate): number {
  const xKeys = comparisonKeys(x.row);
  const yKeys = comparisonKeys(y.row);
  for (let i = 0; i < xKeys.length; i += 1) {
    const difference = (yKeys[i] ?? 0) - (xKeys[i] ?? 0);
    if (difference !== 0) return difference;
  }
  if (x.groupId !== y.groupId) return x.groupId < y.groupId ? -1 : 1;
  return x.row.entryId < y.row.entryId ? -1 : x.row.entryId > y.row.entryId ? 1 : 0;
}

/**
 * Qualifiers with their group, group rank and overall seed.
 *
 * Seed order is every group winner by record, then every second place by record, and so
 * on through `perGroup`, then the best runners-up.
 */
export function computeQualifiers(
  tables: readonly GroupTable[],
  qualify: QualifyConfig,
): QualificationResult {
  const pendingGroups: string[] = [];
  const unresolvedGroups: string[] = [];
  const eligible: GroupTable[] = [];

  for (const table of tables) {
    if (!table.finalized) {
      pendingGroups.push(table.groupId);
      continue;
    }
    // A tie at or above the runner-up place makes qualification ambiguous.
    const boundary = qualify.perGroup + (qualify.bestRunnersUp > 0 ? 1 : 0);
    if (table.rows.some((row) => row.tied && row.rank <= boundary)) {
      unresolvedGroups.push(table.groupId);
      continue;
    }
    eligible.push(table);
  }

  const qualifiers: Qualifier[] = [];

  // Tier by tier: all winners, then all second places, and so on.
  for (let place = 1; place <= qualify.perGroup; place += 1) {
    const tier: Candidate[] = [];
    for (const table of eligible) {
      for (const row of table.rows) {
        if (row.rank === place) tier.push({ row, groupId: table.groupId });
      }
    }
    tier.sort(byRecord);
    for (const candidate of tier) {
      qualifiers.push({
        entryId: candidate.row.entryId,
        groupId: candidate.groupId,
        groupRank: candidate.row.rank,
        seed: qualifiers.length + 1,
        viaBestRunnerUp: false,
      });
    }
  }

  // Then the best of the next place down, across groups.
  if (qualify.bestRunnersUp > 0) {
    const nextPlace = qualify.perGroup + 1;
    const runnersUp: Candidate[] = [];
    for (const table of eligible) {
      for (const row of table.rows) {
        if (row.rank === nextPlace) runnersUp.push({ row, groupId: table.groupId });
      }
    }
    runnersUp.sort(byRecord);
    for (const candidate of runnersUp.slice(0, qualify.bestRunnersUp)) {
      qualifiers.push({
        entryId: candidate.row.entryId,
        groupId: candidate.groupId,
        groupRank: candidate.row.rank,
        seed: qualifiers.length + 1,
        viaBestRunnerUp: true,
      });
    }
  }

  return { qualifiers, pendingGroups, unresolvedGroups };
}
