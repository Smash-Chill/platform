import { stageKey } from '@snc/engine';
import { Link, useParams } from 'react-router';
import { StandingsTable } from '../../components/StandingsTable.tsx';
import { usePublicTournament } from '../../hooks/usePublicTournament.ts';
import { useT } from '../../i18n/index.tsx';

/** One group: its table and its matches (P5.3, UI_SPEC.md section 1). */
export function GroupStandings() {
  const t = useT();
  const { tid = '', gid = '' } = useParams();
  const data = usePublicTournament(tid);

  const standing = data.standings.find((entry) => entry.group.id === gid);
  const matches = data.matches
    .filter((match) => match.data.groupId === gid)
    .sort((x, y) => x.data.number - y.data.number);

  const seedOrder =
    standing === undefined
      ? []
      : (data.seedOrderByStage.get(stageKey(standing.group.data.categoryId, standing.group.data.stageId)) ?? []);
  const qualified = new Set(
    (standing?.rows ?? [])
      .map((row) => row.entryId)
      .filter((entryId) => seedOrder.includes(entryId)),
  );

  return (
    <section className="tournament-board mx-auto w-full max-w-6xl px-4 py-6 lg:px-6">
      <p className="text-sm">
        <Link to={`/t/${tid}`} className="underline text-muted">
          {data.tournament?.name ?? t('public.tournament.title')}
        </Link>
      </p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4 rounded-2xl border-b-4 border-b-brand bg-surface-2 p-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand">
            {t('public.standings.title')}
          </p>
          <h1 className="mt-1 text-[clamp(1.6rem,4.5vw,2.5rem)] font-bold tracking-tight">
            {standing?.group.data.name ?? gid}
          </h1>
          {standing !== undefined && standing.category !== null && (
            <p className="mt-1 text-sm text-muted">{standing.category.name}</p>
          )}
        </div>
        {standing !== undefined && (
          <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${
            standing.group.data.status === 'finalized'
              ? 'bg-ok/15 text-ok'
              : 'bg-warn/15 text-warn'
          }`}>
            {standing.group.data.status === 'finalized' ? 'Finalized' : 'In progress'}
          </span>
        )}
      </div>

      {standing === undefined ? (
        <p className="mt-6 text-muted">{t('group.notFound')}</p>
      ) : (
        <>
          <div className="mt-5 rounded-2xl border border-line bg-surface-2 p-3 sm:p-5">
            <StandingsTable
              rows={standing.rows}
              entryNames={data.entryNames}
              qualified={qualified}
              provisional={standing.group.data.status !== 'finalized'}
            />
          </div>

          {standing.group.data.status !== 'finalized' && (
            <p className="mt-3 text-sm text-muted">{t('group.notFinalized')}</p>
          )}
          {standing.needsAdminDecision && (
            <p className="mt-2 text-sm text-muted">{t('group.tieNeedsAdmin')}</p>
          )}

          <h2 className="mt-8 text-sm font-bold uppercase tracking-[0.14em] text-brand">
            {t('group.matches')}
          </h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {matches.map((match) => (
              <li
                key={match.id}
                className="flex flex-wrap items-baseline gap-x-3 rounded-xl border border-line bg-surface-2 px-4 py-3 transition-colors hover:border-brand/50"
              >
                <span className="tabular text-sm text-muted">M{match.data.number}</span>
                <span>
                  {data.nameOf(match.id, 'a')}
                  <span className="mx-1.5 text-muted">v</span>
                  {data.nameOf(match.id, 'b')}
                </span>
                <span className="ml-auto tabular text-sm">
                  {match.data.result !== undefined
                    ? match.data.result.games.map(([a, b]) => `${a}-${b}`).join(', ') ||
                      t(`public.status.${match.data.status}`)
                    : t(`public.status.${match.data.status}`)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
