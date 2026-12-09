import { onSnapshot } from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Tournament } from '@snc/engine';
import { AdminGate } from '../../components/AdminGate.tsx';
import {
  TournamentChangedError,
  deleteTournament,
  editTournament,
} from '../../data/control.ts';
import { ref } from '../../data/firestore.ts';
import { useT } from '../../i18n/index.tsx';

/**
 * Edit a tournament's setup, and, for owners, delete one that never started.
 *
 * Name, date, venue, registration window, sides and footer messages can change. The slug
 * and the courts cannot, and the screen says so rather than hiding the fields: links and
 * QR codes already printed point at the slug, and every PIN, claim and scheduled match is
 * keyed by court ID (see editTournament).
 */
export function AdminTournamentEdit() {
  return (
    <AdminGate>{(session) => <Editor email={session.email} isOwner={session.role === 'owner'} />}</AdminGate>
  );
}

/** A `datetime-local` input wants local wall-clock time, not UTC. */
const toLocalInput = (millis: number): string => {
  const at = new Date(millis);
  return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const splitList = (value: string): string[] =>
  value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter((item) => item !== '');

const field = 'min-h-12 rounded-lg border border-line bg-surface-2 px-3 w-full';

function Editor({ email, isOwner }: { readonly email: string; readonly isOwner: boolean }) {
  const t = useT();
  const navigate = useNavigate();
  const { tid = '' } = useParams();

  const [tournament, setTournament] = useState<Tournament | null | undefined>(undefined);
  const [name, setName] = useState('');
  const [date, setDate] = useState('');
  const [venue, setVenue] = useState('');
  const [opensAt, setOpensAt] = useState('');
  const [closesAt, setClosesAt] = useState('');
  const [sides, setSides] = useState('');
  const [footer, setFooter] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [typedName, setTypedName] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteFailure, setDeleteFailure] = useState<string | null>(null);

  // The form is filled from the document once. Re-filling on every snapshot would discard
  // what the admin is typing the moment anyone else saved anything.
  const filled = useRef(false);

  useEffect(() => {
    if (tid === '') return;
    return onSnapshot(ref.tournament(tid), (snapshot) => {
      const data = snapshot.data() ?? null;
      setTournament(data);
      if (data !== null && !filled.current) {
        filled.current = true;
        setName(data.name);
        setDate(data.date);
        setVenue(data.venue);
        setOpensAt(toLocalInput(data.registrationOpensAt));
        setClosesAt(toLocalInput(data.registrationClosesAt));
        setSides(data.sides.join(', '));
        setFooter(data.footerMessages.join('\n'));
      }
    });
  }, [tid]);

  if (tournament === undefined) {
    return (
      <section className="mx-auto w-full max-w-xl px-4 py-10">
        <p className="text-muted">{t('admin.checking')}</p>
      </section>
    );
  }
  if (tournament === null) {
    return (
      <section className="mx-auto w-full max-w-xl px-4 py-10">
        <p className="rounded-2xl border border-line bg-surface-2 p-4">{t('admin.edit.missing')}</p>
        <Link to="/admin" className="mt-4 inline-block underline">
          {t('admin.edit.back')}
        </Link>
      </section>
    );
  }

  const completed = tournament.status === 'completed';
  const opens = new Date(opensAt).getTime();
  const closes = new Date(closesAt).getTime();
  const windowValid = Number.isFinite(opens) && Number.isFinite(closes) && closes > opens;
  const ready = name.trim() !== '' && venue.trim() !== '' && date !== '' && windowValid;

  async function save() {
    if (!ready || tournament === null || tournament === undefined) return;
    setBusy(true);
    setSaved(false);
    setFailure(null);
    try {
      await editTournament({
        tournamentId: tid,
        adminEmail: email,
        expectedVersion: tournament.version,
        setup: {
          name: name.trim(),
          date,
          venue: venue.trim(),
          registrationOpensAt: opens,
          registrationClosesAt: closes,
          sides: splitList(sides),
          footerMessages: splitList(footer),
        },
      });
      setSaved(true);
    } catch (error) {
      console.error('Could not save the tournament setup', error);
      setFailure(error instanceof TournamentChangedError ? t('admin.edit.conflict') : t('admin.edit.failed'));
    } finally {
      setBusy(false);
    }
  }

  // Owners only here, and never for a tournament that has started. The rules would let an
  // owner delete a running one, so the refusal is repeated in deleteTournament itself.
  const mayDelete = isOwner && tournament.status !== 'running' && !completed;
  const nameMatches = typedName.trim() === tournament.name;

  async function remove() {
    if (!mayDelete || !nameMatches || tournament === null || tournament === undefined) return;
    setDeleting(true);
    setDeleteFailure(null);
    try {
      await deleteTournament({
        tournamentId: tid,
        adminEmail: email,
        status: tournament.status,
        courts: tournament.courts,
      });
      void navigate('/admin');
    } catch (error) {
      console.error('Could not delete the tournament', error);
      setDeleteFailure(t('admin.delete.failed'));
      setDeleting(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-6">
      <Link to="/admin" className="text-sm text-muted underline">
        {t('admin.edit.back')}
      </Link>
      <h1 className="mt-2 text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">
        {t('admin.edit.title')}
      </h1>

      {completed && (
        <p className="mt-4 rounded-2xl border border-line bg-surface-2 p-4">{t('admin.edit.completed')}</p>
      )}

      <form
        className="mt-5 flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={completed} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted">{t('wizard.name')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className={field} />
          </label>
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-1 flex-col gap-1">
              <span className="text-sm text-muted">{t('wizard.date')}</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
            </label>
            <label className="flex flex-1 flex-col gap-1">
              <span className="text-sm text-muted">{t('wizard.venue')}</span>
              <input value={venue} onChange={(e) => setVenue(e.target.value)} className={field} />
            </label>
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-1 flex-col gap-1">
              <span className="text-sm text-muted">{t('wizard.opens')}</span>
              <input
                type="datetime-local"
                value={opensAt}
                onChange={(e) => setOpensAt(e.target.value)}
                className={field}
              />
            </label>
            <label className="flex flex-1 flex-col gap-1">
              <span className="text-sm text-muted">{t('wizard.closes')}</span>
              <input
                type="datetime-local"
                value={closesAt}
                onChange={(e) => setClosesAt(e.target.value)}
                className={field}
              />
            </label>
          </div>
          {!windowValid && <p className="text-sm text-amber-500">{t('admin.edit.windowInvalid')}</p>}
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted">{t('wizard.sides')}</span>
            <input value={sides} onChange={(e) => setSides(e.target.value)} className={field} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted">{t('admin.edit.footer')}</span>
            <textarea
              value={footer}
              onChange={(e) => setFooter(e.target.value)}
              rows={3}
              className={`${field} py-2`}
            />
            <span className="text-sm text-muted">{t('admin.edit.footerNote')}</span>
          </label>
        </fieldset>

        <p className="text-sm text-muted">
          {t('admin.edit.fixed', { courts: tournament.courts.join(', '), slug: tournament.slug })}
        </p>

        {failure !== null && (
          <p role="alert" className="rounded-2xl border border-line bg-surface-2 p-4">
            {failure}
          </p>
        )}
        {saved && failure === null && (
          <p role="status" className="rounded-2xl border border-line bg-surface-2 p-4">
            {t('admin.edit.saved')}
          </p>
        )}

        <button
          type="submit"
          disabled={!ready || busy || completed}
          className="min-h-12 rounded-lg border border-white bg-brand px-4 font-semibold text-brand-ink disabled:opacity-60"
        >
          {busy ? t('admin.edit.saving') : t('admin.edit.save')}
        </button>
      </form>

      {isOwner && (
        <section className="mt-10 rounded-2xl border border-red-500/50 p-4">
          <h2 className="font-semibold">{t('admin.delete.title')}</h2>
          {mayDelete ? (
            <>
              <p className="mt-2 text-sm text-muted">{t('admin.delete.explain')}</p>
              <label className="mt-3 flex flex-col gap-1">
                <span className="text-sm text-muted">{t('admin.delete.type', { name: tournament.name })}</span>
                <input value={typedName} onChange={(e) => setTypedName(e.target.value)} className={field} />
              </label>
              {deleteFailure !== null && (
                <p role="alert" className="mt-3 rounded-2xl border border-line bg-surface-2 p-3">
                  {deleteFailure}
                </p>
              )}
              <button
                type="button"
                disabled={!nameMatches || deleting}
                onClick={() => void remove()}
                className="mt-3 min-h-12 rounded-lg border border-red-500 px-4 font-semibold text-red-500 disabled:opacity-40"
              >
                {deleting ? t('admin.delete.busy') : t('admin.delete.action')}
              </button>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">{t('admin.delete.refused')}</p>
          )}
        </section>
      )}
    </section>
  );
}
