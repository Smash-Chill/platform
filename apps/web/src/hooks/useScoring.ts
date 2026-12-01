import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyPoint,
  createMatchState,
  matchFlags,
  undoPoint,
  type MatchFlags,
  type MatchSide,
  type MatchState,
  type ScoringRules,
} from '@snc/engine';
import { writeLiveScore } from '../data/matches.ts';
import { loadScore, saveScore } from '../data/scoreStore.ts';

/** What the referee is told about the last write (UI_SPEC.md section 3). */
export type SyncStatus = 'savedOnPhone' | 'syncing' | 'synced' | 'waiting';

export interface Scoring {
  readonly state: MatchState;
  readonly flags: MatchFlags;
  readonly sync: SyncStatus;
  readonly point: (side: MatchSide) => void;
  readonly undo: () => void;
  readonly swapEnds: () => void;
  readonly endsSwapped: boolean;
  /** True when this match was recovered from the phone after a reload (P4.4). */
  readonly restored: boolean;
}

/**
 * Scoring state for one match.
 *
 * The engine owns the rules; this hook owns only what the screen needs.
 *
 * Order of operations on every tap, and the reason for it: the engine computes the new
 * state, the phone saves it, and only then does the network write go out. A referee must
 * never wait for the network to see their own point, and a point that reached the phone
 * must never be lost because the write failed (ARCHITECTURE.md section 5.3, D-04).
 *
 * Writes carry the absolute score rather than an increment, so a retry, a reload or an
 * offline replay cannot double-count (non-negotiable 4, D-05).
 */
export function useScoring(options: {
  readonly tournamentId: string;
  readonly courtId: string;
  readonly matchId: string;
  readonly rules: ScoringRules;
  readonly deviceId: string | null;
  /** Set false to stop writing, for example once a conflict has been detected (P4.6). */
  readonly writable?: boolean;
}): Scoring {
  const { rules, matchId, tournamentId, courtId } = options;
  const writable = options.writable ?? true;

  // Restored synchronously, so the first render already shows the recovered score rather
  // than flashing 0-0 and correcting itself.
  const recovered = useMemo(
    () => loadScore(tournamentId, courtId, matchId),
    [tournamentId, courtId, matchId],
  );

  const [state, setState] = useState<MatchState>(
    () => recovered?.state ?? createMatchState(rules),
  );
  const [sync, setSync] = useState<SyncStatus>(
    recovered?.pending === true ? 'waiting' : 'synced',
  );
  const [endsSwapped, setEndsSwapped] = useState(false);

  // Only the newest write matters: scores are absolute, so an older reply landing later
  // would move the status backwards.
  const writeSeq = useRef(0);
  // What still needs sending, for the reconnect retry.
  const unsent = useRef<MatchState | null>(recovered?.pending === true ? recovered.state : null);

  const push = useCallback(
    (next: MatchState) => {
      if (options.deviceId === null || !writable) return;
      const seq = ++writeSeq.current;
      unsent.current = next;
      setSync(navigator.onLine ? 'syncing' : 'savedOnPhone');

      void writeLiveScore({
        tournamentId,
        courtId,
        matchId,
        state: next,
        deviceId: options.deviceId,
      }).then((ok) => {
        if (seq !== writeSeq.current) return;
        if (ok) {
          unsent.current = null;
          setSync('synced');
          saveScore({ tournamentId, courtId, matchId, state: next, pending: false });
          return;
        }
        setSync(navigator.onLine ? 'waiting' : 'savedOnPhone');
      });
    },
    [tournamentId, courtId, matchId, options.deviceId, writable],
  );

  /** Saves on the phone first, then sends. */
  const commit = useCallback(
    (next: MatchState) => {
      saveScore({ tournamentId, courtId, matchId, state: next, pending: true });
      push(next);
    },
    [tournamentId, courtId, matchId, push],
  );

  // Resend when the connection comes back. The score is absolute, so sending the latest
  // state is enough: there is no queue of points to replay in order.
  useEffect(() => {
    const resend = () => {
      const outstanding = unsent.current;
      if (outstanding !== null) push(outstanding);
    };
    window.addEventListener('online', resend);
    return () => window.removeEventListener('online', resend);
  }, [push]);

  const point = useCallback(
    (side: MatchSide) => {
      setState((current) => {
        const next = applyPoint(rules, current, side);
        // The engine ignores points after the match has ended.
        if (next === current) return current;
        commit(next);
        return next;
      });
    },
    [rules, commit],
  );

  const undo = useCallback(() => {
    setState((current) => {
      const next = undoPoint(rules, current);
      if (next === current) return current;
      commit(next);
      return next;
    });
  }, [rules, commit]);

  /**
   * Swapping ends is a display change only. It never touches the score: A stays A in
   * every record, so a swap cannot corrupt a result or confuse the board.
   */
  const swapEnds = useCallback(() => setEndsSwapped((value) => !value), []);

  const flags = useMemo(() => matchFlags(rules, state), [rules, state]);

  return {
    state,
    flags,
    sync,
    point,
    undo,
    swapEnds,
    endsSwapped,
    restored: recovered !== null,
  };
}
