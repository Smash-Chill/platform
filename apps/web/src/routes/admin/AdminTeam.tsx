import { onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { set } from 'firebase/database';
import { useEffect, useState } from 'react';
import { OWNER_EMAILS, adminId, type Admin } from '@snc/engine';
import { AdminGate } from '../../components/AdminGate.tsx';
import { col, ref } from '../../data/firestore.ts';
import { adminMirror } from '../../data/realtime.ts';
import { useT } from '../../i18n/index.tsx';

interface Row {
  readonly id: string;
  readonly data: Admin;
}

/** Team page (P6.2, UI_SPEC.md section 4). Owners only (D-09). */
export function AdminTeam() {
  return <AdminGate ownerOnly>{(session) => <Team ownerEmail={session.email} />}</AdminGate>;
}

function Team({ ownerEmail }: { readonly ownerEmail: string }) {
  const t = useT();
  const [admins, setAdmins] = useState<readonly Row[]>([]);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(
    () =>
      onSnapshot(col.admins(), (snapshot) =>
        setAdmins(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
      ),
    [],
  );

  /**
   * Adding an admin writes the Firestore record *and* the Realtime Database mirror.
   * The mirror is what the Realtime Database rules read (SECURITY.md section 6), so an
   * admin who exists in only one of the two can read match data but not write a live
   * score — a confusing half-working state.
   */
  async function save(targetEmail: string, targetName: string, active: boolean) {
    const id = adminId(targetEmail);
    setBusy(true);
    setFailure(null);
    try {
      const existing = admins.find((row) => row.id === id);
      if (existing === undefined) {
        await setDoc(ref.admin(id), {
          email: id,
          name: targetName.trim(),
          active,
          addedBy: ownerEmail,
          addedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        } as never);
      } else {
        await updateDoc(ref.admin(id), {
          name: targetName.trim() === '' ? existing.data.name : targetName.trim(),
          active,
          updatedAt: serverTimestamp(),
        } as never);
      }

      // true to grant, null to revoke: the rules only check for a true value.
      await set(adminMirror(id), active ? true : null);
      setEmail('');
      setName('');
    } catch (error) {
      console.error('Could not save the admin', error);
      setFailure(t('team.saveFailed'));
    } finally {
      setBusy(false);
    }
  }

  const valid = email.includes('@') && name.trim() !== '';

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-6">
      <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">
        {t('admin.team.title')}
      </h1>
      <p className="mt-2 text-muted">{t('team.intro')}</p>

      <h2 className="mt-7 text-sm font-semibold uppercase tracking-[0.12em] text-muted">
        {t('team.owners')}
      </h2>
      <ul className="mt-2 flex flex-col gap-1">
        {OWNER_EMAILS.map((owner) => (
          <li key={owner} className="rounded-lg border border-line px-4 py-2">
            <span className="font-medium">{owner}</span>
            <span className="ml-2 text-sm text-muted">{t('team.inRules')}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-muted">{t('team.ownersNote')}</p>

      <h2 className="mt-8 text-sm font-semibold uppercase tracking-[0.12em] text-muted">
        {t('team.admins')}
      </h2>
      <ul className="mt-2 flex flex-col gap-2">
        {admins.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-line px-4 py-3"
          >
            <span className="font-medium">{row.data.name}</span>
            <span className="text-sm text-muted">{row.data.email}</span>
            {!row.data.active && (
              <span className="rounded bg-surface-2 px-2 text-xs uppercase">
                {t('team.inactive')}
              </span>
            )}
            <span className="ml-auto text-sm text-muted">
              {t('team.addedBy', { by: row.data.addedBy })}
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void save(row.data.email, row.data.name, !row.data.active)}
              className="min-h-10 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line text-sm"
            >
              {row.data.active ? t('team.deactivate') : t('team.reactivate')}
            </button>
          </li>
        ))}
        {admins.length === 0 && <li className="text-muted">{t('team.noAdmins')}</li>}
      </ul>

      <h2 className="mt-8 text-sm font-semibold uppercase tracking-[0.12em] text-muted">
        {t('team.addAdmin')}
      </h2>
      <form
        className="mt-3 flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save(email, name, true);
        }}
      >
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t('team.namePlaceholder')}
          className="min-h-12 rounded-lg border border-line bg-surface-2 px-3"
        />
        <input
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder={t('team.emailPlaceholder')}
          inputMode="email"
          autoComplete="off"
          className="min-h-12 rounded-lg border border-line bg-surface-2 px-3"
        />
        <p className="text-sm text-muted">{t('team.emailNote')}</p>
        <button
          type="submit"
          disabled={!valid || busy}
          className="min-h-tap rounded-lg bg-surface-2 font-semibold disabled:opacity-40"
        >
          {busy ? t('team.saving') : t('team.add')}
        </button>
        {failure !== null && (
          <p role="alert" className="rounded-lg border border-red-500/50 bg-danger/15 p-3">
            {failure}
          </p>
        )}
      </form>
    </section>
  );
}
