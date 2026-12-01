// Rehearse the whole backup and restore cycle against the emulators (P7.3).
//
// OPERATIONS.md section 4 says to rehearse a full restore before the first event and
// after any schema change. A rehearsal that needs production credentials, a real key
// pair and a spare afternoon is one nobody will ever run, so this does the entire thing
// with one command and no accounts:
//
//   seed  ->  back up  ->  wipe  ->  restore  ->  compare
//
// It fails loudly if anything does not come back, including the private half, so "the
// backups are fine" is a statement someone has actually checked rather than assumed.
//
// Usage:
//   npm run emulators        # in one terminal
//   npm run restore:rehearse # in another

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { generateBackupKeyPair } from './crypto.mjs';

const PROJECT_ID = process.env.GCLOUD_PROJECT ?? 'demo-snc';

if (process.env.FIRESTORE_EMULATOR_HOST === undefined) {
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
}
if (process.env.FIREBASE_DATABASE_EMULATOR_HOST === undefined) {
  process.env.FIREBASE_DATABASE_EMULATOR_HOST = '127.0.0.1:9000';
}
if (!PROJECT_ID.startsWith('demo-')) {
  console.error(`Refusing to rehearse against "${PROJECT_ID}": not a demo- project.`);
  process.exit(1);
}

const run = (args, env = {}) =>
  execFileSync(process.execPath, args, {
    stdio: ['ignore', 'pipe', 'inherit'],
    env: { ...process.env, ...env },
  }).toString();

/** What the database holds, in a form two snapshots can be compared by. */
async function census() {
  const app = initializeApp({ projectId: PROJECT_ID }, `census-${String(Date.now())}`);
  const db = getFirestore(app);
  const counts = {};
  let phones = 0;

  for (const name of ['players', 'playerPrivate', 'playerPhones', 'admins', 'announcements']) {
    const snapshot = await db.collection(name).get();
    counts[name] = snapshot.size;
    if (name === 'playerPrivate') {
      phones = snapshot.docs.filter((doc) => typeof doc.data().phone === 'string').length;
    }
  }

  const tournaments = await db.collection('tournaments').get();
  counts.tournaments = tournaments.size;
  counts.matches = 0;
  counts.results = 0;
  for (const tournament of tournaments.docs) {
    const matches = await db.collection(`tournaments/${tournament.id}/matches`).get();
    counts.matches += matches.size;
    counts.results += matches.docs.filter((doc) => doc.data().result !== undefined).length;
  }

  await deleteApp(app);
  return { counts, phones };
}

const workDir = mkdtempSync(join(tmpdir(), 'snc-rehearsal-'));

try {
  console.log('Rehearsing backup and restore against the emulators.\n');

  // A throwaway key pair: a rehearsal must never need the real private key.
  const { publicKey, privateKey } = generateBackupKeyPair();

  console.log('1. Seeding demo data...');
  run(['scripts/seed.mjs']);
  const before = await census();
  console.log(`   ${JSON.stringify(before.counts)}`);
  console.log(`   ${String(before.phones)} phone numbers stored`);

  console.log('\n2. Backing up...');
  const backupRoot = join(workDir, 'backup');
  run(['scripts/backup.mjs', '--out', backupRoot], { BACKUP_PUBLIC_KEY: publicKey });
  const stamp = new Date().toISOString().slice(0, 10);
  const backupDir = join(backupRoot, stamp);

  console.log('\n3. Wiping everything...');
  run(['scripts/reset.mjs']);
  const wiped = await census();
  if (wiped.counts.tournaments !== 0 || wiped.counts.players !== 0) {
    throw new Error('the wipe left data behind, so the restore would prove nothing');
  }
  console.log('   empty');

  console.log('\n4. Restoring...');
  run(['scripts/restore.mjs', '--from', backupDir, '--target', 'emulator'], {
    BACKUP_PRIVATE_KEY: privateKey,
  });

  console.log('\n5. Comparing...');
  const after = await census();

  const problems = [];
  for (const [name, count] of Object.entries(before.counts)) {
    // Admins are put back by the reset itself, so they are not evidence either way.
    if (name === 'admins') continue;
    if (after.counts[name] !== count) {
      problems.push(`${name}: ${String(count)} before, ${String(after.counts[name])} after`);
    }
  }
  if (after.phones !== before.phones) {
    problems.push(`phone numbers: ${String(before.phones)} before, ${String(after.phones)} after`);
  }

  if (problems.length > 0) {
    console.error('\nREHEARSAL FAILED. The backup does not restore cleanly:');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }

  console.log(`   ${JSON.stringify(after.counts)}`);
  console.log(`   ${String(after.phones)} phone numbers restored`);
  console.log('\nRehearsal passed: everything came back, including the encrypted half.');
  console.log('Record the date in OPERATIONS.md section 8.');
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
