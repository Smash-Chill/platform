// Export a copy of the club's data (P7.2, OPERATIONS.md section 4).
//
// Run by an owner, by hand, before and after an event. There is no nightly job and no
// second repository: both were removed on 2026-12-07 along with the encrypted-backup
// design, and DECISIONS.md D-13 records why.
//
// The short version: the old design encrypted phone numbers with a key pair whose private
// half existed on exactly one laptop and could never be regenerated. A backup nobody can
// decrypt is not a backup, and that risk was larger than the thing it protected. So this
// script does not encrypt anything. Instead it **never reads private data at all**:
//
//   - phone numbers, player private records and registrations are skipped
//   - court PINs and referee claims are skipped, because they are credentials
//
// Nothing sensitive is written, so there is no key to hold, lose, or hand over, and
// non-negotiable 8 is satisfied by construction rather than by a cipher. Phone numbers
// are the one thing an export cannot bring back; they are re-collected at the next
// registration, which is the trade DECISIONS.md D-13 now describes.
//
// Everything that makes a tournament reconstructable *is* here: tournaments, categories,
// groups, matches with their results and scoring snapshots, entries, players, ratings,
// templates, announcements and the audit log.
//
// Cost: roughly one read per document, a few thousand in all, well inside the 50,000
// daily free quota (OPERATIONS.md section 5).
//
// Usage:
//   FIREBASE_SERVICE_ACCOUNT='{...}' node scripts/backup.mjs --out ~/snc-exports
//   node scripts/backup.mjs --out ./export          # against the emulators

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deleteApp, cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';

/**
 * Collections this export refuses to read.
 *
 * Not "reads and then encrypts": does not read. The safest way to keep a phone number
 * out of a file on someone's laptop is never to fetch it.
 *
 * `registrations` is here because the registration form collects a phone number before
 * a player record exists (DATA_MODEL.md section 2). `courtSecrets` is here because PINs
 * are credentials, and they are rotated per tournament anyway, so restoring an old one
 * would be actively unhelpful.
 */
const EXCLUDED_COLLECTIONS = new Set([
  'playerPrivate',
  'playerPhones',
  'registrations',
  'courtSecrets',
  'courtClaims',
]);

/** Realtime Database subtrees that are credentials or live scratch state. */
const EXCLUDED_REALTIME = new Set(['secrets', 'claims']);

const ROOT_COLLECTIONS = [
  'admins',
  'players',
  'playerPrivate',
  'playerPhones',
  'templates',
  'announcements',
];

const TOURNAMENT_SUBCOLLECTIONS = [
  'categories',
  'registrations',
  'entries',
  'groups',
  'matches',
  'courtSecrets',
  'courtClaims',
  'auditLog',
];

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : process.argv[index + 1];
}

function required(name) {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') {
    console.error(`Refusing to export: ${name} is not set.`);
    process.exit(1);
  }
  return value;
}

/**
 * Firestore values that JSON cannot hold on its own.
 *
 * A Timestamp becomes an ISO string tagged with its type, so a restore can rebuild it
 * and a human reading the file can still see the date. Anything unrecognised is left
 * alone rather than silently flattened.
 */
function plain(value) {
  if (value === null || value === undefined) return value ?? null;
  if (typeof value.toDate === 'function') {
    return { __type: 'timestamp', value: value.toDate().toISOString() };
  }
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value === 'object') {
    // A document reference would otherwise serialise as an unusable object.
    if (typeof value.path === 'string' && typeof value.id === 'string') {
      return { __type: 'reference', value: value.path };
    }
    const out = {};
    for (const [key, inner] of Object.entries(value)) out[key] = plain(inner);
    return out;
  }
  return value;
}

async function readCollection(db, path) {
  const snapshot = await db.collection(path).get();
  const docs = {};
  for (const doc of snapshot.docs) docs[doc.id] = plain(doc.data());
  return docs;
}

async function main() {
  const outDir = argValue('--out', 'export');

  /**
   * Against the emulators there is no service account and none is wanted.
   *
   * OPERATIONS.md requires a restore to be rehearsed before the first event, and a
   * rehearsal that needs production credentials is one nobody will run.
   */
  const emulated = process.env.FIRESTORE_EMULATOR_HOST !== undefined;
  const projectId = emulated
    ? (process.env.GCLOUD_PROJECT ?? 'demo-snc')
    : JSON.parse(required('FIREBASE_SERVICE_ACCOUNT')).project_id;

  if (emulated && !projectId.startsWith('demo-')) {
    console.error(`Refusing to export "${projectId}" through the emulator host.`);
    process.exit(1);
  }

  const databaseURL = emulated
    ? `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST ?? '127.0.0.1:9000'}/?ns=${projectId}-default-rtdb`
    : (process.env.FIREBASE_DATABASE_URL ??
      `https://${projectId}-default-rtdb.firebaseio.com`);

  const app = initializeApp(
    emulated
      ? { projectId, databaseURL }
      : { credential: cert(JSON.parse(required('FIREBASE_SERVICE_ACCOUNT'))), databaseURL },
  );
  const db = getFirestore();
  const rtdb = getDatabase();

  const takenAt = new Date();
  const stamp = takenAt.toISOString().slice(0, 10);
  const dir = join(outDir, stamp);
  await mkdir(dir, { recursive: true });

  const data = {};
  let documents = 0;

  /**
   * What this export never reads, stated up front rather than collected as we go.
   *
   * An earlier version accumulated this list while walking the data, which meant an
   * export taken when no tournament existed yet reported only two exclusions instead of
   * five: the per-tournament ones were never reached, so they were never mentioned. A
   * meta.json that under-reports what is missing is worse than one with no list at all,
   * because it reads like a complete account. The exclusions are a property of this
   * script, not of whatever happened to be in the database that morning.
   */
  const skipped = [
    ...[...EXCLUDED_COLLECTIONS].filter((name) => ROOT_COLLECTIONS.includes(name)),
    ...TOURNAMENT_SUBCOLLECTIONS.filter((name) => EXCLUDED_COLLECTIONS.has(name)).map(
      (name) => `tournaments/*/${name}`,
    ),
    ...[...EXCLUDED_REALTIME].map((name) => `realtime/${name}`),
  ];

  for (const name of ROOT_COLLECTIONS) {
    if (EXCLUDED_COLLECTIONS.has(name)) continue;
    const docs = await readCollection(db, name);
    documents += Object.keys(docs).length;
    data[name] = docs;
  }

  // Tournaments, with everything underneath each one.
  const tournaments = await db.collection('tournaments').get();
  data.tournaments = {};
  for (const tournament of tournaments.docs) {
    documents += 1;
    const record = { ...plain(tournament.data()) };
    for (const sub of TOURNAMENT_SUBCOLLECTIONS) {
      if (EXCLUDED_COLLECTIONS.has(sub)) continue;
      const docs = await readCollection(db, `tournaments/${tournament.id}/${sub}`);
      documents += Object.keys(docs).length;
      record[sub] = docs;
    }
    data.tournaments[tournament.id] = record;
  }

  // The Realtime Database holds live scores, claims and the PIN secrets. Only the live
  // scores are exported, and even those are of historical interest only: the result that
  // matters was written to Firestore when the match finished.
  const realtime = (await rtdb.ref('/').get()).val() ?? {};
  data.realtime = {};
  for (const [key, value] of Object.entries(realtime)) {
    if (EXCLUDED_REALTIME.has(key)) continue;
    data.realtime[key] = value;
  }

  const meta = {
    takenAt: takenAt.toISOString(),
    project: projectId,
    documents,
    // Written down in the file itself, so that someone holding only this directory knows
    // what is missing without having to find this script or read a document.
    skipped,
    note:
      'Private data is deliberately absent: phone numbers, player private records, ' +
      'registrations, court PINs and referee claims are never read by the export. ' +
      'There is nothing encrypted here and no key is needed to read it. ' +
      'Phone numbers cannot be restored from this file and are re-collected at the ' +
      'next registration. See DECISIONS.md D-13.',
  };

  await writeFile(join(dir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  await writeFile(join(dir, 'data.json'), `${JSON.stringify(data, null, 2)}\n`, 'utf8');

  console.log(`Exported ${String(documents)} documents from ${projectId}`);
  console.log(`  ${join(dir, 'data.json')}   (plain JSON, readable with no tooling)`);
  console.log(`  skipped on purpose: ${skipped.join(', ')}`);
  console.log('');
  console.log('Keep this directory somewhere other than the machine that made it.');

  await deleteApp(app);
}

main().catch((error) => {
  console.error('Export failed:', error);
  process.exit(1);
});
