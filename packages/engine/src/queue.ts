// Playability, court queues and "next match" (ENGINE.md section 9).
//
// Playability is derived, never stored (ARCHITECTURE.md section 3): a match becomes
// playable the moment its slots resolve and its entries are free, with no write anywhere.
//
// Readings the document left open:
//
// 1. There is no rest rule. An earlier version made an entry sit out a number of queue
//    slots between matches. It was measured against the planned order, so when courts
//    finished out of order (normal at a real event) a team that had already played a
//    later slot was told it "needs 4 more slots of rest" and the court was stuck. Players
//    who are ready should be able to play; the only hard limit is that nobody is on two
//    courts at once.
// 2. A match with unresolved entries is not playable until its slots resolve.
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
}

export interface QueueSlot {
  readonly matchId: string;
  readonly courtId: string;
  /** 1-based position within that court's queue. */
  readonly queueOrder: number;
  /** 0-based position in the overall playing order. */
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
}

export interface PlayabilityContext {
  /** Entry ID to the court it is currently playing on. */
  readonly liveEntryCourts: ReadonlyMap<string, string>;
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

/**
 * Every match still to be played on a court, in queue order, each with whether it can
 * start now. The referee screen offers all of them: the queue says what was planned, not
 * what is allowed, so a referee can pick whichever match has its players ready.
 */
export function listPlayability(
  queue: readonly QueuedMatch[],
  context: PlayabilityContext,
): readonly { readonly match: QueuedMatch; readonly playability: Playability }[] {
  return [...queue]
    .filter((match) => match.status === 'scheduled')
    .sort((x, y) => x.queueOrder - y.queueOrder)
    .map((match) => ({ match, playability: matchPlayability(match, context) }));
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
 * Matches are ordered by round with groups and categories interleaved, then knockout
 * matches follow in bracket order. Courts are assigned round-robin in that order. The
 * queue is only a suggestion: a referee may start any playable match on their court
 * (ENGINE.md section 9), so late arrivals never hold a court up.
 */
export function buildCourtQueues(
  matches: readonly QueueInputMatch[],
  courtIds: readonly string[],
): QueuePlan {
  if (courtIds.length === 0) {
    return { slots: [], warnings: ['No courts are configured, so no queue can be built.'] };
  }

  const ordered = [
    ...leagueOrder(matches.filter((match) => !match.isKnockout)),
    ...knockoutOrder(matches.filter((match) => match.isKnockout)),
  ];

  const queueOrderByCourt = new Map<string, number>();
  const slots: QueueSlot[] = ordered.map((match, slot) => {
    const courtId = courtIds[slot % courtIds.length] as string;
    const queueOrder = (queueOrderByCourt.get(courtId) ?? 0) + 1;
    queueOrderByCourt.set(courtId, queueOrder);
    return { matchId: match.id, courtId, queueOrder, globalSlot: slot };
  });

  return { slots, warnings: [] };
}
