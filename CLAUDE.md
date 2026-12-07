# Smash and Chill Tournament Platform: rules for Claude Code

Badminton tournament platform for the Smash and Chill club: live scoring from referee
phones, a TV board, a public website, a permanent player database and admin tools.
It must cost nothing to run and must survive the original developers leaving.

Start every task by reading `PLAN.md` to find the task, then the doc listed for that
area under "Docs: when to read them". The docs describe behaviour; you write the code.

## Non-negotiables

1. **Zero running cost.** Firebase Spark plan only. No Cloud Functions, no Cloud Storage,
   no feature that needs the Blaze plan, no paid service, no server of any kind.
2. **No backend.** All logic lives in the engine package (pure TypeScript, no Firebase
   imports) and runs in the browser. Security rules decide who may write what.
3. **Live points live in Realtime Database only.** Never write per-point data to
   Firestore. Firestore holds setup, results, players and history.
4. **Referees write absolute scores** (for example 12 and 10), never increments.
5. **Knockout slots are references** ("winner of match 12", "group A, 1st"). Screens
   resolve them from results. Never copy a winner into another match document.
6. **Every result-changing write respects the match lock and version number.**
   Stale writes are rejected and shown as conflicts, never applied silently.
7. **Scoring rules are snapshotted** into each match when the draw is locked.
8. **Phone numbers are private.** They never appear in a publicly readable document,
   in logs, or in any data export. `scripts/backup.mjs` does not read them at all, which
   is stronger than encrypting them (D-13). Player IDs are random, never derived from phones.
9. **Minimal dependencies.** Ask before adding any package. Prefer platform features.
10. **Never weaken a security rule to make a test pass.** Stop and ask.

## Roles in one line each

- Owner: club Gmail plus one committee member, hard-coded in rules. Manages admins.
- Admin: own Google account, listed in the admins collection by an owner. Runs events.
- Referee: no visible login. Anonymous auth plus a per-court PIN claim and their name.
- Players and spectators: no login. Public pages and the registration form.

## Stack

- Web app: React, Vite, TypeScript in strict mode, Tailwind, React Router. Installable
  as a PWA. One app serves public pages, the TV board, the referee screen and admin.
- Engine package: pure TypeScript with Vitest tests. Shared by every screen.
- Firebase (Spark): Auth (Google and Anonymous providers only), Cloud Firestore
  (Standard edition), Realtime Database, App Check on the public registration form.
- Hosting: Cloudflare Workers static assets in single-page-app mode.
- CI and deploys: GitHub Actions in the club GitHub organization. Data export is a local
  command an owner runs (D-13); there is no scheduled backup job.
- Local development: Firebase Emulator Suite. Never point local development at prod.

## Repository layout

| Folder | Contents |
|---|---|
| apps/web | The React app: public site, /tv, /ref, /admin |
| packages/engine | Scoring, fixtures, draw, rating, standings, qualification, bracket references, resolver, schedule, templates, conflicts |
| firebase | Firestore rules, Realtime Database rules, indexes, emulator config |
| firebase/tests | Security rules tests, one file per rules area |
| scripts | Backup, restore and seed scripts that use the Admin SDK (CI or local only) |
| docs | Specifications |
| .github/workflows | CI, deploy |

Expected npm scripts at the root (created in Phase 1): dev, emulators, test, test:rules,
typecheck, lint, build, seed. Keep their names stable; the docs and commands use them.

## Conventions

- TypeScript strict, no `any`. Shared domain types live in the engine package and are
  the single source of truth for both the app and the scripts.
- Engine functions are pure and deterministic. Anything random takes a seed.
- Every engine behaviour has unit tests, including every case listed in `docs/ENGINE.md`.
- React uses function components and hooks. Firebase listeners live in custom hooks.
  No global state library.
- Mobile-first. Referee tap targets at least 64 px tall. TV mode high contrast.
- All user-facing text goes through a translation layer from day one (English first,
  Tamil added in Phase 6).
- Court IDs are strings ("1", "2") because they appear in rule paths.
- Every write that changes a result, a draw, a PIN or an admin list also writes an
  audit log entry in the same batch or transaction.
- Admin edits to matches and draws use transactions with a version check.

## Working agreement

- One `PLAN.md` task at a time. Propose a plan, wait for approval, write tests first
  where the docs list cases, implement, run `/check`, tick the task, commit with the
  task ID at the start of the message.
- If a spec is ambiguous or seems wrong, stop and ask, then update the doc in the same
  commit as the code.
- Keep changes small enough to review in one sitting.
- Context must survive people and accounts leaving. At session start, read the last three
  entries of `docs/HANDOFF.md`. Before every commit, append an entry there. Never put
  secrets or phone numbers in it.

## Docs: when to read them

| Working on | Read first |
|---|---|
| Anything new | `docs/REQUIREMENTS.md` |
| Overall design, routes, flows | `docs/ARCHITECTURE.md` |
| Why a choice was made, before changing it | `docs/DECISIONS.md` |
| Collections, paths, fields, indexes | `docs/DATA_MODEL.md` |
| The engine package | `docs/ENGINE.md` |
| Auth, roles, PINs, locks, rules files | `docs/SECURITY.md` |
| Any screen | `docs/UI_SPEC.md` |
| CI, deploy, exports, event day | `docs/OPERATIONS.md` |
| Accounts, keys, setting the platform up from nothing | `docs/HANDOVER.md` |
