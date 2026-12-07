// Regression tests for the draw lock (P6.8).
//
// These exist because of a bug that made locking a draw **impossible**, and which every
// other test in this repository passed straight through.
//
// AdminDraw created each group document with `version: 1`, and then the lock batch wrote
// the same document again with `version: 1` and `{ merge: true }`. Because the document
// already existed, Firestore evaluated that second write as an *update*, and the groups
// rule requires `versionIncreasedByOne()`. It asked for 2 and received 1, so the rule
// denied it and the whole batch rolled back. The screen then reported "Nothing was
// created", which was itself false: the pre-batch writes had already committed.
//
// Nothing caught it. The rules tests were right, the engine tests were right, the build
// was right, and the feature could not work. The gap was that no test performed the
// *sequence* of writes the client actually performs — each write was correct in
// isolation. That is what these tests do.

import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { OWNER_EMAIL, TOURNAMENT, asEmail, createTestEnvironment } from './helpers.ts';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createTestEnvironment();
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, `tournaments/${TOURNAMENT}`), {
      name: 'Test',
      status: 'setup',
      courts: ['1', '2'],
    });
    await setDoc(doc(db, `tournaments/${TOURNAMENT}/categories/cat-1`), {
      name: 'Mens Singles',
      status: 'open',
    });
    await setDoc(doc(db, `tournaments/${TOURNAMENT}/entries/entry-1`), {
      categoryId: 'cat-1',
      status: 'active',
    });
  });
});

const groupPath = `tournaments/${TOURNAMENT}/groups/cat-1-group-1`;

/** The full group document, as the lock batch writes it. */
const groupDoc = (version: number) => ({
  categoryId: 'cat-1',
  stageId: 'groups',
  name: 'M1',
  entryIds: ['entry-1'],
  drawSeed: 1234,
  status: 'locked',
  version,
  updatedAt: serverTimestamp(),
});

describe('locking a draw writes the groups exactly once', () => {
  it('creates a group in its final locked state', async () => {
    const db = asEmail(env, OWNER_EMAIL).firestore();
    await assertSucceeds(setDoc(doc(db, groupPath), groupDoc(1)));
  });

  it('locks the whole draw in one batch', async () => {
    const db = asEmail(env, OWNER_EMAIL).firestore();
    const batch = writeBatch(db);
    batch.set(doc(db, groupPath), groupDoc(1));
    batch.set(
      doc(db, `tournaments/${TOURNAMENT}/entries/entry-1`),
      { groupId: 'cat-1-group-1', updatedAt: serverTimestamp() },
      { merge: true },
    );
    batch.set(doc(db, `tournaments/${TOURNAMENT}/matches/m-1`), {
      categoryId: 'cat-1',
      stageId: 'groups',
      groupId: 'cat-1-group-1',
      number: 1,
      courtId: '1',
      queueOrder: 1,
      status: 'scheduled',
      locked: false,
      version: 1,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, `tournaments/${TOURNAMENT}/categories/cat-1`),
      { status: 'running', updatedAt: serverTimestamp() },
      { merge: true },
    );
    batch.set(doc(db, `tournaments/${TOURNAMENT}/auditLog/draw-cat-1-1`), {
      at: serverTimestamp(),
      by: OWNER_EMAIL,
      byName: OWNER_EMAIL,
      role: 'admin',
      action: 'drawLock',
      targetId: 'cat-1',
    });
    await assertSucceeds(batch.commit());
  });

  // The bug itself, pinned so it cannot return.
  it('rejects re-writing an existing group at the same version', async () => {
    const db = asEmail(env, OWNER_EMAIL).firestore();
    await assertSucceeds(setDoc(doc(db, groupPath), groupDoc(1)));
    // Exactly what the old code did second: same document, same version, merged.
    await assertFails(setDoc(doc(db, groupPath), { status: 'locked', version: 1 }, { merge: true }));
  });

  // How the fix recovers a tournament left half-locked by the old bug.
  it('accepts re-writing an existing group at the next version', async () => {
    const db = asEmail(env, OWNER_EMAIL).firestore();
    await assertSucceeds(setDoc(doc(db, groupPath), groupDoc(1)));
    await assertSucceeds(setDoc(doc(db, groupPath), groupDoc(2)));
  });

  it('still rejects a version that jumps by more than one', async () => {
    const db = asEmail(env, OWNER_EMAIL).firestore();
    await assertSucceeds(setDoc(doc(db, groupPath), groupDoc(1)));
    await assertFails(setDoc(doc(db, groupPath), groupDoc(3)));
  });

  it('refuses the batch entirely when one write in it is denied', async () => {
    const db = asEmail(env, OWNER_EMAIL).firestore();
    await assertSucceeds(setDoc(doc(db, groupPath), groupDoc(1)));

    // A batch carrying one bad write must land nothing at all. This is the property that
    // makes the fix safe: a denied lock leaves no half-written draw behind.
    const batch = writeBatch(db);
    batch.set(doc(db, `tournaments/${TOURNAMENT}/matches/m-2`), {
      categoryId: 'cat-1',
      stageId: 'groups',
      groupId: 'cat-1-group-1',
      number: 2,
      courtId: '1',
      queueOrder: 2,
      status: 'scheduled',
      locked: false,
      version: 1,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, groupPath), { status: 'locked', version: 1 }, { merge: true });
    await assertFails(batch.commit());
  });

  it('does not let a non-admin lock a draw', async () => {
    const db = asEmail(env, 'nobody@example.com').firestore();
    await assertFails(setDoc(doc(db, groupPath), groupDoc(1)));
  });
});
