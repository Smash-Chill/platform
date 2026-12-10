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
import { useT } from '../../i18n/index.tsx';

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

  return (
    <section className="tournament-board mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="hero-dark animate-fade-up relative overflow-hidden rounded-[2rem] border-b-4 border-b-brand bg-surface-2 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.22)] sm:p-5">
        <div className="absolute -right-20 -top-24 size-64 rounded-full bg-brand/15 blur-3xl" />
        <div className="md:hidden">
          <ShuttlecockSmash />
        </div>
        {/* Mounted only on a wide screen, so a phone never fetches the chunk at all. */}
        {wideEnoughForHero === true && (
          <Suspense fallback={null}>
            <HeroThreeScene />
          </Suspense>
        )}
        <div className="relative z-20 grid gap-4 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <div>
            <div className="flex items-center gap-5">
              <div className="hero-logo-ring animate-float p-1.5">
                <Logo size={72} />
              </div>
              <div className="min-w-0">
                <p className="mb-1 text-xs font-bold tracking-[0.2em] text-brand uppercase">{t('home.heroEyebrow')}</p>
                <h1 className="text-[clamp(2rem,7vw,3.75rem)] leading-none font-black tracking-[-0.04em]">
                  {t('app.name')}
                </h1>
                <p className="animate-float mt-2 text-base text-muted sm:text-lg [animation-delay:500ms] [animation-duration:5s]">
                  {t('app.tagline')}
                </p>
              </div>
            </div>
            <p className="mt-3 max-w-xl text-lg leading-relaxed text-text/80 sm:text-xl">{t('home.heroDescription')}</p>
          </div>
          <div className="grid w-full max-w-xs grid-cols-2 gap-1.5 lg:justify-self-end">
            <HeroStat value={t('home.stats.tournamentsValue')} label={t('home.stats.tournaments')} />
            <HeroStat value={t('home.stats.matchesValue')} label={t('home.stats.matches')} />
          </div>
        </div>
      </div>

      <HeroCarousel className="mt-6" />

      <div id="tournaments" className="scroll-mt-24">
      {/* Anything live comes first: it is the only thing that is time-critical. */}
      {live.length > 0 && (
        <section className="mt-7">
          <SectionTitle>{t('home.liveNow')}</SectionTitle>
          {/* Two side by side only when there are two; one live tournament takes the full
              width instead of sitting beside an empty half. */}
          <div className={`mt-3 grid gap-3 ${live.length > 1 ? 'lg:grid-cols-2' : ''}`}>
            {live.map((row) => (
              <LiveTournament key={row.id} id={row.id} tournament={row.data} />
            ))}
          </div>
        </section>
      )}

      {notices.length > 0 && (
        <section id="notices" className="mt-8 scroll-mt-24">
          <SectionTitle>{t('home.notices')}</SectionTitle>
          <div className="mt-3 flex flex-col gap-2">
            {notices.map((row) => (
              <Card key={row.id}>
                <div className="flex flex-wrap items-baseline gap-2">
                  <h3 className="font-semibold">{row.data.title}</h3>
                  {row.data.pinned && <Badge tone="brand">{t('home.pinned')}</Badge>}
                </div>
                {row.data.body !== '' && <p className="mt-1 text-muted">{row.data.body}</p>}
                {row.data.link !== undefined && row.data.link !== '' && (
                  <a
                    href={row.data.link}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="mt-2 inline-block text-sm text-brand underline"
                  >
                    {t('home.openLink')}
                  </a>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}

      {upcoming.length > 0 && (
        <section className="mt-8">
          <SectionTitle>{t('home.upcoming')}</SectionTitle>
          <ul className="mt-3 flex flex-col gap-2">
            {upcoming.map((row) => (
              <li key={row.id}>
                <Link
                  to={`/t/${row.id}`}
                  className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-2xl bg-surface-2 px-4 py-3 hover:ring-2 hover:ring-brand/50"
                >
                  <span className="font-semibold">{row.data.name}</span>
                  <span className="text-sm text-muted">{row.data.date}</span>
                  <span className="text-sm text-muted">{row.data.venue}</span>
                  {row.data.status === 'registration' && (
                    <span className="ml-auto">
                      <Badge tone="brand">{t('home.registrationOpen')}</Badge>
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {past.length > 0 && (
        <section className="mt-8">
          <SectionTitle>{t('home.past')}</SectionTitle>
          <ul className="mt-3 flex flex-col gap-2">
            {past.map((row) => (
              <li key={row.id}>
                <Link
                  to={`/t/${row.id}`}
                  className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-2xl border border-line px-4 py-3 text-muted hover:text-text"
                >
                  <span className="font-medium text-text">{row.data.name}</span>
                  <span className="text-sm">{row.data.date}</span>
                  <span className="ml-auto text-sm underline">{t('home.results')}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {loading && <p className="mt-7 text-muted">{t('home.loading')}</p>}
      {!loading && tournaments.length === 0 && (
        <div className="mt-7">
          <Empty>{t('home.none')}</Empty>
        </div>
      )}
      </div>

      <section className="mt-10">
        <SectionTitle>{t('home.goTo')}</SectionTitle>
        <div className="mt-3 flex flex-wrap gap-2">
          <ButtonLink to="/ref" variant="secondary">
            {t('home.refereeLink')}
          </ButtonLink>
          <ButtonLink to="/admin" variant="ghost">
            {t('home.adminLink')}
          </ButtonLink>
        </div>
      </section>
    </section>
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
    <div className="flex min-h-16 flex-col justify-center rounded-lg border border-white/10 bg-black/25 px-2.5 py-1.5 backdrop-blur-sm transition-all duration-250 hover:scale-[1.02] hover:border-brand/60">
      <p className="text-lg font-black tracking-tight text-brand sm:text-xl">{value}</p>
      <p className="mt-0.5 text-[0.58rem] font-semibold uppercase tracking-wide text-muted">{label}</p>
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
