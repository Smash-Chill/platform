// Firebase configuration, read from environment variables at build time.
//
// These values are public by design (ARCHITECTURE.md section 6): security comes from the
// rules, not from hiding the config. They live in environment variables so that one
// build pipeline can target the emulators, snc-dev and snc-prod without code changes.

const env = import.meta.env;

/** Ports must match firebase/firebase.json. Changing one means changing both. */
export const EMULATOR_PORTS = {
  auth: 9099,
  firestore: 8080,
  database: 9000,
} as const;

/**
 * Where the emulators are.
 *
 * Derived from the page's own hostname, not hard-coded to 127.0.0.1. Testing on a phone
 * means loading the app from the laptop's address on the venue Wi-Fi, and 127.0.0.1 on
 * the phone is the phone itself, so every Firebase call failed with a bare network error
 * that looked like a rules problem. Whatever host served the page is also running the
 * emulators.
 *
 * VITE_FB_EMULATOR_HOST overrides it, for the case where they are somewhere else.
 */
export const EMULATOR_HOST: string =
  env.VITE_FB_EMULATOR_HOST ??
  (typeof window === 'undefined' ? '127.0.0.1' : window.location.hostname);

export interface FirebaseConfig {
  readonly apiKey: string;
  readonly authDomain: string;
  readonly projectId: string;
  readonly databaseURL: string;
  readonly appId: string;
  readonly messagingSenderId: string;
}

/**
 * Fails loudly, naming the variable. A misconfigured build should break in CI or on the
 * first page load, not quietly half-work at a venue.
 */
function required(name: string, value: string | undefined): string {
  if (value === undefined || value === '') {
    throw new Error(
      `Missing ${name}. Copy apps/web/.env.example to apps/web/.env.local and fill it in.`,
    );
  }
  return value;
}

export const useEmulators: boolean = env.VITE_FB_USE_EMULATORS === 'true';

export const firebaseConfig: FirebaseConfig = {
  apiKey: required('VITE_FB_API_KEY', env.VITE_FB_API_KEY),
  authDomain: required('VITE_FB_AUTH_DOMAIN', env.VITE_FB_AUTH_DOMAIN),
  projectId: required('VITE_FB_PROJECT_ID', env.VITE_FB_PROJECT_ID),
  databaseURL: required('VITE_FB_DATABASE_URL', env.VITE_FB_DATABASE_URL),
  appId: required('VITE_FB_APP_ID', env.VITE_FB_APP_ID),
  messagingSenderId: required('VITE_FB_MESSAGING_SENDER_ID', env.VITE_FB_MESSAGING_SENDER_ID),
};

/**
 * reCAPTCHA Enterprise site key for App Check (D-17).
 *
 * Deliberately **not** passed through `required()`. The key is created by an owner in the
 * Google Cloud console (P0.4) and the app has to keep working before that happens: a
 * missing key means App Check is simply not started, not that the whole app refuses to
 * load. Unlike the values above, there is no sensible local default for it.
 *
 * It is public, like the rest of this file — a site key is readable in any page that uses
 * it. What makes it useful is that reCAPTCHA checks the domain it is called from.
 */
export const appCheckSiteKey: string | undefined =
  env.VITE_FB_APPCHECK_KEY === '' ? undefined : env.VITE_FB_APPCHECK_KEY;

/**
 * "Never point local development at prod" (CLAUDE.md), enforced rather than remembered.
 *
 * A project ID starting with `demo-` is special to Firebase: the emulators refuse to
 * reach any real cloud service for it. So if someone turns emulators on while pointing
 * at a real project, that is a mistake worth stopping the app over, not a warning to
 * scroll past.
 */
if (useEmulators && !firebaseConfig.projectId.startsWith('demo-')) {
  throw new Error(
    `VITE_FB_USE_EMULATORS is true but VITE_FB_PROJECT_ID is "${firebaseConfig.projectId}", ` +
      'which is not a demo- project. Emulator runs must use a demo- project ID so they ' +
      'cannot touch a real Firebase project.',
  );
}
