import { describe, expect, it } from 'vitest';
import {
  STARTING_RATINGS,
  applyRatedMatch,
  expectedScore,
  isRatedMatch,
  kFactor,
  recalculateRatings,
  startingRating,
  type PlayerRating,
  type RatedMatch,
} from './rating.ts';
import type { Level } from './types/common.ts';

// The describe names are the test cases listed in docs/ENGINE.md section 4, verbatim.

const at = (rating: number, ratingMatches = 0): PlayerRating => ({ rating, ratingMatches });

const singles = (a: string, b: string, winner: 'A' | 'B'): RatedMatch => ({
  sideA: [a],
  sideB: [b],
  winner,
  status: 'done',
  pointsPlayed: true,
});

describe('Equal ratings: winner gains 16 with K 32.', () => {
  const ratings = new Map([
    ['x', at(1400)],
    ['y', at(1400)],
  ]);

  it('gives the winner 16 and the loser minus 16', () => {
    const after = applyRatedMatch(ratings, singles('x', 'y', 'A'));
    expect(after.get('x')?.rating).toBeCloseTo(1416, 10);
    expect(after.get('y')?.rating).toBeCloseTo(1384, 10);
  });

  it('counts the rated match for both players', () => {
    const after = applyRatedMatch(ratings, singles('x', 'y', 'A'));
    expect(after.get('x')?.ratingMatches).toBe(1);
    expect(after.get('y')?.ratingMatches).toBe(1);
  });

  it('uses K 24 once a player has 30 rated matches', () => {
    const experienced = new Map([
      ['x', at(1400, 30)],
      ['y', at(1400, 30)],
    ]);
    const after = applyRatedMatch(experienced, singles('x', 'y', 'A'));
    expect(after.get('x')?.rating).toBeCloseTo(1412, 10);
  });

  it('exposes the K rule directly', () => {
    expect(kFactor(0)).toBe(32);
    expect(kFactor(29)).toBe(32);
    expect(kFactor(30)).toBe(24);
    expect(kFactor(500)).toBe(24);
  });

  it('expects a level score between equal ratings', () => {
    expect(expectedScore(1400, 1400)).toBeCloseTo(0.5, 10);
    expect(expectedScore(1800, 1400)).toBeCloseTo(0.909, 3);
    expect(expectedScore(1400, 1800)).toBeCloseTo(0.091, 3);
  });
});

describe('Upset: lower-rated winner gains more than 16.', () => {
  it('gains about 29 when 400 points below', () => {
    const ratings = new Map([
      ['weak', at(1200)],
      ['strong', at(1600)],
    ]);
    const after = applyRatedMatch(ratings, singles('weak', 'strong', 'A'));
    const gain = (after.get('weak')?.rating ?? 0) - 1200;
    expect(gain).toBeGreaterThan(16);
    expect(gain).toBeCloseTo(29.09, 1);
  });

  it('gives the favourite little for winning as expected', () => {
    const ratings = new Map([
      ['strong', at(1600)],
      ['weak', at(1200)],
    ]);
    const after = applyRatedMatch(ratings, singles('strong', 'weak', 'A'));
    const gain = (after.get('strong')?.rating ?? 0) - 1600;
    expect(gain).toBeLessThan(16);
    expect(gain).toBeCloseTo(2.91, 1);
  });

  it('is zero sum for a singles match at equal K', () => {
    const ratings = new Map([
      ['weak', at(1200)],
      ['strong', at(1600)],
    ]);
    const after = applyRatedMatch(ratings, singles('weak', 'strong', 'A'));
    const total = (after.get('weak')?.rating ?? 0) + (after.get('strong')?.rating ?? 0);
    expect(total).toBeCloseTo(2800, 10);
  });
});

describe('Doubles: both partners change by the same amount.', () => {
  const doubles: RatedMatch = {
    sideA: ['a1', 'a2'],
    sideB: ['b1', 'b2'],
    winner: 'A',
    status: 'done',
    pointsPlayed: true,
  };

  it('moves both winners by the same amount and both losers likewise', () => {
    const ratings = new Map([
      ['a1', at(1400)],
      ['a2', at(1400)],
      ['b1', at(1400)],
      ['b2', at(1400)],
    ]);
    const after = applyRatedMatch(ratings, doubles);
    expect(after.get('a1')?.rating).toBeCloseTo(1416, 10);
    expect(after.get('a2')?.rating).toBeCloseTo(1416, 10);
    expect(after.get('b1')?.rating).toBeCloseTo(1384, 10);
    expect(after.get('b2')?.rating).toBeCloseTo(1384, 10);
  });

  it('uses the average of a pair as the side rating', () => {
    // Side A averages 1400, so this is the same contest as 1400 against 1400.
    const ratings = new Map([
      ['a1', at(1600)],
      ['a2', at(1200)],
      ['b1', at(1400)],
      ['b2', at(1400)],
    ]);
    const after = applyRatedMatch(ratings, doubles);
    expect((after.get('a1')?.rating ?? 0) - 1600).toBeCloseTo(16, 10);
    expect((after.get('a2')?.rating ?? 0) - 1200).toBeCloseTo(16, 10);
  });

  it('uses the average and not the sum of a pair', () => {
    // 1600+1600 against 1200+1200. By average that is 1600 against 1200, so the
    // favourites gain 32 * (1 - 0.909) = 2.91. By sum it would be 3200 against 2400,
    // giving 0.32, so this is what distinguishes the two readings.
    const ratings = new Map([
      ['a1', at(1600)],
      ['a2', at(1600)],
      ['b1', at(1200)],
      ['b2', at(1200)],
    ]);
    const after = applyRatedMatch(ratings, doubles);
    expect((after.get('a1')?.rating ?? 0) - 1600).toBeCloseTo(2.91, 2);
    expect((after.get('b1')?.rating ?? 0) - 1200).toBeCloseTo(-2.91, 2);
  });

  it('gives partners different amounts only when their K differs', () => {
    const ratings = new Map([
      ['a1', at(1400, 0)],
      ['a2', at(1400, 30)],
      ['b1', at(1400, 0)],
      ['b2', at(1400, 0)],
    ]);
    const after = applyRatedMatch(ratings, doubles);
    expect((after.get('a1')?.rating ?? 0) - 1400).toBeCloseTo(16, 10);
    expect((after.get('a2')?.rating ?? 0) - 1400).toBeCloseTo(12, 10);
  });
});

describe('Walkover changes nothing.', () => {
  const ratings = new Map([
    ['x', at(1400)],
    ['y', at(1400)],
  ]);

  it('leaves ratings and counts untouched for a walkover', () => {
    const after = applyRatedMatch(ratings, { ...singles('x', 'y', 'A'), status: 'walkover' });
    expect(after.get('x')).toEqual(at(1400));
    expect(after.get('y')).toEqual(at(1400));
  });

  it('does not rate a retirement before the first point', () => {
    const after = applyRatedMatch(ratings, {
      ...singles('x', 'y', 'A'),
      status: 'retired',
      pointsPlayed: false,
    });
    expect(after.get('x')).toEqual(at(1400));
  });

  it('does rate a retirement after play started', () => {
    const after = applyRatedMatch(ratings, {
      ...singles('x', 'y', 'A'),
      status: 'retired',
      pointsPlayed: true,
    });
    expect(after.get('x')?.rating).toBeCloseTo(1416, 10);
  });

  it('does not rate cancelled, scheduled or live matches', () => {
    for (const status of ['cancelled', 'scheduled', 'live'] as const) {
      expect(isRatedMatch({ ...singles('x', 'y', 'A'), status })).toBe(false);
    }
    expect(isRatedMatch(singles('x', 'y', 'A'))).toBe(true);
  });
});

describe('Full recalculation equals step-by-step results.', () => {
  const levels = new Map<string, Level>([
    ['p1', 'A'],
    ['p2', 'B'],
    ['p3', 'C'],
    ['p4', 'D'],
  ]);

  const matches: RatedMatch[] = [
    singles('p1', 'p2', 'A'),
    singles('p3', 'p4', 'B'),
    { ...singles('p2', 'p3', 'A'), status: 'walkover' },
    singles('p1', 'p4', 'B'),
    { ...singles('p2', 'p4', 'A'), status: 'retired', pointsPlayed: true },
  ];

  it('matches a step-by-step application in the same order', () => {
    let stepwise = new Map<string, PlayerRating>(
      [...levels].map(([id, level]) => [id, at(startingRating(level))]),
    );
    for (const match of matches) stepwise = applyRatedMatch(stepwise, match);

    expect(recalculateRatings(levels, matches)).toEqual(stepwise);
  });

  it('starts every player from the rating for their level', () => {
    const result = recalculateRatings(levels, []);
    expect(result.get('p1')?.rating).toBe(1600);
    expect(result.get('p2')?.rating).toBe(1400);
    expect(result.get('p3')?.rating).toBe(1200);
    expect(result.get('p4')?.rating).toBe(1000);
    expect(result.get('p1')?.ratingMatches).toBe(0);
  });

  it('depends on the order matches are processed in', () => {
    const forwards = recalculateRatings(levels, matches);
    const backwards = recalculateRatings(levels, [...matches].reverse());
    expect(forwards).not.toEqual(backwards);
  });

  it('exposes the starting ratings by level', () => {
    expect(STARTING_RATINGS).toEqual({ A: 1600, B: 1400, C: 1200, D: 1000 });
  });
});

describe('Additional cases implied by the spec', () => {
  it('leaves the caller map untouched', () => {
    const ratings = new Map([
      ['x', at(1400)],
      ['y', at(1400)],
    ]);
    applyRatedMatch(ratings, singles('x', 'y', 'A'));
    expect(ratings.get('x')).toEqual(at(1400));
  });

  it('fails clearly when a player is missing a rating', () => {
    const ratings = new Map([['x', at(1400)]]);
    expect(() => applyRatedMatch(ratings, singles('x', 'missing', 'A'))).toThrow(/missing/);
  });

  it('gives an unknown player in recalculation the C baseline and says so', () => {
    const result = recalculateRatings(new Map(), [singles('u1', 'u2', 'A')]);
    expect(result.get('u1')?.rating).toBeGreaterThan(1200);
    expect(result.get('u2')?.rating).toBeLessThan(1200);
  });
});
