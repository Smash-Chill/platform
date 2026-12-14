import { onSnapshot, orderBy, limit, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import {
  detectConflicts,
  replayHistory,
  type AuditEntry,
  type CourtSecret,
} from '@snc/engine';
import { AdminGate } from '../../components/AdminGate.tsx';
import { col } from '../../data/firestore.ts';
import {
  correctResult,
  finalizeGroup,
  generatePin,
  reassignMatch,
  rotatePin,
  setMatchLock,
  syncCourtPins,
} from '../../data/control.ts';
import { courtCallMessage, resultsMessage, shareToWhatsApp, standingsMessage } from '../../data/share.ts';
import { usePublicTournament } from '../../hooks/usePublicTournament.ts';
import { useT } from '../../i18n/index.tsx';
import { useDialogs } from '../../components/Dialogs.tsx';

type Panel = 'courts' | 'queues' | 'matches' | 'groups' | 'conflicts' | 'audit';

/**
 * Control page (P6.9, UI_SPEC.md section 4).
 *
 * The screen an admin keeps open all day. Panels rather than separate pages, because
 * during an event the question changes every two minutes and a page load on venue Wi-Fi
 * is a bad way to answer it.
 *
 * Every action here goes through `data/control.ts`, which increases the version and
 * writes an audit entry in the same batch — a correction is exactly what a referee's
 * queued write must lose to (D-07).
 */
export function AdminControl() {
  return <AdminGate>{(session) => <Control email={session.email} />}</AdminGate>;
}

function Control({ email }: { readonly email: string }) {
  const t = useT();
  const { confirm: ask, alert: notify } = useDialogs();
  const { tid = '' } = useParams();
  const data = usePublicTournament(tid);
  const [panel, setPanel] = useState<Panel>('courts');
  const [secrets, setSecrets] = useState<readonly { id: string; data: CourtSecret }[]>([]);
  const [audit, setAudit] = useState<readonly { id: string; data: AuditEntry }[]>([]);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (tid === '') return;
    return onSnapshot(col.courtSecrets(tid), (snapshot) =>
      setSecrets(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
    );
  }, [tid]);

  // The PIN shown here is the Firestore copy; the one the claim rules check is in the
  // Realtime Database. Bring them into line so a PIN that is displayed is a PIN that works.
  useEffect(() => {
    if (tid === '' || secrets.length === 0) return;
    syncCourtPins(
      tid,
      secrets.map((secret) => ({ courtId: secret.id, pin: secret.data.pin })),
    ).catch((error: unknown) => console.error('Could not sync the court PINs', error));
  }, [tid, secrets]);

  useEffect(() => {
    if (tid === '' || panel !== 'audit') return;
    return onSnapshot(query(col.auditLog(tid), orderBy('at', 'desc'), limit(50)), (snapshot) =>
      setAudit(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
    );
  }, [tid, panel]);

  const conflicts = detectConflicts({
    matches: data.matches.map((match) => ({
      id: match.id,
      number: match.data.number,
      status: match.data.status,
      courtId: match.data.courtId,
      ...(match.data.playedEntryA === undefined ? {} : { playedEntryA: match.data.playedEntryA }),
      ...(match.data.playedEntryB === undefined ? {} : { playedEntryB: match.data.playedEntryB }),
    })),
    resolutions: data.resolutions,
    entryNames: data.entryNames,
  });

  const publicUrl = `${typeof window === 'undefined' ? '' : window.location.origin}/t/${tid}`;

  async function withBusy(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      console.error('Control action failed', error);
      void notify(t('control.actionFailed'));
    } finally {
      setBusy(false);
    }
  }

  const panels: readonly Panel[] = ['courts', 'queues', 'matches', 'groups', 'conflicts', 'audit'];

  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-6">
      <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">
        {t('admin.control.title')}
      </h1>
      <p className="mt-1 text-muted">{data.tournament?.name ?? ''}</p>

      <div className="mt-5 flex flex-wrap gap-2">
        {panels.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setPanel(option)}
            aria-pressed={panel === option}
            className={`min-h-11 rounded-full border px-4 text-sm font-medium ${
              panel === option ? 'border-brand bg-brand/15 text-brand' : 'border-line'
            }`}
          >
            {t(`control.panel.${option}`)}
            {option === 'conflicts' && conflicts.length > 0 && ` (${String(conflicts.length)})`}
          </button>
        ))}
      </div>

      {panel === 'courts' && (
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {(data.tournament?.courts ?? []).map((courtId) => {
            const secret = secrets.find((row) => row.id === courtId);
            const live = data.liveByCourt[courtId];
            const match = live === undefined ? undefined : data.matches.find((m) => m.id === live.matchId);
            return (
              <article key={courtId} className="rounded-2xl border border-line bg-surface-2 p-4">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-medium">
                    {t('public.court')} {courtId}
                  </h2>
                  <span className="text-sm text-muted">
                    {/* Only a live record means a match in progress; 'done' sits at 0-0. */}
                    {live === undefined || live.status !== 'live'
                      ? t('control.courtIdle')
                      : `${String(live.a)}-${String(live.b)}`}
                  </span>
                </div>
                {match !== undefined && live?.status === 'live' && (
                  <p className="mt-1 text-sm text-muted">
                    M{match.data.number} · {data.nameOf(match.id, 'a')} v {data.nameOf(match.id, 'b')}
                    {match.data.refereeName !== '' && ` · ${match.data.refereeName}`}
                  </p>
                )}
                <p className="mt-3 text-sm">
                  {t('control.pin')}:{' '}
                  <span className="font-mono">
                    {revealed === courtId ? (secret?.data.pin ?? '—') : '······'}
                  </span>{' '}
                  <button
                    type="button"
                    onClick={() => setRevealed(revealed === courtId ? null : courtId)}
                    className="underline"
                  >
                    {revealed === courtId ? t('control.hide') : t('control.reveal')}
                  </button>
                </p>
                <div className="mt-3 flex flex-wrap gap-3 text-sm">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      void ask({
                        message: t('control.confirmRotate', { court: courtId }),
                        confirmLabel: t('control.rotatePin'),
                        tone: 'danger',
                      }).then((yes) => {
                        if (!yes) return;
                        void withBusy(() =>
                          rotatePin({ tournamentId: tid, courtId, pin: generatePin(), adminEmail: email }),
                        );
                      });
                    }}
                    className="min-h-10 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line"
                  >
                    {t('control.rotatePin')}
                  </button>
                  {match !== undefined && (
                    <button
                      type="button"
                      onClick={() =>
                        shareToWhatsApp(
                          courtCallMessage({
                            courtId,
                            nameA: data.nameOf(match.id, 'a'),
                            nameB: data.nameOf(match.id, 'b'),
                            matchNumber: match.data.number,
                          }),
                        )
                      }
                      className="min-h-10 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line"
                    >
                      {t('control.callCourt')}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {panel === 'queues' && (
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {(data.tournament?.courts ?? []).map((courtId) => (
            <article key={courtId} className="rounded-2xl border border-line bg-surface-2 p-4">
              <h2 className="font-medium">
                {t('public.court')} {courtId}
              </h2>
              <ol className="mt-2 flex flex-col gap-1 text-sm">
                {data.matches
                  .filter((match) => match.data.courtId === courtId && match.data.status === 'scheduled')
                  .sort((x, y) => x.data.queueOrder - y.data.queueOrder)
                  .slice(0, 8)
                  .map((match) => (
                    <li key={match.id} className="flex items-center gap-2">
                      <span className="font-mono text-muted">M{match.data.number}</span>
                      <span className="min-w-0 flex-1 truncate">
                        {data.nameOf(match.id, 'a')} v {data.nameOf(match.id, 'b')}
                      </span>
                      <select
                        value={courtId}
                        onChange={(event) =>
                          void withBusy(() =>
                            reassignMatch({
                              tournamentId: tid,
                              matchId: match.id,
                              courtId: event.target.value,
                              queueOrder: match.data.queueOrder,
                              currentVersion: match.data.version,
                              adminEmail: email,
                            }),
                          )
                        }
                        aria-label={t('control.moveCourt')}
                        className="min-h-9 rounded border border-line bg-surface-2 px-2"
                      >
                        {(data.tournament?.courts ?? []).map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </li>
                  ))}
              </ol>
            </article>
          ))}
        </div>
      )}

      {panel === 'matches' && <MatchesPanel email={email} />}

      {panel === 'groups' && (
        <div className="mt-5 flex flex-col gap-3">
          {data.standings.map((standing) => {
            const played = data.matches.filter(
              (match) => match.data.groupId === standing.group.id && match.data.result !== undefined,
            ).length;
            const total = data.matches.filter(
              (match) => match.data.groupId === standing.group.id,
            ).length;
            const finalized = standing.group.data.status === 'finalized';
            return (
              <article key={standing.group.id} className="rounded-2xl border border-line bg-surface-2 p-4">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <h2 className="font-medium">{standing.group.data.name}</h2>
                  <span className="text-sm text-muted">
                    {t('control.groupProgress', { played, total })}
                  </span>
                  {finalized && (
                    <span className="rounded bg-ok/15 text-ok px-2 text-xs uppercase">
                      {t('control.finalized')}
                    </span>
                  )}
                </div>
                <ol className="mt-2 flex flex-col gap-1 text-sm">
                  {standing.rows.map((row) => (
                    <li key={row.entryId}>
                      {row.rank}. {data.entryNames.get(row.entryId) ?? row.entryId} —{' '}
                      {row.won}W {row.lost}L {row.pointDifference > 0 ? '+' : ''}
                      {row.pointDifference}
                      {row.tied && ` · ${t('standings.tied')}`}
                    </li>
                  ))}
                </ol>
                {standing.needsAdminDecision && !finalized && (
                  <p className="mt-2 text-sm">{t('control.tieNeedsOrder')}</p>
                )}
                {!finalized && (
                  <button
                    type="button"
                    disabled={busy || played < total}
                    onClick={() => {
                      void ask({
                        message: t('control.confirmFinalize', { name: standing.group.data.name }),
                        confirmLabel: t('control.finalize'),
                      }).then((yes) => {
                        if (!yes) return;
                        void withBusy(() =>
                          finalizeGroup({
                            tournamentId: tid,
                            groupId: standing.group.id,
                            currentVersion: standing.group.data.version,
                            ...(standing.needsAdminDecision
                              ? { order: standing.rows.map((row) => row.entryId) }
                              : {}),
                            adminEmail: email,
                          }),
                        );
                      });
                    }}
                    className="mt-3 min-h-11 rounded-lg bg-surface-2 px-4 text-sm font-medium disabled:opacity-40"
                  >
                    {played < total ? t('control.finalizeBlocked') : t('control.finalize')}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}

      {panel === 'conflicts' && (
        <ul className="mt-5 flex flex-col gap-2">
          {conflicts.map((conflict, index) => (
            <li
              key={index}
              className="rounded-lg border border-amber-500/50 bg-amber-500/10 p-4 text-sm"
            >
              {conflict.message}
            </li>
          ))}
          {conflicts.length === 0 && (
            <li className="rounded-2xl border border-line bg-surface-2 p-4 text-muted">
              {t('control.noConflicts')}
            </li>
          )}
        </ul>
      )}

      {panel === 'audit' && (
        <ul className="mt-5 flex flex-col gap-1 text-sm">
          {audit.map((entry) => (
            <li key={entry.id} className="rounded-lg border border-line bg-surface-3 px-3 hover:bg-line py-2">
              <span className="font-mono text-muted">
                {new Date(entry.data.at).toLocaleTimeString()}
              </span>{' '}
              <span className="font-medium">{entry.data.action}</span> · {entry.data.byName} ·{' '}
              {entry.data.role}
              {entry.data.matchId !== undefined && ` · ${entry.data.matchId}`}
              {entry.data.reason !== undefined && ` · ${entry.data.reason}`}
            </li>
          ))}
          {audit.length === 0 && <li className="text-muted">{t('control.noAudit')}</li>}
        </ul>
      )}

      <section className="mt-9">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
          {t('control.share')}
        </h2>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          <button
            type="button"
            onClick={() =>
              shareToWhatsApp(
                resultsMessage({
                  tournamentName: data.tournament?.name ?? '',
                  publicUrl,
                  matches: data.matches
                    .filter((match) => match.data.result !== undefined)
                    .slice(-12)
                    .map((match) => ({
                      number: match.data.number,
                      roundName: match.data.roundName,
                      nameA: data.nameOf(match.id, 'a'),
                      nameB: data.nameOf(match.id, 'b'),
                      games: match.data.result?.games ?? [],
                      winner: match.data.result?.winner ?? null,
                    })),
                }),
              )
            }
            className="min-h-11 rounded-lg border border-line bg-surface-3 px-4 hover:bg-line"
          >
            {t('control.shareResults')}
          </button>
          <button
            type="button"
            onClick={() =>
              shareToWhatsApp(
                standingsMessage({
                  tournamentName: data.tournament?.name ?? '',
                  publicUrl,
                  groups: data.standings.map((standing) => ({
                    name: standing.group.data.name,
                    rows: standing.rows.map((row) => ({
                      name: data.entryNames.get(row.entryId) ?? row.entryId,
                      won: row.won,
                      lost: row.lost,
                      diff: row.pointDifference,
                    })),
                  })),
                }),
              )
            }
            className="min-h-11 rounded-lg border border-line bg-surface-3 px-4 hover:bg-line"
          >
            {t('control.shareStandings')}
          </button>
        </div>
      </section>
    </section>
  );
}

/** Matches panel: search, correct, lock and replay a point history. */
function MatchesPanel({ email }: { readonly email: string }) {
  const t = useT();
  const { prompt: askText } = useDialogs();
  const { tid = '' } = useParams();
  const data = usePublicTournament(tid);
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [replay, setReplay] = useState<string | null>(null);

  const shown = data.matches
    .filter((match) => {
      const term = search.trim().toLowerCase();
      if (term === '') return true;
      return (
        String(match.data.number) === term ||
        data.nameOf(match.id, 'a').toLowerCase().includes(term) ||
        data.nameOf(match.id, 'b').toLowerCase().includes(term)
      );
    })
    .sort((x, y) => x.data.number - y.data.number)
    .slice(0, 30);

  return (
    <div className="mt-5">
      <input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t('control.searchMatches')}
        className="min-h-12 w-full rounded-lg border border-line bg-surface-2 px-3"
      />
      <ul className="mt-3 flex flex-col gap-2">
        {shown.map((match) => (
          <li key={match.id} className="rounded-2xl border border-line bg-surface-2 p-3 text-sm">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-mono text-muted">M{match.data.number}</span>
              <span>
                {data.nameOf(match.id, 'a')} v {data.nameOf(match.id, 'b')}
              </span>
              <span className="text-muted">{t(`public.status.${match.data.status}`)}</span>
              {match.data.locked && (
                <span className="rounded bg-surface-2 px-2 text-xs uppercase">
                  {t('control.locked')}
                </span>
              )}
              <button
                type="button"
                onClick={() => setOpenId(openId === match.id ? null : match.id)}
                className="ml-auto underline"
              >
                {openId === match.id ? t('players.close') : t('control.manage')}
              </button>
            </div>

            {openId === match.id && (
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() =>
                    void setMatchLock({
                      tournamentId: tid,
                      matchId: match.id,
                      courtId: match.data.courtId,
                      currentVersion: match.data.version,
                      locked: !match.data.locked,
                      adminEmail: email,
                    })
                  }
                  className="min-h-10 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line"
                >
                  {match.data.locked ? t('control.unlock') : t('control.lock')}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void (async () => {
                    const raw = await askText({
                      title: t('control.correct'),
                      message: t('control.correctPrompt'),
                      defaultValue: '21-19, 21-15',
                      confirmLabel: t('control.correct'),
                    });
                    if (raw === null) return;
                    const games = raw
                      .split(',')
                      .map((part) => part.trim().split('-').map(Number))
                      .filter((pair) => pair.length === 2 && pair.every((n) => Number.isInteger(n)))
                      .map(([a, b]) => [a ?? 0, b ?? 0] as const);
                    if (games.length === 0) return;
                    const aWins = games.filter(([a, b]) => a > b).length;
                    const reason =
                      (await askText({
                        title: t('control.correct'),
                        message: t('control.correctReason'),
                        confirmLabel: t('control.correct'),
                      })) ?? '';
                    void correctResult({
                      tournamentId: tid,
                      matchId: match.id,
                      courtId: match.data.courtId,
                      currentVersion: match.data.version,
                      games,
                      winner: aWins * 2 > games.length ? 'A' : 'B',
                      status: 'done',
                      reason,
                      adminEmail: email,
                    });
                    })();
                  }}
                  className="min-h-10 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line"
                >
                  {t('control.correct')}
                </button>

                {match.data.result !== undefined && match.data.result.history !== '' && (
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        const state = replayHistory(match.data.rules, match.data.result?.history ?? '');
                        setReplay(
                          t('control.replayOk', {
                            games: state.games.map(([a, b]) => `${String(a)}-${String(b)}`).join(', '),
                          }),
                        );
                      } catch (error) {
                        // An impossible history means the stored record is wrong, which an
                        // admin needs told plainly rather than hidden.
                        setReplay(
                          t('control.replayBad', {
                            reason: error instanceof Error ? error.message : String(error),
                          }),
                        );
                      }
                    }}
                    className="min-h-10 rounded-lg border border-line bg-surface-3 px-3 hover:bg-line"
                  >
                    {t('control.replay')}
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {replay !== null && (
        <p className="mt-4 rounded-lg border border-line bg-surface-2 p-3 text-sm">{replay}</p>
      )}
    </div>
  );
}
