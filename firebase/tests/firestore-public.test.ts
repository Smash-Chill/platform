// SECURITY.md section 7, Firestore checklist items 1 and 2.

import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TOURNAMENT, asPublic, createTestEnvironment } from './helpers.ts';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createTestEnvironment();
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  // Seed one of everything with the rules switched off, so these tests check reads only.
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, `tournaments/${TOURNAMENT}`), { name: 'Open', status: 'running' });
    await setDoc(doc(db, `tournaments/${TOURNAMENT}/categories/c1`), { name: 'MD B' });
    await setDoc(doc(db, `tournaments/${TOURNAMENT}/entries/e1`), { displayName: 'A & B' });
    await setDoc(doc(db, `tournaments/${TOURNAMENT}/groups/g1`), { name: 'A1' });
    await setDoc(doc(db, `tournaments/${TOURNAMENT}/matches/m1`), { number: 1 });
    await setDoc(doc(db, 'players/p1'), { displayName: 'Arun' });
    await setDoc(doc(db, 'playerPrivate/p1'), { phone: '+919876543210' });
    await setDoc(doc(db, 'playerPhones/+919876543210'), { playerId: 'p1' });
    await setDoc(doc(db, 'templates/tpl1'), { name: 'BWF' });
    await setDoc(doc(db, 'admins/someone@example.com'), { email: 'someone@example.com' });
    await setDoc(doc(db, `tournaments/${TOURNAMENT}/registrations/r1`), { status: 'pending' });
    await setDoc(doc(db, `tournaments/${TOURNAMENT}/courtSecrets/1`), { pin: '123456' });
    await setDoc(doc(db, `tournaments/${TOURNAMENT}/courtClaims/1`), { deviceId: 'd1' });
    await setDoc(doc(db, `tournaments/${TOURNAMENT}/auditLog/a1`), { action: 'start' });
  });
});

describe('Public can read tournaments, categories, entries, groups, matches and players.', () => {
  const readable = [
    `tournaments/${TOURNAMENT}`,
    `tournaments/${TOURNAMENT}/categories/c1`,
    `tournaments/${TOURNAMENT}/entries/e1`,
    `tournaments/${TOURNAMENT}/groups/g1`,
    `tournaments/${TOURNAMENT}/matches/m1`,
    'players/p1',
  ];

  for (const path of readable) {
    it(`allows an unauthenticated read of ${path}`, async () => {
      const db = asPublic(env).firestore();
      await assertSucceeds(getDoc(doc(db, path)));
    });
  }

  it('does not let the public write what it can read', async () => {
    const db = asPublic(env).firestore();
    await assertFails(setDoc(doc(db, `tournaments/${TOURNAMENT}`), { name: 'Hijacked' }));
    await assertFails(setDoc(doc(db, 'players/p1'), { displayName: 'Hijacked' }));
    await assertFails(setDoc(doc(db, `tournaments/${TOURNAMENT}/matches/m1`), { number: 9 }));
  });
});

describe('Public cannot read playerPrivate, playerPhones, templates, registrations, secrets, claims, admins or the audit log.', () => {
  const hidden = [
    'playerPrivate/p1',
    'playerPhones/+919876543210',
    'templates/tpl1',
    'admins/someone@example.com',
    `tournaments/${TOURNAMENT}/registrations/r1`,
    `tournaments/${TOURNAMENT}/courtSecrets/1`,
    `tournaments/${TOURNAMENT}/courtClaims/1`,
    `tournaments/${TOURNAMENT}/auditLog/a1`,
  ];

  for (const path of hidden) {
    it(`denies an unauthenticated read of ${path}`, async () => {
      const db = asPublic(env).firestore();
      await assertFails(getDoc(doc(db, path)));
    });
  }

  it('denies a signed-in account that is neither owner nor admin', async () => {
    const db = env.authenticatedContext('uid-outsider', {
      email: 'nobody@example.com',
      email_verified: true,
    }).firestore();
    await assertFails(getDoc(doc(db, 'playerPrivate/p1')));
    await assertFails(getDoc(doc(db, `tournaments/${TOURNAMENT}/courtSecrets/1`)));
  });

  it('phone numbers are never in a publicly readable document', async () => {
    const db = asPublic(env).firestore();
    const player = await getDoc(doc(db, 'players/p1'));
    expect(JSON.stringify(player.data() ?? {})).not.toContain('98765');
  });
});
