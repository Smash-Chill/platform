# Handoff log

Append-only. One entry per task or working session, newest at the bottom. This file lets
a new developer or a different Claude account pick up without the original chat history.

Never record secrets, keys, passwords, phone numbers or private emails here.

Entry format:

```
## YYYY-MM-DD · task ID · short title
- Done: what changed
- Decisions: what was chosen and why (big ones also go in DECISIONS.md)
- Instructions from the owner not captured elsewhere: summarised
- Open questions / blockers:
- Next step:
```

---

## 2026-11-26 · P0.2 · GitHub setup
- Done: GitHub organization is `Smash-Chill`. Private repositories created:
  `platform` (code) and `backup` (data). Docs updated to these names (the docs
  previously said `smashandchill` and `backups`).
- Decisions: the developer works from a personal GitHub account as an org member, using
  branches and pull requests; owners merge. Local history lives in this file because
  Claude memory and transcripts are not portable between accounts.
- Open questions: branch protection on `main` not yet set.
- Owners:
  - GitHub org Smash-Chill: Darshan's personal GitHub account is the primary owner.
    The club account should also be an org owner so the org survives Darshan leaving.
  - Other platforms (Firebase, Cloudflare, and the Gmail itself): the club Gmail
    is the primary owner; Darshan's personal Google account is co-owner.
  - Security rules owner list: the club Gmail plus Darshan's personal Google account.
  - More owners may join later. For each new owner: add them as owner in GitHub, both
    Firebase projects and Cloudflare, give them the Gmail backup codes and the backup
    private key, and add them to the owner list in both rules files by pull request.
- Next step: finish Phase 0 (P0.1 to P0.7), then `/next` for P1.1.

## 2026-11-26 · P0.3 / P0.4 · Firebase projects created
- Done: both Firebase projects exist, created by the club Gmail. The plain names were
  taken, so the real project IDs are `snc-dev-aa140` and `snc-prod-73911`. Recorded in
  OPERATIONS.md section 1 with their regions; ARCHITECTURE.md section 6 points there.
  The short names snc-dev and snc-prod stay in use throughout the docs.
  Web apps registered in both; Realtime Database confirmed in asia-southeast1 for both
  (visible in the web config). Firestore asia-south1 (Mumbai), Standard edition.
- Decisions: Realtime Database sits in Singapore because it has no Mumbai region. Both
  regions are permanent. Google Analytics left off. App Check enforcement stays off
  until Phase 6, so local development is not blocked.
- Instructions from the owner: work through PLAN.md one phase at a time.
- Open questions / blockers:
  - Not yet verified: Spark plan on both projects, Auth limited to Google and Anonymous,
    Firestore and RTDB rules left in locked mode, second owner added to both projects.
  - App Check not yet registered, so P0.4 stays open. reCAPTCHA v3 Classic turned out to
    be unavailable for new registrations, so the provider is reCAPTCHA Enterprise; see
    D-17 for why that is still free on Spark.
  - P0.1, P0.5, P0.6, P0.7 (Firebase CLI) still open.
  - Repo still has no commits; the docs are untracked.
- Next step: finish Phase 0, then P1.1 (npm workspaces monorepo). P1.5 is the first task
  that needs the snc-dev web config, which is now in hand.

## 2026-11-26 · P1.1 · npm workspaces monorepo
- Done: root `package.json` (private, workspaces `apps/web` and `packages/engine`),
  Node pinned to 24 in `.nvmrc` and `.node-version`, `engines.node >=24.0.0`,
  `packageManager npm@11.11.0`. Stub packages `@snc/web` and `@snc/engine` plus an empty
  `packages/engine/src/index.ts`. `package-lock.json` committed. Verified with
  `npm ls --workspaces --all`: web resolves engine to the local folder.
  Also: Firebase CLI 15.37.0 installed globally (the tooling half of P0.7);
  `assests/` renamed to `assets/`.
- Decisions:
  - Node 24, the current LTS and what the developer machine runs.
  - Scope `@snc/` for both packages, matching the Firebase project names.
  - The engine is consumed as raw TypeScript source (`main` and `exports` point at
    `src/index.ts`), so there is no build step for it. Vite and Vitest transpile it
    directly. Revisit only if the scripts folder ever needs a compiled artefact.
  - The eight root scripts named in CLAUDE.md exist but fail with a message until P1.6,
    so the names are reserved and nothing silently appears to pass.
  - Repository history starts with one `chore:` commit for the documents, then this task.
- Instructions from the owner: go phase by phase; owner does the account work.
- Open questions / blockers: Phase 0 still needs P0.1, P0.4 (App Check), P0.5, P0.6 and
  `firebase login`. Verified by probing the public APIs: both Firestore databases and
  both Realtime Database instances exist and deny unauthenticated reads. Still unverified
  because they need console or authenticated access: Spark plan, the enabled auth
  providers, Firestore edition and region, and the second project owner.
- Next step: P1.2 (web app shells for every route in ARCHITECTURE.md section 4, with the
  translation layer).

## 2026-11-26 · P0.4 · Phase 0 verification by CLI
- Done: `firebase login` completed as the club Gmail, which is
  `smashandchill26@gmail.com` (not `smashandchill@gmail.com`; the plain address was not
  available). OPERATIONS.md section 1 corrected. This address is hard-coded as an owner
  in both rules files in P3.2, so it must match exactly.
- Verified by CLI for both projects: both visible to the club account;
  Firestore `(default)` is STANDARD edition, FIRESTORE_NATIVE, in `asia-south1`;
  one WEB app `snc-web` registered in each. Verified earlier by public API probe:
  Firestore and Realtime Database both deny unauthenticated reads, and Realtime Database
  is in `asia-southeast1`.
- Still unverified, because neither the Firebase CLI nor any public endpoint exposes
  them: the Spark plan, the enabled auth providers, and the second project owner. These
  need the console. The auth provider probe over the Identity Toolkit REST API was
  blocked by the Claude Code permission classifier, which is correct behaviour; it is not
  worth working around for a one-off check.
- Open questions / blockers:
  - `snc-prod` has Firestore delete protection DISABLED. Recommend enabling it on prod:
    `firebase firestore:databases:update "(default)" --delete-protection ENABLED
    --project snc-prod-73911`. Awaiting the owner's go-ahead.
  - P3.2 needs the exact Google address of the second owner (Darshan's personal account)
    for the rules files.
  - Phase 0 remainder: P0.1, P0.4 (App Check via reCAPTCHA Enterprise, see D-17), P0.5,
    P0.6.
- Next step: unchanged, P1.2.

## 2026-11-26 · P0.4 · owner confirmed the console checks
- Done: the owner verified in the console, for both projects, the three things no API
  exposes: Spark / no-cost plan, auth providers limited to Google and Anonymous, and the
  second account added as project Owner. The second owner is
  `darshansadashiva@gmail.com`; both owner addresses are now recorded in OPERATIONS.md
  section 1, which is the single source for the two addresses that P3.2 hard-codes into
  the rules files.
- P0.4 stays unticked for one reason only: App Check is not yet registered. Everything
  else in that task is verified.
- Open questions / blockers: Phase 0 remainder: P0.1, P0.4 (App Check), P0.5, P0.6.
- Next step: P1.2.

## 2026-11-26 · P1.2 · web app, routes and translation layer
- Done: Vite + React + strict TypeScript + Tailwind + React Router in `apps/web`.
  All 21 routes from ARCHITECTURE.md section 4 exist as shells, grouped under four
  layouts: public and admin follow the system light or dark theme, TV and referee are
  fixed high-contrast dark (UI_SPEC.md). Error boundary and a 404 page included, because
  UI_SPEC.md asks for designed error states. Translation layer in `src/i18n` with every
  string going through `useT()`. Also enabled Firestore delete protection on snc-prod.
- Decisions:
  - Translation layer hand-rolled with typed keys; see D-18 for why, it is the mechanism
    that stops P6.12 shipping a half-translated Tamil screen.
  - Tailwind 4 (CSS-first, `@tailwindcss/vite`, no `tailwind.config.js`).
  - React Router in declarative mode (`BrowserRouter`), not framework mode: we are a
    static SPA on Cloudflare with no SSR (D-03).
  - Routes load eagerly. Code splitting per audience is worth measuring in Phase 5, not
    guessing now.
  - The `Shell` placeholder echoes the route parameters, so a misconfigured router is
    visible rather than hidden behind a heading that looks right.
  - Installed majors are newer than the docs assumed: React 19, React Router 8,
    TypeScript 7, Vite 8, Tailwind 4. Router 8 still exports the declarative primitives
    (checked) and the strict TypeScript 7 typecheck is clean.
- Verified: `tsc --noEmit` clean under strict plus `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes`; `vite build` succeeds (266 KB, 84 KB gzipped); a script
  compared the route table in ARCHITECTURE.md section 4 against `App.tsx` and found all
  21 present, none missing, none extra.
- Open questions / blockers:
  - **The repository path contains `&` (`C:\dev\S&C`), which breaks every npm lifecycle
    script on Windows.** npm writes `.bin` shims that run through `cmd.exe`, where `&`
    separates commands, so `npm run typecheck` fails with
    `'C\node_modules\.bin\' is not recognized`. Binaries had to be invoked directly
    (`node node_modules/typescript/bin/tsc`). Fix: rename the working copy to a path with
    no `&`, for example `C:\dev\SnC`. Linux CI is unaffected, but P1.6 defines the eight
    root scripts and the daily development loop depends on them, so this should be fixed
    before P1.6. Setting npm's `script-shell` to bash would also work but is per-machine
    configuration that a future developer would have to rediscover, which conflicts with
    the project's survive-the-developers goal.
  - No component tests. That needs jsdom and testing-library, the docs list no cases for
    P1.2, and asserting that a placeholder renders is low value. Revisit when the Phase 4
    referee screen has behaviour worth testing.
- Next step: P1.3 (engine package with Vitest and the domain types from DATA_MODEL.md).

## 2026-11-26 · P1.3 · engine package, Vitest and the domain types
- Done: `packages/engine` has its own strict tsconfig (no DOM lib, so a stray browser
  API cannot compile), a Vitest config running in plain Node, and `test`, `test:watch`
  and `typecheck` scripts. Domain types from DATA_MODEL.md in four files: `common.ts`
  (time, ID aliases, the closed string sets), `stage.ts` (stage config, scoring rules,
  template), `firestore.ts` (every document shape, slot references, match result),
  `realtime.ts` (live record, claim, secret, admin mirror, path helpers). `src/index.ts`
  re-exports all four.
- Decisions:
  - Time is `Instant`, epoch milliseconds; see D-19. This is the one choice here that
    constrains later work, because P3.1 owns the only conversion.
  - IDs are plain `string` aliases, not branded types, on the owner's instruction to keep
    things simple. The aliases still document intent at no cost. If an ID mix-up ever
    does cause a wrong bracket resolution, branding is the fix to reach for.
  - Each closed set ships as a `const` array plus the type derived from it, with one
    shared `isOneOf` guard rather than a guard per union. P2.11 validates imported
    template JSON against these arrays and P3.1 checks them when decoding.
  - Unions are string literals, never TypeScript `enum`: TypeScript 7 treats `enum` as
    non-erasable syntax, and literals match the stored strings exactly.
  - `StageConfig` is a discriminated union on `type`, so a switch over league, groups and
    knockout is exhaustive at compile time.
  - `GroupsStage` holds both `groupCount` and `groupSize` as `number | null`, since
    DATA_MODEL.md says one of the two. Enforcing exactly one is P2.11 validation, not
    something the type can state.
  - Realtime paths come from `realtimePaths` helpers so a path is never spelled by hand
    in two places, and admin emails encode dots as commas in one function.
- Docs corrected in this commit: DATA_MODEL.md said every document has an updated-at time
  "unless noted" but noted no exceptions; it now names auditLog and courtClaims as the
  two, and records that the engine uses epoch milliseconds.
- Verified: `npm run typecheck -w @snc/engine` clean; `npm test -w @snc/engine` 12 tests
  pass; a temporary file in the web app imported engine types and values and typechecked,
  proving the raw-TypeScript workspace link from P1.1 works in both directions. The
  temporary file was removed.
- Also: the repository was renamed to `C:\dev\SnC`, so the `&` problem from P1.2 is gone
  and `npm run` scripts work normally again. P1.6 is unblocked.
- Open questions / blockers: none for Phase 1. Phase 0 still needs P0.1, P0.4 (App Check
  via reCAPTCHA Enterprise, D-17), P0.5 and P0.6.
- Next step: P1.4 (firebase folder with emulator config and deny-all rules for both
  databases).

## 2026-11-26 · P1.4 · firebase folder, deny-all rules (verification blocked)
- Done: `firebase/` now holds `firebase.json` (pinned emulator ports: auth 9099,
  Firestore 8080, Realtime Database 9000, UI 4000, singleProjectMode), `.firebaserc`,
  `firestore.rules` and `database.rules.json` both denying every read and write, and an
  empty `firestore.indexes.json` for P3.4 to fill.
- Decisions:
  - The emulators run under the project ID `demo-snc`. Firebase treats a `demo-` prefix
    specially and refuses to reach any real cloud project with it, which turns "never
    point local development at prod" from a rule people must remember into something the
    tooling enforces.
  - `.firebaserc` names only `dev`. Prod is deliberately absent, so a stray
    `firebase deploy` from a laptop cannot resolve it; CI passes
    `--project snc-prod-73911` explicitly (OPERATIONS.md section 2).
  - Deny-all from the start means there is never a window where a database is open.
  - `firebase.json` lives in `firebase/` to match the layout table in CLAUDE.md, so CLI
    calls need `--config firebase/firebase.json`. P1.6 wraps that in the root
    `emulators` script and P7.1 in the deploy workflow, so nobody types it by hand.
  - Rules tests stay in P3.5, where SECURITY.md section 7 lists the cases and
    `@firebase/rules-unit-testing` is worth adding. A throwaway deny-all test now would
    be deleted in Phase 3.
- **Blocker: P1.4 is not ticked.** The files exist and all JSON parses, but the
  emulators have never started, so the rules files are unproven. `firebase-tools` 15
  refuses to run on Java before 21 ("no longer supports Java version before 21") and
  this machine has Temurin 17 only, which is also the only JDK installed. Install a JDK
  21 or newer (for example `winget install EclipseAdoptium.Temurin.21.JDK`), then run
  `firebase emulators:start --config firebase/firebase.json --project demo-snc` and
  confirm both rules files compile and the ports listen. PLAN.md P0.7 and README.md now
  say Java 21 or newer instead of just Java.
- Next step: finish the P1.4 verification once Java 21 is installed, then P1.5 (Firebase
  client setup, which needs the snc-dev config already recorded in this log's P0.4
  entries).

## 2026-11-26 · P1.4 · emulator verification completed
- Done: P1.4 is now ticked. Java 21 (Temurin 21.0.13) was installed with winget; its
  installer set machine-level `JAVA_HOME` and `PATH`, so new terminals pick it up and
  JDK 17 can stay. The emulators then started cleanly on the pinned ports: auth 9099,
  Firestore 8080, Realtime Database 9000, UI 4000.
- Verified, and worth recording because two obvious tests are misleading:
  - Firestore denies a read and a write for an authenticated non-admin user, and the
    error names our own file: `false for 'get' @ L12`, where line 12 of
    `firebase/firestore.rules` is the `allow read, write: if false;` line. That proves
    the file is loaded and compiled, not merely present.
  - Realtime Database denies an unauthenticated read on the real namespace,
    `demo-snc-default-rtdb`.
  - **Misleading test 1:** the Firestore emulator REST API treats a request with no
    `Authorization` header as admin, so it bypasses rules. Use an unsigned JWT
    (`alg: none`, `aud` equal to the project ID) to get rules evaluated.
  - **Misleading test 2:** a Realtime Database REST call with the wrong `?ns=` (for
    example `demo-snc` instead of `demo-snc-default-rtdb`) silently creates a new
    namespace with no rules, and every write to it succeeds. A permissive-looking
    result there means the namespace is wrong, not that the rules are open.
  - The `demo-` project prefix behaved as intended: the emulator logged that attempts to
    reach non-emulated services for this project will fail.
- Open questions / blockers:
  - The emulators were started detached from a background shell and are still running.
    Stopping them needs the java and firebase-tools processes killed, which the Claude
    Code permission classifier blocked, so an owner has to close them (for example
    `taskkill /IM java.exe /F`) or reboot. P1.6 should drive the emulators with
    `firebase emulators:exec`, which starts them, runs the tests and shuts them down, so
    this never recurs.
  - P0.7 still unticked: Java 21 is now installed on this machine, but the task covers
    all developers.
- Next step: P1.5 (Firebase client setup: emulators in development, persistent Firestore
  cache, configuration from environment variables).

## 2026-11-26 · P1.5 · Firebase client setup
- Done: `apps/web/src/firebase/config.ts` reads the six `VITE_FB_*` values plus
  `VITE_FB_USE_EMULATORS` and fails loudly, naming any missing variable.
  `apps/web/src/firebase/app.ts` is the only place that calls `initializeApp`, and
  exports `auth`, `db` and `rtdb`. Firestore uses `persistentLocalCache` with
  `persistentMultipleTabManager`. `main.tsx` imports it for its side effect, so Firebase
  is ready before any screen asks. `.env.example` is committed and documents all three
  ways to fill it in; `.env.local` holds emulator defaults and is git-ignored.
- Decisions:
  - A hard guard: if `VITE_FB_USE_EMULATORS` is true and the project ID does not start
    with `demo-`, the app throws at startup. "Never point local development at prod"
    is now enforced rather than remembered.
  - Multi-tab persistent cache, because an admin keeps the control page open beside other
    tabs and the single-tab manager would leave the rest without a cache. The cache is
    also what keeps reloads from spending Firestore reads (D-02).
  - `VITE_FB_DATABASE_URL` uses the `demo-snc-default-rtdb` subdomain locally, because
    that subdomain is what sets the Realtime Database namespace and it has to match the
    emulator's own namespace. A mismatch silently creates a second namespace with no
    rules, which is the trap recorded in the P1.4 entry.
  - Emulator ports are duplicated in `config.ts` with a comment that they must match
    `firebase/firebase.json`. Importing the JSON across the workspace boundary would need
    extra Vite file-system permissions for little gain.
  - App Check stays out until P6.5 (D-17).
- Dependency audit, decided not to "fix": `npm audit` reports 4 high-severity advisories
  in `@grpc/grpc-js`, pulled in transitively by `@firebase/firestore`. They do not apply
  to us and must not be auto-fixed:
  - `npm audit fix --force` would downgrade `firebase` to 9.14.0, four majors back.
  - `@grpc/grpc-js` is Firestore's Node transport. Checked the built bundle: zero
    occurrences of `@grpc/grpc-js`, `getAuthContext`, `ChannelCredentials` or `http2`.
    The only matches are Firestore's own `grpcFlowControlWindow` option and a GRPC
    status-code mapper, so the vulnerable code never reaches a browser.
  - Both advisories concern a gRPC *server* (unauthorized certificates via
    `getAuthContext`, server error text sent to clients). We run no server
    (non-negotiable 2). Recheck when the Phase 7 scripts add `firebase-admin`.
- Verified: typecheck clean; `vite build` succeeds. **Bundle is now 993 KB raw, 303 KB
  gzipped**, up from 84 KB before Firebase, and Vite warns about the 500 KB chunk limit.
  Record this as the Phase 5 starting point: NFR "fast on a mid-range phone on 4G" will
  need route-level code splitting, and the TV board should not be downloading admin code.
- Not verified: no browser has loaded the app against the emulators yet, so anonymous
  sign-in and a rules-denied read are still unproven end to end. P4.1 exercises both for
  real with the referee claim.
- Next step: P1.6 (root scripts: dev, emulators, test, test:rules, typecheck, lint,
  build, seed), which should drive the emulators with `firebase emulators:exec` so no
  stray processes are left behind.

## 2026-11-26 · P1.6 · root scripts
- Done: all eight scripts named in CLAUDE.md exist at the root and every one was run.
  `dev`, `build` and `typecheck` delegate to the workspaces (`typecheck` and `test` use
  `--workspaces --if-present`, so new workspaces are picked up without editing this
  file). `lint` is `eslint .` over the whole repo. `emulators` and `test:rules` pass
  `--config firebase/firebase.json --project demo-snc`, so nobody types that by hand.
  `seed` points at `scripts/seed.mjs`, a stub that exits 1 naming P3.6, which keeps the
  script name stable as CLAUDE.md requires.
- Decisions:
  - `test:rules` uses `firebase emulators:exec`, not `emulators:start`. It starts the
    emulators, runs the tests and shuts them down, so the stray processes left behind in
    P1.4 cannot happen again, and CI behaves the same as a laptop. Verified: ports were
    free afterwards.
  - It runs with `--passWithNoTests` so the script is green until P3.5 writes the real
    rules tests, instead of failing for the next five tasks. P3.5 should drop that flag
    once tests exist, otherwise an empty suite would silently pass forever.
  - ESLint flat config, deliberately small: `js.configs.recommended` plus
    `typescript-eslint` recommended, the react-hooks rules for the app only, and a short
    list covering what types cannot see (`no-explicit-any`, `consistent-type-imports`,
    `eqeqeq`, `prefer-const`). Strict TypeScript already catches most of what a large
    rule set would.
  - The engine's lint block declares no globals at all, so a stray `window` or `process`
    in `packages/engine` fails lint as well as typecheck. That is non-negotiable 2 made
    mechanical.
  - Rejected oxlint, which would have been one dependency instead of five: ESLint is what
    a future developer will already know, which matters more here than install size.
- Verified, each script actually run: `lint` clean across the repo; `typecheck` clean in
  both workspaces; `test` 12 passing; `test:rules` starts the emulators, runs vitest,
  exits 0 and shuts them down; `build` succeeds; `seed` exits 1 with its pointer to
  P3.6; `dev` serves 200 on `/` and on deep routes such as `/t/x/standings/g1`,
  confirming the single-page-app fallback.
- Gotcha for the next developer: Vite 8 binds `localhost` as IPv6 only, so
  `curl http://127.0.0.1:5173` fails while `http://localhost:5173` and
  `http://[::1]:5173` work. The emulator ports are IPv4 as usual.
- Also: the stray emulators from P1.4 were stopped by PID.
- Next step: P1.7 (CI workflow: install, lint, typecheck, test on every pull request),
  which is the last task in Phase 1. It needs `actions/setup-java` pinned to 21 so a
  runner image change cannot break `test:rules`.

## 2026-11-26 · P1.7 · CI workflow (written, never yet run)
- Done: `.github/workflows/ci.yml` with two jobs. `checks` runs `npm ci`, lint,
  typecheck, test and build. `rules` pins Temurin 21 with `actions/setup-java`, caches
  the emulator JARs and runs `npm run test:rules`. Triggers are every pull request plus
  pushes to `main`, with `concurrency` cancelling superseded runs and
  `permissions: contents: read`, since CI only reads: deploys are P7.1.
- Decisions:
  - **`firebase-tools` is now a root devDependency**, pinned at 15.37.0. Before this,
    `test:rules` silently depended on whatever CLI a developer had installed globally,
    and a CI runner has none. A fresh clone plus `npm ci` now has everything, which is
    the "survive the original developers leaving" requirement applied to tooling.
    Verified `test:rules` still passes using the local `node_modules/.bin/firebase`.
  - Java 21 pinned explicitly rather than relying on the runner image, so an image change
    cannot break the rules tests the week before an event.
  - Node comes from `.nvmrc` via `node-version-file`, so the version lives in one place.
  - Rules tests are a separate job: they need Java and a large emulator download, and
    keeping them apart means a lint failure reports in seconds.
  - `build` was added to the `checks` job even though PLAN.md lists only install, lint,
    typecheck and test. A build break should not reach `main` when the check costs
    half a second.
  - Actions are pinned by major tag, not commit SHA. SHA pinning is stricter but makes
    every bump a manual lookup; for a private club repository with two owners the major
    tag is the reasonable trade.
- **P1.7 is not ticked.** The workflow has never executed: nothing has been pushed to
  `github.com/Smash-Chill/platform` yet, so there has been no pull request. Every
  command it runs passes locally, and the lockfile does contain the 17 Linux native
  binary entries that `npm ci` on ubuntu-latest needs (checked, because a lockfile built
  only on Windows can be missing them). But "CI is green" is Phase 1's acceptance test
  and it stays unproven until a real run.
- Open questions / blockers:
  - Pushing `main` and opening the first pull request needs an owner's go-ahead; it is
    the first time this code leaves the laptop.
  - The `gh` CLI is not installed on this machine, so the pull request has to be opened
    in the browser or `gh` installed first.
  - P0.2 still lists branch protection on `main` as outstanding. Once CI has run once,
    the `checks` and `rules` jobs are the two status checks to require.
- Next step: push, open a pull request, confirm both jobs pass, then tick P1.7 and close
  out Phase 1. After that Phase 2 begins: the engine, tests first, from ENGINE.md.

## 2026-11-26 · P1.7 · CI green, Phase 1 complete
- Done: pushed for the first time. `main` starts at the docs commit, Phase 1 went up as
  branch `phase-1-scaffold`, and pull request #1 is open at
  https://github.com/Smash-Chill/platform/pull/1. Both CI jobs pass, so P1.7 is ticked
  and Phase 1 meets its acceptance test. The `gh` CLI was installed per-user with winget
  (the machine-wide MSI needs elevation and was cancelled; `--scope user` avoids it) and
  authenticated as `darshansadashiva`.
- **The first CI run failed, and the cause is worth remembering:** the rules job aborted
  with `Root path does not exist ... firebase/tests`. The directory had been created
  locally with `mkdir` and left empty, and git does not track empty directories, so it
  was never committed. It passed on the laptop *because* of that, which is the exact
  class of bug CI exists to catch. `firebase/tests/README.md` now keeps the directory
  present and carries the two warnings P3.5 needs.
- Second fix in the same commit: the run warned that `actions/checkout@v4` and
  `actions/setup-node@v4` target the deprecated Node 20. The current majors turned out to
  be far newer than assumed, so they were checked rather than guessed and pinned at
  checkout v7, setup-node v7, setup-java v6, cache v6. Worth rechecking these before each
  season, like the free-tier limits.
- Note on reading CI results: `gh run watch` printed a passing job last and exited 0
  through a pipe, while the run as a whole had failed. Always confirm with
  `gh run view --json conclusion,jobs`, which reports per-job results.
- Phase 1 acceptance: the app runs against the emulators (P1.4 and P1.5, with the rules
  proven loaded by line number) and CI is green. Both halves now hold.
- Open questions / blockers:
  - Pull request #1 is open and unreviewed. Per CLAUDE.md an owner merges; Claude does
    not. The two status checks are now named, so branch protection on `main` can finally
    be configured, which is the outstanding half of P0.2: require a pull request plus
    `Lint, typecheck and unit tests` and `Security rules tests`.
  - Phase 0 still needs P0.1, P0.4 (App Check via reCAPTCHA Enterprise, D-17), P0.5
    and P0.6.
- Next step: merge #1, then Phase 2 begins with P2.1, the scoring engine, tests first
  from ENGINE.md section 1. Every test case listed there must exist by name.

## 2026-11-26 · P2.1 · scoring, flags, undo, history
- Branch: `phase-2-engine`, cut from the Phase 1 branch (pull request #1 still open).
- Done: `packages/engine/src/scoring.ts` with `createMatchState`, `applyPoint`,
  `undoPoint`, `matchFlags`, `validateGameScore`, `compressHistory`, `replayHistory`,
  plus `isGameWon` and `gamesToWinMatch`. Tests were written first, in
  `scoring.test.ts`, whose describe blocks are the eight cases in ENGINE.md section 1
  verbatim. 49 tests pass.
- Three readings the document left open, now settled in code and in ENGINE.md section 1:
  - The decider, for change-ends, is `gameNo === bestOf`. Best of 1 makes game 1 the
    decider.
  - Deuce off ignores `goldenPointAt` entirely, because the admin wording "Deuce off
    (golden point at 20-all)" maps to plain deuce off and the two settings would
    otherwise contradict each other.
  - The compressed history joins games with `|`. The stored field is a single string, but
    without a boundary a history cannot be replayed: 21-19 and 19-21 would look identical.
- Implementation decisions:
  - `undoPoint` replays every point but the last through `applyPoint`, rather than trying
    to reverse the state in place. Game boundaries, the finished flag and the winner are
    then rebuilt by the same code that set them, so undo cannot drift from forward play.
    A match is a few hundred points, so the cost is irrelevant.
  - `changeEndsNow` is true only when one side is exactly at the change-ends score and
    the other is below it. That makes it fire at 11-10 and stay quiet at 11-11 and 12-11,
    so "fires once" needs no extra state to remember that it already fired.
  - `replayHistory` throws rather than returning a result object. A corrupt history is a
    broken record an admin must see, not a value to pass around.
  - On match end the final game moves into `games` and the live score resets to 0-0, so
    the last game is never counted twice by a screen reading both.
- Verified: lint clean, typecheck clean in both workspaces, 49 tests pass. Two extra
  checks beyond running the suite:
  - A script compared the Tests list in ENGINE.md section 1 against the test file: all
    8 cases present by name, none missing.
  - A mutation check: replacing the two-point deuce margin with "first to the target"
    failed 9 tests, so the suite genuinely constrains the behaviour rather than merely
    executing it. The implementation was restored from a backup and the suite re-run.
- Next step: P2.2, fixtures (ENGINE.md section 2).

## 2026-11-26 · P2.2 · fixtures, and a seeded random module
- Pull request #1 was merged (a merge commit, not a squash, so the per-task commits
  survive in history for the handover record). Phase 1 is on `main`; work continues on
  `phase-2-engine`.
- Done: `packages/engine/src/random.ts` (mulberry32 plus Fisher-Yates) and
  `fixtures.ts` (`generateFixtures`). Tests first again; the five cases from ENGINE.md
  section 2 are the describe names verbatim. 71 tests pass across the engine.
- Decisions:
  - Randomness is a separate module because P2.3's group draw needs the same seeded
    generator. `drawSeed` on a group is what makes a locked draw reproducible, so
    `Math.random` is unusable here: an admin reloading the page must see the same draw.
    The comment in `random.ts` says plainly that it is not for anything security-related;
    court PINs need a cryptographic source.
  - The bye is `null` in the slot array rather than a sentinel string, so it cannot
    collide with a real entry ID.
  - `generateFixtures` reports counts for every entry including one that rested in every
    round produced, so a caller can tell "rested" from "not in this stage".
  - A number k is capped at the rounds available rather than treated as an error. Asking
    for 99 rounds of a 4-entry group gives the full 3.
- **Finding, recorded in ENGINE.md section 2:** the uneven-counts warning can never fire.
  The document says a spread above one is "possible with odd group sizes and partial
  rounds", but under the circle method each entry takes the bye at most once across the
  rounds produced, so the spread is at most one by construction. The check is implemented
  and reported anyway, because a later draw method or a hand-edited group could break
  that property. The document now says so rather than implying a case that cannot occur.
- Verified: lint clean, typecheck clean, 71 tests pass. A script confirmed all 5 listed
  cases are present by name. Mutation check: removing the seeded shuffle fails 2 tests,
  so the determinism cases are not vacuous; the file was restored and the suite re-run.
- Next step: P2.3, group draw and balance report (ENGINE.md section 3), which uses
  `random.ts` and the `drawMethod` and `drawConstraints` settings from DATA_MODEL.md
  section 4.

## 2026-11-26 · P2.3 · group draw and balance report
- Done: `packages/engine/src/draw.ts` with `proposeGroups`. Tests first; the five cases
  from ENGINE.md section 3 are the describe names verbatim. 96 tests pass in the engine.
- Five readings the document left open, written at the top of `draw.ts`:
  - A pot or tier is `groupCount` entries wide, from the canonical order, and is the unit
    within which entries may be swapped. No swap crosses a tier, so a repair can never
    move a strong entry into a weak group.
  - Entries with no side are ignored when balancing sides.
  - Side balance is best effort; when no arrangement gets every group within one, the
    report warns and the draw still stands for the admin to lock.
  - Seed separation applies only while groups are at least as many as seeds, otherwise it
    warns and proceeds.
  - When seed separation is on, seeded entries are placed one per group *before* anything
    else. Strict within-tier swapping cannot repair a clash afterwards: when the seeds are
    the whole of tier 0, a group holding two of them has no tier-0 partner to trade with.
    Placing them first satisfies the constraint by construction.
- The canonical order is seeds by seed number, then strength descending, then ID. The ID
  tiebreak matters: without it the proposal would depend on the caller's array order and
  stop being reproducible from the seed alone.
- **A mutation check found a weak test, which is the useful part of this entry.**
  Replacing the serpentine deal with plain left-to-right dealing broke no test: dealing
  one per group repeatedly over a strength-ordered list is also well balanced, so the
  document's own case ("snake spread is not worse than random spread") passes either way
  and never pins down what snake means. Added a test that does: 8 entries in 2 groups
  must come out as e1/e4/e5/e8 against e2/e3/e6/e7 with a spread of exactly 0, where
  plain dealing would give 7880 against 7840. The mutation now fails that test.
- Other mutation checks: disabling the side repair fails 2 tests. Both files were restored
  from backups and the suite re-run.
- Verified: lint clean, typecheck clean, 96 tests pass, all 5 listed cases present by name.
- Next step: P2.4, rating (ENGINE.md section 4).

## 2026-11-26 · P2.4 · rating
- Done: `packages/engine/src/rating.ts` with `expectedScore`, `kFactor`, `isRatedMatch`,
  `applyRatedMatch`, `recalculateRatings`, `entryStrength` and `STARTING_RATINGS`.
  Tests first; the five cases from ENGINE.md section 4 are the describe names verbatim.
  119 tests pass in the engine.
- **A contradiction in the document, resolved and recorded in ENGINE.md section 4:** "K
  is 32 for players with fewer than 30 rated matches, 24 after that" is per player, while
  the doubles bullet says "both players receive the same change". Those disagree when
  partners straddle 30 matches. Read as: the change is not split or weighted between
  partners, each takes the full change for the side's result using their own K. Partners
  with equal experience move identically, which is the listed test; a newcomer partnered
  with a veteran moves further, which is the point of the K rule. If the club wants
  literally identical partner changes, that is a rating-design change, not a bug.
- Other decisions:
  - A retirement is rated when points were played and not otherwise, which is what the
    document's "retirements before the first point" implies. `RatedMatch` therefore
    carries `pointsPlayed`; the caller derives it from the stored history.
  - `recalculateRatings` gives a player with no level on record the C baseline rather
    than skipping them, because dropping a player would silently change their opponents'
    ratings too. `DEFAULT_LEVEL` is exported so the admin screens can say so.
  - Ratings are not rounded. Rounding each step would make a full recalculation disagree
    with the stepwise result, which is the one property the last listed test pins down.
  - `applyRatedMatch` throws when a player has no rating, rather than inventing one. At
    tournament close, a missing player is a data problem an admin must see.
- **A second weak test found by mutation checking.** Replacing the pair average with the
  pair *sum* broke no test, because every doubles case used symmetric ratings
  (1600+1200 against 1400+1400), where the sum and the average give the same expected
  score. Added an asymmetric case: 1600+1600 against 1200+1200 gains 2.91 by average and
  would gain 0.32 by sum. The mutation now fails.
- Mutation checks that did fail correctly: K always 32 fails 3 tests; not rating a
  retirement after play started fails 1.
- Verified: lint clean, typecheck clean, 119 tests pass, all 5 listed cases present by
  name.
- Next step: P2.5, standings with tie-breaks and admin tie decisions (ENGINE.md section 5).

## 2026-11-26 · P2.5 · standings with tie-breaks and admin decisions
- Done: `packages/engine/src/standings.ts` with `computeStandings`. Tests first; the six
  cases from ENGINE.md section 5 are the describe names verbatim. 142 tests pass.
- Implemented as successive bucket refinement rather than one comparator chain, because
  head-to-head applies only to a bucket of exactly two. A comparator cannot express that:
  it would have to know how many entries share the current key.
- Readings the document left open, written at the top of `standings.ts`:
  - A tied bucket shares the top rank, competition style (three level at the front are
    all rank 1 and the next is rank 4), and `tied` says the order inside a bucket is not
    meaningful.
  - Within a tied bucket, entries are listed by seed then ID. That makes "a group with no
    finished matches lists entries in seed order" fall out rather than being special-cased,
    and keeps the table independent of the caller's array order.
  - A tie-break of `admin` stops refinement: anything after it in the list is unreachable.
  - An admin decision is applied only to a bucket it fully covers; a partial decision
    cannot order a bucket, so the tie stands and the admin is asked again.
  - For a retirement every recorded game counts to whoever had more points in it,
    including the abandoned one, and all recorded points count ("points as played").
- Unrelated matches are filtered out, never rejected: a screen holds every match of the
  tournament and must not fail because one looks odd. Matches naming entries outside the
  group, from another stage, unfinished, or with no winner are all skipped.
- **A third weak test found by mutation checking.** Making `admin` not stop refinement
  broke nothing, because every admin test had `admin` last in the list, where stopping
  and continuing are indistinguishable. Added a case with `['wins', 'admin', 'pointDiff']`
  where point difference would have separated the tie (+4 against +28): the tie must
  stand and the admin must be asked. The mutation now fails it.
- Mutation checks that failed correctly: head-to-head applied to any bucket size fails 3;
  removing the full-games walkover credit fails 1; giving tied rows distinct ranks fails 3.
- Verified: lint clean, typecheck clean, 142 tests pass, all 6 listed cases present by name.
- Next step: P2.6, qualification (ENGINE.md section 6). Note that section 5 mentions Q
  marks only appearing once a group is finalized; that belongs to P2.6 and
  `computeStandings` deliberately does not mark qualifiers.

## 2026-11-26 · P2.6 · qualification
- Done: `packages/engine/src/qualification.ts` with `computeQualifiers`. Tests first; the
  single listed case from ENGINE.md section 6 is the describe name verbatim. 159 tests
  pass in the engine.
- Comparisons across groups are per match, never raw totals, because groups differ in
  size (46 entries in 6 groups gives four 8s and two 7s) and a raw figure would reward
  whoever had an extra match to accumulate in.
- Readings the document left open, written at the top of the file:
  - Only finalized groups count. An unfinalized group is reported in `pendingGroups`
    rather than guessed at, which lets a screen show provisional marks separately.
  - A finalized group whose qualifying places are still tied goes into
    `unresolvedGroups` and contributes nobody. Finalizing is supposed to resolve ties, so
    a tie across the cut is a data problem an admin must see, not something to break
    arbitrarily.
  - Identical records fall back to group ID then entry ID, so seeding is reproducible and
    not dependent on the order the caller passed the tables in.
- **Two process mistakes of mine this task, both worth recording:**
  - My first per-match test was simply wrong: it gave the two thirds different win
    ratios, and win ratio is compared before point difference, so the implementation was
    right and the test's expectation was not. Fixed the test, not the code.
  - A scripted edit to the test file left a duplicated closing brace, so
    `qualification.test.ts` failed to parse and contributed **zero** tests. My grep
    filter showed "142 passed" and hid the failure, exactly like the `gh run watch`
    problem in P1.7. Lesson, now applied: check the exit status and the per-file list,
    never a filtered tail. The suite count dropping from 159 to 142 was the only visible
    symptom.
- Mutation checks: point difference before win ratio fails 1; letting unfinalized groups
  through fails 2; seeding by place in reverse fails 6. Raw totals instead of per match
  initially failed **nothing**, because the discriminating test still gave the bigger
  group more raw wins. Rewrote it so per match says b2-3 (ratios 0.667 against 0.5) while
  raw totals would say b1-3 (3 wins against 2); the mutation now fails.
- Verified: lint clean, typecheck clean, 159 tests pass with exit status 0, the listed
  case present by name.
- Next step: P2.7, bracket with slot references (ENGINE.md section 7).

## 2026-11-26 · P2.7 · bracket with slot references
- Done: `packages/engine/src/bracket.ts` with `buildBracket`, `seedPairs` and
  `roundName`. Tests first; the four cases from ENGINE.md section 7 are the describe
  names verbatim. 186 tests pass.
- The seeding rule was derived, then checked against the document before building on it:
  each match at size M splits into two at size 2M, taken in alternating order. That
  reproduces the stated 16 placement exactly, including `5 v 12` before `4 v 13`, which
  the textbook recursive construction does not. A test asserts the whole 16 placement, so
  the rule cannot drift.
- **Match keys versus document IDs:** the engine emits its own keys (`r1m1`, `r2m1`,
  `3rd`) and `winnerOf` and `loserOf` reference those. The caller at draw lock (P6.8)
  substitutes real match IDs as it writes the documents, because Firestore assigns IDs
  only on write. Anyone reading P6.8 needs to know this.
- Readings the document left open:
  - With random seeding, byes still go to the top slots and only the qualifiers are
    shuffled; "byes go to the top seeds" is stated for the bracket, not for one method.
  - A third-place match needs two semi-finals. With fewer entries the round does not
    exist, so it is skipped with a warning rather than inventing a reference.
  - Crossover only has to place each runner-up in the half opposite its own group winner.
    That alone gives "no same-group pair in the first round", because a runner-up can then
    only meet a winner or runner-up from the other half.
- **A fourth weak test found by mutation checking, and this one was a near miss.**
  Making crossover ignore the opposite-half rule broke nothing, because in a 12-from-6
  bracket the runner-up slots happen to be the exact complement of the winners' halves,
  so even assigning them in order satisfies the rule by luck. Checked 10-from-5 instead:
  there the in-order assignment puts g2 and g4 in the same half as their own group
  winner. Added that case, and the mutation now fails. The document's own example is the
  one configuration that cannot catch this bug.
- Mutation checks that failed correctly: a non-alternating seeding order fails 3;
  creating matches against byes fails 4; crossover using seed references instead of
  group-rank references fails 1.
- Verified: lint clean, typecheck clean, 186 tests pass with exit status 0, all 4 listed
  cases present by name.
- Next step: P2.8, the resolver (ENGINE.md section 8), which turns these references into
  entries from results.

## 2026-11-26 · P2.8 · resolver
- Done: `packages/engine/src/resolver.ts` with `resolveMatches` and `ordinal`. Tests
  first; the four cases from ENGINE.md section 8 are the describe names verbatim. 210
  tests pass.
- Standings and qualification are inputs, not recomputed here, so the app computes them
  once per tournament and the resolver stays pure arithmetic over references.
- Readings the document left open:
  - A match's recorded played entries win over its slot resolution, because they are
    written at Start precisely so history is fixed (D-06). When a later correction would
    change the slots, that is a conflict for P2.10 to report, not something to hide here.
  - A reference to a missing match or group stays pending with a label rather than
    throwing; a screen holding partial data must still render.
  - A circular reference resolves to pending rather than recursing forever. The engine
    cannot build one, but a hand-edited document could.
- **Two of my test expectations were wrong again, not the code.** The third-place test
  had the wrong semifinal loser (qf4 was won by B, so p8 reached sf2 and lost it; p7 went
  out in the quarter-final). Worth noting as a pattern: when a test about reference
  chains fails, check the chain by hand before touching the implementation.
- **A fifth weak test found by mutation checking.** Removing the "group must be
  finalized" check broke nothing, because the unfinalized groups in those tests had no
  rankings to return, so the lookup came back undefined either way. Added a group that is
  unfinalized *with* a full ranking, which is the real FR-RES-4 case: the table is
  computable but positions must not resolve until an admin finalizes. The mutation now
  fails.
- Mutation checks that failed correctly: ignoring stage finalization for seed references
  fails 1; ignoring recorded played entries fails 1; removing the cycle guard fails 1.
- Verified: lint clean, typecheck clean, 210 tests pass with exit status 0, all 4 listed
  cases present by name.
- Next step: P2.9, playability and court queue (ENGINE.md section 9).

## 2026-11-26 · P2.9 · playability, court queues and next match
- Done: `packages/engine/src/queue.ts` with `matchPlayability`, `nextMatch`,
  `buildCourtQueues` and `validateRest`. 231 tests pass.
- Readings the document left open:
  - Rest is counted in **global queue slots**, not per court. A slot is one position in
    the overall playing order, so with four courts the matches in slots 0 to 3 are
    roughly simultaneous. Counting per court would let an entry play twice at once.
  - A match with unresolved entries carries no rest constraint, because there is nobody
    to measure. Knockout matches queue freely and are checked again by `nextMatch` once
    their slots resolve.
  - A bye slot is not playable. The resolver advances that pairing without a match, so
    this only guards hand-edited data.
- **Two real findings while building this:**
  - Greedy rest-filling pulled knockout matches ahead of league matches, because an
    unresolved knockout match is always "rested enough" and the greedy step took the
    first eligible candidate. That broke "knockout matches follow after the league
    matches of their category". Fixed by running greedy in two phases, league then
    knockout, carrying rest state across. Within a phase the greedy choice is still free.
  - **My rest test was impossible, not wrong code.** With four entries, slots 0 and 1
    use all four, so slot 2 must reuse somebody who just played: rest of one slot cannot
    be achieved at any court count. The document's case says "when the fixture allows
    it", and four entries do not. The test now uses six entries, the smallest size where
    it is achievable, built with the engine's own fixture generator. Worth remembering
    before trusting a rest warning: with small groups the warning may be unavoidable
    rather than a scheduling mistake.
- Mutation checks, all caught: greedy ignoring rest fails 1; pending slots treated as
  playable fails 2; ignoring an entry already live fails 1; ignoring rest in playability
  fails 1; putting every match on one court fails 2.
- Verified: lint clean, typecheck clean, 231 tests pass with exit status 0.
- Next step: P2.10, conflict detection (ENGINE.md section 10).

## 2026-11-26 · P2.10 · conflict detection
- Done: `packages/engine/src/conflicts.ts` with `detectConflicts`, covering a played
  entry that no longer matches the bracket, a slot that no longer resolves, the same
  entry live twice, a live match on a court whose claim moved, and stale referee writes.
  244 tests pass.
- **An integration bug the tests caught, and the fix changes the resolver's API.**
  `resolveMatches` deliberately reports the *recorded played* entry as a slot's
  resolution, so history stays fixed (D-06). That made conflict detection impossible:
  comparing the played entry against that value could never disagree. `MatchResolution`
  now carries both — `a` and `b` are the effective values with the played override, and
  `slotA` and `slotB` are what the references resolve to now. Conflict detection compares
  against `slotA` and `slotB`. Anyone adding a resolver caller should know which of the
  two they want.
- Readings the document left open:
  - Only started or finished matches are compared; a reopened match still carrying stale
    played entries is not a conflict, because it is going to be replayed.
  - A slot that no longer resolves at all is its own conflict kind
    (`playedEntryUnresolved`), not silently ignored: the match was played against
    somebody the bracket can no longer justify.
  - Stale referee writes are passed in rather than detected here. Only the app knows a
    write was rejected for a stale version (D-07); the engine's job is to put it in the
    same list so one screen shows everything an admin must deal with.
- Mutation checks: not reporting a changed played entry fails 3; not reporting an
  unresolved slot fails 1; flagging a single live match as a duplicate fails 2. Comparing
  scheduled matches too initially failed **nothing**, because the scheduled match in those
  tests had nothing recorded; added the reopened-with-stale-entries case, and it now fails.
- Verified: lint clean, typecheck clean, 244 tests pass with exit status 0.
- Next step: P2.11, template validation, export and import (ENGINE.md section 11), the
  last task in Phase 2.

## 2026-11-26 · P2.11 · templates, and Phase 2 complete
- Done: `packages/engine/src/templates.ts` with `validateTemplate`, `exportTemplate`,
  `importTemplate` and `TEMPLATE_SCHEMA_VERSION`. 268 tests pass in the engine.
- Imported JSON is the one place data from outside the app reaches the engine, so the
  input is `unknown` until checked and every rejection names a path such as
  `categories[0].stages[0].tieBreaks[0]`.
- Readings the document left open:
  - Validation collects every error rather than throwing on the first, so an admin
    fixing a file sees the whole list instead of one problem per attempt.
  - Import refuses a file from a newer schema version, because it may carry settings this
    build does not understand and would silently drop.
  - Export fixes field order and sorts nothing, so export, import, export is
    byte-identical. A test asserts that, not just that the objects match.
- Mutation checks, all six caught: accepting both or neither of group count and group
  size fails 2; qualification larger than the group fails 1; knockout without enough
  qualifiers fails 1; unknown tie-break fails 2; a newer schema fails 1; validation never
  failing at all fails 18.

## 2026-11-26 · Phase 2 complete
- All eleven tasks P2.1 to P2.11 are ticked. 268 tests, lint clean, typecheck clean in
  both workspaces, web build succeeds.
- **Phase 2 acceptance verified by script, not by eye: 47 of 47 test cases listed in
  ENGINE.md are present by name.** The script lives in the handoff history rather than
  the repo; it parses each section's `Tests:` block, splitting bullets, and for sections 9
  to 11 splitting the single semicolon-separated sentence, then searches the test files.
  Worth re-running at the end of any phase that adds engine behaviour.
- Modules, all pure with no Firebase import: `scoring`, `fixtures`, `random`, `draw`,
  `rating`, `standings`, `qualification`, `bracket`, `resolver`, `queue`, `conflicts`,
  `templates`.
- **What mutation testing bought.** Running the listed cases alone would have passed
  seven implementations that were wrong in ways the documented examples cannot detect:
  snake dealing degraded to round-robin; a doubles pair rated by sum instead of average;
  `admin` not stopping tie-break refinement; raw totals instead of per-match comparison;
  crossover ignoring the opposite-half rule (the document's own 12-from-6 example is the
  one configuration that cannot catch it); group positions resolving before finalization;
  and conflict detection skipping its status check. Every one of those is now covered by
  a test that fails when the behaviour is broken. Treat "the listed cases pass" as a
  floor, not a guarantee.
- **Two mistakes worth remembering.** A scripted edit left a duplicated brace, so a test
  file silently contributed zero tests while a filtered grep still printed a passing
  line; always check the exit status and the per-file list. And three of my test
  expectations were wrong rather than the code, each time about a chain of references or
  a fixture that was impossible: work the chain by hand before changing an implementation.
- Next step: Phase 3, data and rules. P3.1 is typed data access for every Firestore
  collection and Realtime Database path, which is where `Instant` meets Firestore
  `Timestamp` (D-19) and where the only conversion between them belongs.

## 2026-11-26 · Phase 3 · data, rules, indexes, tests and seed
- Pull request #2 opened for Phase 2 before this work started.
- Done: all six tasks P3.1 to P3.6. 279 engine tests, 121 rules tests, lint clean,
  typecheck clean.
- **Phase 3 acceptance:** all 22 items in SECURITY.md section 7 have a test and pass
  (checked by script, not by eye), and `/rules-review` now reports no gaps.
- P3.1: paths live in the engine as plain strings so the app, seed and backup scripts
  name a document the same way; `apps/web/src/data/convert.ts` is the single Timestamp
  boundary (D-19) and every collection has a converter built from it.
- P3.2 and P3.3: rules written after the tests, which were confirmed failing against the
  deny-all rules first.
- **/rules-review found a real gap, now fixed and tested.** SECURITY.md section 5 says
  every write to a completed tournament is denied except by owners, but only the admin
  paths checked it. A referee device could still start or finish a match in a closed
  tournament, a new claim could be made on one, and an admin could append to its audit
  log. One predicate, `tournamentOpenToWrites`, now covers admins, referees, claims,
  audit appends and public registrations. Reintroducing the gap fails 2 tests.
- Three things the emulator caught that the documents did not say:
  - **Firestore rejects nested arrays**, so a "list of score pairs" cannot be a list of
    two-element arrays. Score pairs are stored as `{a, b}` maps in both databases; the
    engine keeps tuples and the data layer converts. DATA_MODEL.md section 2 records it.
  - **Realtime Database rules support no comments.** A `"//"` key parses as a path name.
    The explanations live in `firebase/README.md`, which also records that the owner
    emails are repeated in several expressions because these rules have no functions, so
    both rules files must change in the same pull request.
  - Rules have no `toInt()`; integer checks use a modulo.
- Known limitation, recorded here because it cannot be fixed in rules: Realtime Database
  rules cannot see a Firestore document, so a live write to a *completed* tournament
  cannot be refused there. The Firestore side is closed, so a score could be written to
  `live` with no match to attach it to. The control page and conflict detection are where
  that would show.
- App Check is deliberately absent from the rules: for Firestore it is enforced per
  product in the console and stays off until P6.5 (D-17). Referencing `request.app` would
  block local development and every rules test.
- P3.6 seed: 2 admins, 1 tournament, 2 categories, 6 groups, 4 courts with
  cryptographically generated PINs, 5 registrations in different states, 24 players.
  Verified against the emulator afterwards: the public `players` document holds no phone
  field and no phone-shaped text; phones exist only in `playerPrivate` and `playerPhones`.
  Owners are deliberately *not* seeded, because they live in the rules files (D-09).
  The script refuses to run unless the emulator host variables are set and the project is
  a `demo-` one, the same guard the web app uses.
- Two notes for whoever runs the seed: the Admin SDK logs a `MetadataLookupWarning` when
  it looks for cloud credentials it does not need against the emulators, which is
  harmless; and the script must call `deleteApp` or Node never exits, because the
  Realtime Database client holds a socket open. That hung `emulators:exec` for ten
  minutes before it was diagnosed.
- Also: matches are not seeded. They are created by locking a draw (P6.8).
- Next step: Phase 4, the live path. P4.1 is the referee claim screen. Phase 4's
  acceptance needs real phones at a real venue, not emulators.

## 2026-11-26 · P4.1 · referee claim screen
- Branch: `phase-4-live`. Phase 3 commits are still on `phase-2-engine` behind pull
  request #2.
- **Owner's instructions, recorded in the specs so they are not lost:**
  - The board is whatever screen is to hand, usually a laptop, not a TV. UI_SPEC.md
    section 2 now says screen agnostic: size from the viewport, never from an assumed
    1920 by 1080. A fixed pixel layout is a bug here.
  - The club has one phone, so PLAN.md's Phase 4 acceptance now says the second device in
    the take-over check is a second browser profile on the laptop.
  - Keep tests lean from here: cover logic that can break, not every case.
- Done: anonymous sign-in (`firebase/auth.ts`), the claim write to both databases
  (`data/claims.ts`), three small hooks, and the `/ref` screen. Claim limits live in the
  engine (`claim.ts`) so the screen and the rules agree, with four short tests rather
  than an exhaustive set. 283 engine tests.
- Decisions:
  - Sign-in waits for the restored session before creating an anonymous user. Without
    that wait a reload would mint a *second* anonymous identity and silently lose the
    court claim, which would look like a random "court taken over" on the phone.
  - The claim is written to the Realtime Database first. If the PIN is wrong that write
    is refused and nothing has been written anywhere, so the two stores cannot be left
    disagreeing.
  - A wrong PIN is indistinguishable from any other denial, because the rules only ever
    say permission denied. The screen says "that PIN is not right for this court", which
    is the honest reading of the only signal available.
  - The chosen tournament is *derived* when only one is running rather than written back
    into state from an effect. The hooks lint rule refused the effect version, and it was
    right: that would render twice with a briefly wrong value.
  - Type and spacing use `clamp()` with viewport units, and every control is at least
    64 px tall.
- Verified: lint clean, typecheck clean, build succeeds, `/ref` and
  `/ref?t=...&court=...` both serve. **Not verified: nothing has been clicked.** The
  browser extension was declined this session, so the interactive check is the owner's.
- `apps/web` gained a `dev:lan` script (`vite --host`), because Vite binds localhost only
  and a phone on the venue Wi-Fi cannot reach that.
- Next step: P4.2 court queue and P4.3 scoring screen.

## 2026-11-26 · P4.2 · court queue, and the seed now locks a draw
- Done: `useCourtQueue` in `apps/web/src/hooks/useTournamentLive.ts` and the `/ref/:tid/:courtId`
  queue screen. The screen shows the next playable match with names and a rules summary,
  and for anything ahead of it that cannot start, the reason from the engine: "Waiting
  for Winner of M12", "Arun & Bala are on court 2", "Chandru need 1 more slot of rest".
- **The seed had to change, and this is worth reading before P6.8.** P3.6 deliberately
  seeded no matches, because matches come from locking a draw. That left the Phase 4
  referee screen with nothing to score, while PLAN.md builds the live path *before* the
  admin screens on purpose. The seed now locks the first category's draw using the
  engine's own `generateFixtures` and `buildCourtQueues`, so the seeded data is built by
  the same code the draw screen will use rather than by a second implementation that
  could disagree. 18 matches across 4 courts. The second category is left unlocked, so
  P6.8 still has something to lock.
- Node 24 strips TypeScript types natively, so `scripts/seed.mjs` imports `@snc/engine`
  directly. No build step, and the script cannot drift from the engine.
- Decision worth knowing: **rest is reconstructed, not stored.** ENGINE.md measures rest
  in global queue slots, but only the per-court `queueOrder` exists in Firestore. Courts
  are assigned round-robin at draw lock, so slot k on the i-th court is
  (k - 1) * courts + i. An admin who moves matches between courts by hand breaks that
  assumption, which makes a rest reason advisory rather than wrong: it changes which
  match the screen offers first, never whether a match can be played at all. If that
  turns out to matter at a venue, the fix is to store the global slot on the match.
- Also: `minRestSlots` is hard-coded to 1 in the hook. The stage's value is snapshotted
  per match in P6.8; until then there is nothing to read it from.
- Verified: lint clean, typecheck clean, 283 engine tests, the route serves, and the
  seeded data is real (18 matches, 5/5/4/4 across the four courts). **Not verified in a
  browser**, same as P4.1.
- Next step: P4.3 scoring screen, which needs P4.5's Start write to be reachable at all,
  so those two will land together.

## 2026-11-26 · P4.3 and P4.5 · scoring, start and finish
- Done together, because the scoring screen is unreachable without a Start write, and
  shipping them apart would mean a screen nobody can open.
- `data/matches.ts` holds `startMatch`, `finishMatch` and `writeLiveScore`.
  `hooks/useScoring.ts` drives the engine. `routes/ref/ScoringView.tsx` is the screen.
  123 rules tests, 283 engine tests, lint and typecheck clean.
- **A bug the emulators and rules would have caught only at a venue:** the referee name
  is written trimmed when a court is claimed, and the rules require the name on a Start
  to equal the name on the claim. Sending an untrimmed name would have had the server
  refuse every start with a bare permission error. Both `startMatch` and `finishMatch`
  now trim. Worth remembering whenever a rule compares a stored string to a sent one.
- A new rules test covers the *exact batch the app sends*: the match update and the audit
  entry together. Each write in a batch is evaluated separately but the batch fails as a
  whole, which is an interaction the isolated tests could not show.
- Decisions:
  - Writes use the raw document path rather than the typed converter, because the rules
    allow a referee only a fixed list of fields and a converter wants a whole document.
    The field lists in `matches.ts` must match `firestore.rules` exactly.
  - A tap updates local state *first* and writes afterwards. The referee must never wait
    for the network to see their own point (ARCHITECTURE.md section 5.3), and the write
    carries the absolute score so a retry cannot double-count (D-05).
  - Only the newest live write's result is shown. An older write landing later would move
    the board backwards, so each one carries a sequence number and a stale reply is
    ignored.
  - Start also writes a 0-0 live record, so a match appears on the board immediately.
    Without it a spectator sees nothing until the first rally ends, which looks broken.
  - Swapping ends is presentation only. A stays A in every record, so a swap cannot
    corrupt a result.
  - Finish is enabled only when the engine says the match is over, and the confirmation
    shows the final score so a mis-tap is visible before it is saved.
  - Wake lock is best effort and silent when unsupported; it is re-requested when the
    page becomes visible, because the browser drops it whenever the page is hidden.
  - A rejected write says the score is kept on this phone. The local copy genuinely is
    kept; surviving a reload is P4.4 and the banner for an admin correction is P4.6.
- **Still not verified in a browser.** Everything above is typechecked, linted, built and
  covered by rules tests, but no tap has been recorded on a real phone.
- Next step: P4.4 offline (state on the phone first, restore after reload, resend on
  reconnect), then P4.6 conflict banner, P4.7 board, P4.8 PWA.

## 2026-11-26 · P4.4, P4.6, P4.7, P4.8 · offline, conflicts, board, PWA
- P4.4 offline: `data/scoreStore.ts` writes the match state to localStorage on every
  point, **before** any network write, so the phone is always the first place a point
  lands. The state is restored synchronously on mount, so a reload shows the recovered
  score rather than flashing 0-0. A pending write is resent on the browser's `online`
  event; because scores are absolute (D-05) the latest state is enough and there is no
  queue of points to replay in order. This is the one place browser storage is
  load-bearing rather than a convenience, so every access is still guarded: a phone in
  private mode scores fine, it just cannot recover after a reload.
- P4.6: `useClaimWatch` reads a permission failure on the claim as the *answer* rather
  than an error. The rules let a device read only a claim that names it, so when another
  phone takes the court the listener starts failing, and that is precisely what has
  happened. The taken-over screen therefore has to cope without the other referee's name,
  because it cannot read it.
  A rejected write (the version moved under us) sets a conflict, scoring goes read-only
  and the banner says the local copy was kept for review (D-07).
- P4.7 board: driven by the Realtime Database, so a board left on all day costs nothing
  against the Firestore quota (D-02). Everything is sized in viewport units, so the same
  component is a tile among four on a laptop and a full-screen scoreboard in single-court
  mode (`/tv/:tid?court=3`). Connection indicator, match progress, up next, and a reload
  every six hours so a board left running for days picks up a deploy.
  **Deviation from UI_SPEC.md section 2:** the board does not yet show group tables. They
  need the standings pages that Phase 5 builds; the live scores, up next and progress are
  here. Worth revisiting in P5.1.
- P4.8 PWA: hand-rolled manifest and service worker rather than `vite-plugin-pwa`, to
  avoid a dependency. It caches at runtime instead of precaching a build manifest, which
  needs no plugin and gives the same result from the second visit onward. Navigation is
  network-first with a cached-shell fallback; assets are cache-first because they are
  content-hashed. Firebase traffic is never cached: a stale score is worse than an error.
- **Two things about P4.8 that need an owner, which is why it is not ticked:**
  - **A service worker needs a secure context.** `localhost` is exempt but a LAN address
    is not, so installing to the home screen cannot be tested over
    `http://10.196.207.43:5173`. Either enable
    `chrome://flags#unsafely-treat-insecure-origin-as-secure` for that origin on the test
    phone, or wait for the Cloudflare deploy in P7.1 and test over HTTPS. The acceptance
    line "referee screen opens with no signal after first install" is therefore not
    verifiable here.
  - **The icon is a placeholder.** `assets/Logo.jpeg` is 864x1536, so it cannot be a PWA
    icon without a square crop. `apps/web/public/icon.svg` is a plain vector mark; iOS
    home-screen icons also want a PNG. An owner should supply a square crop as 192 and
    512 PNGs.
  - `start_url` is `/ref`, because the installed app is for referees (D-04). Installing
    from a public page therefore opens the referee screen, which is deliberate.
- Verified: lint clean, typecheck clean, 283 engine tests, 123 rules tests, production
  build serves the manifest, worker and icon with the right content types. **No tap, no
  reload and no install has been exercised in a browser.**

## 2026-11-27 · Phase 5 complete · public site
- All six tasks P5.1 to P5.6 ticked. 283 engine tests, 123 rules tests, lint and
  typecheck clean.
- `usePublicTournament` is the one hook every public page and the board use: four
  Firestore listeners scoped to a single tournament, plus one Realtime Database listener
  for scores. Standings, qualification and slot resolution are computed on every render
  from results, never stored, so no screen can show a stale table.
- **The 4G requirement forced the biggest change in this phase.** The single bundle had
  reached 318 KB gzipped. Two fixes: every screen now loads on demand, and the eager
  `import './firebase/app.ts'` is gone from `main.tsx`. That side-effect import had
  pinned about 300 KB to the initial bundle, so every visitor downloaded Firestore, the
  Realtime Database and Auth before the first screen rendered. **Initial bundle: 88 KB
  gzipped, down from 318.** Firestore arrives in a shared chunk with the first screen
  that reads data.
  - Measured chunk sizes are in `apps/web/vite.config.ts`, along with the next lever if
    the public pages must get lighter: `firebase/firestore/lite` is roughly a third of the
    size but has **no listeners**, so standings would refresh on page focus rather than
    live. That is a behaviour trade-off for an owner to decide, not a silent optimisation.
- The results-only fallback is wired to the real failure mode: Spark allows 100
  simultaneous Realtime Database connections and running out presents as a listener
  error, which flips the page to results with the notice UI_SPEC.md specifies.
- An opted-out player profile reads **identically** to one that does not exist.
  Otherwise the page becomes a way to check whether somebody is a club member. It also
  follows a merge pointer rather than showing a dead record (D-10).
- Qualifier marks are styled provisional until a group is finalized, because group
  positions do not resolve until then (FR-RES-4).
- P5.6 QR sheet: `qrcode-generator` added with the owner's approval (about 15 KB, no
  dependencies). Codes are drawn from the encoder's module grid into real SVG rather than
  through the library's `createSvgTag`, which returns a string and would need
  `dangerouslySetInnerHTML`. Verified the output is a genuine QR by checking the three
  finder patterns, not by looking at it. The encoder lands only in the QrSheet chunk
  (8 KB gzipped), so it costs nothing for anyone who never prints the sheet. Each code
  also prints its URL underneath: a creased sheet or an uncooperative camera should not
  stop somebody reaching the page. PINs are deliberately not printed (SECURITY.md
  section 3).
- **The P4.7 deviation is closed.** The board now shows group tables, which needed the
  standings machinery this phase built. `useBoard` was deleted and the board switched to
  `usePublicTournament`: two hooks listening to the same collections would have doubled
  the reads for a board left on all day.
- Still open for an owner, carried over: a square PWA icon (the club logo is 864x1536),
  and P4.8 cannot be verified over LAN HTTP because a service worker needs a secure
  context — localhost or the P7.1 HTTPS deploy.
- Next step: Phase 6, the admin screens. P6.1 is admin sign-in and the "Not an admin"
  state. Phase 6 is the largest phase by task count and its acceptance is that a
  non-developer admin runs a full mock tournament from creation to close using only the UI.

## 2026-11-27 · Phase 6 · admin screens, 11 of 12 built and one dropped
- Done: P6.1 to P6.11. 283 engine tests, lint and typecheck clean, initial bundle
  82 KB gzipped.
- **P6.12 Tamil was dropped on the owner's instruction (27 November 2026).** Recorded in
  PLAN.md, UI_SPEC.md, REQUIREMENTS.md (FR-SCR-6) and as an update to D-18, rather than
  only in a commit message. The translation layer stays: every string is in one file, so
  a language added later is a dictionary and no screen changes. Of the 386 strings, about
  185 are what a player, spectator or referee reads; the rest are admin screens a future
  translation need not cover.
- **A mistake of mine in the project's own record.** Commit `cddf826` deleted the P6.12
  line from PLAN.md instead of leaving it, so for three commits the plan claimed Phase 6
  had eleven tasks. Restored with the decision attached. A scripted edit to PLAN.md needs
  checking against the file afterwards, not just for the line it meant to change.
- Decisions worth carrying forward:
  - Admin screens all render inside `AdminGate`, so one place decides what a signed-out
    visitor, a signed-in stranger and a deactivated admin see. The role is derived, not
    written into state from an effect, which would briefly show "Not an admin" to an
    owner.
  - Adding an admin writes Firestore **and** the Realtime Database mirror. One without
    the other gives an admin who can read matches but not write a live score.
  - The wizard copies a template into the tournament rather than referencing it: editing
    a format must never change a running event.
  - Locking a draw is one batch, so a category locks completely or not at all. The engine
    decides everything; the writer only swaps the bracket's own match keys for the
    document IDs Firestore assigns on write.
  - Every control-page action increases the version and writes an audit entry in the same
    batch. That version increase *is* the mechanism behind the referee conflict banner.
  - Rotating a PIN writes both databases, or a revoked device could still write scores.
  - Closing rebuilds ratings from the whole history rather than nudging them, because Elo
    is path dependent and a mid-event correction or merge changes earlier results. The
    status change is written last, so a part-way failure leaves the tournament open and
    the close simply repeatable.
- Deviations from UI_SPEC.md, deliberate:
  - Moving an entry between groups is a select, not drag and drop. An admin doing this on
    a phone at a venue cannot drag reliably, and a select works with a keyboard and a
    screen reader for free.
  - Template stage editing is export, edit JSON, import — which the round trip guarantees
    is lossless — rather than a form for every stage option.
- Verified beyond typecheck: the draw path was exercised against the seeded emulator data
  (12 entries into 3 balanced groups, spread 0, 18 league and 6 knockout matches, 24
  queue slots, knockout correctly queued after every league match).
- **Not verified in a browser.** No admin screen has been clicked. Phase 6's acceptance is
  that a non-developer admin runs a full mock tournament from creation to close using only
  the UI, and that is an owner's test, not something typecheck can stand in for.
- Still open for an owner: App Check (P0.4, needed before the registration form is public),
  a square PWA icon, P4.8 install verification over HTTPS, and Phase 0's P0.1, P0.5, P0.6.
- Next step: Phase 7, operations and handover. P7.1 deploys to Cloudflare and snc-prod on
  merge to main, which is also what makes the PWA and App Check testable.

## 2026-11-27 · end-to-end check in a real browser, before Phase 7
- The Chrome extension became available, so the app was driven for the first time rather
  than only typechecked. A full referee flow ran: claim court 3 with its PIN, start M13,
  score to 20-20, 21-20, finish 22-20 and 21-0, then read the result back on the board,
  the public page, the fixtures list and the group table.
- **Everything in the chain worked**: QR preselection pre-selected the court; the claim
  wrote to both databases; deuce appeared at 20-20 and game point at 21-20; Finish stayed
  disabled until the engine said the match was over; the confirmation showed the final
  score; the board updated live; and group A3 recomputed to 1W 0L +23 with the loser at
  rank 4 — derived, never stored.
- **Four bugs found by running it, none of which typecheck could have caught:**
  1. **An anonymous referee session made the admin page a dead end.** The club shares one
     phone: a volunteer claims a court, then an admin opens `/admin` on the same device
     and saw "Not an admin" whose only button was Sign out. `AdminGate` now treats an
     anonymous user as signed out and offers Google sign-in, with a line explaining that
     signing in replaces the referee session.
  2. **A finished match was listed under "Waiting on"** with the reason "this match is
     already done". The court is not waiting for it. The queue now only contains matches
     that could still be played; the engine keeps its own status guard.
  3. **A finished court read as a live match at 0-0** on both the board and the control
     page. `finishMatch` leaves the live record at `done` with 0-0, and both screens
     treated anything other than `idle` as in progress. Only `live` counts now.
  4. **Two screens were still P1.2 placeholders** and both were linked from live pages:
     the club home (`/`) and the admin export page, which the dashboard links to. Both
     built.
- **Mobile layout audited, not guessed.** Every one of the 16 screens was rendered in a
  390px iframe — media queries respond to iframe width, so it is a true phone render —
  and measured for horizontal overflow. All sixteen: zero overflow. The admin screens
  were already mobile-flexible; no layout changes were needed.
- Method worth reusing: the extension's window resize did not reach the viewport, and
  screenshots timed out on a busy page. The iframe audit was reliable and much faster,
  and reading `innerText` from the frame checks content as well as layout.
- To audit the signed-in admin screens, an owner session was created in the browser by
  signing in with an unsigned token, which the Auth emulator accepts. No app code was
  involved and it is worthless against a real project. The owner's Chrome is therefore
  left signed in on localhost, and court 3 is claimed by that browser.
- Not covered here, and still an owner's job: airplane mode mid-match, a reload while
  offline, and the take-over check with a second browser profile. Those need a real phone.

## 2026-11-28 · brand theme, navigation, and choosing the format after registration
The owner's feedback on the first end-to-end run: the UI was confusing, dropdowns looked
broken, there was no front door, the board should say who is live on which court, and —
the substantial one — an admin cannot choose a group count before knowing how many
entries turned up.

- **Theme from the logo.** Colours sampled from the logo file by canvas rather than by
  eye: lime `#C0F800`, deep teal `#085858`, near-black ink. Dark everywhere, on the
  owner's instruction; the two light/dark layouts are gone. Tokens live in `index.css`.
- **A component kit** (`components/ui.tsx`): Button, Select, Field, Card, Badge, Chips,
  PageHeader, Empty, Logo. Before it, every screen hand-rolled its borders and buttons.
- **Every native select is restyled**, by element rather than by an opt-in class. The
  class-based version silently missed the fixtures and control screens, which is exactly
  the "dropdowns are not proper" complaint; found by auditing computed styles, not by
  looking.
- **Navigation.** The admin shell now has a nav row that scrolls sideways on a phone, and
  the dashboard shows each tournament as the pipeline it actually is: Entries › Format ›
  Draw › Control › Close.
- **A real front page** at `/`: club identity, a live strip reading the Realtime Database
  (never Firestore, D-02) that names the courts in play and their scores, club notices,
  what is coming up, recent results, and links onward.
- **Club notices**: a new `announcements` collection, public read, admin write, with the
  title and body capped in the rules so one bad paste cannot bloat the page every
  visitor loads. Nine rules tests. There is no file storage on Spark, so an image is a
  link out, not an upload — the owner chose this over an Instagram embed.
- **Format after registration** is the real change. `packages/engine/src/format.ts` is
  pure planning: `suggestGroupCounts` offers only splits keeping every group between
  three and six; `groupPlan` spreads the remainder one per group (14 in 4 is 4,4,3,3,
  never 4,4,4,2, which would give two entries a single match all day); `planFormat`
  reports problems in words an admin can act on, including the subtle one where every
  entry qualifies so the groups decide nothing but seeding. 23 tests.
- **Per-round scoring.** `KnockoutStage.roundScoring` is an optional map keyed by the
  round names the bracket already produces, so a club can run the QF as one fast game and
  the Final as best of three. Absent on every older tournament, and absent means "use the
  stage rules". The draw lock stamps the right rules per match.
- The format is written only while a category is `open`, in a transaction with an audit
  entry (`formatSet`, added to DATA_MODEL.md and its union test). After the draw is
  locked each match owns its snapshot, so editing the category would be a lie.
- The seed now leaves the second category open with no stages, which is the state an
  admin is really in once registration closes, and adds two notices.
- Verified by driving it: picked the open category, saw 12 entries offer 2/3/4 groups,
  chose 4 (sizes 3,3,3,3), turned the knockout on, watched 8 qualify into a bracket of 8
  with QF/SF/Final rows appear, set the QF to one fast game, saved, and the screen
  confirmed 12 group matches plus 7 knockout.
- Checks: lint clean, typecheck clean, 306 unit tests, 131 rules tests.
- Note for the next session: Vite's module graph went stale after the bulk rewrite and
  served a layout with no exports, which looked like a blank page. Restarting the dev
  server and clearing `apps/web/node_modules/.vite` fixed it; it was never a code fault.

## 2026-11-28 (later) · board layout, live glow, and a consistency pass
- **The board is laid out rather than stacked.** On a wide screen it is now two columns:
  the courts and the group boxes on the left, "Up next" as a rail on the right. Below
  1280px the rail drops underneath, so a laptop, a tablet and a spare phone all get a
  sensible version of the same screen. Measured, not assumed: at 1600px the grid computes
  to `1165px 352px`; at 1024px and 420px it is a single column, with no horizontal
  overflow at any of the three.
- **Each group table sits in its own box** with its name in brand lime, instead of six
  tables running together along one strip.
- **Live reads as motion.** A court in play gets a slowly pulsing badge and a glowing
  border (`snc-pulse`, `snc-glow`, 2.4s). Slow on purpose: a fast blink is unbearable
  over an afternoon. Both are disabled under `prefers-reduced-motion`.
- Verified against real live data rather than a mock: claimed court 1, started M1, scored
  it to 7-4, and confirmed the board showed one `.live-card` with `snc-glow`, one
  `.live-badge` with `snc-pulse`, idle courts reading "Next here: M7 ...", and the rail
  listing the queue.
- **Consistency pass** over the screens that had not had one (control, entries, players,
  bracket and the public pages): outline-only buttons gained a surface so they read as
  buttons, transparent inputs gained the panel background they were missing on a dark
  page, page titles share one weight, and flat panels share one radius.
- Checks after all of it: lint clean, typecheck clean, 306 unit tests, 131 rules tests,
  production build 76.6 KB gzipped (down from 82.2, since the old light-theme classes are
  gone).
- Still not done: a design pass on the bracket screen specifically, and the owner-side
  items (P0.1 backup codes, P0.4 App Check, P0.5 Cloudflare, P0.6 backup key pair, a
  square PWA icon, P4.8 install over HTTPS). Phase 7 is still ahead.

## 2026-11-28 (later still) · demo data worth looking at
- **The seed had been wiped.** Running `npm run test:rules` after seeding clears
  Firestore in `beforeEach`, so the final verification run emptied the database the owner
  was about to look at. **Seed after running the rules tests, never before.**
- `scripts/demo-data.mjs` now adds, on top of the bare seed:
  - **Real names** instead of "Player 7 & Player 18", which makes every screen readable.
  - **Two thirds of the running tournament played out** (12 of 18), which is what a board
    looks like mid-afternoon: some groups decided, some open, a queue still to come. The
    first two groups are finalized so knockout slots resolve and standings stop reading
    as provisional.
  - **Spring Classic**: a completed tournament, 8 pairs, 2 groups, 16 matches including
    semi-finals, a final and a third-place match. The knockout slots stay references
    (D-06) with `playedEntry` recorded, so the bracket resolves rather than being copied.
  - **Year End Open**: entries open now and closing in a week, three categories with no
    stages at all, and **14 approved entries** in the men's draw. 14 is deliberately
    awkward: it offers 3 groups (5,5,4) or 4 groups (4,4,3,3), which is exactly the
    judgement the format screen exists to support.
  - Player ratings and stats, and two more notices.
- Scores come from a seeded generator, not `Math.random`: the same rule the engine
  follows. The demo is identical on every run, so a screenshot stays comparable and a bug
  report reproduces. The stronger side wins about two thirds of the time rather than
  always, because a demo where seeding never upsets looks fake and flattens the standings.
- History strings are the real replayable format the engine uses, not placeholders, so
  the control screen's point-by-point replay works on seeded matches too.

## 2026-11-28 · two things were both called "Format"
The owner could not follow the format part of the admin area. The cause was naming, not
the feature: the nav said **Formats** for `/admin/templates` (reusable starting points)
while a tournament's own shape screen at `/admin/t/:tid/format` is called **Format**. Two
unrelated things under one word, side by side in the same nav.

- `/admin/templates` is now **Templates** everywhere, and its text says plainly that it
  is optional and that a tournament can be set up without ever opening it.
- **Import and export are no longer front and centre.** FR-SET-8 makes them a Must, so
  they stay, but a club volunteer does not need them to run an event. They now sit in a
  closed panel headed "Moving a template between clubs" that says what the file is for.
  "Export" became "Save to a file", "Import JSON" became "Import a template file" —
  neither mentions JSON, which is an implementation detail to the person reading it.
- The Format screen opens with a three-step "How this works": pick a category and it
  counts the entries; choose the groups, who goes through and the scoring per round, with
  every number updating live; save, then make the draw, after which it cannot change
  because each match carries its own copy of the rules.
- **Bug found while explaining it**: "Add the two default formats" called `addDoc` every
  press, so pressing it twice — exactly what someone does when unsure the first press
  worked — silently created a second copy of each template. It now skips templates whose
  name is already there and says "Both ready-made templates are already here, so nothing
  was added." Verified: the list stayed at two and the message appeared. The duplicate my
  own earlier testing had created was deleted through the app's own delete button.

## 2026-11-28 · the host's real workflow: solo registration, pairing, flexible rounds
The owner described how the club actually runs an event: announce, players register
either as a pair or alone, the host allots groups by how many turned up, every group
plays a round robin of one game each, the top 3 or 5 go through depending on numbers,
then a knockout whose rounds and rules the host decides. Checked each step against the
app rather than assuming.

- **The gap was pairing.** UI_SPEC.md section 4 asks for a pairing tool and there was
  none: "needs a partner" was only a label, and approving a solo registration for a
  doubles category created a **one-player entry** that the draw would have treated as a
  team. Now such a registration is approved with no entry and appears under **Waiting for
  a partner**; choosing a partner there creates the single entry and records its ID on
  both registrations (`Registration.entryId`, added to DATA_MODEL.md).
- **Bug found while testing that**: the new entry saved with a **blank name**, because
  the name was read from the players snapshot and the two players had been created a
  second earlier, so they were not in it yet. The player lookup now carries the submitted
  name alongside the ID and falls back to it. Verified: the pair saved as "Mohan Raj &
  Senthil Kumar", not " & ".
- **Group chips show both facts** — "4 groups · 4,4,4,3" — because a host thinks in
  "four groups" and in "groups of four" depending on the day, and the sizes are what
  decide whether it is playable in an evening.
- **Top N is no longer capped at 4.** The owner said top 3 or 5; the cap is now the
  smallest group, so 3 groups of five offers Top 1 to Top 5.
- Everything else they described was already there: a round robin per group, one game to
  21 with a golden point as a scoring preset, per-round rules for the knockout, and a
  bracket that sizes itself from the qualifier count.
- Checks: lint clean, typecheck clean, 306 unit tests, build fine.
- Known remaining roughness in this flow: a solo registration can only be paired with
  someone in the same category, which is right, but there is no way yet to pair a waiting
  person with a walk-in, and no warning when an odd number are left waiting.

## 2026-11-28 · a clean run, and two blockers found by trying it
The owner asked for the dummy data gone so they could walk the real process. Trying that
from an empty database immediately found two things that made a from-scratch run
impossible, neither of which any test would have caught:

- **The wizard required a template.** `create()` began `if (template === undefined)
  return;`, so with no templates — which is what an empty club has — the Create button
  did nothing. Categories are now typed directly in the wizard (name, singles or doubles,
  who can enter), and a template, when one exists, just pre-fills them. This also matches
  what the owner was told: templates are optional.
- **No court PINs were ever created.** A brand new tournament had none, so no referee
  could claim a court and the control page showed an empty PIN with no way to set one
  short of rotating each by hand. The wizard now writes a PIN per court, from
  `crypto.getRandomValues`, never `Math.random`.
- Categories created by the wizard have **no stages on purpose**: the format is chosen on
  the format screen once entries are known.

Other work in this pass:
- **The live indicator is a red dot that blinks on and off** (`--color-live` #ff3b30,
  `snc-blink`, 1.6s, `steps(1, end)` so it is a hard on-off rather than a fade). Red
  because it is the universal "on air" signal, and hard-edged because a soft pulse
  disappears when a board is read from across a hall. It also now marks **who is on court
  inside the group tables**, so a spectator scanning the standings sees which pair is
  playing. Disabled under `prefers-reduced-motion`.
- **The entries list was one line of dot-separated text per row**, unreadable at twenty
  entries. It is now a row with a number, the pair's name leading, the category as a
  chip and the strength as muted metadata.
- **`npm run reset`** (`scripts/reset.mjs`) empties the club: every tournament, player,
  registration, notice and template goes, along with live scores, claims and PINs, and
  the two admins and their mirror are put back. Same demo-project guard as the seed.
- Verified by walking it: reset, created "Friday Night Doubles" with two categories and
  no templates at all, and confirmed four court PINs were written and both categories
  have zero stages, ready for the format screen.

## 2026-11-29 · "entries not open", and the public pages were drab
The owner created a tournament, opened their own registration link and were told entries
were not open. Two separate faults.

- **The wizard defaulted the window to 18:00–21:00 on the day of creation.** Someone
  setting an event up in the afternoon therefore had a link that would not work until
  the evening, and would be shut again by nine. Entries now open **immediately** and
  close at noon the day before the event, with the event date defaulting to a week out.
  The input is built in local time, not from `toISOString`, which would have shifted an
  Indian evening onto the wrong day.
- **The page said "Registration is closed" when it had not opened yet**, which is simply
  wrong and leaves the reader with nothing to do. It now distinguishes three cases —
  not open yet, closed, and not taking entries at all — and says **when**: "Entries open
  on Tue 1 Dec, 15:11. Come back then, or ask an organiser to add you." Both states link
  on to the tournament and the fixtures rather than dead-ending.
- **Register** gained a real header: the club mark, the tournament name, and when it
  plays, where, and when entries close.
- **Fixtures rows were a single baseline-aligned line** with the score crammed at the
  end. A row is now a quiet metadata line (match number, round, court), the two names
  stacked as the content, and the games stacked down the right. A live row is tinted and
  carries the blinking red dot with the running score large.
- Verified all three states against real data: the open form, the not-yet state (window
  pushed forward, then restored), and the fixtures rows at 420px and 900px.
- The owner's own tournament was left untouched throughout: the demo data was seeded to
  check the fixtures design and then removed by ID, leaving theirs in place.

## 2026-11-29 · Phase 7, the parts that are code
Cleared the database for the owner's own run, then built the operations work that does
not need an account.

- **P7.2 backup** (`scripts/backup.mjs`). Reads every Firestore collection and the whole
  Realtime Database and writes three files a day: `meta.json`, a plain readable
  `public.json`, and an encrypted `private.json.enc` holding `playerPrivate`,
  `playerPhones`, every tournament's `registrations`, and the court PINs and claims.
- **The encryption is public-key on purpose.** An unattended Action cannot be trusted
  with a decryption key, so it holds only the public half and writes a backup it cannot
  itself read. RSA-OAEP (SHA-256) wrapping a per-file AES-256-GCM key, `node:crypto`
  only — a backup must still open in five years, and an unmaintained package is exactly
  the failure this guards against. 10 tests cover the round trip, tampering, the wrong
  key, an unknown scheme, an empty club and Tamil and emoji in a note.
- **The crypto tests were not running.** `npm test` iterates workspaces and `scripts/` is
  not one, so CI would have been green with the backup untested — the precise failure
  the tests exist to prevent. Added `test:scripts` and wired it into `npm test`.
- **P7.3 restore** (`scripts/restore.mjs`), with three guards: nothing without
  `--target`, production only with `--i-understand-this-overwrites-production` typed in
  full, and private data only when a key is supplied, saying plainly what it skipped.
- **`npm run restore:rehearse`** does the whole cycle — seed, back up, wipe, restore,
  compare — and fails if anything does not come back. **Run and passing**: 34 matches, 28
  results, 24 phone numbers, 3 tournaments restored exactly, timestamps returning as real
  Timestamps rather than strings. Verified separately that `public.json` contains **zero**
  phone numbers.
- The backup script also runs against the emulators, with the same demo- guard as the
  seed, because a rehearsal needing production credentials is one nobody runs.
- **P7.1 deploy** (`.github/workflows/deploy.yml`) and `apps/web/wrangler.jsonc`. Re-runs
  every check including the rules tests before deploying, builds with the prod config,
  **refuses to deploy a build containing emulator settings**, then ships the site to
  Cloudflare and the rules and indexes to Firebase from the same commit. SPA mode is set
  so a QR link to /t/<id>/fixtures resolves instead of 404ing.
- `.github/workflows/backup.yml` runs daily at 08:30 UTC (14:00 IST), just after the
  Firestore quota reset, with a read-only service account.
- P7.1 is left unticked: it is written but nothing has deployed, and it cannot until the
  secrets exist. P7.4 and P7.5 are the owner's.

## 2026-11-29 · the key script printed the private key, and that was wrong
`npm run backup:keys` printed both halves to the terminal. The first time an owner ran
it for real, the private key went straight into their shell scrollback **and into the
transcript of the session that ran it**. That pair was discarded unused — no backup had
been taken with it, so it cost nothing — but the design was the fault, not the owner.

- The script now **writes two 0600 files and prints neither key**, says where they are,
  and leaves moving them to the owner. It refuses to overwrite an existing pair, because
  the old private half may be the only way to read backups already taken.
- `.gitignore` already covered `*.pem`; `snc-backup-*.pem` is listed explicitly too.
- The lesson generalises: anything in this repo that handles a secret should write it,
  never print it. Printing puts it in scrollback, in CI logs, and in any transcript of
  the session that ran it.

## 2026-12-01 · P0.5 Cloudflare is done, and the live address exists
The club Gmail owns the Cloudflare account. `npx wrangler whoami` confirms the OAuth
token belongs to smashandchill26@gmail.com, account `4ba7be3c2956c13bed98d38a679df824`.

- Workers subdomain **`smashandchill`** registered, so the site answers on
  **https://snc-web.smashandchill.workers.dev**. The subdomain is effectively permanent;
  changing it breaks every QR code ever printed.
- Verified by request, not by assumption: `/`, `/tv`, `/admin`, `/register` and a
  deliberately invalid route all return 200, and `/manifest.webmanifest` resolves. That
  is the SPA fallback in `wrangler.jsonc` working — the failure it prevents is a QR link
  to `/t/<id>/fixtures` 404ing in the hall.
- **The site currently serves the emulator build** and nothing in it works. That is the
  expected state after the by-hand Worker-creating deploy (OPERATIONS.md section 2); the
  first CI deploy replaces it. Anyone opening the URL before then should not go
  debugging it.
- `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are organisation secrets scoped to
  the platform repository. The token came from the **Edit Cloudflare Workers** template,
  not a hand-picked custom token, and it is an Editor-scope token: enough to update the
  existing Worker, not enough to create one. That is the whole reason the first deploy
  was done from a laptop.

Still blocking the first real deploy: the two Firebase service accounts, the
`BACKUP_PUBLIC_KEY` pair (the earlier one was discarded), the six `VITE_FB_*` secrets,
the `production` environment on the repository, and `BACKUP_REPO_TOKEN`.

## 2026-12-01 · the whole platform was on one laptop, and the repository was public
Two things found by checking the remote instead of trusting the local state, both worse
than anything on the setup checklist they interrupted.

**Nothing since Phase 1 had been pushed.** Remote `main` was still at the Phase 1 merge
while `phase-4-live` held **41 commits across 144 files** — the engine, live scoring,
every admin screen, the board, the backup and restore scripts, the deploy workflow —
none of it anywhere but one machine. A failed SSD would have taken the platform with it,
which is precisely what this project's first line says must not be possible. It also
meant the eleven secrets being collected had nothing to deploy: the workflow did not
exist on the remote. Pushed, and PR #3 opened into main.

Lesson for whoever reads this next: **check `git ls-remote` before collecting
credentials.** Setup steps that assume CI can run are wasted until the code is there.

**`platform` was public**, from creation on 25 November until today, though P0.2 claimed
private. Checked before concluding anything: no private key in any branch's history, no
service-account JSON, no `.env` — only `.env.example` with demo values, and `dist/`
untracked. `.gitignore` held. But both owner addresses sit in the rules files, in
`owners.ts` and in these docs, and they own every account the club has, so the exposure
was worth closing. Now private.

**Branch protection turned out to be impossible**, not merely undone. GitHub answers
"Upgrade to GitHub Pro or make this repository public" for a free private repository, and
environment reviewers are Pro-only there too — so the `production` environment exists and
gates nothing. Paying breaks non-negotiable 1; going public re-exposes the owner
addresses. Recorded in OPERATIONS.md section 2 as an accepted gap with what stands in for
it: the deploy workflow re-runs every check including the rules tests, and the build
guard refuses emulator settings.

Also done today: Cloudflare subdomain and CI token (P0.5), the two Firebase service
accounts with deliberately different roles, a fresh backup key pair after the earlier one
was compromised, and the six `VITE_FB_*` values. All twelve secrets are documented in
OPERATIONS.md section 2 — which is the first place they have been written down.

Left for an owner, none of which anyone else can do: App Check with reCAPTCHA Enterprise
(the last of P0.4), 2-step verification on the club Gmail (P0.1), `BACKUP_REPO_TOKEN`,
the club account as second org owner, and getting the backup private key off the laptop
into somewhere both owners can reach. P0.6 stays unticked until that last one is true.

## 2026-12-01 (later) · App Check was ticked but absent, and secrets stopped reaching the repo
**P6.5 claimed App Check and there was none.** Grepping for `AppCheck` across the app and
engine returned nothing. The window, validation and consent parts of P6.5 were real; App
Check was not, and `firebase/app.ts` carried a comment deferring it to P6.5 — the task
that claimed it. A tick covering four things was true of three.

That matters more than a bookkeeping error, because with no backend `registrations` is an
open create-only endpoint. The rules can say what a registration must look like; they
cannot say "not four thousand per minute". App Check is the only rate limit the form has.

Written now: `apps/web/src/firebase/appCheck.ts`, started from `app.ts` immediately after
`initializeApp` so no protected write can beat it. Two choices that look like omissions
and are not, both argued in the file: it does nothing under the emulators, and a missing
site key logs a warning instead of throwing, because a club that cannot open its own
registration page is worse off than one whose form is briefly unprotected. Imported
statically rather than dynamically so the first submission after a cold load cannot race
the token. Typecheck, lint, build and all 316 tests pass; still inert until an owner makes
the key. Console steps, including **leaving enforcement off at first**, are in
OPERATIONS.md section 2.

**Making the repository private broke the secrets.** GitHub shares organisation secrets
with public repositories, but with private ones only on Team or Enterprise — so all twelve
became invisible the moment `platform` went private. The fix is repository secrets, which
are free on a private repository and read by `secrets.NAME` identically, so no workflow
changed. Going public again to keep org secrets would have traded a real exposure for a
convenience; recorded in OPERATIONS.md section 2.

**The backup key files are deleted** from `C:\Users\darsh\snc-keys`. Safe to do because
`backup.yml` is not on the default branch yet, so the scheduled job has never run and
nothing has been encrypted with that public key. Until the first backup runs, a lost
private key costs only a regenerated pair and a replaced secret. After it runs, it costs
every backup.

**P0.1 is declined, not pending.** The owner decided against 2-step verification on the
club Gmail, and backup codes are not shared. Left unticked with the consequence written
into the task: one account owns Firebase, Cloudflare and GitHub, and there is no recovery
path the club controls.

Still an owner's to do: the reCAPTCHA Enterprise key, `BACKUP_REPO_TOKEN`, moving the
secrets to repository level, and the club account as second org owner.

## 2026-12-01 (later still) · public repository by decision, and the merge
Three owner decisions, recorded so nobody later reads them as oversights.

**`platform` stays public.** Private lasted under an hour: the free plan does not share
organisation secrets with private repositories, so all twelve went invisible and the
deploy could not have run. The alternative was repository secrets — equally free, no
workflow change — at the cost of re-entering thirteen values by hand. The owner chose
public. Branch protection becomes available again as a side effect, and is still not set.
The open risk is both owner addresses being world-readable while P0.1 declines 2-step
verification on them; that pairing is the thing to revisit, not the repository setting on
its own.

**The backup key pair was regenerated**, so the private half of the previous pair is gone
unreplaced — which was safe only because `backup.yml` had never run. `BACKUP_PUBLIC_KEY`
must be replaced with the new public half or every backup will be encrypted to a key
nobody holds. That is the kind of mismatch that stays invisible until a restore.

**App Check is deferred.** The owner was unsure about reCAPTCHA, so `VITE_FB_APPCHECK_KEY`
is unset. The code handles it: a warning, not a failure. The registration form therefore
has no rate limit, which matters only while a form is publicly open, and is fixed by
setting one secret with no redeploy of code.

## 2026-12-01 (evening) · the first production deploy, half of it
Merged PR #3. The `production` environment's required reviewers held the deploy until an
owner approved it, which is the gate working as intended.

**Cloudflare succeeded.** https://snc-web.smashandchill.workers.dev now serves a real
production build, verified from the deployed bundle rather than assumed: it contains
`snc-prod-73911`, `snc-prod-73911.firebaseapp.com` and
`snc-prod-73911-default-rtdb.asia-southeast1.firebasedatabase.app`, and **zero**
occurrences of `demo-snc`. The one `127.0.0.1` left is the server-side fallback in
`config.ts`, not an emulator setting.

**Firebase rules failed**, so snc-prod is still in locked mode and the live site loads and
then fails every read. The entire error was:

```
i  deploying database, firestore
i  database: checking rules syntax...
Error: An unexpected error has occurred.
```

No HTTP status, no API name, nothing to act on. Two candidates: the `github-deploy`
service account is missing the Firebase Realtime Database Admin role, or the Realtime
Database management API is not enabled on the project.

Rather than guess, `--debug` is now **permanent** on that step. A deploy step whose
failure cannot be diagnosed from its own log costs a day the next time it breaks, and this
one broke on its first run. Also fixed while there: the step deleted the service-account
key with a plain `rm` after the deploy, so a **failed** deploy left the key on the
runner's disk. It is a `trap ... EXIT` now.

## 2026-12-01 (late) · the real cause: one missing IAM permission
`--debug` earned its place on the first run. firebase-tools asks Google which permissions
the account holds and prints both lists:

```
requested: datastore.indexes.create/delete/list/update, firebase.projects.get,
           firebasedatabase.instances.update
granted:   datastore.indexes.create/delete/list/update, firebase.projects.get
```

`firebasedatabase.instances.update` was absent, so `PUT /.settings/rules.json` returned
**401 Permission denied**. firebase-tools then tried to refresh an OAuth token that does
not exist for a service account, threw
`TypeError: Cannot read properties of undefined (reading 'access_token')`, and reported
**that** instead of the 401. The opaque "An unexpected error has occurred" was a bug in
the tool masking a plain permissions error.

The cause was a role swap in the wrong direction: `Firebase Admin` contains the Realtime
Database permissions, `Firebase Rules Admin` does not, so replacing the first with the
second removed exactly what the failing step needed. Fixed by granting **Firebase Realtime
Database Admin** alongside the other three, rather than going back to the broad role.

**Where to look if this step ever fails again:** the `[iam] checking project ... for
permissions` line and the `testIamPermissions` response immediately after it. The
difference between those two lists is the answer, and it appears in the log *before*
anything fails.

## 2026-12-01 (night) · the RTDB rules went up, then an index failed the deploy
Granting **Firebase Realtime Database Admin** fixed the permission: `PUT /.settings/rules.json`
returned 200 and the Realtime Database rules are deployed. The step then failed further
along, on a different and entirely self-inflicted problem:

```
POST .../collectionGroups/auditLog/indexes
400 this index is not necessary, configure using single field index controls
```

`firestore.indexes.json` declared a composite index on one field, `auditLog.at` descending.
Firestore indexes every single field automatically in both directions, so a one-field
composite index is not redundant, it is **rejected** — and the rejection fails the whole
deploy. The control page's query is `orderBy('at', 'desc')` with no filter, so it never
needed an entry at all.

Removed. Two things added so it cannot come back:

- **`scripts/firestore-indexes.test.mjs`** rejects any index with fewer than two fields,
  names the offender in the failure message, and also checks the JSON against DATA_MODEL.md
  section 5 so the table and the file cannot drift. It lives in `scripts/` rather than
  `firebase/tests/` because the file is static JSON and needs no emulator: in
  `firebase/tests/` it would only run behind `npm run test:rules`, which needs Java and a
  running emulator and is the slower guard to reach. Verified by reintroducing the bad
  index and watching it fail with `expected [ 'auditLog (at)' ] to deeply equal []`.
- **DATA_MODEL.md section 5** now states the rule: a row belongs in that table only when a
  query combines two or more fields, or filters on one and orders by another. A single
  `orderBy` or a single `where` needs nothing.

Worth noting about the deploy's shape: rules and indexes go up in one `firebase deploy`,
so a bad index aborts it **after** the rules have been written. The two are not atomic,
and a failed deploy can leave prod with new rules and old indexes.

## 2026-12-02 · the deploy is green, and there is a handover document
**P7.1 is done for real.** The third attempt deployed everything: Firestore rules released
to `cloud.firestore`, four indexes `READY`, Realtime Database rules released, `Deploy
complete!`. Verified from the served bundle rather than trusted: it contains
`snc-prod-73911` and zero `demo-snc`. snc-prod is out of locked mode and the site at
https://snc-web.smashandchill.workers.dev is a working application.

An incidental confirmation that the index fix was right: the index listing in that run
shows the `__default__` field config carrying automatic ASCENDING, DESCENDING and CONTAINS
indexes, which is exactly why `auditLog.at` never needed declaring.

**`docs/HANDOVER.md`** is new, written for someone handed the club Gmail password and
nothing else: what they are inheriting, where every one of the thirteen secrets comes from,
why there are two Firebase service accounts and why the backup one is read-only, how to set
a dev machine up, how to rebuild the whole platform from nothing in the order that works,
how a deploy works and that rules and indexes are **not** atomic, how to rehearse a restore
— and a section of **known gaps deliberately accepted**, because an undocumented gap gets
rediscovered as a crisis. The gaps named are the declined 2-step verification, the unshared
backup codes, App Check being off, no branch protection, and the public repository.

It is honest about the thing nobody can verify from a transcript: whether the backup
private key actually reached a shared location, and whether `BACKUP_PUBLIC_KEY` still holds
an older key. It says to check before trusting any backup, because a key mismatch looks
exactly like a successful backup.

**README.md** now opens with how to reach the live site — which URL, who signs in and who
does not, what to open on the TV, how referees claim a court — and points at HANDOVER.md.
CLAUDE.md's doc table lists it too.

## 2026-12-03 · The first backup run failed, and why it now uses a deploy key

The nightly backup fired for the first time at 14:00 IST and failed in eight seconds:

```
Check out the backup repository
##[error]Input required and not supplied: token
```

That is what an unset secret looks like in `actions/checkout` — it is handed the empty
string and refuses rather than cloning anonymously. `BACKUP_REPO_TOKEN` had never been
created. The run died at step 2 of 7, before `npm ci`, so it read nothing from production
and wrote nothing anywhere. `Smash-Chill/backup` is fine: private, created 25 November,
still empty.

Replaced the planned personal access token with a **deploy key** on the backup repository,
and renamed the secret to `BACKUP_REPO_SSH_KEY` to match. A PAT would have worked today
and then expired inside a year, failing with this same opaque message long after anyone
remembered creating it — which is precisely the kind of decay HANDOVER.md exists to
prevent. A deploy key never expires, belongs to the repository rather than to a person,
and can reach exactly one repository if it leaks.

Two things worth recording for whoever reads this next:

- The public half must be added **with write access ticked**. Unticked, the job clones
  happily and then fails on `git push` minutes later, which is a far more confusing
  failure than today's.
- `BACKUP_PUBLIC_KEY` may still hold the key pair that was replaced on 1 December. GitHub
  never shows a secret's value back, so this cannot be checked — only overwritten. Doing
  that is harmless if it was already right, and the alternative is backups encrypted to a
  key nobody holds, which looks like success and only surfaces at restore time. Overwrite
  it; do not try to verify it.

`docs/HANDOFF.md` was also sitting deleted in the working tree, uncommitted, with no
record of why. Restored from HEAD. Nothing was lost, but it is the one file whose absence
would not have been noticed.

P7.2 is annotated rather than unticked: the workflow is correct, the credential is
missing, and no backup of this platform exists yet.

## 2026-12-03 · Admin sign-in has never worked in production

Trying to sign in at `/admin` on the live site gives:

```
Sign-in did not complete. (auth/unauthorized-domain)
```

Firebase Auth only permits sign-in from domains on an allow-list. The default list is
`localhost`, `snc-prod-73911.firebaseapp.com` and `snc-prod-73911.web.app`. The site is
served by Cloudflare from `snc-web.smashandchill.workers.dev`, which is on none of them,
so `signInWithPopup` is rejected before Google is ever contacted. Fixed by adding the
hostname under Authentication > Settings > Authorized domains. No deploy involved.

The uncomfortable part is not the setting. It is that P6.1 was ticked, the unit tests
pass, the rules tests pass, `/check` is green, the deploy is green, and the entire admin
surface was unreachable the whole time. The emulators allow `localhost` and so does the
default list, so every environment anyone had actually exercised was one where this could
not fail.

That is now the third fault of the same shape in this project: App Check ticked in P6.5
with no App Check in the code, the deploy service account missing one of six permissions,
and now this. The common thread is that the repository is only half the system. The other
half lives in four consoles, nothing in CI can see it, and a green tick on a task that
spans both is worth exactly as much as whoever ticked it checked.

Practical consequence for the plan: P7.4, the venue dry run, is the only step that
exercises the real site on real hardware with a real sign-in, and it is still unticked. It
is not paperwork. It is the only test that could have caught any of these three.

Also recorded in OPERATIONS.md, under "Authorized domains, once (P0.4)", including that
any future custom domain needs the same treatment on the day it starts serving.

## 2026-12-03 · Twenty-nine dependency alerts, and what they were worth

Went through all 29 open Dependabot alerts. The jump from 12 earlier the same day was
almost entirely `node-tar`: fourteen new advisories landed at once.

Shape of it: 24 of the 29 were devDependency scope, and the five that GitHub labelled
runtime were `@grpc/grpc-js` and `websocket-driver`, both reached only through
`firebase`'s **Node** code paths, which the browser build does not take. Verified against
the actual built bundle rather than argued about — `faye-websocket`, `websocket-driver`,
`getAuthContext`, `createSsl`, `ServerCredentials`, `node-tar` and `cross-spawn` all
occur zero times in `apps/web/dist/assets/`. The twelve `grpc` hits are every one of them
`grpcFlowControlWindow`, a config key the browser SDK accepts and ignores; the transport
is WebChannel.

`npm audit fix` run twice, plus one `@grpc/grpc-js: ^1.14.7` override, took it from 23
npm-audit findings to 15, and from one critical and seven highs to one high.

The trap worth recording: `npm audit` proposed `firebase@9.14.0` and
`firebase-tools@13.11.2` as the fixes for the high-severity items. Both are **downgrades**
by several majors, offered only because nobody has filed an advisory against code that
old. Following that advice would have been a significant regression presented as
remediation. `npm audit fix --force` is always the wrong command in this repository.

Left five alone, on purpose: `tar` (high), `glob`, `minimatch`, `uuid` and
`@opentelemetry/core`, all transitives of `firebase-tools`. Clearing `tar` needs tar 8
against a `^7` pin, so it means forcing a major override on the archive library used by
the production deploy path, to defend against a malicious archive when the only archives
it unpacks are emulator binaries from Google's CDN over HTTPS. Not a good trade. It
belongs upstream.

The actual finding was not any advisory. It was that `.github/dependabot.yml` **did not
exist**: alerts were on, updates were off, so nothing converged and 29 accumulated with no
pull request ever raised. Twenty-nine unread alerts is how a repository teaches everyone
that the alert mail is noise, and the first advisory that does reach a player's phone will
arrive as number thirty. Added a grouped config — browser-reaching packages in their own
small group, the toolchain in one weekly pull request, majors never automatic.

Two things found along the way and fixed in passing:

- OPERATIONS.md still claimed branch protection on `main` was *impossible* on the free
  plan. That was true while the repository was private and stopped being true when it went
  public on 1 December. A security control documented as unavailable when it is merely
  switched off is worse than no note at all, because nobody re-checks it. P0.2.
- A Firebase emulator suite has been running on this machine since **27 November**, six
  days, holding ports 8080, 9000, 9099 and 4400. `npm run test:rules` therefore cannot
  start locally and has not been runnable here for six days. CI still runs it on every
  pull request, so nothing went unverified, but anyone trusting a local green has been
  trusting nothing. Left the processes alone rather than killing someone else's session.

## 2026-12-03 · The Dynamic Links warning is not ours

The Firebase console is warning that Firebase Dynamic Links is shutting down and will take
email link sign-in for mobile apps and Cordova OAuth for web apps with it, with the
deprecation window already closed. Assessed: it does not apply to this platform.

Email link sign-in is not used anywhere — no `sendSignInLinkToEmail`,
`signInWithEmailLink`, `isSignInWithEmailLink` or `actionCodeSettings` in the repository.
There is no Cordova, Capacitor or Ionic and no native app; this is a PWA. The entire auth
surface is `signInWithPopup` with `GoogleAuthProvider`, `signInAnonymously` and `signOut`.
The three `cordova` strings that do appear in the built bundle are SDK feature detection
(`window.cordova || window.phonegap || window.PhoneGap`, false in a browser), a
platform-name `switch`, and a telemetry flag.

The part worth remembering, because it is the thing that looks frightening: **web OAuth
never used Dynamic Links at all.** `signInWithPopup` and `signInWithRedirect` both complete
via `/__/auth/handler` on the project's `firebaseapp.com` auth domain. Dynamic Links only
ever carried the return trip into a native mobile app. Nothing about Google sign-in on the
web changes.

Recorded in OPERATIONS.md rather than just answered, because the banner will sit in that
console until the shutdown and the next person to read it will have the same fright. A
warning assessed once and written down costs nothing; the same warning assessed three
times by three people is how a project loses faith in its own documentation.

Worth pairing with it: confirm Authentication > Sign-in method lists only Google and
Anonymous, per SECURITY.md section 1. An enabled-but-unused provider is attack surface
bought for nothing, and it is the likeliest reason a project sees auth banners about
features it does not use.

## 2026-12-07 · The backup repository and the encryption key are gone (D-13 reversed)

Removed the nightly backup job, the `Smash-Chill/backup` repository, the RSA key pair, the
encryption code and three secrets. `npm run backup` now writes plain JSON and **never
reads** phone numbers, player private records, registrations, court PINs or referee
claims. D-13 is marked reversed with the original decision kept above the new one.

Why, because the reasoning generalises and the next person will be tempted to add
encryption back. The old design was correct on paper: CI held only a public key, so
stealing the Action's secrets could not reveal a phone number. In practice it created a
single unrecoverable dependency on one file on one laptop. The private half was never
shared despite P0.6 asking for six days; it could not be regenerated; and losing it would
have made every backup permanently unreadable. Worse, the failure was **silent** — a
mismatched key produces a backup that looks entirely successful and fails only on the day
someone needs a restore, which is the worst possible day to find out. There was no way to
check, either: GitHub never shows a secret's value back, so `BACKUP_PUBLIC_KEY` could not
be compared against the key in hand.

The question that settled it: what does the encryption protect, and what does losing it
cost? It protects phone numbers. Not backing them up costs one round of players retyping a
number they type anyway to enter an event. Against that, encryption bought a permanent,
silent, single-point risk of losing results, ratings and years of player history.

Not reading the data is strictly better than encrypting it. No key, no custody, no
handover step, and non-negotiable 8 holds by construction. `npm run restore:rehearse` now
asserts that `playerPrivate` and `playerPhones` come back **empty**, so the claim is a
test rather than a promise — add a private collection to the export by accident and the
rehearsal fails.

Found while verifying, by running the thing rather than reading it: `meta.json`'s `skipped`
list was being accumulated while walking the data, so an export taken before any
tournament existed reported two exclusions instead of seven and read like a complete
account of what was missing. It is now derived from the script's own exclusion rules. The
exclusions are a property of the script, not of whatever happened to be in the database
that morning.

Verified end to end against the emulators: export produced six top-level keys with zero
phone-like content in the file, and a restore round-tripped it and printed what the export
never contained. The full rehearsal could not run locally because an emulator suite has
been holding ports 8080 and 9000 since 27 November, now ten days.

What this costs, recorded in REQUIREMENTS.md rather than quietly dropped: FR-OPS-1 is
amended and **NFR-7 Recoverability is deliberately weakened**. Exports are manual, so
recoverability now depends on an owner remembering. Firestore on Spark has no automatic
backup and point-in-time recovery is a paid feature, so between exports there is no
recovery from data loss at all. It is in the tournament-day runbook before the first match
and after the last result, because a manual step that lives only in memory is a step that
eventually does not happen. **No export has ever been taken.**

## 2026-12-07 · Locking a draw was impossible, and nothing caught it

Reported from use: "Could not lock the draw. Nothing was created; check you are still
signed in and try again." It was not a sign-in problem and it was not intermittent. The
draw lock could never succeed, for anyone, since it was written.

`AdminDraw.lock()` created each group document with `version: 1`, one at a time, before
calling `lockDraw`. `lockDraw` then wrote the same documents again inside its batch with
`{ status: 'locked', version: 1 }, { merge: true }`. Because the document already existed,
Firestore evaluated that second write as an **update**, and the groups rule requires
`versionIncreasedByOne()`. It wanted 2 and got 1, the rule denied it, and the whole batch
rolled back.

Two things made it worse than a plain bug. The pre-batch writes had already committed, so
every attempt left draft groups and entries pointing at them behind — while the screen
said nothing had been created. And because the leftover groups then existed at version 1,
a naive fix would have failed on exactly the tournaments that had already hit the bug.

Fixed by writing the groups and the entries' `groupId` inside the same batch as the
matches, the category status and the audit entry, with each group created once in its
final locked state. `existingGroupVersions` is passed in so a group left behind by an
earlier failed lock is updated at version+1 rather than denied, which is what lets a
half-locked tournament recover. The error message is now accurate, and no longer suggests
checking the sign-in.

Why nothing caught it is the part worth keeping. Every layer was individually correct:
306 engine tests pass, the rules tests pass, `/check` is green, the deploy is green, the
rule is right and the write is plausible. The fault only exists in the **sequence** of two
writes, and nothing tested a sequence — the rules tests assert one write at a time, and
the engine tests never touch Firestore. Added `firebase/tests/firestore-draw-lock.test.ts`
which performs the real client sequence, pins the create-then-merge-at-same-version denial
so it cannot return, and asserts that a batch containing one denied write lands nothing at
all.

That makes three faults of this shape now, with App Check and the authorized domain, and
they share a cause: the things that broke were never exercised end to end. P7.4 is still
unticked. This one was found by an owner trying to run a draw, which is the cheapest
version of that discovery we are going to get.

## 2026-12-07 · A tournament could never be started, so nothing could ever be played

Asked for "a button to start the tournament irrespective of deadline time". Investigating
it turned up something larger: there was no way to start a tournament **at all**, and the
entire live path was therefore unreachable in production.

`AdminTournamentNew` creates a tournament as `registration`. Nothing in the application
ever moved it on; `draft`, `draw` and `running` were unreachable states. Meanwhile
`useRunningTournaments` — the only way the referee screen discovers anything — queries
`where('status', '==', 'running')`. So `options` was always empty, `chosen` was always
undefined, `courts` was always `[]`, and the court buttons render behind
`{courts.length > 0 && ...}`. No court could be selected, no claim could be made, no match
could be started, and no score could be written.

The message a referee saw was `'ref.claim.noTournaments'`: "No tournament is running right
now. Ask an admin to start one." It instructed them to ask an admin to do something no
admin could do.

It worked throughout development because `scripts/seed.mjs:174` writes `status: 'running'`
directly. The only code that ever produced a running tournament was the demo seed, and the
emulators were the only place anyone had claimed a court.

Added `startTournament` in `data/control.ts` and a Start button on each dashboard row that
is not already running or completed. It sets `status: 'running'` and pulls
`registrationClosesAt` in to now, bumps the version and writes an audit entry, all in one
batch. `tournamentStart` is a new audit action, deliberately distinct from `start`, which
means a referee starting a *match*.

Both fields move together on purpose. `Register.tsx` already hides the public form unless
the status is `registration`, so starting closes it on screen either way — but the rules
permit a create anywhere inside the window regardless of status, and the UI is not a
security boundary. Moving the deadline is what makes the rules agree with the screen, and
there is a rules test asserting a public create is refused afterwards. Players who miss it
are not stranded: the closed form already points at a walk-in, and entries have no time
gate, which is why walk-ins were never affected by any of this.

This is the fourth fault of the same shape, after App Check, the authorized domain and the
draw lock. All four passed every automated check. All four worked in development and had
never worked in production. The common thread is now unmistakable: the seed script and the
emulators construct states that the application itself cannot reach, so testing against
them proves the code can *read* a valid state, never that it can *create* one. P7.4 remains
the only task that would have caught any of them.

## 2026-12-08 · Hero weight: 282 KB a phone downloaded and never used

The new UI work is properly code split — `HeroThreeScene` is its own chunk and never
reaches `/ref`, `/tv` or `/admin`, so an event day is unaffected. Two things on the public
home page were worth fixing, and one is still open.

**Fixed: phones fetched the 3D scene and rendered nothing.** `HeroThreeScene` correctly
returns `null` below 768px, but that check lives *inside* the component, and `lazy()`
fetches a module the moment the component mounts. ClubHome mounted it unconditionally, so
a phone pulled 282 KB gzipped — more than the entire Firestore SDK at 239 KB — ran the
media query and drew nothing. The decision has to be made before the mount, so it moved
out into `useWideEnoughForHero` in ClubHome. Verified in the built output rather than
assumed: `min-width: 768px` now appears in the ClubHome chunk.

Worth generalising: a guard inside a lazily-loaded component saves the render, never the
download. If the point of the check is to avoid the bytes, it belongs at the call site.

**Fixed: 17 MB of duplicate images.** `assets/` at the repository root held ten PNGs
byte-identical to `apps/web/public/assets/`, referenced nowhere. Vite only publishes
`public/`, so these were never served. Deleted — though git keeps them in history, so the
clone stays heavy; the gain is that it stops here rather than growing.

**Fixed: dead code in HeroCarousel.** `import.meta.glob('../assets/*.png')` resolved to
`apps/web/src/assets`, which does not exist, so it always returned empty, the length check
always failed, and the hard-coded paths were always what ran. Removed rather than pointed
at a real directory: the images belong in `public/`, and globbing them through the bundler
would pull ten multi-megabyte PNGs into the build graph for nothing.

**Still open, and it is the big one: ~16 MB of PNGs on the club home page.** Ten images at
1–2.3 MB each. `loading="lazy"` is set on all but the first, which is right, but the
carousel autoplays every four seconds, so a visitor who stays pulls all ten inside about
forty seconds. Phase 5's acceptance is "fast on a mid-range phone on 4G", and this is the
page a spectator opens at the venue on metered mobile data.

Could not fix it here: no image tooling on the machine (`magick`, `cwebp` and `sharp` all
absent) and fetching one through `npx` was refused, correctly, since it downloads and runs
an arbitrary package. It needs one command from an owner — resize to about 1600px and
convert to WebP, which typically takes each file from ~1.5 MB to 100–200 KB, so roughly
16 MB becomes under 2 MB with no visible difference on a phone. The `.png` references in
`HeroCarousel.tsx` change to `.webp` at the same time.

## 2026-12-08 — Correction: the deleted `assets/` folder was not all duplicate

The entry above says the root `assets/` folder held ten PNGs identical to
`apps/web/public/assets/`. It held **eleven** files. The eleventh, `Logo.jpeg` (134 KB),
had no copy anywhere else and was deleted along with the rest. Caught when asked where the
folder had gone, by listing the deleted tree against `public/assets` instead of assuming.
Restored to `apps/web/public/assets/Logo.jpeg`; nothing references it yet (the favicon and
PWA icon are `/icon.svg`). Lesson: "byte-identical" was checked on the files that matched,
not on the folder as a whole. Compare the sets, not just the matches.

**Dependabot, re-checked against the live list rather than remembered.** 23 open alerts,
not the 5 recorded earlier: 17 high. They are all `scope: development`, all in
`package-lock.json`, and all one chain: `firebase-tools@15.38.0` pulls `tar@7.5.24`
(fixed in 8.0.0, so a major bump), plus `glob`, `minimatch` and `uuid` transitives. The
count is high because each `tar` advisory is its own alert. The earlier "5" was wrong or
stale. Not in the browser bundle (checked: no tar in `apps/web/dist`). Left alone:
forcing `tar@8` under `firebase-tools` via `overrides` could break the deploy tool, and a
broken deploy is worse than an unreachable dev-only advisory. Revisit when `firebase-tools`
ships a release that depends on `tar@8`.

## 2026-12-09 — Edit a tournament's setup, and delete one that never started

Asked "can the admin delete the tour or edit the setup?". Answer was no to both: the rules
allowed it, no screen did. Both are built now (`/admin/t/:id/edit`, a "Setup" link per row).

**Edit.** Name, date, venue, registration window, sides, footer messages. A transaction with
a version check and an audit entry (`tournamentEdit`); the rules do not version-check this
document, so the check lives in `editTournament`. **Not editable: slug** (printed links and
QR codes use it) **and courts** (PINs, claims and every scheduled match are keyed by court
ID). The screen says so rather than hiding the fields. There is still only one `date`; the
data model has no end date and adding one is a schema change nobody has asked for.

**Delete.** Owner-only in the UI, typed-name confirmation, refused for `running` and
`completed`. Firestore does not delete subcollections with their parent, so
`deleteTournament` removes categories, registrations, entries, groups, matches, courtSecrets
and courtClaims first (400 per batch), then the Realtime Database nodes per court, then the
tournament and its `tournamentDelete` audit entry in one batch. Tournament last on purpose:
an interrupted delete leaves a tournament that still opens and can be deleted again, whereas
the other order leaves orphans with no parent to retry from.

**Two things deliberately survive:** the `auditLog` subcollection (append-only; no client can
delete it, so the record that it existed and who deleted it stays) and all players.

**Said honestly:** the rules let an *admin* delete a non-completed tournament, not only an
owner. "Owner only" is the UI. Tightening the rule is a one-line change but a rules change,
so it was not done unasked. Likewise `deleteTournament` refuses `running` itself because the
rules would let an owner delete one.

**Verified locally:** typecheck, lint, 306 + 5 tests, build. **Not run locally:** the new rules
tests. They share project `demo-snc` with a long-running local emulator and
`clearFirestore()` would wipe its data; CI runs them. The one assertion worth watching is
"tournament and its audit entry in one batch", which relies on `get()` seeing pre-batch state.
**Not verified at all:** the two screens in a browser against a real project. P7.4 again.

`DATA_MODEL.md` listed the audit actions without `tournamentStart`; corrected along with the
two new ones.

## 2026-12-10 — Mobile UI pass: scroll, stuck hover, tournament buttons, fixtures filters

Reported: opening a tournament landed the next page scrolled wrong, buttons looked wrong on
hover, and the Fixtures and Register buttons needed work.

**Scroll (reproduced before fixing).** Nothing in the router reset scroll. At 390px, tapping a
tournament from a home page scrolled to 1118px opened a 1010px-tall page at scrollY 166, its
bottom edge, title off screen. That is the report. `ScrollToTop` now starts every new page at
the top. Two things it must not do, both found by testing rather than reading:
- **Not reset on a filter tap.** Fixtures filters are `replace` navigations that change only
  the query string. My first version keyed on `location.key`, which changes on every
  navigation, and threw the reader to the top on every filter tap. Caught only because the
  clamped-by-height explanation did not fit the numbers (scroll 600 with 924 available came
  back 0). The fix compares the *path*.
- **Back must return to where you were.** The browser restores before the lazy page and its
  data have rendered and clamps; Back landed at 166, not 1118. Positions are remembered per
  history entry and restored once the page is tall enough (stops if the person scrolls).
  A fractional `scrollY` (1118.4) against an integer `scrollHeight` (1118) made the "tall
  enough" test fail until a 4s timeout; fixed with 2px of slack.

**Hover.** `index.css` had raw `:hover` rules scaling every button, link and card by 1.02,
unguarded. On a phone `:hover` sticks after a tap, so pressed buttons stayed enlarged and
cards kept their glow, and a full-width card scaled 1.02 grows past the screen edge. All of
them now sit inside `@media (hover: hover) and (pointer: fine)`, cards lift instead of scale,
and `:active` gives a finger real pressed feedback. Verified from the loaded stylesheet: 36
`:hover` rules, 36 guarded (Tailwind's own utilities already were).

**Tournament page.** Register and Fixtures were two small underlined links *below the
standings*. Now two large buttons directly under the title: Register (primary while entries
are open) and All fixtures. Register stays visible whenever the tournament is in its
registration stage, even outside the window, because the form explains itself.

**Fixtures.** Filter chips use the shared `Chips` kit with a live-match count; the selects are
full width on a phone and 16px (below 16px, iOS zooms the page on focus).

**Register.** Scrolls to the confirmation on success (the form is long, so the short
confirmation appeared scrolled past); name and phone fields now get the right mobile
keyboard and autofill.

**Verified:** in a real browser against the local emulator, in a 390px frame, before and after.
Lint, typecheck, 306 + 5 tests, build. **Not verified:** a real touch device (a mouse cannot
produce sticky hover, so that claim rests on the stylesheet audit and on how browsers define
`hover: hover`, not on watching it happen); Safari; the referee and TV screens, untouched.

**Left behind, on purpose:** the local emulator holds the demo seed data from this testing
(three tournaments) and a dev server may still be running on port 5199. I tried to reset and
stop them; the harness declined, so they are the owner's to clear: `npm run reset` and close
that terminal.

## 2026-12-10 — UI redesign: light minimal theme everywhere, dark TV board that fits one screen

Asked: the board is a mess; make it work on laptop, phone and TV; fix UI bugs; professional
and minimal. **Not merged, not deployed: the owner said to wait for their go-ahead.**

**Owner's choices (asked, answered):** light minimal cards for public, referee and admin;
dark TV board. Recorded in UI_SPEC.md.

**TV board, rewritten.** Was 1314px tall on a 1080px TV (and on a 768px laptop), so the last
group was cut off and nobody can scroll a TV; white page with dark cards (glare); five
cramped tables; a 3+1 court layout on a laptop. Now: dark, exactly one screen on anything
wide and landscape, courts in one row, group tables three at a time paging every 12s, Up
next rail beside them; a normal scrolling page on a phone. Scores are sized in container
query units of their own card, so one court or six fill their space at any resolution.
Checked at 1366x768, 1920x1080, 3840x2160 (1x) and 390x844, plus single-court mode.
Bugs met on the way, all found by looking rather than reading:
- the shared standings table set its own font size, so the board's larger size never
  reached it; it now has a `compact` mode that inherits and keeps one line per row;
- choosing how many Up next items fit from the screen height was a guess that cut items
  in half; they are now hidden by measurement. My first measurement used `offsetTop`,
  which is relative to the nearest positioned ancestor, and hid every item;
- four tables per page squeezed every name at every resolution, because text scales with
  height; three per page everywhere;
- font sizes capped in rem stopped growing on a 1x-scaled 4K screen; now uncapped;
- at 0-0 both sides were dimmed (neither "leading"); level now shows both bright.

**Theme.** One block in index.css recolours cards on every `.tournament-board` page to white
with a hairline outline drawn as a box-shadow. Not a border: these rules are outside
Tailwind's layers and would beat every border utility on the element. The hero and the
carousel opt back into dark with `.hero-dark`. Player profile, not-found, QR sheet and the
whole admin area (one class on AdminLayout's `<main>`) were still on the original dark lime
theme and now match.

**Other fixes:** tournament page is two columns on a laptop and links the TV board and each
knockout bracket (the bracket was reachable from nowhere); the third-place match was listed
under "Final" as a second final and now has its own column; "Happening now" no longer sits
half-width beside empty space; the carousel caption no longer sits under its page dots on a
phone; fixtures show the winner dark and the loser grey (red numbers read as a loss on
white); monospace digits replaced with Inter tabular numbers; referee score larger; the
admin nav no longer shows a system scrollbar inside the red header.

**Verified:** every route (24, admin included, signed in through the Auth emulator) at 360px
with no horizontal overflow; screenshots of each area at phone and laptop sizes; lint,
typecheck, 306 + 5 tests, build. **Not verified:** a real TV browser, a real phone, Safari.

**Left in the local emulator** (my test data, harmless, cleared by `npm run reset`): demo seed,
two fake live scores on courts 2 and 3, a test referee claim on court 1 with match M15
started. The Vite dev server on port 5199 may still be running.

## 2026-12-10 — Landing page: what to do next, above the fold

Asked: "the front landing page can be still better". **Not merged, not deployed.**

What was wrong: the dark banner plus a full-width photo carousel filled the first screen on a
laptop and nearly two on a phone, so whether anything was live, what was next and how to
enter all sat below the fold. An open tournament showed only a small "Entries open" tag,
with no button. One long column on a laptop. Raw dates ("2026-12-22"). The description began
with an emoji.

Now: the hero carries the next step as its main button (Watch live and the board, or
Register, or See tournaments), with the tournament named on a line above so the buttons
stay short. On a laptop the photos sit beside the hero and the body is two columns
(tournaments, club notices). On a phone the photos move below the tournaments.
Upcoming tournaments are cards with written-out dates, venue, entry deadline and a Register
button. `i18n/dates.ts` builds the date from its parts, because `new Date("2026-12-22")` is
UTC midnight and shows the day before west of Greenwich.

Two things found by looking: the 3D shuttlecock, sized for the old wider hero, was drawn on
top of the club name (now confined to the empty lower right); and the hero's secondary
button rendered white on the dark card, because the light card theme also matched that
button's class (the hero's dark override now covers it).

Not done: a unit test for `formatEventDate`. The web app has no test runner, and adding one
was out of scope; the test file was written and removed rather than left unrun.

## 2026-12-11 — Referee picks any match, no rest rule, TV timer, white TV board

Asked, after trying a 6-team, 2-group, 4-court event: the referee should be able to start
any match on their court; the tournament should default to 2 courts; the TV page needs a
timer; remove the rest-time logic; UI: fixture cards with a black touch, TV board white with
black cards, carousel straight under the hero card, "Every rally matters" overlapping the
header. **Not merged, not deployed** (on PR #12's branch).

**The bug that prompted the rest removal:** the rest check measured "slots" from the
*planned* queue order. Courts 1 and 2 finished their later matches first, so a team that had
already played planned slot 4 or 5 was compared with slot 2 or 3 on court 3 or 4 and the
screen said "need 4 more slots of rest", with no way to start. Courts finishing out of order
is normal, so the rule was removed rather than patched: `minRestSlots` is gone from the
stage type, the queue builder, `matchPlayability`, the seeds, the templates and the docs
(`validateRest` deleted). Existing tournaments that still carry the field are unaffected;
it is simply ignored. A match is now refused only for an unresolved slot or a team already
on another court.

- **Referee:** `listPlayability` (engine) returns every scheduled match on the court; the
  screen shows the suggested next one, then "Start a different match" with a Start button on
  each playable one and the reason on the rest. A non-suggested start asks for confirmation.
- **Courts:** the new-tournament form defaults to 2 (was 4).
- **TV:** each live court card shows m:ss since the match started (server start stamp,
  hidden until stamped). The header clock was already there. The board is now a white page
  with black cards: `.tv-board` carries light tokens, `.tv-court` and `.tv-panel`
  re-scope the dark ones.
- **Fixtures:** black header band on each match card, grey footer, firmer outline.
- **Home:** carousel directly under the hero at every width (laptop 21:9). The caption
  overlapped the sticky header because the carousel's and hero's z-20/z-30 layers shared the
  page's stacking context with the header (z-20); both now `isolate`.

**Verified:** lint, typecheck, 305 + 5 tests, TV board / home / fixtures / referee screens
in Chrome at 1366, and no horizontal overflow at 390 on six routes. **Not verified:** the
Start button on a non-suggested match (the seed's matches were all blocked by a pair already
on court 1); a real TV; Safari.

**Still open, not done:** a best runner-up is counted by the format screen but the bracket
built at draw lock only seeds group winners and runners by `perGroup`, so a "2 per group + 1
best runner-up" format drops the extra place (`drawLock.ts`, the qualifiers loop).

## 2026-12-12 — TV board: banner, court colours, timer removed

Asked: remove the per-match timer from the TV cards; a better red banner at the top; give
each court card its own identity; colour the Up next entries to match their court.
**Uncommitted in the working tree for review, not merged or deployed** (production has the
previous TV board, which included the timer).

- Timer: `MatchTimer` and `startedAt` removed from `TvBoard.tsx`.
- Banner: `.tv-banner` in `index.css`. The header clock stays; matches-done gets a bar.
- Court colours: `COURT_COLORS` in `TvBoard.tsx` by position in `tournament.courts`,
  carried as `--court` on the card (chip, top edge, live glow). Up next uses the same colour.
- Checked in Chrome at 1366x768 with the seeded four courts. Not checked on a real TV, and
  not with more than four courts (colours wrap after eight).

## 2026-12-14 — Court PINs did not work until rotated

Asked: a new tournament's court PINs are refused ("wrong PIN") until the PIN is rotated.

**Cause.** A PIN lives in two places: Firestore `courtSecrets` (what the control page
shows) and the Realtime Database `secrets` (what the claim and live-score rules check). The
new-tournament wizard wrote Firestore only; `rotatePin` writes both, which is why rotating
"fixed" it. `scripts/seed.mjs` writes both, which is why it never showed in development.

**Fix.** The wizard now writes both. And `syncCourtPins` (`data/control.ts`) runs when an
admin opens the control page and copies any missing or different Firestore PIN into the
Realtime Database, so tournaments created before this fix are repaired by opening their
control page once, with no rotation needed. It writes only when the two differ.

**Verified** against the emulator: removed court 4's Realtime Database PIN, a referee claim
with the displayed PIN came back "wrongPin"; opening the control page restored it; the same
claim then succeeded. (A first attempt appeared to succeed only because the browser was still
signed in as an admin from earlier, which the rules allow; it was signed out and repeated.)
Not covered by an automated test: the web app has no test runner and the rules were unchanged.

**Note for existing production tournaments:** open each one's control page once as an admin
before the event.

## 2026-12-15 — Knockout never filled in after the groups were finalized

Asked: "after the knockouts I finalized the groups, how do I start the next round, when will
the seed get updated". (Runner-up count was 0, so my earlier guess about the runner-up bug
was wrong for this tournament; that gap in `drawLock.ts` still exists for formats that use it.)

**Three causes, all in how screens turn stored documents into "who plays whom":**
1. **No screen gave the resolver the seed order.** `usePublicTournament`,
   `useTournamentLive` and the control page each called `resolveMatches` without
   `seedOrderByStage`, so a slot pointing at "Seed 3" (the default, standard seeding) stayed
   pending for ever, with every group finalized.
2. **Stages were identified by stage ID alone.** Every category's stages share the ids
   "groups" and "ko", so one category's knockout waited for *every* category's groups to be
   finalized, and one category's seed list overwrote another's in the map. With more than one
   category (the normal case) this alone blocks the knockout.
3. **"Group A, 1st" resolved from the draw order** unless an admin had recorded a tie decision,
   so crossover seeding put the wrong team in whenever nobody was tied.

**Fix.** `deriveTournamentState` (engine, `tournamentState.ts`) computes tables, seed lists
and resolutions once, per category; all three screens use it. `stageKey(categoryId, stageId)`
keys the seed map and the "is the stage finalized" test, and the resolver takes the category
from the match. Slots already stored in Firestore need no migration: the category comes from
the match, not the slot. Seed-list consumers (group page, home, TV) use `stageKey` too.

**Verified.** 6 new engine tests (two groups of three into four seeds; seeds pending while one
group is open; crossover from the table not the draw; two categories with the same stage ids
neither blocking nor overwriting each other). In the emulator: two temporary semi-finals on
Seed 1 v 4 and 2 v 3 showed "Seed N" with a group still in draft and real names, correctly
ordered, the moment the last group was finalized, while the other category's groups were
still open; then removed. **Not verified:** a real multi-category draw end to end, or the TV
and referee queue against a resolved knockout (the referee page loads and shows the queue).

**Existing tournaments:** nothing to migrate or redraw; the fix is in how screens read the data.

## 2026-12-15 — In-app dialogs replace the browser's confirm, alert and prompt

Asked: change the default alert messages into something nicer, if not complex.

`components/Dialogs.tsx`: a `DialogProvider` (mounted in `App.tsx` inside the i18n provider) and
`useDialogs()` returning promise-based `confirm`, `alert` and `prompt`. One native `<dialog>`, so no
dependency and no focus-trap code. Twelve call sites converted (announcements, close, control
page rotate / finalize / correct / action-failed, dashboard start, draw lock, entries fee,
players delete / merge, templates delete, referee "start a different match"); none of
`window.confirm|alert|prompt` remain in `apps/web/src`. Styles are in `index.css` (`.snc-dialog`).
Self-contained colours, so it looks the same on admin, referee and TV screens.

**Verified** in Chrome: rotate-PIN confirm opens with the right title, message and red button,
Escape closes it and no PIN changes; the correct-result text dialog opens with its default
value selected. **Not verified:** the other ten sites individually (same component, same call
shape; typecheck and lint pass), the "alert" variant on screen, and a screen reader.

## 2026-12-15 — Match type shown on fixtures and the TV board

Asked: show on the TV view and the fixtures page what type of match each is (knockout, QF, SF,
final), in a unique way. **Uncommitted; not merged or deployed.**

`data/matchKind.ts` (kind from `groupId` and `roundName`), `components/MatchKindTag.tsx` (one pill look
per kind; final is gold with a trophy and glow), a gold ring on the final's fixture card
(`.fixture-final`), the pill on each live TV court card and on every Up next entry (group matches included).
New strings `kind.*`. No data change: round names already existed.

**Verified** in Chrome with temporary R16, QF, SF, 3rd-place and Final matches (removed
afterwards): all five looks on the fixtures page, SF and Final on live TV cards. **Not verified:**
a real bracket; round names other than those the draw writes ("Round of 32" falls under Knockout).

## 2026-12-15 — Drawn knockout bracket, and the champions on the TV board

Asked: after the finals show the bracket on the live board instead of the idle courts, with a
showcase for the winners; and make the bracket page look like a real bracket with lines.
**Uncommitted; not merged or deployed.**

- `packages/engine/src/bracketLayout.ts` (+ 8 tests, built from the engine's own
  `buildBracket` output: 8 teams, 6 teams with byes, 4 teams without a third-place match).
  Vertical positions follow the winnerOf links, not match numbers: the draw numbers matches 1..n
  per round and skips bye matches, so a round's index says nothing about where it sits.
- `data/bracketView.ts` (model: sides, winners, live points, champion), `components/BracketView.tsx`
  (cards + one SVG of connectors; `fit` scales to its box for the TV, otherwise scrolls),
  `components/ChampionShowcase.tsx` (`stage` for the TV, `banner` for the page), styles in `index.css`.
- `Bracket.tsx` rewritten on those. `TvBoard.tsx`: when every category with a knockout has a
  champion and no court is live, the courts/groups/Up next are replaced by the rotating showcase
  and bracket.
- Found while checking: the page's own card rule (`.tournament-board .bg-surface-2`) overrode the
  gold and red rings; the bracket ring selectors now outrank it.

**Verified** in Chrome with an 8-team bracket I put in the emulator (quarter-finals done, one
semi-final live, then everything finished): the page at laptop width in both states, the TV
champion showcase and bracket phases, the page and TV at 390px with no horizontal overflow of
the page. **Not verified:** a real draw's data, several categories finishing at different
times, a real TV, Safari. The emulator still holds that demo bracket (matches `demo-ko-*` and the
live scores on courts 1 to 3); `npm run reset` clears it.

**Correction, same day:** the first version replaced the whole TV board (courts, groups, Up next)
with a rotating showcase. That was wrong: the owner wants the board as normal. Now only the idle
court cards are replaced, by the champion showcase and the bracket side by side; live courts
keep their cards and points, the group tables and Up next stay. The third-place match now sits
just under the final instead of below the whole tree, which saves a row of height.

**Second correction, same day:** after the finals the courts (live ones too) and Up next are removed
as well; the board is the champion showcase and the bracket on top, the group tables below.

## 2026-12-17 — Doomsday Showdown 5.0 format (opt-in, other formats untouched)

Asked: the organisers' format as a separate dropdown option. Round 1: 16 teams in 4 round-robin
groups, top 3 go on. Round 2: 12 teams redrawn into 3 round-robin groups, top 2 go on. Then QF
1 v 6, 2 v 5, 3 v 4, semi-finals with the best losing team, and a final; every match one game to
21. The Round 2 table in the brief always put A1 and D1 together; the ask was a seeded draw
instead. **Uncommitted; not merged or deployed.**

- **Selection:** a third ready-made template, "Doomsday Showdown 5.0" (`data/templates.ts`). On
  the Templates page the existing button now says "Add the ready-made templates" and adds only
  missing ones, so a club that already has the first two just gets the new one. It then shows in
  the new-tournament dropdown like any template.
- **Two optional fields, nothing else in the stage model changed:** `redrawFrom` on a groups stage
  (a group round drawn again from an earlier stage) and `bestLoser` on a knockout stage. Both
  absent everywhere else. Template validation checks them.
- **Engine** (`doomsday.ts`): `proposeRoundTwoGroups` (seeded; each Round 2 group holds four
  different Round 1 groups; the seed decides which two winners share a group and where) and
  `buildDoomsdayKnockout`. New slot reference `bestLoserOf` in the resolver (smallest losing
  margin across the three QFs, tie to the higher Round 2 finisher, walkover counts as widest).
  `deriveTournamentState` now passes game scores to the resolver for this.
- **First draw lock** (`drawLock.ts`) skips the knockout when the category has a `redrawFrom` stage
  and ignores that stage when picking the Round 1 stage; Round 1 groups are named A, B, C, D.
- **Round 2 draw:** `routes/admin/Round2Draw.tsx` on the draw screen. Waits until every Round 1
  group is finalized, shows the seeded proposal with where each team came from, re-roll changes the
  seed, and Lock writes in one batch (`data/round2Lock.ts`): 3 groups, 18 fixtures, the QFs, SFs and
  final with slot references, rules snapshots, court queues and an audit entry.

**Decisions:** one game to 21 with no deuce (`winBy2` off), so a match stays near ten minutes and
the margin is clean. Best-loser margin is the QF score only. The best loser can be the loser of QF1,
which would make SF1 a rematch; the brief allows it and I did not special-case it.

**Verified:** 334 engine tests (new: Round 2 properties over 200 seeds, bracket shape, best loser
cases, the whole Round 2 → QF → SF path through `deriveTournamentState`, template validation),
typecheck, lint, production build. **Not verified:** the draw screen and the lock against the
emulator (no Firebase CLI or Java on this machine), so the Round 2 draw, its batch write, the
queues and the TV board with this format have not been run end to end. Do that before an event.
The format editor (`/admin/t/:id/format`) is not aware of the Round 2 stage: saving a Doomsday
category from it (possible only before the first draw lock) may drop that stage, so leave the
format alone after choosing the template.

