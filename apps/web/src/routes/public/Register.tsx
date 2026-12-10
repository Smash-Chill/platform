import { addDoc, serverTimestamp } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { normalizePhone, type Category, type Gender, type Level } from '@snc/engine';
import { ButtonLink, Card, Logo } from '../../components/ui.tsx';
import { col } from '../../data/firestore.ts';
import { useNow } from '../../hooks/useNow.ts';
import { usePublicTournament } from '../../hooks/usePublicTournament.ts';
import { useT } from '../../i18n/index.tsx';

interface PlayerForm {
  name: string;
  phone: string;
  gender: Gender;
  level: Level;
}

const emptyPlayer = (): PlayerForm => ({ name: '', phone: '', gender: 'M', level: 'C' });

/**
 * Registration form (P6.5, UI_SPEC.md section 1, FR-REG).
 *
 * The rules decide whether a submission is accepted: the window is checked against the
 * tournament document and the server clock, and every admin-owned field must arrive at
 * its empty value (SECURITY.md section 5). This form's job is to make a valid submission
 * easy and an invalid one impossible to send, not to be the gate.
 *
 * App Check is not initialized yet: enforcement stays off until the reCAPTCHA Enterprise
 * key exists (D-17, P0.4). When it is added, it belongs here and in the console — the
 * form is the one public write in the whole app.
 *
 * The confirmation deliberately echoes nothing back. A shared phone at a venue should not
 * leave somebody's number on screen (non-negotiable 8).
 */
export function Register() {
  const t = useT();
  const { tid = '' } = useParams();
  const data = usePublicTournament(tid);

  const [categoryId, setCategoryId] = useState('');
  const [players, setPlayers] = useState<PlayerForm[]>([emptyPlayer()]);
  const [needsPartner, setNeedsPartner] = useState(false);
  const [side, setSide] = useState('');
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // The form is long, so by the time someone presses Submit they are at the bottom of the
  // page. The confirmation replaces the form and is short, so without this it appeared
  // with the visitor scrolled past it, looking like a blank page.
  useEffect(() => {
    if (done) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [done]);

  const category: Category | undefined = data.categories.find((row) => row.id === categoryId)?.data;
  const doubles = category?.kind === 'doubles';
  // Ticking state, so a form left open past the closing time switches to closed.
  const now = useNow();
  const open =
    data.tournament !== null &&
    data.tournament.status === 'registration' &&
    now >= data.tournament.registrationOpensAt &&
    now <= data.tournament.registrationClosesAt;

  /** Early, over, or the tournament is simply not taking entries at all. */
  const closedReason: 'early' | 'over' | 'notTakingEntries' =
    data.tournament === null || data.tournament.status !== 'registration'
      ? 'notTakingEntries'
      : now < data.tournament.registrationOpensAt
        ? 'early'
        : 'over';

  const whenText = (at: number) =>
    new Date(at).toLocaleString(undefined, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });

  /** Mirrors the rules, plus the category rules the rules cannot check. */
  function problem(): string | null {
    if (category === undefined) return t('register.chooseCategory');
    const needed = doubles && !needsPartner ? 2 : 1;
    const active = players.slice(0, needed);
    if (active.some((player) => player.name.trim() === '')) return t('register.nameRequired');
    if (active.some((player) => !/^\+?[0-9]{10,13}$/.test(player.phone.replace(/\D/g, ''))))
      return t('register.phoneInvalid');
    if (category.genderRule === 'mixed' && needed === 2) {
      const genders = active.map((player) => player.gender);
      if (!(genders.includes('M') && genders.includes('F'))) return t('register.mixedRule');
    }
    if (category.genderRule === 'men' && active.some((player) => player.gender !== 'M'))
      return t('register.menOnly');
    if (category.genderRule === 'women' && active.some((player) => player.gender !== 'F'))
      return t('register.womenOnly');
    if ((data.tournament?.sides ?? []).length > 0 && side === '') return t('register.sideRequired');
    if (note.length > 200) return t('register.noteTooLong');
    if (!consent) return t('register.consentRequired');
    return null;
  }

  async function submit() {
    const found = problem();
    if (found !== null) {
      setFailure(found);
      return;
    }
    setBusy(true);
    setFailure(null);
    const needed = doubles && !needsPartner ? 2 : 1;
    try {
      await addDoc(col.registrations(tid), {
        categoryId,
        players: players.slice(0, needed).map((player) => ({
          name: player.name.trim(),
          phone: normalizePhone(player.phone),
          gender: player.gender,
          level: player.level,
        })),
        needsPartner: doubles && needsPartner,
        ...(side === '' ? {} : { side }),
        ...(note.trim() === '' ? {} : { note: note.trim() }),
        consent: true,
        status: 'pending',
        feePaid: false,
        feeReference: '',
        matchedPlayerIds: [],
        reviewedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      } as never);
      setDone(true);
    } catch (error) {
      console.error('Registration failed', error);
      setFailure(t('register.failed'));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section className="tournament-board mx-auto w-full max-w-xl px-4 py-10">
        <h1 className="text-[clamp(1.4rem,4.5vw,2rem)] font-semibold">{t('register.doneTitle')}</h1>
        <p className="mt-3">{t('register.done')}</p>
      </section>
    );
  }

  if (data.tournament !== null && !open) {
    return (
      <section className="tournament-board mx-auto w-full max-w-xl px-4 py-10">
        <Card className="text-center">
          <p className="text-4xl" aria-hidden="true">
            {closedReason === 'early' ? '📅' : '🔒'}
          </p>
          <h1 className="mt-3 text-[clamp(1.4rem,4.5vw,2rem)] font-bold tracking-tight">
            {closedReason === 'early'
              ? t('register.notYetTitle')
              : closedReason === 'over'
                ? t('register.closedTitle')
                : t('register.noEntriesTitle')}
          </h1>
          <p className="mt-3 text-muted">
            {closedReason === 'early'
              ? t('register.opensAt', {
                  when: whenText(data.tournament.registrationOpensAt),
                })
              : closedReason === 'over'
                ? t('register.closedAt', {
                    when: whenText(data.tournament.registrationClosesAt),
                  })
                : t('register.closed')}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <ButtonLink to={`/t/${tid}`} variant="primary">
              {t('register.backToTournament')}
            </ButtonLink>
            <ButtonLink to={`/t/${tid}/fixtures`} variant="secondary">
              {t('home.fixtures')}
            </ButtonLink>
          </div>
        </Card>
      </section>
    );
  }

  const field = 'min-h-12 w-full rounded-lg border border-line bg-surface-2 px-3';
  const needed = doubles && !needsPartner ? 2 : 1;

  return (
    <section className="tournament-board mx-auto w-full max-w-xl px-4 py-6">
      <header className="rounded-2xl border-b-4 border-b-brand bg-surface-2 p-5">
        <div className="flex items-center gap-3">
          <Logo size={44} />
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-wide text-brand uppercase">
              {t('public.register.title')}
            </p>
            <h1 className="truncate text-[clamp(1.3rem,4.5vw,1.9rem)] font-bold tracking-tight">
              {data.tournament?.name ?? ''}
            </h1>
          </div>
        </div>
        <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <div>
            <dt className="text-muted">{t('register.playsOn')}</dt>
            <dd className="font-medium">{data.tournament?.date ?? ''}</dd>
          </div>
          <div>
            <dt className="text-muted">{t('register.venue')}</dt>
            <dd className="font-medium">{data.tournament?.venue ?? ''}</dd>
          </div>
          <div>
            <dt className="text-muted">{t('register.entriesClose')}</dt>
            <dd className="font-medium">
              {data.tournament === null
                ? ''
                : whenText(data.tournament.registrationClosesAt)}
            </dd>
          </div>
        </dl>
      </header>

      <form
        className="mt-6 flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">{t('register.category')}</span>
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={field}>
            <option value="">{t('register.chooseCategory')}</option>
            {data.categories
              .filter((row) => row.data.status === 'open')
              .map((row) => (
                <option key={row.id} value={row.id}>
                  {row.data.name}
                </option>
              ))}
          </select>
        </label>

        {doubles && (
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={needsPartner}
              onChange={(e) => setNeedsPartner(e.target.checked)}
              className="size-5 accent-brand"
            />
            <span>{t('register.needPartner')}</span>
          </label>
        )}

        {players.slice(0, needed).map((player, index) => (
          <fieldset key={index} className="flex flex-col gap-3">
            <legend className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
              {needed === 1 ? t('register.yourDetails') : t('register.playerN', { n: index + 1 })}
            </legend>
            <input
              value={player.name}
              onChange={(e) =>
                setPlayers((list) =>
                  list.map((row, i) => (i === index ? { ...row, name: e.target.value } : row)),
                )
              }
              placeholder={t('register.name')}
              autoComplete="name"
              enterKeyHint="next"
              className={field}
            />
            <input
              value={player.phone}
              onChange={(e) =>
                setPlayers((list) =>
                  list.map((row, i) => (i === index ? { ...row, phone: e.target.value } : row)),
                )
              }
              placeholder={t('register.phone')}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              enterKeyHint="next"
              className={field}
            />
            <div className="flex gap-3">
              <select
                value={player.gender}
                onChange={(e) =>
                  setPlayers((list) =>
                    list.map((row, i) =>
                      i === index ? { ...row, gender: e.target.value as Gender } : row,
                    ),
                  )
                }
                className={field}
              >
                <option value="M">{t('register.male')}</option>
                <option value="F">{t('register.female')}</option>
                <option value="X">{t('register.genderX')}</option>
              </select>
              <select
                value={player.level}
                onChange={(e) =>
                  setPlayers((list) =>
                    list.map((row, i) =>
                      i === index ? { ...row, level: e.target.value as Level } : row,
                    ),
                  )
                }
                className={field}
              >
                {(['A', 'B', 'C', 'D'] as const).map((level) => (
                  <option key={level} value={level}>
                    {t(`register.level${level}`)}
                  </option>
                ))}
              </select>
            </div>
            {index === 0 && players.length < 2 && (
              <button
                type="button"
                onClick={() => setPlayers((list) => [...list, emptyPlayer()])}
                className="hidden"
                aria-hidden
              />
            )}
          </fieldset>
        ))}

        {needed === 2 && players.length < 2 && (
          <button
            type="button"
            onClick={() => setPlayers((list) => [...list, emptyPlayer()])}
            className="min-h-12 rounded-lg border border-line bg-surface font-semibold hover:border-brand"
          >
            {t('register.addPartner')}
          </button>
        )}

        {(data.tournament?.sides ?? []).length > 0 && (
          <label className="flex flex-col gap-1">
            <span className="text-sm text-muted">{t('register.side')}</span>
            <select value={side} onChange={(e) => setSide(e.target.value)} className={field}>
              <option value="">{t('register.chooseSide')}</option>
              {(data.tournament?.sides ?? []).map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">{t('register.note')}</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 200))}
            rows={2}
            className="w-full rounded-lg border border-line bg-surface-2 p-3"
          />
          <span className="text-sm text-muted">{t('register.noteCount', { n: 200 - note.length })}</span>
        </label>

        <section className="rounded-2xl bg-surface-2 p-4 text-sm">
          <h2 className="font-semibold">{t('register.privacyTitle')}</h2>
          <p className="mt-2">{t('register.privacy')}</p>
          <label className="mt-3 flex items-start gap-3">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 size-5 accent-brand"
            />
            <span>{t('register.consent')}</span>
          </label>
        </section>

        {failure !== null && (
          <p role="alert" className="rounded-lg border border-red-500/50 bg-danger/15 p-3">
            {failure}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="min-h-tap rounded-lg bg-brand text-lg font-bold text-brand-ink hover:bg-brand/90 disabled:opacity-40"
        >
          {busy ? t('register.submitting') : t('register.submit')}
        </button>
      </form>
    </section>
  );
}
