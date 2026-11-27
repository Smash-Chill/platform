// Announcements: public read, admin write, with the shape checked in the rules.
//
// These are the only club-level documents a spectator sees that an admin writes freely,
// so the size limits matter: without them a mistyped paste becomes a megabyte document
// that every visitor to the front page downloads.

import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  ADMIN_EMAIL,
  OUTSIDER_EMAIL,
  OWNER_EMAIL,
  asEmail,
  asPublic,
  createTestEnvironment,
} from './helpers.ts';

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
    await setDoc(doc(db, `admins/${ADMIN_EMAIL}`), { email: ADMIN_EMAIL, active: true });
    await setDoc(doc(db, 'announcements/a1'), { title: 'Courts booked', body: '', pinned: false });
  });
});

const valid = { title: 'Next tournament', body: 'Sunday at 9am.', pinned: false };

describe('Announcements', () => {
  it('can be read by anyone, because they are the front page', async () => {
    await assertSucceeds(getDoc(doc(asPublic(env).firestore(), 'announcements/a1')));
  });

  it('cannot be written by a visitor', async () => {
    await assertFails(setDoc(doc(asPublic(env).firestore(), 'announcements/a2'), valid));
  });

  it('cannot be written by a signed-in non-admin', async () => {
    await assertFails(setDoc(doc(asEmail(env, OUTSIDER_EMAIL).firestore(), 'announcements/a2'), valid));
  });

  it('can be written by an admin and by an owner', async () => {
    await assertSucceeds(setDoc(doc(asEmail(env, ADMIN_EMAIL).firestore(), 'announcements/a2'), valid));
    await assertSucceeds(setDoc(doc(asEmail(env, OWNER_EMAIL).firestore(), 'announcements/a3'), valid));
  });

  it('can be deleted by an admin', async () => {
    await assertSucceeds(deleteDoc(doc(asEmail(env, ADMIN_EMAIL).firestore(), 'announcements/a1')));
  });

  it('rejects an empty title, which would render as a blank card', async () => {
    await assertFails(
      setDoc(doc(asEmail(env, ADMIN_EMAIL).firestore(), 'announcements/a4'), { ...valid, title: '' }),
    );
  });

  it('rejects an oversized title or body, so one paste cannot bloat the front page', async () => {
    await assertFails(
      setDoc(doc(asEmail(env, ADMIN_EMAIL).firestore(), 'announcements/a5'), {
        ...valid,
        title: 'x'.repeat(81),
      }),
    );
    await assertFails(
      setDoc(doc(asEmail(env, ADMIN_EMAIL).firestore(), 'announcements/a6'), {
        ...valid,
        body: 'x'.repeat(501),
      }),
    );
  });

  it('rejects a document missing the fields the front page reads', async () => {
    await assertFails(
      setDoc(doc(asEmail(env, ADMIN_EMAIL).firestore(), 'announcements/a7'), { title: 'Only a title' }),
    );
  });
});
