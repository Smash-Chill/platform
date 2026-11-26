import { useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useBoard, type BoardCourt } from '../../hooks/useBoard.ts';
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
function CourtCard({ court, large }: { readonly court: BoardCourt; readonly large: boolean }) {
  const t = useT();
  const live = court.live;
  const idle = live === null || live.status === 'idle' || live.matchId === '';

  const nameSize = large ? 'clamp(1.5rem,4vw,4rem)' : 'clamp(1rem,2.2vw,2rem)';
  const scoreSize = large ? 'clamp(6rem,28vw,22rem)' : 'clamp(3rem,9vw,8rem)';

  return (
    <article className="flex min-w-0 flex-col justify-between rounded-2xl border border-white/15 bg-white/5 p-[clamp(0.5rem,1.5vw,2rem)]">
      <header className="flex items-baseline justify-between gap-2">
        <span className="font-semibold opacity-70" style={{ fontSize: 'clamp(0.8rem,1.6vw,1.5rem)' }}>
          {t('tv.court')} {court.courtId}
        </span>
        {!idle && court.match !== null && (
          <span className="font-mono opacity-50" style={{ fontSize: 'clamp(0.7rem,1.2vw,1.1rem)' }}>
            M{court.match.number}
          </span>
        )}
      </header>

      {idle ? (
        <p className="flex-1 content-center text-center opacity-40" style={{ fontSize: nameSize }}>
          {t('tv.idle')}
        </p>
      ) : (
        <div className="grid flex-1 grid-cols-[1fr_auto] items-center gap-x-[clamp(0.5rem,2vw,3rem)]">
          {([
            [court.nameA, live.a],
            [court.nameB, live.b],
          ] as const).map(([name, score], index) => (
            <div key={index} className="col-span-2 grid grid-cols-subgrid items-center">
              <span className="min-w-0 truncate font-medium" style={{ fontSize: nameSize }}>
                {name}
              </span>
              <span
                className="font-mono font-bold tabular-nums leading-none"
                style={{ fontSize: scoreSize }}
              >
                {score}
              </span>
            </div>
          ))}
        </div>
      )}

      {!idle && live.games.length > 0 && (
        <footer className="flex gap-2 opacity-70" style={{ fontSize: 'clamp(0.7rem,1.3vw,1.2rem)' }}>
          {live.games.map(([a, b], index) => (
            <span key={index} className="rounded bg-white/10 px-2 font-mono">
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
  const board = useBoard(tid);

  // Kiosk behaviour: reload on a long timer, so a board left running for days picks up a
  // deploy and sheds any accumulated memory (UI_SPEC.md section 2).
  useEffect(() => {
    const timer = setTimeout(() => {
      window.location.reload();
    }, RELOAD_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  const courts =
    single === null ? board.courts : board.courts.filter((court) => court.courtId === single);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-baseline justify-between gap-3 px-[clamp(0.75rem,2vw,2rem)] py-[clamp(0.5rem,1vw,1rem)]">
        <h1 className="font-semibold" style={{ fontSize: 'clamp(1rem,2.4vw,2.5rem)' }}>
          {board.tournament?.name ?? t('app.name')}
        </h1>
        <div className="flex items-center gap-3" style={{ fontSize: 'clamp(0.7rem,1.3vw,1.2rem)' }}>
          <span className="opacity-60">
            {board.done}/{board.total} {t('tv.matchesDone')}
          </span>
          {/* Green, amber, red as UI_SPEC's general rules require. */}
          <span
            className={`rounded-full px-3 py-0.5 ${
              board.connected
                ? 'bg-emerald-500/25 text-emerald-200'
                : 'bg-red-500/25 text-red-200'
            }`}
          >
            {board.connected ? t('tv.connected') : t('tv.disconnected')}
          </span>
        </div>
      </header>

      <main
        className={`grid flex-1 gap-[clamp(0.5rem,1.2vw,1.5rem)] px-[clamp(0.5rem,1.5vw,2rem)] pb-[clamp(0.5rem,1.5vw,2rem)] ${
          courts.length <= 1
            ? 'grid-cols-1'
            : 'grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))]'
        }`}
      >
        {courts.map((court) => (
          <CourtCard key={court.courtId} court={court} large={courts.length === 1} />
        ))}
        {courts.length === 0 && (
          <p className="content-center text-center opacity-50" style={{ fontSize: 'clamp(1rem,3vw,2rem)' }}>
            {t('tv.noCourts')}
          </p>
        )}
      </main>

      {/* Up next, hidden in single-court mode where the score is the whole point. */}
      {single === null && board.upNext.length > 0 && (
        <footer className="border-t border-white/10 px-[clamp(0.75rem,2vw,2rem)] py-[clamp(0.4rem,1vw,1rem)]">
          <h2 className="uppercase tracking-wide opacity-60" style={{ fontSize: 'clamp(0.65rem,1.1vw,1rem)' }}>
            {t('tv.upNext')}
          </h2>
          <ul
            className="mt-1 flex flex-wrap gap-x-6 gap-y-1"
            style={{ fontSize: 'clamp(0.75rem,1.4vw,1.3rem)' }}
          >
            {board.upNext.map((match) => (
              <li key={match.number} className="opacity-85">
                <span className="font-mono opacity-60">M{match.number}</span>{' '}
                <span className="opacity-60">({t('tv.court')} {match.courtId})</span> {match.a}
                <span className="opacity-50"> v </span>
                {match.b}
              </li>
            ))}
          </ul>
        </footer>
      )}
    </div>
  );
}
