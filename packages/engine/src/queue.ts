// Playability, court queues and "next match" (ENGINE.md section 9).
//
// Playability is derived, never stored (ARCHITECTURE.md section 3): a match becomes
// playable the moment its slots resolve and its entries are free, with no write anywhere.
//
// Readings the document left open:
//
// 1. Rest is counted in global queue slots, not per court. A slot is one position in the
//    overall playing order, so with four courts the four matches in slots 0 to 3 are
//    roughly simultaneous. Counting per court would let an entry play twice at once.
// 2. A match with unresolved entries carries no rest constraint, because there is nobody
//    to measure rest for yet. Knockout matches therefore queue freely and are checked
//    again by "next match" once their slots resolve.
// 3. A bye slot is not playable: there is nobody to play. The resolver advances that
//    pairing without a match, so this only guards hand-edited data.

import type { MatchStatus } from './types/common.ts';
import type { Resolved } from './resolver.ts';

export interface QueueInputMatch {
  readonly id: string;
  readonly number: number;
  readonly categoryId: string;
  /** Empty for knockout matches. */
  readonly groupId: string;
  readonly round: number;
  readonly isKnockout: boolean;
  readonly bracketPosition?: number;
  /** Resolved entry, or null while the slot is still a reference. */
  readonly entryA: string | null;
  readonly entryB: string | null;
  /** From the stage config. */
  readonly minRestSlots: number;
}

export interface QueueSlot {
  readonly matchId: string;
  readonly courtId: string;
  /** 1-based position within that court's queue. */
  readonly queueOrder: number;
  /** 0-based position in the overall playing order, which is what rest counts. */
  readonly globalSlot: number;
}

export interface QueuePlan {
  readonly slots: readonly QueueSlot[];
  readonly warnings: readonly string[];
}

export interface QueuedMatch {
  readonly id: string;
  readonly number: number;
  readonly courtId: string;
  readonly queueOrder: number;
  readonly status: MatchStatus;
  readonly a: Resolved;
  readonly b: Resolved;
  readonly minRestSlots: number;
}

export interface PlayabilityContext {
  /** Entry ID to the court it is currently playing on. */
  readonly liveEntryCourts: ReadonlyMap<string, string>;
  /** Entry ID to the global slot of its most recent match. */
  readonly lastSlotByEntry: ReadonlyMap<string, number>;
  /** The slot being considered, so rest can be measured against it. */
  readonly currentSlot: number;
  /** Display names, so a reason reads like "Arun & Bala are on court 2". */
  readonly entryNames?: ReadonlyMap<string, string>;
}

export type Playability =
  | { readonly playable: true }
  | { readonly playable: false; readonly reason: string };

export interface NextMatchResult {
  readonly next: QueuedMatch | null;
  /** Matches ahead of `next` in the queue that cannot be played, and why. */
  readonly blocked: readonly { readonly matchId: string; readonly reason: string }[];
}

const nameOf = (entryId: string, context: PlayabilityContext): string =>
  context.entryNames?.get(entryId) ?? entryId;

/** Why this match cannot start now, or that it can. */
export function matchPlayability(
  match: QueuedMatch,
  context: PlayabilityContext,
): Playability {
  if (match.status !== 'scheduled') {
    return { playable: false, reason: `This match is already ${match.status}` };
  }

  for (const slot of [match.a, match.b]) {
    if (slot.state === 'pending') {
      return { playable: false, reason: `Waiting for ${slot.label}` };
    }
    if (slot.state === 'bye') {
      return { playable: false, reason: 'This pairing is a bye, so there is no match' };
    }
  }

  const entries = [match.a, match.b]
    .filter((slot): slot is { state: 'entry'; entryId: string } => slot.state === 'entry')
    .map((slot) => slot.entryId);

  for (const entryId of entries) {
    const court = context.liveEntryCourts.get(entryId);
    if (court !== undefined) {
      return { playable: false, reason: `${nameOf(entryId, context)} are on court ${court}` };
    }
  }

  for (const entryId of entries) {
    const last = context.lastSlotByEntry.get(entryId);
    if (last === undefined) continue;
    const rested = context.currentSlot - last - 1;
    if (rested < match.minRestSlots) {
      const needed = match.minRestSlots - rested;
      return {
        playable: false,
        reason:
          `${nameOf(entryId, context)} need ${String(needed)} more ` +
          `${needed === 1 ? 'slot' : 'slots'} of rest`,
      };
    }
  }

  return { playable: true };
}

/**
 * The first playable match in a court's queue, plus the reason for each unplayable match
 * ahead of it, so the referee screen can explain itself rather than appearing stuck.
 */
export function nextMatch(
  queue: readonly QueuedMatch[],
  context: PlayabilityContext,
): NextMatchResult {
  const blocked: { matchId: string; reason: string }[] = [];
  const ordered = [...queue].sort((x, y) => x.queueOrder - y.queueOrder);

  for (const match of ordered) {
    const playability = matchPlayability(match, context);
    if (playability.playable) return { next: match, blocked };
    blocked.push({ matchId: match.id, reason: playability.reason });
  }

  return { next: null, blocked };
}

const entriesOf = (match: QueueInputMatch): string[] =>
  [match.entryA, match.entryB].filter((entry): entry is string => entry !== null);

/**
 * Rest warnings for an order of matches, used both when building queues and after an
 * admin reorders them.
 */
export function validateRest(ordered: readonly QueueInputMatch[]): string[] {
  const warnings: string[] = [];
  const lastSlot = new Map<string, number>();

  ordered.forEach((match, slot) => {
    for (const entry of entriesOf(match)) {
      const previous = lastSlot.get(entry);
      if (previous !== undefined) {
        const rested = slot - previous - 1;
        if (rested < match.minRestSlots) {
          warnings.push(
            `Match ${String(match.number)}: ${entry} has rested ${String(rested)} ` +
              `${rested === 1 ? 'slot' : 'slots'} but needs ${String(match.minRestSlots)}.`,
          );
        }
      }
      lastSlot.set(entry, slot);
    }
  });

  return warnings;
}

/** League and group matches by round, interleaving groups and categories. */
function leagueOrder(matches: readonly QueueInputMatch[]): QueueInputMatch[] {
  const buckets = new Map<string, QueueInputMatch[]>();
  for (const match of matches) {
    const key = `${match.categoryId}|${match.groupId}`;
    const bucket = buckets.get(key);
    if (bucket === undefined) buckets.set(key, [match]);
    else bucket.push(match);
  }

  const keys = [...buckets.keys()].sort();
  const rounds = [...new Set(matches.map((m) => m.round))].sort((x, y) => x - y);
  const ordered: QueueInputMatch[] = [];

  for (const round of rounds) {
    // One match from each bucket in turn, so groups and categories interleave.
    const perBucket = keys.map((key) =>
      (buckets.get(key) ?? [])
        .filter((match) => match.round === round)
        .sort((x, y) => x.number - y.number),
    );
    const deepest = Math.max(0, ...perBucket.map((list) => list.length));
    for (let index = 0; index < deepest; index += 1) {
      for (const list of perBucket) {
        const match = list[index];
        if (match !== undefined) ordered.push(match);
      }
    }
  }

  return ordered;
}

/** Knockout matches after the league matches, per category, in bracket order. */
function knockoutOrder(matches: readonly QueueInputMatch[]): QueueInputMatch[] {
  const categories = [...new Set(matches.map((m) => m.categoryId))].sort();
  const ordered: QueueInputMatch[] = [];
  for (const categoryId of categories) {
    ordered.push(
      ...matches
        .filter((match) => match.categoryId === categoryId)
        .sort(
          (x, y) =>
            x.round - y.round ||
            (x.bracketPosition ?? 0) - (y.bracketPosition ?? 0) ||
            x.number - y.number,
        ),
    );
  }
  return ordered;
}

/**
 * Builds court queues at draw lock.
 *
 * Candidates are ordered by round with groups and categories interleaved, then taken
 * greedily: the next match whose entries have rested enough, or the earliest remaining
 * one with a warning when none qualifies. Courts are assigned round-robin in queue
 * order.
 */
export function buildCourtQueues(
  matches: readonly QueueInputMatch[],
  courtIds: readonly string[],
): QueuePlan {
  if (courtIds.length === 0) {
    return { slots: [], warnings: ['No courts are configured, so no queue can be built.'] };
  }

  // Two phases, so greedy rest-filling can never pull a knockout match ahead of a
  // league match of the same category. Within a phase the greedy choice is free.
  const phases = [
    leagueOrder(matches.filter((match) => !match.isKnockout)),
    knockoutOrder(matches.filter((match) => match.isKnockout)),
  ];

  const warnings: string[] = [];
  const lastSlot = new Map<string, number>();
  const slots: QueueSlot[] = [];
  const queueOrderByCourt = new Map<string, number>();
  const remaining: QueueInputMatch[] = [];

  for (const phase of phases) {
    remaining.push(...phase);
    while (remaining.length > 0) {
      const slot = slots.length;

      const restedEnough = (match: QueueInputMatch): boolean =>
        entriesOf(match).every((entry) => {
          const previous = lastSlot.get(entry);
          return previous === undefined || slot - previous - 1 >= match.minRestSlots;
        });

      let index = remaining.findIndex(restedEnough);
      if (index === -1) {
        // Nothing has rested enough: take the earliest and say so, rather than stalling.
        index = 0;
        const match = remaining[0];
        if (match !== undefined) {
          warnings.push(
            `Match ${String(match.number)} is queued without the required rest of ` +
              `${String(match.minRestSlots)} ${match.minRestSlots === 1 ? 'slot' : 'slots'}; ` +
              'no other match was ready at that point in the queue.',
          );
        }
      }

      const [match] = remaining.splice(index, 1);
      if (match === undefined) break;

      const courtId = courtIds[slot % courtIds.length] as string;
      const queueOrder = (queueOrderByCourt.get(courtId) ?? 0) + 1;
      queueOrderByCourt.set(courtId, queueOrder);

      slots.push({ matchId: match.id, courtId, queueOrder, globalSlot: slot });
      for (const entry of entriesOf(match)) lastSlot.set(entry, slot);
    }
  }

  return { slots, warnings };
}
