// Scoring (ENGINE.md section 1).
//
// Pure and deterministic: no Firebase, no clock, no randomness. The referee phone, the
// TV board, the admin replay view and the backup scripts all run this same code, which
// is the whole reason the engine exists (D-04).
//
// Three readings the document leaves open, decided here and recorded in ENGINE.md:
//
// 1. "The decider" for change-ends means `gameNo === bestOf`, the last game the rules
//    allow. For best of 1 that is game 1, matching the change-at-half convention.
// 2. Deuce off ignores `goldenPointAt` entirely: first to the target wins. The admin
//    wording maps "Deuce off (golden point at 20-all)" to plain deuce off, so the two
//    settings would otherwise contradict each other.
// 3. The compressed history joins games with "|". The stored field is one string, but a
//    history without game boundaries cannot be replayed: "AAA...BB" could be one game or
//    two, and a 21-19 game would be indistinguishable from 19-21 after a reload.

import type { MatchSide, ScorePair } from './types/common.ts';
import type { ScoringRules } from './types/stage.ts';

export interface MatchState {
  /** Current game score for side A. */
  readonly a: number;
  readonly b: number;
  /** Completed games, in order. A finished game is moved here and the score resets. */
  readonly games: readonly ScorePair[];
  /** 1-based game in progress, or the final game once the match is finished. */
  readonly gameNo: number;
  readonly finished: boolean;
  readonly winner: MatchSide | null;
  /**
   * One entry per game, the game in progress last, each a string of 'A' and 'B'.
   * This is the undo history and the source of the compressed history.
   */
  readonly history: readonly string[];
}

export interface MatchFlags {
  readonly gamePointA: boolean;
  readonly gamePointB: boolean;
  readonly matchPointA: boolean;
  readonly matchPointB: boolean;
  readonly deuce: boolean;
  readonly goldenPoint: boolean;
  /** True only at the moment a side first reaches the change-ends score in the decider. */
  readonly changeEndsNow: boolean;
}

/** Games a side must win to take the match: 1 of 1, 2 of 3, 3 of 5. */
export function gamesToWinMatch(rules: ScoringRules): number {
  return Math.floor(rules.bestOf / 2) + 1;
}

/** The highest score a side can reach, or null when deuce has no cap. */
function scoreCap(rules: ScoringRules): number | null {
  if (!rules.winBy2) return rules.pointsToWin;
  return rules.goldenPointAt === null ? null : rules.goldenPointAt + 1;
}

/** Whether this game score ends the game under these rules. */
export function isGameWon(rules: ScoringRules, a: number, b: number): boolean {
  const target = rules.pointsToWin;

  // Deuce off: first to the target, so 21-20 ends it.
  if (!rules.winBy2) return a >= target || b >= target;

  // Golden point: at G-all the next point wins, giving G+1.
  const cap = scoreCap(rules);
  if (cap !== null && (a >= cap || b >= cap)) return true;

  return (a >= target && a - b >= 2) || (b >= target && b - a >= 2);
}

function gamesWon(games: readonly ScorePair[]): { readonly a: number; readonly b: number } {
  let a = 0;
  let b = 0;
  for (const [gameA, gameB] of games) {
    if (gameA > gameB) a += 1;
    else b += 1;
  }
  return { a, b };
}

/** A match with no points played. Takes the rules so the signature matches its siblings. */
export function createMatchState(_rules: ScoringRules): MatchState {
  return { a: 0, b: 0, games: [], gameNo: 1, finished: false, winner: null, history: [''] };
}

/**
 * Applies one point and returns the new state, detecting game end and match end.
 * Points after the match has ended are ignored.
 */
export function applyPoint(
  rules: ScoringRules,
  state: MatchState,
  side: MatchSide,
): MatchState {
  if (state.finished) return state;

  const a = side === 'A' ? state.a + 1 : state.a;
  const b = side === 'B' ? state.b + 1 : state.b;

  const history = [...state.history];
  const current = history[history.length - 1] ?? '';
  history[history.length - 1] = current + side;

  if (!isGameWon(rules, a, b)) {
    return { ...state, a, b, history };
  }

  const games: readonly ScorePair[] = [...state.games, [a, b]];
  const won = gamesWon(games);
  const needed = gamesToWinMatch(rules);
  const winner: MatchSide | null = won.a >= needed ? 'A' : won.b >= needed ? 'B' : null;

  if (winner !== null) {
    // The match is over: the final game moves into `games` and no new game is opened.
    return { a: 0, b: 0, games, gameNo: state.gameNo, finished: true, winner, history };
  }

  return {
    a: 0,
    b: 0,
    games,
    gameNo: state.gameNo + 1,
    finished: false,
    winner: null,
    history: [...history, ''],
  };
}

/** Every point played so far, in order, ignoring game boundaries. */
function allPoints(state: MatchState): string {
  return state.history.join('');
}

function replaySequence(rules: ScoringRules, points: string): MatchState {
  let state = createMatchState(rules);
  for (const character of points) {
    state = applyPoint(rules, state, character === 'A' ? 'A' : 'B');
  }
  return state;
}

/**
 * Removes the last point, including across a game boundary: undoing at 0-0 of game 2
 * reopens game 1 at the score before its winning point. Undoing a finished match
 * reopens it. At 0-0 of game 1 there is nothing to undo.
 *
 * Implemented by replaying every point but the last, so game boundaries, the finished
 * flag and the winner are all rebuilt by the same code that set them. A match is at most
 * a few hundred points, so the cost is irrelevant and the correctness is free.
 */
export function undoPoint(rules: ScoringRules, state: MatchState): MatchState {
  const points = allPoints(state);
  if (points.length === 0) return state;
  return replaySequence(rules, points.slice(0, -1));
}

/** Flags for the referee screen and the TV board. */
export function matchFlags(rules: ScoringRules, state: MatchState): MatchFlags {
  const { a, b } = state;
  const live = !state.finished;

  const gamePointA = live && isGameWon(rules, a + 1, b);
  const gamePointB = live && isGameWon(rules, a, b + 1);

  const won = gamesWon(state.games);
  const needed = gamesToWinMatch(rules);

  const changeEndsAt = rules.changeEndsAt;
  const inDecider = state.gameNo === rules.bestOf;

  return {
    gamePointA,
    gamePointB,
    matchPointA: gamePointA && won.a + 1 >= needed,
    matchPointB: gamePointB && won.b + 1 >= needed,
    deuce: live && rules.winBy2 && a === b && a >= rules.pointsToWin - 1,
    goldenPoint:
      live && rules.winBy2 && rules.goldenPointAt !== null && a === rules.goldenPointAt && a === b,
    // Fires only as a side arrives at the score, so it is true at 11-10 and false at
    // 11-11 and 12-11. No extra state is needed to make it fire once.
    changeEndsNow:
      live &&
      inDecider &&
      changeEndsAt !== null &&
      ((a === changeEndsAt && b < changeEndsAt) || (b === changeEndsAt && a < changeEndsAt)),
  };
}

/** Whether a game score is reachable under these rules. */
export function validateGameScore(rules: ScoringRules, a: number, b: number): boolean {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return false;

  const target = rules.pointsToWin;

  if (!rules.winBy2) {
    // Nothing above the target is reachable, and both sides cannot reach it.
    if (a > target || b > target) return false;
    return !(a === target && b === target);
  }

  const cap = scoreCap(rules);
  if (cap !== null && (a > cap || b > cap)) return false;

  const high = Math.max(a, b);
  const low = Math.min(a, b);
  if (high <= target) return true;

  // Above the target is only reachable through deuce, where the scores were level at
  // target - 1, so they can never be more than two apart.
  if (high - low > 2) return false;
  if (low < target - 1) return false;
  if (cap !== null && high === cap && high - low !== 1) return false;
  return true;
}

export const HISTORY_GAME_SEPARATOR = '|';

/** The point history for storage: one string of 'A' and 'B' per game, joined by "|". */
export function compressHistory(state: MatchState): string {
  return state.history.join(HISTORY_GAME_SEPARATOR);
}

/**
 * Rebuilds a match from a compressed history, rejecting one that is impossible under
 * these rules. A corrupt or tampered history must not silently become a plausible
 * result: an admin replaying a match needs to know the record is wrong.
 */
export function replayHistory(rules: ScoringRules, compressed: string): MatchState {
  const segments = compressed.split(HISTORY_GAME_SEPARATOR);
  let state = createMatchState(rules);

  for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex += 1) {
    const segment = segments[segmentIndex] ?? '';
    const isLastSegment = segmentIndex === segments.length - 1;
    let gameEnded = false;

    for (let pointIndex = 0; pointIndex < segment.length; pointIndex += 1) {
      const character = segment[pointIndex];
      if (character !== 'A' && character !== 'B') {
        throw new Error(
          `History contains a character that is not A or B: "${String(character)}" ` +
            `in game ${segmentIndex + 1}`,
        );
      }
      if (state.finished) {
        throw new Error('History continues after the match was won');
      }
      if (gameEnded) {
        throw new Error(`History continues after game ${segmentIndex + 1} was won`);
      }

      const gamesBefore = state.games.length;
      state = applyPoint(rules, state, character);
      gameEnded = state.games.length > gamesBefore;
    }

    // Only the game in progress may be unfinished, and only if nothing follows it.
    if (!gameEnded && !isLastSegment) {
      throw new Error(`Game ${segmentIndex + 1} is incomplete but another game follows it`);
    }
  }

  return state;
}
