import { useEffect, useMemo } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { StandingsTable } from '../../components/StandingsTable.tsx';
import { usePublicTournament } from '../../hooks/usePublicTournament.ts';
import { useT } from '../../i18n/index.tsx';

/** A quarter of a day, so a board left running all weekend reloads itself. */
const RELOAD_AFTER_MS = 6 * 60 * 60 * 1000;

/**
 * One court's score, sized to whatever it is shown on.
 *
 * Everything scales from the viewport (`cqw`/`vw`), so the same component is a tile on a
 * laptop showing four courts and a full-screen scoreboard in single-court mode. UI_SPEC
 * section 2 requires this: the board is a TV, a laptop, a tablet or a spare phone, and a
 * fixed pixel size would be wrong on three of the four.
 */
interface CourtView {
  readonly courtId: string;
  readonly live: { readonly a: number; readonly b: number; readonly status: string; readonly matchId: string; readonly games: readonly (readonly [number, number])[] } | null;
  readonly matchNumber: number | null;
  readonly nameA: string;
  readonly nameB: string;
  /** What this court plays next, so an empty court still tells players something. */
  readonly next: { readonly number: number; readonly a: string; readonly b: string } | null;
}

function CourtCard({ court, large }: { readonly court: CourtView; readonly large: boolean }) {
  const t = useT();
  const live = court.live;
  // Only 'live' is a match in progress. A finished match leaves the record at 'done'
  // with 0-0, and treating that as live made a finished court look like a fresh match
  // about to start — found by playing a match through to the end.
  const idle = live === null || live.status !== 'live' || live.matchId === '';

  const nameSize = large ? 'clamp(1.5rem,4vw,4rem)' : 'clamp(1rem,2.2vw,2rem)';
  const scoreSize = large ? 'clamp(6rem,28vw,22rem)' : 'clamp(3rem,9vw,8rem)';

  return (
    <article
      className={`flex min-w-0 flex-col justify-between rounded-2xl border bg-surface-2 p-[clamp(0.5rem,1.5vw,2rem)] ${
        idle ? 'border-line' : 'live-card'
      }`}
    >
      <header className="flex items-baseline justify-between gap-2">
        <span className="flex items-center gap-2">
          <span
            className={`rounded px-2.5 py-0.5 font-extrabold tracking-wide text-[#2b2b2b] uppercase ${
              (Number.parseInt(court.courtId, 10) || 1) % 2 === 1 ? 'bg-[#ead27a]' : 'bg-[#f09d9a]'
            }`}
            style={{ fontSize: 'clamp(0.7rem,1.3vw,1.3rem)' }}
          >
            {t('tv.court')} {court.courtId}
          </span>
          {!idle && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full bg-live/15 px-2 font-bold text-live uppercase"
              style={{ fontSize: 'clamp(0.6rem,1vw,0.9rem)' }}
            >
              <span className="live-dot inline-block size-2 rounded-full" />
              {t('tv.live')}
            </span>
          )}
        </span>
        {!idle && court.matchNumber !== null && (
          <span className="font-mono text-muted" style={{ fontSize: 'clamp(0.7rem,1.2vw,1.1rem)' }}>
            M{court.matchNumber}
          </span>
        )}
      </header>

      {idle ? (
        <div className="flex-1 content-center text-center">
          <p className="text-muted" style={{ fontSize: nameSize }}>
            {t('tv.idle')}
          </p>
          {court.next !== null && (
            <p
              className="mt-2 text-muted"
              style={{ fontSize: 'clamp(0.7rem,1.3vw,1.2rem)' }}
            >
              {t('tv.nextHere', {
                number: court.next.number,
                a: court.next.a,
                b: court.next.b,
              })}
            </p>
          )}
        </div>
      ) : (
        <div className="grid flex-1 grid-cols-[1fr_auto] items-center gap-x-[clamp(0.5rem,2vw,3rem)]">
          {([
            [court.nameA, live.a, live.a > live.b],
            [court.nameB, live.b, live.b > live.a],
          ] as const).map(([name, score, leading], index) => (
            <div key={index} className="col-span-2 grid grid-cols-subgrid items-center">
              <span
                className={`min-w-0 truncate ${leading ? 'font-bold' : 'font-medium text-muted'}`}
                style={{ fontSize: nameSize }}
              >
                {name}
              </span>
              <span
                className={`font-mono font-extrabold tabular-nums leading-none ${
                  leading ? 'text-brand' : 'text-text'
                }`}
                style={{ fontSize: scoreSize }}
              >
                {score}
              </span>
            </div>
          ))}
        </div>
      )}

      {!idle && live.games.length > 0 && (
        <footer className="flex gap-2 text-muted" style={{ fontSize: 'clamp(0.7rem,1.3vw,1.2rem)' }}>
          {live.games.map(([a, b], index) => (
            <span key={index} className="rounded bg-surface-3 px-2 font-mono">
              {a}-{b}
            </span>
          ))}
        </footer>
      )}
    </article>
  );
}

/**
 * The board (P4.7, UI_SPEC.md section 2).
 *
 * `?court=3` gives single-court mode for a device beside one court. Everything is driven
 * by the Realtime Database, so a tap on a referee's phone lands here without costing a
 * Firestore read (D-02).
 */
export function TvBoard() {
  const t = useT();
  const { tid = '' } = useParams();
  const [params] = useSearchParams();
  const single = params.get('court');
  const data = usePublicTournament(tid);

  const courts = useMemo<CourtView[]>(
    () =>
      (data.tournament?.courts ?? []).map((courtId) => {
        const live = data.liveByCourt[courtId] ?? null;
        const match =
          live === null
            ? undefined
            : data.matches.find((candidate) => candidate.id === live.matchId);
        const queued = data.matches
          .filter(
            (candidate) =>
              candidate.data.courtId === courtId && candidate.data.status === 'scheduled',
          )
          .sort((x, y) => x.data.queueOrder - y.data.queueOrder)[0];
        return {
          courtId,
          live,
          matchNumber: match?.data.number ?? null,
          nameA: live === null ? '—' : data.nameOf(live.matchId, 'a'),
          nameB: live === null ? '—' : data.nameOf(live.matchId, 'b'),
          next:
            queued === undefined
              ? null
              : {
                  number: queued.data.number,
                  a: data.nameOf(queued.id, 'a'),
                  b: data.nameOf(queued.id, 'b'),
                },
        };
      }),
    [data],
  );

  const upNext = useMemo(
    () =>
      data.matches
        .filter((match) => match.data.status === 'scheduled')
        .sort((x, y) => x.data.queueOrder - y.data.queueOrder || x.data.number - y.data.number)
        .slice(0, 5)
        .map((match) => ({
          number: match.data.number,
          courtId: match.data.courtId,
          a: data.nameOf(match.id, 'a'),
          b: data.nameOf(match.id, 'b'),
        })),
    [data],
  );

  /** Entries on court right now, so the group tables can mark them. */
  const playingNow = useMemo(() => {
    const ids = new Set<string>();
    for (const match of data.matches) {
      if (match.data.status !== 'live') continue;
      if (match.data.playedEntryA !== undefined) ids.add(match.data.playedEntryA);
      if (match.data.playedEntryB !== undefined) ids.add(match.data.playedEntryB);
    }
    return ids;
  }, [data.matches]);

  const done = data.matches.filter((match) => match.data.result !== undefined).length;

  // Kiosk behaviour: reload on a long timer, so a board left running for days picks up a
  // deploy and sheds any accumulated memory (UI_SPEC.md section 2).
  useEffect(() => {
    const timer = setTimeout(() => {
      window.location.reload();
    }, RELOAD_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  const shown = single === null ? courts : courts.filter((court) => court.courtId === single);

  return (
    <div className="tournament-board flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center justify-between gap-4 bg-brand px-[clamp(0.75rem,2vw,2rem)] py-[clamp(0.6rem,1.1vw,1.1rem)] text-brand-ink">
        <div>
          <p className="font-bold uppercase tracking-[0.18em] opacity-85" style={{ fontSize: 'clamp(0.55rem,0.9vw,0.8rem)' }}>
            Smash &amp; Chill · Tournament board
          </p>
          <h1 className="mt-0.5 font-extrabold tracking-tight" style={{ fontSize: 'clamp(1.2rem,2.8vw,2.75rem)' }}>
            {data.tournament?.name ?? t('app.name')}
          </h1>
        </div>
        <div className="flex items-center gap-3" style={{ fontSize: 'clamp(0.7rem,1.3vw,1.2rem)' }}>
          <span className="font-semibold opacity-90">
            {done}/{data.matches.length} {t('tv.matchesDone')}
          </span>
          <span
            className={`rounded-full px-3 py-0.5 font-bold ${
              data.liveAvailable ? 'bg-white text-ok' : 'bg-black/30 text-white'
            }`}
          >
            {data.liveAvailable ? t('tv.connected') : t('tv.disconnected')}
          </span>
        </div>
      </header>

      <div
        className={`grid flex-1 content-start gap-[clamp(0.5rem,1.2vw,1.5rem)] px-[clamp(0.5rem,1.5vw,2rem)] pb-[clamp(0.5rem,1.5vw,2rem)] ${
          single === null && upNext.length > 0
            ? 'xl:grid-cols-[minmax(0,1fr)_clamp(16rem,22vw,24rem)]'
            : 'grid-cols-1'
        }`}
      >
        <div className="flex min-w-0 flex-col gap-[clamp(0.5rem,1.2vw,1.5rem)]">
          <main
            className={`grid flex-1 gap-[clamp(0.5rem,1.2vw,1.5rem)] ${
              shown.length <= 1
                ? 'grid-cols-1'
                : 'grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))]'
            }`}
          >
            {shown.map((court) => (
              <CourtCard key={court.courtId} court={court} large={shown.length === 1} />
            ))}
            {shown.length === 0 && (
              <p
                className="content-center text-center text-muted"
                style={{ fontSize: 'clamp(1rem,3vw,2rem)' }}
              >
                {t('tv.noCourts')}
              </p>
            )}
          </main>

          {/* Group tables, each in its own box so a glance separates them. UI_SPEC.md
              section 2 puts these in the main area. Hidden in single-court mode, where
              the score is the whole point. */}
          {single === null && data.standings.length > 0 && (
            <section className="grid gap-[clamp(0.5rem,1vw,1rem)] grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
              {data.standings.slice(0, 6).map((standing) => (
                <div
                  key={standing.group.id}
                  className="min-w-0 rounded-2xl border border-line bg-surface-2 p-[clamp(0.5rem,0.9vw,1rem)]"
                >
                  <h3
                    className="font-bold tracking-wide text-brand uppercase"
                    style={{ fontSize: 'clamp(0.7rem,1.2vw,1.05rem)' }}
                  >
                    {standing.group.data.name}
                  </h3>
                  <div className="mt-1" style={{ fontSize: 'clamp(0.6rem,1vw,0.95rem)' }}>
                    <StandingsTable
                      rows={standing.rows.slice(0, 4)}
                      entryNames={data.entryNames}
                      qualified={
                        new Set(
                          standing.rows
                            .map((row) => row.entryId)
                            .filter((entryId) =>
                              (data.seedOrderByStage.get(standing.group.data.stageId) ?? []).includes(entryId),
                            ),
                        )
                      }
                      provisional={standing.group.data.status !== 'finalized'}
                      playingNow={playingNow}
                    />
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>

        {/* Up next, as a rail beside the courts on a wide screen and stacked under them
            on a narrow one. Hidden in single-court mode. */}
        {single === null && upNext.length > 0 && (
          <aside className="min-w-0 rounded-2xl border border-line bg-surface-2 p-[clamp(0.5rem,1vw,1.25rem)]">
            <h2
              className="font-bold tracking-wide text-muted uppercase"
              style={{ fontSize: 'clamp(0.65rem,1.1vw,1rem)' }}
            >
              {t('tv.upNext')}
            </h2>
            <ul className="mt-2 flex flex-col gap-1.5">
              {upNext.map((match) => (
                <li
                  key={match.number}
                  className="rounded-xl bg-surface px-3 py-2"
                  style={{ fontSize: 'clamp(0.72rem,1.15vw,1.05rem)' }}
                >
                  <div className="flex items-center gap-2 text-muted">
                    <span className="font-mono">M{match.number}</span>
                    <span className="rounded bg-surface-3 px-1.5">
                      {t('tv.court')} {match.courtId}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate">{match.a}</div>
                  <div className="truncate text-muted">{match.b}</div>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>

    </div>
  );
}
