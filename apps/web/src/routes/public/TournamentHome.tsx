import { stageKey } from '@snc/engine';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { StandingsTable } from '../../components/StandingsTable.tsx';
import { ButtonLink } from '../../components/ui.tsx';
import { useNow } from '../../hooks/useNow.ts';
import { usePublicTournament } from '../../hooks/usePublicTournament.ts';
import { useT } from '../../i18n/index.tsx';

/**
 * Tournament home (P5.1, UI_SPEC.md section 1).
 *
 * Live now, up next, standings. Live scores come from the Realtime Database; when that
 * is unavailable — a busy venue can exhaust the 100 simultaneous connections Spark
 * allows — the page says so and shows results as matches finish (P5.5, D-02).
 */
export function TournamentHome() {
  const t = useT();
  const { tid = '' } = useParams();
  const data = usePublicTournament(tid);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const now = useNow();

  const liveCourts = useMemo(
    () =>
      Object.entries(data.liveByCourt)
        .filter(([, record]) => record.status === 'live' && record.matchId !== '')
        .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })),
    [data.liveByCourt],
  );

  const upNext = useMemo(
    () =>
      data.matches
        .filter((match) => match.data.status === 'scheduled')
        .sort(
          (x, y) =>
            x.data.queueOrder - y.data.queueOrder || x.data.number - y.data.number,
        )
        .slice(0, 6),
    [data.matches],
  );

  const recent = useMemo(
    () =>
      data.matches
        .filter((match) => match.data.result !== undefined)
        .sort((x, y) => (y.data.finishedAt ?? 0) - (x.data.finishedAt ?? 0))
        .slice(0, 6),
    [data.matches],
  );

  // Offered whenever entries are the stage this tournament is in. Whether the form is
  // actually open right now is the form's own business, and it explains itself when it
  // is not, so the button stays visible rather than vanishing and leaving a spectator
  // wondering where registration went.
  const taking = data.tournament?.status === 'registration';
  const registrationOpen =
    taking &&
    data.tournament !== null &&
    now >= data.tournament.registrationOpensAt &&
    now <= data.tournament.registrationClosesAt;

  // Categories with a knockout stage: their matches carry no group. Each gets a link to
  // its bracket, which was otherwise unreachable from anywhere in the app.
  const bracketCategories = data.categories.filter((category) =>
    data.matches.some((match) => match.data.categoryId === category.id && match.data.groupId === ''),
  );

  const selected = data.standings.find((entry) => entry.group.id === openGroup) ?? data.standings[0];

  return (
    <section className="tournament-board mx-auto w-full max-w-6xl px-4 py-6 lg:px-6">
      <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">
        {data.tournament?.name ?? t('public.tournament.title')}
      </h1>
      {data.tournament !== null && (
        <p className="mt-1 text-muted">
          {data.tournament.venue} · {data.tournament.date}
        </p>
      )}

      {/*
        The two things a visitor most often came for, as buttons at the top where a thumb
        reaches them. They used to be small underlined links below the standings, which on
        a phone meant scrolling past everything to find how to enter.
      */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap">
        {taking && (
          <ButtonLink
            to={`/t/${tid}/register`}
            variant={registrationOpen ? 'primary' : 'secondary'}
            size="lg"
            className="w-full lg:w-auto lg:px-10"
          >
            {t('public.register')}
          </ButtonLink>
        )}
        <ButtonLink
          to={`/t/${tid}/fixtures`}
          variant={taking && registrationOpen ? 'secondary' : 'primary'}
          size="lg"
          className={taking ? 'w-full lg:w-auto lg:px-10' : 'w-full sm:col-span-2 lg:w-auto lg:px-10'}
        >
          {t('public.allFixtures')}
        </ButtonLink>
      </div>

      {/* Secondary destinations, quieter than the two above. The board and the brackets had
          no link from this page at all; people found the board only from the home page. */}
      <nav className="mt-3 flex flex-wrap gap-2 text-sm" aria-label={t('public.tournament.title')}>
        <ButtonLink to={`/tv/${tid}`} variant="secondary">
          {t('tv.board.title')}
        </ButtonLink>
        {bracketCategories.map((category) => (
          <ButtonLink key={category.id} to={`/t/${tid}/bracket/${category.id}`} variant="secondary">
            {bracketCategories.length > 1
              ? `${t('public.bracket.title')} · ${category.data.name}`
              : t('public.bracket.title')}
          </ButtonLink>
        ))}
      </nav>

      {/* Two columns on a laptop (matches left, standings right) so a wide screen is used
          rather than one narrow column with empty margins; one column on a phone. */}
      <div className="grid gap-x-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
      <div className="min-w-0">

      {/* The results-only notice, worded as UI_SPEC.md section 1 specifies. */}
      {!data.liveAvailable && (
        <p
          role="status"
          className="mt-5 rounded-lg border border-amber-500/50 bg-amber-500/10 p-4 text-[clamp(0.9rem,2.6vw,1.05rem)]"
        >
          {t('public.resultsOnly')}
        </p>
      )}

      {data.liveAvailable && liveCourts.length > 0 && (
        <section className="mt-7">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
            {t('public.liveNow')}
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {liveCourts.map(([courtId, record]) => {
              const match = data.matches.find((candidate) => candidate.id === record.matchId);
              return (
                <li key={courtId} className="rounded-xl bg-surface-2 p-4">
                  <div className="flex items-baseline justify-between text-sm text-muted">
                    <span>
                      {t('public.court')} {courtId}
                    </span>
                    {match !== undefined && (
                      <span className="tabular">
                        M{match.data.number} · {match.data.roundName}
                      </span>
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 items-center">
                    {([
                      [data.nameOf(record.matchId, 'a'), record.a],
                      [data.nameOf(record.matchId, 'b'), record.b],
                    ] as const).map(([name, score], index) => (
                      <div key={index} className="col-span-2 grid grid-cols-subgrid items-center">
                        <span className="truncate">{name}</span>
                        <span className="tabular text-[clamp(1.5rem,6vw,2.25rem)] font-bold tabular-nums">
                          {score}
                        </span>
                      </div>
                    ))}
                  </div>
                  {record.games.length > 0 && (
                    <p className="mt-2 flex gap-2 text-sm text-muted">
                      {record.games.map(([a, b], index) => (
                        <span key={index} className="tabular">
                          {a}-{b}
                        </span>
                      ))}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {upNext.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
            {t('public.upNext')}
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {upNext.map((match) => (
              <li
                key={match.id}
                className="flex flex-wrap items-baseline gap-x-3 rounded-lg bg-surface-2 px-3 py-2.5"
              >
                <span className="tabular text-sm text-muted">M{match.data.number}</span>
                <span className="text-sm text-muted">
                  {t('public.court')} {match.data.courtId}
                </span>
                <span>
                  {data.nameOf(match.id, 'a')}
                  <span className="mx-1.5 text-muted">v</span>
                  {data.nameOf(match.id, 'b')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {recent.length > 0 && (
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
            {t('public.recentResults')}
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {recent.map((match) => (
              <li
                key={match.id}
                className="flex flex-wrap items-baseline gap-x-3 rounded-lg bg-surface-2 px-3 py-2.5"
              >
                <span className="tabular text-sm text-muted">M{match.data.number}</span>
                <span>
                  {data.nameOf(match.id, 'a')}
                  <span className="mx-1.5 text-muted">v</span>
                  {data.nameOf(match.id, 'b')}
                </span>
                <span className="ml-auto tabular text-sm">
                  {(match.data.result?.games ?? []).map(([a, b]) => `${a}-${b}`).join(', ') ||
                    t(`public.status.${match.data.status}`)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>

      <div className="min-w-0">
      {data.standings.length > 0 && selected !== undefined && (
        <section className="mt-8 lg:sticky lg:top-20">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
            {t('public.standings')}
          </h2>
          {/* Chips rather than tabs: a tournament can have a dozen groups and these wrap. */}
          <div className="mt-3 flex flex-wrap gap-2">
            {data.standings.map((entry) => (
              <button
                key={entry.group.id}
                type="button"
                onClick={() => setOpenGroup(entry.group.id)}
                aria-pressed={entry.group.id === selected.group.id}
                className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${
                  entry.group.id === selected.group.id
                    ? 'border-brand bg-brand text-brand-ink'
                    : 'border-line bg-surface hover:border-brand'
                }`}
              >
                {entry.group.data.name}
              </button>
            ))}
          </div>

          <div className="mt-4 rounded-2xl bg-surface-2 p-3 sm:p-4">
            <StandingsTable
              rows={selected.rows}
              entryNames={data.entryNames}
              qualified={qualifiedIn(selected, data.seedOrderByStage)}
              provisional={selected.group.data.status !== 'finalized'}
            />
            <p className="mt-3 text-sm">
              <Link to={`/t/${tid}/standings/${selected.group.id}`} className="underline">
                {t('public.openGroup')}
              </Link>
            </p>
          </div>
        </section>
      )}
      </div>
      </div>
    </section>
  );
}

/** Which entries in this group have qualified, from the stage's overall seed order. */
function qualifiedIn(
  standing: { readonly group: { readonly data: { readonly categoryId: string; readonly stageId: string } }; readonly rows: readonly { readonly entryId: string }[] },
  seedOrderByStage: ReadonlyMap<string, readonly string[]>,
): ReadonlySet<string> {
  const order = seedOrderByStage.get(stageKey(standing.group.data.categoryId, standing.group.data.stageId)) ?? [];
  const inStage = new Set(order);
  return new Set(standing.rows.map((row) => row.entryId).filter((entryId) => inStage.has(entryId)));
}
