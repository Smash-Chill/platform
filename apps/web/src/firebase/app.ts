// The single Firebase entry point for the whole app.
//
// Nothing else calls initializeApp. Screens import `auth`, `db` and `rtdb` from here,
// and from P3.1 onwards they go through the typed data access layer rather than touching
// these handles directly.
//
// App Check starts here, immediately after the app exists, so that the first protected
// write cannot beat it. It does nothing under the emulators and nothing without a site
// key; see appCheck.ts for why both of those are deliberate (D-17).

import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, type Database } from 'firebase/database';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { startAppCheck } from './appCheck.ts';
import { EMULATOR_HOST, EMULATOR_PORTS, firebaseConfig, useEmulators } from './config.ts';

/** Reuse the app across Vite hot reloads instead of initializing it twice. */
const existing = getApps()[0];
const app: FirebaseApp = existing ?? initializeApp(firebaseConfig);

// Only on a fresh app. Calling initializeAppCheck twice for the same app throws, and a
// Vite hot reload re-runs this module.
if (existing === undefined) startAppCheck(app);

export const auth: Auth = getAuth(app);

/**
 * Firestore with a persistent local cache.
 *
 * The cache is what keeps us inside the free tier: a reload reuses cached documents
 * instead of spending reads against the 50,000 per day limit, which resets mid-event
 * around 1:30 PM IST (DATA_MODEL.md section 6, D-02).
 *
 * Multi-tab support is deliberate: an admin keeps the control page open alongside other
 * tabs, and the single-tab manager would leave the others without a cache.
 */
export const db: Firestore = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

/** Live scores only (non-negotiable 3). */
export const rtdb: Database = getDatabase(app);

if (useEmulators) {
  // Must happen before any read or write. The config module has already refused to get
  // here unless the project ID is a demo- one.
  connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`, {
    disableWarnings: true,
  });
  connectFirestoreEmulator(db, EMULATOR_HOST, EMULATOR_PORTS.firestore);
  connectDatabaseEmulator(rtdb, EMULATOR_HOST, EMULATOR_PORTS.database);
}

export { app };
