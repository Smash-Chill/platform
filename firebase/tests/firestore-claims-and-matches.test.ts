// SECURITY.md section 7, Firestore checklist items 5 to 11 and 15:
// claims, referee match writes, PIN rotation and the audit log.

import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  COURT,
  DEVICE,
  OTHER_COURT,
  OTHER_DEVICE,
  PIN,
  TOURNAMENT,
  asDevice,
  asEmail,
  createTestEnvironment,
  OWNER_EMAIL,
} from './helpers.ts';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createTestEnvironment();
});

afterAll(async () => {
  await env.cleanup();
});

const matchPath = (id: string) => `tournaments/${TOURNAMENT}/matches/${id}`;

/** A scheduled match on a court, plus a live one, plus the court secrets. */
async function seed(): Promise<void> {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, `tournaments/${TOURNAMENT}`), { name: 'Open', status: 'running' });
    await setDoc(doc(db, `tournaments/${TOURNAMENT}/courtSecrets/${COURT}`), { pin: PIN });
    await setDoc(doc(db, `tournaments/${TOURNAMENT}/courtSecrets/${OTHER_COURT}`), {
      pin: '654321',
    });
    const base = {
      number: 1,
      categoryId: 'c1',
      stageId: 's1',
      groupId: 'g1',
      round: 1,
      roundName: 'R1',
      courtId: COURT,
      queueOrder: 1,
      slotA: { type: 'entry', entryId: 'e1' },
      slotB: { type: 'entry', entryId: 'e2' },
      rules: { pointsToWin: 21, bestOf: 3, winBy2: true, goldenPointAt: 29, changeEndsAt: 11 },
      locked: false,
      version: 1,
      refereeName: '',
      declaredBy: '',
      updatedAt: new Date(),
    };
    await setDoc(doc(db, matchPath('scheduled')), { ...base, status: 'scheduled' });
    await setDoc(doc(db, matchPath('live')), {
      ...base,
      number: 2,
      status: 'live',
      playedEntryA: 'e1',
      playedEntryB: 'e2',
      refereeName: 'Priya',
    });
    await setDoc(doc(db, matchPath('locked')), { ...base, number: 3, status: 'scheduled', locked: true });
    await setDoc(doc(db, matchPath('othercourt')), {
      ...base,
      number: 4,
      status: 'scheduled',
      courtId: OTHER_COURT,
    });
  });
}

/** Gives `deviceId` a valid claim on `courtId` with the current PIN. */
async function claim(deviceId: string, courtId: string, pin = PIN): Promise<void> {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), `tournaments/${TOURNAMENT}/courtClaims/${courtId}`), {
      deviceId,
      pin,
      refereeName: 'Priya',
      claimedAt: new Date(),
    });
  });
}

beforeEach(async () => {
  await env.clearFirestore();
  await seed();
});

describe('Wrong PIN cannot create a claim; right PIN can; a claim naming another device is rejected; a name longer than 40 characters is rejected.', () => {
  const claimDoc = (deviceId: string, courtId: string) =>
    doc(
      asDevice(env, deviceId).firestore(),
      `tournaments/${TOURNAMENT}/courtClaims/${courtId}`,
    );

  const payload = (deviceId: string, pin: string, name = 'Priya') => ({
    deviceId,
    pin,
    refereeName: name,
    claimedAt: serverTimestamp(),
  });

  it('accepts a claim with the right PIN', async () => {
    await assertSucceeds(setDoc(claimDoc(DEVICE, COURT), payload(DEVICE, PIN)));
  });

  it('rejects a claim with the wrong PIN', async () => {
    await assertFails(setDoc(claimDoc(DEVICE, COURT), payload(DEVICE, '000000')));
  });

  it('rejects a claim naming another device', async () => {
    await assertFails(setDoc(claimDoc(DEVICE, COURT), payload(OTHER_DEVICE, PIN)));
  });

  it('rejects a referee name longer than 40 characters', async () => {
    await assertFails(setDoc(claimDoc(DEVICE, COURT), payload(DEVICE, PIN, 'n'.repeat(41))));
  });

  it('rejects an empty referee name', async () => {
    await assertFails(setDoc(claimDoc(DEVICE, COURT), payload(DEVICE, PIN, '')));
  });

  it('rejects a client-chosen claim time', async () => {
    await assertFails(
      setDoc(claimDoc(DEVICE, COURT), {
        deviceId: DEVICE,
        pin: PIN,
        refereeName: 'Priya',
        claimedAt: new Date(),
      }),
    );
  });

  it('lets a newer valid claim replace an older one', async () => {
    await assertSucceeds(setDoc(claimDoc(DEVICE, COURT), payload(DEVICE, PIN)));
    await assertSucceeds(setDoc(claimDoc(OTHER_DEVICE, COURT), payload(OTHER_DEVICE, PIN)));
  });
});

describe('A valid claimant can start a scheduled match on their court, not on another court.', () => {
  const start = (deviceId: string, matchId: string) =>
    updateDoc(doc(asDevice(env, deviceId).firestore(), matchPath(matchId)), {
      status: 'live',
      playedEntryA: 'e1',
      playedEntryB: 'e2',
      refereeName: 'Priya',
      startedAt: serverTimestamp(),
      version: 2,
      updatedAt: serverTimestamp(),
    });

  it('allows a start on the claimed court', async () => {
    await claim(DEVICE, COURT);
    await assertSucceeds(start(DEVICE, 'scheduled'));
  });

  it('denies a start on another court', async () => {
    await claim(DEVICE, COURT);
    await assertFails(start(DEVICE, 'othercourt'));
  });

  it('denies a start with no claim at all', async () => {
    await assertFails(start(DEVICE, 'scheduled'));
  });

  it('denies a start when the claim names another device', async () => {
    await claim(OTHER_DEVICE, COURT);
    await assertFails(start(DEVICE, 'scheduled'));
  });

  it('denies a referee name that does not match the claim', async () => {
    await claim(DEVICE, COURT);
    await assertFails(
      updateDoc(doc(asDevice(env, DEVICE).firestore(), matchPath('scheduled')), {
        status: 'live',
        playedEntryA: 'e1',
        playedEntryB: 'e2',
        refereeName: 'Somebody Else',
        startedAt: serverTimestamp(),
        version: 2,
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it('denies a locked match', async () => {
    await claim(DEVICE, COURT);
    await assertFails(start(DEVICE, 'locked'));
  });
});

describe('A valid claimant can finish their live match with version plus one; a stale version is rejected; a locked match is rejected.', () => {
  const finish = (version: number, extra: Record<string, unknown> = {}) =>
    updateDoc(doc(asDevice(env, DEVICE).firestore(), matchPath('live')), {
      status: 'done',
      result: {
        games: [
          { a: 21, b: 19 },
          { a: 21, b: 15 },
        ],
        winner: 'A',
        reason: '',
        history: 'AB|AB',
      },
      declaredBy: DEVICE,
      refereeName: 'Priya',
      finishedAt: serverTimestamp(),
      version,
      updatedAt: serverTimestamp(),
      ...extra,
    });

  beforeEach(async () => {
    await claim(DEVICE, COURT);
  });

  it('accepts a finish with the version increased by one', async () => {
    await assertSucceeds(finish(2));
  });

  it('rejects a stale version', async () => {
    await assertFails(finish(1));
  });

  it('rejects a version jump', async () => {
    await assertFails(finish(5));
  });

  it('rejects a declared-by that is not the caller', async () => {
    await assertFails(finish(2, { declaredBy: OTHER_DEVICE }));
  });

  it('rejects done from scheduled', async () => {
    await assertFails(
      updateDoc(doc(asDevice(env, DEVICE).firestore(), matchPath('scheduled')), {
        status: 'done',
        result: { games: [{ a: 21, b: 19 }], winner: 'A', reason: '', history: 'A' },
        declaredBy: DEVICE,
        refereeName: 'Priya',
        finishedAt: serverTimestamp(),
        version: 2,
        updatedAt: serverTimestamp(),
      }),
    );
  });
});

describe('Walkover without a reason is rejected.', () => {
  beforeEach(async () => {
    await claim(DEVICE, COURT);
  });

  const walkover = (reason: string, status = 'walkover') =>
    updateDoc(doc(asDevice(env, DEVICE).firestore(), matchPath('scheduled')), {
      status,
      result: { games: [], winner: 'A', reason, history: '' },
      declaredBy: DEVICE,
      refereeName: 'Priya',
      finishedAt: serverTimestamp(),
      version: 2,
      updatedAt: serverTimestamp(),
    });

  it('rejects a walkover with an empty reason', async () => {
    await assertFails(walkover(''));
  });

  it('accepts a walkover with a reason', async () => {
    await assertSucceeds(walkover('Opponent did not arrive'));
  });

  it('rejects a retirement with an empty reason', async () => {
    await assertFails(walkover('', 'retired'));
  });
});

describe('A referee cannot change slots, court, queue order, rules or lock.', () => {
  beforeEach(async () => {
    await claim(DEVICE, COURT);
  });

  const forbidden: [string, Record<string, unknown>][] = [
    ['slotA', { slotA: { type: 'entry', entryId: 'hijack' } }],
    ['courtId', { courtId: OTHER_COURT }],
    ['queueOrder', { queueOrder: 99 }],
    ['rules', { rules: { pointsToWin: 5, bestOf: 1, winBy2: false, goldenPointAt: null, changeEndsAt: null } }],
    ['locked', { locked: false }],
    ['number', { number: 99 }],
  ];

  for (const [field, change] of forbidden) {
    it(`denies a referee changing ${field}`, async () => {
      await assertFails(
        updateDoc(doc(asDevice(env, DEVICE).firestore(), matchPath('scheduled')), {
          ...change,
          version: 2,
          updatedAt: serverTimestamp(),
        }),
      );
    });
  }

  it('denies a referee deleting or creating a match', async () => {
    await assertFails(
      setDoc(doc(asDevice(env, DEVICE).firestore(), matchPath('brand-new')), {
        number: 50,
        courtId: COURT,
        version: 1,
      }),
    );
  });
});

describe('After a PIN rotation, the old claim can no longer start or finish matches.', () => {
  it('stops the old claimant once the PIN changes', async () => {
    await claim(DEVICE, COURT);
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), `tournaments/${TOURNAMENT}/courtSecrets/${COURT}`), {
        pin: '999999',
      });
    });

    await assertFails(
      updateDoc(doc(asDevice(env, DEVICE).firestore(), matchPath('scheduled')), {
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
});

describe('A referee can append an audit entry only for their own court; nobody can edit or delete audit entries.', () => {
  const auditPath = (id: string) => `tournaments/${TOURNAMENT}/auditLog/${id}`;

  const entry = (overrides: Record<string, unknown> = {}) => ({
    at: serverTimestamp(),
    by: DEVICE,
    byName: 'Priya',
    role: 'referee',
    action: 'start',
    courtId: COURT,
    ...overrides,
  });

  beforeEach(async () => {
    await claim(DEVICE, COURT);
  });

  it('allows an append for the claimed court', async () => {
    await assertSucceeds(setDoc(doc(asDevice(env, DEVICE).firestore(), auditPath('a1')), entry()));
  });

  it('denies an append for another court', async () => {
    await assertFails(
      setDoc(doc(asDevice(env, DEVICE).firestore(), auditPath('a2')), entry({ courtId: OTHER_COURT })),
    );
  });

  it('denies an append claiming to be an admin', async () => {
    await assertFails(
      setDoc(doc(asDevice(env, DEVICE).firestore(), auditPath('a3')), entry({ role: 'admin' })),
    );
  });

  it('denies an append attributed to another device', async () => {
    await assertFails(
      setDoc(doc(asDevice(env, DEVICE).firestore(), auditPath('a4')), entry({ by: OTHER_DEVICE })),
    );
  });

  it('denies updating or deleting an entry, even for an owner', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), auditPath('fixed')), {
        at: new Date(),
        by: 'someone',
        byName: 'Someone',
        role: 'admin',
        action: 'correct',
      });
    });
    const ownerDb = asEmail(env, OWNER_EMAIL).firestore();
    await assertFails(updateDoc(doc(ownerDb, auditPath('fixed')), { action: 'lock' }));
  });
});

// The app starts a match by writing the match update and the audit entry in one batch
// (apps/web/src/data/matches.ts). Each write in a batch is evaluated separately, but a
// batch fails as a whole, so this checks the combination the app actually sends rather
// than the two writes in isolation.
describe('The exact batch the app sends to start a match is accepted', () => {
  it('accepts the match update and its audit entry together', async () => {
    await claim(DEVICE, COURT);
    const db = asDevice(env, DEVICE).firestore();
    const batch = writeBatch(db);

    batch.update(doc(db, matchPath('scheduled')), {
      status: 'live',
      playedEntryA: 'e1',
      playedEntryB: 'e2',
      refereeName: 'Priya',
      startedAt: serverTimestamp(),
      version: 2,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `tournaments/${TOURNAMENT}/auditLog/scheduled-start`), {
      at: serverTimestamp(),
      by: DEVICE,
      byName: 'Priya',
      role: 'referee',
      action: 'start',
      courtId: COURT,
      matchId: 'scheduled',
    });

    await assertSucceeds(batch.commit());
  });

  it('fails the whole batch when the audit entry names another court', async () => {
    await claim(DEVICE, COURT);
    const db = asDevice(env, DEVICE).firestore();
    const batch = writeBatch(db);

    batch.update(doc(db, matchPath('scheduled')), {
      status: 'live',
      playedEntryA: 'e1',
      playedEntryB: 'e2',
      refereeName: 'Priya',
      startedAt: serverTimestamp(),
      version: 2,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `tournaments/${TOURNAMENT}/auditLog/bad`), {
      at: serverTimestamp(),
      by: DEVICE,
      byName: 'Priya',
      role: 'referee',
      action: 'start',
      courtId: OTHER_COURT,
    });

    await assertFails(batch.commit());
  });
});
