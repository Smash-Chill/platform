import { describe, expect, it } from 'vitest';
import { generateFixtures, type FixtureMatch } from './fixtures.ts';

// The describe names are the test cases listed in docs/ENGINE.md section 2, verbatim.

const entries = (n: number): string[] =>
  Array.from({ length: n }, (_, i) => `e${String(i + 1)}`);

/** Unordered pair key, so e1-e2 and e2-e1 count as the same pairing. */
const pairKey = (m: FixtureMatch): string => [m.a, m.b].sort().join('-');

function playCounts(matches: readonly FixtureMatch[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const m of matches) {
    counts[m.a] = (counts[m.a] ?? 0) + 1;
    counts[m.b] = (counts[m.b] ?? 0) + 1;
  }
  return counts;
}

describe('8 entries, k = 4: 16 matches, every entry plays 4, no repeated pair.', () => {
  const report = generateFixtures(entries(8), 4, 1234);

  it('produces 16 matches', () => {
    expect(report.matches).toHaveLength(16);
  });

  it('gives every entry exactly 4 matches', () => {
    expect(Object.values(report.matchesPerEntry)).toEqual(Array(8).fill(4));
    expect(report.matchesPerEntry).toEqual(
      Object.fromEntries(entries(8).map((e) => [e, 4])),
    );
  });

  it('repeats no pair', () => {
    const keys = report.matches.map(pairKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('never pairs an entry with itself', () => {
    for (const m of report.matches) expect(m.a).not.toBe(m.b);
  });

  it('uses 4 rounds, each with 4 matches', () => {
    expect(report.rounds).toBe(4);
    for (let round = 1; round <= 4; round += 1) {
      expect(report.matches.filter((m) => m.round === round)).toHaveLength(4);
    }
  });
});

describe('8 entries, full: 28 matches, 7 each.', () => {
  const report = generateFixtures(entries(8), 'full', 99);

  it('produces 28 matches over 7 rounds', () => {
    expect(report.matches).toHaveLength(28);
    expect(report.rounds).toBe(7);
  });

  it('gives every entry 7 matches', () => {
    expect(Object.values(report.matchesPerEntry)).toEqual(Array(8).fill(7));
  });

  it('is a complete round robin: every pair exactly once', () => {
    const keys = report.matches.map(pairKey);
    expect(new Set(keys).size).toBe(28);
  });
});

describe('7 entries, k = 4: no entry plays itself or the bye; counts reported; warning rule applied.', () => {
  const report = generateFixtures(entries(7), 4, 7);

  it('drops the bye pairing, leaving 3 matches per round', () => {
    expect(report.matches).toHaveLength(12);
    for (let round = 1; round <= 4; round += 1) {
      expect(report.matches.filter((m) => m.round === round)).toHaveLength(3);
    }
  });

  it('never includes the bye placeholder or a self pairing', () => {
    const known = new Set(entries(7));
    for (const m of report.matches) {
      expect(known.has(m.a)).toBe(true);
      expect(known.has(m.b)).toBe(true);
      expect(m.a).not.toBe(m.b);
    }
  });

  it('reports counts for every entry, including those that rested', () => {
    expect(Object.keys(report.matchesPerEntry).sort()).toEqual(entries(7).sort());
    const counts = Object.values(report.matchesPerEntry);
    expect(counts.reduce((sum, n) => sum + n, 0)).toBe(24);
    // Four entries rest once in four rounds, so three play 4 and four play 3.
    expect(counts.filter((n) => n === 4)).toHaveLength(3);
    expect(counts.filter((n) => n === 3)).toHaveLength(4);
  });

  it('applies the warning rule: counts differ by one, which is not a warning', () => {
    expect(report.countSpread).toBe(1);
    expect(report.warning).toBeNull();
  });

  it('counts the matches it reports', () => {
    expect(playCounts(report.matches)).toEqual(report.matchesPerEntry);
  });
});

describe('2 entries: 1 match. 1 entry: none.', () => {
  it('pairs two entries once', () => {
    const report = generateFixtures(entries(2), 'full', 5);
    expect(report.matches).toHaveLength(1);
    expect(report.rounds).toBe(1);
    expect(pairKey(report.matches[0] as FixtureMatch)).toBe('e1-e2');
  });

  it('produces nothing for a single entry', () => {
    const report = generateFixtures(entries(1), 'full', 5);
    expect(report.matches).toEqual([]);
    expect(report.matchesPerEntry).toEqual({ e1: 0 });
  });

  it('produces nothing for no entries', () => {
    const report = generateFixtures([], 'full', 5);
    expect(report.matches).toEqual([]);
    expect(report.rounds).toBe(0);
  });
});

describe('Same seed gives the same output; a different seed gives a different order.', () => {
  it('is deterministic for one seed', () => {
    const a = generateFixtures(entries(8), 'full', 4242);
    const b = generateFixtures(entries(8), 'full', 4242);
    expect(a).toEqual(b);
  });

  it('orders differently for a different seed', () => {
    const a = generateFixtures(entries(8), 'full', 1);
    const b = generateFixtures(entries(8), 'full', 2);
    expect(a.matches).not.toEqual(b.matches);
    // The same pairs exist in a full round robin; it is the schedule that differs.
    expect(new Set(a.matches.map(pairKey))).toEqual(new Set(b.matches.map(pairKey)));
  });

  it('does not let the draw position decide opponents: round 1 differs by seed', () => {
    const roundOne = (seed: number): string[] =>
      generateFixtures(entries(8), 1, seed).matches.map(pairKey).sort();
    // At least one of a few seeds must differ from seed 1, or the shuffle is not working.
    const base = roundOne(1);
    const others = [2, 3, 4, 5].map(roundOne);
    expect(others.some((other) => other.join() !== base.join())).toBe(true);
  });
});

describe('Additional cases implied by the spec', () => {
  it('caps k at the number of rounds available', () => {
    const report = generateFixtures(entries(4), 99, 1);
    expect(report.rounds).toBe(3);
    expect(report.matches).toHaveLength(6);
  });

  it('treats k = 0 as no matches', () => {
    const report = generateFixtures(entries(4), 0, 1);
    expect(report.matches).toEqual([]);
    expect(report.rounds).toBe(0);
  });

  it('leaves the caller list untouched', () => {
    const list = entries(5);
    const copy = [...list];
    generateFixtures(list, 'full', 1);
    expect(list).toEqual(copy);
  });
});
