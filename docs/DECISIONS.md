# Decision Log

Each decision records what was chosen, what was rejected, and why. Read the relevant
entry before proposing a change. To change a decision, add a new entry that supersedes
the old one; do not edit history.

| ID | Decision | Status |
|---|---|---|
| D-01 | Firebase Spark plan as the only backend | Accepted |
| D-02 | Live points in Realtime Database, everything else in Firestore | Accepted |
| D-03 | Cloudflare hosting instead of Firebase Hosting | Accepted |
| D-04 | Referee screen is a web app (PWA), not Flutter | Accepted |
| D-05 | Absolute scores, not increments | Accepted |
| D-06 | Knockout slots as references resolved by clients | Accepted (from review) |
| D-07 | Match lock and version number for conflicts | Accepted (from review) |
| D-08 | Per-court PINs with anonymous device claims | Accepted |
| D-09 | Owners hard-coded, admins managed in app | Accepted |
| D-10 | Random player IDs, phone index admin-only | Accepted |
| D-11 | Player names and results public, profile opt-out | Accepted |
| D-12 | Walkover default: win only, no points | Accepted |
| D-13 | Backups encrypted with a public key held in CI | **Reversed 2026-12-07**, see D-13 |
| D-14 | BWF scoring as the default template | Accepted |
| D-15 | Rating system for balanced draws | Accepted |
| D-16 | No player logins in v1 | Accepted |
| D-17 | App Check uses reCAPTCHA Enterprise, not reCAPTCHA v3 | Accepted |
| D-18 | Hand-rolled translation layer with typed keys | Accepted |
| D-19 | Engine time is epoch milliseconds, not Firestore Timestamp | Accepted |

---

## D-01 Firebase Spark plan as the only backend
- **Chosen:** Firebase Spark (Auth, Firestore, Realtime Database, App Check).
- **Rejected:** Supabase free tier (projects pause after a week of inactivity, which is
  dangerous for a club that runs occasional events); Supabase Pro or Firebase Blaze
  (monthly cost or no hard spending cap); custom servers (maintenance).
- **Why:** Spark needs no payment method, so it cannot bill the club, and it does not
  pause idle projects. Hitting a quota pauses a feature until the daily reset.
- **Consequences:** No Cloud Functions, no Cloud Storage, no managed export, no SMS
  login. Logic runs in clients; rules enforce safety.

## D-02 Live points in Realtime Database
- **Chosen:** Per-rally scores in Realtime Database. Setup, results and players in Firestore.
- **Rejected:** Live points in Firestore, including a throttled public copy (proposed in
  the first teammate document and again by the review team).
- **Why:** Firestore bills one read per update per listener. About 116 matches at about
  45 points is about 5,200 updates; 30 spectators watching all day is about 156,000
  reads against a 50,000 daily limit, and the quota resets around 1:30 PM IST, mid-event.
  Throttling only delays the problem. Realtime Database is metered by bandwidth, and its
  rule checks cost nothing.
- **Consequences:** Two stores to keep consistent. The live record only holds scores;
  names come from the Firestore match. Realtime Database allows 100 simultaneous
  connections on Spark, so public pages need a results-only fallback.

## D-03 Cloudflare hosting
- **Chosen:** Cloudflare Workers static assets in single-page-app mode.
- **Rejected:** Firebase Hosting (about 360 MB per day on Spark; a QR code at a busy venue
  could exhaust it); Vercel Hobby (non-commercial use only); Cloudflare Pages (no end date
  announced, but Cloudflare's investment is in Workers).
- **Why:** Free, commercial use allowed, no small daily transfer cap.

## D-04 Referee screen is a web app
- **Chosen:** A route in the same React app, installable as a PWA.
- **Rejected:** Flutter app (first teammate document, decision D1 in the review).
- **Why:** One codebase and one engine. With Flutter, scoring, deuce, tie-break and
  bracket logic would exist in Dart and TypeScript and eventually disagree. No APK
  sharing or version skew; updates are instant. Works on iPhones. Google is extending
  developer verification to sideloaded Android apps globally from 2027.
- **Consequences:** Offline behaviour must be proven on real phones in Phase 4: the app
  shell loads without signal (service worker), state survives reload and browser close,
  screen wake lock works on the club's phones.

## D-05 Absolute scores
- **Chosen:** Referee writes the full current score each time.
- **Rejected:** Server-side increments.
- **Why:** Writes are idempotent. Retries, reloads and offline replays cannot double-count.
  One device per court (D-08) makes last-write-wins safe.

## D-06 Knockout slots as references
- **Chosen:** Each knockout slot stores a reference (fixed entry, group position, overall
  seed, winner of a match, loser of a match, or bye). Every screen resolves references
  from results with the engine.
- **Rejected:** Writing the winner into the next match on Finish (our earlier design).
- **Why:** No cross-document writes and no complex rule for advancement. A corrected
  result automatically fixes the whole bracket. The bracket exists from draw lock, so
  "Winner of M12 vs Winner of M13" can be shown in advance.
- **Consequences:** When a match starts, the resolved entries are recorded on the match
  as the entries that played, so history is fixed. If a later correction changes the
  resolution of a started match, the admin gets a conflict (FR-RES-3). Group positions
  resolve only after an admin finalizes the group (FR-RES-4).

## D-07 Match lock and version
- **Chosen:** Every match has a lock flag and a version number. Referee writes must match
  the current version and increase it by one, and are rejected when locked. Admin
  corrections increase the version and can lock.
- **Why:** Prevents stale offline writes from overwriting an admin correction, and two
  admins from overwriting each other.

## D-08 Per-court PINs with device claims
- **Chosen:** One 6-digit PIN per court. Referee device signs in anonymously and claims
  the court. One claim record per court; the newest valid claim wins. Referee types a
  name for the audit log.
- **Rejected:** One PIN per tournament (review option D2: simpler, but any leak exposes
  every court and rotation kicks everyone); referee email accounts (management burden);
  session records keyed by device (do not enforce one device per court).
- **Why:** Contained leaks, easy rotation, any member can referee. Handing out per-court
  PINs is easy with printed court cards and court QR codes.

## D-09 Owners hard-coded, admins managed in app
- **Chosen:** Two owners in the rules files. Admins in a Firestore list (mirrored to
  Realtime Database), managed by owners on the Team page.
- **Rejected:** One shared admin login (no accountability, single point of failure);
  all admins hard-coded (needs a deploy for every change).
- **Why:** A compromised admin cannot make themselves an owner. Day-to-day admin changes
  need no deploy. The admin check costs one read per admin action, which is negligible.

## D-10 Random player IDs
- **Chosen:** Random player IDs. An admin-only index maps a normalized mobile number to a
  player ID for duplicate detection.
- **Rejected:** Player ID as a hash of the phone number (review suggestion).
- **Why:** There are only about 10 billion 10-digit mobile numbers, so every hash can be
  reversed in minutes. A public hash would expose every phone number.

## D-11 Player visibility
- **Chosen:** Names and results public. Profile pages public by default with an opt-out
  that hides the profile page. Phone numbers never public.
- **Why:** Fixtures and brackets need names. The opt-out respects players who do not want
  a public history.

## D-12 Walkover scoring
- **Chosen:** Default: win flag only, no points. Per-stage setting allows "full games"
  (winner credited the target score to zero for each game needed).
- **Why:** A walkover should not distort point difference by default.

## D-13 Exports that contain no private data
**Reversed on 2026-12-07.** The original decision is kept below, because a reversal that
deletes what it replaced teaches nobody anything.

- **Originally chosen:** CI encrypts private player data with a public key stored in
  GitHub. The matching private key is kept outside GitHub by both owners (for example in
  a password manager and a printed copy in a sealed envelope).
- **Originally why:** GitHub never holds anything that can decrypt phone numbers. Restore
  needs an owner.

- **Now chosen:** There is no nightly job, no second repository and no encryption. An
  owner runs `npm run backup` by hand before and after an event, and it writes plain JSON
  that **never contains private data**: phone numbers, player private records,
  registrations, court PINs and referee claims are not read at all.
- **Why:** The original design was sound on paper and failed in practice, in a way worth
  recording because it generalises.

  The private key existed on exactly one laptop, could not be regenerated, and was never
  shared despite three plan items asking for it. Its loss would have made every backup
  permanently unreadable — and the failure would have been *silent*, surfacing only on the
  day someone needed a restore, which is the worst possible day to discover it. Alongside
  that: the nightly job never completed once, the public key in CI could not be verified
  against the private half because GitHub never shows a secret back, and the whole
  arrangement needed a second repository and a deploy key to maintain.

  So the question became: what is the encryption actually protecting? Phone numbers. And
  what does the club lose by not backing phone numbers up at all? They are re-collected at
  the next registration, because every player types one in to enter an event. That is mild
  inconvenience once. Set against it, encryption bought a permanent, silent, single-point
  risk of losing *everything* — results, ratings, player history, years of it.

  Not reading the data is strictly better than encrypting it. There is no key to lose, no
  custody problem, no handover step, and non-negotiable 8 holds by construction rather
  than by a cipher and a procedure. `npm run restore:rehearse` now asserts that private
  collections come back **empty**, so the claim is tested rather than trusted.

- **What this costs, stated plainly:** phone numbers are not recoverable from an export,
  and an export only exists if an owner remembered to run it. A nightly automatic backup
  would be better than a manual one; what we had was neither, because it never ran. See
  REQUIREMENTS.md FR-OPS-1 and NFR-7, both amended the same day.

## D-14 Default scoring
- **Chosen:** Default template follows BWF: 21 points, best of 3, deuce on, golden point
  at 29-all, change ends at 11 in the decider. A quick club template: 15 points, best of
  1, deuce off.

## D-15 Ratings
- **Chosen:** Elo-style rating per player, starting from a level baseline, updated when
  a tournament closes. Doubles teams use the average of both players. Used as the draw
  strength. Details in `docs/ENGINE.md`.
- **Why:** Better group balance than self-declared levels alone. Recalculable from history.

## D-16 No player logins in v1
- **Chosen:** Players use the registration form and public pages only.
- **Rejected:** Phone OTP login (SMS not free); passwords (forgotten, support burden).
- **Later:** Optional Google sign-in linked to an existing player via phone number and
  admin approval.

## D-17 App Check uses reCAPTCHA Enterprise
- **Chosen:** The reCAPTCHA Enterprise provider for App Check (`ReCaptchaEnterpriseProvider`
  in the web SDK), with the key created in the same Google Cloud project as the Firebase
  project.
- **Rejected:** reCAPTCHA v3 Classic. Google stopped issuing new Classic keys and the
  Firebase console no longer accepts them for new App Check registrations; existing
  Classic keys were migrated into Cloud projects during late 2025 and early 2026.
  Migrated Classic keys also want a billing account, which we will not add (D-01).
- **Rejected:** no App Check at all. FR-REG-7 and NFR-5 require spam protection on the
  public registration form, and with no backend there is nothing else that can rate-limit
  an open create-only endpoint.
- **Why it stays free:** reCAPTCHA Enterprise allows 10,000 assessments per month at no
  cost and the provider is supported on the Spark plan without a billing account. A club
  event draws on the order of a hundred submissions, so the cap is not a constraint.
- **Consequences:** On Spark only 4 of the 11 reCAPTCHA score levels are available
  (0.1, 0.3, 0.7, 0.9), so the App Check threshold must be chosen from those. This is a
  console setting, not code. Enforcement stays off until Phase 6 so that local
  development and the emulators are not blocked; debug tokens are used for development.
- **Watch:** if Google ever requires billing for new Enterprise keys too, App Check
  becomes impossible under D-01. The fallback would be rules-only protection of the
  registration form (window checks, one pending submission per mobile number per
  category, document shape and size limits) plus a honeypot field, and FR-REG-7 would
  need revising.

## D-18 Hand-rolled translation layer with typed keys
- **Chosen:** A small translation layer in `apps/web/src/i18n`: English is a flat
  `key -> string` object, `TranslationKey` is derived from it with `keyof typeof en`, and
  dictionaries are typed `Record<Lang, Record<TranslationKey, string>>`. `{brace}`
  interpolation only.
- **Rejected:** react-i18next and similar. They bring plurals, namespaces, lazy loading
  and a backend plugin system we do not need, for about 40 KB on a referee phone on 4G,
  and they fail at runtime on a missing key.
- **Why:** The real risk is not formatting, it is a Tamil string missing at a live event
  (P6.12). With this shape, widening `Lang` to `'en' | 'ta'` does not compile until the
  Tamil dictionary contains every key, so the gap is found by `typecheck` in CI instead
  of by a referee holding a phone. It also satisfies the minimal-dependency rule.
- **Consequences:** Plurals and date or number formatting are not handled. Add them with
  `Intl` when a screen actually needs them. Keys are flat, so the file needs grouping
  discipline by comment, which `en.ts` follows.
- **Update, 27 November 2026:** Tamil was dropped on the owner's instruction, so the app
  ships English only and P6.12 is closed without being built. The layer itself is kept.
  It still earns its place: every string is in one file rather than scattered through 40
  screens, and the completeness check means a language added later cannot ship
  half-done. Roughly 185 of the 386 strings are the ones a player, spectator or referee
  reads; the rest are admin screens, which a future translation need not cover.

## D-19 Engine time is epoch milliseconds
- **Chosen:** `Instant = number`, epoch milliseconds in UTC, for every time in the
  engine's domain types. The data layer converts Firestore `Timestamp` and Realtime
  Database server time to and from it at the boundary, in one place.
- **Rejected:** Firestore `Timestamp` in the domain types (the engine would have to
  import Firebase, breaking non-negotiable 2 and making every engine test need a Firebase
  stub); `Date` (mutable, and it serialises differently in JSON exports and backups).
- **Why:** The engine must stay pure so it runs identically in the app, the TV board, the
  referee phone and the backup scripts. A number compares, sorts and serialises with no
  library.
- **Consequences:** Conversion happens in exactly one place (P3.1). A raw `Timestamp`
  reaching engine code is a bug, not a type the engine should learn to accept.
