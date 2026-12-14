import { onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Tournament } from '@snc/engine';
import { AdminGate } from '../../components/AdminGate.tsx';
import { col } from '../../data/firestore.ts';
import { startTournament } from '../../data/control.ts';
import { useT } from '../../i18n/index.tsx';
import { useDialogs } from '../../components/Dialogs.tsx';

interface Row {
  readonly id: string;
  readonly data: Tournament;
}

/** Admin dashboard (P6.1, UI_SPEC.md section 4). */
export function AdminDashboard() {
  return <AdminGate>{(session) => <Dashboard role={session.role} email={session.email} />}</AdminGate>;
}

function Dashboard({ role, email }: { readonly role: string; readonly email: string }) {
  const t = useT();
  const { confirm: ask } = useDialogs();
  const [tournaments, setTournaments] = useState<readonly Row[]>([]);
  const [pending, setPending] = useState<number | null>(null);
  const [starting, setStarting] = useState<string | null>(null);
  const [startFailure, setStartFailure] = useState<string | null>(null);

  useEffect(
    () =>
      onSnapshot(col.tournaments(), (snapshot) =>
        setTournaments(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
      ),
    [],
  );

  // Pending registrations for the newest running tournament, which is the number an
  // admin actually wants on arrival.
  const current = tournaments.find((row) => row.data.status === 'running') ?? tournaments[0];
  useEffect(() => {
    if (current === undefined) return;
    return onSnapshot(
      query(col.registrations(current.id), where('status', '==', 'pending')),
      (snapshot) => setPending(snapshot.size),
      () => setPending(null),
    );
  }, [current]);

  const byStatus = (status: Tournament['status']) =>
    tournaments.filter((row) => row.data.status === status);

  /**
   * Starts a tournament, which closes entries whatever the configured deadline said.
   *
   * Confirmed first, and the confirmation names both effects, because the second one
   * surprises people: an admin pressing "Start" is not expecting the public form to shut.
   * It has to, though — see startTournament for why the deadline moves rather than the
   * status alone.
   */
  async function start(row: Row) {
    if (
      !(await ask({
        message: t('admin.start.confirm', { name: row.data.name }),
        confirmLabel: t('admin.start.action'),
      }))
    ) {
      return;
    }
    setStartFailure(null);
    setStarting(row.id);
    try {
      await startTournament({
        tournamentId: row.id,
        adminEmail: email,
        currentVersion: row.data.version,
      });
    } catch (error) {
      console.error('Could not start the tournament', error);
      setStartFailure(t('admin.start.failed'));
    } finally {
      setStarting(null);
    }
  }

  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-6">
      <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">
        {t('admin.dashboard.title')}
      </h1>

      <div className="mt-5 flex flex-wrap gap-3 text-sm">
        <Link to="/admin/t/new" className="min-h-12 rounded-lg bg-surface-2 px-4 py-3 font-medium">
          {t('admin.newTournament')}
        </Link>
        <Link to="/admin/templates" className="min-h-12 rounded-lg border border-line px-4 py-3">
          {t('admin.templates.title')}
        </Link>
        <Link to="/admin/players" className="min-h-12 rounded-lg border border-line px-4 py-3">
          {t('admin.players.title')}
        </Link>
        {role === 'owner' && (
          <Link to="/admin/team" className="min-h-12 rounded-lg border border-line px-4 py-3">
            {t('admin.team.title')}
          </Link>
        )}
        <Link to="/admin/export" className="min-h-12 rounded-lg border border-line px-4 py-3">
          {t('admin.export.title')}
        </Link>
      </div>

      {current !== undefined && pending !== null && pending > 0 && (
        <p className="mt-6 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4">
          <Link to={`/admin/t/${current.id}/entries`} className="underline">
            {t('admin.pendingRegistrations', { count: pending })}
          </Link>
        </p>
      )}

      {startFailure !== null && (
        <p role="alert" className="mt-4 rounded-2xl border border-line bg-surface-2 p-4">
          {startFailure}
        </p>
      )}

      {(['running', 'draw', 'registration', 'draft', 'completed'] as const).map((status) => {
        const rows = byStatus(status);
        if (rows.length === 0) return null;
        return (
          <section key={status} className="mt-7">
            <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
              {t(`admin.status.${status}`)}
            </h2>
            <ul className="mt-3 flex flex-col gap-2">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-line bg-surface-2 px-4 py-3"
                >
                  <span className="font-medium">{row.data.name}</span>
                  <span className="text-sm text-muted">{row.data.date}</span>
                  <span className="ml-auto flex flex-wrap items-center gap-1.5 text-sm">
                    {(
                      [
                        ['edit', 'admin.edit.link'],
                        ['entries', 'admin.entries.title'],
                        ['format', 'admin.format.title'],
                        ['draw', 'admin.draw.title'],
                        ['control', 'admin.control.title'],
                        ['close', 'admin.close.title'],
                      ] as const
                    ).map(([segment, key], index) => (
                      <span key={segment} className="flex items-center gap-1.5">
                        {index > 0 && <span className="text-muted">›</span>}
                        <Link
                          to={`/admin/t/${row.id}/${segment}`}
                          className="inline-flex min-h-10 items-center rounded-lg px-2.5 hover:bg-surface-2"
                        >
                          {t(key)}
                        </Link>
                      </span>
                    ))}
                    <Link
                      to={`/t/${row.id}`}
                      className="inline-flex min-h-10 items-center rounded-lg px-2.5 text-muted underline"
                    >
                      {t('admin.viewPublic')}
                    </Link>
                    {/*
                      Starting is what makes courts claimable: the referee screen finds
                      them with where('status','==','running'), so before this exists no
                      court can be claimed and nothing can be scored. Offered on anything
                      not already running or closed.
                    */}
                    {row.data.status !== 'running' && row.data.status !== 'completed' && (
                      <button
                        type="button"
                        disabled={starting === row.id}
                        onClick={() => void start(row)}
                        className="inline-flex min-h-10 items-center rounded-lg border border-white bg-brand px-3 font-semibold text-brand-ink disabled:opacity-60"
                      >
                        {starting === row.id ? t('admin.start.busy') : t('admin.start.action')}
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {tournaments.length === 0 && (
        <p className="mt-8 rounded-2xl border border-line bg-surface-2 p-4 text-muted">
          {t('admin.noTournaments')}
        </p>
      )}
    </section>
  );
}
