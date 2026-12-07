# Development Plan

Version 2.0 · 25 November 2026. Requirement IDs refer to `docs/REQUIREMENTS.md`.

How to use with Claude Code: run `/next` in the repository root. Claude takes the first
unchecked task, proposes a plan, waits for approval, writes tests first where the docs
list cases, implements, runs `/check`, ticks the task and commits with the task ID.
One phase per branch; merge to main when the phase acceptance checks pass.

Rough effort: 5 to 6 weeks part-time. Build the live path (Phase 4) before the admin
screens: it proves the hardest promises (speed, offline, PIN) early.

---

## Phase 0: Accounts (people, no code)
- [ ] P0.1 Club Gmail with 2-step verification; backup codes reachable by both owners.
      **Declined by the owner on 2026-12-01**, deliberately, not forgotten. Left unticked
      because the task is not done, and because the consequence should stay visible to
      whoever reads this next: that single Google account owns the Firebase projects, the
      Cloudflare account and the GitHub organisation, so anyone who gets into it gets all
      three, and without 2-step verification a reused or guessed password is enough. There
      is no recovery path the club controls. Backup codes are not shared either, so if
      access to the account is lost there is currently no second way in.
      Revisit before the first real event.
- [x] P0.2 GitHub organization Smash-Chill with two owners; private repositories platform and backup.
      `platform` is **public**, by the owner's decision on 2026-12-01, which contradicts
      the line above and is the live state. It was made private that day and put back
      within the hour: GitHub only shares organisation secrets with public repositories on
      the free plan, so going private made all twelve invisible and would have required
      re-entering them as repository secrets.
      Nothing secret is committed — checked, not assumed: no private key in any branch, no
      service-account JSON, only `.env.example` with demo values, `dist/` untracked. The
      exposure is that **both owner addresses are world-readable** and those accounts own
      Firebase, Cloudflare and this organisation. 2-step verification is the compensating
      control and P0.1 declines it, so this gap is real and open.
      Branch protection **is** available now, since the repository is public; it was not
      while private ("Upgrade to GitHub Pro or make this repository public"). Not yet set.
      Outstanding: club account as second org owner; branch protection on main.
- [x] P0.3 Firebase projects snc-dev and snc-prod on Spark, owned by the club Gmail;
      console access for prod limited to owners. Real IDs: snc-dev-aa140, snc-prod-73911
      (see OPERATIONS.md section 1).
- [ ] P0.4 In both projects: Auth with Google and Anonymous only; Firestore (Standard,
      nearest region); Realtime Database (nearest region); both locked; App Check
      registered for the web app.
      Verified except App Check, which is the only thing left: providers, Spark plan,
      Firestore (Standard, asia-south1), Realtime Database (asia-southeast1), both
      locked, owners. Use reCAPTCHA Enterprise, not v3 Classic (D-17).
      The **app side is now written** (`apps/web/src/firebase/appCheck.ts`, wired into
      `firebase/app.ts`, 2026-12-01). It is inert until an owner creates the reCAPTCHA
      Enterprise key and sets `VITE_FB_APPCHECK_KEY`; a missing key logs a warning rather
      than breaking the app, and nothing starts under the emulators. Console steps are in
      OPERATIONS.md section 2.
- [x] P0.5 Cloudflare account owned by the club Gmail. Workers subdomain
      `smashandchill` registered; the `snc-web` Worker exists and serves on
      https://snc-web.smashandchill.workers.dev with SPA fallback verified.
      `CLOUDFLARE_API_TOKEN` (Edit Cloudflare Workers template) and
      `CLOUDFLARE_ACCOUNT_ID` are org secrets scoped to the platform repository.
- [x] P0.6 ~~Backup key pair generated; public key stored as an org secret; private key
      held by both owners outside GitHub.~~
      **Dropped on 2026-12-07 (D-13).** There is no key pair any more. The export never
      reads private data, so there is nothing to encrypt and no custody problem. Ticked
      rather than deleted so the reversal stays visible: this task was open for six days
      and was the single largest unrecoverable risk in the system while it was.
- [ ] P0.7 Developers install Node LTS, Firebase CLI, Java 21 or newer and Claude Code.
      firebase-tools 15 refuses to start the emulators on Java before 21.

Acceptance: every service has two human owners; nothing depends on one person.
Owners: the club Gmail (primary) and Darshan's personal account (co-owner; primary on
GitHub). More owners may join later; see docs/HANDOFF.md for the steps.

## Phase 1: Scaffold
- [x] P1.1 Monorepo with npm workspaces (apps/web, packages/engine); Node version pinned;
      lockfile committed.
- [x] P1.2 Web app with React, Vite, strict TypeScript, Tailwind, React Router; empty
      shells for every route in ARCHITECTURE.md section 4; translation layer in place.
- [x] P1.3 Engine package with Vitest; domain types from DATA_MODEL.md.
- [x] P1.4 Firebase folder with emulator config and deny-all rules for both databases.
- [x] P1.5 Firebase client setup: emulators in development, persistent Firestore cache,
      configuration from environment variables.
- [x] P1.6 Root scripts: dev, emulators, test, test:rules, typecheck, lint, build, seed.
- [x] P1.7 CI workflow: install, lint, typecheck, test on every pull request.

Acceptance: the app runs against the emulators; CI is green.

## Phase 2: Engine (tests first, ENGINE.md)
- [x] P2.1 Scoring, flags, undo, history compression and replay (section 1).
- [x] P2.2 Fixtures (section 2).
- [x] P2.3 Group draw and balance report (section 3).
- [x] P2.4 Rating (section 4).
- [x] P2.5 Standings with tie-breaks and admin tie decisions (section 5).
- [x] P2.6 Qualification (section 6).
- [x] P2.7 Bracket with slot references (section 7).
- [x] P2.8 Resolver (section 8).
- [x] P2.9 Playability, court queue and next match (section 9).
- [x] P2.10 Conflict detection (section 10).
- [x] P2.11 Template validation, export and import (section 11).

Acceptance: every listed test case exists by name and passes.

## Phase 3: Data and rules (DATA_MODEL.md, SECURITY.md)
- [x] P3.1 Typed data access for every Firestore collection and RTDB path.
- [x] P3.2 Firestore rules meeting SECURITY.md sections 2, 4 and 5.
- [x] P3.3 Realtime Database rules meeting SECURITY.md section 6.
- [x] P3.4 Firestore indexes from DATA_MODEL.md section 5.
- [x] P3.5 Rules tests for every item in SECURITY.md section 7 (write tests before rules).
- [x] P3.6 Seed script: owners, two admins, one tournament, two categories, six groups,
      four courts with PINs, sample registrations and players.

Acceptance: `/rules-review` reports no gaps; all rules tests pass.

## Phase 4: Live path (FR-ACC-3, 5, 6, 7; FR-LIV; FR-SCR-1)
- [ ] P4.1 Referee claim screen with QR preselection, PIN, name, error states.
- [x] P4.2 Court queue with playable next match and reasons for unplayable ones.
- [x] P4.3 Scoring screen with rules, flags, undo, swap ends, wake lock, sync status.
- [x] P4.4 Offline: state saved on the phone first, absolute live writes, restore after
      reload, resend on reconnect.
- [x] P4.5 Start and finish (including walkover and retired) with version and lock
      checks, history saved with the result, audit entries.
- [x] P4.6 Conflict banner and taken-over state.
- [x] P4.7 TV board with single-court mode, auto-reload, connection indicator.
- [ ] P4.8 Installable PWA; referee screen opens with no signal after first install.

Acceptance on real hardware (not only emulators). The club has one phone to test with,
so the second device in the take-over check is a second browser profile on the laptop,
and the board is the laptop rather than a TV:
- 95% of taps visible on the TV within 2 seconds over 100 taps.
- Airplane mode for 2 minutes mid-match: no lost or double points after reconnect.
- Reload and browser close while offline: score survives.
- Second phone claiming the court takes over; first shows taken over.
- Admin correction while a referee is offline: the referee's stale write is rejected and
  the banner shows.

## Phase 5: Public site (FR-SCR-2, 3, 4; FR-PLY-2)
- [x] P5.1 Tournament home with live, up next, standings.
- [x] P5.2 Fixtures with filters and slot labels.
- [x] P5.3 Group and bracket pages.
- [x] P5.4 Player profile with opt-out handling.
- [x] P5.5 Results-only fallback above the live connection limit.
- [x] P5.6 QR sheet.

Acceptance: fast on a mid-range phone on 4G; fallback works when live is unavailable.

## Phase 6: Admin (FR-ACC-1, 2; FR-SET; FR-REG; FR-PLY; FR-DRW; FR-RES)
- [x] P6.1 Admin sign-in and "Not an admin" state.
      The code is right and **sign-in had never once worked in production**, found on
      2026-12-03: `auth/unauthorized-domain`. Firebase Auth allows sign-in only from
      domains on its allow-list, which by default covers `localhost` and the two
      `firebaseapp.com`/`web.app` names — and the site is served from Cloudflare, on none
      of them. Every test passed because the emulators and `localhost` are allowed.
      Fixed by adding the hostname in the console; see OPERATIONS.md, "Authorized
      domains". Nothing in the repository was wrong, and nothing in the repository could
      have caught it.
- [x] P6.2 Team page for owners.
- [x] P6.3 Templates with import and export; BWF and quick club defaults.
- [x] P6.4 New tournament wizard.
- [x] P6.5 Registration form with App Check, window, validation, consent.
      This tick was **wrong about App Check** until 2026-12-01: the window, validation and
      consent were built, but App Check was not in the code at all, and `firebase/app.ts`
      carried a comment deferring it to this task. Found only by grepping for it while
      doing P0.4. The wiring exists now; the key is still P0.4's. The lesson is that a
      tick covering several things can be true of most of them and false of the one that
      mattered.
- [x] P6.6 Entries review: phone matching, pairing, fees, walk-ins.
- [x] P6.7 Players: search, edit, opt-out, merge (with rating recalculation), delete
      private data.
- [x] P6.8 Draw: propose, balance report, drag, re-roll, lock (creates matches with
      references, rules snapshots and queues).
- [x] P6.9 Control page: courts and PINs, queues, matches (correct, lock, replay),
      group finalization, conflicts, audit log.
- [x] P6.10 Close tournament: stats and ratings update, read-only, export.
- [x] P6.11 WhatsApp share buttons and court call screen.
- [ ] P6.12 Tamil translations for public, TV and referee screens.
      **Dropped on the owner's instruction, 27 November 2026.** Not built, and not
      planned. Every string still goes through the translation layer, so adding a
      language later is one dictionary file and no screen changes. See D-18.

Acceptance: a non-developer admin runs a full mock tournament from creation to close
using only the UI.

## Phase 7: Operations and handover (FR-OPS)
- [x] P7.1 Deploy workflow to Cloudflare and snc-prod on merge to main.
      **Deployed for real on 2026-12-01**, not merely written: Firestore rules released to
      `cloud.firestore`, four indexes `READY`, Realtime Database rules released, and the
      Cloudflare build verified from the served bundle to contain `snc-prod-73911` and zero
      occurrences of `demo-snc`. Live at https://snc-web.smashandchill.workers.dev.
      Took three attempts. Two separate faults, both recorded in HANDOFF.md: the deploy
      service account was missing `firebasedatabase.instances.update`, and
      `firestore.indexes.json` declared a single-field index that Firestore rejects. The
      first was unreadable until `--debug` was made permanent on that step; the second now
      has a test that catches it before a deploy can.
- [x] P7.2 On-demand export with no private data and no encryption key.
      **Replaced on 2026-12-07 (D-13).** Was "daily backup workflow with encryption of
      private data", and that version never completed a single run: the first scheduled
      attempt on 2026-12-03 died eight seconds in on a secret that had never been created.
      More importantly, its private key existed on one laptop, could not be regenerated,
      was never shared despite this plan asking three times, and its loss would have made
      every backup permanently unreadable — silently, discovered only on the day someone
      needed a restore.
      Now: `npm run backup` writes plain JSON and **never reads** phone numbers, player
      private records, registrations, court PINs or claims. No nightly job, no second
      repository, no key pair, three fewer secrets. Non-negotiable 8 holds because the
      data is never fetched rather than because a cipher protected it.
      The trade, deliberately accepted: phone numbers are not recoverable and come back
      when players re-register, and an export only exists if an owner ran one. A nightly
      automatic backup would be better than a manual one; what we had was neither.
- [x] P7.3 Restore script, rehearsed on the emulators by `npm run restore:rehearse`.
      Rehearse on snc-dev too once P0.4 and the service account exist.
      The rehearsal now also asserts that `playerPrivate` and `playerPhones` come back
      **empty**, which is what keeps D-13 honest: no encryption key is justified only
      while the export genuinely contains no private data, so that is a test and not a
      promise.
- [ ] P7.4 Venue dry run following OPERATIONS.md section 6; fix every issue found.
- [ ] P7.5 Handover checklist in OPERATIONS.md section 8 complete.
      `docs/HANDOVER.md` now exists: accounts, where every key lives, setting the platform
      up from nothing, and the known gaps written down rather than left to be rediscovered.
      The checklist itself is still an owner's to complete — it asks for things only people
      can do, including two admins having run a full event.

Acceptance: two non-developer admins can run an event and restore a backup with an owner.

## Later
Event helper role, double elimination, Swiss, optional player Google sign-in, sessions
and RSVPs, announcements, payments, notifications, inter-club team ties.
