// SECURITY.md section 7, Firestore checklist items 12, 13, 14, 16 and the admin
// version check.

import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  ADMIN_EMAIL,
  DEACTIVATED_ADMIN_EMAIL,
  OUTSIDER_EMAIL,
  OWNER_EMAIL,
  TOURNAMENT,
  asEmail,
  createTestEnvironment,
} from './helpers.ts';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createTestEnvironment();
});

afterAll(async () => {
  await env.cleanup();
});

const matchPath = (id: string) => `tournaments/${TOURNAMENT}/matches/${id}`;

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, `admins/${ADMIN_EMAIL}`), {
      email: ADMIN_EMAIL,
      name: 'Admin One',
      active: true,
      addedBy: OWNER_EMAIL,
      addedAt: new Date(),
      updatedAt: new Date(),
    });
    await setDoc(doc(db, `admins/${DEACTIVATED_ADMIN_EMAIL}`), {
      email: DEACTIVATED_ADMIN_EMAIL,
      name: 'Admin Gone',
      active: false,
      addedBy: OWNER_EMAIL,
      addedAt: new Date(),
      updatedAt: new Date(),
    });
    await setDoc(doc(db, `tournaments/${TOURNAMENT}`), {
      name: 'Open',
      status: 'running',
      version: 1,
    });
    await setDoc(doc(db, 'tournaments/closed'), {
      name: 'Last year',
      status: 'completed',
      version: 1,
    });
    await setDoc(doc(db, matchPath('m1')), {
      number: 1,
      courtId: '1',
      status: 'scheduled',
      locked: false,
      version: 3,
      updatedAt: new Date(),
    });
    await setDoc(doc(db, 'players/p1'), { displayName: 'Arun' });
  });
});

describe('A Google account not in the owners or active admins cannot write anything admin-only.', () => {
  const adminOnly: [string, string, Record<string, unknown>][] = [
    ['players', 'players/p2', { displayName: 'New' }],
    ['playerPrivate', 'playerPrivate/p1', { phone: '+919000000000' }],
    ['playerPhones', 'playerPhones/+919000000000', { playerId: 'p1' }],
    ['templates', 'templates/tpl1', { name: 'Mine' }],
    ['tournaments', 'tournaments/new', { name: 'Mine', status: 'draft', version: 1 }],
    ['courtSecrets', `tournaments/${TOURNAMENT}/courtSecrets/1`, { pin: '111111' }],
  ];

  for (const [label, path, payload] of adminOnly) {
    it(`denies an outsider writing ${label}`, async () => {
      const db = asEmail(env, OUTSIDER_EMAIL).firestore();
      await assertFails(setDoc(doc(db, path), payload));
    });
  }

  it('allows an active admin to write players', async () => {
    const db = asEmail(env, ADMIN_EMAIL).firestore();
    await assertSucceeds(setDoc(doc(db, 'players/p2'), { displayName: 'New' }));
  });

  it('allows an active admin to read private player data', async () => {
    const db = asEmail(env, ADMIN_EMAIL).firestore();
    await assertSucceeds(setDoc(doc(db, 'playerPrivate/p2'), { phone: '+919000000000' }));
  });

  it('denies an unverified email even when it is listed as an admin', async () => {
    const db = env
      .authenticatedContext('uid-unverified', { email: ADMIN_EMAIL, email_verified: false })
      .firestore();
    await assertFails(setDoc(doc(db, 'players/p3'), { displayName: 'New' }));
  });
});

describe('A deactivated admin is rejected on the next write.', () => {
  it('denies a write from an admin whose entry is inactive', async () => {
    const db = asEmail(env, DEACTIVATED_ADMIN_EMAIL).firestore();
    await assertFails(setDoc(doc(db, 'players/p4'), { displayName: 'New' }));
  });
});

describe('Only owners can write the admins collection.', () => {
  const newAdmin = () => ({
    email: 'fresh@example.com',
    name: 'Fresh',
    active: true,
    addedBy: OWNER_EMAIL,
    addedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  it('allows an owner', async () => {
    const db = asEmail(env, OWNER_EMAIL).firestore();
    await assertSucceeds(setDoc(doc(db, 'admins/fresh@example.com'), newAdmin()));
  });

  it('denies an ordinary admin', async () => {
    const db = asEmail(env, ADMIN_EMAIL).firestore();
    await assertFails(setDoc(doc(db, 'admins/fresh@example.com'), newAdmin()));
  });

  it('lets an admin read the admins list', async () => {
    const db = asEmail(env, ADMIN_EMAIL).firestore();
    await assertSucceeds(setDoc(doc(db, 'players/p5'), { displayName: 'x' }));
  });

  it('denies an owner being removed through the collection', async () => {
    const db = asEmail(env, OWNER_EMAIL).firestore();
    await assertFails(
      setDoc(doc(db, `admins/${OWNER_EMAIL}`), { ...newAdmin(), email: OWNER_EMAIL, active: false }),
    );
  });
});

describe('Admin match update without a version increase is rejected.', () => {
  const correct = (version: number) =>
    updateDoc(doc(asEmail(env, ADMIN_EMAIL).firestore(), matchPath('m1')), {
      locked: true,
      version,
      updatedAt: serverTimestamp(),
    });

  it('accepts an update that increases the version by one', async () => {
    await assertSucceeds(correct(4));
  });

  it('rejects an update that leaves the version unchanged', async () => {
    await assertFails(correct(3));
  });

  it('rejects an update that lowers the version', async () => {
    await assertFails(correct(2));
  });

  it('rejects an update that jumps the version', async () => {
    await assertFails(correct(9));
  });
});

describe('Writes to a completed tournament are rejected for admins and allowed for owners.', () => {
  it('denies an admin', async () => {
    const db = asEmail(env, ADMIN_EMAIL).firestore();
    await assertFails(
      updateDoc(doc(db, 'tournaments/closed'), { name: 'Edited', version: 2 }),
    );
  });

  it('allows an owner', async () => {
    const db = asEmail(env, OWNER_EMAIL).firestore();
    await assertSucceeds(
      updateDoc(doc(db, 'tournaments/closed'), { name: 'Edited', version: 2 }),
    );
  });

  it('denies an admin writing a subcollection of a completed tournament', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'tournaments/closed/matches/old'), {
        number: 1,
        courtId: '1',
        status: 'done',
        locked: false,
        version: 1,
      });
    });
    const db = asEmail(env, ADMIN_EMAIL).firestore();
    await assertFails(
      updateDoc(doc(db, 'tournaments/closed/matches/old'), { locked: true, version: 2 }),
    );
  });
});
