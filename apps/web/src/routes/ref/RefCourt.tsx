import { Link, useParams } from 'react-router';
import type { QueuedMatch } from '@snc/engine';
import { useCourtQueue } from '../../hooks/useTournamentLive.ts';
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

  const blockedById = new Map(blocked.map((item) => [item.matchId, item.reason]));
  const upcoming = queue.filter((match) => match.status === 'scheduled').slice(0, 6);

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-5">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-semibold tracking-tight">
          {t('ref.court.title')} {courtId}
        </h1>
        <span
          className={`rounded-full px-3 py-1 text-sm font-medium ${
            online ? 'bg-emerald-500/20 text-emerald-200' : 'bg-amber-500/20 text-amber-200'
          }`}
        >
          {online ? t('ref.court.online') : t('ref.court.offlineBadge')}
        </span>
      </header>

      {loading && <p className="mt-6 opacity-70">{t('ref.court.loading')}</p>}

      {!loading && liveMatch !== null && (
        <article className="mt-6 rounded-xl border border-emerald-400/50 bg-emerald-400/10 p-5">
          <p className="text-sm font-medium uppercase tracking-wide opacity-80">
            {t('ref.court.inProgress')}
          </p>
          <p className="mt-2 text-[clamp(1.25rem,4vw,1.75rem)] font-semibold">
            M{liveMatch.data.number}
          </p>
          <p className="mt-1 opacity-80">
            {entryNames.get(liveMatch.data.playedEntryA ?? '') ?? '—'}
            {' vs '}
            {entryNames.get(liveMatch.data.playedEntryB ?? '') ?? '—'}
          </p>
          <p className="mt-4 text-sm opacity-70">{t('ref.court.scoringNext')}</p>
        </article>
      )}

      {!loading && liveMatch === null && next !== null && (
        <article className="mt-6 rounded-xl border border-white/25 p-5">
          <p className="text-sm font-medium uppercase tracking-wide opacity-70">
            {t('ref.court.nextMatch')}
          </p>
          <p className="mt-2 text-[clamp(1.1rem,3.5vw,1.5rem)] font-semibold">
            M{next.number} · {matchById.get(next.id)?.roundName ?? ''}
          </p>
          <p className="mt-3 text-[clamp(1.25rem,4.5vw,2rem)] font-semibold leading-tight">
            {slotLabel(next.a, entryNames)}
            <span className="mx-2 opacity-50">v</span>
            {slotLabel(next.b, entryNames)}
          </p>
          {matchById.get(next.id) !== undefined && (
            <p className="mt-2 text-sm opacity-70">
              {rulesSummary(matchById.get(next.id)!.rules)}
            </p>
          )}
          <p className="mt-5 text-sm opacity-60">{t('ref.court.startNext')}</p>
        </article>
      )}

      {!loading && liveMatch === null && next === null && queue.length > 0 && (
        <p className="mt-6 rounded-xl border border-white/20 p-5 opacity-85">
          {t('ref.court.nothingPlayable')}
        </p>
      )}

      {!loading && queue.length === 0 && (
        <p className="mt-6 rounded-xl border border-white/20 p-5 opacity-85">
          {t('ref.court.emptyQueue')}
        </p>
      )}

      {/* Why the earlier matches are not being offered. */}
      {blockedById.size > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-medium uppercase tracking-wide opacity-70">
            {t('ref.court.waiting')}
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {[...blockedById].map(([matchId, reason]) => {
              const match = matchById.get(matchId);
              return (
                <li
                  key={matchId}
                  className="rounded-lg border border-white/15 px-4 py-3 text-[clamp(0.95rem,2.6vw,1.05rem)]"
                >
                  <span className="font-semibold">M{match?.number ?? '?'}</span>
                  <span className="opacity-60"> · </span>
                  <span className="opacity-85">{reason}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-medium uppercase tracking-wide opacity-70">
            {t('ref.court.upNext')}
          </h2>
          <ol className="mt-3 flex flex-col gap-2">
            {upcoming.map((match) => (
              <li
                key={match.id}
                className="flex items-baseline gap-3 rounded-lg border border-white/10 px-4 py-3"
              >
                <span className="font-mono text-sm opacity-60">M{match.number}</span>
                <span className="text-[clamp(0.95rem,2.8vw,1.1rem)]">
                  {slotLabel(match.a, entryNames)}
                  <span className="mx-2 opacity-50">v</span>
                  {slotLabel(match.b, entryNames)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <p className="mt-10 text-sm opacity-60">
        <Link to="/ref" className="underline">
          {t('ref.court.changeCourt')}
        </Link>
      </p>
    </section>
  );
}
