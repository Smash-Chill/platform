import { useState } from 'react';
import { Link, useParams } from 'react-router';
import type { QueuedMatch } from '@snc/engine';
import { startMatch } from '../../data/matches.ts';
import { deviceId } from '../../firebase/auth.ts';
import { useRememberedName } from '../../hooks/useRememberedName.ts';
import { useCourtQueue } from '../../hooks/useTournamentLive.ts';
import { ScoringView } from './ScoringView.tsx';
import { useOnline } from '../../hooks/useOnline.ts';
import { useT } from '../../i18n/index.tsx';
import { useDialogs } from '../../components/Dialogs.tsx';

/** A slot's name once resolved, or its pending label. */
function slotLabel(slot: QueuedMatch['a'], names: ReadonlyMap<string, string>): string {
  if (slot.state === 'entry') return names.get(slot.entryId) ?? slot.entryId;
  if (slot.state === 'bye') return 'Bye';
  return slot.label;
}

/** "21, best of 3, deuce, golden point 29" (UI_SPEC.md section 3). */
function rulesSummary(rules: {
  pointsToWin: number;
  bestOf: number;
  winBy2: boolean;
  goldenPointAt: number | null;
}): string {
  const parts = [String(rules.pointsToWin), `best of ${String(rules.bestOf)}`];
  parts.push(rules.winBy2 ? 'deuce' : 'no deuce');
  if (rules.goldenPointAt !== null) parts.push(`golden point ${String(rules.goldenPointAt)}`);
  return parts.join(', ');
}

/**
 * Court queue (P4.2, UI_SPEC.md section 3).
 *
 * Shows the next playable match, and when the first match in the queue cannot be played,
 * why — "Waiting for Winner of M12", "Arun & Bala are on court 2". A referee should never
 * face a screen that simply refuses to start something without saying what it is waiting
 * for.
 *
 * Scoring itself is P4.3; Start, walkover and retired are P4.5.
 */
export function RefCourt() {
  const t = useT();
  const { confirm: ask } = useDialogs();
  const online = useOnline();
  const { tid = '', courtId = '' } = useParams();
  const { loading, queue, entryNames, next, options, liveMatch, matchById } = useCourtQueue(
    tid,
    courtId,
  );

  const [refereeName] = useRememberedName();
  const [starting, setStarting] = useState(false);
  const [startFailure, setStartFailure] = useState<string | null>(null);

  // The queue is the plan, not a rule: a referee may start any playable match on their
  // court, for instance when a pair has not arrived yet or a later pair is ready early.
  const others = options.filter((option) => option.match.id !== next?.id);

  async function start(target: QueuedMatch | null) {
    if (target === null || target.a.state !== 'entry' || target.b.state !== 'entry') return;
    const device = deviceId();
    if (device === null) {
      setStartFailure(t('ref.court.notSignedIn'));
      return;
    }
    const match = matchById.get(target.id);
    if (match === undefined) return;

    if (
      target.id !== next?.id &&
      !(await ask({
        message: t('ref.court.confirmOther', {
          number: target.number,
          a: slotLabel(target.a, entryNames),
          b: slotLabel(target.b, entryNames),
        }),
        confirmLabel: t('ref.court.start'),
      }))
    ) {
      return;
    }

    setStarting(true);
    setStartFailure(null);
    const outcome = await startMatch({
      tournamentId: tid,
      matchId: target.id,
      courtId,
      entryA: target.a.entryId,
      entryB: target.b.entryId,
      refereeName,
      deviceId: device,
      currentVersion: match.version,
    });
    setStarting(false);
    if (!outcome.ok) {
      setStartFailure(
        outcome.failure === 'stale' ? t('ref.court.startRejected') : t('ref.court.startFailed'),
      );
    }
  }

  // A live match owns the whole screen: nothing else should compete with the score.
  if (liveMatch !== null) {
    return (
      <ScoringView
        tournamentId={tid}
        courtId={courtId}
        matchId={liveMatch.id}
        matchNumber={liveMatch.data.number}
        rules={liveMatch.data.rules}
        nameA={entryNames.get(liveMatch.data.playedEntryA ?? '') ?? '—'}
        nameB={entryNames.get(liveMatch.data.playedEntryB ?? '') ?? '—'}
        refereeName={liveMatch.data.refereeName === '' ? refereeName : liveMatch.data.refereeName}
        deviceId={deviceId()}
        version={liveMatch.data.version}
        onFinished={() => {
          // Nothing to do: the listener moves this court back to its queue.
        }}
      />
    );
  }

  return (
    <div className="tournament-board">
      <header className="bg-brand text-brand-ink">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 lg:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] opacity-85">
              Smash &amp; Chill · Referee
            </p>
            <h1 className="mt-0.5 text-[clamp(1.5rem,5vw,2.25rem)] font-extrabold tracking-tight">
              {t('ref.court.title')} {courtId}
            </h1>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-sm font-bold ${
              online ? 'bg-white text-ok' : 'bg-black/30 text-white'
            }`}
          >
            {online ? t('ref.court.online') : t('ref.court.offlineBadge')}
          </span>
        </div>
      </header>

      <section className="mx-auto w-full max-w-5xl px-4 py-5 lg:px-6">

      {loading && <p className="mt-6 text-muted">{t('ref.court.loading')}</p>}

      {!loading && next !== null && (
        <article className="mt-2 overflow-hidden rounded-2xl bg-surface-2">
          <div className="bg-surface-3 py-2.5 text-center">
            <span className="inline-block rounded bg-[#ead27a] px-2.5 py-0.5 text-[0.7rem] font-extrabold tracking-wide text-[#2b2b2b] uppercase">
              {t('ref.court.nextMatch')} · M{next.number} · {matchById.get(next.id)?.roundName ?? ''}
            </span>
          </div>
          <div className="p-5 sm:p-7">
            <p className="text-[clamp(1.5rem,5vw,2.75rem)] font-bold leading-tight">
              {slotLabel(next.a, entryNames)}
              <span className="mx-2 text-brand">vs</span>
              {slotLabel(next.b, entryNames)}
            </p>
            {matchById.get(next.id) !== undefined && (
              <p className="mt-2 text-sm text-muted">
                {rulesSummary(matchById.get(next.id)!.rules)}
              </p>
            )}
            {startFailure !== null && (
              <p role="alert" className="mt-4 rounded-lg border border-red-500/60 bg-danger/15 p-3">
                {startFailure}
              </p>
            )}

            <button
              type="button"
              disabled={starting || refereeName.trim() === ''}
              onClick={() => void start(next)}
              className="mt-5 min-h-tap w-full rounded-xl bg-brand text-[clamp(1.1rem,4vw,1.5rem)] font-bold text-brand-ink disabled:opacity-40"
            >
              {starting ? t('ref.court.starting') : t('ref.court.start')}
            </button>
          </div>
        </article>
      )}

      {!loading && next === null && queue.length > 0 && (
        <p className="mt-6 rounded-xl border border-line p-5">
          {t('ref.court.nothingPlayable')}
        </p>
      )}

      {!loading && queue.length === 0 && (
        <p className="mt-6 rounded-xl border border-line p-5">
          {t('ref.court.emptyQueue')}
        </p>
      )}

      {/* Every other match on this court. Playable ones have their own Start button; the
          rest say what they are waiting for. */}
      {!loading && others.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
            {t('ref.court.chooseMatch')}
          </h2>
          <p className="mt-1 text-sm text-muted">{t('ref.court.chooseHint')}</p>
          <ul className="mt-3 flex flex-col gap-2">
            {others.map(({ match, playability }) => (
              <li
                key={match.id}
                className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[clamp(0.95rem,2.8vw,1.1rem)]">
                    <span className="tabular mr-2 text-sm text-muted">M{match.number}</span>
                    {slotLabel(match.a, entryNames)}
                    <span className="mx-2 text-muted">v</span>
                    {slotLabel(match.b, entryNames)}
                  </p>
                  {!playability.playable && (
                    <p className="mt-0.5 text-sm text-muted">{playability.reason}</p>
                  )}
                </div>
                {playability.playable && (
                  <button
                    type="button"
                    disabled={starting || refereeName.trim() === ''}
                    onClick={() => void start(match)}
                    className="min-h-12 shrink-0 rounded-xl border-2 border-brand px-5 font-bold text-brand disabled:opacity-40"
                  >
                    {t('ref.court.start')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-10 text-sm text-muted">
        <Link to="/ref" className="underline">
          {t('ref.court.changeCourt')}
        </Link>
      </p>
      </section>
    </div>
  );
}
