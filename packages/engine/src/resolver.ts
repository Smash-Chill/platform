// Resolver (ENGINE.md section 8, D-06).
//
// Turns slot references into entries, or into a readable "pending" label. Nothing here
// is stored: because every screen resolves from results, a corrected result fixes the
// whole bracket automatically (non-negotiable 5), and the only way a screen can show a
// stale name is by not calling this.
//
// Standings and qualification are inputs rather than recomputed here, so the app
// computes them once per tournament and this stays pure arithmetic over references.
//
// Readings the document left open:
//
// 1. A match's recorded played entries win over its slot resolution. The entries that
//    actually played are written at Start precisely so history is fixed (D-06); if a
//    later correction changes what the slots would resolve to, that is a conflict for
//    P2.10 to report, not something to paper over here.
// 2. A reference to a missing match or group stays pending with a label rather than
//    throwing. A screen holding partial data must still render.
// 3. A circular reference resolves to pending rather than recursing forever. It cannot
//    happen in a bracket this engine builds, but a hand-edited document could.

import type { MatchSide, MatchStatus, ScorePair } from './types/common.ts';
import type { SlotRef } from './types/firestore.ts';

/**
 * The key for one category's stage. Every category's stages share the same ids ("groups",
 * "ko"), so a stage id alone is ambiguous as soon as a tournament has two categories: it
 * made one category's knockout wait for every other category's groups, and made one
 * category's seed list overwrite another's. A caller with a single category and no
 * category id gets the bare stage id back.
 */
export const stageKey = (categoryId: string | undefined, stageId: string): string =>
  categoryId === undefined || categoryId === '' ? stageId : `${categoryId}/${stageId}`;

export interface ResolverMatch {
  readonly id: string;
  /** Display number, used in labels such as "Winner of M12". */
  readonly number: number;
  /** Which category the match belongs to; with the stage ID this locates its seed list. */
  readonly categoryId?: string;
  readonly stageId: string;
  readonly slotA: SlotRef;
  readonly slotB: SlotRef;
  readonly status: MatchStatus;
  readonly winner: MatchSide | null;
  /** Game scores, used to compare losing margins for a `bestLoserOf` slot. */
  readonly games?: readonly ScorePair[];
  /** Recorded at Start: who actually played. */
  readonly playedEntryA?: string;
  readonly playedEntryB?: string;
}

export interface ResolverGroup {
  readonly id: string;
  /** For example A1, used in labels such as "Group A1, 1st". */
  readonly name: string;
  readonly categoryId?: string;
  readonly stageId: string;
  readonly finalized: boolean;
  /** Entry IDs in final rank order, meaningful once finalized. */
  readonly rankedEntryIds: readonly string[];
}

export interface ResolverInput {
  readonly matches: readonly ResolverMatch[];
  readonly groups: readonly ResolverGroup[];
  /** Overall seed order per category stage (see `stageKey`) from qualification (P2.6); index 0 is seed 1. */
  readonly seedOrderByStage?: ReadonlyMap<string, readonly string[]>;
}

export type Resolved =
  | { readonly state: 'entry'; readonly entryId: string }
  | { readonly state: 'bye' }
  | { readonly state: 'pending'; readonly label: string };

export interface MatchResolution {
  readonly matchId: string;
  /** Effective: the recorded played entry when there is one, else the slot resolution. */
  readonly a: Resolved;
  readonly b: Resolved;
  /**
   * What the slot references resolve to *now*, ignoring what was recorded as played.
   *
   * Conflict detection (P2.10) compares this against the played entries. Without it the
   * comparison could never find anything, because `a` and `b` already prefer the played
   * entry in order to keep history fixed (D-06).
   */
  readonly slotA: Resolved;
  readonly slotB: Resolved;
  /** The entry that won, once known. A bye hands it to the other slot. */
  readonly winnerEntryId: string | null;
  readonly loserEntryId: string | null;
}

const RESULT_STATUSES = new Set<MatchStatus>(['done', 'walkover', 'retired']);

/** 1st, 2nd, 3rd, 4th, 11th, 21st: what a reader expects on a bracket. */
export function ordinal(value: number): string {
  const lastTwo = value % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${String(value)}th`;
  switch (value % 10) {
    case 1:
      return `${String(value)}st`;
    case 2:
      return `${String(value)}nd`;
    case 3:
      return `${String(value)}rd`;
    default:
      return `${String(value)}th`;
  }
}

/**
 * How narrowly a match was lost: the winner's points minus the loser's, over every game.
 * Smaller is better for the loser. A match with no scores (a walkover) counts as the
 * widest possible margin, so it never earns a place ahead of a match that was played.
 */
function losingMargin(match: ResolverMatch): number {
  const games = match.games ?? [];
  if (games.length === 0 || match.winner === null) return Number.MAX_SAFE_INTEGER;
  return games.reduce(
    (sum, [a, b]) => sum + (match.winner === 'A' ? a - b : b - a),
    0,
  );
}

/** Resolves every match's slots, and who won and lost where that is known. */
export function resolveMatches(input: ResolverInput): Map<string, MatchResolution> {
  const matchById = new Map(input.matches.map((match) => [match.id, match]));
  const groupById = new Map(input.groups.map((group) => [group.id, group]));

  const resolutions = new Map<string, MatchResolution>();
  const inProgress = new Set<string>();

  /** Whether every group of this category's stage has been finalized. */
  const stageFinalized = (categoryId: string, stageId: string): boolean => {
    const groups = input.groups.filter(
      (group) => group.stageId === stageId && (group.categoryId ?? '') === categoryId,
    );
    return groups.length > 0 && groups.every((group) => group.finalized);
  };

  const resolveSlot = (slot: SlotRef, categoryId: string): Resolved => {
    switch (slot.type) {
      case 'entry':
        return { state: 'entry', entryId: slot.entryId };

      case 'bye':
        return { state: 'bye' };

      case 'groupRank': {
        const group = groupById.get(slot.groupId);
        const label = `Group ${group?.name ?? slot.groupId}, ${ordinal(slot.rank)}`;
        if (group === undefined || !group.finalized) return { state: 'pending', label };
        const entryId = group.rankedEntryIds[slot.rank - 1];
        return entryId === undefined
          ? { state: 'pending', label }
          : { state: 'entry', entryId };
      }

      case 'seedRank': {
        const label = `Seed ${String(slot.seed)}`;
        if (!stageFinalized(categoryId, slot.stageId)) return { state: 'pending', label };
        const entryId = input.seedOrderByStage?.get(stageKey(categoryId, slot.stageId))?.[slot.seed - 1];
        return entryId === undefined
          ? { state: 'pending', label }
          : { state: 'entry', entryId };
      }

      case 'winnerOf':
      case 'loserOf': {
        const referenced = matchById.get(slot.matchId);
        const wantWinner = slot.type === 'winnerOf';
        if (referenced === undefined) {
          return {
            state: 'pending',
            label: `${wantWinner ? 'Winner' : 'Loser'} of an unknown match`,
          };
        }
        const label = `${wantWinner ? 'Winner' : 'Loser'} of M${String(referenced.number)}`;
        const outcome = resolveMatch(referenced);
        if (outcome === null) return { state: 'pending', label };
        const entryId = wantWinner ? outcome.winnerEntryId : outcome.loserEntryId;
        return entryId === null ? { state: 'pending', label } : { state: 'entry', entryId };
      }

      case 'bestLoserOf': {
        const label = 'Best losing team';
        const seedOrder = input.seedOrderByStage?.get(stageKey(categoryId, slot.stageId)) ?? [];
        const losers: { readonly entryId: string; readonly margin: number; readonly rank: number }[] = [];
        for (const matchId of slot.matchIds) {
          const referenced = matchById.get(matchId);
          if (referenced === undefined) return { state: 'pending', label };
          const outcome = resolveMatch(referenced);
          // Every match must be decided: the best loser is only known once all are.
          if (outcome === null || outcome.loserEntryId === null) return { state: 'pending', label };
          const rank = seedOrder.indexOf(outcome.loserEntryId);
          losers.push({
            entryId: outcome.loserEntryId,
            margin: losingMargin(referenced),
            rank: rank === -1 ? Number.MAX_SAFE_INTEGER : rank,
          });
        }
        const best = losers.sort((x, y) => x.margin - y.margin || x.rank - y.rank)[0];
        return best === undefined ? { state: 'pending', label } : { state: 'entry', entryId: best.entryId };
      }
    }
  };

  /** Resolves one match, memoised, returning null while a cycle is being followed. */
  function resolveMatch(match: ResolverMatch): MatchResolution | null {
    const existing = resolutions.get(match.id);
    if (existing !== undefined) return existing;
    if (inProgress.has(match.id)) return null;
    inProgress.add(match.id);

    const a = resolveSlot(match.slotA, match.categoryId ?? '');
    const b = resolveSlot(match.slotB, match.categoryId ?? '');

    // Recorded played entries take precedence: history is fixed at Start (D-06).
    const playedA = match.playedEntryA;
    const playedB = match.playedEntryB;
    const entryA = playedA ?? (a.state === 'entry' ? a.entryId : null);
    const entryB = playedB ?? (b.state === 'entry' ? b.entryId : null);

    let winnerEntryId: string | null = null;
    let loserEntryId: string | null = null;

    if (a.state === 'bye' && entryB !== null) {
      // A bye hands the pairing to the other slot with no result needed.
      winnerEntryId = entryB;
    } else if (b.state === 'bye' && entryA !== null) {
      winnerEntryId = entryA;
    } else if (RESULT_STATUSES.has(match.status) && match.winner !== null) {
      winnerEntryId = match.winner === 'A' ? entryA : entryB;
      loserEntryId = match.winner === 'A' ? entryB : entryA;
    }

    const resolution: MatchResolution = {
      matchId: match.id,
      a: playedA === undefined ? a : { state: 'entry', entryId: playedA },
      b: playedB === undefined ? b : { state: 'entry', entryId: playedB },
      slotA: a,
      slotB: b,
      winnerEntryId,
      loserEntryId,
    };

    inProgress.delete(match.id);
    resolutions.set(match.id, resolution);
    return resolution;
  }

  for (const match of input.matches) resolveMatch(match);
  return resolutions;
}
