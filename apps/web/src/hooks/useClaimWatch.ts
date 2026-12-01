import { onValue } from 'firebase/database';
import { useEffect, useState } from 'react';
import { holdsClaim, type RealtimeClaim } from '@snc/engine';
import { claim as claimRef } from '../data/realtime.ts';

export type ClaimWatch =
  | { readonly status: 'checking' }
  | { readonly status: 'held' }
  /** Another device claimed this court; this one must stop (D-08). */
  | { readonly status: 'takenOver'; readonly byName: string; readonly at: number | null }
  /** The claim is gone, or this device can no longer read it, which amounts to the same. */
  | { readonly status: 'lost' };

/**
 * Watches this court's claim (P4.6, ARCHITECTURE.md section 5.2).
 *
 * The rules let a device read only a claim that names it, so when another phone takes the
 * court this listener starts failing — and that failure *is* the answer. Rather than
 * treating a permission error as a bug, it is read as "you no longer hold this court",
 * which is exactly what happened.
 */
export function useClaimWatch(
  tournamentId: string,
  courtId: string,
  deviceId: string | null,
): ClaimWatch {
  const [watch, setWatch] = useState<ClaimWatch>({ status: 'checking' });

  useEffect(() => {
    if (tournamentId === '' || courtId === '' || deviceId === null) return;

    return onValue(
      claimRef(tournamentId, courtId),
      (snapshot) => {
        const value = snapshot.val() as RealtimeClaim | null;
        if (value === null) {
          setWatch({ status: 'lost' });
          return;
        }
        if (holdsClaim(value, deviceId)) {
          setWatch({ status: 'held' });
          return;
        }
        setWatch({
          status: 'takenOver',
          byName: value.refereeName,
          at: typeof value.claimedAt === 'number' ? value.claimedAt : null,
        });
      },
      () => {
        // Permission denied: the claim now names another device, so it cannot be read.
        // The other referee's name is unavailable in that case, which is why the
        // taken-over screen has to cope without it.
        setWatch({ status: 'takenOver', byName: '', at: null });
      },
    );
  }, [tournamentId, courtId, deviceId]);

  return watch;
}
