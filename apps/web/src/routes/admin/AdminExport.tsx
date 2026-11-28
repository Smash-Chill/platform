import { getDocs, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import type { Tournament } from '@snc/engine';
import { AdminGate } from '../../components/AdminGate.tsx';
import { col } from '../../data/firestore.ts';
import { useT } from '../../i18n/index.tsx';

interface Row {
  readonly id: string;
  readonly data: Tournament;
}

/**
 * JSON export (UI_SPEC.md section 4).
 *
 * Public data only. Phone numbers live in playerPrivate and are never included, even for
 * an owner (non-negotiable 8) — the encrypted backup in P7.2 is the one place private
 * data leaves the database, and it is encrypted before it is written.
 *
 * This is a convenience for an admin who wants a copy; the real safety net is the daily
 * backup workflow.
 */
export function AdminExport() {
  return <AdminGate>{() => <Export />}</AdminGate>;
}

function download(name: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

function Export() {
  const t = useT();
  const [rows, setRows] = useState<readonly Row[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(
    () =>
      onSnapshot(col.tournaments(), (snapshot) =>
        setRows(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
      ),
    [],
  );

  /** One tournament with everything under it. */
  async function exportTournament(row: Row) {
    setBusy(row.id);
    try {
      const [categories, entries, groups, matches] = await Promise.all([
        getDocs(col.categories(row.id)),
        getDocs(col.entries(row.id)),
        getDocs(col.groups(row.id)),
        getDocs(col.matches(row.id)),
      ]);
      download(`${row.data.slug || row.id}.json`, {
        exportedAt: new Date().toISOString(),
        tournament: { id: row.id, ...row.data },
        categories: categories.docs.map((d) => ({ id: d.id, ...d.data() })),
        entries: entries.docs.map((d) => ({ id: d.id, ...d.data() })),
        groups: groups.docs.map((d) => ({ id: d.id, ...d.data() })),
        matches: matches.docs.map((d) => ({ id: d.id, ...d.data() })),
      });
    } finally {
      setBusy(null);
    }
  }

  /** Everything: the player database and every tournament. */
  async function exportAll() {
    setBusy('all');
    try {
      const players = await getDocs(col.players());
      const tournaments = [];
      for (const row of rows) {
        const [categories, entries, groups, matches] = await Promise.all([
          getDocs(col.categories(row.id)),
          getDocs(col.entries(row.id)),
          getDocs(col.groups(row.id)),
          getDocs(col.matches(row.id)),
        ]);
        tournaments.push({
          tournament: { id: row.id, ...row.data },
          categories: categories.docs.map((d) => ({ id: d.id, ...d.data() })),
          entries: entries.docs.map((d) => ({ id: d.id, ...d.data() })),
          groups: groups.docs.map((d) => ({ id: d.id, ...d.data() })),
          matches: matches.docs.map((d) => ({ id: d.id, ...d.data() })),
        });
      }
      download('smash-and-chill-export.json', {
        exportedAt: new Date().toISOString(),
        players: players.docs.map((d) => ({ id: d.id, ...d.data() })),
        tournaments,
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-6">
      <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">
        {t('admin.export.title')}
      </h1>
      <p className="mt-2 text-muted">{t('export.intro')}</p>
      <p className="mt-2 text-sm text-muted">{t('export.privacy')}</p>

      <button
        type="button"
        disabled={busy !== null}
        onClick={() => void exportAll()}
        className="mt-5 min-h-tap w-full rounded-lg bg-surface-2 font-semibold disabled:opacity-40"
      >
        {busy === 'all' ? t('export.working') : t('export.everything')}
      </button>

      <h2 className="mt-8 text-sm font-semibold uppercase tracking-[0.12em] text-muted">
        {t('export.oneTournament')}
      </h2>
      <ul className="mt-3 flex flex-col gap-2">
        {rows.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line px-4 py-3"
          >
            <span className="font-medium">{row.data.name}</span>
            <span className="text-sm text-muted">{row.data.date}</span>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void exportTournament(row)}
              className="ml-auto min-h-10 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line text-sm disabled:opacity-40"
            >
              {busy === row.id ? t('export.working') : t('export.download')}
            </button>
          </li>
        ))}
        {rows.length === 0 && <li className="text-muted">{t('admin.noTournaments')}</li>}
      </ul>
    </section>
  );
}
