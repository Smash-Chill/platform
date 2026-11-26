// Realtime Database shapes (DATA_MODEL.md section 3).
//
// Live per-rally scores live here and nowhere else (non-negotiable 3): Firestore bills a
// read per update per listener, Realtime Database bills bandwidth, so spectators cannot
// drain the daily quota (D-02).

import type { CourtId, DeviceId, Instant, LiveStatus, MatchId, ScorePair } from './common.ts';

/**
 * live/{tournamentId}/{courtId}. Public read; written by the device holding a valid
 * claim for that court, or an admin.
 *
 * Scores are absolute, never increments (non-negotiable 4), which makes every write
 * idempotent so retries, reloads and offline replays cannot double-count (D-05).
 *
 * It carries no names: every screen already has the Firestore match loaded.
 */
export interface LiveRecord {
  readonly matchId: MatchId;
  /** Current game score for side A. */
  readonly a: number;
  /** Current game score for side B. */
  readonly b: number;
  /** Completed games. */
  readonly games: readonly ScorePair[];
  /** 1-based number of the game in progress. */
  readonly gameNo: number;
  readonly status: LiveStatus;
  /** The writing device ID or admin email. Must equal the caller. */
  readonly by: string;
  /** Must equal the server time. */
  readonly updatedAt: Instant;
}

/** claims/{tournamentId}/{courtId}. The mirror of the Firestore court claim. */
export interface RealtimeClaim {
  readonly deviceId: DeviceId;
  readonly pin: string;
  readonly refereeName: string;
  readonly claimedAt: Instant;
}

/** secrets/{tournamentId}/{courtId}. Admin read and write; nobody else reads. */
export interface RealtimeSecret {
  /** Six digits. */
  readonly pin: string;
}

/**
 * adminMirror/{encodedEmail}. Readable by the rules only, written by owners alongside
 * the Firestore admins change. Realtime Database rule reads cost nothing, which is why
 * the admin list is mirrored here at all.
 *
 * Keys are emails with dots encoded as commas, because a dot is a path separator.
 */
export type AdminMirrorEntry = true;

/** Encodes an email for use as an adminMirror key: dots become commas. */
export function encodeAdminEmail(email: string): string {
  return email.toLowerCase().replaceAll('.', ',');
}

/** Reverses encodeAdminEmail. */
export function decodeAdminEmail(key: string): string {
  return key.replaceAll(',', '.');
}

/** Path helpers, so a path is never spelled out by hand in two places. */
export const realtimePaths = {
  live: (tournamentId: string, courtId: CourtId) => `live/${tournamentId}/${courtId}`,
  claim: (tournamentId: string, courtId: CourtId) => `claims/${tournamentId}/${courtId}`,
  secret: (tournamentId: string, courtId: CourtId) => `secrets/${tournamentId}/${courtId}`,
  adminMirror: (email: string) => `adminMirror/${encodeAdminEmail(email)}`,
} as const;
