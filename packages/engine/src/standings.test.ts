import { describe, expect, it } from 'vitest';
import { computeStandings, type StandingsEntry, type StandingsMatch } from './standings.ts';
import type { ScoringRules, TieBreak } from './types/stage.ts';

// The describe names are the test cases listed in docs/ENGINE.md section 5, verbatim.

const rules: ScoringRules = {
  pointsToWin: 21,
  bestOf: 3,
  winBy2: true,
  goldenPointAt: 29,
  changeEndsAt: 11,
};

const STAGE = 's1';
const GROUP = 'g1';

const entry = (id: string, seed?: number): StandingsEntry =>
  seed === undefined ? { id } : { id, seed };

function done(
  entryA: string,
  entryB: string,
  games: readonly [number, number][],
): StandingsMatch {
  const aWins = games.filter(([a, b]) => a > b).length;
  const bWins = games.length - aWins;
  return {
    stageId: STAGE,
    groupId: GROUP,
    entryA,
    entryB,
    status: 'done',
    games,
    winner: aWins > bWins ? 'A' : 'B',
    rules,
  };
}

const order = (rows: readonly { entryId: string }[]): string[] => rows.map((r) => r.entryId);

const standard: TieBreak[] = ['wins', 'headToHead', 'pointDiff'];

describe('Matches from another group or stage are ignored.', () => {
  const entries = [entry('e1', 1), entry('e2', 2)];

  it('ignores a match from another group and another stage', () => {
    const result = computeStandings(
      entries,
      [
        { ...done('e1', 'e2', [[21, 10], [21, 10]]), groupId: 'other' },
        { ...done('e1', 'e2', [[21, 10], [21, 10]]), stageId: 'other' },
      ],
      { stageId: STAGE, groupId: GROUP, tieBreaks: standard, walkoverScoring: 'winOnly' },
    );
    expect(result.rows.every((row) => row.played === 0)).toBe(true);
  });

  it('does not fail on a match naming entries outside the group', () => {
    const result = computeStandings(
      entries,
      [done('ghost1', 'ghost2', [[21, 10], [21, 10]])],
      { stageId: STAGE, groupId: GROUP, tieBreaks: standard, walkoverScoring: 'winOnly' },
    );
    expect(result.rows).toHaveLength(2);
    expect(result.rows.every((row) => row.played === 0)).toBe(true);
  });

  it('ignores matches that are not yet finished', () => {
    const result = computeStandings(
      entries,
      [{ ...done('e1', 'e2', [[21, 10], [21, 10]]), status: 'live' }],
      { stageId: STAGE, groupId: GROUP, tieBreaks: standard, walkoverScoring: 'winOnly' },
    );
    expect(result.rows.every((row) => row.played === 0)).toBe(true);
  });
});

describe('Three-way tie on wins broken by point difference.', () => {
  // A cycle: each entry wins once, so wins cannot separate them and head-to-head does
  // not apply to three entries. Point difference decides.
  const entries = [entry('e1', 1), entry('e2', 2), entry('e3', 3)];
  const matches = [
    done('e1', 'e2', [[21, 10], [21, 10]]), // e1 +22
    done('e2', 'e3', [[21, 15], [21, 15]]), // e2 +12 here
    done('e3', 'e1', [[21, 19], [21, 19]]), // e3 +4 here
  ];

  const result = computeStandings(entries, matches, {
    stageId: STAGE,
    groupId: GROUP,
    tieBreaks: standard,
    walkoverScoring: 'winOnly',
  });

  it('leaves all three level on wins', () => {
    expect(result.rows.map((row) => row.won)).toEqual([1, 1, 1]);
  });

  it('ranks by point difference, skipping head-to-head for three entries', () => {
    // e1: +22 then -4 = +18. e2: -22 then +12 = -10. e3: -12 then +4 = -8.
    expect(order(result.rows)).toEqual(['e1', 'e3', 'e2']);
    expect(result.rows.map((row) => row.pointDifference)).toEqual([18, -8, -10]);
  });

  it('gives distinct ranks and no tied flags once separated', () => {
    expect(result.rows.map((row) => row.rank)).toEqual([1, 2, 3]);
    expect(result.rows.every((row) => !row.tied)).toBe(true);
    expect(result.needsAdminDecision).toBe(false);
  });
});

describe('Two-way tie broken by head-to-head when it comes first.', () => {
  const entries = [entry('e1', 1), entry('e2', 2), entry('e3', 3)];
  // e1 and e2 both win once. e2 has much the better point difference, but e1 beat e2.
  const matches = [
    done('e1', 'e2', [[21, 19], [21, 19]]),
    done('e2', 'e3', [[21, 5], [21, 5]]),
  ];

  it('puts the head-to-head winner first when head-to-head comes before point difference', () => {
    const result = computeStandings(entries, matches, {
      stageId: STAGE,
      groupId: GROUP,
      tieBreaks: ['wins', 'headToHead', 'pointDiff'],
      walkoverScoring: 'winOnly',
    });
    expect(order(result.rows).slice(0, 2)).toEqual(['e1', 'e2']);
  });

  it('puts the better point difference first when point difference comes before head-to-head', () => {
    const result = computeStandings(entries, matches, {
      stageId: STAGE,
      groupId: GROUP,
      tieBreaks: ['wins', 'pointDiff', 'headToHead'],
      walkoverScoring: 'winOnly',
    });
    expect(order(result.rows).slice(0, 2)).toEqual(['e2', 'e1']);
  });
});

describe('Both walkover scoring modes; retirement mid-game.', () => {
  const entries = [entry('e1', 1), entry('e2', 2)];
  const walkover: StandingsMatch = {
    stageId: STAGE,
    groupId: GROUP,
    entryA: 'e1',
    entryB: 'e2',
    status: 'walkover',
    games: [],
    winner: 'A',
    rules,
  };

  it('win only: the win counts and no points are added', () => {
    const result = computeStandings(entries, [walkover], {
      stageId: STAGE,
      groupId: GROUP,
      tieBreaks: standard,
      walkoverScoring: 'winOnly',
    });
    const [first, second] = result.rows;
    expect(first?.entryId).toBe('e1');
    expect(first?.won).toBe(1);
    expect(first?.played).toBe(1);
    expect(first?.pointsFor).toBe(0);
    expect(first?.gamesFor).toBe(0);
    expect(second?.lost).toBe(1);
    expect(second?.pointsAgainst).toBe(0);
  });

  it('full games: the winner is credited the target score to zero for each game needed', () => {
    const result = computeStandings(entries, [walkover], {
      stageId: STAGE,
      groupId: GROUP,
      tieBreaks: standard,
      walkoverScoring: 'fullGames',
    });
    const [first, second] = result.rows;
    // Best of 3 needs 2 games, so 21-0 twice.
    expect(first?.gamesFor).toBe(2);
    expect(first?.gamesAgainst).toBe(0);
    expect(first?.pointsFor).toBe(42);
    expect(first?.pointsAgainst).toBe(0);
    expect(first?.pointDifference).toBe(42);
    expect(second?.pointDifference).toBe(-42);
  });

  it('retirement: the win counts and points stand as played', () => {
    const retired: StandingsMatch = {
      stageId: STAGE,
      groupId: GROUP,
      entryA: 'e1',
      entryB: 'e2',
      status: 'retired',
      games: [
        [21, 19],
        [5, 11],
      ],
      winner: 'A',
      rules,
    };
    const result = computeStandings(entries, [retired], {
      stageId: STAGE,
      groupId: GROUP,
      tieBreaks: standard,
      walkoverScoring: 'fullGames',
    });
    const first = result.rows.find((row) => row.entryId === 'e1');
    expect(first?.won).toBe(1);
    expect(first?.pointsFor).toBe(26);
    expect(first?.pointsAgainst).toBe(30);
    expect(first?.pointDifference).toBe(-4);
    // The abandoned game counts to whoever had more points in it when play stopped.
    expect(first?.gamesFor).toBe(1);
    expect(first?.gamesAgainst).toBe(1);
  });
});

describe('A group with no finished matches lists entries in seed order with zeros.', () => {
  it('orders by seed and reports zeros', () => {
    const result = computeStandings(
      [entry('third', 3), entry('first', 1), entry('second', 2)],
      [],
      { stageId: STAGE, groupId: GROUP, tieBreaks: standard, walkoverScoring: 'winOnly' },
    );
    expect(order(result.rows)).toEqual(['first', 'second', 'third']);
    for (const row of result.rows) {
      expect(row).toMatchObject({
        played: 0,
        won: 0,
        lost: 0,
        gamesFor: 0,
        gamesAgainst: 0,
        pointsFor: 0,
        pointsAgainst: 0,
        pointDifference: 0,
      });
    }
  });

  it('marks everyone tied and shares the top rank', () => {
    const result = computeStandings([entry('a', 1), entry('b', 2)], [], {
      stageId: STAGE,
      groupId: GROUP,
      tieBreaks: standard,
      walkoverScoring: 'winOnly',
    });
    expect(result.rows.every((row) => row.tied)).toBe(true);
    expect(result.rows.map((row) => row.rank)).toEqual([1, 1]);
  });

  it('falls back to entry ID when seeds are absent', () => {
    const result = computeStandings([entry('zz'), entry('aa')], [], {
      stageId: STAGE,
      groupId: GROUP,
      tieBreaks: standard,
      walkoverScoring: 'winOnly',
    });
    expect(order(result.rows)).toEqual(['aa', 'zz']);
  });
});

describe('Recorded admin tie decision overrides an unresolved tie.', () => {
  const entries = [entry('e1', 1), entry('e2', 2)];

  it('asks for a decision when admin is the last tie-break and a tie remains', () => {
    const result = computeStandings(entries, [], {
      stageId: STAGE,
      groupId: GROUP,
      tieBreaks: ['wins', 'admin'],
      walkoverScoring: 'winOnly',
    });
    expect(result.needsAdminDecision).toBe(true);
    expect(result.rows.every((row) => row.tied)).toBe(true);
  });

  it('uses a recorded decision and resolves the tie', () => {
    const result = computeStandings(entries, [], {
      stageId: STAGE,
      groupId: GROUP,
      tieBreaks: ['wins', 'admin'],
      walkoverScoring: 'winOnly',
      tieDecisions: ['e2', 'e1'],
    });
    expect(order(result.rows)).toEqual(['e2', 'e1']);
    expect(result.rows.map((row) => row.rank)).toEqual([1, 2]);
    expect(result.rows.every((row) => !row.tied)).toBe(true);
    expect(result.needsAdminDecision).toBe(false);
  });

  it('ignores a decision that does not cover the tied entries', () => {
    const result = computeStandings(entries, [], {
      stageId: STAGE,
      groupId: GROUP,
      tieBreaks: ['wins', 'admin'],
      walkoverScoring: 'winOnly',
      tieDecisions: ['e1'],
    });
    expect(result.needsAdminDecision).toBe(true);
  });

  it('stops at admin, so a later tie-break cannot resolve the tie', () => {
    // e1 and e2 both win once, and point difference would separate them (+4 against
    // +28). With admin before it, the admin decides and pointDiff never applies.
    const three = [entry('e1', 1), entry('e2', 2), entry('e3', 3)];
    const matches = [
      done('e1', 'e2', [[21, 19], [21, 19]]),
      done('e2', 'e3', [[21, 5], [21, 5]]),
    ];
    const result = computeStandings(three, matches, {
      stageId: STAGE,
      groupId: GROUP,
      tieBreaks: ['wins', 'admin', 'pointDiff'],
      walkoverScoring: 'winOnly',
    });
    expect(result.needsAdminDecision).toBe(true);
    const tiedRows = result.rows.filter((row) => row.tied).map((row) => row.entryId);
    expect(tiedRows.sort()).toEqual(['e1', 'e2']);
  });

  it('leaves a tie unresolved and flagged when admin is not in the tie-break list', () => {
    const result = computeStandings(entries, [], {
      stageId: STAGE,
      groupId: GROUP,
      tieBreaks: ['wins', 'pointDiff'],
      walkoverScoring: 'winOnly',
    });
    expect(result.needsAdminDecision).toBe(false);
    expect(result.rows.every((row) => row.tied)).toBe(true);
  });
});

describe('Additional cases implied by the spec', () => {
  const entries = [entry('e1', 1), entry('e2', 2), entry('e3', 3)];

  it('counts games for and against from the recorded games', () => {
    const result = computeStandings(
      entries,
      [done('e1', 'e2', [[21, 10], [15, 21], [21, 18]])],
      { stageId: STAGE, groupId: GROUP, tieBreaks: standard, walkoverScoring: 'winOnly' },
    );
    const first = result.rows.find((row) => row.entryId === 'e1');
    expect(first?.gamesFor).toBe(2);
    expect(first?.gamesAgainst).toBe(1);
    expect(first?.pointsFor).toBe(57);
    expect(first?.pointsAgainst).toBe(49);
  });

  it('supports the remaining tie-breaks', () => {
    for (const tieBreak of ['pointsFor', 'gameDiff'] as const) {
      const result = computeStandings(
        entries,
        [done('e1', 'e2', [[21, 10], [21, 10]])],
        {
          stageId: STAGE,
          groupId: GROUP,
          tieBreaks: ['wins', tieBreak],
          walkoverScoring: 'winOnly',
        },
      );
      expect(result.rows).toHaveLength(3);
      expect(result.rows[0]?.entryId).toBe('e1');
    }
  });

  it('orders by wins before anything else when wins comes first', () => {
    const result = computeStandings(
      entries,
      [
        done('e1', 'e2', [[21, 19], [21, 19]]),
        done('e1', 'e3', [[21, 19], [21, 19]]),
        done('e2', 'e3', [[21, 2], [21, 2]]),
      ],
      { stageId: STAGE, groupId: GROUP, tieBreaks: standard, walkoverScoring: 'winOnly' },
    );
    expect(order(result.rows)).toEqual(['e1', 'e2', 'e3']);
    expect(result.rows.map((row) => row.won)).toEqual([2, 1, 0]);
  });

  it('treats an empty tie-break list as seed order', () => {
    const result = computeStandings(
      [entry('e2', 2), entry('e1', 1)],
      [done('e2', 'e1', [[21, 0], [21, 0]])],
      { stageId: STAGE, groupId: GROUP, tieBreaks: [], walkoverScoring: 'winOnly' },
    );
    expect(order(result.rows)).toEqual(['e1', 'e2']);
  });
});
