// Claiming a court (SECURITY.md section 3, ARCHITECTURE.md section 5.2).
//
// A claim is written to both databases: Firestore, which the match rules check on every
// referee write, and the Realtime Database, which the live-score rules check. Both must
// hold the same record or a referee could score but not finish, or the reverse.
//
// A claim must be made online. Scoring afterwards works offline (D-04), but the PIN check
// happens on the server and there is nothing sensible to do with a claim that cannot be
// verified.

import { setDoc } from 'firebase/firestore';
import { get, set } from 'firebase/database';
import { claimProblem, type RealtimeClaim } from '@snc/engine';
import { ensureDevice } from '../firebase/auth.ts';
import { claimPayload, claim as claimRef } from './realtime.ts';
import { ref } from './firestore.ts';
import { serverTime } from './convert.ts';

export type ClaimFailure =
  | 'offline'
  | 'invalidPin'
  | 'invalidName'
  | 'wrongPin'
  /** Reached the network but not the server: wrong host, emulator down, captive portal. */
  | 'unreachable'
  | 'unknown';

export type ClaimOutcome =
  | { readonly ok: true; readonly deviceId: string }
  | { readonly ok: false; readonly failure: ClaimFailure };

/**
 * Claims a court for this device.
 *
 * The rules accept the write only when the PIN equals the court's current secret, so a
 * wrong PIN comes back as a permission error rather than a friendly one; that is the
 * only signal available and it is deliberately indistinguishable from any other denial,
 * which is also what makes guessing slow to diagnose for an attacker.
 */
export async function claimCourt(options: {
  readonly tournamentId: string;
  readonly courtId: string;
  readonly pin: string;
  readonly refereeName: string;
}): Promise<ClaimOutcome> {
  const problem = claimProblem(options.pin, options.refereeName);
  if (problem === 'pin') return { ok: false, failure: 'invalidPin' };
  if (problem === 'name') return { ok: false, failure: 'invalidName' };

  if (!navigator.onLine) return { ok: false, failure: 'offline' };

  const refereeName = options.refereeName.trim();

  try {
    const user = await ensureDevice();

    // Realtime Database first: if this is refused the PIN is wrong and nothing has been
    // written anywhere, so the two stores cannot be left disagreeing.
    await set(
      claimRef(options.tournamentId, options.courtId),
      claimPayload({ deviceId: user.uid, pin: options.pin, refereeName }),
    );

    await setDoc(ref.courtClaim(options.tournamentId, options.courtId), {
      deviceId: user.uid,
      pin: options.pin,
      refereeName,
      claimedAt: serverTime(),
    } as never);

    return { ok: true, deviceId: user.uid };
  } catch (error) {
    const code = (error as { code?: string }).code ?? '';
    const message = error instanceof Error ? error.message : String(error);

    // Always log the code. A claim that fails for an unexpected reason is the single
    // worst moment to be guessing: this is a referee court-side with a match waiting.
    console.error(`Claim failed [${code || 'no code'}]: ${message}`, error);

    if (code.includes('permission-denied') || code.includes('PERMISSION_DENIED')) {
      return { ok: false, failure: 'wrongPin' };
    }
    if (!navigator.onLine) return { ok: false, failure: 'offline' };

    // Distinguished from 'unknown' deliberately. The first time this happened the app was
    // asking 127.0.0.1 for the emulators while running on a phone, and a generic "try
    // again" told nobody anything.
    if (
      code.includes('unavailable') ||
      code.includes('network') ||
      /network|fetch|failed to connect|ECONNREFUSED/i.test(message)
    ) {
      return { ok: false, failure: 'unreachable' };
    }
    return { ok: false, failure: 'unknown' };
  }
}

/** The claim currently held on a court, or null. Readable only by its own device or an admin. */
export async function readClaim(
  tournamentId: string,
  courtId: string,
): Promise<RealtimeClaim | null> {
  try {
    const snapshot = await get(claimRef(tournamentId, courtId));
    return snapshot.exists() ? (snapshot.val() as RealtimeClaim) : null;
  } catch {
    // A device that has been taken over loses permission to read the claim, which is
    // itself the answer: it no longer holds the court.
    return null;
  }
}
