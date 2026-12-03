# Operations

## 1. Accounts

All accounts are owned by smashandchill26@gmail.com with a second human owner.

The two owner addresses, hard-coded in both rules files (SECURITY.md section 1). They
must match the Google accounts exactly; a typo locks the club out of its own platform.

| Owner | Google address |
|---|---|
| Club account (primary) | smashandchill26@gmail.com |
| Committee member (co-owner) | darshansadashiva@gmail.com |

The plain `smashandchill@gmail.com` was not available, hence the 26. Changing either
address needs a pull request to both rules files and a deploy.

| Service | Purpose | Who has access |
|---|---|---|
| Google account (club Gmail) | Owner of everything below | Two owners; 2-step verification; backup codes stored where both can reach them |
| GitHub organization Smash-Chill | platform repository (code), backup repository (data) | Owners as org owners; developers as members |
| Firebase snc-prod | Real tournaments | Owners only in the console |
| Firebase snc-dev | Testing and dry runs | Owners and developers |

Firebase project IDs. The plain names were already taken, so Google assigned suffixes.
The short names snc-dev and snc-prod are used throughout these documents; the real IDs
are below and are permanent.

| Short name | Project ID | Firestore region | Realtime Database region |
|---|---|---|---|
| snc-dev | snc-dev-aa140 | asia-south1 (Mumbai) | asia-southeast1 (Singapore) |
| snc-prod | snc-prod-73911 | asia-south1 (Mumbai) | asia-southeast1 (Singapore) |

Realtime Database has no Mumbai region, so Singapore is the nearest. Both regions are
permanent and cannot be changed without creating a new project.
| Cloudflare | Web hosting | Owners |
| Domain (optional) | Friendly address | Owners; renewal reminder in the club calendar |

## 2. Environments and deploy

- Emulators for daily development and all rules tests.
- snc-dev for shared testing and the venue dry run.
- snc-prod deployed only by CI on merge to main: web build to Cloudflare, Firestore rules,
  Realtime Database rules and Firestore indexes to Firebase.
- GitHub organization secrets: Cloudflare API token and account ID, Firebase service
  account for deploys, read-only Firebase service account for backups, the web app
  configuration values, and the backup public key.
- Never deploy to prod from a laptop except in an emergency; if it happens, note it in
  the repository.
- Freeze dependency upgrades for two weeks before an event.

### Setting Cloudflare up, once (P0.5 and P7.1)

Done once by an owner, signed in as the club Gmail. Checked against Cloudflare's docs on
29 November 2026; their dashboard wording moves, so trust the docs over these menu names
if the two disagree.

**1. Create the account.** Sign up at dash.cloudflare.com with the club Gmail. The free
plan is all this needs. No domain and no card are required: the site is served on a
`*.workers.dev` address until the club decides it wants its own domain.

**2. Do the first deploy by hand.** This is the step that looks optional and is not.
Cloudflare's authorization docs say deploying an **existing** Worker needs "Editor
scoped to that Worker, or Editor at the Workers product scope", but **creating** one
needs "Admin at the Workers product scope". If CI makes the Worker, the CI token has to
be an admin token for ever. Create it once from a laptop instead, and CI only ever needs
the narrower Editor token:

```
npm run build
cd apps/web
npx wrangler login      # opens a browser, signs in as the club Gmail
npx wrangler deploy     # creates the snc-web Worker and prints its URL
```

Two things to expect here:

- Cloudflare warns that no **workers.dev subdomain** is registered. Follow the link it
  prints and pick one; until then the URL does not resolve.
- The site this first deploy puts up is **built from `.env.local`, so it points at the
  emulators and nothing in it works**. That is fine: the only job of this step is to
  create the Worker so the CI token can stay narrow. The first deploy from CI replaces
  it with a real build.

Never deploy by hand again except in an emergency, and use `npm run deploy -w @snc/web`
when you do: it refuses to ship a build containing emulator settings, which is exactly
what went live the first time this was done.

**3. Create the CI token.** Manage Account > API Tokens > Create Token, and pick the
**Edit Cloudflare Workers** template. Scope it to this one account. Cloudflare shows the
token **once**: copy it then, not later.

**4. Find the Account ID.** It is on the account's overview page in the dashboard, and
`npx wrangler whoami` prints it too, which is the quicker way if the dashboard has
moved things again.

**5. Add two GitHub organisation secrets**, under Settings > Secrets and variables >
Actions: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The deploy workflow
passes both to `cloudflare/wrangler-action@v4` explicitly.

After that, every merge to main deploys. Nothing deploys from a laptop again except in
an emergency, and that gets noted in the repository.

### The secrets, once (P0.5, P0.6, P7.1)

Thirteen secrets, under Settings > Secrets and variables > Actions. They belong to the
**repository**, not the organisation, for the reason in the next subsection. Set up on
1 December 2026.

| Secret | Where it comes from |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare, **Edit Cloudflare Workers** template. Editor scope: enough to update the existing Worker, not to create one |
| `CLOUDFLARE_ACCOUNT_ID` | `4ba7be3c2956c13bed98d38a679df824`; `npx wrangler whoami` prints it |
| `FIREBASE_SERVICE_ACCOUNT` | JSON key for `github-deploy@snc-prod-73911.iam.gserviceaccount.com` |
| `FIREBASE_BACKUP_SERVICE_ACCOUNT` | JSON key for `github-backup@snc-prod-73911.iam.gserviceaccount.com` |
| `BACKUP_PUBLIC_KEY` | `snc-backup-public.pem` from `npm run backup:keys` |
| `BACKUP_REPO_SSH_KEY` | Private half of the `backup` repository deploy key; see "The backup deploy key" below |
| `VITE_FB_*` (six) | Firebase console, snc-prod-73911, Project settings, Your apps, Config |
| `VITE_FB_APPCHECK_KEY` | reCAPTCHA Enterprise site key; optional, see App Check below |

The two service accounts are **deliberately separate**, made in the Google Cloud console
rather than the Firebase one. Firebase's own Project settings > Service accounts button
keys the auto-created `firebase-adminsdk` account, whose role grants data access but not
permission to publish security rules, so a deploy with it fails on `PERMISSION_DENIED`.

| Account | Roles | Why |
|---|---|---|
| `github-deploy` | Firebase Rules Admin, Firebase Realtime Database Admin, Cloud Datastore Index Admin, Firebase Viewer | publishes rules and indexes |
| `github-backup` | Cloud Datastore Viewer, Firebase Realtime Database Viewer | reads, and can do nothing else |

The backup account is read-only because its key sits in GitHub unattended for years. If
it leaks, someone can read the club's data; a read-write key would let them delete all of
it and the backups with it.

A service-account JSON cannot be downloaded twice. If one is lost, delete that key in the
Cloud console and add a new one; do not try to recover it.

### The backup deploy key (P0.6)

The backup job checks out a **second** repository, `Smash-Chill/backup`, and commits the
day's data to it. A workflow's built-in `GITHUB_TOKEN` is scoped to the repository it runs
in, so it cannot write there, and the job needs a credential of its own.

That credential is a **deploy key**: an SSH key pair registered on the backup repository
with write access. Generate it once, on a machine you trust, and never in the repository:

```bash
ssh-keygen -t ed25519 -N "" -C "snc-backup-deploy" -f snc-backup-deploy
```

- The **public** half, `snc-backup-deploy.pub`, goes to the *backup* repository: Settings >
  Deploy keys > Add deploy key, **Allow write access ticked**. Without that tick the job
  clones and then fails on push, several minutes in rather than immediately.
- The **private** half, `snc-backup-deploy` (no extension), becomes `BACKUP_REPO_SSH_KEY`
  on the *platform* repository. Paste the whole file, `BEGIN` and `END` lines included.

A deploy key rather than a personal access token, for three reasons. It never expires, so
it cannot fail a year later in a way nobody connects to a token nobody remembers making.
It belongs to the repository rather than to a person, so it survives that person leaving,
which is the whole point of this document. And it can reach exactly one repository, so a
leak costs the club its backup history and nothing else.

If this ever needs replacing, generate a new pair, add the new public half, confirm one
backup run succeeds, and only then delete the old deploy key.

### Why `platform` is public

GitHub shares **organisation** secrets with any public repository, but with private ones
only on Team or Enterprise. Making `platform` private on 1 December 2026 therefore made
all twelve secrets invisible to it at once, and the deploy could not have run.

Two ways out, and the owner chose the first:

- **Public repository, organisation secrets.** What is in place. Nothing to re-enter, and
  branch protection becomes available again, since GitHub allows it on public
  repositories at no cost.
- Private repository, **repository** secrets. Also free and needs no workflow change,
  since `secrets.NAME` reads either kind — but the thirteen values have to be entered
  again by hand.

The cost of public is not the code, which is designed to be readable: protection comes
from the security rules, not from hiding them (ARCHITECTURE.md section 6). It is that
**both owner addresses are world-readable**, in the two rules files, in `owners.ts` and in
these documents, and those two Google accounts own the Firebase projects, the Cloudflare
account and the GitHub organisation. Anyone can see exactly which two addresses to go
after. That makes 2-step verification on both of them the compensating control, and P0.1
currently declines it.

What is *not* exposed, checked rather than assumed on 1 December 2026: no private key in
any branch's history, no service-account JSON, no `.env` file — only `.env.example` with
demo values, and `dist/` untracked. If that ever stops being true the repository has to go
private the same day, and the secrets move with it.

### Authorized domains, once (P0.4)

Firebase Auth refuses to sign anyone in from a domain that is not on its allow-list. The
default list is `localhost`, `snc-prod-73911.firebaseapp.com` and `snc-prod-73911.web.app`
— and the site is hosted on **Cloudflare**, on none of those. So the live site must have
its hostname added by hand, once per project:

Firebase console > Authentication > Settings > Authorized domains > Add domain:

```
snc-web.smashandchill.workers.dev
```

Hostname only: no scheme, no trailing slash, no path. It applies immediately, with no
deploy and nothing to rebuild. `snc-dev` needs nothing, because development runs on
`localhost`, which is allowed by default. Any future custom domain needs adding here too,
on the day it starts serving.

Missing it looks like this, in the browser, on an otherwise healthy site:

```
Sign-in did not complete. (auth/unauthorized-domain)
```

This bit on 2026-12-03, and it is worth understanding how it survived a ticked P6.1.
`signInWithPopup` works perfectly against the emulators and on `localhost`, because
`localhost` is on the default list. Every test passed, the code was right, and admin
sign-in had still never once worked in production. It is the same shape as the App Check
miss below: nothing is wrong with the repository, and the console was never finished.
Neither a unit test nor a rules test can catch this class of fault, because the setting
does not live in the repository. Only signing in to the deployed site catches it — which
is why P7.4, the venue dry run, is not optional paperwork.

### The Dynamic Links warning, which does not apply (assessed 2026-12-03)

The Firebase console shows a warning that Firebase Dynamic Links is shutting down and
that two Authentication features stop working with it: **email link sign-in for mobile
apps**, and **Cordova OAuth for web apps**. It is urgent-sounding, it says the deprecation
window has already closed, and it is shown to every project rather than because anything
in this one was detected.

It needs no action here, and that was checked rather than assumed:

- Email link sign-in is not used. `sendSignInLinkToEmail`, `signInWithEmailLink`,
  `isSignInWithEmailLink` and `actionCodeSettings` occur nowhere in the repository.
- There is no Cordova, Capacitor or Ionic, and no native app of any kind. The platform is
  a PWA. The three `cordova` strings in the built bundle are Firebase SDK feature
  detection — `window.cordova || window.phonegap || window.PhoneGap`, which is false in a
  browser — plus a platform-name `switch` and a telemetry flag.
- The whole auth surface is `signInWithPopup` with `GoogleAuthProvider`,
  `signInAnonymously` and `signOut`.

The point most worth keeping, because it is the natural thing to fear: **web OAuth never
used Dynamic Links.** Both `signInWithPopup` and `signInWithRedirect` complete through the
`/__/auth/handler` endpoint on the project's `firebaseapp.com` auth domain. Dynamic Links
only ever carried the return trip back into a *native mobile* app. Google sign-in on the
web is unaffected by the shutdown.

If email link sign-in is ever wanted — for admins without a Google account, say — it needs
a different mechanism now, and that is a design decision for DECISIONS.md, not a console
toggle.

### Setting App Check up, once (P0.4)

The app side is already written and needs nothing further. `appCheck.ts` starts App Check
when `VITE_FB_APPCHECK_KEY` is set, skips it under the emulators, and logs a warning
instead of failing when the key is absent. So the app runs today with no App Check and no
rate limit on the registration form; these steps close that.

Use **reCAPTCHA Enterprise**, not v3 Classic (D-17). Enterprise allows 10,000 assessments
a month at no cost and works on Spark without a billing account, which is the only reason
it is acceptable here.

1. **Create the key.** Google Cloud console, project `snc-prod-73911`, Security >
   reCAPTCHA. Create a key of type **Website**. Add the domains the app is served from:
   `snc-web.smashandchill.workers.dev`, plus any custom domain later. Do **not** tick
   "Use checkbox challenge" — App Check needs a score-based key.
2. **Copy the key ID.** It looks like a long opaque string; that is the site key.
3. **Register the app.** Firebase console, snc-prod-73911, Build > App Check, the web app,
   Register, provider **reCAPTCHA Enterprise**, paste the key.
4. **Add the secret.** `VITE_FB_APPCHECK_KEY` as a repository secret, then deploy. The
   browser console warning disappears when it is working.
5. **Leave enforcement off at first.** App Check reports before it blocks. Watch the
   metrics in the Firebase console for a few days, confirm legitimate traffic is being
   verified, and only then turn enforcement on for Firestore and Realtime Database.
   Enforcing it early blocks real registrations, and a club has no way to tell affected
   players to try again.
6. Repeat for snc-dev-aa140 if the dry run needs it.

Enforcement is the step that actually protects anything; registering alone only measures.

**Not done as of 1 December 2026.** The owner was unsure about reCAPTCHA and deferred it,
so `VITE_FB_APPCHECK_KEY` is unset and the app runs without App Check. It logs a warning
on every load and nothing else breaks. The consequence to weigh before the first public
event: the registration form is an unauthenticated create-only endpoint with no rate limit
of any kind, so one person with the bundle open can fill `registrations` with junk, and the
only remedy afterwards is deleting rows by hand. The quota that would be burned through is
the same 50,000 daily Firestore reads the whole event depends on.

It is reversible at any time and needs no code change or redeploy beyond setting the
secret, so deferring costs nothing except during the window a form is publicly open.

### What is not protected, and why

Branch protection on main **is available and is not turned on**. This paragraph used to
say it was impossible, which was true while `platform` was private — GitHub refuses it on
free private repositories — and stopped being true the moment the repository went public
on 1 December 2026. It is now simply an unticked job, not a platform limitation. Same for
reviewers on the `production` environment. Turn both on; see PLAN P0.2.

So nothing mechanically stops a push straight to main. What stands in its place:

- The deploy workflow re-runs lint, typecheck, unit tests **and the rules tests** before
  it deploys anything, so a broken merge does not reach production even unreviewed.
- `scripts/check-prod-build.mjs` refuses any build containing emulator settings, in CI
  and before a by-hand `npm run deploy -w @snc/web`.
- Two owners by convention: changes to the rules files or the owner list go through a
  pull request the other owner reads.

If the club ever has a GitHub Team plan for another reason, turn branch protection on;
until then this is a known, accepted gap rather than an oversight.

### Dependency alerts, and how to triage them

Reviewed on 2026-12-03, at 29 open alerts. The count came down to 15 by running
`npm audit fix` twice, which cleared the one critical and six of the seven highs, plus
one deliberate override. The method matters more than the number, because this will
happen again.

**The only question worth asking first is whether the code reaches a browser.** The web
app depends on `firebase`, `react`, `react-dom`, `react-router` and `qrcode-generator`.
Everything else in this repository — `firebase-admin`, `firebase-tools`, `eslint`,
`vitest`, `@firebase/rules-unit-testing` — is a devDependency that runs on a laptop or on
a GitHub runner and is never served to anyone. Alerts against those are worth fixing, but
they are not incidents.

Do not take that on trust; prove it against the built bundle:

```bash
npm run build
grep -ro "getAuthContext\|faye-websocket\|node-tar\|cross-spawn" apps/web/dist/assets/ | wc -l
```

Zero means the vulnerable code is not shipped. This is also how a false alarm gets
retired: `@grpc/grpc-js` looks alarming and the bundle does contain the string `grpc`
twelve times — every one of them part of `grpcFlowControlWindow`, a settings key the
browser SDK accepts and ignores. The browser talks WebChannel, not gRPC.

**Ignore what `npm audit` proposes for the highs.** It suggested `firebase@9.14.0` and
`firebase-tools@13.11.2` — both are *downgrades* of several major versions, offered
because no advisory has been filed against code that old. Taking them would have been a
large security regression dressed as a fix. `npm audit fix --force` on this repository is
always wrong; `npm audit fix` without it is always safe.

One override is recorded in `package.json`:

| Override | Why |
|---|---|
| `@grpc/grpc-js: ^1.14.7` | `firebase` pins 1.9.16 for its Node path. `firebase-admin` already wanted 1.14.7, so this only deduplicates, and it clears a high plus a low. Nothing in the browser uses it either way. |

**The five that remain are deliberately left.** All are transitive dependencies of
`firebase-tools`: `tar` (high), plus `glob`, `minimatch`, `uuid` and
`@opentelemetry/core`. Clearing the `tar` one needs tar 8, and `firebase-tools` pins
tar 7, so it would take a forced major override on the library the **production deploy
path** uses to unpack archives. The exposure being traded away is a malicious tar archive
reaching the CLI, and the only archives it unpacks are emulator binaries fetched from
Google's own CDN over HTTPS. Risking the deploy tool to close that is the wrong trade.
Revisit when `firebase-tools` bumps tar itself, which is the correct place for it to
happen.

**What actually got fixed is `.github/dependabot.yml`,** which did not exist. Alerts were
on and updates were off, so nothing ever converged and 29 of them piled up unread. The
danger in that is not any single advisory; it is that the alert mail stops being read, so
the first one that does reach a browser arrives as number thirty. Grouped weekly pull
requests, majors never automatic, browser-reaching packages in a group of their own.

## 3. Admin management

- Owners: changed only by pull request to both rules files, reviewed by the other owner.
- Admins: owners add and deactivate them on the Team page; effect is immediate.
- Before an event, check that every admin on duty can sign in.

## 4. Backups and restore

- A scheduled GitHub Actions job runs daily at about 14:00 IST (just after the Firestore
  quota reset) and can be run manually after an event.
- It reads all Firestore collections and the Realtime Database with a read-only service
  account and writes compact JSON files to the backup repository.
- Private player data (playerPrivate, playerPhones, registrations) is encrypted with the
  backup public key before committing. Public data is stored in plain JSON.
- The private key is held outside GitHub, somewhere both owners can reach it: a shared
  password manager entry, or the club Gmail's own Drive. One copy both owners can get at
  beats two copies one person has to remember to update.
- Reads used by a backup are about one per document (a few thousand), well inside quota.
- Restore: run the restore script against snc-dev first, check the data, then against prod
  only if needed. Decrypting private data needs an owner's private key.
- Rehearse a full restore before the first real event and after any schema change.

**The commands**

| What | Command |
|---|---|
| Generate the key pair, once, by an owner | `npm run backup:keys` |
| Take a backup by hand | `BACKUP_PUBLIC_KEY=... npm run backup -- --out <dir>` |
| Rehearse the whole cycle on the emulators | `npm run restore:rehearse` |
| Restore into the emulators | `BACKUP_PRIVATE_KEY=... npm run restore -- --from <dir> --target emulator` |
| Restore into snc-dev | `... --target snc-dev-aa140` |

`npm run restore:rehearse` seeds, backs up, wipes, restores and then compares document
counts and phone numbers, failing if anything does not come back. It needs no accounts
and no real keys, so there is no excuse not to run it.

**What a backup looks like**

Each day is a folder holding three files:

- `meta.json` — when, which project, how many documents, which parts are encrypted.
- `public.json` — everything a visitor could already see, in plain readable JSON.
- `private.json.enc` — `playerPrivate`, `playerPhones`, every tournament's
  `registrations`, and the court PINs and claims, encrypted.

The encryption is RSA-OAEP (SHA-256) wrapping a per-file AES-256-GCM key, using
`node:crypto` alone so a backup stays readable years from now without depending on a
package that may be unmaintained by then. GCM is authenticated, so a corrupted or
tampered file fails loudly on restore instead of yielding quietly wrong data.

A restore refuses to run without `--target`, and refuses a production project unless
`--i-understand-this-overwrites-production` is typed in full. Without a private key it
restores the public half and says plainly what it skipped.

## 5. Free-tier watch

| Limit | What to watch | If reached |
|---|---|---|
| Firestore 50K reads, 20K writes per day | Usage tab after each event | Feature pauses until the reset around 1:30 PM IST (winter) |
| Realtime Database 100 connections | Connected count on event day | Public pages switch to results-only; TVs and referees connect first |
| Realtime Database 10 GB per month download | Monthly usage | Very unlikely at club scale |

Spark cannot bill. Reaching a limit pauses that feature; it never charges.

## 6. Tournament-day runbook

Day before:
1. Draw locked, queues checked, no conflicts.
2. Generate court PINs; print the QR sheet and PIN cards (one per court).
3. Every referee opens the referee page once at home, installs it to the home screen,
   and enters their name.
4. Charge phones and power banks; prepare paper scoresheets as backup.
5. If possible, test the TV or laptop at the venue.

Arrival:
1. Connect the board device first (venue Wi-Fi or a phone hotspot). Open the TV page in
   kiosk mode. Check the indicator is green.
2. Referees claim courts with their PIN cards while online.
3. Put the public QR at the entrance and court QRs at each court.

During play:
- An admin keeps the control page open: courts, conflicts, walkovers, queue.
- All corrections go through the control page so they are audited and versioned.
- Finalize each group as soon as its matches are done, so knockouts can start.

End of day:
- Resolve any conflicts. Close the tournament after the final. Export JSON. Run the
  backup job manually. Check usage in the Firebase console.

## 7. When things go wrong

| Situation | What to do |
|---|---|
| A referee phone goes offline | Keep scoring; it saves on the phone and syncs on reconnect. |
| Venue Wi-Fi down | Referees use mobile data or continue offline. Switch the board device to a hotspot. |
| No signal at all | Paper scoresheets; admin enters results later from the control page. |
| Referee phone dies | Another phone claims the court with the PIN and resumes from the last synced score. |
| Court PIN leaked or unexpected claimant | Rotate that court's PIN on the control page. |
| Wrong score during a match | Referee undo. |
| Wrong result after a match | Admin correction (version increases, referee's stale writes rejected). |
| Correction affects a match already played | Resolve the conflict shown on the control page. |
| Player no-show | After the no-show time, referee declares walkover with a reason; admin can reverse. |
| Tie in a group | Tie-breaks apply; if still tied, admin decides when finalizing the group. |
| Admin device dies | Another admin signs in anywhere; nothing is stored on devices. |
| Admin account compromised | An owner deactivates it on the Team page and reviews the audit log. |
| Owner account lost | The other owner keeps access; replace via pull request to the rules. |
| No TV | Public QR on phones; laptop or projector showing the TV page; spare phones in single-court mode. |
| Crowd over the live connection limit | Public pages switch to results-only; scoring unaffected. |
| Daily quota reached | Feature pauses until reset; use paper for live, keep entering results. |
| Power cut | Phones continue; board device on battery or hotspot. |

## 8. Handover checklist

The full account, key and setup-from-scratch guide for a new owner is **`HANDOVER.md`**.
This is the short list that says whether a handover is actually finished.

- [ ] Two admins (not developers) have run a full event.
- [ ] Admin walkthrough video saved in the club drive.
- [ ] Both owners can sign in to GitHub, Firebase and Cloudflare.
- [ ] Both owners can reach the backup private key.
- [ ] A restore from the latest backup succeeded on snc-dev.
- [ ] PLAN.md, DECISIONS.md and this file match reality.
- [ ] Departing developer removed from every service after a replacement is added.
