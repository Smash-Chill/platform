// Wipe the emulator back to an empty club (P0 helper).
//
// `npm run seed` fills the emulator with a demo tournament so screens have something to
// show. This does the opposite: it removes every tournament, player, registration,
// notice and template, leaving only what is needed to sign in and start — the admins and
// their Realtime Database mirror.
//
// Use it to walk through the real process from nothing: create a tournament, take
// registrations, pair people, choose a format, lock the draw and score it.
//
// Emulators only, with the same guard the seed uses: it refuses to touch anything whose
// project ID is not a demo- one, so this can never be pointed at production.
//
// Usage:
//   npm run emulators     # in one terminal
//   npm run reset         # in another

import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';

const PROJECT_ID = process.env.GCLOUD_PROJECT ?? 'demo-snc';

const OWNERS = ['smashandchill26@gmail.com', 'darshansadashiva@gmail.com'];
const ADMINS = [
  { email: 'admin.one@example.com', name: 'Admin One' },
  { email: 'admin.two@example.com', name: 'Admin Two' },
];

function refuseIfNotEmulated() {
  const problems = [];
  if (!PROJECT_ID.startsWith('demo-')) {
    problems.push(`project "${PROJECT_ID}" is not a demo- project, so it may be a real one`);
  }
  if (process.env.FIRESTORE_EMULATOR_HOST === undefined) {
    problems.push('FIRESTORE_EMULATOR_HOST is not set');
  }
  if (
    process.env.FIREBASE_DATABASE_EMULATOR_HOST === undefined &&
    process.env.DATABASE_EMULATOR_HOST === undefined
  ) {
    problems.push('FIREBASE_DATABASE_EMULATOR_HOST is not set');
  }
  if (problems.length > 0) {
    console.error('Refusing to reset:');
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error('\nStart the emulators first: npm run emulators');
    process.exit(1);
  }
}

/** Delete a collection and everything under it, in pages so a big one cannot blow up. */
async function deleteCollection(db, path) {
  let removed = 0;
  for (;;) {
    const snapshot = await db.collection(path).limit(200).get();
    if (snapshot.empty) return removed;
    // recursiveDelete takes the subcollections (a tournament's matches, entries, groups,
    // registrations and court secrets) with the document.
    for (const doc of snapshot.docs) {
      await db.recursiveDelete(doc.ref);
      removed += 1;
    }
  }
}

async function main() {
  refuseIfNotEmulated();

  const app = initializeApp({
    projectId: PROJECT_ID,
    databaseURL: `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST ?? '127.0.0.1:9000'}/?ns=${PROJECT_ID}-default-rtdb`,
  });

  const db = getFirestore();
  const rtdb = getDatabase();
  const now = new Date();

  const collections = [
    'tournaments',
    'players',
    'playerPrivate',
    'playerPhones',
    'announcements',
    'templates',
    'admins',
  ];

  console.log(`Clearing project ${PROJECT_ID}:`);
  for (const path of collections) {
    const removed = await deleteCollection(db, path);
    console.log(`  ${path}: ${String(removed)} removed`);
  }

  // Live scores, claims and PINs all live in the Realtime Database.
  await rtdb.ref('live').remove();
  await rtdb.ref('claims').remove();
  await rtdb.ref('secrets').remove();
  console.log('  realtime database: live, claims and secrets cleared');

  // Put back the two admins, and nothing else. Owners are not seeded: they live in the
  // rules files (D-09) and cannot be added or removed through this collection.
  const batch = db.batch();
  for (const admin of ADMINS) {
    batch.set(db.doc(`admins/${admin.email}`), {
      email: admin.email,
      name: admin.name,
      active: true,
      addedBy: OWNERS[0],
      addedAt: now,
      updatedAt: now,
    });
  }
  await batch.commit();

  const mirror = {};
  for (const admin of ADMINS) mirror[admin.email.replaceAll('.', ',')] = true;
  await rtdb.ref('adminMirror').set(mirror);

  console.log('');
  console.log('Empty club. Signed-in owners:');
  for (const owner of OWNERS) console.log(`  ${owner}`);
  console.log('');
  console.log('Start at /admin and create a tournament. Court PINs are generated with it,');
  console.log('and the Control page reveals them.');

  await deleteApp(app);
}

main().catch((error) => {
  console.error('Reset failed:', error);
  process.exit(1);
});
