// Conflict detection (ENGINE.md section 10, D-06, D-07).
//
// Everything downstream of a result is derived, which is what makes a correction safe
// (non-negotiable 5). The one thing a correction cannot undo is a match that has already
// been played: if correcting a quarter-final changes who should have played the
// semi-final, the semi-final still happened with the old pair. That is a conflict for an
// admin to resolve, and detecting it is this module's job.
//
// Readings the document left open:
//
// 1. Only started or finished matches are compared. A scheduled match has no recorded
//    entries, so there is nothing to disagree with.
// 2. A slot that no longer resolves at all (its feeder was reopened) is a conflict too,
//    not silently ignored: the match was played against somebody the bracket can no
//    longer justify.
// 3. Stale referee writes are passed in rather than detected here. Only the app knows a
//    write was rejected for a stale version (D-07); the engine's job is to put it in the
//    same list so one screen shows everything an admin must deal with.

import type { MatchStatus } from './types/common.ts';
import type { MatchResolution } from './resolver.ts';

export type ConflictKind =
  | 'playedEntryChanged'
  | 'playedEntryUnresolved'
  | 'entryInTwoLiveMatches'
  | 'claimChanged'
  | 'staleWrite';

export interface Conflict {
  readonly kind: ConflictKind;
  /** The match an admin should open, where there is one. */
  readonly matchId: string | null;
  readonly courtId?: string;
  /** Written for an admin to read on the control page. */
  readonly message: string;
}

export interface ConflictMatch {
  readonly id: string;
  readonly number: number;
  readonly status: MatchStatus;
  readonly courtId: string;
  /** Recorded at Start: who actually played. */
  readonly playedEntryA?: string;
  readonly playedEntryB?: string;
}

export interface CourtClaimState {
  readonly courtId: string;
  /** The device holding the court now. */
  readonly deviceId: string;
}

export interface ConflictInput {
  readonly matches: readonly ConflictMatch[];
  /** From `resolveMatches`, keyed by match ID. */
  readonly resolutions: ReadonlyMap<string, MatchResolution>;
  /** Display names, so messages read like "M21 was played by Arun & Bala". */
  readonly entryNames?: ReadonlyMap<string, string>;
  /** Current court claims, to spot a match live on a court that changed hands. */
  readonly claims?: readonly CourtClaimState[];
  /** The device that was scoring each live match, if known. */
  readonly scoringDeviceByMatch?: ReadonlyMap<string, string>;
  /** Referee writes the app rejected for a stale version (D-07). */
  readonly rejectedStaleWrites?: readonly { readonly matchId: string; readonly by: string }[];
}

const STARTED_STATUSES = new Set<MatchStatus>(['live', 'done', 'walkover', 'retired']);

/** Detects everything an admin must resolve, in one list for the control page. */
export function detectConflicts(input: ConflictInput): Conflict[] {
  const conflicts: Conflict[] = [];
  const name = (entryId: string): string => input.entryNames?.get(entryId) ?? entryId;

  for (const match of input.matches) {
    if (!STARTED_STATUSES.has(match.status)) continue;

    const resolution = input.resolutions.get(match.id);
    if (resolution === undefined) continue;

    for (const [side, played, resolved] of [
      // Compared against the raw slot resolution, not the effective one: the effective
      // value already prefers the played entry, so it could never disagree.
      ['A', match.playedEntryA, resolution.slotA],
      ['B', match.playedEntryB, resolution.slotB],
    ] as const) {
      if (played === undefined) continue;

      if (resolved.state === 'entry' && resolved.entryId !== played) {
        conflicts.push({
          kind: 'playedEntryChanged',
          matchId: match.id,
          message:
            `M${String(match.number)} side ${side} was played by ${name(played)}, but the ` +
            `corrected bracket now says ${name(resolved.entryId)}.`,
        });
      } else if (resolved.state === 'pending') {
        conflicts.push({
          kind: 'playedEntryUnresolved',
          matchId: match.id,
          message:
            `M${String(match.number)} side ${side} was played by ${name(played)}, but that ` +
            `slot no longer resolves: it is waiting for ${resolved.label}.`,
        });
      }
    }
  }

  // The same entry in two live matches at once.
  const liveEntries = new Map<string, string[]>();
  for (const match of input.matches) {
    if (match.status !== 'live') continue;
    for (const entryId of [match.playedEntryA, match.playedEntryB]) {
      if (entryId === undefined) continue;
      const list = liveEntries.get(entryId);
      if (list === undefined) liveEntries.set(entryId, [match.id]);
      else list.push(match.id);
    }
  }
  for (const [entryId, matchIds] of liveEntries) {
    if (matchIds.length < 2) continue;
    const numbers = matchIds
      .map((id) => input.matches.find((match) => match.id === id)?.number)
      .filter((value): value is number => value !== undefined)
      .map((value) => `M${String(value)}`);
    conflicts.push({
      kind: 'entryInTwoLiveMatches',
      matchId: matchIds[0] ?? null,
      message: `${name(entryId)} are live in two matches at once: ${numbers.join(' and ')}.`,
    });
  }

  // A live match on a court whose claim has moved to another device.
  if (input.claims !== undefined && input.scoringDeviceByMatch !== undefined) {
    const claimByCourt = new Map(input.claims.map((claim) => [claim.courtId, claim.deviceId]));
    for (const match of input.matches) {
      if (match.status !== 'live') continue;
      const scoring = input.scoringDeviceByMatch.get(match.id);
      const holder = claimByCourt.get(match.courtId);
      if (scoring === undefined || holder === undefined || scoring === holder) continue;
      conflicts.push({
        kind: 'claimChanged',
        matchId: match.id,
        courtId: match.courtId,
        message:
          `M${String(match.number)} is live on court ${match.courtId}, but that court has ` +
          'been claimed by another device since it started.',
      });
    }
  }

  for (const rejected of input.rejectedStaleWrites ?? []) {
    const match = input.matches.find((candidate) => candidate.id === rejected.matchId);
    conflicts.push({
      kind: 'staleWrite',
      matchId: rejected.matchId,
      message:
        `A referee write to ${match === undefined ? 'a match' : `M${String(match.number)}`} ` +
        `from ${rejected.by} was rejected because the match had already changed. Their ` +
        'copy is kept on that phone for review.',
    });
  }

  return conflicts;
}
