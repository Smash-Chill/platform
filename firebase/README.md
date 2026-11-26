# Firebase configuration

| File | What it is |
|---|---|
| `firebase.json` | Emulator ports and the paths to the rules and index files |
| `.firebaserc` | Project alias for `dev` only; prod is deliberately absent so a stray laptop deploy cannot resolve it (OPERATIONS.md section 2) |
| `firestore.rules` | Firestore rules (SECURITY.md sections 2, 4 and 5) |
| `database.rules.json` | Realtime Database rules (SECURITY.md section 6) |
| `firestore.indexes.json` | Indexes from DATA_MODEL.md section 5 |
| `tests/` | Rules tests, one file per area |

Run `npm run test:rules` from the repository root. It starts the emulators, runs the
tests and stops them again.

## Notes on `database.rules.json`

Realtime Database rules are JSON and support **no comments**: a key such as `"//"` is
read as a path name and fails to parse. So the explanations live here.

- **Default deny** at the root. Every path below opens exactly what the matrix in
  SECURITY.md section 2 allows.
- **The owner emails are repeated in several expressions.** Realtime Database rules have
  no functions, so there is no way to write the check once. They must stay in step with
  `firestore.rules` and OPERATIONS.md section 1; changing an owner means editing both
  files in the same pull request.
- **Emails are keyed with dots replaced by commas** in `adminMirror`, because a dot is a
  path separator. `encodeAdminEmail` in the engine does the same transformation, and the
  two must agree.
- **Rules can read paths the caller cannot.** That is what lets a claim write check the
  court's PIN while secrets stay unreadable, and what lets a live write check the claim.
- **`live` is publicly readable** for a whole tournament, because the TV board and the
  public pages listen to it; it holds only scores and a match ID, never a name.
- **`$other: { ".validate": false }`** rejects any field not named, so a device cannot
  smuggle extra data into a live record or a claim.
