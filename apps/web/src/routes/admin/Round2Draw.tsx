import { onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import {
  deriveTournamentState,
  ordinal,
  proposeRoundTwoGroups,
  type Category,
  type Entry,
  type Group,
  type Match,
} from '@snc/engine';
import { col } from '../../data/firestore.ts';
import { lockRoundTwo, roundTwoStageOf } from '../../data/round2Lock.ts';
import { useDialogs } from '../../components/Dialogs.tsx';
import { useT } from '../../i18n/index.tsx';

interface Row<T> {
  readonly id: string;
  readonly data: T;
}

interface Props {
  readonly tid: string;
  readonly category: Row<Category>;
  readonly entries: readonly Row<Entry>[];
  readonly courts: readonly string[];
  readonly existingPerCourt: Readonly<Record<string, number>>;
  readonly matchCount: number;
  readonly email: string;
}

/**
 * The Round 2 draw of the Doomsday Showdown format.
 *
 * Shown on the draw screen once the category's first draw is locked. Round 2 cannot be
 * drawn until every Round 1 group is finalized, because it takes each group's top three
 * from the table. The proposal is a seeded draw, so a re-roll is a new seed and the same
 * seed always gives the same groups.
 */
export function Round2Draw({ tid, category, entries, courts, existingPerCourt, matchCount, email }: Props) {
  const t = useT();
  const { confirm: ask } = useDialogs();
  const [groups, setGroups] = useState<readonly Row<Group>[]>([]);
  const [matches, setMatches] = useState<readonly Row<Match>[]>([]);
  const [seed, setSeed] = useState(1);
  const [proposed, setProposed] = useState<readonly (readonly string[])[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(
    () =>
      onSnapshot(col.groups(tid), (snapshot) =>
        setGroups(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
      ),
    [tid],
  );
  useEffect(
    () =>
      onSnapshot(col.matches(tid), (snapshot) =>
        setMatches(snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
      ),
    [tid],
  );

  const roundTwo = roundTwoStageOf(category.data.stages);
  const names = useMemo(
    () => new Map(entries.map((entry) => [entry.id, entry.data.displayName])),
    [entries],
  );

  const state = useMemo(
    () => deriveTournamentState({ categories: [category], entries, groups, matches }),
    [category, entries, groups, matches],
  );

  if (roundTwo === undefined || roundTwo.redrawFrom === undefined) return null;

  const sourceId = roundTwo.redrawFrom;
  const sourceGroups = groups
    .filter((group) => group.data.categoryId === category.id && group.data.stageId === sourceId)
    .sort((x, y) => x.data.name.localeCompare(y.data.name));
  const roundTwoGroups = groups.filter(
    (group) => group.data.categoryId === category.id && group.data.stageId === roundTwo.id,
  );

  // Nothing to show until the first draw is locked.
  if (sourceGroups.length === 0) return null;

  const finalized = sourceGroups.filter((group) => group.data.status === 'finalized').length;
  const ranked = sourceGroups.map(
    (group) =>
      state.standings.find((standing) => standing.group.id === group.id)?.rows.map((row) => row.entryId) ?? [],
  );
  const origin = new Map<string, { group: string; rank: number }>();
  sourceGroups.forEach((group, index) => {
    ranked[index]?.forEach((entryId, position) => {
      origin.set(entryId, { group: group.data.name, rank: position + 1 });
    });
  });

  const heading = (
    <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">{t('draw.r2.title')}</h2>
  );

  if (roundTwoGroups.length > 0) {
    return (
      <section className="mt-8">
        {heading}
        <p className="mt-2 rounded-lg border border-ok/40 bg-ok/10 p-3">{t('draw.r2.done')}</p>
        {result !== null && <p className="mt-3 text-sm">{result}</p>}
      </section>
    );
  }

  if (finalized < sourceGroups.length) {
    return (
      <section className="mt-8">
        {heading}
        <p className="mt-2 rounded-lg border border-line bg-surface-2 p-3">
          {t('draw.r2.waiting', { count: sourceGroups.length, done: finalized })}
        </p>
      </section>
    );
  }

  function propose(nextSeed: number) {
    try {
      setProposed(proposeRoundTwoGroups(ranked, nextSeed));
      setSeed(nextSeed);
      setFailure(null);
      setResult(null);
    } catch (error) {
      console.error('Could not propose Round 2', error);
      setFailure(error instanceof Error ? error.message : t('draw.r2.failed'));
    }
  }

  async function lock() {
    if (proposed === null) return;
    if (!(await ask({ message: t('draw.r2.confirm'), confirmLabel: t('draw.r2.lock'), tone: 'danger' }))) return;
    setBusy(true);
    setFailure(null);
    try {
      const outcome = await lockRoundTwo({
        tournamentId: tid,
        categoryId: category.id,
        stages: category.data.stages,
        groups: proposed.map((entryIds, index) => ({
          id: `${category.id}-r2-group-${String(index + 1)}`,
          name: `R2 ${String.fromCharCode(65 + index)}`,
          entryIds,
        })),
        courts,
        existingPerCourt,
        startingMatchNumber: matchCount,
        adminEmail: email,
        drawSeed: seed,
      });
      setResult(t('draw.r2.locked', { count: outcome.matchesCreated }));
      if (outcome.warnings.length > 0) setFailure(outcome.warnings.join(' '));
      setProposed(null);
    } catch (error) {
      console.error('Could not lock Round 2', error);
      setFailure(t('draw.r2.failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8">
      {heading}
      <p className="mt-2 text-sm text-muted">{t('draw.r2.intro')}</p>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => propose(seed)}
          className="min-h-12 rounded-lg bg-surface-2 px-4 font-medium"
        >
          {t('draw.r2.propose')}
        </button>
        {proposed !== null && (
          <button
            type="button"
            onClick={() => propose(seed + 1)}
            className="min-h-12 rounded-lg border border-line bg-surface-3 px-4 hover:bg-line"
          >
            {t('draw.r2.reroll')}
          </button>
        )}
        <span className="self-center text-sm text-muted">{t('draw.seed', { seed })}</span>
      </div>

      {proposed !== null && (
        <>
          <div className="mt-5 grid gap-4 md:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
            {proposed.map((group, index) => (
              <section key={index} className="rounded-2xl border border-line bg-surface-2 p-4">
                <h3 className="font-medium">
                  {t('draw.r2.groupName', { letter: String.fromCharCode(65 + index) })}
                </h3>
                <ul className="mt-3 flex flex-col gap-2">
                  {group.map((entryId) => {
                    const from = origin.get(entryId);
                    return (
                      <li key={entryId} className="text-sm">
                        <span className="block truncate">{names.get(entryId) ?? entryId}</span>
                        {from !== undefined && (
                          <span className="text-muted">
                            {t('draw.r2.from', { group: from.group, rank: ordinal(from.rank) })}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void lock()}
            className="mt-6 min-h-tap w-full rounded-lg bg-surface-2 font-semibold disabled:opacity-40"
          >
            {busy ? t('draw.locking') : t('draw.r2.lock')}
          </button>
        </>
      )}

      {result !== null && <p className="mt-4 rounded-lg border border-ok/40 bg-ok/10 p-3">{result}</p>}
      {failure !== null && (
        <p role="alert" className="mt-4 rounded-lg border border-red-500/50 bg-danger/15 p-3">
          {failure}
        </p>
      )}
    </section>
  );
}
