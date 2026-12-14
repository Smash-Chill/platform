import { onValue } from 'firebase/database';
import { onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  deriveTournamentState,
  type Category,
  type Entry,
  type Group,
  type GroupStanding,
  type LiveRecord,
  type Match,
  type MatchResolution,
  type Resolved,
  type Tournament,
} from '@snc/engine';
import { storedToScorePairs } from '../data/convert.ts';
import { col, ref } from '../data/firestore.ts';
import { liveForTournament } from '../data/realtime.ts';

export interface Row<T> {
  readonly id: string;
  readonly data: T;
}

export type { GroupStanding };

export interface PublicTournament {
  readonly loading: boolean;
  readonly tournament: Tournament | null;
  readonly categories: readonly Row<Category>[];
  readonly entries: readonly Row<Entry>[];
  readonly groups: readonly Row<Group>[];
  readonly matches: readonly Row<Match>[];
  readonly entryNames: ReadonlyMap<string, string>;
  readonly liveByCourt: Readonly<Record<string, LiveRecord>>;
  /** False when the Realtime Database is unreachable or over its connection limit. */
  readonly liveAvailable: boolean;
  readonly standings: readonly GroupStanding[];
  /** Overall seed order per stage, so a bracket's seed references can resolve. */
  readonly seedOrderByStage: ReadonlyMap<string, readonly string[]>;
  /** What every match slot resolves to, shared with the control page's conflict check. */
  readonly resolutions: ReadonlyMap<string, MatchResolution>;
  readonly nameOf: (matchId: string, side: 'a' | 'b') => string;
  readonly slotOf: (matchId: string, side: 'a' | 'b') => Resolved | undefined;
}

const RESULT_STATUSES = ['done', 'walkover', 'retired'];

/**
 * Everything a public page needs for one tournament.
 *
 * Four Firestore listeners, all scoped to this tournament, plus one Realtime Database
 * listener for live scores. That shape is the read budget (DATA_MODEL.md section 6):
 * live scores never touch Firestore (D-02), so a page left open all day costs a handful
 * of reads rather than one per rally per viewer.
 *
 * Standings, qualification and slot resolution are all computed here from results, never
 * read from storage, so no screen can show a stale table (ARCHITECTURE.md section 3).
 */
export function usePublicTournament(tournamentId: string): PublicTournament {
  const on = tournamentId !== '';
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [categories, setCategories] = useState<readonly Row<Category>[]>([]);
  const [entries, setEntries] = useState<readonly Row<Entry>[]>([]);
  const [groups, setGroups] = useState<readonly Row<Group>[]>([]);
  const [matches, setMatches] = useState<readonly Row<Match>[]>([]);
  const [liveByCourt, setLiveByCourt] = useState<Readonly<Record<string, LiveRecord>>>({});
  const [liveAvailable, setLiveAvailable] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!on) return;
    return onSnapshot(ref.tournament(tournamentId), (snapshot) => {
      setTournament(snapshot.data() ?? null);
      setLoading(false);
    });
  }, [on, tournamentId]);

  useEffect(() => {
    if (!on) return;
    return onSnapshot(col.categories(tournamentId), (snapshot) =>
      setCategories(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
    );
  }, [on, tournamentId]);

  useEffect(() => {
    if (!on) return;
    return onSnapshot(col.entries(tournamentId), (snapshot) =>
      setEntries(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
    );
  }, [on, tournamentId]);

  useEffect(() => {
    if (!on) return;
    return onSnapshot(col.groups(tournamentId), (snapshot) =>
      setGroups(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
    );
  }, [on, tournamentId]);

  useEffect(() => {
    if (!on) return;
    return onSnapshot(col.matches(tournamentId), (snapshot) =>
      setMatches(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
    );
  }, [on, tournamentId]);

  // Live scores. Realtime Database allows 100 simultaneous connections on Spark, so a
  // busy venue can run out; a failure here means results-only, never a broken page (P5.5).
  useEffect(() => {
    if (!on) return;
    return onValue(
      liveForTournament(tournamentId),
      (snapshot) => {
        const raw = (snapshot.val() as Record<string, Record<string, unknown>> | null) ?? {};
        const normalised: Record<string, LiveRecord> = {};
        for (const [courtId, record] of Object.entries(raw)) {
          normalised[courtId] = {
            ...(record as unknown as LiveRecord),
            games: storedToScorePairs(record.games),
          };
        }
        setLiveByCourt(normalised);
        setLiveAvailable(true);
      },
      (error) => {
        console.error('Live scores unavailable; showing results only', error);
        setLiveAvailable(false);
      },
    );
  }, [on, tournamentId]);

  return useMemo(() => {
    const entryNames = new Map(entries.map((entry) => [entry.id, entry.data.displayName]));

    const { standings, seedOrderByStage, resolutions } = deriveTournamentState({
      categories,
      entries,
      groups,
      matches,
    });

    const slotOf = (matchId: string, side: 'a' | 'b'): Resolved | undefined =>
      resolutions.get(matchId)?.[side];

    const nameOf = (matchId: string, side: 'a' | 'b'): string => {
      const slot = slotOf(matchId, side);
      if (slot === undefined) return '—';
      if (slot.state === 'entry') return entryNames.get(slot.entryId) ?? slot.entryId;
      if (slot.state === 'bye') return 'Bye';
      return slot.label;
    };

    return {
      loading,
      tournament,
      categories,
      entries,
      groups,
      matches,
      entryNames,
      liveByCourt,
      liveAvailable,
      standings,
      seedOrderByStage,
      resolutions,
      nameOf,
      slotOf,
    };
  }, [
    loading,
    tournament,
    categories,
    entries,
    groups,
    matches,
    liveByCourt,
    liveAvailable,
  ]);
}

export { RESULT_STATUSES };
