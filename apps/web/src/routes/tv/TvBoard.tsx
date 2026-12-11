import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { StandingsTable } from '../../components/StandingsTable.tsx';
import { Logo } from '../../components/ui.tsx';
import { useMediaQuery } from '../../hooks/useMediaQuery.ts';
import { useNow } from '../../hooks/useNow.ts';
import { usePublicTournament, type GroupStanding } from '../../hooks/usePublicTournament.ts';
import { useT } from '../../i18n/index.tsx';

/** A quarter of a day, so a board left running all weekend reloads itself. */
const RELOAD_AFTER_MS = 6 * 60 * 60 * 1000;

/** How long each page of group tables stays up before the next one, on a TV. */
const GROUP_PAGE_MS = 12_000;

/**
 * A TV or a laptop: wide and landscape. The board then fits exactly one screen and never
 * scrolls, because nobody scrolls a TV across a hall. Anything else (a phone, a tablet
 * held upright) gets an ordinary scrolling page.
 */
const FIT_SCREEN_QUERY = '(min-width: 1024px) and (orientation: landscape)';

interface CourtView {
  readonly courtId: string;
  readonly live: {
    readonly a: number;
    readonly b: number;
    readonly matchId: string;
    readonly games: readonly (readonly [number, number])[];
  } | null;
  readonly matchNumber: number | null;
  readonly roundName: string;
  /** When the match was started, for the elapsed-time timer; null until the server stamps it. */
  readonly startedAt: number | null;
  readonly nameA: string;
  readonly nameB: string;
  /** What this court plays next, so an empty court still tells players something. */
  readonly next: { readonly number: number; readonly a: string; readonly b: string } | null;
}

/**
 * One court.
 *
 * Every size inside is in container query units (`cqh`, `cqw`) of the card itself, so the
 * score fills whatever space the card is given: a quarter of a TV with four courts, the
 * whole screen in single-court mode, or a phone-width tile. Sizing from the viewport, as
 * the board used to, made four courts on a TV and one court on a phone impossible to get
 * right at the same time.
 */
/**
 * How long this match has been on court, as m:ss (h:mm:ss past an hour).
 *
 * Its own component so the once-a-second tick re-renders only these few characters, not
 * the whole board. Counted from the server's start stamp; a phone or TV clock that is
 * slightly off can only make it read a few seconds out, never negative.
 */
function MatchTimer({ since }: { readonly since: number }) {
  const now = useNow(1000);
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, '0');
  const text =
    hours > 0 ? `${String(hours)}:${String(minutes).padStart(2, '0')}:${rest}` : `${String(minutes)}:${rest}`;
  return (
    <span className="tabular shrink-0 font-bold text-text" aria-label="Match time">
      {text}
    </span>
  );
}

function CourtCard({ court }: { readonly court: CourtView }) {
  const t = useT();
  const live = court.live;

  return (
    <article
      className={`tv-court flex min-h-0 min-w-0 flex-col rounded-[2cqmin] p-[4cqmin] ${
        live === null ? '' : 'tv-court-live'
      }`}
    >
      <header className="flex items-center justify-between gap-[2cqw]" style={{ fontSize: 'min(7cqh, 3.4cqw)' }}>
        <span className="flex items-center gap-[1.5cqw]">
          <span className="font-extrabold uppercase tracking-[0.12em] text-muted">
            {t('tv.court')} {court.courtId}
          </span>
          {live !== null && (
            <span className="inline-flex items-center gap-[0.6em] rounded-full bg-live px-[0.7em] py-[0.15em] font-bold text-white uppercase">
              <span className="live-dot-white inline-block size-[0.5em] rounded-full" />
              {t('tv.live')}
            </span>
          )}
        </span>
        {live !== null && court.matchNumber !== null && (
          <span className="flex min-w-0 items-center gap-[1.2cqw] text-muted">
            <span className="truncate">
              M{court.matchNumber}
              {court.roundName !== '' && ` · ${court.roundName}`}
            </span>
            {court.startedAt !== null && <MatchTimer since={court.startedAt} />}
          </span>
        )}
      </header>

      {live === null ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center">
          <p className="font-semibold text-muted" style={{ fontSize: 'min(14cqh, 5cqw)' }}>
            {t('tv.idle')}
          </p>
          {court.next !== null && (
            <p className="mt-[2cqh] max-w-full text-muted" style={{ fontSize: 'min(9cqh, 3.4cqw)' }}>
              {t('tv.nextHere', { number: court.next.number, a: court.next.a, b: court.next.b })}
            </p>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-[2cqh]">
          {/* "Leading" includes level: at 0-0 or 15-15 both sides are bright. Only the side
              that is behind is dimmed, so a match that has just started does not look grey. */}
          {([
            [court.nameA, live.a, live.a >= live.b],
            [court.nameB, live.b, live.b >= live.a],
          ] as const).map(([name, score, leading], index) => (
            <div key={index} className="flex min-w-0 items-center justify-between gap-[3cqw]">
              <span
                className={`line-clamp-2 min-w-0 leading-tight ${leading ? 'font-bold text-text' : 'font-medium text-muted'}`}
                style={{ fontSize: 'min(8.5cqh, 5.2cqw)' }}
              >
                {name}
              </span>
              <span
                className={`tabular font-black leading-none ${leading ? 'text-text' : 'text-muted'}`}
                style={{ fontSize: 'min(34cqh, 24cqw)' }}
              >
                {score}
              </span>
            </div>
          ))}
        </div>
      )}

      {live !== null && live.games.length > 0 && (
        <footer className="flex gap-[1.5cqw]" style={{ fontSize: 'min(6cqh, 3cqw)' }}>
          {live.games.map(([a, b], index) => (
            <span key={index} className="tabular rounded-[0.4em] bg-surface-3 px-[0.6em] py-[0.1em] text-muted">
              {a}–{b}
            </span>
          ))}
        </footer>
      )}
    </article>
  );
}

/**
 * Hides any child that would be cut off at the bottom of its container, so a list on the
 * board always ends on a whole item. A count chosen from the screen height can only be a
 * guess (fonts, names and TVs all differ); measuring is not.
 */
function useWholeItemsOnly(ref: RefObject<HTMLElement | null>, enabled: boolean): void {
  useEffect(() => {
    const list = ref.current;
    if (list === null) return;
    const items = () => Array.from(list.children) as HTMLElement[];
    if (!enabled) {
      for (const item of items()) item.style.visibility = '';
      return;
    }
    // Rectangles, not offsetTop: offsetTop is measured from the nearest positioned
    // ancestor rather than from this list, which made every item look out of bounds.
    const apply = () => {
      const bottom = list.getBoundingClientRect().bottom + 0.5;
      for (const item of items()) {
        item.style.visibility = item.getBoundingClientRect().bottom > bottom ? 'hidden' : '';
      }
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(list);
    return () => observer.disconnect();
  });
}

/** Courts per row: every court visible at once, without a lone court on its own row. */
function courtColumns(count: number): number {
  if (count <= 4) return Math.max(count, 1);
  if (count <= 6) return 3;
  return 4;
}

function GroupCard({
  standing,
  seedOrderByStage,
  entryNames,
  playingNow,
  maxRows,
}: {
  readonly standing: GroupStanding;
  readonly seedOrderByStage: ReadonlyMap<string, readonly string[]>;
  readonly entryNames: ReadonlyMap<string, string>;
  readonly playingNow: ReadonlySet<string>;
  readonly maxRows?: number;
}) {
  const inStage = new Set(seedOrderByStage.get(standing.group.data.stageId) ?? []);
  const rows = maxRows === undefined ? standing.rows : standing.rows.slice(0, maxRows);
  return (
    <div className="tv-panel min-h-0 min-w-0 overflow-hidden rounded-xl p-[max(0.6rem,1vw)]">
      <h3 className="font-bold uppercase tracking-[0.12em] text-brand" style={{ fontSize: 'max(0.75rem,1.4vh)' }}>
        {standing.category !== null ? `${standing.category.name} · ` : ''}
        {standing.group.data.name}
      </h3>
      <div className="mt-1" style={{ fontSize: 'max(0.8rem,1.7vh)' }}>
        <StandingsTable
          rows={rows}
          entryNames={entryNames}
          qualified={new Set(standing.rows.map((row) => row.entryId).filter((id) => inStage.has(id)))}
          provisional={standing.group.data.status !== 'finalized'}
          playingNow={playingNow}
          compact={maxRows !== undefined}
        />
      </div>
    </div>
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
  const fit = useMediaQuery(FIT_SCREEN_QUERY);
  // A laptop at 768px tall has room for fewer table rows than a 1080p TV.
  const tall = useMediaQuery('(min-height: 900px)');
  const groupRows = tall ? 5 : 4;
  const upNextList = useRef<HTMLOListElement>(null);
  useWholeItemsOnly(upNextList, fit);
  const now = useNow(15_000);

  const courts = useMemo<CourtView[]>(
    () =>
      (data.tournament?.courts ?? []).map((courtId) => {
        const record = data.liveByCourt[courtId];
        // Only 'live' is a match in progress. A finished match leaves the record at
        // 'done' with 0-0, and treating that as live made a finished court look like a
        // fresh match about to start.
        const live =
          record !== undefined && record.status === 'live' && record.matchId !== ''
            ? { a: record.a, b: record.b, matchId: record.matchId, games: record.games ?? [] }
            : null;
        const match = live === null ? undefined : data.matches.find((m) => m.id === live.matchId);
        const queued = data.matches
          .filter((m) => m.data.courtId === courtId && m.data.status === 'scheduled')
          .sort((x, y) => x.data.queueOrder - y.data.queueOrder)[0];
        return {
          courtId,
          live,
          matchNumber: match?.data.number ?? null,
          roundName: match?.data.roundName ?? '',
          startedAt: match?.data.startedAt ?? null,
          nameA: live === null ? '' : data.nameOf(live.matchId, 'a'),
          nameB: live === null ? '' : data.nameOf(live.matchId, 'b'),
          next:
            queued === undefined
              ? null
              : { number: queued.data.number, a: data.nameOf(queued.id, 'a'), b: data.nameOf(queued.id, 'b') },
        };
      }),
    [data],
  );

  const upNext = useMemo(
    () =>
      data.matches
        .filter((match) => match.data.status === 'scheduled')
        .sort((x, y) => x.data.queueOrder - y.data.queueOrder || x.data.number - y.data.number)
        .slice(0, 6)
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
    const timer = setTimeout(() => window.location.reload(), RELOAD_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  // Group tables page through on a TV rather than overflowing it: three side by side, the
  // rest in turn. Three, at every resolution: text on the board scales with the screen
  // height, so a 4K screen has no more room per name than a 1080p one, and four tables
  // squeezed every name to "Ramesh C & Pooj…". A phone shows them all and scrolls.
  const perPage = 3;
  const pages = Math.max(1, Math.ceil(data.standings.length / perPage));
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (!fit || pages <= 1) return;
    const timer = setInterval(() => setPage((current) => (current + 1) % pages), GROUP_PAGE_MS);
    return () => clearInterval(timer);
  }, [fit, pages]);
  const currentPage = page % pages;

  const shown = single === null ? courts : courts.filter((court) => court.courtId === single);
  const showGroups = single === null && data.standings.length > 0;
  const showUpNext = single === null && upNext.length > 0;
  const showBottom = showGroups || showUpNext;
  const columns = courtColumns(shown.length);
  const clock = new Date(now).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

  const header = (
    <header className="flex shrink-0 items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-[clamp(0.6rem,1vw,1rem)]">
        <Logo size={fit ? Math.round(Math.max(40, window.innerHeight * 0.055)) : 36} />
        <div className="min-w-0">
          <p className="font-semibold uppercase tracking-[0.18em] text-brand" style={{ fontSize: 'max(0.6rem,1.2vh)' }}>
            {t('tv.board.title')}
          </p>
          <h1 className={`font-extrabold leading-tight tracking-tight ${fit ? 'truncate' : ''}`} style={{ fontSize: 'max(1.15rem,3.2vh)' }}>
            {data.tournament?.name ?? t('app.name')}
          </h1>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-[clamp(0.6rem,1.4vw,1.5rem)] text-muted" style={{ fontSize: 'max(0.75rem,1.7vh)' }}>
        <span className="tabular hidden sm:inline">
          <span className="font-bold text-text">{done}</span>/{data.matches.length} {t('tv.matchesDone')}
        </span>
        <span className="tabular hidden font-semibold text-text md:inline">{clock}</span>
        <span className="inline-flex items-center gap-2 font-semibold">
          <span className={`inline-block size-[0.6em] rounded-full ${data.liveAvailable ? 'bg-ok' : 'bg-warn'}`} />
          {data.liveAvailable ? t('tv.connected') : t('tv.disconnected')}
        </span>
      </div>
    </header>
  );

  const courtGrid = (
    <main
      className={`grid min-h-0 gap-[clamp(0.5rem,1.2vh,1.25rem)] ${fit ? 'h-full' : 'grid-cols-1 sm:grid-cols-2'}`}
      style={
        fit
          ? {
              gridTemplateColumns: `repeat(${String(columns)}, minmax(0, 1fr))`,
              gridAutoRows: 'minmax(0, 1fr)',
            }
          : undefined
      }
    >
      {shown.map((court) => (
        <div key={court.courtId} className={`tv-cell min-h-0 ${fit ? '' : court.live === null ? 'aspect-[16/6]' : 'aspect-[16/10]'}`}>
          <CourtCard court={court} />
        </div>
      ))}
      {shown.length === 0 && (
        <p className="col-span-full content-center text-center text-muted" style={{ fontSize: 'clamp(1rem,3vh,2rem)' }}>
          {t('tv.noCourts')}
        </p>
      )}
    </main>
  );

  const visibleGroups = fit
    ? data.standings.slice(currentPage * perPage, currentPage * perPage + perPage)
    : data.standings;

  const groups = showGroups && (
    <section className="flex min-h-0 min-w-0 flex-col">
      {fit && pages > 1 && (
        <div className="mb-[0.8vh] flex items-center justify-end gap-1.5">
          {Array.from({ length: pages }, (_, index) => (
            <span
              key={index}
              className={`h-1.5 rounded-full transition-all duration-500 ${index === currentPage ? 'w-6 bg-brand' : 'w-1.5 bg-line'}`}
            />
          ))}
        </div>
      )}
      <div
        className={`grid min-h-0 flex-1 gap-[clamp(0.5rem,1.2vh,1.25rem)] ${fit ? '' : 'sm:grid-cols-2'}`}
        style={fit ? { gridTemplateColumns: `repeat(${String(perPage)}, minmax(0, 1fr))` } : undefined}
      >
        {visibleGroups.map((standing) => (
          <GroupCard
            key={standing.group.id}
            standing={standing}
            seedOrderByStage={data.seedOrderByStage}
            entryNames={data.entryNames}
            playingNow={playingNow}
            {...(fit ? { maxRows: groupRows } : {})}
          />
        ))}
      </div>
    </section>
  );

  const rail = showUpNext && (
    <aside className="tv-panel flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl p-[max(0.6rem,1vw)]">
      <h2 className="font-bold uppercase tracking-[0.12em] text-muted" style={{ fontSize: 'max(0.75rem,1.4vh)' }}>
        {t('tv.upNext')}
      </h2>
      <ol ref={upNextList} className="mt-[0.8vh] flex min-h-0 flex-1 flex-col divide-y divide-line overflow-hidden" style={{ fontSize: 'max(0.85rem,1.7vh)' }}>
        {upNext.map((match) => (
          <li key={match.number} className="py-[0.7vh]">
            <div className="flex items-center gap-2 text-muted" style={{ fontSize: '0.8em' }}>
              <span className="tabular font-semibold">M{match.number}</span>
              <span>·</span>
              <span>
                {t('tv.court')} {match.courtId}
              </span>
            </div>
            <div className="truncate font-semibold">{match.a}</div>
            <div className="truncate text-muted">{match.b}</div>
          </li>
        ))}
      </ol>
    </aside>
  );

  if (!fit) {
    // Phone or portrait: a plain scrolling page, in reading order.
    return (
      <div className="tv-board flex min-h-dvh flex-col gap-4 p-4">
        {header}
        {courtGrid}
        {rail}
        {groups}
      </div>
    );
  }

  return (
    <div className="tv-board flex h-dvh flex-col gap-[clamp(0.5rem,1.6vh,1.5rem)] overflow-hidden p-[clamp(0.75rem,2vh,2rem)_clamp(0.75rem,1.6vw,2.5rem)]">
      {header}
      <div
        className="grid min-h-0 flex-1 gap-[clamp(0.5rem,1.6vh,1.5rem)]"
        style={{ gridTemplateRows: showBottom ? 'minmax(0, 1.1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)' }}
      >
        {courtGrid}
        {showBottom && (
          <div
            className="grid min-h-0 gap-[clamp(0.5rem,1.2vw,1.25rem)]"
            style={{
              gridTemplateColumns:
                showGroups && showUpNext ? 'minmax(0, 1fr) minmax(0, max(14rem, 21vw))' : 'minmax(0, 1fr)',
            }}
          >
            {groups}
            {rail}
          </div>
        )}
      </div>
    </div>
  );
}
