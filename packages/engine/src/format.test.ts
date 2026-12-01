import { describe, expect, it } from 'vitest';
import {
  groupPlan,
  knockoutPlan,
  planFormat,
  presetNameOf,
  qualifierCount,
  scoringForRound,
  SCORING_PRESETS,
  stagesForFormat,
  suggestGroupCounts,
} from './format.ts';
import type { KnockoutStage, ScoringRules } from './types/stage.ts';

const RULES: ScoringRules = {
  pointsToWin: 21,
  bestOf: 3,
  winBy2: true,
  goldenPointAt: 29,
  changeEndsAt: 11,
};

describe('groupPlan', () => {
  it('splits evenly when it divides', () => {
    expect(groupPlan(16, 4).sizes).toEqual([4, 4, 4, 4]);
  });

  it('spreads the remainder one per group rather than filling the first', () => {
    // The failure this guards: 4,4,4,2 would give two entries a single match all day.
    expect(groupPlan(14, 4).sizes).toEqual([4, 4, 3, 3]);
  });

  it('counts a full round robin in every group', () => {
    // Three groups of four: three times six.
    expect(groupPlan(12, 3).matches).toBe(18);
  });

  it('reports matches per entry as a range when groups are uneven', () => {
    expect(groupPlan(14, 4).matchesPerEntry).toEqual([2, 3]);
  });
});

describe('suggestGroupCounts', () => {
  it('offers only counts that keep groups between three and six', () => {
    // 16 entries: 3 groups (6,5,5), 4 groups (4x4) and 5 groups (4,3,3,3,3) all keep
    // every group between three and six. One group of 16 does not, and nor do 6 groups.
    expect(suggestGroupCounts(16)).toEqual([3, 4, 5]);
  });

  it('never offers nothing, even for a tiny entry list', () => {
    expect(suggestGroupCounts(4)).toEqual([1]);
  });
});

describe('knockoutPlan', () => {
  it('names the rounds a bracket of eight plays', () => {
    expect(knockoutPlan(8, false).rounds).toEqual(['QF', 'SF', 'Final']);
  });

  it('pads to a power of two and counts the byes', () => {
    const plan = knockoutPlan(12, false);
    expect(plan.bracketSize).toBe(16);
    expect(plan.byes).toBe(4);
    expect(plan.rounds).toEqual(['R16', 'QF', 'SF', 'Final']);
  });

  it('counts one match per qualifier less one, plus a third-place match', () => {
    expect(knockoutPlan(8, false).matches).toBe(7);
    expect(knockoutPlan(8, true).matches).toBe(8);
    expect(knockoutPlan(8, true).rounds).toContain('3rd place');
  });

  it('is empty below two qualifiers', () => {
    expect(knockoutPlan(1, false).rounds).toEqual([]);
  });
});

describe('planFormat', () => {
  const choice = {
    groupCount: 4,
    perGroup: 2,
    bestRunnersUp: 0,
    knockout: true,
    thirdPlace: false,
  };

  it('accepts the common club shape: four groups, top two to a knockout of eight', () => {
    const plan = planFormat(16, choice);
    expect(plan.problems).toEqual([]);
    expect(plan.knockout.qualifiers).toBe(8);
    expect(plan.knockout.rounds).toEqual(['QF', 'SF', 'Final']);
    // 4 groups of 4 is 24 group matches, plus 7 knockout matches.
    expect(plan.totalMatches).toBe(31);
  });

  it('rejects taking more from each group than the smallest group holds', () => {
    // 10 entries in 4 groups gives sizes 3,3,2,2, so three per group is impossible.
    const plan = planFormat(10, { ...choice, perGroup: 3 });
    expect(plan.problems.join(' ')).toMatch(/smallest group/);
  });

  it('warns when every entry qualifies, because the groups then decide only seeding', () => {
    const plan = planFormat(8, { ...choice, groupCount: 2, perGroup: 4 });
    expect(plan.problems.join(' ')).toMatch(/every entry qualifies/);
  });

  it('counts best runners-up towards the qualifiers', () => {
    expect(qualifierCount(3, 2, 2)).toBe(8);
  });
});

describe('scoringForRound', () => {
  const stage: KnockoutStage = {
    id: 'knockout',
    order: 2,
    name: 'Knockout',
    type: 'knockout',
    scoring: SCORING_PRESETS.single21,
    minRestSlots: 1,
    noShowMinutes: 10,
    seeding: 'standard',
    thirdPlace: false,
    roundScoring: { Final: RULES },
  };

  it('uses the override for a named round', () => {
    expect(scoringForRound(stage, 'Final').bestOf).toBe(3);
  });

  it('falls back to the stage rules for a round with no override', () => {
    expect(scoringForRound(stage, 'QF').bestOf).toBe(1);
  });

  it('falls back for a stage with no overrides at all, as every older one has', () => {
    const { roundScoring: _omitted, ...plain } = stage;
    expect(scoringForRound(plain, 'Final').bestOf).toBe(1);
  });
});

describe('stagesForFormat', () => {
  it('writes the chosen group count and qualifiers onto the group stage', () => {
    const [groups] = stagesForFormat(
      { groupCount: 4, perGroup: 2, bestRunnersUp: 1, knockout: false, thirdPlace: false },
      RULES,
      RULES,
      {},
      [],
    );
    expect(groups?.type).toBe('groups');
    if (groups?.type !== 'groups') throw new Error('expected a groups stage');
    expect(groups.groupCount).toBe(4);
    // Exactly one of groupCount and groupSize is set (DATA_MODEL.md section 4).
    expect(groups.groupSize).toBeNull();
    expect(groups.qualify).toEqual({ perGroup: 2, bestRunnersUp: 1 });
  });

  it('omits the knockout stage when the category has none', () => {
    const stages = stagesForFormat(
      { groupCount: 2, perGroup: 2, bestRunnersUp: 0, knockout: false, thirdPlace: false },
      RULES,
      RULES,
      {},
      [],
    );
    expect(stages).toHaveLength(1);
  });

  it('keeps a tie-break order that was already set, rather than resetting it', () => {
    const existing = stagesForFormat(
      { groupCount: 2, perGroup: 1, bestRunnersUp: 0, knockout: false, thirdPlace: false },
      RULES,
      RULES,
      {},
      [],
    );
    const tuned = existing.map((stage) =>
      stage.type === 'groups' ? { ...stage, tieBreaks: ['wins', 'pointDiff'] as const } : stage,
    );
    const [groups] = stagesForFormat(
      { groupCount: 3, perGroup: 1, bestRunnersUp: 0, knockout: false, thirdPlace: false },
      RULES,
      RULES,
      {},
      tuned,
    );
    if (groups?.type !== 'groups') throw new Error('expected a groups stage');
    expect(groups.tieBreaks).toEqual(['wins', 'pointDiff']);
    expect(groups.groupCount).toBe(3);
  });

  it('attaches per-round scoring only when there is some', () => {
    const withRounds = stagesForFormat(
      { groupCount: 2, perGroup: 2, bestRunnersUp: 0, knockout: true, thirdPlace: true },
      SCORING_PRESETS.single21,
      SCORING_PRESETS.single21,
      { Final: RULES },
      [],
    );
    const knockout = withRounds.find((stage) => stage.type === 'knockout');
    expect(knockout?.type === 'knockout' && knockout.roundScoring?.Final).toEqual(RULES);

    const without = stagesForFormat(
      { groupCount: 2, perGroup: 2, bestRunnersUp: 0, knockout: true, thirdPlace: false },
      RULES,
      RULES,
      {},
      [],
    );
    const plain = without.find((stage) => stage.type === 'knockout');
    expect(plain?.type === 'knockout' && 'roundScoring' in plain).toBe(false);
  });
});

describe('presetNameOf', () => {
  it('recognises a rule set that matches a preset', () => {
    expect(presetNameOf(SCORING_PRESETS.single21)).toBe('single21');
  });

  it('returns null once an admin has tuned a value by hand', () => {
    expect(presetNameOf({ ...SCORING_PRESETS.single21, pointsToWin: 19 })).toBeNull();
  });
});
