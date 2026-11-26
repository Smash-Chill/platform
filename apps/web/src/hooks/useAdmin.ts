import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { onSnapshot } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import { isOwnerEmail } from '@snc/engine';
import { auth } from '../firebase/app.ts';
import { ref } from '../data/firestore.ts';

export type AdminRole = 'owner' | 'admin' | 'none';

export interface AdminSession {
  readonly loading: boolean;
  readonly user: User | null;
  readonly role: AdminRole;
  readonly signIn: () => Promise<void>;
  readonly signOutNow: () => Promise<void>;
  readonly error: string | null;
}

/**
 * Admin identity (P6.1, SECURITY.md section 1).
 *
 * An owner is recognised from the hard-coded list; an admin from an active entry in the
 * admins collection. The rules repeat both checks on every write, so this only decides
 * which screen to show: a signed-in stranger sees "Not an admin" rather than a broken
 * page, and could not write anything if they tried.
 *
 * The role is *derived* rather than written into state from an effect. Writing it would
 * render twice and briefly show "Not an admin" to an owner, which is exactly the sort of
 * flicker that makes people think they have lost access.
 */
export function useAdmin(): AdminSession {
  const [user, setUser] = useState<User | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [adminActive, setAdminActive] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () =>
      onAuthStateChanged(auth, (next) => {
        setUser(next);
        setAuthResolved(true);
        setAdminActive(null);
      }),
    [],
  );

  const email = user?.email ?? null;
  const owner = isOwnerEmail(email);

  useEffect(() => {
    if (email === null || owner) return;
    // A deactivated admin loses access on their next write anyway; a listener keeps the
    // screen honest in the same moment.
    return onSnapshot(
      ref.admin(email),
      (snapshot) => setAdminActive(snapshot.data()?.active === true),
      () => setAdminActive(false),
    );
  }, [email, owner]);

  const role: AdminRole = owner ? 'owner' : adminActive === true ? 'admin' : 'none';
  const loading = !authResolved || (email !== null && !owner && adminActive === null);

  const signIn = useCallback(async () => {
    setError(null);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (caught) {
      const code = (caught as { code?: string }).code ?? '';
      // Closing the popup is not a failure worth reporting.
      if (code.includes('popup-closed') || code.includes('cancelled')) return;
      console.error('Sign-in failed', caught);
      setError(code);
    }
  }, []);

  const signOutNow = useCallback(async () => {
    await signOut(auth);
  }, []);

  return { loading, user, role, signIn, signOutNow, error };
}
