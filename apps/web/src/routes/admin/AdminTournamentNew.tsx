import { set } from 'firebase/database';
import { addDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Timestamp } from 'firebase/firestore';
import type { CategoryKind, GenderRule, Template } from '@snc/engine';
import { AdminGate } from '../../components/AdminGate.tsx';
import { col, ref } from '../../data/firestore.ts';
import { secret as secretRef } from '../../data/realtime.ts';
import { useT } from '../../i18n/index.tsx';

/**
 * New tournament wizard (P6.4, UI_SPEC.md section 4).
 *
 * One page with ordered sections rather than multi-step navigation. An admin setting up
 * on a phone the evening before an event wants to see everything they have entered, and
 * a wizard that hides earlier answers makes a mistake in step one invisible by step four.
 *
 * The review block at the end states what will be created in plain language, because
 * locking a draw later is the irreversible step and the shape of it is decided here.
 */
/** Six digits from the browser's cryptographic source, never Math.random. */
function randomPin(): string {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return String((values[0] ?? 0) % 1_000_000).padStart(6, '0');
}

/** A category being drafted in the wizard, before the tournament exists. */
interface DraftCategory {
  readonly name: string;
  readonly kind: CategoryKind;
  readonly genderRule: GenderRule;
}

export function AdminTournamentNew() {
  return <AdminGate>{(session) => <Wizard email={session.email} />}</AdminGate>;
}

const slugify = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function Wizard({ email }: { readonly email: string }) {
  const t = useT();
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<readonly { id: string; data: Template }[]>([]);

  /**
   * Entries open now and close the evening before the event.
   *
   * The old default was 18:00 to 21:00 on the day the tournament was created, which
   * meant a host who set an event up in the afternoon found their own registration link
   * saying "not open" — exactly what happened to the owner. Someone creating a
   * tournament almost always wants entries open immediately.
   */
  const localInput = (at: Date) => {
    const local = new Date(at.getTime() - at.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 16);
  };
  const eventDate = new Date();
  eventDate.setDate(eventDate.getDate() + 7);
  const defaultDate = localInput(eventDate).slice(0, 10);
  const [name, setName] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [venue, setVenue] = useState('');
  const [courtCount, setCourtCount] = useState(2);
  const [sides, setSides] = useState('');
  const [opensAt, setOpensAt] = useState(localInput(new Date()));
  const [closesAt, setClosesAt] = useState(`${defaultDate}T12:00`);
  const [templateId, setTemplateId] = useState('');
  const [categories, setCategories] = useState<readonly DraftCategory[]>([
    { name: "Men's Doubles", kind: 'doubles', genderRule: 'men' },
  ]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(
    () =>
      onSnapshot(col.templates(), (snapshot) =>
        setTemplates(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
      ),
    [],
  );

  const template = templates.find((row) => row.id === templateId);
  const courts = Array.from({ length: courtCount }, (_, index) => String(index + 1));
  const named = categories.filter((category) => category.name.trim() !== '');
  // A template is a convenience, not a requirement: a club should be able to run its
  // first tournament without visiting the templates page at all.
  const ready = name.trim() !== '' && venue.trim() !== '' && named.length > 0;

  async function create() {
    if (!ready) return;
    setBusy(true);
    setFailure(null);
    try {
      const created = await addDoc(col.tournaments(), {
        name: name.trim(),
        slug: slugify(name),
        date,
        venue: venue.trim(),
        // Registration opens the tournament; the draw and running statuses come later.
        status: 'registration',
        registrationOpensAt: Timestamp.fromMillis(new Date(opensAt).getTime()),
        registrationClosesAt: Timestamp.fromMillis(new Date(closesAt).getTime()),
        courts,
        sides: sides
          .split(',')
          .map((side) => side.trim())
          .filter((side) => side !== ''),
        footerMessages: [],
        languages: ['en'],
        createdBy: email,
        version: 1,
        updatedAt: serverTimestamp(),
      } as never);

      // Categories are copied, never referenced: editing a template later must never
      // change a tournament that is already running. Stages are left empty on purpose —
      // the format is chosen on the format screen once the entries are known, unless a
      // template supplied one to start from.
      for (const category of named) {
        const fromTemplate = template?.data.categories.find(
          (candidate) => candidate.name === category.name,
        );
        await setDoc(ref.category(created.id, slugify(category.name)), {
          name: category.name.trim(),
          kind: category.kind,
          genderRule: category.genderRule,
          stages: fromTemplate?.stages ?? [],
          status: 'open',
          updatedAt: serverTimestamp(),
        } as never);
      }

      // A PIN per court, created now, in both places it lives.
      //
      // Without this a brand new tournament had no PINs at all, so no referee could
      // claim a court and the control page showed an empty PIN with no way to set one
      // short of rotating each by hand. Found by walking through a clean run.
      //
      // Both places, because the claim rules read the Realtime Database copy while the
      // control page shows the Firestore one. This used to write Firestore only, so the PIN
      // on screen was refused ("wrong PIN") until it was rotated, which writes both.
      for (const courtId of courts) {
        const pin = randomPin();
        await setDoc(ref.courtSecret(created.id, courtId), {
          pin,
          rotatedBy: email,
          rotatedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        } as never);
        try {
          await set(secretRef(created.id, courtId), { pin });
        } catch (error) {
          // Not fatal: the control page repairs a missing copy when an admin opens it.
          console.error(`Could not write court ${courtId}'s PIN to the Realtime Database`, error);
        }
      }

      void navigate(`/admin/t/${created.id}/entries`);
    } catch (error) {
      console.error('Could not create the tournament', error);
      setFailure(t('wizard.failed'));
      setBusy(false);
    }
  }

  const field = 'min-h-12 rounded-lg border border-line bg-surface-2 px-3 w-full';

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-6">
      <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">
        {t('admin.tournamentNew.title')}
      </h1>

      <form
        className="mt-6 flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
            {t('wizard.details')}
          </legend>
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
              <span className="text-sm text-muted">{t('wizard.courts')}</span>
              <input
                type="number"
                min={1}
                max={20}
                value={courtCount}
                onChange={(e) => setCourtCount(Math.max(1, Math.min(20, Number(e.target.value))))}
                className={field}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted">{t('wizard.venue')}</span>
            <input value={venue} onChange={(e) => setVenue(e.target.value)} className={field} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted">{t('wizard.sides')}</span>
            <input
              value={sides}
              onChange={(e) => setSides(e.target.value)}
              placeholder="CSK, S&C"
              className={field}
            />
            <span className="text-sm text-muted">{t('wizard.sidesNote')}</span>
          </label>
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
            {t('wizard.registrationWindow')}
          </legend>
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
          <p className="text-sm text-muted">{t('wizard.windowNote')}</p>
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
            {t('wizard.categories')}
          </legend>
          <p className="text-sm text-muted">{t('wizard.categoriesNote')}</p>

          {categories.map((category, index) => (
            <div
              key={index}
              className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface-2 p-3"
            >
              <input
                value={category.name}
                placeholder={t('wizard.categoryName')}
                aria-label={t('wizard.categoryName')}
                onChange={(event) =>
                  setCategories((previous) =>
                    previous.map((row, position) =>
                      position === index ? { ...row, name: event.target.value } : row,
                    ),
                  )
                }
                className="min-h-12 min-w-40 flex-1 rounded-xl border border-line bg-surface px-3"
              />
              <select
                aria-label={t('wizard.categoryKind')}
                value={category.kind}
                onChange={(event) =>
                  setCategories((previous) =>
                    previous.map((row, position) =>
                      position === index
                        ? { ...row, kind: event.target.value as CategoryKind }
                        : row,
                    ),
                  )
                }
              >
                <option value="doubles">{t('wizard.kindDoubles')}</option>
                <option value="singles">{t('wizard.kindSingles')}</option>
              </select>
              <select
                aria-label={t('wizard.categoryGender')}
                value={category.genderRule}
                onChange={(event) =>
                  setCategories((previous) =>
                    previous.map((row, position) =>
                      position === index
                        ? { ...row, genderRule: event.target.value as GenderRule }
                        : row,
                    ),
                  )
                }
              >
                <option value="men">{t('wizard.genderMen')}</option>
                <option value="women">{t('wizard.genderWomen')}</option>
                <option value="mixed">{t('wizard.genderMixed')}</option>
                <option value="open">{t('wizard.genderAny')}</option>
              </select>
              {categories.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setCategories((previous) =>
                      previous.filter((_, position) => position !== index),
                    )
                  }
                  className="min-h-11 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line"
                >
                  {t('wizard.removeCategory')}
                </button>
              )}
            </div>
          ))}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setCategories((previous): readonly DraftCategory[] => [
                  ...previous,
                  { name: '', kind: 'doubles', genderRule: 'open' },
                ])
              }
              className="min-h-11 rounded-lg border border-line bg-surface-3 px-4 hover:bg-line"
            >
              {t('wizard.addCategory')}
            </button>

            {templates.length > 0 && (
              <select
                aria-label={t('wizard.template')}
                value={templateId}
                onChange={(event) => {
                  setTemplateId(event.target.value);
                  const picked = templates.find((row) => row.id === event.target.value);
                  if (picked !== undefined) {
                    setCategories(
                      picked.data.categories.map((category) => ({
                        name: category.name,
                        kind: category.kind,
                        genderRule: category.genderRule,
                      })),
                    );
                  }
                }}
                className="max-w-xs"
              >
                <option value="">{t('wizard.chooseTemplate')}</option>
                {templates.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.data.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </fieldset>

        {template !== undefined && (
          <section className="rounded-2xl border border-line bg-surface-2 p-4">
            <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
              {t('wizard.review')}
            </h2>
            <ul className="mt-2 flex flex-col gap-1 text-sm">
              <li>{t('wizard.reviewCourts', { count: courts.length })}</li>
              {template.data.categories.map((category) => {
                const groups = category.stages.find((stage) => stage.type === 'groups');
                const knockout = category.stages.find((stage) => stage.type === 'knockout');
                return (
                  <li key={category.name}>
                    <strong>{category.name}</strong>:{' '}
                    {groups !== undefined && 'groupCount' in groups && groups.groupCount !== null
                      ? t('wizard.reviewGroups', {
                          groups: groups.groupCount,
                          perGroup: groups.qualify.perGroup,
                        })
                      : t('wizard.reviewNoGroups')}
                    {knockout !== undefined ? `, ${t('wizard.reviewKnockout')}` : ''}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {failure !== null && (
          <p role="alert" className="rounded-lg border border-red-500/50 bg-danger/15 p-3">
            {failure}
          </p>
        )}

        <button
          type="submit"
          disabled={!ready || busy}
          className="min-h-tap rounded-lg bg-surface-2 font-semibold disabled:opacity-40"
        >
          {busy ? t('wizard.creating') : t('wizard.create')}
        </button>
      </form>
    </section>
  );
}
