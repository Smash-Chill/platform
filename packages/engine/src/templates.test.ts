import { describe, expect, it } from 'vitest';
import {
  TEMPLATE_SCHEMA_VERSION,
  exportTemplate,
  importTemplate,
  validateTemplate,
} from './templates.ts';
import type { Template } from './types/stage.ts';

// The describe names are the test cases listed in docs/ENGINE.md section 11.

/** The BWF default template (D-14): groups then knockout. */
const bwfTemplate: Template = {
  name: 'BWF standard',
  description: '21 points, best of 3, groups then knockout.',
  schemaVersion: TEMPLATE_SCHEMA_VERSION,
  version: 1,
  updatedBy: 'smashandchill26@gmail.com',
  updatedAt: 1764000000000,
  categories: [
    {
      name: "Men's Doubles B",
      kind: 'doubles',
      genderRule: 'men',
      levelRule: ['B'],
      stages: [
        {
          id: 'groups',
          order: 1,
          name: 'Groups',
          type: 'groups',
          scoring: {
            pointsToWin: 21,
            bestOf: 3,
            winBy2: true,
            goldenPointAt: 29,
            changeEndsAt: 11,
          },
          noShowMinutes: 10,
          groupCount: 6,
          groupSize: null,
          matchesPerEntry: 'full',
          drawMethod: 'snake',
          drawConstraints: { separateSeeds: true, balanceSides: true },
          qualify: { perGroup: 2, bestRunnersUp: 4 },
          tieBreaks: ['wins', 'headToHead', 'pointDiff', 'admin'],
          walkoverScoring: 'winOnly',
        },
        {
          id: 'ko',
          order: 2,
          name: 'Knockout',
          type: 'knockout',
          scoring: {
            pointsToWin: 21,
            bestOf: 3,
            winBy2: true,
            goldenPointAt: 29,
            changeEndsAt: 11,
          },
          noShowMinutes: 10,
          seeding: 'standard',
          thirdPlace: true,
        },
      ],
    },
  ],
};

/** The template as a plain object, so a field can be broken for one test. */
const asJson = (): Record<string, unknown> =>
  JSON.parse(exportTemplate(bwfTemplate)) as Record<string, unknown>;

const firstStage = (json: Record<string, unknown>): Record<string, unknown> => {
  const categories = json.categories as Record<string, unknown>[];
  const stages = (categories[0] as Record<string, unknown>).stages as Record<string, unknown>[];
  return stages[0] as Record<string, unknown>;
};

const errorsOf = (json: unknown): string[] => {
  const result = validateTemplate(json);
  return result.valid ? [] : result.errors.map((e) => `${e.path}: ${e.message}`);
};

describe('round trip export then import is identical', () => {
  it('imports back to the same template', () => {
    const exported = exportTemplate(bwfTemplate);
    const imported = importTemplate(exported);
    expect(imported.valid).toBe(true);
    if (imported.valid) {
      expect(imported.template).toEqual(bwfTemplate);
    }
  });

  it('is byte-identical when exported, imported and exported again', () => {
    const once = exportTemplate(bwfTemplate);
    const imported = importTemplate(once);
    expect(imported.valid).toBe(true);
    if (imported.valid) {
      expect(exportTemplate(imported.template)).toBe(once);
    }
  });

  it('writes the current schema version', () => {
    const json = asJson();
    expect(json.schemaVersion).toBe(TEMPLATE_SCHEMA_VERSION);
  });

  it('reports invalid JSON as an error rather than throwing', () => {
    const result = importTemplate('{ not json');
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors[0]?.message).toMatch(/not valid JSON/);
    }
  });

  it('accepts the template it exports as valid', () => {
    expect(validateTemplate(bwfTemplate).valid).toBe(true);
  });
});

describe('each validation error has a test', () => {
  it('rejects something that is not an object', () => {
    expect(errorsOf('a string').join(' ')).toMatch(/must be an object/);
    expect(errorsOf([]).join(' ')).toMatch(/must be an object/);
  });

  it('rejects a missing name', () => {
    const json = asJson();
    delete json.name;
    expect(errorsOf(json).join(' ')).toMatch(/name: A template needs a name/);
  });

  it('rejects a template with no categories', () => {
    const json = asJson();
    json.categories = [];
    expect(errorsOf(json).join(' ')).toMatch(/at least one category/);
  });

  it('rejects a category with no stages', () => {
    const json = asJson();
    (((json.categories as Record<string, unknown>[])[0] as Record<string, unknown>)).stages = [];
    expect(errorsOf(json).join(' ')).toMatch(/at least one stage/);
  });

  it('rejects missing scoring rules', () => {
    const json = asJson();
    delete firstStage(json).scoring;
    expect(errorsOf(json).join(' ')).toMatch(/Scoring rules are missing/);
  });

  it('rejects a bad points-to-win and a bad best-of', () => {
    const json = asJson();
    const scoring = firstStage(json).scoring as Record<string, unknown>;
    scoring.pointsToWin = 0;
    scoring.bestOf = 2;
    const errors = errorsOf(json).join(' ');
    expect(errors).toMatch(/Points to win/);
    expect(errors).toMatch(/Best of must be 1, 3 or 5/);
  });

  it('rejects a golden point below the target score', () => {
    const json = asJson();
    (firstStage(json).scoring as Record<string, unknown>).goldenPointAt = 15;
    expect(errorsOf(json).join(' ')).toMatch(/golden point cannot be below the target/);
  });

  it('rejects qualification larger than the group size', () => {
    const json = asJson();
    const stage = firstStage(json);
    stage.groupCount = null;
    stage.groupSize = 3;
    (stage.qualify as Record<string, unknown>).perGroup = 4;
    expect(errorsOf(json).join(' ')).toMatch(/only holds 3/);
  });

  it('rejects a stage that sets both group count and group size', () => {
    const json = asJson();
    firstStage(json).groupSize = 8;
    expect(errorsOf(json).join(' ')).toMatch(/exactly one of group count or group size/);
  });

  it('rejects a stage that sets neither group count nor group size', () => {
    const json = asJson();
    firstStage(json).groupCount = null;
    expect(errorsOf(json).join(' ')).toMatch(/exactly one of group count or group size/);
  });

  it('rejects a knockout stage without enough qualifiers', () => {
    const json = asJson();
    const stage = firstStage(json);
    stage.groupCount = 1;
    (stage.qualify as Record<string, unknown>).perGroup = 1;
    (stage.qualify as Record<string, unknown>).bestRunnersUp = 0;
    expect(errorsOf(json).join(' ')).toMatch(/needs at least 2 qualifiers/);
  });

  it('accepts a second group round drawn again from an earlier stage, and rejects one that names no earlier stage', () => {
    const json = asJson();
    const categories = json.categories as { stages: Record<string, unknown>[] }[];
    const stages = categories[0]?.stages ?? [];
    const second = { ...(stages[0] as Record<string, unknown>), id: 'groups2', redrawFrom: 'groups-id' };
    stages.splice(1, 0, second);
    expect(errorsOf(json).join(' ')).toMatch(/no earlier stage has that id/);
    second.redrawFrom = String((stages[0] as Record<string, unknown>).id);
    expect(errorsOf(json)).toEqual([]);
  });

  it('rejects an unknown tie-break', () => {
    const json = asJson();
    firstStage(json).tieBreaks = ['wins', 'coinToss'];
    expect(errorsOf(json).join(' ')).toMatch(/Unknown tie-break "coinToss"/);
  });

  it('rejects an empty tie-break list', () => {
    const json = asJson();
    firstStage(json).tieBreaks = [];
    expect(errorsOf(json).join(' ')).toMatch(/At least one tie-break/);
  });

  it('rejects an unknown draw method, seeding and walkover scoring', () => {
    const json = asJson();
    firstStage(json).drawMethod = 'telepathy';
    firstStage(json).walkoverScoring = 'halfPoints';
    const stages = ((json.categories as Record<string, unknown>[])[0] as Record<string, unknown>)
      .stages as Record<string, unknown>[];
    (stages[1] as Record<string, unknown>).seeding = 'vibes';
    const errors = errorsOf(json).join(' ');
    expect(errors).toMatch(/Draw method must be one of/);
    expect(errors).toMatch(/Walkover scoring must be one of/);
    expect(errors).toMatch(/Seeding must be one of/);
  });

  it('rejects an unknown stage type, kind, gender rule and level', () => {
    const json = asJson();
    firstStage(json).type = 'swiss';
    const category = (json.categories as Record<string, unknown>[])[0] as Record<string, unknown>;
    category.kind = 'triples';
    category.genderRule = 'anyone';
    category.levelRule = ['Z'];
    const errors = errorsOf(json).join(' ');
    expect(errors).toMatch(/Stage type must be one of/);
    expect(errors).toMatch(/Kind must be one of/);
    expect(errors).toMatch(/Gender rule must be one of/);
    expect(errors).toMatch(/Unknown level "Z"/);
  });

  it('rejects a file from a newer schema version', () => {
    const json = asJson();
    json.schemaVersion = TEMPLATE_SCHEMA_VERSION + 1;
    expect(errorsOf(json).join(' ')).toMatch(/newer version of the app/);
  });

  it('rejects a missing schema version', () => {
    const json = asJson();
    delete json.schemaVersion;
    expect(errorsOf(json).join(' ')).toMatch(/Schema version is missing/);
  });

  it('reports every error at once rather than stopping at the first', () => {
    const json = asJson();
    delete json.name;
    json.version = 0;
    firstStage(json).tieBreaks = [];
    const errors = errorsOf(json);
    expect(errors.length).toBeGreaterThanOrEqual(3);
  });

  it('names the path of each error', () => {
    const json = asJson();
    firstStage(json).tieBreaks = ['nonsense'];
    const result = validateTemplate(json);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors[0]?.path).toBe('categories[0].stages[0].tieBreaks[0]');
    }
  });
});
