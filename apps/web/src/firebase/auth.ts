// Anonymous sign-in for referee devices (SECURITY.md section 1).
//
// The referee never sees this. The anonymous user ID *is* the device ID that a claim
// names and that every referee write is checked against, and Firebase persists it in
// local storage, so the same phone keeps the same identity across reloads and across a
// browser restart. That is what lets a device keep scoring offline and still be
// recognised when its writes reach the server.
//
// An anonymous account has no rights at all until it holds a valid claim, which is why
// leaving anonymous sign-in open is safe.

import { onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import { auth } from './app.ts';

let pending: Promise<User> | null = null;

/** Signs in anonymously if needed and resolves with the device's user. */
export function ensureDevice(): Promise<User> {
  if (auth.currentUser !== null) return Promise.resolve(auth.currentUser);
  if (pending !== null) return pending;

  pending = new Promise<User>((resolve, reject) => {
    // Wait for the restored session before signing in, or a reload would create a second
    // anonymous user and silently lose the court claim.
    const stop = onAuthStateChanged(
      auth,
      (user) => {
        stop();
        if (user !== null) {
          resolve(user);
          return;
        }
        signInAnonymously(auth)
          .then((credential) => resolve(credential.user))
          .catch(reject);
      },
      (error) => {
        stop();
        reject(error);
      },
    );
  }).finally(() => {
    pending = null;
  });

  return pending;
}

/** The device ID, once signed in. */
export const deviceId = (): string | null => auth.currentUser?.uid ?? null;
