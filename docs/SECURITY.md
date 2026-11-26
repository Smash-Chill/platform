# Security Specification

The Firebase web configuration is public, so every protection comes from Firebase Auth
plus the security rules. This document states what the rules must allow and deny.
Claude Code writes the rules files and proves each statement with an emulator test
(checklist in section 7). A rule change is only done when its tests pass.

## 1. Identities

| Identity | How it is established | Notes |
|---|---|---|
| Owner | Google sign-in, verified email, email listed in both rules files | Exactly two: the club Gmail and one committee member. Changed only by pull request and deploy. |
| Admin | Google sign-in, verified email, active entry in the admins collection (Firestore) and the admin mirror (Realtime Database) | Managed by owners on the Team page. Owners count as admins. |
| Referee device | Anonymous sign-in plus a valid court claim | Valid claim: the claim's device ID is the caller, and the claim's PIN equals the court's current secret. |
| Public | No sign-in | |

Auth providers enabled: Google and Anonymous only. Email/password and phone stay off.
Anonymous accounts have no rights until they hold a valid claim, so open anonymous
sign-in is safe.

## 2. Permission matrix

| Data | Public | Referee (valid claim) | Admin | Owner |
|---|---|---|---|---|
| admins list | none | none | read | read, write |
| Realtime Database admin mirror | none | none | none | write |
| players | read | none | read, write | same as admin |
| playerPrivate, playerPhones | none | none | read, write | same as admin |
| templates | none | none | read, write | same as admin |
| tournaments, categories, entries, groups | read | none | read, write | same as admin |
| registrations | create only, while open | none | read, update, delete | same as admin |
| matches | read | start and finish own court's match (section 4) | read, write | same as admin |
| courtSecrets (Firestore), secrets (RTDB) | none | none | read, write | same as admin |
| courtClaims (Firestore), claims (RTDB) | none | create or replace with the right PIN; read own claim | read, write | same as admin |
| live (RTDB) | read | write own court only | write | same as admin |
| auditLog | none | append for own court | read, append | same as admin |

Anything not listed is denied. Nobody can update or delete audit log entries.

## 3. Court PIN and claim

1. An admin generates a 6-digit PIN per court on the control page. The app writes it to
   the Firestore court secret and the Realtime Database secret in one action.
2. A referee device writes a claim (device ID, PIN, referee name, server time) to both
   claim locations. The rules accept the claim only when the PIN equals the secret, the
   device ID is the caller, the name is 1 to 40 characters and the time is the server time.
3. One claim record per court. A new valid claim replaces the old one.
4. Every referee write checks the claim is still valid (device ID is the caller and the
   claim PIN equals the current secret). Rotating the PIN therefore revokes all old
   claims immediately.
5. The previous device loses permission to read the claim once replaced, and shows
   "Court taken over".
6. Claims must be made online. A device that is offline keeps scoring with its existing
   claim; its writes are checked when they reach the server.

Brute force: a 6-digit PIN has a million combinations. Each attempt is a rules-checked
write, App Check is enabled for the app, and admins see the claimant name and time on the
control page. Rotate a PIN if a court shows an unexpected claim.

## 4. Match write rules (Firestore)

Admins may create, update and delete matches. Every admin update must increase the
version by exactly one (admin screens use transactions so a stale admin edit fails).

A referee device may update a match only when all of these hold:
- It holds a valid claim for the match's court.
- The match is not locked.
- The new version is exactly the current version plus one.
- It changes only the fields allowed for one of these two actions.

Start:
- Current status is scheduled; new status is live.
- Allowed fields: status, played entries A and B, referee name, started time, version,
  updated time.
- The referee name equals the name on the claim.

Finish:
- Done is allowed only from live. Walkover and retired are allowed from scheduled or live.
- The result has a winner of A or B, a list of games, and for walkover and retired a
  non-empty reason.
- Allowed fields: status, result, declared by, referee name, finished time, version,
  updated time.
- Declared by equals the caller's device ID.

Referees can never change entries in slots, slot references, court, queue order, rules,
lock, or anything in another court's matches.

Known trust trade-off: rules cannot run the resolver, so they cannot prove that the
played entries recorded at Start match the bracket. The engine's conflict detection
(ENGINE.md section 10) flags any mismatch for an admin, and every Start is audited.

## 5. Other Firestore rules

- Registrations: create only while the tournament's registration window is open (checked
  against the tournament document and server time). Only the listed fields. Status must
  be pending. Consent must be yes. One or two players. Note at most 200 characters.
  Created time must equal server time. App Check required.
- Admin check: active entry in the admins collection for the caller's verified email, or
  the caller is an owner. This costs one extra read per admin request, which is acceptable
  because admin activity is low; public reads never trigger it.
- Admins collection: only owners write. An owner cannot be removed through it (owners
  are in the rules files).
- Audit log: referee devices may append only entries with role referee, by equal to their
  device ID, and a court they hold a valid claim for. Admins may append any entry. No
  updates or deletes by anyone.
- Groups: version check on updates; finalized groups can only be changed by an admin
  with a new version, and that change must be audited.
- Closed tournaments (status completed): every write denied except by owners.

## 6. Realtime Database rules

- Default: deny all reads and writes.
- Admin check: caller has a verified email that is an owner email, or the encoded email
  exists in the admin mirror. Rule reads in Realtime Database cost nothing.
- Secrets: admins read and write; nobody else reads.
- Claims: a device may write a claim for a court when the new claim's device ID is the
  caller and its PIN equals the secret for that court. The record must contain device ID,
  PIN, referee name and claimed time. A device may read only a claim that names it.
  Admins may read and write all claims.
- Live: public read for the whole tournament. Write allowed for a device whose claim for
  that court is valid, or for an admin. Required fields: match ID, a, b, game number,
  status, by, updated time. Scores are whole numbers from 0 to 99, game number 1 to 5,
  status one of idle, live, done, by equals the caller, updated time equals server time.
  Any extra field is rejected.
- Admin mirror: only owners write.

Realtime Database rules can read other paths while checking a write, even paths the
caller cannot read, so the PIN check works while secrets stay private.

## 7. Rules test checklist

Firestore:
- [ ] Public can read tournaments, categories, entries, groups, matches and players.
- [ ] Public cannot read playerPrivate, playerPhones, templates, registrations, secrets,
      claims, admins or the audit log.
- [ ] Public can create a valid pending registration only inside the registration window.
- [ ] Registration with extra fields, wrong status, no consent, three players, a long note
      or a client-chosen created time is rejected.
- [ ] Wrong PIN cannot create a claim; right PIN can; a claim naming another device is
      rejected; a name longer than 40 characters is rejected.
- [ ] A valid claimant can start a scheduled match on their court, not on another court.
- [ ] A valid claimant can finish their live match with version plus one; a stale version
      is rejected; a locked match is rejected.
- [ ] A referee cannot change slots, court, queue order, rules or lock.
- [ ] Walkover without a reason is rejected.
- [ ] After a PIN rotation, the old claim can no longer start or finish matches.
- [ ] A referee can append an audit entry only for their own court; nobody can edit or
      delete audit entries.
- [ ] A Google account not in the owners or active admins cannot write anything admin-only.
- [ ] A deactivated admin is rejected on the next write.
- [ ] Only owners can write the admins collection.
- [ ] Admin match update without a version increase is rejected.
- [ ] Writes to a completed tournament are rejected for admins and allowed for owners.

Realtime Database:
- [ ] Anyone can read live; nobody but admins can read secrets.
- [ ] Wrong PIN claim rejected; right PIN accepted; newest claim replaces the old one.
- [ ] The replaced device can no longer read the claim.
- [ ] A claimant can write live only for their court; extra fields, negative scores,
      game number 6 and a non-server time are rejected.
- [ ] After a PIN rotation, the old claimant cannot write live.
- [ ] Only owners can write the admin mirror; an admin listed there can write secrets.

## 8. Other protections

- App Check on the whole app, enforced for the registration form and claims.
- Service account credentials for backups exist only as GitHub organization secrets,
  with read-only access to the production project.
- Backups: private player data encrypted with the backup public key before commit
  (OPERATIONS.md section 4).
- Phone numbers never appear in the audit log, analytics, error messages or console logs.
- Firebase and Cloudflare console access is limited to the two owners. Developers get
  access to the dev project only.
- Privacy notice on the registration form: what is stored, why, who sees it, how to ask
  for deletion. Check obligations under India's DPDP Act with someone qualified.
