// The phone's own copy of a match in progress (P4.4).
//
// Scoring must survive a reload, a browser close and a battery swap, because a referee
// who loses a game's worth of points has to reconstruct it from memory. The state is
// written to localStorage on every point, before any network write, so the phone is
// always the first place a point lands (ARCHITECTURE.md section 5.3).
//
// This is the one case where browser storage is load-bearing rather than a convenience,
// so every access is guarded: a phone in private mode must still score, it just loses
// the ability to recover after a reload.

import type { MatchState } from '@snc/engine';

const VERSION = 1;

interface StoredScore {
  readonly version: number;
  readonly matchId: string;
  readonly state: MatchState;
  /** True when the live write for this state has not been acknowledged. */
  readonly pending: boolean;
  readonly savedAt: number;
}

const keyFor = (tournamentId: string, courtId: string): string =>
  `snc.score.${tournamentId}.${courtId}`;

/** Saves the current state for this court, replacing whatever was there. */
export function saveScore(options: {
  readonly tournamentId: string;
  readonly courtId: string;
  readonly matchId: string;
  readonly state: MatchState;
  readonly pending: boolean;
}): void {
  const stored: StoredScore = {
    version: VERSION,
    matchId: options.matchId,
    state: options.state,
    pending: options.pending,
    savedAt: Date.now(),
  };
  try {
    localStorage.setItem(keyFor(options.tournamentId, options.courtId), JSON.stringify(stored));
  } catch (error) {
    // Out of quota or storage denied. Scoring continues; recovery after a reload does not.
    console.error('Could not save the score on this phone', error);
  }
}

/**
 * The saved state for this court, if it belongs to the match being scored.
 *
 * A saved score for a *different* match is ignored rather than deleted: it may be the
 * last thing an admin needs if a result went missing, and it is overwritten the moment
 * the next match starts.
 */
export function loadScore(
  tournamentId: string,
  courtId: string,
  matchId: string,
): { readonly state: MatchState; readonly pending: boolean } | null {
  try {
    const raw = localStorage.getItem(keyFor(tournamentId, courtId));
    if (raw === null) return null;
    const stored = JSON.parse(raw) as StoredScore;
    if (stored.version !== VERSION || stored.matchId !== matchId) return null;
    return { state: stored.state, pending: stored.pending };
  } catch (error) {
    console.error('Could not read the saved score', error);
    return null;
  }
}

export function clearScore(tournamentId: string, courtId: string): void {
  try {
    localStorage.removeItem(keyFor(tournamentId, courtId));
  } catch {
    // Nothing to do; a stale entry is ignored by match ID anyway.
  }
}
