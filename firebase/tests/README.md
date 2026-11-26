# Security rules tests

One file per rules area, written **before** the rules they test (P3.5), covering every
item in the checklist in `docs/SECURITY.md` section 7.

Run them with `npm run test:rules` from the repository root. That starts the Firestore
and Realtime Database emulators, runs the tests and shuts the emulators down again, so
no stray processes are left behind.

Two things to know before adding the first test:

1. **Remove `--passWithNoTests`** from the `test:rules` script in the root
   `package.json`. It exists only so the script is green while this directory is empty;
   left in place, an empty or mis-pathed suite would pass forever and we would believe
   the rules were tested when they were not.
2. **Never weaken a rule to make a test pass** (non-negotiable 10). If a test and a rule
   disagree, one of them is wrong about `docs/SECURITY.md`; stop and ask.

This file also exists so that the directory does so. Git does not track empty
directories, and `vitest --root firebase/tests` fails outright if the path is missing.
