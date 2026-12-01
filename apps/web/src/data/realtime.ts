// Typed access to every Realtime Database path (DATA_MODEL.md section 3).
//
// Live scores live here and nowhere else (non-negotiable 3). Writes are absolute scores,
// never increments (non-negotiable 4), which is what makes an offline replay safe (D-05).

import { ref as dbRef, serverTimestamp, type DatabaseReference } from 'firebase/database';
import {
  realtimePaths,
  type CourtId,
  type LiveRecord,
  type RealtimeClaim,
  type RealtimeSecret,
  type TournamentId,
} from '@snc/engine';
import { rtdb } from '../firebase/app.ts';

/**
 * References are untyped at runtime; the type parameter documents what the path holds and
 * is enforced by the typed read and write helpers below.
 */
export const live = (tournamentId: TournamentId, courtId: CourtId): DatabaseReference =>
  dbRef(rtdb, realtimePaths.live(tournamentId, courtId));

/** Every court of one tournament, which is what a TV board listens to. */
export const liveForTournament = (tournamentId: TournamentId): DatabaseReference =>
  dbRef(rtdb, `live/${tournamentId}`);

export const claim = (tournamentId: TournamentId, courtId: CourtId): DatabaseReference =>
  dbRef(rtdb, realtimePaths.claim(tournamentId, courtId));

export const secret = (tournamentId: TournamentId, courtId: CourtId): DatabaseReference =>
  dbRef(rtdb, realtimePaths.secret(tournamentId, courtId));

export const adminMirror = (email: string): DatabaseReference =>
  dbRef(rtdb, realtimePaths.adminMirror(email));

/** The server clock, for the fields the rules require equal server time. */
export const realtimeServerTime = serverTimestamp;

/**
 * A live record ready to write.
 *
 * `updatedAt` is the server's clock rather than the phone's, because the rules insist on
 * it (SECURITY.md section 6) and because a phone with a wrong clock would otherwise make
 * a TV board show a stale score as current.
 */
export function liveRecordPayload(
  record: Omit<LiveRecord, 'updatedAt'>,
): Record<string, unknown> {
  return {
    matchId: record.matchId,
    a: record.a,
    b: record.b,
    // {a, b} maps, not nested arrays: Firestore rejects those and the two stores keep
    // the same shape so one converter serves both.
    games: record.games.map(([a, b]) => ({ a, b })),
    gameNo: record.gameNo,
    status: record.status,
    by: record.by,
    updatedAt: serverTimestamp(),
  };
}

/** A claim ready to write. The PIN is checked by the rules against the court secret. */
export function claimPayload(
  claimant: Omit<RealtimeClaim, 'claimedAt'>,
): Record<string, unknown> {
  return {
    deviceId: claimant.deviceId,
    pin: claimant.pin,
    refereeName: claimant.refereeName,
    claimedAt: serverTimestamp(),
  };
}

export function secretPayload(value: RealtimeSecret): Record<string, unknown> {
  return { pin: value.pin };
}
