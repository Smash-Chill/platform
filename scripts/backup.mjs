// Daily backup (P7.2, OPERATIONS.md section 4).
//
// Reads every Firestore collection and the whole Realtime Database with a read-only
// service account and writes compact JSON into a directory, which the workflow then
// commits to the backup repository.
//
// Public data is written in plain JSON so that a human can read it years from now with
// no tooling at all. Private data — phone numbers, registrations, anything that could
// identify someone — is encrypted with the backup public key before it is written
// (non-negotiable 8). The job holds only the public key, so an attacker who steals the
// Action's secrets still cannot read a phone number; only an owner with the private key
// can restore it.
//
// Cost: roughly one read per document, a few thousand in all, which is well inside the
// 50,000 daily free quota (OPERATIONS.md section 5). It runs just after the quota reset
// so a backup can never be what exhausts an event day's budget.
//
// Usage:
//   FIREBASE_SERVICE_ACCOUNT='{...}' BACKUP_PUBLIC_KEY="$(cat key.pub)" \
//     node scripts/backup.mjs --out backup-repo

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deleteApp, cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { encryptForBackup } from './crypto.mjs';

/**
 * Collections whose contents must never be written in the clear.
 *
 * Registrations are here because a registration carries a phone number: the form
 * collects one before the player record exists (DATA_MODEL.md section 2).
 */
const PRIVATE_COLLECTIONS = new Set(['playerPrivate', 'playerPhones', 'registrations']);

/** Top-level collections. Subcollections are found per tournament. */
const ROOT_COLLECTIONS = ['admins', 'players', 'playerPrivate', 'playerPhones', 'templates', 'announcements'];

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
    console.error(`Refusing to back up: ${name} is not set.`);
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
  const outDir = argValue('--out', 'backup');
  const publicKey = required('BACKUP_PUBLIC_KEY');

  /**
   * Against the emulators there is no service account and none is wanted.
   *
   * OPERATIONS.md requires a restore to be rehearsed before the first event, and a
   * rehearsal that needs production credentials is one nobody will run. With the
   * emulator host set, this backs up the emulator instead, under the same demo- guard
   * the seed uses.
   */
  const emulated = process.env.FIRESTORE_EMULATOR_HOST !== undefined;
  const projectId = emulated
    ? (process.env.GCLOUD_PROJECT ?? 'demo-snc')
    : JSON.parse(required('FIREBASE_SERVICE_ACCOUNT')).project_id;

  if (emulated && !projectId.startsWith('demo-')) {
    console.error(`Refusing to back up "${projectId}" through the emulator host.`);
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

  const data = { public: {}, private: {} };
  let documents = 0;

  for (const name of ROOT_COLLECTIONS) {
    const docs = await readCollection(db, name);
    documents += Object.keys(docs).length;
    (PRIVATE_COLLECTIONS.has(name) ? data.private : data.public)[name] = docs;
  }

  // Tournaments, with everything underneath each one.
  const tournaments = await db.collection('tournaments').get();
  data.public.tournaments = {};
  for (const tournament of tournaments.docs) {
    documents += 1;
    const record = { ...plain(tournament.data()) };
    for (const sub of TOURNAMENT_SUBCOLLECTIONS) {
      const docs = await readCollection(db, `tournaments/${tournament.id}/${sub}`);
      documents += Object.keys(docs).length;
      if (PRIVATE_COLLECTIONS.has(sub)) {
        data.private[`tournaments/${tournament.id}/${sub}`] = docs;
      } else {
        record[sub] = docs;
      }
    }
    data.public.tournaments[tournament.id] = record;
  }

  // The Realtime Database is small: live scores, claims and the PIN secrets. PINs are
  // not personal data, but they are credentials, so they travel encrypted.
  const realtime = (await rtdb.ref('/').get()).val() ?? {};
  const { secrets, claims, ...publicRealtime } = realtime;
  data.public.realtime = publicRealtime;
  data.private.realtimeSecrets = { secrets: secrets ?? {}, claims: claims ?? {} };

  const meta = {
    takenAt: takenAt.toISOString(),
    project: projectId,
    documents,
    privateParts: Object.keys(data.private),
  };

  await writeFile(join(dir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  await writeFile(join(dir, 'public.json'), `${JSON.stringify(data.public, null, 2)}\n`, 'utf8');
  await writeFile(
    join(dir, 'private.json.enc'),
    `${JSON.stringify(encryptForBackup(publicKey, data.private), null, 2)}\n`,
    'utf8',
  );

  console.log(`Backed up ${String(documents)} documents from ${projectId}`);
  console.log(`  ${join(dir, 'public.json')}        (plain, readable)`);
  console.log(`  ${join(dir, 'private.json.enc')}   (encrypted: ${meta.privateParts.length} parts)`);

  await deleteApp(app);
}

main().catch((error) => {
  console.error('Backup failed:', error);
  process.exit(1);
});
