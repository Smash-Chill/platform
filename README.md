# Smash and Chill Tournament Platform

Live badminton scoring, tournament management and player history for the Smash and
Chill club in Chennai. Runs at zero cost on free tiers and is designed to keep working
after the original developers leave.

Docs version 2.0, 25 November 2026. Includes the review team's feedback and the
multi-admin design.

## Where to start

| If you want to... | Read |
|---|---|
| Know what to build next | `PLAN.md` |
| Know the project rules (for Claude Code and humans) | `CLAUDE.md` |
| Know what the platform must do | `docs/REQUIREMENTS.md` |
| Understand the design and the main flows | `docs/ARCHITECTURE.md` |
| Know why something was decided | `docs/DECISIONS.md` |
| Work on data, collections, paths | `docs/DATA_MODEL.md` |
| Work on scoring, draws, standings, brackets | `docs/ENGINE.md` |
| Work on logins, PINs, roles, rules | `docs/SECURITY.md` |
| Build a screen | `docs/UI_SPEC.md` |
| Deploy, back up, run a tournament day, hand over | `docs/OPERATIONS.md` |

## How development works

1. Complete Phase 0 in `PLAN.md` (accounts, owned by the club Gmail).
2. Each developer installs Node LTS, the Firebase CLI, Java 21 or newer (for the emulators) and
   Claude Code.
3. Open the repo root in a terminal, run Claude Code, and type `/next`. Claude picks the
   next task from `PLAN.md`, proposes a plan, waits for approval, then builds and tests it.
4. Use `/check` to run all checks, `/rules-review` before merging any change to
   security rules, and `/doc-sync` at the end of each phase to keep docs and code aligned.

These documents describe behaviour, not code. Claude Code writes the code from them.
If a document is wrong or unclear, fix the document in the same commit as the code.
