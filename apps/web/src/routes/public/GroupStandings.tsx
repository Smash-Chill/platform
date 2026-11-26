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
      : (data.seedOrderByStage.get(standing.group.data.stageId) ?? []);
  const qualified = new Set(
    (standing?.rows ?? [])
      .map((row) => row.entryId)
      .filter((entryId) => seedOrder.includes(entryId)),
  );

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-6">
      <p className="text-sm">
        <Link to={`/t/${tid}`} className="underline opacity-70">
          {data.tournament?.name ?? t('public.tournament.title')}
        </Link>
      </p>
      <h1 className="mt-1 text-[clamp(1.4rem,4.5vw,2rem)] font-semibold tracking-tight">
        {t('public.standings.title')} {standing?.group.data.name ?? gid}
      </h1>
      {standing !== undefined && standing.category !== null && (
        <p className="mt-1 opacity-70">{standing.category.name}</p>
      )}

      {standing === undefined ? (
        <p className="mt-6 opacity-70">{t('group.notFound')}</p>
      ) : (
        <>
          <div className="mt-5">
            <StandingsTable
              rows={standing.rows}
              entryNames={data.entryNames}
              qualified={qualified}
              provisional={standing.group.data.status !== 'finalized'}
            />
          </div>

          {standing.group.data.status !== 'finalized' && (
            <p className="mt-3 text-sm opacity-60">{t('group.notFinalized')}</p>
          )}
          {standing.needsAdminDecision && (
            <p className="mt-2 text-sm opacity-60">{t('group.tieNeedsAdmin')}</p>
          )}

          <h2 className="mt-8 text-sm font-medium uppercase tracking-wide opacity-60">
            {t('group.matches')}
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {matches.map((match) => (
              <li
                key={match.id}
                className="flex flex-wrap items-baseline gap-x-3 rounded-lg border border-current/10 px-3 py-2"
              >
                <span className="font-mono text-sm opacity-60">M{match.data.number}</span>
                <span>
                  {data.nameOf(match.id, 'a')}
                  <span className="mx-1.5 opacity-50">v</span>
                  {data.nameOf(match.id, 'b')}
                </span>
                <span className="ml-auto font-mono text-sm">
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
