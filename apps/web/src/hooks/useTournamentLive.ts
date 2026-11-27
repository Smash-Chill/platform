import { onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  matchPlayability,
  nextMatch,
  resolveMatches,
  type Entry,
  type Group,
  type Match,
  type Playability,
  type QueuedMatch,
  type Tournament,
} from '@snc/engine';
import { col, ref } from '../data/firestore.ts';

interface WithId<T> {
  readonly id: string;
  readonly data: T;
}

const RESULT_STATUSES = ['done', 'walkover', 'retired'];

function useCollection<T>(
  enabled: boolean,
  subscribe: (onNext: (rows: readonly WithId<T>[]) => void) => () => void,
  label: string,
): readonly WithId<T>[] {
  const [rows, setRows] = useState<readonly WithId<T>[]>([]);
  useEffect(() => {
    if (!enabled) return;
    try {
      return subscribe(setRows);
    } catch (error) {
      console.error(`Could not listen to ${label}`, error);
      return;
    }
    // The subscribe closure is rebuilt per render; `enabled` and the label are what
    // actually change, and the callers below key on the tournament and court.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, label]);
  return rows;
}

export interface CourtQueue {
  readonly loading: boolean;
  readonly tournament: Tournament | null;
  readonly queue: readonly QueuedMatch[];
  readonly entryNames: ReadonlyMap<string, string>;
  readonly next: QueuedMatch | null;
  readonly blocked: readonly { readonly matchId: string; readonly reason: string }[];
  readonly liveMatch: WithId<Match> | null;
  readonly matchById: ReadonlyMap<string, Match>;
  readonly playabilityOf: (match: QueuedMatch) => Playability;
}

/**
 * Everything one court's referee screen needs, from one tournament only.
 *
 * Listeners are scoped to this tournament (DATA_MODEL.md section 6). Matches change
 * about twice each during a day, so they stay cheap, and the whole queue is derived:
 * nothing about playability is stored (ARCHITECTURE.md section 3).
 */
export function useCourtQueue(tournamentId: string, courtId: string): CourtQueue {
  const on = tournamentId !== '';
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!on) return;
    return onSnapshot(ref.tournament(tournamentId), (snapshot) => {
      setTournament(snapshot.data() ?? null);
    });
  }, [on, tournamentId]);

  const allMatches = useCollection<Match>(
    on,
    (next) =>
      onSnapshot(col.matches(tournamentId), (snapshot) => {
        next(snapshot.docs.map((d) => ({ id: d.id, data: d.data() })));
        setLoading(false);
      }),
    `matches:${tournamentId}`,
  );

  const courtMatchesRaw = useCollection<Match>(
    on && courtId !== '',
    (next) =>
      onSnapshot(
        query(col.matches(tournamentId), where('courtId', '==', courtId), orderBy('queueOrder')),
        (snapshot) => next(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
      ),
    `court:${tournamentId}:${courtId}`,
  );

  const entries = useCollection<Entry>(
    on,
    (next) =>
      onSnapshot(col.entries(tournamentId), (snapshot) =>
        next(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
      ),
    `entries:${tournamentId}`,
  );

  const groups = useCollection<Group>(
    on,
    (next) =>
      onSnapshot(col.groups(tournamentId), (snapshot) =>
        next(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
      ),
    `groups:${tournamentId}`,
  );

  return useMemo(() => {
    const entryNames = new Map(entries.map((entry) => [entry.id, entry.data.displayName]));

    const resolutions = resolveMatches({
      matches: allMatches.map((match) => ({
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
      groups: groups.map((group) => ({
        id: group.id,
        name: group.data.name,
        stageId: group.data.stageId,
        finalized: group.data.status === 'finalized',
        // An admin's tie decision is the final order once recorded (ENGINE.md section 5).
        rankedEntryIds: group.data.tieDecisions ?? group.data.entryIds,
      })),
    });

    const courts = tournament?.courts ?? [];

    /**
     * Rest is measured in global queue slots (ENGINE.md section 9), but only the
     * per-court `queueOrder` is stored. Courts are assigned round-robin at draw lock, so
     * the global slot is reconstructible: position k on the i-th court is
     * (k - 1) * courts + i.
     *
     * An admin who moves matches between courts by hand breaks that assumption. That
     * makes a rest reason advisory rather than wrong: it changes which match the screen
     * offers first, never whether a match can be played at all.
     */
    const globalSlotOf = (match: Match): number => {
      const courtIndex = Math.max(0, courts.indexOf(match.courtId));
      return (match.queueOrder - 1) * Math.max(1, courts.length) + courtIndex;
    };

    const liveEntryCourts = new Map<string, string>();
    const lastSlotByEntry = new Map<string, number>();
    for (const match of allMatches) {
      const played = [match.data.playedEntryA, match.data.playedEntryB];
      if (match.data.status === 'live') {
        for (const entryId of played) {
          if (entryId !== undefined) liveEntryCourts.set(entryId, match.data.courtId);
        }
      }
      if (match.data.status === 'live' || RESULT_STATUSES.includes(match.data.status)) {
        const slot = globalSlotOf(match.data);
        for (const entryId of played) {
          if (entryId === undefined) continue;
          lastSlotByEntry.set(entryId, Math.max(lastSlotByEntry.get(entryId) ?? -1, slot));
        }
      }
    }

    /**
     * Only matches that could still be played belong in the queue.
     *
     * Found by running a match through: a finished match was being listed under
     * "Waiting on" with the reason "this match is already done", which is noise — the
     * court is not waiting for it. The engine keeps its own status guard; this stops a
     * finished match ever reaching it.
     */
    const queue: QueuedMatch[] = courtMatchesRaw
      .filter((match) => match.data.status === 'scheduled' || match.data.status === 'live')
      .map((match) => {
      const resolution = resolutions.get(match.id);
      return {
        id: match.id,
        number: match.data.number,
        courtId: match.data.courtId,
        queueOrder: match.data.queueOrder,
        status: match.data.status,
        a: resolution?.a ?? { state: 'pending', label: '…' },
        b: resolution?.b ?? { state: 'pending', label: '…' },
        // The stage's rest setting is snapshotted per match in P6.8; until a draw is
        // locked with one, a single slot is the template default.
        minRestSlots: 1,
      };
    });

    const firstScheduled = courtMatchesRaw.find((match) => match.data.status === 'scheduled');
    const context = {
      liveEntryCourts,
      lastSlotByEntry,
      currentSlot: firstScheduled === undefined ? 0 : globalSlotOf(firstScheduled.data),
      entryNames,
    };

    const { next, blocked } = nextMatch(queue, context);

    return {
      loading,
      tournament,
      queue,
      entryNames,
      next,
      blocked,
      liveMatch: courtMatchesRaw.find((match) => match.data.status === 'live') ?? null,
      matchById: new Map(courtMatchesRaw.map((match) => [match.id, match.data])),
      playabilityOf: (match: QueuedMatch) => matchPlayability(match, context),
    };
  }, [allMatches, courtMatchesRaw, entries, groups, tournament, loading]);
}
