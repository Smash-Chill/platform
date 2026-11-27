// Planning a category's format once the entries are known (ENGINE.md section 12).
//
// The point of this module is a sequencing problem the owner raised on 27 November 2026:
// an admin cannot say how many groups to run until registration closes, because the
// answer depends entirely on how many entries turned up. So the format is not chosen when
// the tournament is created. It is chosen here, from a real entry count, and only then
// written onto the category.
//
// Everything is pure: given an entry count, these functions say what is possible, what
// each option produces, and what is wrong with a choice. The screen only renders it.

import { nextPowerOfTwo, roundName } from './bracket.ts';
import type { KnockoutStage, ScoringRules, StageConfig } from './types/stage.ts';

/** A group stage split into concrete groups. */
export interface GroupPlan {
  readonly groupCount: number;
  /** One size per group, largest first; they sum to the entry count. */
  readonly sizes: readonly number[];
  /** Matches played in the whole stage, if every group is a full round robin. */
  readonly matches: number;
  /** Matches one entry plays, as a low and a high when groups are uneven. */
  readonly matchesPerEntry: readonly [number, number];
}

/**
 * Split `entryCount` entries into `groupCount` groups as evenly as possible.
 *
 * Even groups matter more than round numbers: with 14 entries in 4 groups the sizes are
 * 4, 4, 3, 3, never 4, 4, 4, 2, because an entry in a group of 2 plays one match all day.
 */
export function groupPlan(entryCount: number, groupCount: number): GroupPlan {
  if (groupCount < 1 || entryCount < 1) {
    return { groupCount, sizes: [], matches: 0, matchesPerEntry: [0, 0] };
  }
  const base = Math.floor(entryCount / groupCount);
  const remainder = entryCount % groupCount;
  const sizes = Array.from({ length: groupCount }, (_, index) =>
    index < remainder ? base + 1 : base,
  );
  const matches = sizes.reduce((total, size) => total + (size * (size - 1)) / 2, 0);
  const nonEmpty = sizes.filter((size) => size > 0);
  const low = nonEmpty.length === 0 ? 0 : Math.min(...nonEmpty) - 1;
  const high = nonEmpty.length === 0 ? 0 : Math.max(...nonEmpty) - 1;
  return {
    groupCount,
    sizes,
    matches,
    matchesPerEntry: [Math.max(0, low), Math.max(0, high)],
  };
}

/**
 * The group counts worth offering for this many entries.
 *
 * Bounded by playability rather than arithmetic: a group smaller than 3 gives its entries
 * a single match, and a group larger than 6 means 15 matches in that group alone, which
 * will not finish in an evening on a shared court.
 */
export function suggestGroupCounts(entryCount: number): readonly number[] {
  const counts: number[] = [];
  for (let groupCount = 1; groupCount <= Math.floor(entryCount / 3); groupCount += 1) {
    const plan = groupPlan(entryCount, groupCount);
    const smallest = Math.min(...plan.sizes);
    const largest = Math.max(...plan.sizes);
    if (smallest >= 3 && largest <= 6) counts.push(groupCount);
  }
  // Never offer nothing: with fewer than six entries a single group is the only sane split.
  return counts.length > 0 ? counts : [1];
}

/** How many entries reach the knockout, and what that bracket looks like. */
export interface KnockoutPlan {
  readonly qualifiers: number;
  /** The bracket is padded to a power of two; the difference is byes. */
  readonly bracketSize: number;
  readonly byes: number;
  /** Round names in playing order, for example R16, QF, SF, Final. */
  readonly rounds: readonly string[];
  readonly matches: number;
}

/**
 * What a knockout of this many qualifiers produces.
 *
 * Round names come from the bracket module, so a per-round scoring rule keyed by name
 * here matches the name the draw lock will stamp on the match.
 */
export function knockoutPlan(qualifiers: number, thirdPlace: boolean): KnockoutPlan {
  if (qualifiers < 2) {
    return { qualifiers, bracketSize: 0, byes: 0, rounds: [], matches: 0 };
  }
  const bracketSize = nextPowerOfTwo(qualifiers);
  const rounds: string[] = [];
  for (let entering = bracketSize; entering >= 2; entering /= 2) rounds.push(roundName(entering));
  if (thirdPlace) rounds.push('3rd place');
  // A knockout of n qualifiers is n-1 matches however the byes fall, plus a third place.
  return {
    qualifiers,
    bracketSize,
    byes: bracketSize - qualifiers,
    rounds,
    matches: qualifiers - 1 + (thirdPlace ? 1 : 0),
  };
}

/** Entries that qualify from a group stage, given the per-group and runner-up settings. */
export function qualifierCount(
  groupCount: number,
  perGroup: number,
  bestRunnersUp: number,
): number {
  return Math.max(0, groupCount * perGroup + bestRunnersUp);
}

export interface FormatChoice {
  readonly groupCount: number;
  readonly perGroup: number;
  readonly bestRunnersUp: number;
  readonly knockout: boolean;
  readonly thirdPlace: boolean;
}

/** A whole category's format, as a plan the screen shows before anything is saved. */
export interface FormatPlan {
  readonly entryCount: number;
  readonly groups: GroupPlan;
  readonly knockout: KnockoutPlan;
  readonly totalMatches: number;
  /** Empty means the format can be saved. */
  readonly problems: readonly string[];
}

/**
 * Check a choice against the entries and say, in words an admin can act on, what is
 * wrong with it.
 */
export function planFormat(entryCount: number, choice: FormatChoice): FormatPlan {
  const groups = groupPlan(entryCount, choice.groupCount);
  const qualifiers = choice.knockout
    ? qualifierCount(choice.groupCount, choice.perGroup, choice.bestRunnersUp)
    : 0;
  const knockout = knockoutPlan(qualifiers, choice.knockout && choice.thirdPlace);

  const problems: string[] = [];
  const smallest = groups.sizes.length === 0 ? 0 : Math.min(...groups.sizes);
  if (entryCount < 2) problems.push('needs at least two entries');
  if (entryCount >= 2 && smallest < 2) problems.push('a group would have fewer than two entries');
  if (choice.knockout) {
    if (smallest > 0 && choice.perGroup > smallest) {
      problems.push('more qualify from each group than the smallest group has entries');
    }
    if (qualifiers > entryCount) problems.push('more qualifiers than entries');
    if (qualifiers < 2) problems.push('a knockout needs at least two qualifiers');
    // Every entry reaching the knockout makes the group stage decide nothing but seeding.
    if (entryCount > 2 && qualifiers === entryCount) {
      problems.push('every entry qualifies, so the groups decide only the seeding');
    }
  }

  return { entryCount, groups, knockout, totalMatches: groups.matches + knockout.matches, problems };
}

/**
 * The scoring rules for one knockout round.
 *
 * A club runs the group stage fast (often a single game to 21 with a golden point) and
 * the later rounds properly (best of three with deuce), so a knockout stage carries
 * optional per-round overrides keyed by round name. Anything not overridden uses the
 * stage's own rules, which is what every tournament created before this had.
 */
export function scoringForRound(stage: KnockoutStage, round: string): ScoringRules {
  return stage.roundScoring?.[round] ?? stage.scoring;
}

/** Named rule sets an admin picks from, rather than typing five numbers each time. */
export const SCORING_PRESETS = {
  /** BWF standard (D-14). */
  standard: {
    pointsToWin: 21,
    bestOf: 3,
    winBy2: true,
    goldenPointAt: 29,
    changeEndsAt: 11,
  },
  /** One game to 21, golden point at 29: the usual club group-stage format. */
  single21: {
    pointsToWin: 21,
    bestOf: 1,
    winBy2: true,
    goldenPointAt: 29,
    changeEndsAt: null,
  },
  /** One game to 21, first to 21, no deuce: the fastest option. */
  single21NoDeuce: {
    pointsToWin: 21,
    bestOf: 1,
    winBy2: false,
    goldenPointAt: null,
    changeEndsAt: null,
  },
  /** One game to 15, for a crowded schedule. */
  single15: {
    pointsToWin: 15,
    bestOf: 1,
    winBy2: true,
    goldenPointAt: 21,
    changeEndsAt: null,
  },
  /** Best of three to 15, a common compromise for the later rounds. */
  bestOf3To15: {
    pointsToWin: 15,
    bestOf: 3,
    winBy2: true,
    goldenPointAt: 21,
    changeEndsAt: 8,
  },
} as const satisfies Readonly<Record<string, ScoringRules>>;

export type ScoringPresetName = keyof typeof SCORING_PRESETS;

export const SCORING_PRESET_NAMES = Object.keys(SCORING_PRESETS) as readonly ScoringPresetName[];

/** The preset a rule set matches, or null when an admin has tuned it by hand. */
export function presetNameOf(rules: ScoringRules): ScoringPresetName | null {
  for (const name of SCORING_PRESET_NAMES) {
    const preset = SCORING_PRESETS[name];
    if (
      preset.pointsToWin === rules.pointsToWin &&
      preset.bestOf === rules.bestOf &&
      preset.winBy2 === rules.winBy2 &&
      preset.goldenPointAt === rules.goldenPointAt &&
      preset.changeEndsAt === rules.changeEndsAt
    ) {
      return name;
    }
  }
  return null;
}

/**
 * Turn a saved format into the stages a category stores.
 *
 * Anything the admin did not choose here is carried over from the stage that is already
 * on the category, so editing the format does not silently reset a tie-break order or a
 * draw method that was set deliberately.
 */
export function stagesForFormat(
  choice: FormatChoice,
  leagueScoring: ScoringRules,
  knockoutScoring: ScoringRules,
  roundScoring: Readonly<Record<string, ScoringRules>>,
  existing: readonly StageConfig[],
): readonly StageConfig[] {
  const previous = existing.find((stage) => stage.type === 'groups' || stage.type === 'league');
  const previousKnockout = existing.find(
    (stage): stage is KnockoutStage => stage.type === 'knockout',
  );

  const groups: StageConfig = {
    id: previous?.id ?? 'groups',
    order: 1,
    name: previous?.name ?? 'Group stage',
    type: 'groups',
    scoring: leagueScoring,
    minRestSlots: previous?.minRestSlots ?? 1,
    noShowMinutes: previous?.noShowMinutes ?? 10,
    matchesPerEntry: 'full',
    drawMethod: previous !== undefined && 'drawMethod' in previous ? previous.drawMethod : 'snake',
    drawConstraints:
      previous !== undefined && 'drawConstraints' in previous
        ? previous.drawConstraints
        : { separateSeeds: true, balanceSides: true },
    qualify: { perGroup: choice.perGroup, bestRunnersUp: choice.bestRunnersUp },
    tieBreaks:
      previous !== undefined && 'tieBreaks' in previous
        ? previous.tieBreaks
        : ['wins', 'headToHead', 'pointDiff', 'pointsFor', 'admin'],
    walkoverScoring:
      previous !== undefined && 'walkoverScoring' in previous ? previous.walkoverScoring : 'winOnly',
    groupCount: choice.groupCount,
    groupSize: null,
  };

  if (!choice.knockout) return [groups];

  const knockout: KnockoutStage = {
    id: previousKnockout?.id ?? 'knockout',
    order: 2,
    name: previousKnockout?.name ?? 'Knockout',
    type: 'knockout',
    scoring: knockoutScoring,
    minRestSlots: previousKnockout?.minRestSlots ?? 1,
    noShowMinutes: previousKnockout?.noShowMinutes ?? 10,
    seeding: previousKnockout?.seeding ?? 'standard',
    thirdPlace: choice.thirdPlace,
    ...(Object.keys(roundScoring).length === 0 ? {} : { roundScoring }),
  };
  return [groups, knockout];
}
