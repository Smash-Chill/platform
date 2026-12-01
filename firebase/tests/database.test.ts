// SECURITY.md section 7, the Realtime Database checklist.

import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { get, ref, serverTimestamp, set } from 'firebase/database';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  ADMIN_EMAIL,
  COURT,
  DEVICE,
  OTHER_COURT,
  OTHER_DEVICE,
  OUTSIDER_EMAIL,
  OWNER_EMAIL,
  PIN,
  TOURNAMENT,
  asDevice,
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

const encode = (email: string) => email.toLowerCase().replaceAll('.', ',');

const livePath = `live/${TOURNAMENT}/${COURT}`;
const claimPath = `claims/${TOURNAMENT}/${COURT}`;
const secretPath = `secrets/${TOURNAMENT}/${COURT}`;

const liveRecord = (overrides: Record<string, unknown> = {}) => ({
  matchId: 'm1',
  a: 11,
  b: 9,
  games: [{ a: 21, b: 19 }],
  gameNo: 2,
  status: 'live',
  by: DEVICE,
  updatedAt: serverTimestamp(),
  ...overrides,
});

beforeEach(async () => {
  await env.clearDatabase();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.database();
    await set(ref(db, secretPath), { pin: PIN });
    await set(ref(db, `secrets/${TOURNAMENT}/${OTHER_COURT}`), { pin: '654321' });
    await set(ref(db, `adminMirror/${encode(ADMIN_EMAIL)}`), true);
    await set(ref(db, livePath), {
      matchId: 'm0',
      a: 0,
      b: 0,
      games: [],
      gameNo: 1,
      status: 'idle',
      by: 'seed',
      updatedAt: 1,
    });
  });
});

describe('Anyone can read live; nobody but admins can read secrets.', () => {
  it('lets the public read a live record', async () => {
    await assertSucceeds(get(ref(asPublic(env).database(), livePath)));
  });

  it('lets the public read every court of a tournament, which the TV board needs', async () => {
    await assertSucceeds(get(ref(asPublic(env).database(), `live/${TOURNAMENT}`)));
  });

  it('denies the public reading a secret', async () => {
    await assertFails(get(ref(asPublic(env).database(), secretPath)));
  });

  it('denies a referee device reading a secret', async () => {
    await assertFails(get(ref(asDevice(env, DEVICE).database(), secretPath)));
  });

  it('denies an outsider with a Google account reading a secret', async () => {
    await assertFails(get(ref(asEmail(env, OUTSIDER_EMAIL).database(), secretPath)));
  });

  it('lets an owner read and write a secret', async () => {
    const db = asEmail(env, OWNER_EMAIL).database();
    await assertSucceeds(get(ref(db, secretPath)));
    await assertSucceeds(set(ref(db, secretPath), { pin: '222222' }));
  });
});

describe('Wrong PIN claim rejected; right PIN accepted; newest claim replaces the old one.', () => {
  const payload = (deviceId: string, pin: string, name = 'Priya') => ({
    deviceId,
    pin,
    refereeName: name,
    claimedAt: serverTimestamp(),
  });

  it('accepts a claim with the right PIN', async () => {
    await assertSucceeds(
      set(ref(asDevice(env, DEVICE).database(), claimPath), payload(DEVICE, PIN)),
    );
  });

  it('rejects a claim with the wrong PIN', async () => {
    await assertFails(
      set(ref(asDevice(env, DEVICE).database(), claimPath), payload(DEVICE, '000000')),
    );
  });

  it('rejects a claim naming another device', async () => {
    await assertFails(
      set(ref(asDevice(env, DEVICE).database(), claimPath), payload(OTHER_DEVICE, PIN)),
    );
  });

  it('rejects a claim missing a required field', async () => {
    await assertFails(
      set(ref(asDevice(env, DEVICE).database(), claimPath), {
        deviceId: DEVICE,
        pin: PIN,
        claimedAt: serverTimestamp(),
      }),
    );
  });

  it('lets the newest valid claim replace the old one', async () => {
    await assertSucceeds(
      set(ref(asDevice(env, DEVICE).database(), claimPath), payload(DEVICE, PIN)),
    );
    await assertSucceeds(
      set(ref(asDevice(env, OTHER_DEVICE).database(), claimPath), payload(OTHER_DEVICE, PIN)),
    );
  });
});

describe('The replaced device can no longer read the claim.', () => {
  it('lets a device read its own claim but not another device\'s', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await set(ref(context.database(), claimPath), {
        deviceId: DEVICE,
        pin: PIN,
        refereeName: 'Priya',
        claimedAt: 1,
      });
    });

    await assertSucceeds(get(ref(asDevice(env, DEVICE).database(), claimPath)));
    await assertFails(get(ref(asDevice(env, OTHER_DEVICE).database(), claimPath)));
  });
});

describe('A claimant can write live only for their court; extra fields, negative scores, game number 6 and a non-server time are rejected.', () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await set(ref(context.database(), claimPath), {
        deviceId: DEVICE,
        pin: PIN,
        refereeName: 'Priya',
        claimedAt: 1,
      });
    });
  });

  const write = (overrides: Record<string, unknown> = {}, path = livePath) =>
    set(ref(asDevice(env, DEVICE).database(), path), liveRecord(overrides));

  it('accepts a valid live record for the claimed court', async () => {
    await assertSucceeds(write());
  });

  it('denies writing another court', async () => {
    await assertFails(write({}, `live/${TOURNAMENT}/${OTHER_COURT}`));
  });

  it('rejects an extra field', async () => {
    await assertFails(write({ cheat: true }));
  });

  it('rejects a negative score', async () => {
    await assertFails(write({ a: -1 }));
  });

  it('rejects a score above 99', async () => {
    await assertFails(write({ a: 100 }));
  });

  it('rejects game number 6', async () => {
    await assertFails(write({ gameNo: 6 }));
  });

  it('rejects game number 0', async () => {
    await assertFails(write({ gameNo: 0 }));
  });

  it('rejects an unknown status', async () => {
    await assertFails(write({ status: 'paused' }));
  });

  it('rejects a time the client chose', async () => {
    await assertFails(write({ updatedAt: Date.now() }));
  });

  it('rejects a by that is not the caller', async () => {
    await assertFails(write({ by: OTHER_DEVICE }));
  });

  it('rejects a missing required field', async () => {
    await assertFails(
      set(ref(asDevice(env, DEVICE).database(), livePath), {
        matchId: 'm1',
        a: 1,
        b: 0,
        by: DEVICE,
        updatedAt: serverTimestamp(),
      }),
    );
  });
});

describe('After a PIN rotation, the old claimant cannot write live.', () => {
  it('stops the old claimant once the secret changes', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      const db = context.database();
      await set(ref(db, claimPath), {
        deviceId: DEVICE,
        pin: PIN,
        refereeName: 'Priya',
        claimedAt: 1,
      });
      await set(ref(db, secretPath), { pin: '999999' });
    });

    await assertFails(set(ref(asDevice(env, DEVICE).database(), livePath), liveRecord()));
  });
});

describe('Only owners can write the admin mirror; an admin listed there can write secrets.', () => {
  it('allows an owner to write the mirror', async () => {
    await assertSucceeds(
      set(ref(asEmail(env, OWNER_EMAIL).database(), `adminMirror/${encode('new@example.com')}`), true),
    );
  });

  it('denies an admin writing the mirror', async () => {
    await assertFails(
      set(ref(asEmail(env, ADMIN_EMAIL).database(), `adminMirror/${encode('new@example.com')}`), true),
    );
  });

  it('denies anyone reading the mirror, which only the rules use', async () => {
    await assertFails(get(ref(asEmail(env, ADMIN_EMAIL).database(), 'adminMirror')));
  });

  it('lets an admin listed in the mirror write a secret', async () => {
    await assertSucceeds(
      set(ref(asEmail(env, ADMIN_EMAIL).database(), secretPath), { pin: '333333' }),
    );
  });

  it('denies an admin not listed in the mirror', async () => {
    await assertFails(
      set(ref(asEmail(env, OUTSIDER_EMAIL).database(), secretPath), { pin: '444444' }),
    );
  });

  it('lets an admin write a live record for any court', async () => {
    await assertSucceeds(
      set(ref(asEmail(env, ADMIN_EMAIL).database(), livePath), liveRecord({ by: ADMIN_EMAIL })),
    );
  });
});
