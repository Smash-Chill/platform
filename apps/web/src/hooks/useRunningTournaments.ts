import { onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import type { Tournament } from '@snc/engine';
import { col } from '../data/firestore.ts';

export interface TournamentOption {
  readonly id: string;
  readonly tournament: Tournament;
}

/**
 * Running tournaments, which are the only ones a referee can claim a court in
 * (UI_SPEC.md section 3). One listener, scoped by status, so this costs a handful of
 * reads rather than the whole collection.
 */
export function useRunningTournaments(): {
  readonly options: readonly TournamentOption[];
  readonly loading: boolean;
} {
  const [options, setOptions] = useState<readonly TournamentOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(col.tournaments(), where('status', '==', 'running')),
      (snapshot) => {
        setOptions(snapshot.docs.map((d) => ({ id: d.id, tournament: d.data() })));
        setLoading(false);
      },
      (error) => {
        console.error('Could not load tournaments', error);
        setLoading(false);
      },
    );
    return unsubscribe;
  }, []);

  return { options, loading };
}
