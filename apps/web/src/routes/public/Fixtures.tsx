import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { usePublicTournament } from '../../hooks/usePublicTournament.ts';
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
    <section className="mx-auto w-full max-w-3xl px-4 py-6">
      <h1 className="text-[clamp(1.4rem,4.5vw,2rem)] font-semibold tracking-tight">
        {t('public.fixtures.title')}
      </h1>

      <div className="mt-5 flex flex-wrap gap-2">
        {(['all', 'live', 'upcoming', 'results'] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setFilter('view', option === 'all' ? '' : option)}
            aria-pressed={view === option}
            className={`min-h-11 rounded-full border px-4 text-sm font-medium ${
              view === option ? 'border-current bg-current/10' : 'border-current/25'
            }`}
          >
            {t(`fixtures.view.${option}`)}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap gap-3">
        {data.categories.length > 1 && (
          <select
            value={categoryId}
            onChange={(event) => {
              setFilter('category', event.target.value);
              setFilter('group', '');
            }}
            className="min-h-11 rounded-lg border border-current/25 bg-transparent px-3 text-sm"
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
            className="min-h-11 rounded-lg border border-current/25 bg-transparent px-3 text-sm"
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

      <p className="mt-4 text-sm opacity-60">
        {t('fixtures.count', { count: rows.length })}
      </p>

      <ul className="mt-3 flex flex-col gap-2">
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
              className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-lg border border-current/10 px-3 py-2"
            >
              <span className="font-mono text-sm opacity-60">M{match.data.number}</span>
              <span className="text-sm opacity-60">{match.data.roundName}</span>
              <span className="text-sm opacity-60">
                {t('public.court')} {match.data.courtId}
              </span>
              <span className="min-w-0 basis-full sm:basis-auto">
                {data.nameOf(match.id, 'a')}
                <span className="mx-1.5 opacity-50">v</span>
                {data.nameOf(match.id, 'b')}
              </span>
              <span className="ml-auto font-mono text-sm">
                {showingLive
                  ? `${String(live.a)}-${String(live.b)}`
                  : match.data.result !== undefined
                    ? match.data.result.games.map(([a, b]) => `${a}-${b}`).join(', ') ||
                      t(`public.status.${match.data.status}`)
                    : t(`public.status.${match.data.status}`)}
              </span>
            </li>
          );
        })}
      </ul>

      {rows.length === 0 && (
        <p className="mt-6 rounded-lg border border-current/15 p-4 opacity-70">
          {t('fixtures.none')}
        </p>
      )}

      {/* Paged rather than endless: a full tournament is a few hundred rows and a
          mid-range phone on 4G should not render them all at once. */}
      {rows.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((value) => value + 40)}
          className="mt-5 min-h-12 w-full rounded-lg border border-current/25 font-medium"
        >
          {t('fixtures.showMore')}
        </button>
      )}
    </section>
  );
}
