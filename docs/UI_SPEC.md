# UI Specification

General rules for every screen:
- Mobile-first, then scale up. Test on a mid-range Android phone and an iPhone.
- All text through the translation layer. English only: Tamil was dropped on the
  owner's instruction (27 November 2026, PLAN.md P6.12). The layer stays, so adding a
  language later means writing one dictionary file, not touching every screen.
- Theme (owner's choice, 10 December 2026): public, referee and admin screens are light
  and minimal: white page, red header bar, white cards with a hairline outline, red kept
  for actions and "live". The home page hero and photo carousel stay dark as the brand
  moment. The TV board is a white page with black cards (11 December 2026; it was all dark
  before). Supersedes the
  earlier "light and dark modes" line; there is no theme switch.
- Hover effects only on devices with a real pointer (`@media (hover: hover) and
  (pointer: fine)`); touch gets a pressed state instead, because `:hover` sticks after a tap.
- Opening a page starts it at the top; Back returns to where you were; changing a filter
  (query string only) keeps the scroll position.
- Every live screen shows a connection indicator: green (connected), amber (reconnecting),
  red (offline, showing last known data with its time).
- Never show phone numbers outside admin screens.
- Empty, loading and error states are designed, not left blank.

## 1. Public

### Club home (/)
Current and upcoming tournaments with status and date; recent results; link to each
tournament.
- The hero's main button is the likeliest next step: **Watch live** (plus the board) when a
  tournament is running, otherwise **Register** for the one open for entries, otherwise
  **See tournaments**. The tournament's name sits on its own line above, so buttons stay
  short.
- The photo carousel sits directly under the hero card at every width (11 December 2026,
  after it had been moved to the bottom of the page on a phone), then tournaments (left)
  and club notices (right) on a laptop. The carousel and hero are separate stacking
  contexts (`isolate`) so their layers never paint over the sticky header on scroll.
- Upcoming tournaments are cards with the date written out ("Tue, 22 Dec 2026"), venue,
  entry deadline and a Register button while entries are open.

### Tournament home (/t/:tid)
- Live now: one card per active court: court number, match number, group or round,
  both names, current score large, completed games small, "game point" or "match point"
  tag. A brief highlight when the score changes.
- Up next: next 3 to 6 playable matches with court if assigned.
- Standings: tabs or chips per group; table with rank, name, W, L, point difference,
  Q marks after finalization (provisional marks styled differently before).
- Notice bar when in results-only mode: "Live scores busy, showing results as matches
  finish."

### Fixtures (/t/:tid/fixtures)
Filters: all, live, upcoming, results; by category; by group. Each row: match number,
round, court, names (or slot labels such as "Winner of M12"), status or score.

### Group (/t/:tid/standings/:gid) and bracket (/t/:tid/bracket/:cid)
Group: full table and the group's matches. Bracket: rounds left to right on desktop,
stacked by round on mobile; pending slots show their labels; winners highlighted.

### Registration (/t/:tid/register)
- Shows registration window; closed state outside it.
- Step 1: category. Step 2: player details (two players for doubles, or one plus "I need
  a partner"). Step 3: privacy notice and consent checkbox. Submit.
- Validation: names required; Indian mobile format; mixed doubles needs one man and one
  woman; side required if the tournament uses sides.
- Confirmation screen: "Submitted. An admin will verify your entry." No details echoed.

### Player profile (/players/:pid)
Name, level, tournaments played, win-loss, titles, recent matches. Hidden profiles show
"This player has chosen not to show a profile."

### QR sheet (/t/:tid/qr)
Printable A4: one large public QR; one card per court with court number and referee QR.
PINs are not printed by default (admin can print PIN cards separately from the control page).

## 2. TV board (/tv/:tid)

- **Screen agnostic.** The board is whatever screen is to hand: a TV, a laptop, a
  tablet or a spare phone. Size from the viewport, never from an assumed 1920 by 1080;
  scale type and spacing with the viewport so the same page is readable across a hall on
  a TV and at arm's length on a laptop. A fixed pixel layout is a bug here, not a style
  choice. (Owner's instruction, 26 November 2026: the club will often use a laptop.)
- Header: a red banner (gradient, fine diagonal stripes, darker lower edge) with the logo
  in a white ring, tournament name, matches done with a progress bar, clock and connection
  indicator. There is no per-match timer on the court cards (removed 12 December 2026).
- **Fits one screen** on anything wide and landscape (1024px and up): never scrolls.
  Courts across the top, all visible at once (no lone court on its own row); scores are
  sized from each court card (container query units), so one court or six fill their
  space. Below: group tables three at a time, paging every 12 seconds with an indicator,
  and an Up next rail that always ends on a whole match (items that would be cut are
  hidden, by measurement). On a phone or portrait screen it is an ordinary scrolling page
  with every group shown.
- Main area: group tables (rank, name, W, L, point difference, Q marks), one line per row
  on the board, names truncated rather than wrapped.
- Each court has its own colour (sky, amber, green, violet, pink, orange, teal, lime, by
  position in the court list; none is red, which means live): a filled court chip, a
  coloured top edge, and the same colour on that court's entries in Up next (left bar,
  tint, "M13 · Court 3" label).
- Live courts: a LIVE tag and a ring and glow in the court's colour; the side that is
  behind is dimmed, both sides are bright when level.
- Footer: rotating messages (footer messages, court calls, "Up next" lines) and progress
  (matches done out of total).
- Single-court mode (court parameter): one huge scoreboard for a court-side device.
- Kiosk behaviour: cursor hidden, no clickable elements required, reloads itself once a
  day, recovers automatically after network loss.

## 3. Referee

### Claim (/ref)
- If opened from a court QR: tournament and court preselected.
- Otherwise: choose tournament (only running ones), then court.
- Enter 6-digit PIN (numeric keypad) and referee name (remembered on the device).
- Errors: wrong PIN; offline ("Connect to claim a court; scoring works offline after
  that"); court taken over by another device (with the other referee's name).
- Prompt to install to the home screen on first use.

### Knockout bracket (/t/:tid/bracket/:cid) and the finish on the TV board
- The bracket is drawn (`components/BracketView.tsx`): a column per round headed by its match-type
  tag, each match centred between the two that feed it, elbow connectors between them. A
  connector is grey until the match has a winner, then solid red and drawn in as the page opens;
  the connector into a match being played now has dashes flowing into it. A decided card shows
  the winner with a green bar, the loser dimmed, game scores to the right; a live card has a red
  ring and live points; the final has a gold ring; the third-place match sits under the final.
  Positions come from `layoutBracket` (engine), which follows the "winner of" links, because the
  draw numbers matches 1..n per round and leaves out matches against a bye. A phone scrolls the
  bracket sideways inside its own box; the page never scrolls sideways.
- When the final is decided a gold champion banner sits above the bracket.
- **TV board after the finals.** Once every category that has a knockout has its champion, the
  courts and Up next are removed and the top of the board becomes the **champion showcase** (gold-lit
  panel, confetti, trophy, shimmering winner names, the final's score, runner-up, 3rd place) and
  the **knockout bracket scaled to fit**, side by side, with the top row taller so the bracket is
  readable; the group tables stay below, full width. With several categories the two panels move to the next category every 20 seconds.
  Motion is CSS only and is off for reduced-motion users.

### Match type tag (Fixtures, TV board)
Every match card says what kind of match it is, with `components/MatchKindTag.tsx`: grey
Group stage, blue Knockout / Round of 16, teal Quarter-final, violet Semi-final, bronze
3rd place, and a gold Final with a trophy that also gets a gold edge on the fixtures page.
Derived from the match (`data/matchKind.ts`): a match with a group is a group match; otherwise
the round name written at draw lock (R16, QF, SF, Final, 3rd place) decides. On the TV it is on
each live court card, and on every Up next entry.

### Confirmations and prompts (everywhere)
The browser's own confirm, alert and prompt boxes are not used. `components/Dialogs.tsx`
gives an in-app dialog (a native `<dialog>`: focus trapped, Escape cancels, blurred backdrop,
rounded white card, icon, title, message, buttons). Destructive actions (delete, rotate a
PIN, lock a draw, close a tournament, merge) use a red confirm button and start with Cancel
focused; others use a dark confirm button. Text entry (correct a result, fee reference) is the
same dialog with an input. Use `useDialogs()`; never `window.confirm`.

### Court queue and scoring (/ref/:tid/:courtId)
Queue view:
- Current or next playable match with names, round, rules summary ("21, best of 3,
  deuce, golden point 29").
- Every other scheduled match on the court is listed under "Start a different match": a
  playable one has its own Start button (with a confirmation, since it is not the suggested
  match), the rest say why not ("Waiting for winner of M12", "Arun & Bala are on court 2").
  The queue is a plan, not a rule, so a late pair never holds a court up. There is no rest
  rule between a team's matches.
- Buttons: Start, Walkover (enabled after the no-show time), Retired.

Scoring view:
- Two large tap areas, each with names and score. Tap anywhere on a side to add a point.
- Top: match number, game number, completed games, sync status ("Saved on phone",
  "Synced", "Waiting for signal").
- Flags: game point, match point, deuce, golden point, change ends.
- Buttons: Undo (multi-step), Swap ends, Finish (enabled only when the engine says the
  match is over, with a confirmation showing the final score).
- Keeps the screen awake. Works one-handed. Haptic feedback on tap where supported.

Conflict banner: "An admin changed this match. Your last changes were kept on this phone
for review." The scoring view then becomes read-only for that match.

Taken over state: "Court taken over by Name at time." Only option: claim again with PIN.

## 4. Admin

### Dashboard (/admin)
Tournaments by status, pending registrations count, conflicts count, quick links.
Banner for "Not an admin" if a signed-in Google account is not authorized.

### Team (/admin/team), owners only
List of admins with name, email, active state, added by. Add by email and name;
deactivate; audit history of changes.

### Templates (/admin/templates)
List, create, duplicate, edit, export JSON, import JSON with validation errors shown
inline. Editors for categories and stages using the stage config options in
DATA_MODEL.md section 4, with plain-language labels for scoring options (ENGINE.md
section 1).

### New tournament wizard (/admin/t/new)
Steps: details (name, date, venue, courts, sides, languages) → registration window →
template and categories → stages per category (with a summary preview such as
"6 groups of 8, 4 matches each, top 2 qualify, then QF, SF, Final") → review → create.

### Entries (/admin/t/:tid/entries)
- Queue of registrations by status with filters.
- Each item: submitted details, phone match result ("Matches existing player Arun K.,
  12 tournaments" or "New player"), duplicate warnings.
- Actions: approve, reject, waitlist, edit, mark fee paid with reference, link to player,
  create player. Pairing tool for "needs partner" submissions. Add walk-in entry.

### Players (/admin/players)
Search by name or phone; edit; opt-out toggle; merge two players with a preview of the
combined history; delete private data with confirmation.

### Draw (/admin/t/:tid/draw)
Per category: method, constraints, seed; Propose; groups shown as columns with entries
(name, side, strength, seed); drag and drop between groups; balance report; Re-roll;
Lock (confirmation explains that matches, references, rules snapshots and court queues
will be created).

### Control (/admin/t/:tid/control)
- Courts panel: per court, current match and score, claimant name and time, PIN with
  reveal, rotate PIN, print PIN card, reassign current match.
- Queue panel: per court queue, drag to reorder, move matches between courts.
- Matches panel: search; open any match to correct result, lock or unlock, replay its
  point history, view audit entries.
- Groups panel: group progress, finalize group (with tie decision tool when needed).
- Conflicts panel: list from conflict detection and rejected referee writes, each with
  actions.
- Audit log panel: latest entries, filter by court, match, person.
- Share buttons: WhatsApp messages for results, standings and court calls.

### Close (/admin/t/:tid/close)
Checklist (all matches finished or cancelled, no open conflicts), summary of stats and
rating changes, Close button, then Export JSON.

### Export (/admin/export)
Download a JSON export of a tournament or everything (phones included only for owners,
with a warning).
