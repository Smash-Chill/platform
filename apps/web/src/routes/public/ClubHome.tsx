import { onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Tournament } from '@snc/engine';
import { col } from '../../data/firestore.ts';
import { useT } from '../../i18n/index.tsx';

interface Row {
  readonly id: string;
  readonly data: Tournament;
}

/**
 * Club home (P5.1, UI_SPEC.md section 1).
 *
 * The page a QR code at the door leads to when no particular tournament is named. One
 * listener on the tournaments collection, which is a handful of documents.
 */
export function ClubHome() {
  const t = useT();
  const [rows, setRows] = useState<readonly Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(
    () =>
      onSnapshot(
        col.tournaments(),
        (snapshot) => {
          setRows(snapshot.docs.map((d) => ({ id: d.id, data: d.data() })));
          setLoading(false);
        },
        () => setLoading(false),
      ),
    [],
  );

  const sorted = [...rows].sort((x, y) => y.data.date.localeCompare(x.data.date));
  const live = sorted.filter((row) => row.data.status === 'running');
  const upcoming = sorted.filter((row) =>
    ['draft', 'registration', 'draw'].includes(row.data.status),
  );
  const past = sorted.filter((row) => row.data.status === 'completed');

  const section = (titleKey: Parameters<typeof t>[0], list: readonly Row[]) =>
    list.length === 0 ? null : (
      <section className="mt-7">
        <h2 className="text-sm font-medium uppercase tracking-wide opacity-60">{t(titleKey)}</h2>
        <ul className="mt-3 flex flex-col gap-2">
          {list.map((row) => (
            <li key={row.id} className="rounded-lg border border-current/15">
              <Link
                to={`/t/${row.id}`}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3"
              >
                <span className="font-medium">{row.data.name}</span>
                <span className="text-sm opacity-60">{row.data.date}</span>
                <span className="text-sm opacity-60">{row.data.venue}</span>
                <span className="ml-auto text-sm underline">{t('home.open')}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-6">
      <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-semibold tracking-tight">
        {t('public.home.title')}
      </h1>
      <p className="mt-1 opacity-70">{t('app.tagline')}</p>

      {loading && <p className="mt-6 opacity-60">{t('home.loading')}</p>}

      {section('home.liveNow', live)}
      {section('home.upcoming', upcoming)}
      {section('home.past', past)}

      {!loading && rows.length === 0 && (
        <p className="mt-7 rounded-lg border border-current/15 p-4 opacity-75">
          {t('home.none')}
        </p>
      )}

      <p className="mt-10 text-sm opacity-60">
        <Link to="/ref" className="underline">
          {t('home.refereeLink')}
        </Link>
      </p>
    </section>
  );
}
