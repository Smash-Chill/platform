// The single Firebase entry point for the whole app.
//
// Nothing else calls initializeApp. Screens import `auth`, `db` and `rtdb` from here,
// and from P3.1 onwards they go through the typed data access layer rather than touching
// these handles directly.
//
// App Check is not initialized here: it belongs to the registration form (P6.5), needs
// the reCAPTCHA Enterprise key from P0.4, and enforcing it would block local
// development (D-17).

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
import { EMULATOR_HOST, EMULATOR_PORTS, firebaseConfig, useEmulators } from './config.ts';

/** Reuse the app across Vite hot reloads instead of initializing it twice. */
const app: FirebaseApp = getApps()[0] ?? initializeApp(firebaseConfig);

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
