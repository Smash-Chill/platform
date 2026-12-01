// Restore from a backup (P7.3, OPERATIONS.md section 4).
//
// The half of the backup story that actually matters: a backup nobody has ever restored
// is a guess. OPERATIONS.md says to rehearse this on snc-dev before the first event and
// after any schema change, and `npm run restore:rehearse` does exactly that against the
// emulators, with no accounts and no risk.
//
// Safety, in order of how much damage each prevents:
//  1. It refuses to run without --target, so nothing happens by accident.
//  2. A production project needs --i-understand-this-overwrites-production as well,
//     typed in full.
//  3. Private data is only restored when a private key is supplied; without one it
//     restores the public half and says plainly what it skipped.
//
// Usage:
//   node scripts/restore.mjs --from backup/2026-11-29 --target emulator
//   BACKUP_PRIVATE_KEY="$(cat key.pem)" node scripts/restore.mjs --from <dir> --target emulator

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deleteApp, cert, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { decryptFromBackup } from './crypto.mjs';

const PRODUCTION_CONFIRMATION = '--i-understand-this-overwrites-production';

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : process.argv[index + 1];
}

/** Rebuild the values `plain()` flattened on the way out. */
function revive(value) {
  if (value === null || typeof value !== 'object') return value;
  if (value.__type === 'timestamp') return Timestamp.fromDate(new Date(value.value));
  // A reference is restored as its path string: the app never reads one, and inventing
  // a DocumentReference into a different project would be worse than a plain path.
  if (value.__type === 'reference') return value.value;
  if (Array.isArray(value)) return value.map(revive);
  const out = {};
  for (const [key, inner] of Object.entries(value)) out[key] = revive(inner);
  return out;
}

/** Write documents in batches, because Firestore caps a batch at 500 writes. */
async function writeDocuments(db, entries) {
  let written = 0;
  for (let start = 0; start < entries.length; start += 400) {
    const batch = db.batch();
    for (const [path, data] of entries.slice(start, start + 400)) {
      batch.set(db.doc(path), revive(data));
    }
    await batch.commit();
    written += Math.min(400, entries.length - start);
  }
  return written;
}

async function main() {
  const from = argValue('--from');
  const target = argValue('--target');

  if (from === undefined || target === undefined) {
    console.error('Usage: node scripts/restore.mjs --from <backup dir> --target <project|emulator>');
    process.exit(1);
  }

  const emulated = target === 'emulator' || target.startsWith('demo-');
  if (emulated) {
    process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
    process.env.FIREBASE_DATABASE_EMULATOR_HOST ??= '127.0.0.1:9000';
  }

  // Production needs the long flag typed out in full. Nobody types this by accident.
  const isProduction = !emulated && target.includes('prod');
  if (isProduction && !process.argv.includes(PRODUCTION_CONFIRMATION)) {
    console.error(`Refusing to restore into "${target}".`);
    console.error(`This overwrites live data. Add ${PRODUCTION_CONFIRMATION} if you mean it.`);
    console.error('OPERATIONS.md says to restore to snc-dev first and check the data.');
    process.exit(1);
  }

  const meta = JSON.parse(await readFile(join(from, 'meta.json'), 'utf8'));
  const publicData = JSON.parse(await readFile(join(from, 'public.json'), 'utf8'));

  let privateData = null;
  const privateKey = process.env.BACKUP_PRIVATE_KEY;
  if (privateKey !== undefined && privateKey.trim() !== '') {
    const envelope = JSON.parse(await readFile(join(from, 'private.json.enc'), 'utf8'));
    privateData = decryptFromBackup(privateKey, envelope);
  }

  const projectId = emulated ? (target === 'emulator' ? 'demo-snc' : target) : target;
  const options = { projectId };
  if (!emulated) {
    const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (serviceAccount === undefined) {
      console.error('FIREBASE_SERVICE_ACCOUNT is needed to restore into a real project.');
      process.exit(1);
    }
    options.credential = cert(JSON.parse(serviceAccount));
  }
  options.databaseURL = emulated
    ? `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST}/?ns=${projectId}-default-rtdb`
    : `https://${projectId}-default-rtdb.firebaseio.com`;

  const app = initializeApp(options);
  const db = getFirestore();
  const rtdb = getDatabase();

  console.log(`Restoring ${from} (taken ${meta.takenAt}, from ${meta.project}) into ${projectId}`);

  const entries = [];
  for (const [name, docs] of Object.entries(publicData)) {
    if (name === 'tournaments' || name === 'realtime') continue;
    for (const [id, data] of Object.entries(docs)) entries.push([`${name}/${id}`, data]);
  }

  // Tournaments carry their subcollections inline; they are written as their own docs.
  for (const [id, record] of Object.entries(publicData.tournaments ?? {})) {
    const { ...fields } = record;
    const subcollections = {};
    for (const [key, value] of Object.entries(record)) {
      // A subcollection is an object of documents; a field is anything else.
      if (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        value.__type === undefined &&
        Object.values(value).every((item) => item !== null && typeof item === 'object')
      ) {
        subcollections[key] = value;
        delete fields[key];
      }
    }
    entries.push([`tournaments/${id}`, fields]);
    for (const [sub, docs] of Object.entries(subcollections)) {
      for (const [docId, data] of Object.entries(docs)) {
        entries.push([`tournaments/${id}/${sub}/${docId}`, data]);
      }
    }
  }

  if (privateData !== null) {
    for (const [path, docs] of Object.entries(privateData)) {
      if (path === 'realtimeSecrets') continue;
      for (const [id, data] of Object.entries(docs)) entries.push([`${path}/${id}`, data]);
    }
  }

  const written = await writeDocuments(db, entries);

  for (const [key, value] of Object.entries(publicData.realtime ?? {})) {
    await rtdb.ref(key).set(value);
  }
  if (privateData?.realtimeSecrets !== undefined) {
    for (const [key, value] of Object.entries(privateData.realtimeSecrets)) {
      if (Object.keys(value ?? {}).length > 0) await rtdb.ref(key).set(value);
    }
  }

  console.log(`  ${String(written)} documents restored`);
  if (privateData === null) {
    console.log('  private data SKIPPED: set BACKUP_PRIVATE_KEY to restore phone numbers,');
    console.log('  registrations and court PINs. The public half is complete.');
  } else {
    console.log(`  private data restored: ${Object.keys(privateData).join(', ')}`);
  }

  await deleteApp(app);
}

main().catch((error) => {
  console.error('Restore failed:', error);
  process.exit(1);
});
