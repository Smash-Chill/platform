// Admin actions on the control page (P6.9) and closing a tournament (P6.10).
//
// Every write here increases the match or group version by exactly one and writes an
// audit entry in the same batch, because an admin correction is the thing a referee's
// queued write must lose to (D-07) and the thing a club will later want explained.

import {
  collection,
  doc,
  getDocs,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { get, set } from 'firebase/database';
import {
  collectionPaths,
  docPaths,
  recalculateRatings,
  type AuditAction,
  type Level,
  type MatchSide,
  type MatchStatus,
  type RatedMatch,
  type ScorePair,
} from '@snc/engine';
import { db } from '../firebase/app.ts';
import { fromInstant, scorePairsToStored } from './convert.ts';
import { claim as claimRef, live as liveRef, secret as secretRef } from './realtime.ts';

interface Audited {
  readonly tournamentId: string;
  readonly adminEmail: string;
  readonly action: AuditAction;
  readonly matchId?: string;
  readonly courtId?: string;
  readonly targetId?: string;
  readonly reason?: string;
}

function auditEntry(batch: ReturnType<typeof writeBatch>, options: Audited): void {
  const id = `${options.action}-${options.matchId ?? options.targetId ?? 'x'}-${String(Date.now())}`;
  batch.set(doc(db, docPaths.auditEntry(options.tournamentId, id)), {
    at: serverTimestamp(),
    by: options.adminEmail,
    byName: options.adminEmail,
    role: 'admin',
    action: options.action,
    ...(options.matchId === undefined ? {} : { matchId: options.matchId }),
    ...(options.courtId === undefined ? {} : { courtId: options.courtId }),
    ...(options.targetId === undefined ? {} : { targetId: options.targetId }),
    ...(options.reason === undefined ? {} : { reason: options.reason }),
  });
}

/**
 * Starts the tournament, whatever the registration deadline says.
 *
 * This exists because without it **nothing could be played at all.** A tournament is
 * created as `registration` and nothing in the app ever moved it on, but the referee
 * screen finds courts through `where('status', '==', 'running')`. So the court list was
 * always empty, no court could be claimed, no match could be started, and `/ref` told
 * referees "No tournament is running right now. Ask an admin to start one" — an
 * instruction no admin could carry out. It worked in development only because
 * `scripts/seed.mjs` writes `running` directly.
 *
 * Two fields change together, and both are deliberate:
 *
 * - `status` becomes `running`, which is what makes courts claimable.
 * - `registrationClosesAt` becomes now, which is the "irrespective of the deadline"
 *   part. The admin is declaring that entries are shut, rather than waiting for a clock.
 *
 * The second is not cosmetic. `Register.tsx` already hides the form unless the status is
 * `registration`, so starting closes it in the UI either way — but the *rules* allow a
 * create anywhere inside the window regardless of status, and the UI is not a security
 * boundary (non-negotiable 2). Moving the deadline is what makes the rules agree with
 * the screen. Players who miss it are not stranded: the closed form points them at a
 * walk-in, which an admin can add at any time because entries have no time gate.
 *
 * Reversible by editing the registration window, which is an ordinary admin edit.
 */
export async function startTournament(options: {
  readonly tournamentId: string;
  readonly adminEmail: string;
  readonly currentVersion: number;
  /** Leaves the registration window alone; the caller offers this for a late start. */
  readonly keepRegistrationOpen?: boolean;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, docPaths.tournament(options.tournamentId)), {
    status: 'running',
    ...(options.keepRegistrationOpen === true ? {} : { registrationClosesAt: serverTimestamp() }),
    version: options.currentVersion + 1,
    updatedAt: serverTimestamp(),
  });
  auditEntry(batch, {
    tournamentId: options.tournamentId,
    adminEmail: options.adminEmail,
    action: 'tournamentStart',
    targetId: options.tournamentId,
  });
  await batch.commit();
}

/** The setup an admin may change after a tournament exists. */
export interface TournamentSetup {
  readonly name: string;
  readonly date: string;
  readonly venue: string;
  readonly registrationOpensAt: number;
  readonly registrationClosesAt: number;
  readonly sides: readonly string[];
  readonly footerMessages: readonly string[];
}

/** Thrown when someone else saved the tournament between this admin opening it and saving. */
export class TournamentChangedError extends Error {
  constructor() {
    super('The tournament was changed by someone else.');
    this.name = 'TournamentChangedError';
  }
}

/**
 * Edits the setup of an existing tournament (name, date, venue, registration window,
 * sides, footer messages).
 *
 * A transaction with a version check, like every other admin edit (CLAUDE.md): two admins
 * with the same screen open must not silently overwrite one another. The rules do not
 * check the version on this document, so this is the only guard and it lives here.
 *
 * Deliberately not editable: the **slug**, because friendly links and QR codes already
 * printed point at it, and the **courts**, because court PINs, claims, secrets and every
 * scheduled match are keyed by court ID. Changing those after the fact would strand them.
 */
export async function editTournament(options: {
  readonly tournamentId: string;
  readonly adminEmail: string;
  readonly expectedVersion: number;
  readonly setup: TournamentSetup;
}): Promise<void> {
  const tournamentRef = doc(db, docPaths.tournament(options.tournamentId));
  await runTransaction(db, async (transaction) => {
    const current = await transaction.get(tournamentRef);
    if (!current.exists() || current.data().version !== options.expectedVersion) {
      throw new TournamentChangedError();
    }
    transaction.update(tournamentRef, {
      name: options.setup.name,
      date: options.setup.date,
      venue: options.setup.venue,
      registrationOpensAt: fromInstant(options.setup.registrationOpensAt),
      registrationClosesAt: fromInstant(options.setup.registrationClosesAt),
      sides: [...options.setup.sides],
      footerMessages: [...options.setup.footerMessages],
      version: options.expectedVersion + 1,
      updatedAt: serverTimestamp(),
    });
    transaction.set(
      doc(db, docPaths.auditEntry(options.tournamentId, `tournamentEdit-${String(Date.now())}`)),
      {
        at: serverTimestamp(),
        by: options.adminEmail,
        byName: options.adminEmail,
        role: 'admin',
        action: 'tournamentEdit',
        targetId: options.tournamentId,
      },
    );
  });
}

/** Everything that lives under a tournament in Firestore, except its append-only audit log. */
const DELETABLE_SUBCOLLECTIONS = [
  'categories',
  'registrations',
  'entries',
  'groups',
  'matches',
  'courtSecrets',
  'courtClaims',
] as const;

/**
 * Deletes a tournament that never got going, and everything under it.
 *
 * Firestore does **not** delete subcollections when their parent goes, so a bare
 * `deleteDoc` would leave every registration, entry and match behind as orphans, still
 * counted against storage and invisible to every screen. Children are therefore removed
 * first, in batches under the 500-write cap, and the tournament document last. If this is
 * interrupted the tournament still exists, still opens, and deleting it again finishes
 * the job; the other order would leave orphans with no parent to retry from.
 *
 * Refused for `running` and `completed`. A running tournament has live scores and
 * referees signed in; a completed one is the club's record. The rules would let an owner
 * delete either, which is why the refusal is here as well as in the screen.
 *
 * Two things deliberately survive: the **audit log** (append-only, so no client can remove
 * it, and the record that the tournament existed and who deleted it is worth keeping) and
 * every **player** (players belong to the club, not to a tournament; nothing about them
 * changes until a tournament closes, so a tournament that never closed leaves them alone).
 */
export async function deleteTournament(options: {
  readonly tournamentId: string;
  readonly adminEmail: string;
  readonly status: string;
  readonly courts: readonly string[];
}): Promise<void> {
  if (options.status === 'running' || options.status === 'completed') {
    throw new Error(`Refusing to delete a ${options.status} tournament.`);
  }

  for (const name of DELETABLE_SUBCOLLECTIONS) {
    const snapshot = await getDocs(collection(db, collectionPaths[name](options.tournamentId)));
    for (let start = 0; start < snapshot.docs.length; start += 400) {
      const batch = writeBatch(db);
      for (const document of snapshot.docs.slice(start, start + 400)) batch.delete(document.ref);
      await batch.commit();
    }
  }

  // The PINs, claims and live scores in the Realtime Database are keyed by court. They are
  // credentials and scratch state, so they should not outlive the tournament.
  for (const courtId of options.courts) {
    await Promise.all([
      set(secretRef(options.tournamentId, courtId), null),
      set(claimRef(options.tournamentId, courtId), null),
      set(liveRef(options.tournamentId, courtId), null),
    ]);
  }

  // The tournament and its audit entry together. `get()` in the audit rule sees the state
  // before the batch, so the entry is still allowed even though the parent goes with it.
  const batch = writeBatch(db);
  batch.delete(doc(db, docPaths.tournament(options.tournamentId)));
  auditEntry(batch, {
    tournamentId: options.tournamentId,
    adminEmail: options.adminEmail,
    action: 'tournamentDelete',
    targetId: options.tournamentId,
  });
  await batch.commit();
}

/** Corrects a result. The version increase is what invalidates a referee's stale write. */
export async function correctResult(options: {
  readonly tournamentId: string;
  readonly matchId: string;
  readonly courtId: string;
  readonly currentVersion: number;
  readonly games: readonly ScorePair[];
  readonly winner: MatchSide;
  readonly status: MatchStatus;
  readonly reason: string;
  readonly adminEmail: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, docPaths.match(options.tournamentId, options.matchId)), {
    status: options.status,
    result: {
      games: scorePairsToStored(options.games),
      winner: options.winner,
      reason: options.reason,
      // A corrected result has no point history: it was not scored rally by rally.
      history: '',
    },
    declaredBy: options.adminEmail,
    version: options.currentVersion + 1,
    updatedAt: serverTimestamp(),
  });
  auditEntry(batch, { ...options, action: 'correct', reason: options.reason });
  await batch.commit();
}

/** Locks or unlocks a match. A locked match refuses every referee write. */
export async function setMatchLock(options: {
  readonly tournamentId: string;
  readonly matchId: string;
  readonly courtId: string;
  readonly currentVersion: number;
  readonly locked: boolean;
  readonly adminEmail: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, docPaths.match(options.tournamentId, options.matchId)), {
    locked: options.locked,
    version: options.currentVersion + 1,
    updatedAt: serverTimestamp(),
  });
  auditEntry(batch, { ...options, action: options.locked ? 'lock' : 'unlock' });
  await batch.commit();
}

/** Moves a match to another court, or to another position in its queue. */
export async function reassignMatch(options: {
  readonly tournamentId: string;
  readonly matchId: string;
  readonly courtId: string;
  readonly queueOrder: number;
  readonly currentVersion: number;
  readonly adminEmail: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, docPaths.match(options.tournamentId, options.matchId)), {
    courtId: options.courtId,
    queueOrder: options.queueOrder,
    version: options.currentVersion + 1,
    updatedAt: serverTimestamp(),
  });
  auditEntry(batch, { ...options, action: 'reassign' });
  await batch.commit();
}

/**
 * Rotates a court PIN in both databases.
 *
 * This revokes every claim made with the old PIN immediately, because both rules files
 * compare a claim's PIN against the current secret (SECURITY.md section 3). It is the
 * remedy for a leaked PIN or an unexpected claimant.
 */
export async function rotatePin(options: {
  readonly tournamentId: string;
  readonly courtId: string;
  readonly pin: string;
  readonly adminEmail: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.set(
    doc(db, docPaths.courtSecret(options.tournamentId, options.courtId)),
    {
      pin: options.pin,
      rotatedBy: options.adminEmail,
      rotatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
  auditEntry(batch, { ...options, action: 'pinRotate', targetId: options.courtId });
  await batch.commit();

  // The Realtime Database copy is what the live-score rules read, so a PIN that changed
  // in only one place would let a revoked device keep scoring.
  await set(secretRef(options.tournamentId, options.courtId), { pin: options.pin });
}

/**
 * Makes the Realtime Database copy of each court PIN agree with the Firestore one.
 *
 * A PIN lives in two places (see `rotatePin`): Firestore, which the control page shows, and
 * the Realtime Database, which the claim rules actually check. A tournament created before
 * 14 December 2026 had its PINs written to Firestore only, so the control page showed a PIN
 * that every referee was refused with "wrong PIN" until an admin rotated it by hand, which
 * writes both. This repairs that: the control page calls it, so opening it is enough.
 *
 * Only writes when the two differ, so it is quiet once they agree. Returns how many courts
 * it repaired.
 */
export async function syncCourtPins(
  tournamentId: string,
  courts: readonly { readonly courtId: string; readonly pin: string }[],
): Promise<number> {
  let repaired = 0;
  for (const { courtId, pin } of courts) {
    const current = await get(secretRef(tournamentId, courtId));
    const existing = current.exists() ? (current.val() as { pin?: unknown }).pin : undefined;
    if (existing === pin) continue;
    await set(secretRef(tournamentId, courtId), { pin });
    repaired += 1;
  }
  return repaired;
}

/** A six-digit PIN from a cryptographic source, never from the draw generator. */
export function generatePin(): string {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return String((buffer[0] ?? 0) % 1_000_000).padStart(6, '0');
}

/**
 * Finalizes a group, which is what lets knockout group-rank references resolve
 * (FR-RES-4). `order` is set only when an admin had to break a tie.
 */
export async function finalizeGroup(options: {
  readonly tournamentId: string;
  readonly groupId: string;
  readonly currentVersion: number;
  readonly order?: readonly string[];
  readonly adminEmail: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, docPaths.group(options.tournamentId, options.groupId)), {
    status: 'finalized',
    ...(options.order === undefined ? {} : { tieDecisions: options.order }),
    finalizedBy: options.adminEmail,
    finalizedAt: serverTimestamp(),
    version: options.currentVersion + 1,
    updatedAt: serverTimestamp(),
  });
  auditEntry(batch, { ...options, action: 'groupFinalize', targetId: options.groupId });
  await batch.commit();
}

export interface ClosingPlayer {
  readonly playerId: string;
  readonly level: Level;
  readonly played: number;
  readonly won: number;
  readonly titles: number;
  readonly tournaments: number;
}

/**
 * Closes a tournament (P6.10).
 *
 * Ratings are rebuilt from the whole history rather than nudged, because Elo is path
 * dependent and a correction or a merge during the event changes earlier results
 * (ENGINE.md section 4). Stats and ratings are written to the player records, which is
 * the one exception to "never store derived data" (ARCHITECTURE.md section 3), because
 * they span tournaments.
 */
export async function closeTournament(options: {
  readonly tournamentId: string;
  readonly currentVersion: number;
  readonly levels: ReadonlyMap<string, Level>;
  readonly history: readonly RatedMatch[];
  readonly players: readonly ClosingPlayer[];
  readonly adminEmail: string;
}): Promise<{ readonly playersUpdated: number }> {
  const ratings = recalculateRatings(options.levels, options.history);

  // Several batches rather than one: a club season can exceed the 500-write limit, and
  // each batch is independently valid — a player's rating and stats move together.
  let batch = writeBatch(db);
  let writes = 0;
  let updated = 0;

  for (const player of options.players) {
    const rating = ratings.get(player.playerId);
    if (rating === undefined) continue;
    batch.set(
      doc(db, docPaths.player(player.playerId)),
      {
        rating: rating.rating,
        ratingMatches: rating.ratingMatches,
        stats: {
          played: player.played,
          won: player.won,
          titles: player.titles,
          tournaments: player.tournaments,
        },
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
    updated += 1;
    writes += 1;
    if (writes >= 400) {
      await batch.commit();
      batch = writeBatch(db);
      writes = 0;
    }
  }

  // The status change comes last, so a failure part-way leaves the tournament open and
  // the close can simply be repeated.
  batch.update(doc(db, docPaths.tournament(options.tournamentId)), {
    status: 'completed',
    version: options.currentVersion + 1,
    updatedAt: serverTimestamp(),
  });
  auditEntry(batch, {
    tournamentId: options.tournamentId,
    adminEmail: options.adminEmail,
    action: 'close',
    targetId: options.tournamentId,
  });
  await batch.commit();

  return { playersUpdated: updated };
}
