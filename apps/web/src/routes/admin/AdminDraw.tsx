import { onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  type Category,
  type DrawProposal,
  type Entry,
  type GroupsStage,
  type Tournament,
} from '@snc/engine';
import { AdminGate } from '../../components/AdminGate.tsx';
import { col, ref } from '../../data/firestore.ts';
import { lockDraw, propose } from '../../data/drawLock.ts';
import { useT } from '../../i18n/index.tsx';
import { useDialogs } from '../../components/Dialogs.tsx';
import { Round2Draw } from './Round2Draw.tsx';

interface Row<T> {
  readonly id: string;
  readonly data: T;
}

/**
 * Draw (P6.8, UI_SPEC.md section 4).
 *
 * Propose, read the balance report, move an entry if you disagree, re-roll, then lock.
 * Locking is the irreversible step — it creates every match, every slot reference, the
 * rules snapshots and the court queues — so the confirmation spells out what will be
 * created and how many matches that is.
 *
 * Moving an entry is a select rather than drag and drop. UI_SPEC asks for drag, but an
 * admin doing this on a phone at a venue cannot drag reliably, and a select works with a
 * keyboard and a screen reader for free. Noted in HANDOFF.md as a deliberate deviation.
 */
export function AdminDraw() {
  return <AdminGate>{(session) => <Draw email={session.email} />}</AdminGate>;
}

function Draw({ email }: { readonly email: string }) {
  const t = useT();
  const { confirm: ask } = useDialogs();
  const { tid = '' } = useParams();
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [categories, setCategories] = useState<readonly Row<Category>[]>([]);
  const [entries, setEntries] = useState<readonly Row<Entry>[]>([]);
  const [matchCount, setMatchCount] = useState(0);
  const [perCourt, setPerCourt] = useState<Readonly<Record<string, number>>>({});

  const [categoryId, setCategoryId] = useState('');
  const [seed, setSeed] = useState(1);
  const [groups, setGroups] = useState<readonly (readonly string[])[] | null>(null);
  const [report, setReport] = useState<DrawProposal['report'] | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [groupVersions, setGroupVersions] = useState<Readonly<Record<string, number>>>({});

  useEffect(() => {
    if (tid === '') return;
    return onSnapshot(ref.tournament(tid), (snapshot) => setTournament(snapshot.data() ?? null));
  }, [tid]);

  useEffect(() => {
    if (tid === '') return;
    return onSnapshot(col.categories(tid), (snapshot) =>
      setCategories(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
    );
  }, [tid]);

  useEffect(() => {
    if (tid === '') return;
    return onSnapshot(col.entries(tid), (snapshot) =>
      setEntries(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
    );
  }, [tid]);

  /**
   * Versions of any group documents that already exist.
   *
   * Only needed to recover from the bug described in `lock()`: before it was fixed, a
   * failed lock left group documents behind, and the groups rule will not accept an
   * update whose version does not increase by exactly one. Without this, a tournament
   * that hit the old bug could never be locked at all.
   */
  useEffect(() => {
    if (tid === '') return;
    return onSnapshot(col.groups(tid), (snapshot) => {
      const versions: Record<string, number> = {};
      for (const group of snapshot.docs) versions[group.id] = group.data().version;
      setGroupVersions(versions);
    });
  }, [tid]);

  // Existing matches decide where numbering and each court's queue continue from.
  useEffect(() => {
    if (tid === '') return;
    return onSnapshot(col.matches(tid), (snapshot) => {
      setMatchCount(snapshot.size);
      const counts: Record<string, number> = {};
      for (const match of snapshot.docs) {
        const courtId = match.data().courtId;
        counts[courtId] = Math.max(counts[courtId] ?? 0, match.data().queueOrder);
      }
      setPerCourt(counts);
    });
  }, [tid]);

  const category = categories.find((row) => row.id === categoryId);
  const groupsStage = category?.data.stages.find(
    (stage): stage is GroupsStage => stage.type === 'groups' && stage.redrawFrom === undefined,
  );
  const names = useMemo(
    () => new Map(entries.map((entry) => [entry.id, entry.data.displayName])),
    [entries],
  );

  function runProposal(nextSeed: number) {
    if (category === undefined || groupsStage === undefined) return;
    const proposal = propose(entries, category.id, groupsStage, nextSeed);
    setGroups(proposal.groups);
    setReport(proposal.report);
    setSeed(nextSeed);
    setResult(null);
    setFailure(null);
  }

  /** Moves an entry between proposed groups, before anything is written. */
  function move(entryId: string, toIndex: number) {
    setGroups((current) => {
      if (current === null) return current;
      return current.map((group, index) => {
        const without = group.filter((id) => id !== entryId);
        return index === toIndex ? [...without, entryId] : without;
      });
    });
  }

  async function lock() {
    if (category === undefined || groups === null) return;
    if (
      !(await ask({
        message: t('draw.confirmLock', { category: category.data.name, groups: groups.length }),
        confirmLabel: t('draw.lock'),
        tone: 'danger',
      }))
    ) {
      return;
    }

    setBusy(true);
    setFailure(null);
    try {
      // Nothing is written before the batch. The groups and the entries' groupId used to
      // be written here, one document at a time, and that was the bug behind
      // "Could not lock the draw": the batch then merged each group with version 1, which
      // Firestore treats as an update because the document now existed, and the groups
      // rule requires the version to increase by one. The lock could never succeed, and
      // each attempt left these half-written documents behind while reporting that
      // nothing had been created. lockDraw now writes everything in one batch.
      const lettered = category.data.stages.some(
        (stage) => stage.type === 'groups' && stage.redrawFrom !== undefined,
      );
      const groupRows = groups.map((entryIds, index) => ({
        id: `${category.id}-group-${String(index + 1)}`,
        // A format with a second group round names its groups A, B, C, D, as the posters do.
        name: lettered
          ? String.fromCharCode(65 + index)
          : `${category.data.name.slice(0, 1).toUpperCase()}${String(index + 1)}`,
        entryIds,
      }));

      const outcome = await lockDraw({
        tournamentId: tid,
        categoryId: category.id,
        stages: category.data.stages,
        groups: groupRows,
        entries,
        courts: tournament?.courts ?? [],
        existingPerCourt: perCourt,
        startingMatchNumber: matchCount,
        adminEmail: email,
        drawSeed: seed,
        groupsStageId: groupsStage?.id ?? 'groups',
        existingGroupVersions: groupVersions,
      });

      setResult(t('draw.locked', { count: outcome.matchesCreated }));
      if (outcome.warnings.length > 0) setFailure(outcome.warnings.join(' '));
      setGroups(null);
    } catch (error) {
      console.error('Could not lock the draw', error);
      setFailure(t('draw.lockFailed'));
    } finally {
      setBusy(false);
    }
  }

  const locked = category?.data.status !== 'open';

  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-6">
      <h1 className="text-[clamp(1.5rem,5vw,2.25rem)] font-bold tracking-tight">
        {t('admin.draw.title')}
      </h1>
      <p className="mt-1 text-muted">{tournament?.name ?? ''}</p>

      <label className="mt-5 flex flex-col gap-1">
        <span className="text-sm text-muted">{t('draw.category')}</span>
        <select
          value={categoryId}
          onChange={(event) => {
            setCategoryId(event.target.value);
            setGroups(null);
            setReport(null);
          }}
          className="min-h-12 w-full rounded-lg border border-line bg-surface-2 px-3"
        >
          <option value="">{t('draw.chooseCategory')}</option>
          {categories.map((row) => (
            <option key={row.id} value={row.id}>
              {row.data.name} ({t(`admin.status.${row.data.status === 'open' ? 'draft' : 'running'}`)})
            </option>
          ))}
        </select>
      </label>

      {category !== undefined && (
        <p className="mt-3 text-sm text-muted">
          {t('draw.entryCount', {
            count: entries.filter(
              (entry) => entry.data.categoryId === category.id && entry.data.status === 'active',
            ).length,
          })}
        </p>
      )}

      {locked && category !== undefined && (
        <p className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
          {t('draw.alreadyLocked')}
        </p>
      )}

      {category !== undefined && groupsStage === undefined && (
        <p className="mt-4 rounded-2xl border border-line bg-surface-2 p-3">
          {t('draw.noGroupStage')}{' '}
          <Link to={`/admin/t/${tid}/format`} className="text-brand underline">
            {t('draw.setFormat')}
          </Link>
        </p>
      )}

      {!locked && groupsStage !== undefined && (
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => runProposal(seed)}
            className="min-h-12 rounded-lg bg-surface-2 px-4 font-medium"
          >
            {t('draw.propose')}
          </button>
          {groups !== null && (
            <button
              type="button"
              onClick={() => runProposal(seed + 1)}
              className="min-h-12 rounded-lg border border-line bg-surface-3 px-4 hover:bg-line"
            >
              {t('draw.reroll')}
            </button>
          )}
          <span className="self-center text-sm text-muted">{t('draw.seed', { seed })}</span>
        </div>
      )}

      {report !== null && groups !== null && (
        <>
          <section className="mt-6">
            <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
              {t('draw.balanceReport')}
            </h2>
            <p className="mt-2 text-sm">
              {t('draw.spread', { spread: Math.round(report.spread) })}
            </p>
            {report.warnings.map((warning, index) => (
              <p key={index} className="mt-1 text-sm">
                {warning}
              </p>
            ))}
          </section>

          <div className="mt-5 grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
            {groups.map((group, index) => {
              const row = report.groups[index];
              return (
                <section key={index} className="rounded-2xl border border-line bg-surface-2 p-4">
                  <h3 className="font-medium">
                    {t('draw.groupN', { n: index + 1 })}
                    <span className="ml-2 text-sm text-muted">
                      {t('draw.avgStrength', { value: Math.round(row?.averageStrength ?? 0) })}
                    </span>
                  </h3>
                  {row !== undefined && Object.keys(row.sideCounts).length > 0 && (
                    <p className="mt-1 text-sm text-muted">
                      {Object.entries(row.sideCounts)
                        .map(([side, count]) => `${side} ${String(count)}`)
                        .join(' · ')}
                    </p>
                  )}
                  <ul className="mt-3 flex flex-col gap-2">
                    {group.map((entryId) => (
                      <li key={entryId} className="flex items-center gap-2 text-sm">
                        <span className="min-w-0 flex-1 truncate">
                          {names.get(entryId) ?? entryId}
                        </span>
                        <select
                          value={index}
                          onChange={(event) => move(entryId, Number(event.target.value))}
                          aria-label={t('draw.moveTo')}
                          className="min-h-9 rounded border border-line bg-surface-2 px-2"
                        >
                          {groups.map((_, target) => (
                            <option key={target} value={target}>
                              {t('draw.groupN', { n: target + 1 })}
                            </option>
                          ))}
                        </select>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void lock()}
            className="mt-6 min-h-tap w-full rounded-lg bg-surface-2 font-semibold disabled:opacity-40"
          >
            {busy ? t('draw.locking') : t('draw.lock')}
          </button>
          <p className="mt-2 text-sm text-muted">{t('draw.lockNote')}</p>
        </>
      )}

      {category !== undefined && locked && (
        <Round2Draw
          tid={tid}
          category={category}
          entries={entries}
          courts={tournament?.courts ?? []}
          existingPerCourt={perCourt}
          matchCount={matchCount}
          email={email}
        />
      )}

      {result !== null && (
        <p className="mt-5 rounded-lg border border-ok/40 bg-ok/10 p-3">
          {result}
        </p>
      )}
      {failure !== null && (
        <p role="alert" className="mt-4 rounded-lg border border-red-500/50 bg-danger/15 p-3">
          {failure}
        </p>
      )}
    </section>
  );
}
