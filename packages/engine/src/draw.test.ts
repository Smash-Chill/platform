import { describe, expect, it } from 'vitest';
import { proposeGroups, type DrawEntry } from './draw.ts';
import type { DrawConstraints } from './types/stage.ts';

// The describe names are the test cases listed in docs/ENGINE.md section 3, verbatim.

const noConstraints: DrawConstraints = { separateSeeds: false, balanceSides: false };

/** `n` entries, strongest first, with no seeds and no sides. */
function plainEntries(n: number): DrawEntry[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `e${String(i + 1)}`,
    strength: 2000 - i * 10,
  }));
}

const sizesOf = (groups: readonly (readonly string[])[]): number[] => groups.map((g) => g.length);

const allIds = (groups: readonly (readonly string[])[]): string[] => groups.flat().sort();

describe('46 entries, 6 groups: sizes 8, 8, 8, 8, 7, 7.', () => {
  const proposal = proposeGroups(plainEntries(46), {
    groupCount: 6,
    method: 'snake',
    constraints: noConstraints,
    seed: 1,
  });

  it('produces those sizes', () => {
    expect(sizesOf(proposal.groups)).toEqual([8, 8, 8, 8, 7, 7]);
  });

  it('places every entry exactly once', () => {
    expect(allIds(proposal.groups)).toEqual(plainEntries(46).map((e) => e.id).sort());
  });

  it('reports one row per group plus an overall spread', () => {
    expect(proposal.report.groups).toHaveLength(6);
    expect(proposal.report.groups.map((g) => g.size)).toEqual([8, 8, 8, 8, 7, 7]);
    expect(proposal.report.spread).toBeGreaterThanOrEqual(0);
  });
});

describe('8 seeds, 8 groups, snake: one seed per group.', () => {
  const entries: DrawEntry[] = [
    ...Array.from({ length: 8 }, (_, i) => ({
      id: `seed${String(i + 1)}`,
      strength: 2000 - i,
      seed: i + 1,
    })),
    ...Array.from({ length: 24 }, (_, i) => ({
      id: `rest${String(i + 1)}`,
      strength: 1500 - i * 10,
    })),
  ];

  const proposal = proposeGroups(entries, {
    groupCount: 8,
    method: 'snake',
    constraints: { separateSeeds: true, balanceSides: false },
    seed: 3,
  });

  it('puts exactly one seeded entry in each group', () => {
    for (const group of proposal.groups) {
      const seeded = group.filter((id) => id.startsWith('seed'));
      expect(seeded).toHaveLength(1);
    }
  });

  it('reports no seed warning', () => {
    expect(proposal.report.warnings).toEqual([]);
  });

  it('still places all 32 entries', () => {
    expect(allIds(proposal.groups)).toHaveLength(32);
    expect(sizesOf(proposal.groups)).toEqual(Array(8).fill(4));
  });
});

describe('24 entries, half CSK and half S&C, 6 groups, balance sides: two of each per group.', () => {
  // Sides alternate down the strength order, so every pot of six holds three of each.
  const entries: DrawEntry[] = Array.from({ length: 24 }, (_, i) => ({
    id: `e${String(i + 1)}`,
    strength: 2000 - i * 10,
    side: i % 2 === 0 ? 'CSK' : 'S&C',
  }));

  for (const method of ['snake', 'potRandom', 'random'] as const) {
    it(`balances to two of each per group with ${method}`, () => {
      const proposal = proposeGroups(entries, {
        groupCount: 6,
        method,
        constraints: { separateSeeds: false, balanceSides: true },
        seed: 11,
      });

      expect(sizesOf(proposal.groups)).toEqual(Array(6).fill(4));
      for (const row of proposal.report.groups) {
        expect(row.sideCounts).toEqual({ CSK: 2, 'S&C': 2 });
      }
      expect(proposal.report.warnings).toEqual([]);
    });
  }

  it('leaves sides alone when the constraint is off', () => {
    const proposal = proposeGroups(entries, {
      groupCount: 6,
      method: 'snake',
      constraints: noConstraints,
      seed: 11,
    });
    expect(sizesOf(proposal.groups)).toEqual(Array(6).fill(4));
  });

  it('warns when the totals do not allow balance', () => {
    const lopsided: DrawEntry[] = Array.from({ length: 12 }, (_, i) => ({
      id: `e${String(i + 1)}`,
      strength: 1000 - i,
      side: i < 11 ? 'CSK' : 'S&C',
    }));
    const proposal = proposeGroups(lopsided, {
      groupCount: 3,
      method: 'snake',
      constraints: { separateSeeds: false, balanceSides: true },
      seed: 2,
    });
    expect(proposal.report.warnings.join(' ')).toMatch(/side/i);
  });
});

describe('Same seed gives the same proposal.', () => {
  for (const method of ['snake', 'potRandom', 'random'] as const) {
    it(`is deterministic with ${method}`, () => {
      const options = {
        groupCount: 6,
        method,
        constraints: { separateSeeds: true, balanceSides: true },
        seed: 777,
      } as const;
      expect(proposeGroups(plainEntries(46), options)).toEqual(
        proposeGroups(plainEntries(46), options),
      );
    });
  }

  it('gives a different arrangement for a different seed with a random method', () => {
    const base = proposeGroups(plainEntries(46), {
      groupCount: 6,
      method: 'random',
      constraints: noConstraints,
      seed: 1,
    });
    const other = proposeGroups(plainEntries(46), {
      groupCount: 6,
      method: 'random',
      constraints: noConstraints,
      seed: 2,
    });
    expect(base.groups).not.toEqual(other.groups);
  });
});

describe('On a fixed set of entries, snake spread is not worse than random spread.', () => {
  const entries = plainEntries(46);

  it('snake is at least as balanced as random', () => {
    const snake = proposeGroups(entries, {
      groupCount: 6,
      method: 'snake',
      constraints: noConstraints,
      seed: 42,
    });
    const random = proposeGroups(entries, {
      groupCount: 6,
      method: 'random',
      constraints: noConstraints,
      seed: 42,
    });
    expect(snake.report.spread).toBeLessThanOrEqual(random.report.spread);
  });

  it('snake is at least as balanced as random across several seeds', () => {
    for (const seed of [1, 2, 3, 7, 99]) {
      const snake = proposeGroups(entries, {
        groupCount: 6,
        method: 'snake',
        constraints: noConstraints,
        seed,
      });
      const random = proposeGroups(entries, {
        groupCount: 6,
        method: 'random',
        constraints: noConstraints,
        seed,
      });
      expect(snake.report.spread).toBeLessThanOrEqual(random.report.spread);
    }
  });
});

describe('Additional cases implied by the spec', () => {
  it('gives a clear error when there are more groups than entries', () => {
    expect(() =>
      proposeGroups(plainEntries(3), {
        groupCount: 5,
        method: 'snake',
        constraints: noConstraints,
        seed: 1,
      }),
    ).toThrow(/more groups than entries/i);
  });

  it('derives the group count from a group size', () => {
    const proposal = proposeGroups(plainEntries(46), {
      groupSize: 8,
      method: 'snake',
      constraints: noConstraints,
      seed: 1,
    });
    // 46 entries at 8 per group needs 6 groups, which then even out to 8,8,8,8,7,7.
    expect(sizesOf(proposal.groups)).toEqual([8, 8, 8, 8, 7, 7]);
  });

  it('rejects a draw that sets neither group count nor group size', () => {
    expect(() =>
      proposeGroups(plainEntries(8), {
        method: 'snake',
        constraints: noConstraints,
        seed: 1,
      }),
    ).toThrow(/groupCount|groupSize/);
  });

  it('warns rather than failing when seeds outnumber groups', () => {
    const entries: DrawEntry[] = Array.from({ length: 8 }, (_, i) => ({
      id: `e${String(i + 1)}`,
      strength: 2000 - i,
      seed: i + 1,
    }));
    const proposal = proposeGroups(entries, {
      groupCount: 2,
      method: 'snake',
      constraints: { separateSeeds: true, balanceSides: false },
      seed: 1,
    });
    expect(proposal.report.warnings.join(' ')).toMatch(/seed/i);
    expect(allIds(proposal.groups)).toHaveLength(8);
  });

  it('reports average strength per group', () => {
    const proposal = proposeGroups(plainEntries(8), {
      groupCount: 2,
      method: 'snake',
      constraints: noConstraints,
      seed: 1,
    });
    for (const row of proposal.report.groups) {
      expect(row.averageStrength).toBeGreaterThan(0);
    }
    const averages = proposal.report.groups.map((g) => g.averageStrength);
    expect(proposal.report.spread).toBeCloseTo(
      Math.max(...averages) - Math.min(...averages),
      6,
    );
  });

  it('deals snake left to right, then right to left', () => {
    // Strengths 2000, 1990, ... so the serpentine must pair the strongest with the
    // weakest of each pass. Eight entries in two groups gives an exactly even split,
    // which plain left-to-right dealing does not: that would make 7880 against 7840.
    const proposal = proposeGroups(plainEntries(8), {
      groupCount: 2,
      method: 'snake',
      constraints: noConstraints,
      seed: 1,
    });
    expect(proposal.groups[0]).toEqual(['e1', 'e4', 'e5', 'e8']);
    expect(proposal.groups[1]).toEqual(['e2', 'e3', 'e6', 'e7']);
    expect(proposal.report.spread).toBe(0);
  });

  it('handles a single group', () => {
    const proposal = proposeGroups(plainEntries(5), {
      groupCount: 1,
      method: 'snake',
      constraints: noConstraints,
      seed: 1,
    });
    expect(sizesOf(proposal.groups)).toEqual([5]);
    expect(proposal.report.spread).toBe(0);
  });

  it('ignores entries with no side when balancing sides', () => {
    const mixed: DrawEntry[] = [
      { id: 'a', strength: 100, side: 'CSK' },
      { id: 'b', strength: 90 },
      { id: 'c', strength: 80, side: 'S&C' },
      { id: 'd', strength: 70 },
    ];
    const proposal = proposeGroups(mixed, {
      groupCount: 2,
      method: 'snake',
      constraints: { separateSeeds: false, balanceSides: true },
      seed: 1,
    });
    expect(allIds(proposal.groups)).toEqual(['a', 'b', 'c', 'd']);
    const counted = proposal.report.groups.flatMap((g) => Object.values(g.sideCounts));
    expect(counted.reduce((s, n) => s + n, 0)).toBe(2);
  });
});
