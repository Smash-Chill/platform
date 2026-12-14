import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { usePublicTournament } from '../../hooks/usePublicTournament.ts';
import { MatchKindTag } from '../../components/MatchKindTag.tsx';
import { Chips, PageHeader } from '../../components/ui.tsx';
import { matchKind } from '../../data/matchKind.ts';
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
  const liveCount = data.matches.filter((match) => match.data.status === 'live').length;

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

      {/* The shared chip kit, with the number of matches on court right now beside "Live"
          so a spectator can see at a glance whether there is anything to watch. */}
      <div className="mt-5">
        <Chips
          label={t('public.fixtures.title')}
          value={view}
          onChange={(next) => setFilter('view', next === 'all' ? '' : next)}
          options={(['all', 'live', 'upcoming', 'results'] as const).map((option) => ({
            value: option,
            label: t(`fixtures.view.${option}`),
            ...(option === 'live' ? { badge: liveCount } : {}),
          }))}
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-3">
        {data.categories.length > 1 && (
          <select
            value={categoryId}
            onChange={(event) => {
              setFilter('category', event.target.value);
              setFilter('group', '');
            }}
            className="min-h-11 w-full rounded-lg border border-line bg-surface-2 px-3 text-base sm:w-auto sm:text-sm"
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
            className="min-h-11 w-full rounded-lg border border-line bg-surface-2 px-3 text-base sm:w-auto sm:text-sm"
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

      <ul className="mt-5 grid gap-5 md:grid-cols-2">
        {rows.slice(0, limit).map((match) => {
          const live = data.liveByCourt[match.data.courtId];
          const showingLive =
            data.liveAvailable &&
            match.data.status === 'live' &&
            live !== undefined &&
            live.matchId === match.id;
          const result = match.data.result;
          // Yellow and pink badges alternate by court, so two courts read apart at a glance.
          const oddCourt = (Number.parseInt(match.data.courtId, 10) || 1) % 2 === 1;

          return (
            <li
              key={match.id}
              className={`fixture-card overflow-hidden rounded-2xl bg-surface-2 ${
                matchKind(match.data) === 'final' ? 'fixture-final' : ''
              } ${showingLive ? 'live-card' : ''}`}
            >
              <div className="flex flex-wrap items-center justify-center gap-2 bg-[#161616] px-3 py-2.5 text-center">
                <span
                  className={`inline-block rounded px-2.5 py-0.5 text-[0.7rem] font-extrabold tracking-wide text-[#2b2b2b] ${
                    oddCourt ? 'bg-[#ead27a]' : 'bg-[#f09d9a]'
                  }`}
                >
                  {t('fixtures.matchBadge', { number: match.data.number })}
                </span>
                <MatchKindTag
                  groupId={match.data.groupId}
                  roundName={match.data.roundName}
                  className="text-[0.7rem]"
                />
              </div>

              <div className="px-5 py-1.5">
                {(['a', 'b'] as const).map((side) => {
                  const won = result?.winner === (side === 'a' ? 'A' : 'B');
                  const decided = result !== undefined;
                  const scores = showingLive
                    ? [side === 'a' ? live.a : live.b]
                    : (result?.games ?? []).map((game) => (side === 'a' ? game[0] : game[1]));
                  const leading = showingLive && (side === 'a' ? live.a > live.b : live.b > live.a);
                  return (
                    <div
                      key={side}
                      className={`grid grid-cols-[1fr_auto_auto] items-center gap-3 py-3.5 ${
                        side === 'b' ? 'border-t border-line/60' : ''
                      }`}
                    >
                      <span
                        className={`min-w-0 truncate text-sm ${
                          decided && !won ? 'text-muted' : 'font-bold'
                        }`}
                      >
                        {data.nameOf(match.id, side)}
                      </span>
                      <span
                        aria-label={won ? t('fixtures.winner') : undefined}
                        className={`size-3 rounded-full ${won ? 'bg-ok ring-4 ring-ok/25' : ''}`}
                      />
                      <span className="tabular flex min-w-14 justify-end gap-3 text-sm font-extrabold">
                        {scores.length > 0 ? (
                          scores.map((score, index) => (
                            <span
                              key={index}
                              className={won || leading ? 'text-text' : decided || showingLive ? 'text-muted' : 'text-text'}
                            >
                              {score}
                            </span>
                          ))
                        ) : (
                          <span />
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-line bg-surface-3 px-5 py-3 text-xs font-bold">
                <span>
                  {match.data.groupId !== '' && (
                    <>
                      {match.data.roundName} <span className="mx-1 text-muted">•</span>{' '}
                    </>
                  )}
                  {t('public.court')} {match.data.courtId}
                </span>
                {showingLive ? (
                  <span className="inline-flex items-center gap-1.5 text-live uppercase">
                    <span className="live-dot inline-block size-2 rounded-full" />
                    {t('tv.live')}
                  </span>
                ) : (
                  <span className="text-muted">{t(`public.status.${match.data.status}`)}</span>
                )}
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
