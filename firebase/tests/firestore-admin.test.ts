// SECURITY.md section 7, Firestore checklist items 12, 13, 14, 16 and the admin
// version check.

import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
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

// Found by /rules-review: SECURITY.md section 5 says every write to a completed
// tournament is denied except by owners, and that applies to referee devices and audit
// appends too, not only to admin writes. Before this, those two paths let a closed
// tournament be changed.
describe('A completed tournament is closed to referees and audit appends as well', () => {
  const CLOSED = 'closed';

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, `tournaments/${CLOSED}/courtSecrets/1`), { pin: '123456' });
      await setDoc(doc(db, `tournaments/${CLOSED}/courtClaims/1`), {
        deviceId: 'device-one',
        pin: '123456',
        refereeName: 'Priya',
        claimedAt: new Date(),
      });
      await setDoc(doc(db, `tournaments/${CLOSED}/matches/m9`), {
        number: 9,
        courtId: '1',
        status: 'scheduled',
        locked: false,
        version: 1,
        refereeName: '',
        updatedAt: new Date(),
      });
    });
  });

  const asReferee = () =>
    env.authenticatedContext('device-one', { firebase: { sign_in_provider: 'anonymous' } });

  it('denies a referee starting a match in a completed tournament', async () => {
    await assertFails(
      updateDoc(doc(asReferee().firestore(), `tournaments/${CLOSED}/matches/m9`), {
        status: 'live',
        playedEntryA: 'e1',
        playedEntryB: 'e2',
        refereeName: 'Priya',
        startedAt: serverTimestamp(),
        version: 2,
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('denies a new claim on a completed tournament', async () => {
    await assertFails(
      setDoc(doc(asReferee().firestore(), `tournaments/${CLOSED}/courtClaims/1`), {
        deviceId: 'device-one',
        pin: '123456',
        refereeName: 'Priya',
        claimedAt: serverTimestamp(),
      }),
    );
  });

  it('denies an admin appending to the audit log of a completed tournament', async () => {
    await assertFails(
      setDoc(doc(asEmail(env, ADMIN_EMAIL).firestore(), `tournaments/${CLOSED}/auditLog/x1`), {
        at: serverTimestamp(),
        by: ADMIN_EMAIL,
        byName: 'Admin One',
        role: 'admin',
        action: 'correct',
      }),
    );
  });

  it('still lets an owner append to the audit log of a completed tournament', async () => {
    await assertSucceeds(
      setDoc(doc(asEmail(env, OWNER_EMAIL).firestore(), `tournaments/${CLOSED}/auditLog/x2`), {
        at: serverTimestamp(),
        by: OWNER_EMAIL,
        byName: 'Owner',
        role: 'owner',
        action: 'close',
      }),
    );
  });

  it('denies a public registration to a completed tournament even with an open window', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), `tournaments/${CLOSED}`), {
        name: 'Last year',
        status: 'completed',
        version: 1,
        registrationOpensAt: new Date(Date.now() - 60 * 60 * 1000),
        registrationClosesAt: new Date(Date.now() + 60 * 60 * 1000),
      });
    });
    const db = env.unauthenticatedContext().firestore();
    await assertFails(
      setDoc(doc(db, `tournaments/${CLOSED}/registrations/r1`), {
        categoryId: 'c1',
        players: [{ name: 'A', phone: '+911111111111', gender: 'M', level: 'B' }],
        needsPartner: false,
        consent: true,
        status: 'pending',
        feePaid: false,
        feeReference: '',
        matchedPlayerIds: [],
        reviewedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  });
});

// Starting a tournament (P6.9). This is the transition that makes courts claimable: the
// referee screen finds them with where('status','==','running'), so until an admin can
// perform this write, nothing in the live path can happen at all.
describe('An admin can start a tournament, and only an admin can.', () => {
  const startPath = `tournaments/${TOURNAMENT}-pending`;

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), startPath), {
        name: 'Saturday Open',
        status: 'registration',
        registrationOpensAt: new Date('2026-01-01'),
        registrationClosesAt: new Date('2099-01-01'),
        version: 4,
      });
    });
  });

  const startWrite = {
    status: 'running',
    registrationClosesAt: serverTimestamp(),
    version: 5,
    updatedAt: serverTimestamp(),
  };

  it('lets an admin move it to running and pull the deadline in', async () => {
    const db = asEmail(env, ADMIN_EMAIL).firestore();
    await assertSucceeds(updateDoc(doc(db, startPath), startWrite));
  });

  it('lets an owner do it too', async () => {
    const db = asEmail(env, OWNER_EMAIL).firestore();
    await assertSucceeds(updateDoc(doc(db, startPath), startWrite));
  });

  it('refuses an outsider', async () => {
    const db = asEmail(env, OUTSIDER_EMAIL).firestore();
    await assertFails(updateDoc(doc(db, startPath), startWrite));
  });

  it('refuses a deactivated admin', async () => {
    const db = asEmail(env, DEACTIVATED_ADMIN_EMAIL).firestore();
    await assertFails(updateDoc(doc(db, startPath), startWrite));
  });

  // Closing entries early must actually stop a public create, not merely hide the form.
  // Register.tsx already gates on the status, but the UI is not a security boundary
  // (non-negotiable 2), so the deadline is what the rules enforce.
  it('stops a public registration once the deadline has been pulled in', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), startPath), {
        name: 'Saturday Open',
        status: 'running',
        registrationOpensAt: new Date('2026-01-01'),
        registrationClosesAt: new Date('2026-01-02'),
        version: 5,
      });
    });

    const db = env.unauthenticatedContext().firestore();
    await assertFails(
      setDoc(doc(db, `${startPath}/registrations/r1`), {
        categoryId: 'cat-1',
        players: [{ name: 'Late Arrival' }],
        needsPartner: false,
        consent: true,
        status: 'pending',
        feePaid: false,
        feeReference: '',
        matchedPlayerIds: [],
        reviewedBy: '',
        createdAt: serverTimestamp(),
      }),
    );
  });
});

// Editing a tournament's setup, and deleting one that never started. The app has no
// backend, so these two screens are only as safe as these rules.
describe('Editing a tournament setup.', () => {
  const editPath = `tournaments/${TOURNAMENT}-setup`;
  const edit = {
    name: 'Saturday Open (moved)',
    date: '2026-12-20',
    venue: 'Court Complex',
    sides: ['CSK'],
    footerMessages: ['Welcome'],
    version: 3,
    updatedAt: serverTimestamp(),
  };

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), editPath), {
        name: 'Saturday Open',
        status: 'registration',
        version: 2,
      });
    });
  });

  it('lets an admin change it', async () => {
    await assertSucceeds(updateDoc(doc(asEmail(env, ADMIN_EMAIL).firestore(), editPath), edit));
  });

  it('refuses an outsider and a deactivated admin', async () => {
    await assertFails(updateDoc(doc(asEmail(env, OUTSIDER_EMAIL).firestore(), editPath), edit));
    await assertFails(updateDoc(doc(asEmail(env, DEACTIVATED_ADMIN_EMAIL).firestore(), editPath), edit));
  });

  it('refuses an admin once the tournament is completed, but not an owner', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), editPath), { name: 'Done', status: 'completed', version: 2 });
    });
    await assertFails(updateDoc(doc(asEmail(env, ADMIN_EMAIL).firestore(), editPath), edit));
    await assertSucceeds(updateDoc(doc(asEmail(env, OWNER_EMAIL).firestore(), editPath), edit));
  });

  it('lets the edit and its audit entry land in the same write', async () => {
    const db = asEmail(env, ADMIN_EMAIL).firestore();
    const batch = writeBatch(db);
    batch.update(doc(db, editPath), edit);
    batch.set(doc(db, `${editPath}/auditLog/tournamentEdit-1`), {
      at: serverTimestamp(),
      by: ADMIN_EMAIL,
      role: 'admin',
      action: 'tournamentEdit',
      targetId: 'x',
    });
    await assertSucceeds(batch.commit());
  });
});

describe('Deleting a tournament that never started.', () => {
  const deletePath = `tournaments/${TOURNAMENT}-delete`;

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, deletePath), { name: 'Practice', status: 'registration', version: 1 });
      await setDoc(doc(db, `${deletePath}/categories/c1`), { name: 'Singles' });
      await setDoc(doc(db, `${deletePath}/registrations/r1`), { categoryId: 'c1' });
      await setDoc(doc(db, `${deletePath}/entries/e1`), { categoryId: 'c1' });
      await setDoc(doc(db, `${deletePath}/courtSecrets/1`), { pin: '123456' });
      await setDoc(doc(db, `${deletePath}/auditLog/earlier`), { action: 'drawLock', by: ADMIN_EMAIL });
    });
  });

  it('lets an admin delete every child collection the app clears', async () => {
    const db = asEmail(env, ADMIN_EMAIL).firestore();
    for (const child of ['categories/c1', 'registrations/r1', 'entries/e1', 'courtSecrets/1']) {
      await assertSucceeds(deleteDoc(doc(db, `${deletePath}/${child}`)));
    }
  });

  // The whole reason the audit entry is written in the same batch as the delete: the
  // entry's rule reads the tournament, and get() sees the state before the batch.
  it('lets the tournament and its audit entry be removed and written in one batch', async () => {
    const db = asEmail(env, OWNER_EMAIL).firestore();
    const batch = writeBatch(db);
    batch.delete(doc(db, deletePath));
    batch.set(doc(db, `${deletePath}/auditLog/tournamentDelete-1`), {
      at: serverTimestamp(),
      by: OWNER_EMAIL,
      role: 'admin',
      action: 'tournamentDelete',
      targetId: 'x',
    });
    await assertSucceeds(batch.commit());
  });

  it('keeps the audit log: nobody can delete an entry, not even an owner', async () => {
    const db = asEmail(env, OWNER_EMAIL).firestore();
    await assertFails(deleteDoc(doc(db, `${deletePath}/auditLog/earlier`)));
  });

  it('refuses an outsider and a deactivated admin', async () => {
    await assertFails(deleteDoc(doc(asEmail(env, OUTSIDER_EMAIL).firestore(), deletePath)));
    await assertFails(deleteDoc(doc(asEmail(env, DEACTIVATED_ADMIN_EMAIL).firestore(), deletePath)));
  });

  it('refuses an admin on a completed tournament', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), deletePath), { name: 'Done', status: 'completed', version: 1 });
    });
    await assertFails(deleteDoc(doc(asEmail(env, ADMIN_EMAIL).firestore(), deletePath)));
  });
});
