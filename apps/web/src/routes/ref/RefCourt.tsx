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
  const online = useOnline();
  const { tid = '', courtId = '' } = useParams();
  const { loading, queue, entryNames, next, blocked, liveMatch, matchById } = useCourtQueue(
    tid,
    courtId,
  );

  const [refereeName] = useRememberedName();
  const [starting, setStarting] = useState(false);
  const [startFailure, setStartFailure] = useState<string | null>(null);

  const blockedById = new Map(blocked.map((item) => [item.matchId, item.reason]));
  const upcoming = queue.filter((match) => match.status === 'scheduled').slice(0, 6);

  async function start() {
    if (next === null || next.a.state !== 'entry' || next.b.state !== 'entry') return;
    const device = deviceId();
    if (device === null) {
      setStartFailure(t('ref.court.notSignedIn'));
      return;
    }
    const match = matchById.get(next.id);
    if (match === undefined) return;

    setStarting(true);
    setStartFailure(null);
    const outcome = await startMatch({
      tournamentId: tid,
      matchId: next.id,
      courtId,
      entryA: next.a.entryId,
      entryB: next.b.entryId,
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
              onClick={() => void start()}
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

      {/* Why the earlier matches are not being offered. */}
      {blockedById.size > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
            {t('ref.court.waiting')}
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {[...blockedById].map(([matchId, reason]) => {
              const match = matchById.get(matchId);
              return (
                <li
                  key={matchId}
                  className="rounded-xl border border-line bg-surface-2 px-4 py-3 text-[clamp(0.95rem,2.6vw,1.05rem)]"
                >
                  <span className="font-semibold">M{match?.number ?? '?'}</span>
                  <span className="text-muted"> · </span>
                  <span className="opacity-85">{reason}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
            {t('ref.court.upNext')}
          </h2>
          <ol className="mt-3 flex flex-col gap-2">
            {upcoming.map((match) => (
              <li
                key={match.id}
                className="flex items-baseline gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3"
              >
                <span className="font-mono text-sm text-muted">M{match.number}</span>
                <span className="text-[clamp(0.95rem,2.8vw,1.1rem)]">
                  {slotLabel(match.a, entryNames)}
                  <span className="mx-2 text-muted">v</span>
                  {slotLabel(match.b, entryNames)}
                </span>
              </li>
            ))}
          </ol>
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
