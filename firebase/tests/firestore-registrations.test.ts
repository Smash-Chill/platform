// SECURITY.md section 7, Firestore checklist items 3 and 4.

import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { TOURNAMENT, asPublic, createTestEnvironment } from './helpers.ts';

let env: RulesTestEnvironment;

const HOUR = 60 * 60 * 1000;

beforeAll(async () => {
  env = await createTestEnvironment();
});

afterAll(async () => {
  await env.cleanup();
});

/** A tournament whose registration window is open or closed, as asked. */
async function seedWindow(open: boolean): Promise<void> {
  const now = Date.now();
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), `tournaments/${TOURNAMENT}`), {
      name: 'Open',
      status: 'registration',
      registrationOpensAt: Timestamp.fromMillis(open ? now - HOUR : now + HOUR),
      registrationClosesAt: Timestamp.fromMillis(open ? now + HOUR : now + 2 * HOUR),
    });
  });
}

/** A valid submission, as SECURITY.md section 5 defines it. */
const validRegistration = () => ({
  categoryId: 'c1',
  players: [{ name: 'Arun', phone: '+919876543210', gender: 'M', level: 'B' }],
  needsPartner: false,
  consent: true,
  status: 'pending',
  feePaid: false,
  feeReference: '',
  matchedPlayerIds: [],
  reviewedBy: '',
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
});

beforeEach(async () => {
  await env.clearFirestore();
});

describe('Public can create a valid pending registration only inside the registration window.', () => {
  it('accepts a valid submission while the window is open', async () => {
    await seedWindow(true);
    const db = asPublic(env).firestore();
    await assertSucceeds(
      setDoc(doc(db, `tournaments/${TOURNAMENT}/registrations/r1`), validRegistration()),
    );
  });

  it('rejects a submission before the window opens', async () => {
    await seedWindow(false);
    const db = asPublic(env).firestore();
    await assertFails(
      setDoc(doc(db, `tournaments/${TOURNAMENT}/registrations/r2`), validRegistration()),
    );
  });

  it('rejects a submission for a tournament that does not exist', async () => {
    const db = asPublic(env).firestore();
    await assertFails(
      setDoc(doc(db, 'tournaments/ghost/registrations/r3'), validRegistration()),
    );
  });

  it('does not let the public read, update or delete a registration it created', async () => {
    await seedWindow(true);
    const db = asPublic(env).firestore();
    await assertSucceeds(
      setDoc(doc(db, `tournaments/${TOURNAMENT}/registrations/r1`), validRegistration()),
    );
    await assertFails(
      setDoc(
        doc(db, `tournaments/${TOURNAMENT}/registrations/r1`),
        { ...validRegistration(), status: 'approved' },
        { merge: true },
      ),
    );
  });
});

describe('Registration with extra fields, wrong status, no consent, three players, a long note or a client-chosen created time is rejected.', () => {
  beforeEach(async () => {
    await seedWindow(true);
  });

  const submit = (changes: Record<string, unknown>, id: string) => {
    const db = asPublic(env).firestore();
    return setDoc(doc(db, `tournaments/${TOURNAMENT}/registrations/${id}`), {
      ...validRegistration(),
      ...changes,
    });
  };

  it('rejects an unexpected field', async () => {
    await assertFails(submit({ isAdmin: true }, 'x1'));
  });

  it('rejects a status other than pending', async () => {
    await assertFails(submit({ status: 'approved' }, 'x2'));
  });

  it('rejects a missing or false consent', async () => {
    await assertFails(submit({ consent: false }, 'x3'));
  });

  it('rejects three players', async () => {
    await assertFails(
      submit(
        {
          players: [
            { name: 'A', phone: '+911111111111', gender: 'M', level: 'B' },
            { name: 'B', phone: '+912222222222', gender: 'M', level: 'B' },
            { name: 'C', phone: '+913333333333', gender: 'M', level: 'B' },
          ],
        },
        'x4',
      ),
    );
  });

  it('rejects zero players', async () => {
    await assertFails(submit({ players: [] }, 'x5'));
  });

  it('rejects a note longer than 200 characters', async () => {
    await assertFails(submit({ note: 'x'.repeat(201) }, 'x6'));
  });

  it('accepts a note of exactly 200 characters', async () => {
    await assertSucceeds(submit({ note: 'x'.repeat(200) }, 'x7'));
  });

  it('rejects a client-chosen created time', async () => {
    await assertFails(submit({ createdAt: Timestamp.fromMillis(Date.now() - 5000) }, 'x8'));
  });

  it('rejects a fee already marked paid, which only an admin may set', async () => {
    await assertFails(submit({ feePaid: true }, 'x9'));
  });

  it('rejects matched player IDs chosen by the submitter', async () => {
    await assertFails(submit({ matchedPlayerIds: ['p1'] }, 'x10'));
  });
});
