# Architecture

## 1. Overview

One React web app serves every screen and talks directly to Firebase. There is no
backend server. Shared logic (scoring, draws, standings, bracket resolution) lives in
the engine package and runs in each browser. Security rules enforce permissions.

| Layer | Component | Role |
|---|---|---|
| Users | Owners and admins | Google sign-in. Set up tournaments, verify players, lock draws, correct results. |
| Users | Referees | Court + PIN + name. Score matches, declare results and walkovers. |
| Users | Players | Registration form. No login. |
| Users | Spectators and TVs | Public link, QR code or kiosk screen. No login. |
| App | One React app on Cloudflare | All routes. Installable PWA. Free hosting. |
| Data | Firebase Auth | Google sign-in for admins, anonymous sign-in for referee devices. |
| Data | Realtime Database | Live scores per court, court claims, court PIN secrets, admin mirror. |
| Data | Cloud Firestore | Players, templates, tournaments, categories, registrations, entries, groups, matches, audit log. |
| Ops | GitHub Actions | CI, deploy, daily encrypted backup to a private repository. |

## 2. Three speeds of data

| Speed | Examples | Store | Why |
|---|---|---|---|
| Rarely changes | Tournament setup, categories, entries, groups, players, templates | Firestore | Rich queries, offline cache, few reads. |
| Changes per match | Match start, result, lock, version | Firestore | About two writes per match. Listeners stay cheap. |
| Changes per rally | Current score of a court | Realtime Database | Firestore bills one read per update per viewer; RTDB bills bandwidth only, so viewers do not drain the daily quota. |

## 3. Derived data (never stored)

These are computed by every screen from stored results, using the engine, so they can
never drift out of sync:

- Group standings and qualifier marks.
- Who fills each knockout slot (slot references resolved from results).
- Whether a match is playable now (both slots resolved, no entry already on court,
  rest satisfied).
- Up next lists and court queues in display order.

Player stats and ratings are the exception: they are calculated once when a tournament
is closed and stored on the player record, because they span many tournaments.

## 4. Routes

| Audience | Route | Purpose |
|---|---|---|
| Public | / | Club home: current, upcoming and recent tournaments |
| Public | /t/:tid | Tournament home: live now, up next, standings |
| Public | /t/:tid/register | Registration form |
| Public | /t/:tid/fixtures | Schedule and results, filters for live, upcoming, results |
| Public | /t/:tid/standings/:gid | One group table |
| Public | /t/:tid/bracket/:cid | Knockout bracket for one category |
| Public | /t/:tid/qr | Printable QR sheet (public and per-court referee codes) |
| Public | /players/:pid | Player profile (hidden if the player opted out) |
| TV | /tv/:tid | Board for big screens; optional single-court mode |
| Referee | /ref | Choose tournament and court, enter PIN and name |
| Referee | /ref/:tid/:courtId | Court queue and scoring screen |
| Admin | /admin | Dashboard |
| Admin | /admin/team | Owners only: add and remove admins |
| Admin | /admin/templates | Formats: create, edit, duplicate, import, export |
| Admin | /admin/players | Player database, merge, opt-out, delete private data |
| Admin | /admin/t/new | Tournament setup wizard |
| Admin | /admin/t/:tid/entries | Registration review, pairing, fees, walk-ins |
| Admin | /admin/t/:tid/draw | Group proposal, balance report, lock |
| Admin | /admin/t/:tid/control | Courts, PINs, queues, locks, conflicts, corrections, group finalization |
| Admin | /admin/t/:tid/close | Close tournament, update stats and ratings |
| Admin | /admin/export | JSON export |

## 5. Main flows

### 5.1 Tournament lifecycle
1. Admin creates a tournament from a template, adjusts categories and stages, sets
   registration times. Status moves from draft to registration.
2. Players register. Each submission is pending.
3. Admins review: approve, reject, waitlist, pair, mark paid, link to existing players.
   Approved submissions become entries.
4. Registration closes. For each category, the engine proposes groups from ratings.
   An admin adjusts, re-rolls if needed, and locks.
5. Locking creates every match in the category: league matches with fixed entries,
   knockout matches with slot references. Scoring rules are copied into each match.
   Court queues are built. Status moves to running.
6. Referees play their court queues. Results flow to every screen.
7. When a group's matches are all done, an admin finalizes it (resolving any remaining
   tie). Knockout slots that reference that group then resolve.
8. Knockout matches become playable as their slot references resolve.
9. After the finals, an admin closes the tournament. Stats and ratings update, the
   tournament becomes read-only, and the next backup includes it.

### 5.2 Referee claim
1. The referee opens /ref (or scans the court QR). The app signs in anonymously; the
   referee never sees this.
2. The referee picks the court, enters the PIN and types their name.
3. The app writes a claim (device ID, PIN, name, time) to the court's claim record in
   both Realtime Database and Firestore. Rules accept it only if the PIN matches the
   court's current secret. The claim must be made while online.
4. The newest valid claim replaces the old one. The old device loses access to the claim
   and shows "Court taken over".
5. Rotating a court's PIN invalidates every claim made with the old PIN.

### 5.3 Point
1. Referee taps. The engine returns the new match state (or game end, or match end).
2. The app saves the state on the phone first, then writes the court's live record in
   Realtime Database with the absolute score, completed games and game number.
3. TVs and public pages listening to the tournament's live records re-render that court.
4. Offline: steps 1 and 2 still happen on the phone; the live write is sent on
   reconnect. A reload while offline restores the saved state.

### 5.4 Start and finish
1. "Next match" shows the first playable match in the court's queue. The referee taps
   Start: the match status becomes live, the resolved entries are recorded on the match
   as the entries that actually played, and the version number increases by one.
2. Finish (or walkover, or retired with a reason): one Firestore batch writes the result,
   the compressed point history, the referee name, a version increase and an audit
   entry. Then the live record is set to done.
3. Every screen recomputes standings, qualification, slot resolution and up next.

### 5.5 Correction and conflict
1. An admin corrects a result or locks a match. The version number increases.
2. Any queued referee write with the old version is rejected by the rules. The referee
   sees a conflict banner and their local copy is kept for the admin to review.
3. If the correction changes who should have played a later match that has already
   started or finished, the resolver flags it and the control page shows a conflict
   for an admin to resolve.

### 5.6 Admin management
1. Owners are hard-coded in both rules files. Changing them needs a reviewed pull
   request and a deploy.
2. Owners add or remove admins on the Team page. The app writes the change to the
   Firestore admins list and the Realtime Database mirror, with an audit entry.
3. Admin edits to matches and draws use a version check, so two admins cannot silently
   overwrite each other.

## 6. Environments

| Project | Purpose | Deployed by |
|---|---|---|
| Emulators | Day-to-day development and all rules tests | Developers locally |
| snc-dev | Shared testing and the venue dry run | CI on merge to a dev branch, or manually |
| snc-prod | Real tournaments | CI on merge to main only |

The Firebase web configuration is public by design. Security comes from the rules.

The real project IDs (snc-dev-aa140 and snc-prod-73911) and the database regions are
recorded in `OPERATIONS.md` section 1.

## 7. Free-tier limits that shape the design (checked November 2026)

| Service | Limit | Design response |
|---|---|---|
| Firestore | 50,000 reads, 20,000 writes per day; resets around midnight US Pacific (about 1:30 PM IST in winter, 12:30 PM IST during US daylight saving) | Live points kept out of Firestore; persistent cache; listeners scoped to one tournament. |
| Realtime Database | 100 simultaneous connections; 1 GB stored; 10 GB downloaded per month | Results-only fallback for public pages above the cap; TVs and referees connect first. |
| Firebase Hosting | About 360 MB per day | Not used; Cloudflare hosts the app. |
| Auth | SMS sign-in is not free | Not used; Google and anonymous only. |
| Cloud Functions, Cloud Storage, managed export | Need the Blaze plan | Not used; logic in clients, backups via GitHub Actions. |

Recheck these on the Firebase pricing page before each season.
