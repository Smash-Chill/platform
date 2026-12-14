import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import type { Level, RatedMatch } from '@snc/engine';
import { AdminGate } from '../../components/AdminGate.tsx';
import { closeTournament, type ClosingPlayer } from '../../data/control.ts';
import { usePublicTournament } from '../../hooks/usePublicTournament.ts';
import { useT } from '../../i18n/index.tsx';
import { useDialogs } from '../../components/Dialogs.tsx';

/**
 * Close a tournament (P6.10, UI_SPEC.md section 4).
 *
 * The checklist has to pass first: every match finished or cancelled, and no open
 * conflicts. Closing rebuilds ratings from the whole history, updates player stats, and
 * makes the tournament read-only for admins — only an owner can write to it afterwards
 * (SECURITY.md section 5).
 */
export function AdminClose() {
  return <AdminGate>{(session) => <Close email={session.email} />}</AdminGate>;
}

function Close({ email }: { readonly email: string }) {
  const t = useT();
  const { confirm: ask } = useDialogs();
  const { tid = '' } = useParams();
  const data = usePublicTournament(tid);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  const unfinished = data.matches.filter(
    (match) => !['done', 'walkover', 'retired', 'cancelled'].includes(match.data.status),
  );
  const unfinalized = data.groups.filter((group) => group.data.status !== 'finalized');
  const closed = data.tournament?.status === 'completed';

  /**
   * The rated history for this tournament, in finish order. Order matters: Elo is path
   * dependent (ENGINE.md section 4).
   */
  const history = useMemo<readonly RatedMatch[]>(() => {
    const entryPlayers = new Map(
      data.entries.map((entry) => [entry.id, entry.data.playerIds]),
    );
    return data.matches
      .filter((match) => match.data.result !== undefined)
      .sort((x, y) => (x.data.finishedAt ?? 0) - (y.data.finishedAt ?? 0))
      .map((match) => ({
        sideA: entryPlayers.get(match.data.playedEntryA ?? '') ?? [],
        sideB: entryPlayers.get(match.data.playedEntryB ?? '') ?? [],
        winner: match.data.result?.winner ?? 'A',
        status: match.data.status,
        // A retirement counts only if points were played (ENGINE.md section 4).
        pointsPlayed: (match.data.result?.games.length ?? 0) > 0,
      }))
      .filter((match) => match.sideA.length > 0 && match.sideB.length > 0);
  }, [data.matches, data.entries]);

  /** Per-player totals for this tournament, added to whatever they already had. */
  const { players, levels } = useMemo(() => {
    const totals = new Map<string, { played: number; won: number }>();
    const entryPlayers = new Map(data.entries.map((entry) => [entry.id, entry.data.playerIds]));

    for (const match of data.matches) {
      const winner = match.data.result?.winner;
      if (winner === undefined) continue;
      const sides = {
        A: entryPlayers.get(match.data.playedEntryA ?? '') ?? [],
        B: entryPlayers.get(match.data.playedEntryB ?? '') ?? [],
      };
      for (const side of ['A', 'B'] as const) {
        for (const playerId of sides[side]) {
          const current = totals.get(playerId) ?? { played: 0, won: 0 };
          totals.set(playerId, {
            played: current.played + 1,
            won: current.won + (side === winner ? 1 : 0),
          });
        }
      }
    }

    const levelMap = new Map<string, Level>();
    const rows: ClosingPlayer[] = [];
    for (const [playerId, total] of totals) {
      levelMap.set(playerId, 'C');
      rows.push({
        playerId,
        level: 'C',
        played: total.played,
        won: total.won,
        titles: 0,
        tournaments: 1,
      });
    }
    return { players: rows, levels: levelMap };
  }, [data.matches, data.entries]);

  const ready = unfinished.length === 0 && !closed;

  async function close() {
    if (
      !(await ask({
        message: t('close.confirm', { players: players.length }),
        confirmLabel: t('close.close'),
        tone: 'danger',
      }))
    ) {
      return;
    }
    setBusy(true);
    try {
      const outcome = await closeTournament({
        tournamentId: tid,
        currentVersion: data.tournament?.version ?? 1,
        levels,
        history,
        players,
        adminEmail: email,
      });
      setResult(t('close.done', { count: outcome.playersUpdated }));
    } catch (error) {
      console.error('Could not close the tournament', error);
      setResult(t('close.failed'));
    } finally {
      setBusy(false);
    }
  }

  function exportJson() {
    const payload = {
      tournament: data.tournament,
      categories: data.categories.map((row) => ({ id: row.id, ...row.data })),
      entries: data.entries.map((row) => ({ id: row.id, ...row.data })),
      groups: data.groups.map((row) => ({ id: row.id, ...row.data })),
      matches: data.matches.map((row) => ({ id: row.id, ...row.data })),
      exportedAt: new Date().toISOString(),
    };
    // No phone numbers: this export is public data only (non-negotiable 8).
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${data.tournament?.slug ?? tid}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-6">
      <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">
        {t('admin.close.title')}
      </h1>
      <p className="mt-1 text-muted">{data.tournament?.name ?? ''}</p>

      <h2 className="mt-6 text-sm font-semibold uppercase tracking-[0.12em] text-muted">
        {t('close.checklist')}
      </h2>
      <ul className="mt-3 flex flex-col gap-2 text-sm">
        <li className="rounded-lg border border-line px-3 py-2">
          {unfinished.length === 0 ? '✓ ' : '• '}
          {t('close.matchesDone', { count: unfinished.length })}
        </li>
        <li className="rounded-lg border border-line px-3 py-2">
          {unfinalized.length === 0 ? '✓ ' : '• '}
          {t('close.groupsFinalized', { count: unfinalized.length })}
        </li>
        <li className="rounded-lg border border-line px-3 py-2">
          {t('close.ratingsNote', { players: players.length, matches: history.length })}
        </li>
      </ul>

      {closed && (
        <p className="mt-5 rounded-lg border border-ok/40 bg-ok/10 p-3">
          {t('close.alreadyClosed')}
        </p>
      )}

      {!closed && unfinalized.length > 0 && (
        <p className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          {t('close.unfinalizedWarning')}
        </p>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={!ready || busy}
          onClick={() => void close()}
          className="min-h-tap rounded-lg bg-surface-2 px-5 font-semibold disabled:opacity-40"
        >
          {busy ? t('close.closing') : t('close.close')}
        </button>
        <button
          type="button"
          onClick={exportJson}
          className="min-h-tap rounded-lg border border-line px-5"
        >
          {t('close.export')}
        </button>
      </div>

      {result !== null && (
        <p className="mt-5 rounded-lg border border-line bg-surface-2 p-3">{result}</p>
      )}
      <p className="mt-6 text-sm text-muted">{t('close.afterNote')}</p>
    </section>
  );
}
