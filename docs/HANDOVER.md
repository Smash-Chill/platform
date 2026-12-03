# Handover

For whoever owns this platform next. It assumes you know nothing about it and have been
handed the club Gmail password and this repository.

This document is about **accounts, keys and getting the thing running**. For how to run a
tournament day, see `OPERATIONS.md` section 6. For how the software works, start at
`README.md` and `ARCHITECTURE.md`.

Written 2 December 2026, after the first production deploy.

---

## 1. What you are inheriting

A badminton tournament platform that runs at **zero cost** and has **no backend**. That
second point shapes everything: there is no server to log into, no process to restart and
nothing to patch at 2 a.m. All the logic runs in the browser, and the Firebase **security
rules are the entire enforcement layer**. If you change nothing else, never weaken those.

| Thing | Where | What it is |
|---|---|---|
| The website | https://snc-web.smashandchill.workers.dev | Cloudflare Workers, free plan |
| Code | github.com/Smash-Chill/platform | Public repository |
| Encrypted backups | github.com/Smash-Chill/backup | **Private** repository |
| Database (real events) | Firebase `snc-prod-73911` | Spark plan, Mumbai + Singapore |
| Database (testing) | Firebase `snc-dev-aa140` | Spark plan |

**Nothing here has a payment method attached, and it must stay that way.** Firebase Spark
cannot bill you because there is no card on it. The moment someone enables Blaze "just to
try something", the club can be billed for a mistake. That is non-negotiable 1 in
`CLAUDE.md` and the reason several things in this project are harder than they need to be.

### The two owner accounts

| Role | Address |
|---|---|
| Club account (primary) | smashandchill26@gmail.com |
| Co-owner | darshansadashiva@gmail.com |

These two addresses are **hard-coded** in four places and changing one is a code change,
not a settings change:

1. `firebase/firestore.rules`
2. `firebase/database.rules.json`
3. `packages/engine/src/owners.ts`
4. `docs/OPERATIONS.md` section 1

All four in one pull request, then a deploy. A typo locks the club out of its own
platform, so have the other owner read it.

---

## 2. Where every key lives

Nothing secret is in this repository. `.gitignore` covers `*.pem`, `.env*`,
`*serviceAccount*.json` and more, and that was verified against every branch's history on
1 December 2026: no private key, no service-account JSON, no `.env` has ever been
committed.

### GitHub repository secrets

Settings → Secrets and variables → Actions, on the **platform** repository. You cannot
read them back; you can only replace them. Thirteen:

| Secret | What it is | If you need to replace it |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | Deploys the site | Cloudflare → Profile → API Tokens → **Edit Cloudflare Workers** template |
| `CLOUDFLARE_ACCOUNT_ID` | `4ba7be3c2956c13bed98d38a679df824` | Not secret; `npx wrangler whoami` prints it |
| `FIREBASE_SERVICE_ACCOUNT` | JSON key, deploys rules and indexes | Cloud console → Service Accounts → `github-deploy` → Keys |
| `FIREBASE_BACKUP_SERVICE_ACCOUNT` | JSON key, **read-only**, nightly backup | Same, but `github-backup` |
| `BACKUP_PUBLIC_KEY` | Encrypts private data in backups | `npm run backup:keys` — see the warning below |
| `BACKUP_REPO_SSH_KEY` | Lets the backup job commit to the backup repo | Private half of a deploy key on the `backup` repo. Never expires; regenerate with `ssh-keygen -t ed25519` |
| `VITE_FB_*` (six) | Which Firebase project the build points at | Firebase console → Project settings → Your apps → Config |
| `VITE_FB_APPCHECK_KEY` | reCAPTCHA Enterprise site key | Optional; see section 7 |

The six `VITE_FB_*` values are **public by design** — they ship inside the bundle and
anyone can read them. They live in secrets only so that one place decides which project a
build points at.

### The backup private key — the one that cannot be replaced

| | |
|---|---|
| **What** | `snc-backup-private.pem`, RSA-4096 |
| **Where it must live** | A shared password manager entry, or the club Gmail's own Drive — somewhere **both** owners can reach |
| **Where it must never live** | GitHub, this repository, email, chat |
| **If lost** | **Every encrypted backup ever taken is unreadable, permanently.** There is no recovery and no support line |

The test to apply: *if the other owner's laptop died tonight, could you still read a
backup?* If the answer is no, it is not stored properly yet.

> **Status on 2 December 2026:** a pair was generated and the private half given to the
> owner to store. Whether it reached a shared location was **not confirmed**, and the
> matching `BACKUP_PUBLIC_KEY` secret may still be an older key. **Before trusting any
> backup, do the check in section 6.** A key mismatch looks exactly like a successful
> backup and only reveals itself the day you need a restore.

### Why there are two Firebase service accounts

| Account | Roles | Can it write? |
|---|---|---|
| `github-deploy` | Firebase Rules Admin, Firebase Realtime Database Admin, Cloud Datastore Index Admin, Firebase Viewer | Rules and indexes only |
| `github-backup` | Cloud Datastore Viewer, Firebase Realtime Database Viewer | **No** |

The backup account is read-only because its key sits in GitHub, unattended, for years. If
it leaks, someone can read the club's data. A read-write key would let them delete all of
it *and* the backups.

Create these in the **Google Cloud** console, not the Firebase one. Firebase's own
Project settings → Service accounts button keys a different account whose role grants data
access but **not** permission to publish rules, and the deploy fails on
`PERMISSION_DENIED` with no useful message.

---

## 3. Setting up a development machine

Thirty minutes, and you never touch production.

```
# Node 24 (see .nvmrc), Java 21 or newer, and the Firebase CLI comes with npm ci
git clone https://github.com/Smash-Chill/platform.git
cd platform
npm ci
cp apps/web/.env.example apps/web/.env.local     # already points at the emulators
```

Two terminals:

```
npm run emulators      # terminal 1: fake Firebase on your machine
npm run dev            # terminal 2: the app at http://localhost:5173
npm run seed           # optional: demo tournament to click around
```

Then verify everything works before you change anything:

```
npm run lint
npm run typecheck
npm test               # 316 unit tests, plus the config guards
npm run test:rules     # security rules tests — needs the emulators, needs Java 21+
```

`npm run test:rules` is the one that must never be skipped. The rules are the only thing
standing between the club's data and the internet.

**Java 21 is not optional:** `firebase-tools` 15 refuses to start the emulators on
anything older, with an error that does not say so clearly.

**You cannot accidentally point local development at production.** The app refuses to
start if emulators are on and the project ID is not a `demo-` one. That check is in
`apps/web/src/firebase/config.ts` and exists on purpose; do not route around it.

---

## 4. Setting the whole platform up from nothing

If you are rebuilding — new club, new accounts, or a disaster — this is the order. Do not
reorder it; each step needs the one before.

### 4.1 Accounts

1. **Google account** for the club. Turn on 2-step verification and store the backup codes
   where both owners can reach them. This account will own everything; if it is lost,
   everything is lost.
2. **GitHub organisation**, two owners, with a `platform` repository and a **private**
   `backup` repository.
3. **Firebase projects**, two, on **Spark**, owned by the club Google account. Pick the
   regions at creation — they are permanent. Mumbai (`asia-south1`) for Firestore; Realtime
   Database has no Mumbai region, so Singapore (`asia-southeast1`) is nearest.
4. In **both** projects: enable Auth with **Google and Anonymous only**, Firestore in
   **Standard** edition, and Realtime Database. Start both locked.
5. **Cloudflare** account on the free plan with the club Gmail. No domain and no card.

### 4.2 Create the Worker by hand, once

This step looks optional and is not. Cloudflare requires **Admin at the Workers product
scope** to *create* a Worker, but only **Editor** to update an existing one. If CI creates
it, your CI token has to be an admin token forever.

```
npm run build
cd apps/web
npx wrangler login
npx wrangler deploy
```

Then register a **workers.dev subdomain** at the link it prints; until you do, the URL does
not resolve. The subdomain is effectively permanent — it ends up on printed QR codes.

Two things to expect, neither of which is a fault:

- The site this puts up is built from `.env.local`, so **it points at your emulators and
  nothing in it works**. The only job of this step is to create the Worker. The first CI
  deploy replaces it.
- Never deploy by hand again except in an emergency, and use `npm run deploy -w @snc/web`
  if you do — it refuses to ship a build containing emulator settings, which is exactly
  what went live the first time someone did this.

### 4.3 Service accounts, keys and secrets

Section 2 above, in this order: the two service accounts, then `npm run backup:keys`, then
all thirteen secrets, then the `production` environment on the repository with both owners
as required reviewers.

### 4.4 The first real deploy

Merge to `main`. The workflow re-runs every check including the rules tests, builds with
the secrets, refuses a build carrying emulator settings, then ships the site to Cloudflare
and the rules and indexes to Firebase from the same commit.

Expect to fix one or two things on the first run. Both failures the first time were in the
IAM roles and in an index declaration, and both are recorded in `HANDOFF.md` with how they
were diagnosed. `--debug` is permanent on the Firebase step for exactly that reason: read
the `[iam] checking project ... for permissions` line and compare it to the
`testIamPermissions` response. The difference between those two lists is usually the answer.

---

## 5. How a deploy works

```
merge to main
  → lint, typecheck, unit tests, security rules tests        (re-run, not trusted from the PR)
  → build with the VITE_FB_* secrets
  → refuse the build if it contains emulator settings
  → wait for an owner to approve the production environment
  → site to Cloudflare, rules and indexes to Firebase
```

Rules deploy from the same commit as the app that depends on them. That is deliberate:
mismatched rules and app are how a public page starts leaking or a referee stops being able
to score.

**They are not atomic.** `firebase deploy` ships rules and indexes in one step, so a bad
index aborts it *after* the rules are written, leaving new rules and old indexes. Harmless
so far, but know it before you debug one.

A rollback is re-running the workflow from the last good commit, from the Actions tab.

---

## 6. Backups, and checking they are real

A GitHub Actions job runs daily at **08:30 UTC (14:00 IST)**, just after the Firestore
quota resets, and can be run by hand from the Actions tab after an event. It reads
everything with the read-only service account and commits compact JSON to the private
`backup` repository. Phone numbers and other private data are **encrypted with the backup
public key** before they are committed, so the job cannot read what it just wrote and
neither can anyone who gets into that repository.

### Rehearse a restore. Do not assume one works.

```
npm run emulators         # terminal 1
npm run restore:rehearse  # terminal 2
```

That does the whole cycle — seed, back up, wipe, restore, compare — against the emulators
with a throwaway key pair, and fails loudly if anything does not come back. It needs no
production credentials and no real key, because a rehearsal that needs a spare afternoon is
one nobody runs. Run it before the first event and after any schema change.

### The check that matters more

The rehearsal proves the *code* works. It does not prove your **real** key pair matches.
To prove that, take a real backup by running the workflow by hand, then decrypt one file
with the private key you hold. If it decrypts, you have the right key. If it does not, fix
it that day — every backup taken until then is unreadable.

---

## 7. Known gaps, deliberately accepted

Written down because an undocumented gap gets rediscovered as a crisis.

| Gap | Why | What it costs you |
|---|---|---|
| **No 2-step verification on the club Gmail** | The owner declined, 1 Dec 2026 | That one account owns Firebase, Cloudflare and GitHub. Its two addresses are public in this repository. A reused password is enough to take all three, and there is no recovery path the club controls. **The highest-severity open item.** |
| **Backup codes not shared** | Same decision | If access to the club account is lost there is no second way in |
| **App Check is off** | The owner was unsure about reCAPTCHA | The public registration form is an unauthenticated create-only endpoint with **no rate limit**. One person can fill `registrations` with junk and burn the daily Firestore quota the event depends on. Fixed by setting one secret, no code change — section 2 |
| **No branch protection on `main`** | Not set | Nothing mechanically stops a direct push to main, which deploys. The checks still run in the deploy workflow, so a broken merge does not reach production unreviewed |
| **The repository is public** | Private broke the org secrets on the free plan | The code is designed to be readable, but both owner addresses are world-visible. See the first row |

The first and third rows are worth an hour of someone's time. The rest are liveable.

---

## 8. Your first week

1. **Sign in as an admin** at `/admin` and confirm you can see the dashboard. If you
   cannot, an existing owner has to add you on the Team page.
2. **Run the restore rehearsal** (section 6). Until it passes on your machine, you do not
   know whether the backups work.
3. **Check the real key pair matches** (section 6). This is the one with a permanent cost
   if it is wrong.
4. **Read the last three entries of `HANDOFF.md`.** It is written for exactly this moment
   and records what broke and why, not just what was built.
5. **Run a dry run at the venue** following `OPERATIONS.md` section 6, on `snc-dev`, with
   real phones and the real Wi-Fi. Every problem this project has had at a venue was found
   this way and not by reading code.
6. **Decide about 2-step verification and App Check** (section 7). You are allowed to
   accept the risk. You are not allowed to not know about it.

---

## 9. If you are stuck

- `HANDOFF.md`, newest entries first — what broke, how it was diagnosed, what was learned
- `DECISIONS.md` — why something is the way it is, before you change it
- `OPERATIONS.md` — accounts, deploys, backups, event day, the console steps
- The repository's Actions tab — every deploy and backup, with full logs

There is no support contract and no on-call. There is also no server to fall over, no bill
to arrive and no certificate to renew. That trade was made on purpose.
