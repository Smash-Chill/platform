import { useCallback, useMemo, useRef, useState } from 'react';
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
  readonly reset: (state?: MatchState) => void;
}

/**
 * Scoring state for one match.
 *
 * The engine owns the rules; this hook owns only what the screen needs. A tap updates
 * local state first and *then* writes, because the referee must never wait for the
 * network to see their own point (ARCHITECTURE.md section 5.3). The write carries the
 * absolute score rather than an increment, so a retry or a replay cannot double-count
 * (non-negotiable 4, D-05).
 *
 * Offline persistence across a reload is P4.4; this keeps state in memory.
 */
export function useScoring(options: {
  readonly tournamentId: string;
  readonly courtId: string;
  readonly matchId: string | null;
  readonly rules: ScoringRules;
  readonly deviceId: string | null;
  readonly initial?: MatchState;
}): Scoring {
  const { rules } = options;
  const [state, setState] = useState<MatchState>(() => options.initial ?? createMatchState(rules));
  const [sync, setSync] = useState<SyncStatus>('synced');
  const [endsSwapped, setEndsSwapped] = useState(false);

  // Only the newest write matters: scores are absolute, so an older one landing later
  // would move the board backwards.
  const writeSeq = useRef(0);

  const push = useCallback(
    (next: MatchState) => {
      if (options.matchId === null || options.deviceId === null) return;
      const seq = ++writeSeq.current;
      setSync(navigator.onLine ? 'syncing' : 'savedOnPhone');

      void writeLiveScore({
        tournamentId: options.tournamentId,
        courtId: options.courtId,
        matchId: options.matchId,
        state: next,
        deviceId: options.deviceId,
      }).then((ok) => {
        // A later tap has already superseded this write; its status is the one to show.
        if (seq !== writeSeq.current) return;
        setSync(ok ? 'synced' : navigator.onLine ? 'waiting' : 'savedOnPhone');
      });
    },
    [options.tournamentId, options.courtId, options.matchId, options.deviceId],
  );

  const point = useCallback(
    (side: MatchSide) => {
      setState((current) => {
        const next = applyPoint(rules, current, side);
        // Points after the match has ended are ignored by the engine, so nothing to send.
        if (next === current) return current;
        push(next);
        return next;
      });
    },
    [rules, push],
  );

  const undo = useCallback(() => {
    setState((current) => {
      const next = undoPoint(rules, current);
      if (next === current) return current;
      push(next);
      return next;
    });
  }, [rules, push]);

  const reset = useCallback(
    (next?: MatchState) => {
      setState(next ?? createMatchState(rules));
      setEndsSwapped(false);
      setSync('synced');
    },
    [rules],
  );

  /**
   * Swapping ends is a display change only. It never touches the score: A stays A in
   * every record, so a swap cannot corrupt a result or confuse the board.
   */
  const swapEnds = useCallback(() => setEndsSwapped((value) => !value), []);

  const flags = useMemo(() => matchFlags(rules, state), [rules, state]);

  return { state, flags, sync, point, undo, swapEnds, endsSwapped, reset };
}
