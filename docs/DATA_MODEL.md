# Data Model

Field types are described in words; Claude Code turns them into TypeScript types in the
engine package, which then become the single source of truth. "Time" means a Firestore
timestamp (or a server timestamp number in Realtime Database). Every Firestore document
also has an updated-at time, except auditLog (append only, it carries its own `at`)
and courtClaims (written whole and replaced, it carries `claimedAt`).

In the engine package every time is `Instant`, epoch milliseconds in UTC, because the
engine imports no Firebase (D-19). The data layer converts at the boundary.

## 1. Firestore: top level

### admins/{email}
Document ID: the admin's email in lower case. Written by owners only.

| Field | Type | Notes |
|---|---|---|
| email | text | Lower case, same as the ID |
| name | text | Shown in the audit log and Team page |
| active | yes/no | Removing an admin sets this to no (history stays readable) |
| addedBy | text | Owner email |
| addedAt | time | |

### players/{playerId}
Random ID. Public read. Admin write.

| Field | Type | Notes |
|---|---|---|
| displayName | text | |
| gender | one of: M, F, X | X = prefer not to say |
| level | one of: A, B, C, D | Self-declared, admin-editable |
| rating | number | See ENGINE.md section 4 |
| ratingMatches | number | Rated matches played, used for the rating K factor |
| side | text, optional | For example CSK or S&C |
| publicProfile | yes/no | Default yes. No hides the profile page only |
| stats | group: played, won, titles, tournaments | Updated when a tournament closes |
| mergedInto | player ID, optional | Set when merged; pages follow the pointer |
| createdAt | time | |

### playerPrivate/{playerId}
Admin only. Never public, and **not read at all** by `npm run backup` (D-13), so it never reaches an export.

| Field | Type | Notes |
|---|---|---|
| phone | text | Normalized to international format, for example +91 followed by 10 digits |
| dateOfBirth | text, optional | Only if an age category needs it |
| consentAt | time | When the player consented |
| notes | text, optional | Admin notes |

### playerPhones/{normalizedPhone}
Admin only. Lookup index for duplicate detection.

| Field | Type | Notes |
|---|---|---|
| playerId | player ID | |

### templates/{templateId}
Admin read and write. Import and export as JSON.

| Field | Type | Notes |
|---|---|---|
| name | text | |
| description | text | |
| categories | list of category configs | Same shape as category documents without status |
| schemaVersion | number | For import compatibility |
| version | number | Increases on every edit |
| updatedBy | text | Admin email |

## 2. Firestore: tournaments/{tournamentId}
Public read. Admin write.

An admin can edit the setup fields (name, date, venue, registration window, sides, footer messages) from `/admin/t/:id/edit`, with a version check and an audit entry. `slug` and `courts` are fixed once created: printed links use the slug, and PINs, claims and matches are keyed by court. An owner can delete a tournament that is not `running` or `completed`; the app removes every subcollection except `auditLog` (append-only, so it stays) and clears the per-court Realtime Database nodes. Firestore does not delete subcollections with their parent, which is why the app does it explicitly.

| Field | Type | Notes |
|---|---|---|
| name, slug, date, venue | text | Slug used in friendly links |
| status | one of: draft, registration, draw, running, completed | |
| registrationOpensAt, registrationClosesAt | time | Form works only between these |
| courts | list of court IDs | Text IDs: "1", "2" |
| sides | list of text | For example CSK, S&C |
| footerMessages | list of text | Shown on the TV footer |
| languages | list: en, ta | Default en |
| createdBy | text | Admin email |
| version | number | Version check on admin edits |

### categories/{categoryId}
Public read. Admin write.

| Field | Type | Notes |
|---|---|---|
| name | text | For example Men's Doubles B |
| kind | one of: singles, doubles | |
| genderRule | one of: open, men, women, mixed | Mixed requires one M and one F |
| levelRule | list of levels, optional | |
| maxEntries | number, optional | |
| stages | ordered list of stage configs | See section 4 |
| status | one of: open, locked, running, completed | |

### registrations/{registrationId}
Public create only (while open). Admin read and update.

| Field | Type | Notes |
|---|---|---|
| categoryId | category ID | |
| players | list of 1 or 2: name, phone, gender, level | |
| side | text, optional | |
| needsPartner | yes/no | Doubles only |
| note | text, optional, max 200 characters | |
| consent | yes (must be yes) | |
| status | one of: pending, approved, rejected, waitlist | Created as pending |
| feePaid, feeReference | yes/no, text | Admin only |
| matchedPlayerIds | list of player ID or empty | Set by admin during review |
| entryId | entry ID, optional | The entry this became. Absent on an approved solo registration still waiting for a partner |
| reviewedBy | text | Admin email |
| createdAt | time | Must equal the server time on create |

### entries/{entryId}
Public read. Admin write. One entry = one player (singles) or one pair (doubles).

| Field | Type | Notes |
|---|---|---|
| categoryId | category ID | |
| playerIds | list of 1 or 2 player IDs | |
| displayName | text | For example "Arun & Bala" (copied for display) |
| side | text, optional | |
| strength | number | Rating snapshot at draw time (average for pairs) |
| seed | number, optional | Admin-set |
| groupId | group ID, optional | |
| status | one of: active, withdrawn | |

### groups/{groupId}
Public read. Admin write.

| Field | Type | Notes |
|---|---|---|
| categoryId, stageId | IDs | |
| name | text | For example A1 |
| entryIds | list of entry IDs | |
| drawSeed | number | Reproduces the proposal |
| status | one of: draft, locked, finalized | Finalized feeds knockout references |
| tieDecisions | list of entry IDs in final order, optional | Only when the admin broke a tie |
| finalizedBy, finalizedAt | text, time | |
| version | number | |

### matches/{matchId}
Public read. Admin create, update, delete. Referee may update only as described in
SECURITY.md.

| Field | Type | Notes |
|---|---|---|
| number | number | Display number, unique within the tournament |
| categoryId, stageId | IDs | |
| groupId | group ID or empty | Empty for knockout |
| round | number | |
| roundName | text | Round 2, QF, SF, Final, 3rd place |
| bracketPosition | number, optional | Knockout layout |
| courtId | court ID | |
| queueOrder | number | Order within the court queue |
| slotA, slotB | slot reference | See below |
| playedEntryA, playedEntryB | entry IDs, optional | Recorded at Start: who actually played |
| rules | scoring rules snapshot | Copied at draw lock |
| status | one of: scheduled, live, done, walkover, retired, cancelled | "Playable" is derived, not stored |
| result | group: games (list of score pairs), winner (A or B), reason (text), history (compressed point sequence) | A score pair is stored as `{a, b}`, not as a two-element array: Firestore rejects nested arrays. The engine uses tuples and the data layer converts. |
| locked | yes/no | Locked matches reject referee writes |
| version | number | Every write increases it by exactly one |
| refereeName | text | From the court claim |
| declaredBy | text | Device ID or admin email |
| startedAt, finishedAt | time | |

Slot reference: a small group with a type and its parameters.

| Type | Parameters | Resolves to |
|---|---|---|
| entry | entry ID | That entry (league and group matches) |
| groupRank | group ID, rank | The entry at that rank once the group is finalized |
| seedRank | stage ID, seed number | The qualifier with that overall seed once every group in the stage is finalized |
| winnerOf | match ID | Winner of that match once it has a result |
| loserOf | match ID | Loser of that match (third-place match) |
| bestLoserOf | match IDs and a stage ID | The loser with the smallest margin of defeat across those matches, once all are decided; a tie goes to the higher finisher in that stage's seed order (Doomsday Showdown semi-final) |
| bye | none | No opponent; the other slot advances |

### courtSecrets/{courtId}
Admin only.

| Field | Type | Notes |
|---|---|---|
| pin | text, 6 digits | |
| rotatedBy, rotatedAt | text, time | |

### courtClaims/{courtId}
One document per court. Created or replaced by a referee device with the right PIN.

| Field | Type | Notes |
|---|---|---|
| deviceId | text | The anonymous auth user ID |
| pin | text | Must equal the court secret |
| refereeName | text, 1 to 40 characters | |
| claimedAt | time | Must equal the server time |

### auditLog/{logId}
Admin read. Append only. Nobody can edit or delete.

| Field | Type | Notes |
|---|---|---|
| at | time | |
| by | text | Admin email or referee device ID |
| byName | text | Admin name or referee name |
| role | one of: owner, admin, referee | |
| action | one of: finish, walkover, retired, correct, lock, unlock, start, tournamentStart, tournamentEdit, tournamentDelete, reassign, pinRotate, drawLock, formatSet, groupFinalize, merge, adminAdd, adminRemove, conflict, close | |
| courtId, matchId, targetId | optional IDs | |
| before, after | optional snapshots | Never contain phone numbers |
| reason | text, optional | |

## 3. Realtime Database

| Path | Contents | Read | Write |
|---|---|---|---|
| adminMirror/{encodedEmail} | yes | Rules only | Owners (app writes it with the Firestore admins change). Encode dots as commas. |
| secrets/{tournamentId}/{courtId} | pin | Admins | Admins |
| claims/{tournamentId}/{courtId} | deviceId, pin, refereeName, claimedAt | The claiming device, admins | Device with the right PIN; admins |
| live/{tournamentId}/{courtId} | matchId, a, b, games (list of {a, b} maps, as in Firestore), gameNo, status (idle, live, done), by, updatedAt | Public | Device holding a valid claim for that court; admins |

The live record carries only scores and the match ID. Names come from the Firestore
match that every screen already has loaded.

## 4. Stage config (inside categories and templates)

| Field | Applies to | Type | Notes |
|---|---|---|---|
| id, order, name | all | text, number, text | |
| type | all | league, groups, knockout | |
| scoring | all | group: pointsToWin, bestOf (1, 3, 5), winBy2 (yes/no), goldenPointAt (number or none), changeEndsAt (number or none) | See ENGINE.md section 1 |
| noShowMinutes | all | number | Walkover allowed after this |
| groupCount or groupSize | groups | number | One of the two |
| matchesPerEntry | league, groups | number or full | |
| drawMethod | league, groups | snake, potRandom, random | |
| drawConstraints | league, groups | group: separateSeeds, balanceSides (yes/no) | |
| qualify | league, groups | group: perGroup, bestRunnersUp | |
| tieBreaks | league, groups | ordered list of: wins, headToHead, pointDiff, pointsFor, gameDiff, admin | |
| walkoverScoring | league, groups | winOnly or fullGames | Default winOnly |
| seeding | knockout | standard, crossover, random | |
| thirdPlace | knockout | yes/no | |
| redrawFrom | groups (optional) | stage ID | A second group round drawn again from the qualifiers of this earlier groups stage. Not part of the first draw lock; created by the Round 2 draw (ENGINE.md section 12) |
| bestLoser | knockout (optional) | yes/no | Six qualifiers: QF 1 v 6, 2 v 5, 3 v 4, and the best losing quarter-finalist joins the three winners in the semi-finals |

## 5. Indexes

| Collection | Fields | Used by |
|---|---|---|
| matches | courtId, queueOrder | Referee court queue |
| matches | status, queueOrder | Up next |
| matches | categoryId, stageId, groupId, number | Group fixtures |
| registrations | status, createdAt | Review queue |

The control page orders `auditLog` by `at` descending, and that needs **no entry here**.
Firestore indexes every single field automatically, ascending and descending, so a
one-field composite index is not just redundant — it is **rejected**, with
`400 this index is not necessary, configure using single field index controls`, and the
rejection fails the whole deploy rather than being skipped. One was declared for
`auditLog` and broke the first production deploy on 1 December 2026.

So the rule for this table: a row belongs here only when a query combines **two or more**
fields, or filters on one field and orders by another. A single `orderBy`, or a single
`where`, needs nothing.

## 6. Read budget rules

- Public pages listen to one tournament only, and unsubscribe when the tab is hidden.
- Use the persistent local cache in Firestore so reloads reuse cached documents.
- Never listen to the whole players collection on public pages; load profiles on demand.
- Matches change about twice each during a match day, so match listeners stay cheap.
