// Everything a screen derives from a tournament's stored documents: group tables, the
// qualifiers' overall seed order, and what every match slot resolves to.
//
// This used to be assembled separately in three places (the public pages, the referee
// queue and the admin control page), and they had drifted apart in two ways that broke the
// knockout:
//
// 1. None of them gave the resolver the seed order, so a slot that points at "Seed 3" (the
//    default, standard seeding) stayed pending for ever, however many groups were finalized.
// 2. A "Group A, 1st" slot was resolved from the group's *draw order* unless an admin had
//    recorded a tie decision, rather than from the table, so crossover seeding placed the
//    wrong team whenever nobody happened to be tied.
//
// One function, with tests, so the three cannot disagree again.

import { computeQualifiers } from './qualification.ts';
import { resolveMatches, stageKey, type MatchResolution } from './resolver.ts';
import { computeStandings, type StandingsRow } from './standings.ts';
import type { Category, Entry, Group, Match } from './types/firestore.ts';

interface Row<T> {
  readonly id: string;
  readonly data: T;
}

export interface GroupStanding {
  readonly group: Row<Group>;
  readonly category: Category | null;
  readonly rows: readonly StandingsRow[];
  readonly needsAdminDecision: boolean;
}

export interface TournamentState {
  readonly standings: readonly GroupStanding[];
  /** Overall seed order per category stage (`stageKey`), so seed references can resolve. */
  readonly seedOrderByStage: ReadonlyMap<string, readonly string[]>;
  readonly resolutions: ReadonlyMap<string, MatchResolution>;
}

export interface TournamentStateInput {
  readonly categories: readonly Row<Category>[];
  readonly entries: readonly Row<Entry>[];
  readonly groups: readonly Row<Group>[];
  readonly matches: readonly Row<Match>[];
}

export function deriveTournamentState(input: TournamentStateInput): TournamentState {
  const { categories, entries, groups, matches } = input;
  const categoryById = new Map(categories.map((category) => [category.id, category.data]));

  const standings: GroupStanding[] = groups.map((group) => {
    const category = categoryById.get(group.data.categoryId) ?? null;
    const stage = category?.stages.find((candidate) => candidate.id === group.data.stageId);
    const tieBreaks =
      stage !== undefined && 'tieBreaks' in stage ? stage.tieBreaks : (['wins', 'pointDiff'] as const);
    const walkoverScoring =
      stage !== undefined && 'walkoverScoring' in stage ? stage.walkoverScoring : 'winOnly';

    const result = computeStandings(
      group.data.entryIds.map((entryId) => {
        const entry = entries.find((candidate) => candidate.id === entryId);
        return entry?.data.seed === undefined
          ? { id: entryId }
          : { id: entryId, seed: entry.data.seed };
      }),
      matches
        .filter((match) => match.data.groupId === group.id)
        .map((match) => ({
          stageId: match.data.stageId,
          groupId: match.data.groupId,
          entryA: match.data.playedEntryA ?? '',
          entryB: match.data.playedEntryB ?? '',
          status: match.data.status,
          games: match.data.result?.games ?? [],
          winner: match.data.result?.winner ?? null,
          rules: match.data.rules,
        })),
      {
        stageId: group.data.stageId,
        groupId: group.id,
        tieBreaks: [...tieBreaks],
        walkoverScoring,
        ...(group.data.tieDecisions === undefined ? {} : { tieDecisions: group.data.tieDecisions }),
      },
    );

    return { group, category, rows: result.rows, needsAdminDecision: result.needsAdminDecision };
  });

  // Qualification per stage, so a bracket's seedRank references can resolve.
  const seedOrderByStage = new Map<string, readonly string[]>();
  for (const key of new Set(
    groups.map((group) => stageKey(group.data.categoryId, group.data.stageId)),
  )) {
    const stageGroups = standings.filter(
      (entry) => stageKey(entry.group.data.categoryId, entry.group.data.stageId) === key,
    );
    const stageId = stageGroups[0]?.group.data.stageId ?? '';
    const stage = stageGroups[0]?.category?.stages.find((candidate) => candidate.id === stageId);
    const qualify = stage !== undefined && 'qualify' in stage ? stage.qualify : null;
    if (qualify === null) continue;

    const result = computeQualifiers(
      stageGroups.map((entry) => ({
        groupId: entry.group.id,
        finalized: entry.group.data.status === 'finalized',
        rows: entry.rows,
      })),
      qualify,
    );
    seedOrderByStage.set(
      key,
      result.qualifiers.map((qualifier) => qualifier.entryId),
    );
  }

  const rankedByGroup = new Map(
    standings.map((entry) => [entry.group.id, entry.rows.map((row) => row.entryId)]),
  );

  const resolutions = resolveMatches({
    matches: matches.map((match) => ({
      id: match.id,
      number: match.data.number,
      categoryId: match.data.categoryId,
      stageId: match.data.stageId,
      slotA: match.data.slotA,
      slotB: match.data.slotB,
      status: match.data.status,
      winner: match.data.result?.winner ?? null,
      games: match.data.result?.games ?? [],
      ...(match.data.playedEntryA === undefined ? {} : { playedEntryA: match.data.playedEntryA }),
      ...(match.data.playedEntryB === undefined ? {} : { playedEntryB: match.data.playedEntryB }),
    })),
    groups: groups.map((group) => ({
      id: group.id,
      name: group.data.name,
      categoryId: group.data.categoryId,
      stageId: group.data.stageId,
      finalized: group.data.status === 'finalized',
      // The table, which already applies any recorded tie decision, not the draw order.
      rankedEntryIds: rankedByGroup.get(group.id) ?? group.data.entryIds,
    })),
    seedOrderByStage,
  });

  return { standings, seedOrderByStage, resolutions };
}
