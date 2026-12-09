import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { usePublicTournament } from '../../hooks/usePublicTournament.ts';
import { PageHeader } from '../../components/ui.tsx';
import { useT } from '../../i18n/index.tsx';

type View = 'all' | 'live' | 'upcoming' | 'results';

/**
 * Fixtures and results (P5.2, UI_SPEC.md section 1).
 *
 * A knockout row shows its slot label — "Winner of M12" — until the feeder has a result,
 * which is the whole point of storing references rather than entries (D-06): the bracket
 * is readable from the moment the draw is locked.
 *
 * Filters live in the URL, so a spectator can share "results for Men's Doubles B".
 */
export function Fixtures() {
  const t = useT();
  const { tid = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const data = usePublicTournament(tid);

  const view = (params.get('view') ?? 'all') as View;
  const categoryId = params.get('category') ?? '';
  const groupId = params.get('group') ?? '';

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value === '') next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const [limit, setLimit] = useState(40);

  const rows = useMemo(() => {
    const matched = data.matches.filter((match) => {
      if (categoryId !== '' && match.data.categoryId !== categoryId) return false;
      if (groupId !== '' && match.data.groupId !== groupId) return false;
      if (view === 'live') return match.data.status === 'live';
      if (view === 'upcoming') return match.data.status === 'scheduled';
      if (view === 'results') {
        return ['done', 'walkover', 'retired'].includes(match.data.status);
      }
      return true;
    });
    return matched.sort((x, y) => x.data.number - y.data.number);
  }, [data.matches, view, categoryId, groupId]);

  const groupsForCategory = data.groups.filter(
    (group) => categoryId === '' || group.data.categoryId === categoryId,
  );

  return (
    <section className="tournament-board mx-auto w-full max-w-6xl px-4 py-6 lg:px-6">
      <PageHeader
        above={data.tournament?.name ?? ''}
        title={t('public.fixtures.title')}
        sub={t('fixtures.count', { count: rows.length })}
      />

      <div className="mt-5 rounded-2xl border border-line bg-surface-2 p-3">
        <div className="flex flex-wrap gap-2">
        {(['all', 'live', 'upcoming', 'results'] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setFilter('view', option === 'all' ? '' : option)}
            aria-pressed={view === option}
            className={`min-h-11 rounded-full border px-4 text-sm font-medium ${
              view === option ? 'border-brand bg-brand/15 text-brand' : 'border-line'
            }`}
          >
            {t(`fixtures.view.${option}`)}
          </button>
        ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-3">
        {data.categories.length > 1 && (
          <select
            value={categoryId}
            onChange={(event) => {
              setFilter('category', event.target.value);
              setFilter('group', '');
            }}
            className="min-h-11 rounded-lg border border-line bg-surface-2 px-3 text-sm"
          >
            <option value="">{t('fixtures.allCategories')}</option>
            {data.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.data.name}
              </option>
            ))}
          </select>
        )}

        {groupsForCategory.length > 1 && (
          <select
            value={groupId}
            onChange={(event) => setFilter('group', event.target.value)}
            className="min-h-11 rounded-lg border border-line bg-surface-2 px-3 text-sm"
          >
            <option value="">{t('fixtures.allGroups')}</option>
            {groupsForCategory.map((group) => (
              <option key={group.id} value={group.id}>
                {group.data.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {rows.slice(0, limit).map((match) => {
          const live = data.liveByCourt[match.data.courtId];
          const showingLive =
            data.liveAvailable &&
            match.data.status === 'live' &&
            live !== undefined &&
            live.matchId === match.id;

          return (
            <li
              key={match.id}
              className={`rounded-2xl border bg-surface-2 p-4 transition-colors ${
                showingLive ? 'live-card border-live/60 bg-live/5' : 'border-line hover:border-brand/50'
              }`}
            >
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
                <span className="font-mono">M{match.data.number}</span>
                <span>·</span>
                <span>{match.data.roundName}</span>
                <span>·</span>
                <span>
                  {t('public.court')} {match.data.courtId}
                </span>
                {showingLive && (
                  <span className="ml-auto inline-flex items-center gap-1.5 font-semibold text-live uppercase">
                    <span className="live-dot inline-block size-2 rounded-full" />
                    {t('tv.live')}
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{data.nameOf(match.id, 'a')}</div>
                  <div className="truncate font-medium">{data.nameOf(match.id, 'b')}</div>
                </div>
                <div className="shrink-0 text-right">
                  {showingLive ? (
                    <div className="tabular text-2xl leading-tight font-bold">
                      <div>{live.a}</div>
                      <div>{live.b}</div>
                    </div>
                  ) : match.data.result !== undefined &&
                    match.data.result.games.length > 0 ? (
                    <div className="tabular text-sm leading-tight font-semibold">
                      {match.data.result.games.map(([a, b], index) => (
                        <div key={index}>
                          {a}-{b}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="rounded-full bg-surface-3 px-2.5 py-1 text-xs text-muted">
                      {t(`public.status.${match.data.status}`)}
                    </span>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {rows.length === 0 && (
        <p className="mt-6 rounded-2xl border border-line bg-surface-2 p-4 text-muted">
          {t('fixtures.none')}
        </p>
      )}

      {/* Paged rather than endless: a full tournament is a few hundred rows and a
          mid-range phone on 4G should not render them all at once. */}
      {rows.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((value) => value + 40)}
          className="mt-5 min-h-12 w-full rounded-xl border border-line bg-surface-2 font-medium hover:bg-surface-3"
        >
          {t('fixtures.showMore')}
        </button>
      )}
    </section>
  );
}
