import { useState } from 'react';
import type { MatchSide, ScoringRules } from '@snc/engine';
import { finishMatch, type FinishKind } from '../../data/matches.ts';
import { useClaimWatch } from '../../hooks/useClaimWatch.ts';
import { useScoring } from '../../hooks/useScoring.ts';
import { useWakeLock } from '../../hooks/useWakeLock.ts';
import { useT } from '../../i18n/index.tsx';

interface Props {
  readonly tournamentId: string;
  readonly courtId: string;
  readonly matchId: string;
  readonly matchNumber: number;
  readonly rules: ScoringRules;
  readonly nameA: string;
  readonly nameB: string;
  readonly refereeName: string;
  readonly deviceId: string | null;
  readonly version: number;
  readonly onFinished: () => void;
}

/**
 * Scoring screen (P4.3, UI_SPEC.md section 3).
 *
 * Two large tap areas: a tap anywhere on a side adds a point. Everything is sized from
 * the viewport so the same screen works on a phone held one-handed and on a laptop, and
 * nothing moves position as the score changes — a referee should be able to tap without
 * looking.
 */
export function ScoringView(props: Props) {
  const t = useT();
  const [conflict, setConflict] = useState(false);
  const claimWatch = useClaimWatch(props.tournamentId, props.courtId, props.deviceId);
  const takenOver = claimWatch.status === 'takenOver';

  const scoring = useScoring({
    tournamentId: props.tournamentId,
    courtId: props.courtId,
    matchId: props.matchId,
    rules: props.rules,
    deviceId: props.deviceId,
    // Once an admin has changed the match or another phone has the court, this device
    // stops writing. The local copy is kept for an admin to review (D-07).
    writable: !conflict && !takenOver,
  });
  useWakeLock(!takenOver);

  const [confirming, setConfirming] = useState<FinishKind | null>(null);
  const [reason, setReason] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { state, flags } = scoring;
  // Swapping ends is presentation only; A is always A in the record.
  const left: MatchSide = scoring.endsSwapped ? 'B' : 'A';
  const right: MatchSide = scoring.endsSwapped ? 'A' : 'B';

  const scoreOf = (side: MatchSide) => (side === 'A' ? state.a : state.b);
  // The side ahead in the current game gets the red score, as on a broadcast scoreboard.
  const lead: MatchSide | null = state.a === state.b ? null : state.a > state.b ? 'A' : 'B';
  const nameOf = (side: MatchSide) => (side === 'A' ? props.nameA : props.nameB);
  const gamesWonBy = (side: MatchSide) =>
    state.games.filter(([a, b]) => (side === 'A' ? a > b : b > a)).length;

  const tagFor = (side: MatchSide): string | null => {
    if (side === 'A' && flags.matchPointA) return t('score.matchPoint');
    if (side === 'B' && flags.matchPointB) return t('score.matchPoint');
    if (side === 'A' && flags.gamePointA) return t('score.gamePoint');
    if (side === 'B' && flags.gamePointB) return t('score.gamePoint');
    return null;
  };

  async function declare(kind: FinishKind) {
    if (props.deviceId === null) return;
    setBusy(true);
    setFailure(null);

    const winner: MatchSide =
      kind === 'done' ? (state.winner ?? 'A') : scoring.endsSwapped ? 'B' : 'A';

    const outcome = await finishMatch({
      tournamentId: props.tournamentId,
      matchId: props.matchId,
      courtId: props.courtId,
      kind,
      winner,
      state: scoring.state,
      reason: kind === 'done' ? '' : reason.trim(),
      refereeName: props.refereeName,
      deviceId: props.deviceId,
      currentVersion: props.version,
    });

    setBusy(false);
    if (outcome.ok) {
      props.onFinished();
      return;
    }
    if (outcome.failure === 'stale') {
      // The version moved under us: an admin corrected or locked this match. Stop
      // writing and keep the local copy for them to review (D-07, ENGINE.md section 10).
      setConflict(true);
      setConfirming(null);
      return;
    }
    setFailure(t('score.writeFailed'));
  }

  const syncLabel = {
    savedOnPhone: t('score.savedOnPhone'),
    syncing: t('score.syncing'),
    synced: t('score.synced'),
    waiting: t('score.waiting'),
  }[scoring.sync];

  if (takenOver) {
    const at = claimWatch.status === 'takenOver' ? claimWatch.at : null;
    const byName = claimWatch.status === 'takenOver' ? claimWatch.byName : '';
    return (
      <section className="tournament-board mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-5 px-5">
        <h1 className="text-[clamp(1.5rem,6vw,2.5rem)] font-semibold">
          {t('score.takenOver')}
        </h1>
        <p className="text-[clamp(1rem,3.2vw,1.25rem)]">
          {byName === ''
            ? t('score.takenOverUnknown')
            : t('score.takenOverBy', {
                name: byName,
                time: at === null ? '' : new Date(at).toLocaleTimeString(),
              })}
        </p>
        <p className="text-[clamp(0.95rem,2.8vw,1.1rem)] text-muted">
          {t('score.takenOverKept')}
        </p>
        <a
          href="/ref"
          className="min-h-tap flex items-center justify-center rounded-xl bg-brand text-[clamp(1.1rem,4vw,1.4rem)] font-semibold text-brand-ink"
        >
          {t('score.claimAgain')}
        </a>
      </section>
    );
  }

  return (
    <section className="tournament-board flex min-h-dvh flex-col">
      {/* Match number, game, completed games and sync status: small, out of the way. */}
      <header className="flex flex-wrap items-center justify-between gap-3 bg-brand px-4 py-3 text-[clamp(0.8rem,2.2vw,1rem)] text-brand-ink">
        <span>
          <span className="font-mono font-bold">M{props.matchNumber}</span>
          <span className="mx-2 opacity-70">·</span>
          <span className="opacity-90">{t('score.game')} {state.gameNo}</span>
        </span>
        <span className="flex items-center gap-2">
          {state.games.map(([a, b], index) => (
            <span key={index} className="rounded bg-white/20 px-2 py-0.5 font-mono">
              {a}-{b}
            </span>
          ))}
        </span>
        <span
          className={`rounded-full px-3 py-1 font-bold ${
            scoring.sync === 'synced'
              ? 'bg-white text-ok'
              : scoring.sync === 'syncing'
                ? 'bg-white/25 text-white'
                : 'bg-amber-300 text-amber-950'
          }`}
        >
          {syncLabel}
        </span>
      </header>

      {/* Flags that apply to the whole match. */}
      <div className="flex min-h-7 flex-wrap items-center justify-center gap-2 px-4 text-[clamp(0.75rem,2.2vw,0.95rem)] uppercase tracking-wide">
        {flags.deuce && (
          <span className="rounded bg-[#272727] px-2 py-0.5 text-white">{t('score.deuce')}</span>
        )}
        {flags.goldenPoint && (
          <span className="rounded bg-amber-400/25 px-2 py-0.5 text-amber-900">{t('score.goldenPoint')}</span>
        )}
        {flags.changeEndsNow && (
          <span className="rounded bg-sky-400/25 px-2 py-0.5 text-sky-900">{t('score.changeEnds')}</span>
        )}
      </div>

      {/* The two tap areas. Equal halves, full height, no gap to mis-tap into. */}
      <div className="grid flex-1 grid-cols-2 gap-2 p-2">
        {[left, right].map((side) => (
          <button
            key={side}
            type="button"
            onClick={() => scoring.point(side)}
            disabled={state.finished || conflict}
            className="flex flex-col items-center justify-center rounded-2xl bg-surface-2 transition-colors active:bg-surface-3 disabled:text-muted"
          >
            <span className="px-3 text-center text-[clamp(1rem,3.5vw,1.5rem)] font-semibold leading-tight">
              {nameOf(side)}
            </span>
            <span className={`font-mono text-[clamp(4rem,22vw,10rem)] font-extrabold leading-none tabular-nums ${
              lead === side ? 'text-brand' : 'text-text'
            }`}>
              {scoreOf(side)}
            </span>
            <span className="text-[clamp(0.8rem,2.5vw,1rem)] text-muted">
              {t('score.gamesWon')} {gamesWonBy(side)}
            </span>
            <span className="mt-1 min-h-6 text-[clamp(0.75rem,2.2vw,0.9rem)] font-semibold uppercase tracking-wide text-warn">
              {tagFor(side) ?? ''}
            </span>
          </button>
        ))}
      </div>

      {conflict && (
        <p
          role="alert"
          className="mx-2 rounded-lg border border-amber-500/70 bg-amber-500/15 p-3 text-[clamp(0.9rem,2.8vw,1.05rem)]"
        >
          {t('score.conflictBanner')}
        </p>
      )}

      {scoring.restored && !conflict && (
        <p className="mx-2 rounded-lg border border-sky-500/50 bg-sky-500/10 p-3 text-[clamp(0.85rem,2.5vw,1rem)]">
          {t('score.restored')}
        </p>
      )}

      {failure !== null && (
        <p role="alert" className="mx-2 rounded-lg border border-red-500/60 bg-danger/15 p-3">
          {failure}
        </p>
      )}

      {/* Controls. Undo is far from the tap areas on purpose. */}
      <footer className="grid grid-cols-3 gap-2 p-2">
        <button
          type="button"
          onClick={scoring.undo}
          className="min-h-tap rounded-xl border border-line text-[clamp(0.9rem,3vw,1.1rem)] font-semibold"
        >
          {t('score.undo')}
        </button>
        <button
          type="button"
          onClick={scoring.swapEnds}
          className="min-h-tap rounded-xl border border-line text-[clamp(0.9rem,3vw,1.1rem)] font-semibold"
        >
          {t('score.swapEnds')}
        </button>
        <button
          type="button"
          disabled={!state.finished || busy}
          onClick={() => setConfirming('done')}
          className="min-h-tap rounded-xl bg-brand text-[clamp(0.9rem,3vw,1.1rem)] font-bold text-brand-ink disabled:opacity-40"
        >
          {t('score.finish')}
        </button>
      </footer>

      <div className="grid grid-cols-2 gap-2 px-2 pb-3">
        <button
          type="button"
          onClick={() => setConfirming('walkover')}
          className="min-h-12 rounded-xl border border-line text-sm"
        >
          {t('score.walkover')}
        </button>
        <button
          type="button"
          onClick={() => setConfirming('retired')}
          className="min-h-12 rounded-xl border border-line text-sm"
        >
          {t('score.retired')}
        </button>
      </div>

      {/* Confirmation, showing the final score so a mis-tap is visible before it is saved. */}
      {confirming !== null && (
        <div className="fixed inset-0 flex items-end justify-center bg-surface/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface-2 p-5 shadow-xl">
            <h2 className="text-[clamp(1.1rem,4vw,1.4rem)] font-semibold">
              {confirming === 'done'
                ? t('score.confirmFinish')
                : confirming === 'walkover'
                  ? t('score.confirmWalkover')
                  : t('score.confirmRetired')}
            </h2>
            <p className="mt-2 font-mono text-[clamp(1rem,3.5vw,1.25rem)]">
              {state.games.map(([a, b]) => `${a}-${b}`).join(', ') || `${state.a}-${state.b}`}
            </p>

            {confirming !== 'done' && (
              <label className="mt-4 flex flex-col gap-2">
                <span className="text-sm">{t('score.reason')}</span>
                <input
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  className="min-h-12 rounded-lg border border-line bg-surface-2 px-3"
                />
                <span className="text-sm text-muted">{t('score.reasonWhy')}</span>
              </label>
            )}

            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirming(null);
                  setReason('');
                }}
                className="min-h-tap rounded-xl border border-line font-semibold"
              >
                {t('score.cancel')}
              </button>
              <button
                type="button"
                disabled={busy || (confirming !== 'done' && reason.trim() === '')}
                onClick={() => void declare(confirming)}
                className="min-h-tap rounded-xl bg-brand font-semibold text-brand-ink disabled:opacity-40"
              >
                {busy ? t('score.saving') : t('score.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
