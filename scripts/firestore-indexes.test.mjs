// Validate firebase/firestore.indexes.json before a deploy can reject it.
//
// The first production deploy failed here. `auditLog` had a composite index declared on a
// single field (`at` descending), and Firestore answers that with:
//
//   400 this index is not necessary, configure using single field index controls
//
// Firestore indexes every single field automatically, in both directions, so a one-field
// composite index is not merely redundant: it is an error, and the error **fails the
// whole deploy**. Everything before it in the step had already succeeded, so the rules
// went up and the indexes did not.
//
// The file is static JSON, so this needs no emulator and lives here rather than in
// firebase/tests, where it would only run behind `npm run test:rules` — which needs Java
// and a running emulator, and so is the slower of the two guards to reach.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const indexesPath = new URL('../firebase/firestore.indexes.json', import.meta.url);
const dataModelPath = new URL('../docs/DATA_MODEL.md', import.meta.url);

/** @type {{ indexes: { collectionGroup: string, queryScope: string, fields: { fieldPath: string }[] }[] }} */
const config = JSON.parse(readFileSync(indexesPath, 'utf8'));
const dataModel = readFileSync(dataModelPath, 'utf8');

describe('firestore.indexes.json is deployable', () => {
  it('declares no single-field index, which Firestore rejects', () => {
    const singleField = config.indexes
      .filter((index) => index.fields.length < 2)
      .map((index) => `${index.collectionGroup} (${index.fields.map((f) => f.fieldPath).join(', ')})`);

    // Named in the message so the fix is obvious without reading this file.
    expect(singleField, 'remove these: a single field is indexed automatically').toEqual([]);
  });

  it('gives every index a collection group and a query scope', () => {
    for (const index of config.indexes) {
      expect(index.collectionGroup).toBeTruthy();
      expect(['COLLECTION', 'COLLECTION_GROUP']).toContain(index.queryScope);
    }
  });

  it('names no field twice within one index', () => {
    for (const index of config.indexes) {
      const paths = index.fields.map((field) => field.fieldPath);
      expect(new Set(paths).size, `${index.collectionGroup} repeats a field`).toBe(paths.length);
    }
  });
});

describe('the indexes match DATA_MODEL.md section 5', () => {
  // The documented table is the contract; the JSON is the implementation. They drift
  // silently otherwise, and the deploy is a bad place to discover it.
  // Scoped to the section, not the whole file: other tables list the same collection
  // names, and matching those made this test pass or fail for the wrong reasons.
  const section = dataModel.split(/^## 5\. Indexes$/m)[1]?.split(/^## /m)[0] ?? '';
  const documented = section
    .split('\n')
    .filter((line) => line.startsWith('|') && !/^\|\s*-+/.test(line))
    .map((line) => line.split('|')[1]?.trim() ?? '')
    .filter((name) => name !== '' && name !== 'Collection');

  it('documents one row per declared index', () => {
    expect(documented).toHaveLength(config.indexes.length);
  });

  it('documents every collection that has an index', () => {
    for (const index of config.indexes) {
      expect(documented).toContain(index.collectionGroup);
    }
  });
});
