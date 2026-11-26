import { describe, expect, it } from 'vitest';
import {
  applyPoint,
  compressHistory,
  createMatchState,
  matchFlags,
  replayHistory,
  undoPoint,
  validateGameScore,
  type MatchState,
} from './scoring.ts';
import type { ScoringRules } from './types/stage.ts';

// The describe names below are the test cases listed in docs/ENGINE.md section 1,
// verbatim, so that "every listed test case exists by name" can be checked by reading
// the test output against the document.

/** BWF default (D-14). */
const bwf: ScoringRules = {
  pointsToWin: 21,
  bestOf: 3,
  winBy2: true,
  goldenPointAt: 29,
  changeEndsAt: 11,
};

/** "Deuce on, no cap" in the admin wording. */
const noCap: ScoringRules = { ...bwf, goldenPointAt: null };

/** "Deuce off (golden point at 20-all)". */
const deuceOff: ScoringRules = {
  pointsToWin: 21,
  bestOf: 3,
  winBy2: false,
  goldenPointAt: null,
  changeEndsAt: null,
};

/** Quick club template (D-14): 15 points, best of 1, deuce off. */
const club: ScoringRules = {
  pointsToWin: 15,
  bestOf: 1,
  winBy2: false,
  goldenPointAt: null,
  changeEndsAt: null,
};

const target15golden19: ScoringRules = {
  pointsToWin: 15,
  bestOf: 3,
  winBy2: true,
  goldenPointAt: 19,
  changeEndsAt: 8,
};

/** Applies a sequence such as "AABB" from a fresh state, or from `from`. */
function play(rules: ScoringRules, sequence: string, from?: MatchState): MatchState {
  let state = from ?? createMatchState(rules);
  for (const character of sequence) {
    state = applyPoint(rules, state, character === 'A' ? 'A' : 'B');
  }
  return state;
}

/** "ABABAB..." of `n` rallies each, so both sides reach `n`. */
const level = (n: number): string => 'AB'.repeat(n);

describe('21-19 ends in every mode. 21-20 ends only with deuce off.', () => {
  for (const [name, rules] of [
    ['deuce on, golden point 29', bwf],
    ['deuce on, no cap', noCap],
    ['deuce off', deuceOff],
  ] as const) {
    it(`21-19 ends the game with ${name}`, () => {
      const state = play(rules, level(19) + 'AA');
      expect(state.games).toEqual([[21, 19]]);
      expect(state.a).toBe(0);
      expect(state.b).toBe(0);
    });
  }

  it('21-20 ends the game with deuce off', () => {
    const state = play(deuceOff, level(20) + 'A');
    expect(state.games).toEqual([[21, 20]]);
  });

  for (const [name, rules] of [
    ['golden point 29', bwf],
    ['no cap', noCap],
  ] as const) {
    it(`21-20 does not end the game with deuce on, ${name}`, () => {
      const state = play(rules, level(20) + 'A');
      expect(state.games).toEqual([]);
      expect([state.a, state.b]).toEqual([21, 20]);
    });
  }
});

describe('Deuce on: 22-20 ends; 21-20 continues; with golden point 29, 29-29 then 30-29 ends.', () => {
  it('22-20 ends the game', () => {
    const state = play(noCap, level(20) + 'AA');
    expect(state.games).toEqual([[22, 20]]);
  });

  it('21-20 continues', () => {
    const state = play(noCap, level(20) + 'A');
    expect(state.games).toEqual([]);
    expect(state.finished).toBe(false);
  });

  it('with golden point 29, 29-29 does not end but 30-29 does', () => {
    const atGolden = play(bwf, level(29));
    expect([atGolden.a, atGolden.b]).toEqual([29, 29]);
    expect(atGolden.games).toEqual([]);

    const decided = applyPoint(bwf, atGolden, 'A');
    expect(decided.games).toEqual([[30, 29]]);
  });

  it('with no cap, 29-29 keeps going', () => {
    const state = play(noCap, level(29) + 'A');
    expect(state.games).toEqual([]);
    expect([state.a, state.b]).toEqual([30, 29]);
  });
});

describe('Target 15, deuce on, golden point 19: 20-19 ends.', () => {
  it('20-19 ends the game', () => {
    const state = play(target15golden19, level(19) + 'A');
    expect(state.games).toEqual([[20, 19]]);
  });

  it('17-15 also ends it, by the two-point margin', () => {
    const state = play(target15golden19, level(15) + 'AA');
    expect(state.games).toEqual([[17, 15]]);
  });
});

describe('Best of 3: 1-1 in games leads to a decider; the match ends after the second game won.', () => {
  it('reaches a decider at one game each, then ends', () => {
    const afterOne = play(bwf, 'A'.repeat(21));
    expect(afterOne.games).toEqual([[21, 0]]);
    expect(afterOne.gameNo).toBe(2);
    expect(afterOne.finished).toBe(false);

    const afterTwo = play(bwf, 'B'.repeat(21), afterOne);
    expect(afterTwo.gameNo).toBe(3);
    expect(afterTwo.finished).toBe(false);
    expect(afterTwo.winner).toBeNull();

    const afterThree = play(bwf, 'A'.repeat(21), afterTwo);
    expect(afterThree.finished).toBe(true);
    expect(afterThree.winner).toBe('A');
    expect(afterThree.games).toHaveLength(3);
  });

  it('a 2-0 match ends without a third game', () => {
    const state = play(bwf, 'A'.repeat(21) + 'A'.repeat(21));
    expect(state.finished).toBe(true);
    expect(state.winner).toBe('A');
    expect(state.games).toHaveLength(2);
  });

  it('best of 1 ends after a single game', () => {
    const state = play(club, 'A'.repeat(15));
    expect(state.finished).toBe(true);
    expect(state.winner).toBe('A');
    expect(state.games).toEqual([[15, 0]]);
  });
});

describe('Change-ends flag fires once at 11 in the decider only.', () => {
  /** Two games each won to love, so game 3 is the decider. */
  const intoDecider = (): MatchState => play(bwf, 'A'.repeat(21) + 'B'.repeat(21));

  it('does not fire in game 1', () => {
    const state = play(bwf, level(10) + 'A');
    expect([state.a, state.b]).toEqual([11, 10]);
    expect(matchFlags(bwf, state).changeEndsNow).toBe(false);
  });

  it('fires when a side first reaches 11 in the decider', () => {
    const state = play(bwf, level(10) + 'A', intoDecider());
    expect(state.gameNo).toBe(3);
    expect(matchFlags(bwf, state).changeEndsNow).toBe(true);
  });

  it('does not fire again later in the decider', () => {
    const atEleven = play(bwf, level(10) + 'A', intoDecider());
    const levelAtEleven = applyPoint(bwf, atEleven, 'B');
    expect([levelAtEleven.a, levelAtEleven.b]).toEqual([11, 11]);
    expect(matchFlags(bwf, levelAtEleven).changeEndsNow).toBe(false);

    const twelve = applyPoint(bwf, levelAtEleven, 'A');
    expect(matchFlags(bwf, twelve).changeEndsNow).toBe(false);
  });

  it('never fires when the rules set no change-ends score', () => {
    const state = play(deuceOff, level(10) + 'A');
    expect(matchFlags(deuceOff, state).changeEndsNow).toBe(false);
  });
});

describe('Point after match end changes nothing.', () => {
  it('ignores further points once the match is finished', () => {
    const finished = play(club, 'A'.repeat(15));
    expect(finished.finished).toBe(true);

    expect(applyPoint(club, finished, 'A')).toEqual(finished);
    expect(applyPoint(club, finished, 'B')).toEqual(finished);
  });
});

describe('Undo across a game boundary. Undo at 0-0 of game 1 does nothing.', () => {
  it('does nothing at 0-0 of game 1', () => {
    const fresh = createMatchState(bwf);
    expect(undoPoint(bwf, fresh)).toEqual(fresh);
  });

  it('undoes a point within a game', () => {
    const state = play(bwf, 'AAB');
    const undone = undoPoint(bwf, state);
    expect([undone.a, undone.b]).toEqual([2, 0]);
  });

  it('reopens the previous game when undoing at 0-0 of game 2', () => {
    const afterGameOne = play(bwf, level(19) + 'AA');
    expect(afterGameOne.gameNo).toBe(2);
    expect(afterGameOne.games).toEqual([[21, 19]]);

    const undone = undoPoint(bwf, afterGameOne);
    expect(undone.gameNo).toBe(1);
    expect(undone.games).toEqual([]);
    expect([undone.a, undone.b]).toEqual([20, 19]);
    expect(undone.finished).toBe(false);
  });

  it('reopens a finished match', () => {
    const finished = play(bwf, 'A'.repeat(21) + 'A'.repeat(21));
    expect(finished.finished).toBe(true);

    const undone = undoPoint(bwf, finished);
    expect(undone.finished).toBe(false);
    expect(undone.winner).toBeNull();
    expect(undone.games).toHaveLength(1);
    expect([undone.a, undone.b]).toEqual([20, 0]);
  });

  it('is multi-step, back to an empty match', () => {
    let state: MatchState = play(bwf, 'AABBA');
    for (let i = 0; i < 5; i += 1) state = undoPoint(bwf, state);
    expect(state).toEqual(createMatchState(bwf));
  });
});

describe('Replay of a valid history equals the live result; an impossible history is rejected.', () => {
  it('replays a finished match to the same state', () => {
    const live = play(bwf, level(19) + 'AA' + 'B'.repeat(21) + level(10) + 'A'.repeat(11));
    expect(live.finished).toBe(true);

    const replayed = replayHistory(bwf, compressHistory(live));
    expect(replayed).toEqual(live);
  });

  it('replays a match still in progress', () => {
    const live = play(bwf, 'A'.repeat(21) + 'ABBA');
    expect(replayHistory(bwf, compressHistory(live))).toEqual(live);
  });

  it('rejects a history that continues after a game has been won', () => {
    expect(() => replayHistory(bwf, 'A'.repeat(22))).toThrow(/game/i);
  });

  it('rejects a history that continues after the match has been won', () => {
    const won = 'A'.repeat(21) + '|' + 'A'.repeat(21);
    expect(() => replayHistory(bwf, `${won}|AB`)).toThrow(/match/i);
  });

  it('rejects a game segment that ends before the game was won', () => {
    expect(() => replayHistory(bwf, 'AAA|BBB')).toThrow(/incomplete|game/i);
  });

  it('rejects characters that are not A or B', () => {
    expect(() => replayHistory(bwf, 'AABXA')).toThrow(/character/i);
  });

  it('round-trips an empty match', () => {
    const fresh = createMatchState(bwf);
    expect(replayHistory(bwf, compressHistory(fresh))).toEqual(fresh);
  });
});

describe('Additional cases implied by the spec', () => {
  it('reports game point and match point', () => {
    const gamePoint = play(bwf, 'A'.repeat(20));
    const flags = matchFlags(bwf, gamePoint);
    expect(flags.gamePointA).toBe(true);
    expect(flags.gamePointB).toBe(false);
    // One game each way is needed for the match, so this is not match point yet.
    expect(flags.matchPointA).toBe(false);

    const oneGameUp = play(bwf, 'A'.repeat(21) + 'A'.repeat(20));
    expect(matchFlags(bwf, oneGameUp).matchPointA).toBe(true);
  });

  it('reports deuce and golden point', () => {
    const atTwenty = play(bwf, level(20));
    expect(matchFlags(bwf, atTwenty).deuce).toBe(true);
    expect(matchFlags(bwf, atTwenty).goldenPoint).toBe(false);

    const atGolden = play(bwf, level(29));
    expect(matchFlags(bwf, atGolden).goldenPoint).toBe(true);
  });

  it('never reports deuce when deuce is off', () => {
    const atTwenty = play(deuceOff, level(20));
    expect(matchFlags(deuceOff, atTwenty).deuce).toBe(false);
  });

  it('a point to the trailing side at game point does not end the game', () => {
    const state = play(bwf, 'A'.repeat(20) + 'B');
    expect(state.games).toEqual([]);
    expect([state.a, state.b]).toEqual([20, 1]);
  });

  it('validates scores against the rules', () => {
    expect(validateGameScore(bwf, 21, 19)).toBe(true);
    expect(validateGameScore(bwf, 30, 29)).toBe(true);
    expect(validateGameScore(bwf, -1, 0)).toBe(false);
    expect(validateGameScore(bwf, 1.5, 0)).toBe(false);
    // Above the golden-point cap.
    expect(validateGameScore(bwf, 31, 29)).toBe(false);
    // Deuce on: the game would have ended at 21-19, so 23-19 is unreachable.
    expect(validateGameScore(bwf, 23, 19)).toBe(false);
    // Deuce off: nothing above the target is reachable.
    expect(validateGameScore(deuceOff, 22, 20)).toBe(false);
    expect(validateGameScore(deuceOff, 21, 21)).toBe(false);
  });
});
