// Shared setup for the security rules tests (SECURITY.md section 7).
//
// Every test runs against the emulators, which `npm run test:rules` starts and stops
// (P1.6). The rules files are read from disk, so a test can never pass against rules
// that are not the ones we deploy.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';

const here = dirname(fileURLToPath(import.meta.url));
const firebaseDir = resolve(here, '..');

/** The two owner emails, hard-coded in both rules files (OPERATIONS.md section 1). */
export const OWNER_EMAIL = 'smashandchill26@gmail.com';
export const SECOND_OWNER_EMAIL = 'darshansadashiva@gmail.com';
export const ADMIN_EMAIL = 'admin.one@example.com';
export const DEACTIVATED_ADMIN_EMAIL = 'admin.gone@example.com';
export const OUTSIDER_EMAIL = 'nobody@example.com';

export const TOURNAMENT = 't1';
export const COURT = '1';
export const OTHER_COURT = '2';
export const PIN = '123456';
export const DEVICE = 'device-one';
export const OTHER_DEVICE = 'device-two';

export async function createTestEnvironment(): Promise<RulesTestEnvironment> {
  return initializeTestEnvironment({
    projectId: 'demo-snc',
    firestore: { rules: readFileSync(resolve(firebaseDir, 'firestore.rules'), 'utf8') },
    database: { rules: readFileSync(resolve(firebaseDir, 'database.rules.json'), 'utf8') },
  });
}

/** A signed-in Google account with a verified email, which is what admin checks need. */
export const asEmail = (env: RulesTestEnvironment, email: string): RulesTestContext =>
  env.authenticatedContext(`uid-${email}`, { email, email_verified: true });

/** An anonymous referee device. */
export const asDevice = (env: RulesTestEnvironment, deviceId: string): RulesTestContext =>
  env.authenticatedContext(deviceId, { firebase: { sign_in_provider: 'anonymous' } });

export const asPublic = (env: RulesTestEnvironment): RulesTestContext =>
  env.unauthenticatedContext();
