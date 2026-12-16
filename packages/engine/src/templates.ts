// Template validation, export and import (ENGINE.md section 11).
//
// A template is what an admin reuses between events, and imported JSON is the one place
// where data from outside the app reaches the engine. Everything here is defensive: the
// input is `unknown` until it has been checked, and every rejection says what is wrong
// in words an admin can act on, naming the path.
//
// Readings the document left open:
//
// 1. Validation collects every error rather than throwing on the first, so an admin
//    fixing an imported file sees the whole list instead of one problem per attempt.
// 2. Export writes the current schema version. Import accepts that version and refuses
//    anything newer, since a newer file may contain settings this build does not
//    understand and would silently drop.
// 3. A round trip must be identical, so export sorts nothing and keeps field order
//    stable; the export is the template, not a prettified view of it.

import {
  BEST_OF_VALUES,
  DRAW_METHODS,
  SEEDINGS,
  STAGE_TYPES,
  TIE_BREAKS,
  WALKOVER_SCORINGS,
  type CategoryConfig,
  type StageConfig,
  type Template,
} from './types/stage.ts';
import { CATEGORY_KINDS, GENDER_RULES, LEVELS, isOneOf } from './types/common.ts';

/** Bumped when the stored shape changes in a way an older build cannot read. */
export const TEMPLATE_SCHEMA_VERSION = 1;

export interface ValidationError {
  /** Where the problem is, for example `categories[0].stages[1].scoring`. */
  readonly path: string;
  readonly message: string;
}

export type ValidationResult =
  | { readonly valid: true; readonly template: Template }
  | { readonly valid: false; readonly errors: readonly ValidationError[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

function validateScoring(value: unknown, path: string, errors: ValidationError[]): void {
  if (!isRecord(value)) {
    errors.push({ path, message: 'Scoring rules are missing.' });
    return;
  }
  if (!isPositiveInteger(value.pointsToWin)) {
    errors.push({ path: `${path}.pointsToWin`, message: 'Points to win must be a whole number above zero.' });
  }
  if (!BEST_OF_VALUES.includes(value.bestOf as (typeof BEST_OF_VALUES)[number])) {
    errors.push({ path: `${path}.bestOf`, message: 'Best of must be 1, 3 or 5.' });
  }
  if (typeof value.winBy2 !== 'boolean') {
    errors.push({ path: `${path}.winBy2`, message: 'Deuce on or off must be true or false.' });
  }
  for (const field of ['goldenPointAt', 'changeEndsAt'] as const) {
    const field_ = value[field];
    if (field_ !== null && !isPositiveInteger(field_)) {
      errors.push({
        path: `${path}.${field}`,
        message: `${field} must be a whole number above zero, or null when it does not apply.`,
      });
    }
  }
  if (
    isPositiveInteger(value.goldenPointAt) &&
    isPositiveInteger(value.pointsToWin) &&
    value.goldenPointAt < value.pointsToWin
  ) {
    errors.push({
      path: `${path}.goldenPointAt`,
      message: 'The golden point cannot be below the target score.',
    });
  }
}

function validateStage(value: unknown, path: string, errors: ValidationError[]): void {
  if (!isRecord(value)) {
    errors.push({ path, message: 'Stage is not an object.' });
    return;
  }
  if (typeof value.id !== 'string' || value.id === '') {
    errors.push({ path: `${path}.id`, message: 'Stage needs an id.' });
  }
  if (typeof value.name !== 'string' || value.name === '') {
    errors.push({ path: `${path}.name`, message: 'Stage needs a name.' });
  }
  if (!isOneOf(STAGE_TYPES, value.type)) {
    errors.push({
      path: `${path}.type`,
      message: `Stage type must be one of ${STAGE_TYPES.join(', ')}.`,
    });
  }
  validateScoring(value.scoring, `${path}.scoring`, errors);

  if (value.type === 'knockout') {
    if (!isOneOf(SEEDINGS, value.seeding)) {
      errors.push({
        path: `${path}.seeding`,
        message: `Seeding must be one of ${SEEDINGS.join(', ')}.`,
      });
    }
    if (typeof value.thirdPlace !== 'boolean') {
      errors.push({ path: `${path}.thirdPlace`, message: 'Third place must be true or false.' });
    }
    if (value.bestLoser !== undefined && typeof value.bestLoser !== 'boolean') {
      errors.push({ path: `${path}.bestLoser`, message: 'Best loser must be true or false.' });
    }
    return;
  }

  if (value.type !== 'league' && value.type !== 'groups') return;

  if (!isOneOf(DRAW_METHODS, value.drawMethod)) {
    errors.push({
      path: `${path}.drawMethod`,
      message: `Draw method must be one of ${DRAW_METHODS.join(', ')}.`,
    });
  }
  if (!isOneOf(WALKOVER_SCORINGS, value.walkoverScoring)) {
    errors.push({
      path: `${path}.walkoverScoring`,
      message: `Walkover scoring must be one of ${WALKOVER_SCORINGS.join(', ')}.`,
    });
  }
  if (!Array.isArray(value.tieBreaks) || value.tieBreaks.length === 0) {
    errors.push({ path: `${path}.tieBreaks`, message: 'At least one tie-break is needed.' });
  } else {
    value.tieBreaks.forEach((tieBreak: unknown, index: number) => {
      if (!isOneOf(TIE_BREAKS, tieBreak)) {
        errors.push({
          path: `${path}.tieBreaks[${String(index)}]`,
          message: `Unknown tie-break ${JSON.stringify(tieBreak)}. Valid: ${TIE_BREAKS.join(', ')}.`,
        });
      }
    });
  }

  const qualify = value.qualify;
  if (!isRecord(qualify)) {
    errors.push({ path: `${path}.qualify`, message: 'Qualification is missing.' });
  } else {
    if (!isPositiveInteger(qualify.perGroup)) {
      errors.push({
        path: `${path}.qualify.perGroup`,
        message: 'Qualifiers per group must be a whole number above zero.',
      });
    }
    if (typeof qualify.bestRunnersUp !== 'number' || qualify.bestRunnersUp < 0) {
      errors.push({
        path: `${path}.qualify.bestRunnersUp`,
        message: 'Best runners-up must be zero or more.',
      });
    }
  }

  if (value.type === 'groups') {
    if (value.redrawFrom !== undefined && (typeof value.redrawFrom !== 'string' || value.redrawFrom === '')) {
      errors.push({ path: `${path}.redrawFrom`, message: 'Redraw from must name an earlier stage.' });
    }
    const count = value.groupCount;
    const size = value.groupSize;
    const hasCount = isPositiveInteger(count);
    const hasSize = isPositiveInteger(size);
    if (hasCount === hasSize) {
      errors.push({
        path: `${path}.groupCount`,
        message: 'Set exactly one of group count or group size, not both and not neither.',
      });
    }
    // Qualification larger than the group it draws from can never be satisfied.
    if (hasSize && isRecord(qualify) && isPositiveInteger(qualify.perGroup) && qualify.perGroup > size) {
      errors.push({
        path: `${path}.qualify.perGroup`,
        message:
          `Qualification takes ${String(qualify.perGroup)} from each group, but a group ` +
          `only holds ${String(size)}.`,
      });
    }
  }
}

function validateCategory(value: unknown, path: string, errors: ValidationError[]): void {
  if (!isRecord(value)) {
    errors.push({ path, message: 'Category is not an object.' });
    return;
  }
  if (typeof value.name !== 'string' || value.name === '') {
    errors.push({ path: `${path}.name`, message: 'Category needs a name.' });
  }
  if (!isOneOf(CATEGORY_KINDS, value.kind)) {
    errors.push({
      path: `${path}.kind`,
      message: `Kind must be one of ${CATEGORY_KINDS.join(', ')}.`,
    });
  }
  if (!isOneOf(GENDER_RULES, value.genderRule)) {
    errors.push({
      path: `${path}.genderRule`,
      message: `Gender rule must be one of ${GENDER_RULES.join(', ')}.`,
    });
  }
  if (value.levelRule !== undefined) {
    if (!Array.isArray(value.levelRule)) {
      errors.push({ path: `${path}.levelRule`, message: 'Level rule must be a list of levels.' });
    } else {
      value.levelRule.forEach((level: unknown, index: number) => {
        if (!isOneOf(LEVELS, level)) {
          errors.push({
            path: `${path}.levelRule[${String(index)}]`,
            message: `Unknown level ${JSON.stringify(level)}. Valid: ${LEVELS.join(', ')}.`,
          });
        }
      });
    }
  }

  if (!Array.isArray(value.stages) || value.stages.length === 0) {
    errors.push({ path: `${path}.stages`, message: 'A category needs at least one stage.' });
    return;
  }

  value.stages.forEach((stage: unknown, index: number) =>
    validateStage(stage, `${path}.stages[${String(index)}]`, errors),
  );

  // A knockout stage needs enough qualifiers from the stage before it to fill a bracket.
  const stages = value.stages;
  stages.forEach((stage: unknown, index: number) => {
    if (!isRecord(stage) || typeof stage.redrawFrom !== 'string') return;
    const earlier = stages.slice(0, index).some((other: unknown) => isRecord(other) && other.id === stage.redrawFrom);
    if (!earlier) {
      errors.push({
        path: `${path}.stages[${String(index)}].redrawFrom`,
        message: `Redraw from "${stage.redrawFrom}", but no earlier stage has that id.`,
      });
    }
  });
  stages.forEach((stage: unknown, index: number) => {
    if (!isRecord(stage) || stage.type !== 'knockout' || index === 0) return;
    const previous = stages[index - 1];
    if (!isRecord(previous)) return;
    const qualify = previous.qualify;
    if (!isRecord(qualify)) return;
    const perGroup = isPositiveInteger(qualify.perGroup) ? qualify.perGroup : 0;
    const best = typeof qualify.bestRunnersUp === 'number' ? qualify.bestRunnersUp : 0;
    const groups = isPositiveInteger(previous.groupCount) ? previous.groupCount : 1;
    const total = perGroup * groups + best;
    if (total < 2) {
      errors.push({
        path: `${path}.stages[${String(index)}]`,
        message:
          `A knockout stage needs at least 2 qualifiers, but the stage before it produces ` +
          `${String(total)}.`,
      });
    }
  });
}

/** Validates a template or imported JSON, collecting every error. */
export function validateTemplate(value: unknown): ValidationResult {
  const errors: ValidationError[] = [];

  if (!isRecord(value)) {
    return { valid: false, errors: [{ path: '', message: 'A template must be an object.' }] };
  }

  if (typeof value.name !== 'string' || value.name === '') {
    errors.push({ path: 'name', message: 'A template needs a name.' });
  }
  if (typeof value.description !== 'string') {
    errors.push({ path: 'description', message: 'Description must be text, even if empty.' });
  }
  if (!isPositiveInteger(value.schemaVersion)) {
    errors.push({ path: 'schemaVersion', message: 'Schema version is missing.' });
  } else if (value.schemaVersion > TEMPLATE_SCHEMA_VERSION) {
    errors.push({
      path: 'schemaVersion',
      message:
        `This file was made by a newer version of the app (schema ` +
        `${String(value.schemaVersion)}; this build understands ` +
        `${String(TEMPLATE_SCHEMA_VERSION)}). Update the app before importing it.`,
    });
  }
  if (!isPositiveInteger(value.version)) {
    errors.push({ path: 'version', message: 'Version must be a whole number above zero.' });
  }
  if (typeof value.updatedBy !== 'string') {
    errors.push({ path: 'updatedBy', message: 'Updated by must be an email.' });
  }
  if (typeof value.updatedAt !== 'number') {
    errors.push({ path: 'updatedAt', message: 'Updated at must be a time in milliseconds.' });
  }

  if (!Array.isArray(value.categories) || value.categories.length === 0) {
    errors.push({ path: 'categories', message: 'A template needs at least one category.' });
  } else {
    value.categories.forEach((category: unknown, index: number) =>
      validateCategory(category, `categories[${String(index)}]`, errors),
    );
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, template: value as unknown as Template };
}

/**
 * The JSON an admin downloads. Field order is fixed so that exporting, importing and
 * exporting again produces byte-identical files.
 */
export function exportTemplate(template: Template): string {
  const stage = (value: StageConfig): Record<string, unknown> => ({ ...value });
  const category = (value: CategoryConfig): Record<string, unknown> => ({
    name: value.name,
    kind: value.kind,
    genderRule: value.genderRule,
    ...(value.levelRule === undefined ? {} : { levelRule: [...value.levelRule] }),
    ...(value.maxEntries === undefined ? {} : { maxEntries: value.maxEntries }),
    stages: value.stages.map(stage),
  });

  return JSON.stringify(
    {
      name: template.name,
      description: template.description,
      schemaVersion: TEMPLATE_SCHEMA_VERSION,
      version: template.version,
      updatedBy: template.updatedBy,
      updatedAt: template.updatedAt,
      categories: template.categories.map(category),
    },
    null,
    2,
  );
}

/** Parses and validates exported JSON. Invalid JSON is an error, not an exception. */
export function importTemplate(json: string): ValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return {
      valid: false,
      errors: [{ path: '', message: 'This file is not valid JSON.' }],
    };
  }
  return validateTemplate(parsed);
}
