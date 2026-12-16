// Template defaults and storage (P6.3, D-14).

import { addDoc, deleteDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  TEMPLATE_SCHEMA_VERSION,
  type CategoryConfig,
  type ScoringRules,
  type StageConfig,
  type Template,
} from '@snc/engine';
import { col, ref } from './firestore.ts';

/** BWF: 21 points, best of 3, deuce on, golden point at 29, change ends at 11 (D-14). */
export const BWF_SCORING: ScoringRules = {
  pointsToWin: 21,
  bestOf: 3,
  winBy2: true,
  goldenPointAt: 29,
  changeEndsAt: 11,
};

/** Quick club: 15 points, best of 1, deuce off (D-14). */
export const QUICK_SCORING: ScoringRules = {
  pointsToWin: 15,
  bestOf: 1,
  winBy2: false,
  goldenPointAt: null,
  changeEndsAt: null,
};

function groupsStage(scoring: ScoringRules, groupCount: number): StageConfig {
  return {
    id: 'groups',
    order: 1,
    name: 'Groups',
    type: 'groups',
    scoring,
    noShowMinutes: 10,
    groupCount,
    groupSize: null,
    matchesPerEntry: 'full',
    drawMethod: 'snake',
    drawConstraints: { separateSeeds: true, balanceSides: true },
    qualify: { perGroup: 2, bestRunnersUp: 0 },
    tieBreaks: ['wins', 'headToHead', 'pointDiff', 'admin'],
    walkoverScoring: 'winOnly',
  };
}

function knockoutStage(scoring: ScoringRules): StageConfig {
  return {
    id: 'ko',
    order: 2,
    name: 'Knockout',
    type: 'knockout',
    scoring,
    noShowMinutes: 10,
    seeding: 'standard',
    thirdPlace: true,
  };
}

/** Doomsday Showdown: one game, first to 21, no deuce. */
export const DOOMSDAY_SCORING: ScoringRules = {
  pointsToWin: 21,
  bestOf: 1,
  winBy2: false,
  goldenPointAt: null,
  changeEndsAt: null,
};

/**
 * Doomsday Showdown 5.0: 16 teams, four groups of four (top three go on), three groups of
 * four (top two go on), then quarter-finals, semi-finals and a final, all single games.
 * The second group round is drawn again after the first, so it is not part of the first
 * draw lock (see `redrawFrom`).
 */
function doomsdayStages(): readonly StageConfig[] {
  const roundRobin = {
    type: 'groups' as const,
    scoring: DOOMSDAY_SCORING,
    noShowMinutes: 10,
    groupSize: null,
    matchesPerEntry: 'full' as const,
    drawMethod: 'snake' as const,
    drawConstraints: { separateSeeds: true, balanceSides: false },
    tieBreaks: ['wins', 'headToHead', 'pointDiff', 'admin'] as const,
    walkoverScoring: 'winOnly' as const,
  };
  return [
    {
      ...roundRobin,
      id: 'groups',
      order: 1,
      name: 'Round 1',
      groupCount: 4,
      qualify: { perGroup: 3, bestRunnersUp: 0 },
    },
    {
      ...roundRobin,
      id: 'groups2',
      order: 2,
      name: 'Round 2',
      groupCount: 3,
      redrawFrom: 'groups',
      qualify: { perGroup: 2, bestRunnersUp: 0 },
    },
    {
      id: 'ko',
      order: 3,
      name: 'Knockouts',
      type: 'knockout',
      scoring: DOOMSDAY_SCORING,
      noShowMinutes: 10,
      seeding: 'standard',
      thirdPlace: false,
      bestLoser: true,
    },
  ];
}

const doublesCategory = (name: string, scoring: ScoringRules, groups: number): CategoryConfig => ({
  name,
  kind: 'doubles',
  genderRule: 'open',
  stages: [groupsStage(scoring, groups), knockoutStage(scoring)],
});

/** The defaults an admin starts from (D-14), plus the Doomsday Showdown format. */
export function defaultTemplates(updatedBy: string): readonly Omit<Template, 'updatedAt'>[] {
  return [
    {
      name: 'BWF standard',
      description: '21 points, best of 3, deuce on, golden point at 29. Groups then knockout.',
      schemaVersion: TEMPLATE_SCHEMA_VERSION,
      version: 1,
      updatedBy,
      categories: [doublesCategory("Men's Doubles", BWF_SCORING, 4)],
    },
    {
      name: 'Quick club evening',
      description: '15 points, single game, no deuce. Groups then a short knockout.',
      schemaVersion: TEMPLATE_SCHEMA_VERSION,
      version: 1,
      updatedBy,
      categories: [doublesCategory('Open Doubles', QUICK_SCORING, 2)],
    },
    {
      name: 'Doomsday Showdown 5.0',
      description:
        '16 teams. Round 1: 4 groups, top 3 go on. Round 2: 3 groups drawn again, top 2 go on. ' +
        'Then quarter-finals (1 v 6, 2 v 5, 3 v 4), semi-finals with the best losing team, and a final. ' +
        'Every match is one game to 21.',
      schemaVersion: TEMPLATE_SCHEMA_VERSION,
      version: 1,
      updatedBy,
      categories: [
        {
          name: 'Doomsday Showdown 5.0',
          kind: 'doubles',
          genderRule: 'open',
          stages: doomsdayStages(),
        },
      ],
    },
  ];
}

export async function createTemplate(template: Omit<Template, 'updatedAt'>): Promise<string> {
  const created = await addDoc(col.templates(), {
    ...template,
    updatedAt: serverTimestamp(),
  } as never);
  return created.id;
}

export async function saveTemplate(id: string, template: Omit<Template, 'updatedAt'>): Promise<void> {
  await setDoc(ref.template(id), {
    ...template,
    version: template.version + 1,
    updatedAt: serverTimestamp(),
  } as never);
}

export async function removeTemplate(id: string): Promise<void> {
  await deleteDoc(ref.template(id));
}
