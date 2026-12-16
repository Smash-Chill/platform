import { onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import {
  planFormat,
  presetNameOf,
  stagesForFormat,
  suggestGroupCounts,
  groupPlan,
  SCORING_PRESETS,
  SCORING_PRESET_NAMES,
  type Category,
  type Entry,
  type ScoringPresetName,
  type ScoringRules,
  type Tournament,
} from '@snc/engine';
import { AdminGate } from '../../components/AdminGate.tsx';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  Chips,
  Empty,
  Field,
  PageHeader,
  SectionTitle,
  Select,
} from '../../components/ui.tsx';
import { col, ref } from '../../data/firestore.ts';
import { FormatLockedError, saveFormat } from '../../data/format.ts';
import { useT } from '../../i18n/index.tsx';

interface Row<T> {
  readonly id: string;
  readonly data: T;
}

/**
 * Format (UI_SPEC.md section 4).
 *
 * This screen exists because of a sequencing problem: an admin cannot say how many groups
 * to run before registration closes, because the answer depends on how many entries turn
 * up. So the tournament is created with only its name, dates and categories, and the
 * shape of each category is decided here, against a real entry count, before the draw.
 *
 * Every number shown is derived by the engine from the entry count and the current
 * choice. Nothing is saved until "Save format", and nothing can be saved once the draw is
 * locked, because by then each match carries its own copy of the rules.
 */
export function AdminFormat() {
  return <AdminGate>{(session) => <Format email={session.email} />}</AdminGate>;
}

function Format({ email }: { readonly email: string }) {
  const t = useT();
  const { tid = '' } = useParams();
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [categories, setCategories] = useState<readonly Row<Category>[]>([]);
  const [entries, setEntries] = useState<readonly Row<Entry>[]>([]);
  const [categoryId, setCategoryId] = useState('');

  const [groupCount, setGroupCount] = useState(0);
  const [perGroup, setPerGroup] = useState(2);
  const [bestRunnersUp, setBestRunnersUp] = useState(0);
  const [knockout, setKnockout] = useState(true);
  const [thirdPlace, setThirdPlace] = useState(false);
  const [groupPreset, setGroupPreset] = useState<ScoringPresetName>('single21');
  const [knockoutPreset, setKnockoutPreset] = useState<ScoringPresetName>('standard');
  const [roundPresets, setRoundPresets] = useState<Readonly<Record<string, ScoringPresetName>>>({});

  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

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

  const category = categories.find((row) => row.id === categoryId) ?? null;
  const locked = category !== null && category.data.status !== 'open';
  // This screen edits one group round plus a knockout; a format with a second group round
  // is fixed by its template, so it is shown here but not edited.
  const isDoomsday =
    category?.data.stages.some((stage) => stage.type === 'groups' && stage.redrawFrom !== undefined) ?? false;

  /** A withdrawn entry is not in the draw, so it does not decide the shape either. */
  const entryCount = entries.filter(
    (entry) => entry.data.categoryId === categoryId && entry.data.status === 'active',
  ).length;

  const options = useMemo(() => suggestGroupCounts(entryCount), [entryCount]);

  /**
   * Load the category's current format when one is picked, so the screen opens on what is
   * saved rather than on defaults. Derived from the selection rather than written from an
   * effect, which is what the set-state-in-effect lint rule is there to prevent.
   */
  const savedChoice = useMemo(() => {
    const stages = category?.data.stages ?? [];
    const groups = stages.find((stage) => stage.type === 'groups' || stage.type === 'league');
    const knock = stages.find((stage) => stage.type === 'knockout');
    return {
      groupCount:
        groups !== undefined && 'groupCount' in groups && groups.groupCount !== null
          ? groups.groupCount
          : null,
      perGroup: groups !== undefined && 'qualify' in groups ? groups.qualify.perGroup : 2,
      bestRunnersUp: groups !== undefined && 'qualify' in groups ? groups.qualify.bestRunnersUp : 0,
      knockout: knock !== undefined,
      thirdPlace: knock?.type === 'knockout' ? knock.thirdPlace : false,
      groupScoring: groups?.scoring,
      knockoutScoring: knock?.scoring,
      roundScoring: knock?.type === 'knockout' ? (knock.roundScoring ?? {}) : {},
    };
  }, [category]);

  // Until the admin changes something, show what is saved; after that, show their edits.
  const effective = touched
    ? { groupCount, perGroup, bestRunnersUp, knockout, thirdPlace }
    : {
        groupCount: savedChoice.groupCount ?? options[Math.floor(options.length / 2)] ?? 1,
        perGroup: savedChoice.perGroup,
        bestRunnersUp: savedChoice.bestRunnersUp,
        knockout: savedChoice.knockout,
        thirdPlace: savedChoice.thirdPlace,
      };

  const groupRules: ScoringRules = touched
    ? SCORING_PRESETS[groupPreset]
    : (savedChoice.groupScoring ?? SCORING_PRESETS.single21);
  const knockoutRules: ScoringRules = touched
    ? SCORING_PRESETS[knockoutPreset]
    : (savedChoice.knockoutScoring ?? SCORING_PRESETS.standard);

  const plan = planFormat(entryCount, effective);
  const smallestGroup =
    plan.groups.sizes.length === 0 ? 0 : Math.min(...plan.groups.sizes);

  function change(next: Partial<typeof effective>) {
    if (!touched) {
      // First edit: adopt everything currently shown, then apply the change on top.
      setGroupCount(effective.groupCount);
      setPerGroup(effective.perGroup);
      setBestRunnersUp(effective.bestRunnersUp);
      setKnockout(effective.knockout);
      setThirdPlace(effective.thirdPlace);
      setGroupPreset(presetNameOf(groupRules) ?? 'single21');
      setKnockoutPreset(presetNameOf(knockoutRules) ?? 'standard');
      setTouched(true);
    }
    if (next.groupCount !== undefined) setGroupCount(next.groupCount);
    if (next.perGroup !== undefined) setPerGroup(next.perGroup);
    if (next.bestRunnersUp !== undefined) setBestRunnersUp(next.bestRunnersUp);
    if (next.knockout !== undefined) setKnockout(next.knockout);
    if (next.thirdPlace !== undefined) setThirdPlace(next.thirdPlace);
    setSaved(null);
  }

  /** Per-round rules, falling back to the knockout rules for any round not overridden. */
  function rulesForRound(round: string): ScoringRules {
    const chosen = roundPresets[round];
    if (chosen !== undefined) return SCORING_PRESETS[chosen];
    const stored = savedChoice.roundScoring[round];
    return stored ?? knockoutRules;
  }

  async function save() {
    if (category === null) return;
    setBusy(true);
    setFailure(null);
    try {
      // Only rounds that differ from the knockout default are stored, so the saved format
      // stays readable and a later change to the default still reaches them.
      const roundScoring: Record<string, ScoringRules> = {};
      if (effective.knockout) {
        for (const round of plan.knockout.rounds) {
          const rules = rulesForRound(round);
          if (presetNameOf(rules) !== presetNameOf(knockoutRules)) roundScoring[round] = rules;
        }
      }
      const stages = stagesForFormat(
        effective,
        groupRules,
        knockoutRules,
        roundScoring,
        category.data.stages,
      );
      const summary = t('format.auditSummary', {
        groups: effective.groupCount,
        qualifiers: plan.knockout.qualifiers,
      });
      await saveFormat({
        tournamentId: tid,
        categoryId,
        stages,
        summary,
        adminEmail: email,
      });
      setSaved(t('format.saved'));
      setTouched(false);
      setRoundPresets({});
    } catch (error) {
      setFailure(error instanceof FormatLockedError ? t('format.lockedError') : t('format.failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-6">
      <PageHeader
        above={tournament?.name ?? ''}
        title={t('admin.format.title')}
        sub={t('format.intro')}
        actions={
          categoryId === '' ? undefined : (
            <ButtonLink to={`/admin/t/${tid}/draw`} variant="secondary">
              {t('format.toDraw')}
            </ButtonLink>
          )
        }
      />

      <Card className="mt-5 border-brand/25">
        <SectionTitle>{t('format.howTitle')}</SectionTitle>
        <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-muted">
          <li>{t('format.how1')}</li>
          <li>{t('format.how2')}</li>
          <li>{t('format.how3')}</li>
        </ol>
      </Card>

      <div className="mt-6">
        <Field label={t('draw.category')}>
          <Select
            value={categoryId}
            onChange={(event) => {
              setCategoryId(event.target.value);
              setTouched(false);
              setRoundPresets({});
              setSaved(null);
            }}
          >
            <option value="">{t('draw.chooseCategory')}</option>
            {categories.map((row) => (
              <option key={row.id} value={row.id}>
                {row.data.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {category === null ? (
        <div className="mt-6">
          <Empty>{t('format.pickCategory')}</Empty>
        </div>
      ) : (
        <>
          <Card className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
            <div>
              <div className="text-3xl font-bold tabular">{entryCount}</div>
              <div className="text-sm text-muted">{t('format.approvedEntries')}</div>
            </div>
            {locked && <Badge tone="warn">{t('format.lockedBadge')}</Badge>}
            {entryCount === 0 && (
              <Link to={`/admin/t/${tid}/entries`} className="text-sm text-brand underline">
                {t('format.goApprove')}
              </Link>
            )}
          </Card>

          {isDoomsday ? (
            <Card className="mt-5">
              <SectionTitle>{t('format.doomsday.title')}</SectionTitle>
              <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-muted">
                <li>{t('format.doomsday.r1')}</li>
                <li>{t('format.doomsday.r2')}</li>
                <li>{t('format.doomsday.ko')}</li>
              </ol>
              <p className="mt-3 text-sm">{t('format.doomsday.total')}</p>
              {entryCount !== 16 && (
                <p className="mt-2 text-sm text-danger">{t('format.doomsday.needs16', { count: entryCount })}</p>
              )}
              <p className="mt-3 text-sm text-muted">{t('format.doomsday.note')}</p>
              <ButtonLink to={`/admin/t/${tid}/draw`} className="mt-4">
                {t('format.toDraw')}
              </ButtonLink>
            </Card>
          ) : entryCount < 2 ? (
            <div className="mt-5">
              <Empty>{t('format.needEntries')}</Empty>
            </div>
          ) : (
            <>
              <section className="mt-7">
                <SectionTitle>{t('format.groupsTitle')}</SectionTitle>
                <p className="mt-2 text-sm text-muted">{t('format.groupsHelp')}</p>
                <div className="mt-3">
                  <Chips
                    label={t('format.groupCount')}
                    value={String(effective.groupCount)}
                    onChange={(value) => change({ groupCount: Number(value) })}
                    options={options.map((count) => ({
                      value: String(count),
                      label: t('format.nGroupsOf', {
                        n: count,
                        sizes: groupPlan(entryCount, count).sizes.join(','),
                      }),
                    }))}
                  />
                </div>
                <p className="mt-3 text-sm">
                  {t('format.sizes', { sizes: plan.groups.sizes.join(', ') })}
                  {' · '}
                  {plan.groups.matchesPerEntry[0] === plan.groups.matchesPerEntry[1]
                    ? t('format.eachPlays', { n: plan.groups.matchesPerEntry[0] })
                    : t('format.eachPlaysRange', {
                        low: plan.groups.matchesPerEntry[0],
                        high: plan.groups.matchesPerEntry[1],
                      })}
                </p>
                <p className="mt-1 text-sm text-muted">{t('format.roundRobinNote')}</p>
                <div className="mt-4">
                  <Field label={t('format.groupScoring')}>
                    <Select
                      value={presetNameOf(groupRules) ?? 'single21'}
                      onChange={(event) => {
                        change({});
                        setGroupPreset(event.target.value as ScoringPresetName);
                      }}
                    >
                      {SCORING_PRESET_NAMES.map((name) => (
                        <option key={name} value={name}>
                          {t(`preset.${name}` as 'preset.standard')}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
              </section>

              <section className="mt-8">
                <SectionTitle>{t('format.knockoutTitle')}</SectionTitle>
                <label className="mt-3 flex min-h-12 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={effective.knockout}
                    onChange={(event) => change({ knockout: event.target.checked })}
                    className="size-5 accent-brand"
                  />
                  <span>{t('format.hasKnockout')}</span>
                </label>

                {effective.knockout && (
                  <>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <Field label={t('format.perGroup')} hint={t('format.perGroupHint')}>
                        <Select
                          value={String(effective.perGroup)}
                          onChange={(event) => change({ perGroup: Number(event.target.value) })}
                        >
                          {Array.from(
                            { length: Math.max(1, smallestGroup) },
                            (_, index) => index + 1,
                          ).map((n) => (
                            <option key={n} value={n}>
                              {t('format.topN', { n })}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field
                        label={t('format.bestRunnersUp')}
                        hint={t('format.bestRunnersUpHint')}
                      >
                        <Select
                          value={String(effective.bestRunnersUp)}
                          onChange={(event) =>
                            change({ bestRunnersUp: Number(event.target.value) })
                          }
                        >
                          {[0, 1, 2, 3, 4].map((n) => (
                            <option key={n} value={n}>
                              {String(n)}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>

                    <label className="mt-3 flex min-h-12 items-center gap-3">
                      <input
                        type="checkbox"
                        checked={effective.thirdPlace}
                        onChange={(event) => change({ thirdPlace: event.target.checked })}
                        className="size-5 accent-brand"
                      />
                      <span>{t('format.thirdPlace')}</span>
                    </label>

                    {plan.knockout.rounds.length > 0 && (
                      <>
                        <p className="mt-4 text-sm">
                          {t('format.qualifiersLine', {
                            qualifiers: plan.knockout.qualifiers,
                            bracket: plan.knockout.bracketSize,
                          })}
                          {plan.knockout.byes > 0 &&
                            ` · ${t('format.byes', { n: plan.knockout.byes })}`}
                        </p>

                        <div className="mt-3 flex flex-col gap-2">
                          {plan.knockout.rounds.map((round) => (
                            <div
                              key={round}
                              className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface-2 px-3 py-2"
                            >
                              <span className="min-w-20 font-semibold">{round}</span>
                              <Select
                                aria-label={t('format.rulesFor', { round })}
                                className="ml-auto max-w-xs"
                                value={presetNameOf(rulesForRound(round)) ?? knockoutPreset}
                                onChange={(event) => {
                                  change({});
                                  setRoundPresets((previous) => ({
                                    ...previous,
                                    [round]: event.target.value as ScoringPresetName,
                                  }));
                                }}
                              >
                                {SCORING_PRESET_NAMES.map((name) => (
                                  <option key={name} value={name}>
                                    {t(`preset.${name}` as 'preset.standard')}
                                  </option>
                                ))}
                              </Select>
                            </div>
                          ))}
                        </div>
                        <p className="mt-2 text-sm text-muted">{t('format.perRoundNote')}</p>
                      </>
                    )}
                  </>
                )}
              </section>

              <Card className="mt-8">
                <SectionTitle>{t('format.summaryTitle')}</SectionTitle>
                <p className="mt-2 text-lg">
                  {t('format.summary', {
                    groups: effective.groupCount,
                    groupMatches: plan.groups.matches,
                    knockoutMatches: plan.knockout.matches,
                    total: plan.totalMatches,
                  })}
                </p>
                {plan.problems.length > 0 && (
                  <ul className="mt-3 flex flex-col gap-1" role="alert">
                    {plan.problems.map((problem) => (
                      <li key={problem} className="text-sm text-danger">
                        {problem}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Button
                  variant="primary"
                  size="lg"
                  disabled={busy || locked || plan.problems.length > 0}
                  onClick={() => void save()}
                >
                  {busy ? t('format.saving') : t('format.save')}
                </Button>
                {saved !== null && (
                  <span className="text-ok" role="status">
                    {saved}
                  </span>
                )}
                {failure !== null && (
                  <span className="text-danger" role="alert">
                    {failure}
                  </span>
                )}
              </div>
              {locked && <p className="mt-2 text-sm text-muted">{t('format.lockedNote')}</p>}
            </>
          )}
        </>
      )}
    </section>
  );
}
