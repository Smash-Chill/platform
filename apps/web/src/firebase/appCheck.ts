// App Check, which is the only rate limit the public registration form has.
//
// With no backend (non-negotiable 2), `registrations` is an open create-only endpoint:
// anyone who reads the bundle can find it and write to it as fast as they like. The
// security rules can say what a registration must look like, but they cannot say "not
// four thousand of them in a minute". App Check is what makes the write require a token
// that a real browser on a real domain had to earn. SECURITY.md section 9 and FR-REG-7.
//
// Two deliberate decisions here, both of which look like omissions:
//
// 1. **Nothing happens under the emulators.** The emulators do not verify App Check
//    tokens, and reCAPTCHA Enterprise cannot issue one for localhost without a debug
//    token registered per machine. Starting it locally would mean every developer
//    handling a token for no added safety, so local development skips it entirely.
//
// 2. **A missing site key is not an error.** The key is created by an owner in the Google
//    Cloud console, and the app existed before it did. If it is absent the app runs
//    without App Check rather than refusing to load: a club that cannot open its own
//    registration page is worse off than one whose form is briefly unprotected. The
//    warning below is there so the gap is visible in the console rather than silent.
//
// Imported statically, not dynamically, even though that puts the App Check SDK in the
// main bundle. A dynamic import would let the first protected write race the token: the
// registration form would occasionally fail for the first person to reach it after a cold
// load, which is the hardest kind of bug to reproduce at a venue. A few KB is the better
// trade.

import { type FirebaseApp } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import { appCheckSiteKey, useEmulators } from './config.ts';

/**
 * Start App Check, or explain why it is not starting.
 *
 * Returns the handle for completeness; nothing needs it, because the SDK attaches tokens
 * to Firestore and Realtime Database calls on its own once this has run.
 */
export function startAppCheck(app: FirebaseApp): AppCheck | undefined {
  if (useEmulators) return undefined;

  if (appCheckSiteKey === undefined) {
    // Not console.error: this is a known state during setup, not a fault.
    console.warn(
      'App Check is not running: VITE_FB_APPCHECK_KEY is unset. The public registration ' +
        'form has no rate limit until it is set (OPERATIONS.md section 2).',
    );
    return undefined;
  }

  return initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
    // Refresh in the background. A tournament page is left open for hours on a TV and on
    // the referees' phones, and an expired token would start failing writes mid-event.
    isTokenAutoRefreshEnabled: true,
  });
}
