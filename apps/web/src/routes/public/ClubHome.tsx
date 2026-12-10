import { onValue } from 'firebase/database';
import { onSnapshot, orderBy, query } from 'firebase/firestore';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Announcement, LiveRecord, Tournament } from '@snc/engine';
import { HeroCarousel } from '../../components/HeroCarousel.tsx';
import { ShuttlecockSmash } from '../../components/ShuttlecockSmash.tsx';
import { Badge, ButtonLink, Card, Empty, Logo, SectionTitle } from '../../components/ui.tsx';
import { col } from '../../data/firestore.ts';
import { liveForTournament } from '../../data/realtime.ts';
import { formatEventDate, formatMoment } from '../../i18n/dates.ts';
import { useT } from '../../i18n/index.tsx';
import { useMediaQuery } from '../../hooks/useMediaQuery.ts';

interface Row<T> {
  readonly id: string;
  readonly data: T;
}

const HeroThreeScene = lazy(() =>
  import('../../components/HeroThreeScene.tsx').then(({ HeroThreeScene: Scene }) => ({ default: Scene })),
);

/**
 * True on screens wide enough for the 3D hero, and `undefined` until it is known.
 *
 * This decides whether `HeroThreeScene` is ever **mounted**, which is the whole point.
 * The component already refuses to draw below 768px, but that check lives inside it, and
 * `lazy()` fetches a module the moment the component mounts — so a phone was downloading
 * 282 KB gzipped (more than the entire Firestore SDK) and then rendering nothing. The
 * decision has to happen out here, before the mount, or the download has already
 * happened.
 *
 * The scene is decorative and `aria-hidden`, so the extra tick before it appears on a
 * desktop costs nothing. `undefined` rather than `false` as the initial value keeps a
 * wide screen from being told it is narrow for one frame.
 */
function useWideEnoughForHero(): boolean | undefined {
  const [wide, setWide] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    const query = window.matchMedia('(min-width: 768px)');
    const update = () => setWide(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return wide;
}

/**
 * The club's front page (UI_SPEC.md section 1).
 *
 * This is the link that goes on a poster, in the WhatsApp group and on the door, so it
 * has to answer three questions without a tap: is anything happening right now, what is
 * coming up, and where do I go. Everything else is one tap from here.
 *
 * The live strip reads the Realtime Database rather than Firestore, for the same reason
 * the board does (D-02): a spectator leaving this page open all afternoon must not spend
 * a Firestore read per rally.
 */
export function ClubHome() {
  const t = useT();
  const wideEnoughForHero = useWideEnoughForHero();
  const wideLayout = useMediaQuery('(min-width: 1024px)');
  const [tournaments, setTournaments] = useState<readonly Row<Tournament>[]>([]);
  const [announcements, setAnnouncements] = useState<readonly Row<Announcement>[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(
    () =>
      onSnapshot(
        col.tournaments(),
        (snapshot) => {
          setTournaments(snapshot.docs.map((d) => ({ id: d.id, data: d.data() })));
          setLoading(false);
        },
        () => setLoading(false),
      ),
    [],
  );

  useEffect(
    () =>
      onSnapshot(
        query(col.announcements(), orderBy('createdAt', 'desc')),
        (snapshot) => setAnnouncements(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
        // An announcement failing to load must never take the page down with it.
        () => setAnnouncements([]),
      ),
    [],
  );

  const sorted = [...tournaments].sort((x, y) => y.data.date.localeCompare(x.data.date));
  const live = sorted.filter((row) => row.data.status === 'running');
  const upcoming = sorted
    .filter((row) => ['registration', 'draw'].includes(row.data.status))
    .reverse();
  const past = sorted.filter((row) => row.data.status === 'completed').slice(0, 5);

  const pinned = announcements.filter((row) => row.data.pinned);
  const rest = announcements.filter((row) => !row.data.pinned);
  const notices = [...pinned, ...rest].slice(0, 4);

  // The one thing a visitor most likely came to do, offered as the hero's main button:
  // follow a live tournament, enter one that is open, or browse what is coming.
  const openForEntries = upcoming.find((row) => row.data.status === 'registration');
  const featured = live[0];

  const photos = <HeroCarousel className={wideLayout ? 'h-full' : 'mt-8'} />;

  return (
    <section className="tournament-board mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
      {/*
        Hero and photos side by side on a laptop, so the first screen shows who the club is
        and what to do next. On a phone the photos move below the tournaments: there, the
        first screen is better spent on what is live and what is open for entries.
      */}
      <div className={wideLayout ? 'grid grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] items-stretch gap-6' : ''}>
        <div className="hero-dark animate-fade-up relative flex flex-col justify-center overflow-hidden rounded-[1.75rem] border-b-4 border-b-brand bg-surface-2 p-5 shadow-[0_20px_50px_rgba(0,0,0,0.18)] sm:p-7">
          <div className="absolute -right-20 -top-24 size-64 rounded-full bg-brand/15 blur-3xl" />
          <div className="md:hidden">
            <ShuttlecockSmash />
          </div>
          {/* Mounted only on a wide screen, so a phone never fetches the chunk at all. */}
          {wideEnoughForHero === true && (
            <Suspense fallback={null}>
              {/* The lower right only: spread over the whole card, its shuttlecock landed on
                  top of the club name. */}
              <HeroThreeScene className="left-[64%] top-[40%]" />
            </Suspense>
          )}
          <div className="relative z-20">
            <div className="flex items-center gap-4 sm:gap-5">
              <div className="hero-logo-ring shrink-0 p-1.5">
                <Logo size={64} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand">{t('home.heroEyebrow')}</p>
                <h1 className="mt-1 text-[clamp(1.9rem,6vw,3.25rem)] font-black leading-none tracking-[-0.035em]">
                  {t('app.name')}
                </h1>
                <p className="mt-1.5 text-muted sm:text-lg">{t('app.tagline')}</p>
              </div>
            </div>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-text/85">{t('home.heroDescription')}</p>

            {/* The name sits on its own line so the buttons stay short and side by side. */}
            {(featured ?? openForEntries) !== undefined && (
              <p className="mt-6 flex items-center gap-2 text-sm font-semibold text-text/90">
                {featured !== undefined && <span className="live-dot inline-block size-2 rounded-full" />}
                {featured !== undefined
                  ? t('home.cta.liveNow', { name: featured.data.name })
                  : t('home.cta.entriesOpen', { name: openForEntries?.data.name ?? '' })}
              </p>
            )}
            <div className={`${(featured ?? openForEntries) !== undefined ? 'mt-3' : 'mt-6'} flex flex-wrap gap-2.5`}>
              {featured !== undefined ? (
                <>
                  <ButtonLink to={`/t/${featured.id}`} variant="primary" size="lg">
                    {t('home.cta.watchLive')}
                  </ButtonLink>
                  <ButtonLink to={`/tv/${featured.id}`} variant="secondary" size="lg">
                    {t('home.openBoard')}
                  </ButtonLink>
                </>
              ) : openForEntries !== undefined ? (
                <>
                  <ButtonLink to={`/t/${openForEntries.id}/register`} variant="primary" size="lg">
                    {t('public.register')}
                  </ButtonLink>
                  <ButtonLink to={`/t/${openForEntries.id}`} variant="secondary" size="lg">
                    {t('home.cta.details')}
                  </ButtonLink>
                </>
              ) : (
                <a
                  href="#tournaments"
                  className="inline-flex min-h-13 items-center justify-center rounded-xl bg-brand px-5 font-semibold text-brand-ink"
                >
                  {t('home.cta.browse')}
                </a>
              )}
            </div>

            <dl className="mt-6 flex gap-8 border-t border-white/10 pt-5">
              <HeroStat value={t('home.stats.tournamentsValue')} label={t('home.stats.tournaments')} />
              <HeroStat value={t('home.stats.matchesValue')} label={t('home.stats.matches')} />
            </dl>
          </div>
        </div>

        {wideLayout && photos}
      </div>

      <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div id="tournaments" className="min-w-0 scroll-mt-24">
          {/* Anything live comes first: it is the only thing that is time-critical. */}
          {live.length > 0 && (
            <section>
              <SectionTitle>{t('home.liveNow')}</SectionTitle>
              <div className="mt-3 grid gap-3">
                {live.map((row) => (
                  <LiveTournament key={row.id} id={row.id} tournament={row.data} />
                ))}
              </div>
            </section>
          )}

          {upcoming.length > 0 && (
            <section className={live.length > 0 ? 'mt-8' : ''}>
              <SectionTitle>{t('home.upcoming')}</SectionTitle>
              <ul className="mt-3 flex flex-col gap-3">
                {upcoming.map((row) => (
                  <UpcomingTournament key={row.id} id={row.id} tournament={row.data} />
                ))}
              </ul>
            </section>
          )}

          {past.length > 0 && (
            <section className={live.length > 0 || upcoming.length > 0 ? 'mt-8' : ''}>
              <SectionTitle>{t('home.past')}</SectionTitle>
              <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl bg-surface-2">
                {past.map((row) => (
                  <li key={row.id}>
                    <Link
                      to={`/t/${row.id}`}
                      className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-surface-3"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{row.data.name}</span>
                        <span className="block text-sm text-muted">{formatEventDate(row.data.date)}</span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-brand">{t('home.results')} →</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {loading && <p className="text-muted">{t('home.loading')}</p>}
          {!loading && tournaments.length === 0 && <Empty>{t('home.none')}</Empty>}

          {!wideLayout && photos}
        </div>

        <aside className="min-w-0">
          {notices.length > 0 && (
            <section id="notices" className="scroll-mt-24">
              <SectionTitle>{t('home.notices')}</SectionTitle>
              <div className="mt-3 flex flex-col gap-3">
                {notices.map((row) => (
                  <article key={row.id} className="rounded-2xl bg-surface-2 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-semibold leading-snug">{row.data.title}</h3>
                      {row.data.pinned && <Badge tone="brand">{t('home.pinned')}</Badge>}
                    </div>
                    {row.data.body !== '' && <p className="mt-1.5 text-sm leading-relaxed text-muted">{row.data.body}</p>}
                    {row.data.link !== undefined && row.data.link !== '' && (
                      <a
                        href={row.data.link}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="mt-2 inline-block text-sm font-semibold text-brand"
                      >
                        {t('home.openLink')} →
                      </a>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className={notices.length > 0 ? 'mt-8' : ''}>
            <SectionTitle>{t('home.goTo')}</SectionTitle>
            <div className="mt-3 flex flex-wrap gap-2">
              <ButtonLink to="/ref" variant="secondary">
                {t('home.refereeLink')}
              </ButtonLink>
              <ButtonLink to="/admin" variant="secondary">
                {t('home.adminLink')}
              </ButtonLink>
            </div>
          </section>
        </aside>
      </div>
    </section>
  );
}

/** A tournament that has not started: when, where, and the way in if entries are open. */
function UpcomingTournament({ id, tournament }: { readonly id: string; readonly tournament: Tournament }) {
  const t = useT();
  const taking = tournament.status === 'registration';
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-surface-2 p-4">
      <div className="min-w-0 flex-1 basis-56">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/t/${id}`} className="text-lg font-bold leading-tight">
            {tournament.name}
          </Link>
          {taking && <Badge tone="brand">{t('home.registrationOpen')}</Badge>}
        </div>
        <p className="mt-1 text-sm text-muted">
          {formatEventDate(tournament.date)}
          {tournament.venue !== '' && ` · ${tournament.venue}`}
        </p>
        {taking && (
          <p className="mt-0.5 text-sm text-muted">
            {t('home.entriesClose', { when: formatMoment(tournament.registrationClosesAt) })}
          </p>
        )}
      </div>
      {taking ? (
        <ButtonLink to={`/t/${id}/register`} variant="primary" className="w-full sm:w-auto">
          {t('public.register')}
        </ButtonLink>
      ) : (
        <ButtonLink to={`/t/${id}`} variant="secondary" className="w-full sm:w-auto">
          {t('home.view')}
        </ButtonLink>
      )}
    </li>
  );
}

function HeroStat({
  value,
  label,
}: {
  readonly value: string;
  readonly label: string;
}) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd className="text-2xl font-black tracking-tight text-text sm:text-3xl">{value}</dd>
      <dd className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-muted">{label}</dd>
    </div>
  );
}

/** One running tournament, with the courts that are actually in play right now. */
function LiveTournament({
  id,
  tournament,
}: {
  readonly id: string;
  readonly tournament: Tournament;
}) {
  const t = useT();
  const [courts, setCourts] = useState<Readonly<Record<string, LiveRecord>>>({});

  useEffect(
    () =>
      onValue(
        liveForTournament(id),
        (snapshot) => setCourts((snapshot.val() ?? {}) as Readonly<Record<string, LiveRecord>>),
        () => setCourts({}),
      ),
    [id],
  );

  const playing = Object.entries(courts).filter(([, record]) => record.status === 'live');

  return (
    <Card className="border-brand/40">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Link to={`/t/${id}`} className="text-lg font-bold">
          {tournament.name}
        </Link>
        <Badge tone="ok">{t('home.live')}</Badge>
        <Link to={`/tv/${id}`} className="ml-auto text-sm text-brand underline">
          {t('home.openBoard')}
        </Link>
      </div>

      {playing.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{t('home.noCourtsLive')}</p>
      ) : (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {playing.map(([courtId, record]) => (
            <li
              key={courtId}
              className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2"
            >
              <span className="rounded-lg bg-brand/15 px-2 py-1 text-sm font-bold text-brand">
                {t('home.court', { court: courtId })}
              </span>
              <span className="tabular text-xl font-bold">
                {record.a}–{record.b}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <ButtonLink to={`/t/${id}/fixtures`} variant="secondary">
          {t('home.fixtures')}
        </ButtonLink>
        {tournament.status === 'registration' && (
          <ButtonLink to={`/t/${id}/register`} variant="primary">
            {t('home.register')}
          </ButtonLink>
        )}
      </div>
    </Card>
  );
}
