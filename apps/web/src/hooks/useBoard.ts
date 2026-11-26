import { onValue } from 'firebase/database';
import { onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { resolveMatches, type Entry, type LiveRecord, type Match, type Tournament } from '@snc/engine';
import { col, ref } from '../data/firestore.ts';
import { storedToScorePairs } from '../data/convert.ts';
import { liveForTournament } from '../data/realtime.ts';

export interface BoardCourt {
  readonly courtId: string;
  readonly live: LiveRecord | null;
  readonly match: Match | null;
  readonly nameA: string;
  readonly nameB: string;
}

export interface Board {
  readonly tournament: Tournament | null;
  readonly courts: readonly BoardCourt[];
  readonly upNext: readonly { readonly number: number; readonly a: string; readonly b: string; readonly courtId: string }[];
  readonly done: number;
  readonly total: number;
  /** False when the Realtime Database connection has dropped (UI_SPEC.md general rules). */
  readonly connected: boolean;
  readonly lastUpdate: number | null;
}

/**
 * Everything the board shows (P4.7).
 *
 * Live scores come from the Realtime Database, which is metered by bandwidth rather than
 * by read (D-02), so a board left on all day costs nothing against the Firestore quota.
 * Names come from the Firestore matches and entries the board already has to load once.
 */
export function useBoard(tournamentId: string): Board {
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [matches, setMatches] = useState<readonly { id: string; data: Match }[]>([]);
  const [entries, setEntries] = useState<readonly { id: string; data: Entry }[]>([]);
  const [liveByCourt, setLiveByCourt] = useState<Readonly<Record<string, LiveRecord>>>({});
  const [connected, setConnected] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);

  useEffect(() => {
    if (tournamentId === '') return;
    return onSnapshot(ref.tournament(tournamentId), (snapshot) =>
      setTournament(snapshot.data() ?? null),
    );
  }, [tournamentId]);

  useEffect(() => {
    if (tournamentId === '') return;
    return onSnapshot(col.matches(tournamentId), (snapshot) =>
      setMatches(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
    );
  }, [tournamentId]);

  useEffect(() => {
    if (tournamentId === '') return;
    return onSnapshot(col.entries(tournamentId), (snapshot) =>
      setEntries(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
    );
  }, [tournamentId]);

  useEffect(() => {
    if (tournamentId === '') return;
    return onValue(
      liveForTournament(tournamentId),
      (snapshot) => {
        // Score pairs are stored as {a, b} maps (DATA_MODEL.md section 2), so they are
        // normalised to the engine's tuples here, at the boundary, exactly as the
        // Firestore converter does. Casting at the point of use instead would leave the
        // raw shape to leak into screens.
        const raw = (snapshot.val() as Record<string, Record<string, unknown>> | null) ?? {};
        const normalised: Record<string, LiveRecord> = {};
        for (const [courtId, record] of Object.entries(raw)) {
          normalised[courtId] = {
            ...(record as unknown as LiveRecord),
            games: storedToScorePairs(record.games),
          };
        }
        setLiveByCourt(normalised);
        setConnected(true);
        setLastUpdate(Date.now());
      },
      () => setConnected(false),
    );
  }, [tournamentId]);

  return useMemo(() => {
    const entryNames = new Map(entries.map((entry) => [entry.id, entry.data.displayName]));
    const matchById = new Map(matches.map((match) => [match.id, match.data]));

    const resolutions = resolveMatches({
      matches: matches.map((match) => ({
        id: match.id,
        number: match.data.number,
        stageId: match.data.stageId,
        slotA: match.data.slotA,
        slotB: match.data.slotB,
        status: match.data.status,
        winner: match.data.result?.winner ?? null,
        ...(match.data.playedEntryA === undefined ? {} : { playedEntryA: match.data.playedEntryA }),
        ...(match.data.playedEntryB === undefined ? {} : { playedEntryB: match.data.playedEntryB }),
      })),
      groups: [],
    });

    const nameOf = (matchId: string, side: 'a' | 'b'): string => {
      const slot = resolutions.get(matchId)?.[side];
      if (slot === undefined) return '—';
      if (slot.state === 'entry') return entryNames.get(slot.entryId) ?? slot.entryId;
      if (slot.state === 'bye') return 'Bye';
      return slot.label;
    };

    const courts = (tournament?.courts ?? []).map((courtId): BoardCourt => {
      const live = liveByCourt[courtId] ?? null;
      const match = live === null ? null : (matchById.get(live.matchId) ?? null);
      return {
        courtId,
        live,
        match,
        nameA: live === null ? '—' : nameOf(live.matchId, 'a'),
        nameB: live === null ? '—' : nameOf(live.matchId, 'b'),
      };
    });

    const upNext = matches
      .filter((match) => match.data.status === 'scheduled')
      .sort((x, y) => x.data.queueOrder - y.data.queueOrder || x.data.number - y.data.number)
      .slice(0, 5)
      .map((match) => ({
        number: match.data.number,
        a: nameOf(match.id, 'a'),
        b: nameOf(match.id, 'b'),
        courtId: match.data.courtId,
      }));

    return {
      tournament,
      courts,
      upNext,
      done: matches.filter((match) =>
        ['done', 'walkover', 'retired'].includes(match.data.status),
      ).length,
      total: matches.length,
      connected,
      lastUpdate,
    };
  }, [tournament, matches, entries, liveByCourt, connected, lastUpdate]);
}
