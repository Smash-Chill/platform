// Stage configuration, stored inside categories and templates (DATA_MODEL.md section 4).
// A match keeps a copy of the scoring rules taken at draw lock (non-negotiable 7), so
// changing a template later can never alter a match that has already been played.

import type { CategoryKind, GenderRule, Instant, Level, StageId } from './common.ts';

export const BEST_OF_VALUES = [1, 3, 5] as const;
export type BestOf = (typeof BEST_OF_VALUES)[number];

/**
 * One stage's scoring rules. This is the shape snapshotted onto every match.
 *
 * `goldenPointAt` and `changeEndsAt` are null when the rule does not apply, rather than
 * absent, so a snapshot always has every field and the engine never has to guess.
 *
 * BWF default (D-14): 21 points, best of 3, win by two, golden point at 29, change ends
 * at 11 in the decider.
 */
export interface ScoringRules {
  readonly pointsToWin: number;
  readonly bestOf: BestOf;
  /** Deuce on. With this off, the first side to reach pointsToWin wins. */
  readonly winBy2: boolean;
  /** At this score for both sides, the next point wins. Null means no cap. */
  readonly goldenPointAt: number | null;
  /** Change ends when the decider first reaches this score. Null means never. */
  readonly changeEndsAt: number | null;
}

export const DRAW_METHODS = ['snake', 'potRandom', 'random'] as const;
export type DrawMethod = (typeof DRAW_METHODS)[number];

export const TIE_BREAKS = [
  'wins',
  'headToHead',
  'pointDiff',
  'pointsFor',
  'gameDiff',
  'admin',
] as const;
/** Applied in the order listed on the stage. `admin` means a human decides. */
export type TieBreak = (typeof TIE_BREAKS)[number];

export const WALKOVER_SCORINGS = ['winOnly', 'fullGames'] as const;
/** Default winOnly, so a walkover does not distort point difference (D-12). */
export type WalkoverScoring = (typeof WALKOVER_SCORINGS)[number];

export const SEEDINGS = ['standard', 'crossover', 'random'] as const;
export type Seeding = (typeof SEEDINGS)[number];

export const STAGE_TYPES = ['league', 'groups', 'knockout'] as const;
export type StageType = (typeof STAGE_TYPES)[number];

/** `'full'` means a full round robin. */
export type MatchesPerEntry = number | 'full';

export interface DrawConstraints {
  readonly separateSeeds: boolean;
  readonly balanceSides: boolean;
}

export interface QualifyConfig {
  readonly perGroup: number;
  readonly bestRunnersUp: number;
}

interface StageBase {
  readonly id: StageId;
  readonly order: number;
  readonly name: string;
  readonly scoring: ScoringRules;
  /** A walkover may be declared after this many minutes. */
  readonly noShowMinutes: number;
}

/** Fields shared by the two round-robin stage types. */
interface RoundRobinStageBase extends StageBase {
  readonly matchesPerEntry: MatchesPerEntry;
  readonly drawMethod: DrawMethod;
  readonly drawConstraints: DrawConstraints;
  readonly qualify: QualifyConfig;
  readonly tieBreaks: readonly TieBreak[];
  readonly walkoverScoring: WalkoverScoring;
}

export interface LeagueStage extends RoundRobinStageBase {
  readonly type: 'league';
}

/**
 * Exactly one of groupCount or groupSize is set; the other is null. DATA_MODEL.md
 * section 4 says "one of the two", and P2.11 validation rejects a stage that sets both
 * or neither.
 */
export interface GroupsStage extends RoundRobinStageBase {
  readonly type: 'groups';
  readonly groupCount: number | null;
  readonly groupSize: number | null;
  /**
   * Set on a second group round that is drawn again from the qualifiers of this earlier
   * groups stage (Doomsday Showdown). Such a stage is not part of the first draw lock: its
   * groups, fixtures and the knockout after it are created by the Round 2 draw, once the
   * earlier groups are finalized. Absent on every other format.
   */
  readonly redrawFrom?: StageId;
}

export interface KnockoutStage extends StageBase {
  readonly type: 'knockout';
  readonly seeding: Seeding;
  readonly thirdPlace: boolean;
  /**
   * Six qualifiers play quarter-finals 1 v 6, 2 v 5, 3 v 4; the three winners and the
   * best losing quarter-finalist (smallest margin) reach the semi-finals. Absent means
   * an ordinary bracket.
   */
  readonly bestLoser?: boolean;
  /**
   * Scoring rules for named rounds, overriding `scoring` for those rounds only.
   *
   * Keys are the round names the bracket produces: Final, SF, QF, R16, "Round of 32",
   * "3rd place". A club typically runs the group stage as one fast game and the later
   * rounds as best of three, so the rules differ by round rather than by stage. Absent
   * on every tournament created before this existed, and absent means "use scoring".
   */
  readonly roundScoring?: Readonly<Record<string, ScoringRules>>;
}

/** Discriminated on `type`, so a switch over it is exhaustive. */
export type StageConfig = LeagueStage | GroupsStage | KnockoutStage;

/** A category as it appears inside a template: the category document without status. */
export interface CategoryConfig {
  readonly name: string;
  readonly kind: CategoryKind;
  readonly genderRule: GenderRule;
  readonly levelRule?: readonly Level[];
  readonly maxEntries?: number;
  readonly stages: readonly StageConfig[];
}

export interface Template {
  readonly name: string;
  readonly description: string;
  readonly categories: readonly CategoryConfig[];
  /** Checked on import for compatibility. */
  readonly schemaVersion: number;
  /** Increases on every edit. */
  readonly version: number;
  readonly updatedBy: string;
  readonly updatedAt: Instant;
}
