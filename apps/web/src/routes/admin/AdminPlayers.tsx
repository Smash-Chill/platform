import {
  deleteDoc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { normalizePhone, type Level, type Player } from '@snc/engine';
import { AdminGate } from '../../components/AdminGate.tsx';
import { col, ref } from '../../data/firestore.ts';
import { useT } from '../../i18n/index.tsx';
import { useDialogs } from '../../components/Dialogs.tsx';

interface Row {
  readonly id: string;
  readonly data: Player;
}

/**
 * Players (P6.7, UI_SPEC.md section 4).
 *
 * Search, edit, opt out, merge and delete private data. Three things here are
 * irreversible and each asks for confirmation naming what will happen.
 *
 * Merging sets `mergedInto` on the loser rather than deleting it, so every historical
 * entry that points at the old ID still resolves and the public profile follows the
 * pointer (D-10). Ratings must then be recalculated from history, because Elo is path
 * dependent and the merged player's match list has changed (ENGINE.md section 4) — that
 * recalculation happens when a tournament closes (P6.10), and this screen says so rather
 * than pretending the number is already right.
 */
export function AdminPlayers() {
  return <AdminGate>{() => <Players />}</AdminGate>;
}

function Players() {
  const t = useT();
  const { confirm: ask } = useDialogs();
  const [players, setPlayers] = useState<readonly Row[]>([]);
  const [search, setSearch] = useState('');
  // Keyed by the digits it was looked up for, so a stale result cannot be shown for a
  // newly typed number and the effect never has to clear it synchronously.
  const [phoneLookup, setPhoneLookup] = useState<{
    readonly digits: string;
    readonly playerId: string | null;
  } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [mergeFrom, setMergeFrom] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // The whole collection is small for a club and never listened to from a public page
  // (DATA_MODEL.md section 6). The cap keeps a runaway import from being fetched.
  useEffect(
    () =>
      onSnapshot(query(col.players(), limit(500)), (snapshot) =>
        setPlayers(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
      ),
    [],
  );

  const digits = search.replace(/\D/g, '');

  /** Phone search goes through the index, which is the only way to look a number up. */
  useEffect(() => {
    if (digits.length < 10) return;
    let cancelled = false;
    getDoc(ref.playerPhone(normalizePhone(digits)))
      .then((snapshot) => {
        if (cancelled) return;
        setPhoneLookup({ digits, playerId: snapshot.data()?.playerId ?? null });
      })
      .catch(() => {
        if (!cancelled) setPhoneLookup({ digits, playerId: null });
      });
    return () => {
      cancelled = true;
    };
  }, [digits]);

  const phoneResult = phoneLookup?.digits === digits ? phoneLookup.playerId : undefined;

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (term === '') return players.slice(0, 50);
    if (typeof phoneResult === 'string') {
      return players.filter((row) => row.id === phoneResult);
    }
    return players
      .filter((row) => row.data.displayName.toLowerCase().includes(term))
      .slice(0, 50);
  }, [players, search, phoneResult]);

  async function update(id: string, changes: Partial<Player>) {
    await updateDoc(ref.player(id), { ...changes, updatedAt: serverTimestamp() } as never);
  }

  /** Deletes the private record and the phone index entry, leaving the public player. */
  async function deletePrivate(row: Row) {
    if (
      !(await ask({
        message: t('players.confirmDeletePrivate', { name: row.data.displayName }),
        confirmLabel: t('players.deletePrivate'),
        tone: 'danger',
      }))
    ) {
      return;
    }
    try {
      const privateSnapshot = await getDoc(ref.playerPrivate(row.id));
      const phone = privateSnapshot.data()?.phone;
      await deleteDoc(ref.playerPrivate(row.id));
      if (typeof phone === 'string') await deleteDoc(ref.playerPhone(phone));
      setMessage(t('players.privateDeleted', { name: row.data.displayName }));
    } catch (error) {
      console.error('Could not delete private data', error);
      setMessage(t('players.deleteFailed'));
    }
  }

  async function merge(loser: Row, winner: Row) {
    if (
      !(await ask({
        message: t('players.confirmMerge', { from: loser.data.displayName, into: winner.data.displayName }),
        confirmLabel: t('dialog.merge'),
        tone: 'danger',
      }))
    ) {
      return;
    }
    try {
      // Combine the stats now so the surviving profile is not obviously wrong; the
      // ratings themselves are rebuilt from history when a tournament closes.
      await update(winner.id, {
        stats: {
          played: winner.data.stats.played + loser.data.stats.played,
          won: winner.data.stats.won + loser.data.stats.won,
          titles: winner.data.stats.titles + loser.data.stats.titles,
          tournaments: winner.data.stats.tournaments + loser.data.stats.tournaments,
        },
      });
      await update(loser.id, { mergedInto: winner.id, publicProfile: false });
      setMergeFrom(null);
      setMessage(t('players.merged', { from: loser.data.displayName, into: winner.data.displayName }));
    } catch (error) {
      console.error('Could not merge', error);
      setMessage(t('players.mergeFailed'));
    }
  }

  const field = 'min-h-12 w-full rounded-lg border border-line bg-surface-2 px-3';

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-6">
      <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">
        {t('admin.players.title')}
      </h1>

      <input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t('players.search')}
        className={`mt-5 ${field}`}
      />
      {digits.length >= 10 && phoneResult === null && (
        <p className="mt-2 text-sm text-muted">{t('players.phoneNoMatch')}</p>
      )}

      {message !== null && (
        <p className="mt-4 rounded-lg border border-line bg-surface-2 p-3">{message}</p>
      )}

      {mergeFrom !== null && (
        <p className="mt-4 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3">
          {t('players.mergePick', {
            name: players.find((row) => row.id === mergeFrom)?.data.displayName ?? '',
          })}{' '}
          <button type="button" onClick={() => setMergeFrom(null)} className="underline">
            {t('players.cancel')}
          </button>
        </p>
      )}

      <ul className="mt-5 flex flex-col gap-2">
        {shown.map((row) => (
          <li key={row.id} className="rounded-2xl border border-line bg-surface-2 p-4">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-medium">{row.data.displayName}</span>
              <span className="text-sm text-muted">
                {row.data.level} · {Math.round(row.data.rating)} ·{' '}
                {t('players.matches', { count: row.data.stats.played })}
              </span>
              {row.data.mergedInto !== undefined && (
                <span className="rounded bg-surface-2 px-2 text-xs uppercase">
                  {t('players.merged.badge')}
                </span>
              )}
              {!row.data.publicProfile && (
                <span className="rounded bg-surface-2 px-2 text-xs uppercase">
                  {t('players.optedOut')}
                </span>
              )}
              <button
                type="button"
                onClick={() => setOpenId(openId === row.id ? null : row.id)}
                className="ml-auto min-h-10 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line text-sm"
              >
                {openId === row.id ? t('players.close') : t('players.edit')}
              </button>
            </div>

            {openId === row.id && (
              <div className="mt-4 flex flex-col gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-muted">{t('players.name')}</span>
                  <input
                    defaultValue={row.data.displayName}
                    onBlur={(event) => {
                      const value = event.target.value.trim();
                      if (value !== '' && value !== row.data.displayName) {
                        void update(row.id, { displayName: value });
                      }
                    }}
                    className={field}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-sm text-muted">{t('players.levelLabel')}</span>
                  <select
                    value={row.data.level}
                    onChange={(event) => void update(row.id, { level: event.target.value as Level })}
                    className={field}
                  >
                    {(['A', 'B', 'C', 'D'] as const).map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={row.data.publicProfile}
                    onChange={(event) => void update(row.id, { publicProfile: event.target.checked })}
                    className="size-5"
                  />
                  <span>{t('players.publicProfile')}</span>
                </label>

                <div className="flex flex-wrap gap-3 text-sm">
                  {mergeFrom === null ? (
                    <button
                      type="button"
                      onClick={() => setMergeFrom(row.id)}
                      className="min-h-10 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line"
                    >
                      {t('players.mergeStart')}
                    </button>
                  ) : mergeFrom !== row.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        const loser = players.find((candidate) => candidate.id === mergeFrom);
                        if (loser !== undefined) void merge(loser, row);
                      }}
                      className="min-h-10 rounded bg-surface-2 px-3 font-medium"
                    >
                      {t('players.mergeInto')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void deletePrivate(row)}
                    className="min-h-10 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line"
                  >
                    {t('players.deletePrivate')}
                  </button>
                </div>
                <p className="text-sm text-muted">{t('players.ratingNote')}</p>
              </div>
            )}
          </li>
        ))}
        {shown.length === 0 && (
          <li className="rounded-2xl border border-line bg-surface-2 p-4 text-muted">
            {t('players.none')}
          </li>
        )}
      </ul>
    </section>
  );
}
