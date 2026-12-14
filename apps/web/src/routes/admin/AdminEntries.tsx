import {
  addDoc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import {
  normalizePhone,
  type Category,
  type Entry,
  type Player,
  type Registration,
  type RegistrationStatus,
} from '@snc/engine';
import { AdminGate } from '../../components/AdminGate.tsx';
import { col, ref } from '../../data/firestore.ts';
import { useT } from '../../i18n/index.tsx';
import { useDialogs } from '../../components/Dialogs.tsx';

interface Row<T> {
  readonly id: string;
  readonly data: T;
}

/**
 * Entries review (P6.6, UI_SPEC.md section 4).
 *
 * The important mechanic is phone matching: a registration carries a phone number, and
 * the admin-only phone index maps a normalized number to an existing player (D-10). That
 * is how a regular keeps one player record, and their rating, across seasons instead of
 * accumulating duplicates.
 *
 * Approving creates the player records if needed and then the entry. Entries are what the
 * draw works from; registrations are the paperwork behind them.
 */
export function AdminEntries() {
  return <AdminGate>{(session) => <Entries email={session.email} />}</AdminGate>;
}

function Entries({ email }: { readonly email: string }) {
  const t = useT();
  const { prompt: askText } = useDialogs();
  const { tid = '' } = useParams();
  const [registrations, setRegistrations] = useState<readonly Row<Registration>[]>([]);
  const [entries, setEntries] = useState<readonly Row<Entry>[]>([]);
  const [categories, setCategories] = useState<readonly Row<Category>[]>([]);
  const [matches, setMatches] = useState<Readonly<Record<string, string | null>>>({});
  const [filter, setFilter] = useState<RegistrationStatus | 'all'>('pending');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (tid === '') return;
    return onSnapshot(query(col.registrations(tid), orderBy('createdAt')), (snapshot) =>
      setRegistrations(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
    );
  }, [tid]);

  useEffect(() => {
    if (tid === '') return;
    return onSnapshot(col.entries(tid), (snapshot) =>
      setEntries(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
    );
  }, [tid]);

  useEffect(() => {
    if (tid === '') return;
    return onSnapshot(col.categories(tid), (snapshot) =>
      setCategories(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
    );
  }, [tid]);

  /**
   * Look up each submitted phone in the admin-only index, one read per number.
   *
   * The set of numbers already looked up is held in a ref rather than in the state this
   * writes to: depending on its own output would re-run the effect after every result.
   */
  const looked = useRef(new Set<string>());
  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const registration of registrations) {
        for (const player of registration.data.players) {
          const key = normalizePhone(player.phone);
          if (looked.current.has(key)) continue;
          looked.current.add(key);
          try {
            const snapshot = await getDoc(ref.playerPhone(key));
            if (cancelled) return;
            setMatches((current) => ({
              ...current,
              [key]: snapshot.exists() ? (snapshot.data()?.playerId ?? null) : null,
            }));
          } catch {
            // Not found, or no permission. Either way, treat as a new player.
            if (!cancelled) setMatches((current) => ({ ...current, [key]: null }));
          }
        }
      }
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [registrations]);

  const [players, setPlayers] = useState<Readonly<Record<string, Player>>>({});
  useEffect(
    () =>
      onSnapshot(col.players(), (snapshot) => {
        const next: Record<string, Player> = {};
        for (const doc of snapshot.docs) next[doc.id] = doc.data();
        setPlayers(next);
      }),
    [],
  );

  /** Creates a player and their private record, returning the new ID. */
  async function createPlayer(player: Registration['players'][number]): Promise<string> {
    const created = await addDoc(col.players(), {
      displayName: player.name,
      gender: player.gender,
      level: player.level,
      // Starting rating by level (ENGINE.md section 4); recalculated when events close.
      rating: { A: 1600, B: 1400, C: 1200, D: 1000 }[player.level],
      ratingMatches: 0,
      publicProfile: true,
      stats: { played: 0, won: 0, titles: 0, tournaments: 0 },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    } as never);

    const phone = normalizePhone(player.phone);
    // Private data in its own admin-only collection, and the index so the next
    // registration finds this player instead of making a second record.
    await setDoc(ref.playerPrivate(created.id), {
      phone,
      consentAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    } as never);
    await setDoc(ref.playerPhone(phone), {
      playerId: created.id,
      updatedAt: serverTimestamp(),
    } as never);
    return created.id;
  }

  /**
   * Players a registration refers to, creating records for anyone new.
   *
   * The submitted name comes back alongside the ID. A player created a moment ago has
   * not reached the players snapshot yet, and building the entry name from that map
   * alone saved entries with a blank name — found by pairing two new people.
   */
  async function playersOf(row: Row<Registration>): Promise<{ id: string; name: string }[]> {
    const found: { id: string; name: string }[] = [];
    for (const player of row.data.players) {
      const key = normalizePhone(player.phone);
      found.push({ id: matches[key] ?? (await createPlayer(player)), name: player.name });
    }
    return found;
  }

  /** Does this category need two people in an entry? */
  function isDoubles(categoryId: string): boolean {
    return categories.find((row) => row.id === categoryId)?.data.kind === 'doubles';
  }

  /**
   * Build one entry from a list of players, and return its ID.
   *
   * Strength is averaged and snapshotted now, because the draw uses it and it must not
   * drift if a rating changes later.
   */
  async function createEntry(
    categoryId: string,
    people: readonly { id: string; name: string }[],
    side?: string,
  ) {
    const playerIds = people.map((person) => person.id);
    // Prefer the stored player name, falling back to the name as submitted.
    const names = people.map((person) => players[person.id]?.displayName ?? person.name);
    const strengths = playerIds.map((id) => players[id]?.rating ?? 1200);
    const created = await addDoc(col.entries(tid), {
      categoryId,
      playerIds,
      displayName: names.filter((name) => name !== '').join(' & '),
      ...(side === undefined ? {} : { side }),
      strength: strengths.reduce((sum, value) => sum + value, 0) / strengths.length,
      status: 'active',
      updatedAt: serverTimestamp(),
    } as never);
    return created.id;
  }

  /**
   * Pair two people who each registered alone, into one entry.
   *
   * UI_SPEC.md section 4 asks for this and it was missing: approving a solo registration
   * for a doubles category used to create a one-player "pair", which the draw would then
   * treat as a team. Now such a registration is approved and left waiting, and this is
   * what completes it.
   */
  async function pair(first: Row<Registration>, second: Row<Registration>) {
    setBusy(first.id);
    try {
      const people = [...(await playersOf(first)), ...(await playersOf(second))];
      const entryId = await createEntry(
        first.data.categoryId,
        people,
        first.data.side ?? second.data.side,
      );
      const playerIds = people.map((person) => person.id);
      for (const row of [first, second]) {
        await updateDoc(ref.registration(tid, row.id), {
          status: 'approved',
          entryId,
          matchedPlayerIds: playerIds,
          reviewedBy: email,
          updatedAt: serverTimestamp(),
        } as never);
      }
    } catch (error) {
      console.error('Could not pair', error);
    } finally {
      setBusy(null);
    }
  }

  async function approve(row: Row<Registration>) {
    setBusy(row.id);
    try {
      const people = await playersOf(row);
      const playerIds = people.map((person) => person.id);

      // One person in a doubles category is approved but has no entry yet: there is no
      // pair. They appear under "Waiting for a partner" until an admin pairs them.
      if (isDoubles(row.data.categoryId) && people.length < 2) {
        await updateDoc(ref.registration(tid, row.id), {
          status: 'approved',
          matchedPlayerIds: playerIds,
          reviewedBy: email,
          updatedAt: serverTimestamp(),
        } as never);
        return;
      }

      const entryId = await createEntry(row.data.categoryId, people, row.data.side);

      await updateDoc(ref.registration(tid, row.id), {
        status: 'approved',
        entryId,
        matchedPlayerIds: playerIds,
        reviewedBy: email,
        updatedAt: serverTimestamp(),
      } as never);
    } catch (error) {
      console.error('Could not approve', error);
    } finally {
      setBusy(null);
    }
  }

  /**
   * Approved, in a doubles category, and not yet part of an entry.
   *
   * These are the people who registered alone and said they needed a partner. They are
   * not in the draw until two of them are paired.
   */
  const waitingForPartner = registrations.filter(
    (row) =>
      row.data.status === 'approved' &&
      row.data.entryId === undefined &&
      isDoubles(row.data.categoryId) &&
      row.data.players.length < 2,
  );

  async function setStatus(row: Row<Registration>, status: RegistrationStatus) {
    setBusy(row.id);
    try {
      await updateDoc(ref.registration(tid, row.id), {
        status,
        reviewedBy: email,
        updatedAt: serverTimestamp(),
      } as never);
    } finally {
      setBusy(null);
    }
  }

  async function markPaid(row: Row<Registration>, reference: string) {
    await updateDoc(ref.registration(tid, row.id), {
      feePaid: true,
      feeReference: reference,
      reviewedBy: email,
      updatedAt: serverTimestamp(),
    } as never);
  }

  const shown = registrations.filter(
    (row) => filter === 'all' || row.data.status === filter,
  );

  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-6">
      <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">
        {t('admin.entries.title')}
      </h1>
      <p className="mt-1 text-muted">
        {t('entries.summary', { entries: entries.length, registrations: registrations.length })}
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        {(['pending', 'approved', 'waitlist', 'rejected', 'all'] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setFilter(option)}
            aria-pressed={filter === option}
            className={`min-h-11 rounded-full border px-4 text-sm font-medium ${
              filter === option ? 'border-brand bg-brand/15 text-brand' : 'border-line'
            }`}
          >
            {t(`entries.filter.${option}`)}
          </button>
        ))}
      </div>

      <ul className="mt-5 flex flex-col gap-3">
        {shown.map((row) => {
          const category = row.data.categoryId;
          return (
            <li key={row.id} className="rounded-2xl border border-line bg-surface-2 p-4">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-medium">
                  {row.data.players.map((player) => player.name).join(' & ')}
                </span>
                <span className="text-sm text-muted">{category}</span>
                {row.data.needsPartner && (
                  <span className="rounded bg-amber-500/20 px-2 text-xs uppercase">
                    {t('entries.needsPartner')}
                  </span>
                )}
                <span className="ml-auto text-sm text-muted">
                  {t(`entries.filter.${row.data.status}`)}
                </span>
              </div>

              {/* Phone matching: the whole reason a regular keeps one record (D-10). */}
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {row.data.players.map((player, index) => {
                  const key = normalizePhone(player.phone);
                  const matchedId = matches[key];
                  const matched =
                    matchedId === undefined || matchedId === null
                      ? null
                      : (players[matchedId] ?? null);
                  return (
                    <li key={index} className="opacity-80">
                      {player.name} · {player.gender} · {player.level} ·{' '}
                      {matched !== null
                        ? t('entries.matched', {
                            name: matched.displayName,
                            count: matched.stats.tournaments,
                          })
                        : t('entries.newPlayer')}
                    </li>
                  );
                })}
              </ul>

              {row.data.note !== undefined && (
                <p className="mt-2 text-sm italic text-muted">{row.data.note}</p>
              )}

              <div className="mt-3 flex flex-wrap gap-3 text-sm">
                {row.data.status !== 'approved' && (
                  <button
                    type="button"
                    disabled={busy === row.id}
                    onClick={() => void approve(row)}
                    className="min-h-10 rounded bg-surface-2 px-3 font-medium"
                  >
                    {busy === row.id ? t('entries.working') : t('entries.approve')}
                  </button>
                )}
                {row.data.status !== 'waitlist' && (
                  <button
                    type="button"
                    disabled={busy === row.id}
                    onClick={() => void setStatus(row, 'waitlist')}
                    className="min-h-10 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line"
                  >
                    {t('entries.waitlist')}
                  </button>
                )}
                {row.data.status !== 'rejected' && (
                  <button
                    type="button"
                    disabled={busy === row.id}
                    onClick={() => void setStatus(row, 'rejected')}
                    className="min-h-10 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line text-muted"
                  >
                    {t('entries.reject')}
                  </button>
                )}
                {!row.data.feePaid && (
                  <button
                    type="button"
                    onClick={() => {
                      void askText({
                        title: t('entries.markPaid'),
                        message: t('entries.feePrompt'),
                        confirmLabel: t('entries.markPaid'),
                      }).then((value) => {
                        const reference = value ?? '';
                        if (reference.trim() !== '') void markPaid(row, reference.trim());
                      });
                    }}
                    className="min-h-10 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line"
                  >
                    {t('entries.markPaid')}
                  </button>
                )}
                {row.data.feePaid && (
                  <span className="self-center text-muted">
                    {t('entries.paid', { reference: row.data.feeReference })}
                  </span>
                )}
              </div>
            </li>
          );
        })}
        {shown.length === 0 && (
          <li className="rounded-2xl border border-line bg-surface-2 p-4 text-muted">
            {t('entries.none')}
          </li>
        )}
      </ul>

      <h2 className="mt-9 text-sm font-semibold uppercase tracking-[0.12em] text-muted">
        {t('entries.walkIn')}
      </h2>
      <WalkIn tournamentId={tid} email={email} />

      {/* Everyone approved for a doubles category who has no entry yet, because they
          registered alone. Pairing two of them is what creates the entry. */}
      {waitingForPartner.length > 0 && (
        <section className="mt-9">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
            {t('entries.waitingTitle', { count: waitingForPartner.length })}
          </h2>
          <p className="mt-2 text-sm text-muted">{t('entries.waitingHelp')}</p>
          <ul className="mt-3 flex flex-col gap-2">
            {waitingForPartner.map((row) => {
              const candidates = waitingForPartner.filter(
                (other) =>
                  other.id !== row.id && other.data.categoryId === row.data.categoryId,
              );
              return (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface-2 px-4 py-3"
                >
                  <span className="font-medium">{row.data.players[0]?.name ?? ''}</span>
                  <span className="text-sm text-muted">
                    {categories.find((category) => category.id === row.data.categoryId)?.data
                      .name ?? row.data.categoryId}
                  </span>
                  {candidates.length === 0 ? (
                    <span className="ml-auto text-sm text-muted">
                      {t('entries.noCandidate')}
                    </span>
                  ) : (
                    <select
                      className="ml-auto max-w-xs"
                      aria-label={t('entries.pairWith', {
                        name: row.data.players[0]?.name ?? '',
                      })}
                      value=""
                      disabled={busy !== null}
                      onChange={(event) => {
                        const other = waitingForPartner.find(
                          (candidate) => candidate.id === event.target.value,
                        );
                        if (other !== undefined) void pair(row, other);
                      }}
                    >
                      <option value="">{t('entries.pairPrompt')}</option>
                      {candidates.map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>
                          {candidate.data.players[0]?.name ?? ''}
                        </option>
                      ))}
                    </select>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <h2 className="mt-9 text-sm font-semibold uppercase tracking-[0.12em] text-muted">
        {t('entries.entriesList')}
      </h2>
      <ul className="mt-3 flex flex-col gap-1.5">
        {entries.map((entry, index) => (
          <li
            key={entry.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-surface-2 px-3 py-2.5"
          >
            <span className="w-6 shrink-0 tabular text-sm text-muted">{index + 1}</span>
            <span className="min-w-0 flex-1 font-medium">{entry.data.displayName}</span>
            <span className="rounded-full bg-surface-3 px-2 py-0.5 text-xs text-muted">
              {categories.find((category) => category.id === entry.data.categoryId)?.data.name ??
                entry.data.categoryId}
            </span>
            <span className="tabular text-sm text-muted">
              {t('entries.strength', { strength: Math.round(entry.data.strength) })}
            </span>
          </li>
        ))}
        {entries.length === 0 && (
          <li className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-muted">
            {t('entries.noEntries')}
          </li>
        )}
      </ul>
    </section>
  );
}

/**
 * Walk-in: an entry created directly, with no registration behind it.
 *
 * It creates an entry only, never a registration: the rules make registrations
 * create-only for the public and an admin has no reason to forge the paperwork.
 */
function WalkIn({ tournamentId, email }: { readonly tournamentId: string; readonly email: string }) {
  const t = useT();
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [categories, setCategories] = useState<readonly Row<{ name: string }>[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (tournamentId === '') return;
    return onSnapshot(col.categories(tournamentId), (snapshot) =>
      setCategories(snapshot.docs.map((d) => ({ id: d.id, data: { name: d.data().name } }))),
    );
  }, [tournamentId]);

  async function add() {
    setBusy(true);
    try {
      await addDoc(col.entries(tournamentId), {
        categoryId,
        playerIds: [],
        displayName: name.trim(),
        strength: 1200,
        status: 'active',
        updatedAt: serverTimestamp(),
      } as never);
      setName('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="mt-3 flex flex-wrap gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
    >
      <input
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={t('entries.walkInName')}
        className="min-h-12 flex-1 rounded-lg border border-line bg-surface-2 px-3"
      />
      <select
        value={categoryId}
        onChange={(event) => setCategoryId(event.target.value)}
        className="min-h-12 rounded-lg border border-line bg-surface-2 px-3"
      >
        <option value="">{t('entries.walkInCategory')}</option>
        {categories.map((row) => (
          <option key={row.id} value={row.id}>
            {row.data.name}
          </option>
        ))}
      </select>
      <button
        type="submit"
        disabled={busy || name.trim() === '' || categoryId === ''}
        className="min-h-12 rounded-lg border border-line px-4 disabled:opacity-40"
      >
        {t('entries.addWalkIn')}
      </button>
      <p className="basis-full text-sm text-muted">{t('entries.walkInNote', { by: email })}</p>
    </form>
  );
}
