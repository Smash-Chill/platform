# Smash and Chill Tournament Platform
# Initial Draft
Live badminton scoring, tournament management and player history for the Smash and
Chill club in Chennai. Runs at zero cost on free tiers and is designed to keep working
after the original developers leave.

Docs version 2.0, 25 November 2026. Includes the review team's feedback and the
multi-admin design.

## The live site

**https://snc-web.smashandchill.workers.dev**

One app serves everyone. There is nothing to install: it is a website, and it works on a
phone, a laptop and a TV browser. It can be added to a phone's home screen, where it
behaves like an app.

| Who | Where | Sign in? |
|---|---|---|
| Players and spectators | `/` — the club home page | No |
| A tournament's own page | `/t/<tournament-id>` | No |
| Register for an event | `/t/<tournament-id>/register` | No |
| Fixtures, standings, bracket | `/t/<id>/fixtures`, `/standings/<group>`, `/bracket/<category>` | No |
| A player's history | `/players/<player-id>` | No |
| **The TV board** | `/tv/<tournament-id>` | No |
| **Referees** | `/ref` | No login: a court PIN and your name |
| **Admins** | `/admin` | Google sign-in, and an owner must have added you |
| QR codes to print | `/t/<tournament-id>/qr` | Admin |

Nobody needs to remember a tournament ID. The home page links to whatever is running,
and `/t/<id>/qr` prints a sheet of QR codes for the venue — one per court for referees,
one for spectators — so at an event people scan rather than type.

### On the day

- **TV or projector:** open `/tv/<tournament-id>` and leave it. Groups show as boxes, the
  side rail shows what is up next, and a red dot blinks beside whichever match is live.
- **Referees:** open `/ref`, pick the court, enter the 6-digit PIN the admin gives you and
  your name. One phone per court. Scores are absolute — tap the actual score, not +1.
- **Admins:** `/admin` after signing in with the Google account an owner added.

### If the site looks broken

Open the browser console. If it complains about permissions, the security rules did not
deploy — see `docs/OPERATIONS.md` section 2. If the page is blank, the last deploy failed;
check the Actions tab. Nothing is ever fixed by deploying from a laptop.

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
| **Take over the whole platform from scratch** | `docs/HANDOVER.md` |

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
