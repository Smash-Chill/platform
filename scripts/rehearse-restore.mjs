// Rehearse the whole export and restore cycle against the emulators (P7.3).
//
// OPERATIONS.md section 4 says to rehearse a full restore before the first event and
// after any schema change. A rehearsal that needs production credentials and a spare
// afternoon is one nobody will ever run, so this does the entire thing with one command
// and no accounts:
//
//   seed  ->  export  ->  wipe  ->  restore  ->  compare
//
// It checks two things, and the second is the interesting one:
//
//   1. Everything that should come back, does. Tournaments, matches, results, players,
//      announcements.
//   2. Everything that should NOT come back, doesn't. Phone numbers and private player
//      records must be **zero** after a restore.
//
// Check 2 exists because "the export does not contain phone numbers" is the entire
// justification for having no encryption key (DECISIONS.md D-13). If someone later adds
// a private collection back into scripts/backup.mjs — by tidying the excluded list, or
// by adding a new collection and not thinking about it — that claim quietly becomes
// false, every export starts carrying personal data in plain JSON onto someone's
// laptop, and non-negotiable 8 is broken with nothing to notice it. This turns the
// promise into a test.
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

/** Collections the export must never bring back. */
const MUST_BE_EMPTY = ['playerPrivate', 'playerPhones'];

/** Collections the export must bring back intact. */
const MUST_SURVIVE = ['players', 'announcements', 'tournaments', 'matches', 'results'];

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
  console.log('Rehearsing export and restore against the emulators.\n');

  console.log('1. Seeding demo data...');
  run(['scripts/seed.mjs']);
  const before = await census();
  console.log(`   ${JSON.stringify(before.counts)}`);
  console.log(`   ${String(before.phones)} phone numbers stored`);

  if (before.phones === 0) {
    throw new Error(
      'the seed stored no phone numbers, so this run cannot prove they are excluded',
    );
  }

  console.log('\n2. Exporting...');
  const exportRoot = join(workDir, 'export');
  run(['scripts/backup.mjs', '--out', exportRoot]);
  const stamp = new Date().toISOString().slice(0, 10);
  const exportDir = join(exportRoot, stamp);

  console.log('\n3. Wiping everything...');
  run(['scripts/reset.mjs']);
  const wiped = await census();
  if (wiped.counts.tournaments !== 0 || wiped.counts.players !== 0) {
    throw new Error('the wipe left data behind, so the restore would prove nothing');
  }
  console.log('   empty');

  console.log('\n4. Restoring...');
  run(['scripts/restore.mjs', '--from', exportDir, '--target', 'emulator']);

  console.log('\n5. Comparing...');
  const after = await census();

  const problems = [];

  for (const name of MUST_SURVIVE) {
    if (after.counts[name] !== before.counts[name]) {
      problems.push(
        `${name} did not come back: ${String(before.counts[name])} before, ` +
          `${String(after.counts[name])} after`,
      );
    }
  }

  // The other direction, and the one that protects non-negotiable 8.
  for (const name of MUST_BE_EMPTY) {
    if (after.counts[name] !== 0) {
      problems.push(
        `${name} came back with ${String(after.counts[name])} documents and must be empty: ` +
          'the export is carrying private data, which it must never do',
      );
    }
  }
  if (after.phones !== 0) {
    problems.push(
      `${String(after.phones)} phone numbers were restored and none should have been: ` +
        'check the excluded list in scripts/backup.mjs',
    );
  }

  if (problems.length > 0) {
    console.error('\nREHEARSAL FAILED:');
    for (const problem of problems) console.error(`  - ${problem}`);
    process.exit(1);
  }

  console.log(`   ${JSON.stringify(after.counts)}`);
  console.log('\nRehearsal passed.');
  console.log(`  ${String(before.counts.matches)} matches and ${String(before.counts.results)} results came back.`);
  console.log(`  ${String(before.phones)} phone numbers were correctly NOT exported.`);
  console.log('\nRecord the date in OPERATIONS.md section 8.');
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
