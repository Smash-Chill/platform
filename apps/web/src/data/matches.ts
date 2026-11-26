// Starting and finishing a match (P4.5, SECURITY.md section 4).
//
// These writes use the raw document path rather than the typed converter, because the
// rules allow a referee to change only a fixed list of fields and a converter wants a
// whole document. The field lists below must match `firestore.rules` exactly: anything
// extra is rejected, which is the point.
//
// Every result-changing write increases the version by exactly one (D-07). A stale write
// is refused by the rules rather than applied, which is what stops an offline phone
// overwriting an admin's correction.

import {
  doc,
  getDoc,
  serverTimestamp,

  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { set } from 'firebase/database';
import { compressHistory, docPaths, type MatchSide, type MatchState } from '@snc/engine';
import { db } from '../firebase/app.ts';
import { scorePairsToStored } from './convert.ts';
import { live, liveRecordPayload } from './realtime.ts';

export type WriteFailure = 'stale' | 'locked' | 'notClaimed' | 'unreachable' | 'unknown';

export type WriteOutcome =
  | { readonly ok: true; readonly version: number }
  | { readonly ok: false; readonly failure: WriteFailure };

function classify(error: unknown): WriteFailure {
  const code = (error as { code?: string }).code ?? '';
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Match write failed [${code || 'no code'}]: ${message}`, error);

  // The rules cannot say *why* they refused, so a denial is reported as a stale or
  // revoked write: those are the causes an admin can act on, and the banner in P4.6
  // tells the referee their copy was kept.
  if (code.includes('permission-denied') || code.includes('PERMISSION_DENIED')) return 'stale';
  if (code.includes('unavailable') || /network|fetch|failed to connect/i.test(message)) {
    return 'unreachable';
  }
  return 'unknown';
}

/**
 * Start: the match becomes live and the entries that actually played are recorded, so
 * history is fixed even if a later correction changes what the slots resolve to (D-06).
 */
export async function startMatch(options: {
  readonly tournamentId: string;
  readonly matchId: string;
  readonly courtId: string;
  readonly entryA: string;
  readonly entryB: string;
  readonly refereeName: string;
  readonly deviceId: string;
  readonly currentVersion: number;
}): Promise<WriteOutcome> {
  const nextVersion = options.currentVersion + 1;
  // Trimmed, because the claim stored a trimmed name and the rules require the two to be
  // identical. A trailing space would have the server refuse every start with a bare
  // permission error.
  const refereeName = options.refereeName.trim();

  try {
    const batch = writeBatch(db);

    batch.update(doc(db, docPaths.match(options.tournamentId, options.matchId)), {
      status: 'live',
      playedEntryA: options.entryA,
      playedEntryB: options.entryB,
      refereeName,
      startedAt: serverTimestamp(),
      version: nextVersion,
      updatedAt: serverTimestamp(),
    });

    // Every write that changes a result is audited in the same batch (CLAUDE.md).
    batch.set(
      doc(db, docPaths.auditEntry(options.tournamentId, `${options.matchId}-start`)),
      {
        at: serverTimestamp(),
        by: options.deviceId,
        byName: refereeName,
        role: 'referee',
        action: 'start',
        courtId: options.courtId,
        matchId: options.matchId,
      },
    );

    await batch.commit();

    // Put the match on the board at 0-0 straight away. Without this a spectator sees
    // nothing until the first rally is over, which looks like a broken board.
    try {
      await set(
        live(options.tournamentId, options.courtId),
        liveRecordPayload({
          matchId: options.matchId,
          a: 0,
          b: 0,
          games: [],
          gameNo: 1,
          status: 'live',
          by: options.deviceId,
        }),
      );
    } catch (error) {
      // The match has started, which is what matters; the first point will write again.
      console.error('Could not put the new match on the board', error);
    }

    return { ok: true, version: nextVersion };
  } catch (error) {
    return { ok: false, failure: classify(error) };
  }
}

export type FinishKind = 'done' | 'walkover' | 'retired';

/**
 * Finish, walkover or retired: one batch writes the result, the compressed point
 * history, the referee name, a version increase and an audit entry (ARCHITECTURE.md
 * section 5.4). The live record is set to done afterwards, because a board showing a
 * finished score for a moment longer is harmless, while a board showing done before the
 * result exists is not.
 */
export async function finishMatch(options: {
  readonly tournamentId: string;
  readonly matchId: string;
  readonly courtId: string;
  readonly kind: FinishKind;
  readonly winner: MatchSide;
  readonly state: MatchState;
  readonly reason: string;
  readonly refereeName: string;
  readonly deviceId: string;
  readonly currentVersion: number;
}): Promise<WriteOutcome> {
  const nextVersion = options.currentVersion + 1;
  try {
    const batch = writeBatch(db);

    batch.update(doc(db, docPaths.match(options.tournamentId, options.matchId)), {
      status: options.kind,
      result: {
        games: scorePairsToStored(options.state.games),
        winner: options.winner,
        reason: options.reason,
        history: compressHistory(options.state),
      },
      declaredBy: options.deviceId,
      refereeName: options.refereeName.trim(),
      finishedAt: serverTimestamp(),
      version: nextVersion,
      updatedAt: serverTimestamp(),
    });

    batch.set(
      doc(db, docPaths.auditEntry(options.tournamentId, `${options.matchId}-${options.kind}`)),
      {
        at: serverTimestamp(),
        by: options.deviceId,
        byName: options.refereeName,
        role: 'referee',
        action: options.kind === 'done' ? 'finish' : options.kind,
        courtId: options.courtId,
        matchId: options.matchId,
        ...(options.reason === '' ? {} : { reason: options.reason }),
      },
    );

    await batch.commit();

    try {
      await set(
        live(options.tournamentId, options.courtId),
        liveRecordPayload({
          matchId: options.matchId,
          a: 0,
          b: 0,
          games: options.state.games,
          gameNo: options.state.gameNo,
          status: 'done',
          by: options.deviceId,
        }),
      );
    } catch (error) {
      // The result is already saved, which is what matters. A stale live record corrects
      // itself on the next match and must never fail a finish.
      console.error('Could not set the live record to done', error);
    }

    return { ok: true, version: nextVersion };
  } catch (error) {
    return { ok: false, failure: classify(error) };
  }
}

/** The match's current version, for recovering after a rejected write. */
export async function readMatchVersion(
  tournamentId: string,
  matchId: string,
): Promise<number | null> {
  try {
    const snapshot = await getDoc(doc(db, docPaths.match(tournamentId, matchId)));
    const data = snapshot.data() as DocumentData | undefined;
    return typeof data?.version === 'number' ? data.version : null;
  } catch {
    return null;
  }
}

/** Writes the absolute current score for a court (non-negotiable 4, D-05). */
export async function writeLiveScore(options: {
  readonly tournamentId: string;
  readonly courtId: string;
  readonly matchId: string;
  readonly state: MatchState;
  readonly deviceId: string;
}): Promise<boolean> {
  try {
    await set(
      live(options.tournamentId, options.courtId),
      liveRecordPayload({
        matchId: options.matchId,
        a: options.state.a,
        b: options.state.b,
        games: options.state.games,
        gameNo: options.state.gameNo,
        status: options.state.finished ? 'done' : 'live',
        by: options.deviceId,
      }),
    );
    return true;
  } catch (error) {
    console.error('Live score write failed', error);
    return false;
  }
}

