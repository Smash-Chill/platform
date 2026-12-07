# Requirements

Each requirement has an ID used in `PLAN.md`, tests and commit messages.
"Must" is required for v1. "Should" is v1 if time allows. "Later" is out of v1.

## 1. Users and access

| ID | Requirement | Priority |
|---|---|---|
| FR-ACC-1 | Two owners: the club Gmail and one committee member. Owners can do everything admins can, and manage the admin list. | Must |
| FR-ACC-2 | Any number of admins, each signing in with their own Google account. Owners add and remove admins from an in-app Team page. Removal takes effect on the admin's next action. | Must |
| FR-ACC-3 | Referees have no account. They open the referee page, choose a court, enter that court's PIN and type their name. | Must |
| FR-ACC-4 | Players and spectators never log in. They use public links and the registration form. | Must |
| FR-ACC-5 | Only one device can score a court at a time. A new valid claim takes over the court, and the previous device shows "Court taken over". | Must |
| FR-ACC-6 | Each court has its own 6-digit PIN. Admins can rotate a court's PIN at any time, which immediately revokes every device using the old PIN. | Must |
| FR-ACC-7 | Each court has a QR code that opens the referee page with the tournament and court preselected (the PIN is still required). | Must |
| FR-ACC-8 | Event helper role scoped to one tournament (walkovers and court reassignment only). | Later |

## 2. Tournament setup

| ID | Requirement | Priority |
|---|---|---|
| FR-SET-1 | Admin creates a tournament with name, date, venue, courts, sides (for example CSK and Smash and Chill) and registration open and close times. | Must |
| FR-SET-2 | A tournament has one or more categories. Each category is singles or doubles, with a gender rule (open, men, women, mixed), optional level rule and optional entry cap. | Must |
| FR-SET-3 | Each category has an ordered list of stages. Stage types: league (round robin), groups (several round robins), knockout. Any number of stages. | Must |
| FR-SET-4 | Each stage has its own scoring rules: points to win, best of 1, 3 or 5, deuce on or off, golden point score, change ends score. | Must |
| FR-SET-5 | Each league or groups stage has: matches per entry (full or a number), draw method, draw constraints, qualification rule, ordered tie-breaks, walkover scoring. | Must |
| FR-SET-6 | Each knockout stage has: seeding method, third-place match on or off. | Must |
| FR-SET-7 | Each stage has minimum rest between an entry's matches and a no-show time after which a walkover can be declared. | Must |
| FR-SET-8 | Formats can be saved as templates, duplicated, edited, and exported or imported as a JSON file. | Must |
| FR-SET-9 | Default template follows the BWF standard: 21 points, best of 3, deuce on, golden point at 29-all, change ends at 11 in the decider. A quick club template (15 points, best of 1, deuce off) is also provided. | Must |
| FR-SET-10 | Editing a template never changes matches already created. | Must |

## 3. Registration and players

| ID | Requirement | Priority |
|---|---|---|
| FR-REG-1 | Public registration form per tournament, open only between the open and close times. | Must |
| FR-REG-2 | Singles: one player. Doubles: both players in one submission, or one player with "I need a partner". | Must |
| FR-REG-3 | Form fields: name, mobile number, gender, level, side, optional note, consent checkbox with a short privacy notice. | Must |
| FR-REG-4 | Submissions are pending until an admin reviews them. | Must |
| FR-REG-5 | Admin can approve, reject, waitlist, edit, pair "needs partner" players, and mark fee paid with a reference. | Must |
| FR-REG-6 | On review, the system shows whether each mobile number matches an existing player. Admin confirms the link or creates a new player. | Must |
| FR-REG-7 | Spam protection on the form: App Check, field validation, one pending submission per mobile number per category. | Must |
| FR-REG-8 | Admins can add entries directly (walk-ins). | Must |
| FR-PLY-1 | Permanent player records with random IDs. Mobile numbers stored only in admin-only records. | Must |
| FR-PLY-2 | Player profile pages show name, tournaments, win-loss record and titles. A player can be set to hidden (opt-out); their name still appears in fixtures and results. | Must |
| FR-PLY-3 | Admin can merge duplicate players, combining their history. | Must |
| FR-PLY-4 | Each player has a rating calculated from past results, used for balanced draws. | Must |
| FR-PLY-5 | Admin can delete a player's private data on request. | Must |

## 4. Draw, fixtures and schedule

| ID | Requirement | Priority |
|---|---|---|
| FR-DRW-1 | The system proposes balanced groups using ratings, with snake, pot-random or random methods. | Must |
| FR-DRW-2 | Constraints: spread top seeds across groups, balance sides within each group, group sizes differ by at most one. | Must |
| FR-DRW-3 | The proposal shows a balance report. Admin can drag entries between groups, re-roll with a new seed, then lock. | Must |
| FR-DRW-4 | Locking creates every match for the category, including knockout matches with slot references, and snapshots scoring rules into each match. | Must |
| FR-DRW-5 | Locking builds a queue per court that respects minimum rest. Admin can reorder and reassign courts later. | Must |
| FR-DRW-6 | The same seed always produces the same draw, so a draw can be audited. | Must |

## 5. Live scoring and results

| ID | Requirement | Priority |
|---|---|---|
| FR-LIV-1 | Referee screen: two large tap areas, current score, game number, undo (multi-step), swap ends, finish. | Must |
| FR-LIV-2 | The screen applies the stage's scoring rules: detects game and match end, deuce and golden point, shows "game point" and "match point". | Must |
| FR-LIV-3 | Each tap updates every screen showing that court, typically within about one second. | Must |
| FR-LIV-4 | The referee screen keeps working offline and syncs on reconnect, with no lost or double points. | Must |
| FR-LIV-5 | Referee can declare result, walkover (after the no-show time, with a reason) or retired (with a reason) for the current match on their court. | Must |
| FR-LIV-6 | The full point history of a match is saved with its result, so an admin can replay it. | Must |
| FR-LIV-7 | The screen stays awake while scoring. | Must |
| FR-RES-1 | Admin can correct any result and lock any match. A locked or newer-version match rejects stale referee writes, and the referee sees a conflict banner. | Must |
| FR-RES-2 | Standings, qualification and brackets update automatically on every screen when a result changes or is corrected. | Must |
| FR-RES-3 | If a correction changes who should have played a later match that has already started or finished, the admin sees a conflict to resolve. | Must |
| FR-RES-4 | Admin finalizes each group once all its matches are done, resolving any tie that the tie-breaks leave open. Group positions feed the knockout only after finalization. | Must |
| FR-RES-5 | Every result, walkover, correction, lock, PIN rotation, draw lock, finalization, merge and admin list change is recorded in the audit log with who, when, old and new values. | Must |

## 6. Screens

| ID | Requirement | Priority |
|---|---|---|
| FR-SCR-1 | TV board: group tables with qualifier marks, Live now, Up next, footer messages, connection indicator, single-court mode. Scales to any screen. | Must |
| FR-SCR-2 | Public tournament pages: live, up next, fixtures with filters, standings, brackets, player profiles. Mobile-first. | Must |
| FR-SCR-3 | Printable QR page: one public QR and one referee QR per court. | Must |
| FR-SCR-4 | If the live connection is refused or slow, public pages switch to results-only mode (updates at match end) with a small notice. | Must |
| FR-SCR-5 | WhatsApp share buttons for results, standings and match calls. | Should |
| FR-SCR-6 | Labels in English and Tamil, switchable. (Tamil dropped 27 November 2026; see PLAN.md P6.12) | Should |
| FR-SCR-7 | Court call screen: "Court 3: Arun and Bala vs Dev and Hari, report now". | Should |

## 7. Operations

| ID | Requirement | Priority |
|---|---|---|
| FR-OPS-1 | **Amended 2026-12-07 (D-13).** An owner exports all data on demand with `npm run backup`, writing plain JSON that contains no private data: phone numbers, registrations, court PINs and claims are never read. No daily job, no second repository, no encryption key. Phone numbers are therefore not recoverable from an export and are re-collected at the next registration. | Must |
| FR-OPS-2 | Tested restore procedure. | Must |
| FR-OPS-3 | Export JSON button for admins. | Must |
| FR-OPS-4 | Automatic deploy on merge to main, from CI only. | Must |
| FR-OPS-5 | Closing a tournament makes it read-only, updates player stats and ratings, and keeps public results pages forever. | Must |

## 8. Non-functional requirements

| ID | Area | Target |
|---|---|---|
| NFR-1 | Latency | A tap shows on all screens in under 2 seconds for 95% of points on normal venue Wi-Fi or 4G. |
| NFR-2 | Offline | A referee can score a full match with no connection. Nothing is lost on reconnect. Conflicts are shown, never silently overwritten. |
| NFR-3 | Scale | Up to 12 courts, 8 groups per category, about 80 simultaneous live viewers, 3 TVs, on the free tier. |
| NFR-4 | Cost | Zero running cost. Optional: custom domain (about ₹800 to ₹1,000 a year). |
| NFR-5 | Security | Admin-only writes to setup data. PIN-gated scoring. Public form create-only. App Check on the form. |
| NFR-6 | Privacy | Phone numbers private, and **absent from exports entirely** rather than encrypted in them (D-13). Consent captured. Deletion on request. Check obligations under India's DPDP Act with someone qualified before launch. |
| NFR-7 | Recoverability | **Weakened 2026-12-07, deliberately (D-13).** Export is manual, not daily, so recoverability now depends on an owner remembering to run it; OPERATIONS.md section 6 puts it in the tournament-day runbook for that reason. Restore still rehearsed before the first real event (`npm run restore:rehearse`). No single person can lock the club out. Firestore on Spark has no automatic backup of its own, so between exports there is no recovery from data loss — a known, accepted gap. |
| NFR-8 | Maintainability | One codebase, one engine, pinned dependencies, documented decisions, a non-developer admin can run an event. |
| NFR-9 | Accessibility | Readable at a distance on TV, large tap targets, high contrast, works one-handed on the referee screen. |

## 9. Out of scope for v1

Double elimination, Swiss, player logins, payments, push notifications, sessions and
RSVPs, announcements beyond TV footer messages, inter-club team ties, native apps.
