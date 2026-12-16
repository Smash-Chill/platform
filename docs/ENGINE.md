# Engine Specification

The engine is a pure TypeScript package with no Firebase imports. Every screen and
script uses it, so the website, TV, referee screen and admin always agree. Anything
random takes a seed and uses a small seeded random generator, so results can be
reproduced and audited. Every case under "Tests" must have a named unit test.

## 1. Scoring

Inputs: the match's scoring rules snapshot and the current match state (current game
score, completed games, game number, finished flag, winner, undo history).

Behaviours:
- Apply a point to side A or B and return the new state. Detect game end and match end.
- Undo the last point, including across a game boundary (undo at 0-0 of game 2 restores
  the final score of game 1 and reopens it).
- Report flags for the UI: game point, match point, deuce, golden point, change ends now
  (decider game reaches the change-ends score for the first time).
- Validate a score: no negatives, nothing above the maximum possible for the rules.
- Points after the match has ended are ignored.

Game end rules:
- Deuce off: first to the target wins. At 20-all with target 21, the next point wins.
- Deuce on, no golden point: reach the target and lead by two. No cap.
- Deuce on, golden point at G: as above, but at G-all the next point wins (score G+1).
  BWF standard: target 21, golden point at 29, so 30-29 wins.
- Match end: first to win more than half of the best-of games.

Admin UI wording, mapped to the rules:
- "Deuce off (golden point at 20-all)": deuce off.
- "Deuce on, golden point at 29-all": deuce on, golden point 29.
- "Deuce on, golden point at 24-all": deuce on, golden point 24.
- "Deuce on, no cap": deuce on, no golden point.

History: every point appends A or B to the history. The history is compressed for
storage (for example a string of A and B characters per game) and saved with the result.
The engine can replay a history into scores and must reject a history that is
impossible under the rules.

Three readings the behaviour above left open, settled in P2.1:

- The decider, for change-ends, is the last game the rules allow (game number equals
  best-of). For best of 1 that is game 1.
- Deuce off ignores any golden point setting: first to the target wins. The admin wording
  "Deuce off (golden point at 20-all)" is plain deuce off.
- The compressed history joins games with a vertical bar, for example AABB|BBAA. Without
  a boundary a stored history cannot be replayed, because 21-19 and 19-21 would look the
  same.

Tests:
- 21-19 ends in every mode. 21-20 ends only with deuce off.
- Deuce on: 22-20 ends; 21-20 continues; with golden point 29, 29-29 then 30-29 ends.
- Target 15, deuce on, golden point 19: 20-19 ends.
- Best of 3: 1-1 in games leads to a decider; the match ends after the second game won.
- Change-ends flag fires once at 11 in the decider only.
- Point after match end changes nothing.
- Undo across a game boundary. Undo at 0-0 of game 1 does nothing.
- Replay of a valid history equals the live result; an impossible history is rejected.

## 2. Fixtures (league and groups)

Behaviour: given entries, matches per entry (a number or full) and a seed, produce
round-by-round pairings using the circle method.
- Shuffle the entry order with the seed first, so the draw position does not decide
  opponents.
- Odd number of entries: add a bye placeholder; pairings with the bye are dropped (that
  entry rests in that round).
- A number k takes the first k rounds; full takes all rounds.
- Also report the number of matches per entry, and a warning when counts differ by more
  than one (possible with odd group sizes and partial rounds).

Note from P2.1 and P2.2: with the circle method the spread cannot actually exceed one.
Each entry takes the bye at most once across the rounds produced, so counts differ by at
most one and the warning never fires for these inputs. It is implemented and reported
anyway, because a later draw method or a hand-edited group could break that property,
and an admin should hear about it before locking rather than after.

Tests:
- 8 entries, k = 4: 16 matches, every entry plays 4, no repeated pair.
- 8 entries, full: 28 matches, 7 each.
- 7 entries, k = 4: no entry plays itself or the bye; counts reported; warning rule applied.
- 2 entries: 1 match. 1 entry: none.
- Same seed gives the same output; a different seed gives a different order.

## 3. Group draw

Behaviour: given entries with strength (rating), optional seed number and optional side,
plus group count or group size, method, constraints and a seed, propose groups and a
balance report.
- Group sizes differ by at most one (46 entries in 6 groups: 8, 8, 8, 8, 7, 7).
- Snake: order by seed, then strength; deal left to right, then right to left, repeating.
- Pot random: split into pots of one row each by strength, shuffle within each pot with
  the seed, deal one per group per pot.
- Random: seeded shuffle, deal in order.
- Constraint "separate seeds": no two seeded entries share a group while groups are at
  least as many as seeds.
- Constraint "balance sides": within each group, side counts differ by at most one
  where the totals allow it.
- Constraints are satisfied by swapping entries within the same pot or strength tier,
  never by moving a strong entry into a weak tier.
- Balance report: per group average strength and side counts; overall spread (largest
  average minus smallest).
- Clear error when there are more groups than entries.

Tests:
- 46 entries, 6 groups: sizes 8, 8, 8, 8, 7, 7.
- 8 seeds, 8 groups, snake: one seed per group.
- 24 entries, half CSK and half S&C, 6 groups, balance sides: two of each per group.
- Same seed gives the same proposal.
- On a fixed set of entries, snake spread is not worse than random spread.

## 4. Rating

Purpose: a strength number per player for balanced draws.

Rules:
- Starting rating by level: A 1600, B 1400, C 1200, D 1000.
- Expected score for side A: 1 divided by (1 plus 10 to the power of (rating B minus
  rating A) divided by 400).
- After each rated match, each side changes by K times (actual minus expected), where
  actual is 1 for a win and 0 for a loss.
- K is 32 for players with fewer than 30 rated matches, 24 after that.
- Doubles: a side's rating is the average of its two players; both players receive the
  same change.
  Settled in P2.4: "the same change" means the change is not split or weighted between
  partners, each takes the full change for the side result, using their own K. Partners
  with the same experience therefore move identically. A newcomer partnered with a
  veteran moves further, which is what the K rule is for.
- Walkovers, retirements before the first point, and cancelled matches are not rated.
- Ratings update when a tournament closes, processing matches in finish order.
- Ratings can be recalculated from all history (used after a player merge).
- Entry strength at draw time is the player's rating, or the pair's average.

Tests:
- Equal ratings: winner gains 16 with K 32.
- Upset: lower-rated winner gains more than 16.
- Doubles: both partners change by the same amount.
- Walkover changes nothing.
- Full recalculation equals step-by-step results.

## 5. Standings

Behaviour: given entries, matches, the stage, the group, tie-break order and walkover
scoring, return a ranked table: played, won, lost, games for and against, points for and
against, point difference, rank, and a "tied" flag.
- Use only matches in that stage and group with status done, walkover or retired. Ignore
  everything else; never fail on unrelated matches.
- Walkover: the winner gets the win. "Full games" also credits the target score to zero
  for each game needed; "win only" adds no points.
- Retired: the winner gets the win; points as played.
- Tie-breaks in the configured order. Head-to-head applies only when exactly two
  entries are still tied; otherwise skip to the next tie-break.
- "Admin" as a tie-break marks remaining tied rows for an admin decision. If the group
  has admin tie decisions recorded, use them.
- Qualifier marks: the top qualifying ranks get a Q mark only once the group is finalized.
  Before that, the UI may show provisional marks.

Tests:
- Matches from another group or stage are ignored.
- Three-way tie on wins broken by point difference.
- Two-way tie broken by head-to-head when it comes first.
- Both walkover scoring modes; retirement mid-game.
- A group with no finished matches lists entries in seed order with zeros.
- Recorded admin tie decision overrides an unresolved tie.

## 6. Qualification

Behaviour: given the tables of all finalized groups in a stage and the qualification rule
(per group, best runners-up), return the qualifiers with group, group rank and overall seed.
- Take the top "per group" entries from each group.
- Then the best "best runners-up" entries at the next rank across groups, compared by
  win ratio, then point difference per match, then points for per match.
- Overall seed order: group winners (ordered by their record), then second places, and
  so on, then best runners-up.

Tests: 6 groups, top 2 plus 4 best thirds gives 16 qualifiers in the right seed order;
ties between thirds use the stated order.

## 7. Bracket with slot references

Behaviour: at draw lock, create every knockout match for the stage with slot references,
round, round name, bracket position, and whether a third-place match exists.
- Bracket size is the next power of two above the qualifier count. Byes go to the top
  seeds; a match against a bye is not created, and the seeded slot of the next round
  references the seed directly.
- Standard seeding uses seed references: 1 v 16, 8 v 9, 5 v 12, 4 v 13, 3 v 14, 6 v 11,
  7 v 10, 2 v 15 placement for a 16 bracket, and the same pattern for other sizes.
- Crossover seeding uses group-rank references: group winners in seeded positions, each
  runner-up placed in the half opposite its own group winner, and no two entries from
  the same group meet in the first knockout round.
- Later rounds reference "winner of" earlier matches. A third-place match references
  "loser of" both semifinals.
- Round names: 2 entries Final, 4 SF, 8 QF, 16 R16, otherwise "Round of N".

Tests:
- 8 qualifiers: 4 QF, 2 SF, 1 Final, plus 3rd place when enabled; every reference valid.
- 6 qualifiers: seeds 1 and 2 have byes; only 2 QF matches are created.
- 12 qualifiers from 6 groups with crossover: no same-group pair in the first round.
- Every non-final match is referenced exactly once by a later match (plus once by the
  third-place match for semifinals).

## 8. Resolver

Behaviour: given all matches, groups, entries and qualification rules of a category,
return for every match the resolved entry for each slot (or "pending" with a readable
label such as "Winner of M12" or "Group A1, 1st").
- Entry references resolve immediately.
- Group-rank references resolve only when that group is finalized, to the team the group's
  *table* ranks there (with any recorded tie decision applied), not the draw order.
- Seed references resolve only when every group in that stage *of that category* is
  finalized. Stage IDs ("groups", "ko") are the same in every category, so a stage is
  identified by category plus stage (`stageKey`); the seed list is likewise per category.
- `deriveTournamentState` builds the tables, the seed lists and the resolutions in one
  place, and the public pages, the referee queue and the control page all use it.
- Winner and loser references resolve when the referenced match has a result.
- Bye: the opposing slot is the winner of that pairing automatically.
- Corrections: because everything is derived, a corrected result changes every
  downstream resolution automatically.

Tests:
- Before group finalization: knockout slots pending with labels.
- After finalization: slots resolve to the right entries.
- A corrected quarterfinal result changes the semifinal slot.
- Chain of three rounds resolves correctly.

## 9. Playability and court queue

Playable: a match is playable when both slots resolve to entries, its status is
scheduled, and neither entry is currently in a live match. There is no rest rule: an
earlier version made an entry sit out some queue slots between matches, measured against
the planned order. When courts finished out of order a team that had already played a
later slot was told it needed more rest and the court was stuck, so it was removed.
Ready players should be able to play.

Queue building at draw lock:
- Order league and group matches by round, interleaving groups and categories.
- Assign courts round-robin in queue order. Knockout matches follow after the league
  matches of their category, in bracket order.
- The queue is a suggestion, not a sequence. A referee may start any playable match on
  their court (a player arrived late, a court finished early). Admin can still reorder
  and reassign.

Referee screen: lists every scheduled match on the court in queue order. Each one that
is playable has its own Start button; the rest show why ("Waiting for winner of M12",
"Arun & Bala are on court 2"). The first playable one is marked as the suggested next.

Tests: every match is assigned once; deterministic; a match is never held back because
its entries played recently; every scheduled match on a court is offered; a match is
refused only for an unresolved slot or an entry already on another court.

## 10. Conflict detection

Behaviour: compare each started or finished match's recorded played entries with the
current resolution of its slots. Any difference is a conflict with a readable message
("M21 was played by X, but the corrected bracket now says Y").
Also report: two live matches with the same entry; a match live on a court whose claim
has changed; queued referee writes rejected for a stale version (reported by the app).

Tests: correction of a feeder after the dependent match started produces exactly one
conflict; no conflicts in a clean tournament.

## 11. Templates

Behaviour: validate a template or imported JSON against the current schema version and
return clear errors (missing scoring rules, qualification larger than group size,
knockout without enough qualifiers, unknown tie-break). Export produces a file that
imports back to an identical template.

Tests: round trip export then import is identical; each validation error has a test.

## 12. Doomsday Showdown format

An optional format selected as the "Doomsday Showdown 5.0" template. Other formats are
unaffected: everything below is behind `redrawFrom` and `bestLoser`, which are absent
elsewhere.

Shape: 16 teams in four round-robin groups (top 3 go on), 12 teams redrawn into three
round-robin groups (top 2 go on), six teams in quarter-finals 1 v 6, 2 v 5, 3 v 4, then
two semi-finals and a final. Every match is one game to 21, no deuce.

Round 2 draw (`proposeRoundTwoGroups`): takes the four Round 1 groups' rankings and a
seed. A seeded shuffle assigns the four Round 1 groups to roles L0..L3 and decides which
Round 2 group each of three fixed shapes becomes. Each shape holds four teams from four
different Round 1 groups, and with four winners and three groups the shapes put two winners
in one group, so the seed decides which two share and where. The Round 2 groups are created
when an admin approves the proposal, not at the first draw lock, because they depend on
Round 1 results. The same step creates the Round 2 fixtures and the knockout rounds.

Knockout (`buildDoomsdayKnockout`): seeds are the Round 2 stage's overall seed order
(winners by record, then runners-up). SF1 is the winner of QF1 against the best losing
team; SF2 is the winners of QF2 and QF3.

Best losing team (`bestLoserOf` slot): resolves only when every quarter-final is decided.
The loser with the smallest margin (winner's points minus loser's, over the match) wins;
a tie goes to the team that finished higher in Round 2. A walkover counts as the widest
margin. Because it is a reference, a corrected quarter-final score changes the semi-final.
The best loser can be the loser of QF1, which means that semi-final repeats QF1.

Tests: Round 2 groups never repeat a Round 1 group and are reproducible from the seed;
over many seeds all six pairs of winners share a group; the bracket pairs 1 v 6, 2 v 5,
3 v 4; the best loser is pending until all three QFs finish, takes the smallest margin,
breaks ties by Round 2 finish, and follows a corrected score; Round 2 tables seed the
quarter-finals through `deriveTournamentState`.
