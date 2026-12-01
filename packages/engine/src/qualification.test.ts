import { describe, expect, it } from 'vitest';
import { computeQualifiers, type GroupTable } from './qualification.ts';
import type { StandingsRow } from './standings.ts';

// The describe name is the test case listed in docs/ENGINE.md section 6, verbatim.

interface RowInput {
  readonly id: string;
  readonly rank: number;
  readonly played: number;
  readonly won: number;
  readonly pointsFor: number;
  readonly pointsAgainst: number;
  readonly tied?: boolean;
}

function row(input: RowInput): StandingsRow {
  return {
    entryId: input.id,
    played: input.played,
    won: input.won,
    lost: input.played - input.won,
    gamesFor: 0,
    gamesAgainst: 0,
    pointsFor: input.pointsFor,
    pointsAgainst: input.pointsAgainst,
    pointDifference: input.pointsFor - input.pointsAgainst,
    rank: input.rank,
    tied: input.tied ?? false,
  };
}

/** A group of four, every entry having played three, with the given point differences. */
function group(groupId: string, diffs: readonly [number, number, number, number]): GroupTable {
  const wins = [3, 2, 1, 0];
  return {
    groupId,
    finalized: true,
    rows: diffs.map((diff, index) =>
      row({
        id: `${groupId}-${String(index + 1)}`,
        rank: index + 1,
        played: 3,
        won: wins[index] ?? 0,
        pointsFor: 100 + diff,
        pointsAgainst: 100,
      }),
    ),
  };
}

const ids = (result: { qualifiers: readonly { entryId: string }[] }): string[] =>
  result.qualifiers.map((q) => q.entryId);

describe('6 groups, top 2 plus 4 best thirds gives 16 qualifiers in the right seed order; ties between thirds use the stated order.', () => {
  // Winners all 3-0, separated by point difference. Seconds all 2-1. Thirds all 1-2.
  const tables = [
    group('g1', [30, 10, -2, -40]),
    group('g2', [25, 12, -4, -40]),
    group('g3', [20, 8, -1, -40]),
    group('g4', [15, 6, -6, -40]),
    group('g5', [10, 4, -3, -40]),
    group('g6', [5, 2, -8, -40]),
  ];

  const result = computeQualifiers(tables, { perGroup: 2, bestRunnersUp: 4 });

  it('produces 16 qualifiers', () => {
    expect(result.qualifiers).toHaveLength(16);
  });

  it('seeds group winners first, ordered by their record', () => {
    expect(ids(result).slice(0, 6)).toEqual([
      'g1-1',
      'g2-1',
      'g3-1',
      'g4-1',
      'g5-1',
      'g6-1',
    ]);
  });

  it('then second places, ordered by their record', () => {
    // Point differences 12, 10, 8, 6, 4, 2 belong to g2, g1, g3, g4, g5, g6.
    expect(ids(result).slice(6, 12)).toEqual([
      'g2-2',
      'g1-2',
      'g3-2',
      'g4-2',
      'g5-2',
      'g6-2',
    ]);
  });

  it('then the four best thirds, ordered by their record', () => {
    // Point differences -1, -2, -3, -4 belong to g3, g1, g5, g2; g4 and g6 miss out.
    expect(ids(result).slice(12)).toEqual(['g3-3', 'g1-3', 'g5-3', 'g2-3']);
  });

  it('numbers the overall seeds from 1 with no gaps', () => {
    expect(result.qualifiers.map((q) => q.seed)).toEqual(
      Array.from({ length: 16 }, (_, i) => i + 1),
    );
  });

  it('records the group and group rank of every qualifier', () => {
    expect(result.qualifiers[0]).toMatchObject({ groupId: 'g1', groupRank: 1, seed: 1 });
    expect(result.qualifiers[6]).toMatchObject({ groupId: 'g2', groupRank: 2, seed: 7 });
    expect(result.qualifiers[12]).toMatchObject({ groupId: 'g3', groupRank: 3, seed: 13 });
  });

  it('marks which qualifiers came through as best runners-up', () => {
    expect(result.qualifiers.filter((q) => q.viaBestRunnerUp).map((q) => q.entryId)).toEqual([
      'g3-3',
      'g1-3',
      'g5-3',
      'g2-3',
    ]);
  });

  it('breaks a tie between thirds by win ratio, then point difference, then points for', () => {
    // Two thirds level on point difference: the one with more points for goes through.
    const tied = [
      group('h1', [30, 10, -5, -40]),
      group('h2', [25, 12, -5, -40]),
    ];
    const better: GroupTable = {
      ...tied[1]!,
      rows: tied[1]!.rows.map((r) =>
        r.rank === 3 ? row({ id: r.entryId, rank: 3, played: 3, won: 1, pointsFor: 200, pointsAgainst: 205 }) : r,
      ),
    };
    const result2 = computeQualifiers([tied[0]!, better], { perGroup: 2, bestRunnersUp: 1 });
    expect(result2.qualifiers.filter((q) => q.viaBestRunnerUp).map((q) => q.entryId)).toEqual([
      'h2-3',
    ]);
  });

  it('puts win ratio ahead of point difference', () => {
    const strongRecord: GroupTable = {
      groupId: 'w1',
      finalized: true,
      rows: [
        row({ id: 'w1-1', rank: 1, played: 2, won: 2, pointsFor: 100, pointsAgainst: 50 }),
        row({ id: 'w1-2', rank: 2, played: 2, won: 1, pointsFor: 80, pointsAgainst: 80 }),
        // Won 1 of 2, a ratio of 0.5, but a poor point difference.
        row({ id: 'w1-3', rank: 3, played: 2, won: 1, pointsFor: 60, pointsAgainst: 100 }),
      ],
    };
    const weakRecord: GroupTable = {
      groupId: 'w2',
      finalized: true,
      rows: [
        row({ id: 'w2-1', rank: 1, played: 2, won: 2, pointsFor: 100, pointsAgainst: 50 }),
        row({ id: 'w2-2', rank: 2, played: 2, won: 1, pointsFor: 80, pointsAgainst: 80 }),
        // Won nothing, but a better point difference than w1-3.
        row({ id: 'w2-3', rank: 3, played: 2, won: 0, pointsFor: 90, pointsAgainst: 95 }),
      ],
    };
    const result3 = computeQualifiers([strongRecord, weakRecord], {
      perGroup: 2,
      bestRunnersUp: 1,
    });
    expect(result3.qualifiers.filter((q) => q.viaBestRunnerUp).map((q) => q.entryId)).toEqual([
      'w1-3',
    ]);
  });

  it('compares per match, so groups of different sizes are fair', () => {
    // b1-3 won 3 of 6; b2-3 won 2 of 3. Per match the ratios are 0.5 and 0.667, so
    // b2-3 goes through. Raw totals would compare 3 wins against 2 and pick b1-3, which
    // is the unfairness the document's "per match" wording exists to prevent: the bigger
    // group simply has more matches to accumulate wins in.
    const sevenStrong: GroupTable = {
      groupId: 'b1',
      finalized: true,
      rows: [
        row({ id: 'b1-1', rank: 1, played: 6, won: 6, pointsFor: 200, pointsAgainst: 100 }),
        row({ id: 'b1-2', rank: 2, played: 6, won: 5, pointsFor: 190, pointsAgainst: 120 }),
        row({ id: 'b1-3', rank: 3, played: 6, won: 3, pointsFor: 168, pointsAgainst: 180 }),
      ],
    };
    const fourStrong: GroupTable = {
      groupId: 'b2',
      finalized: true,
      rows: [
        row({ id: 'b2-1', rank: 1, played: 3, won: 3, pointsFor: 100, pointsAgainst: 50 }),
        row({ id: 'b2-2', rank: 2, played: 3, won: 3, pointsFor: 95, pointsAgainst: 60 }),
        row({ id: 'b2-3', rank: 3, played: 3, won: 2, pointsFor: 84, pointsAgainst: 93 }),
      ],
    };
    const perMatch = computeQualifiers([sevenStrong, fourStrong], {
      perGroup: 2,
      bestRunnersUp: 1,
    });
    expect(perMatch.qualifiers.filter((q) => q.viaBestRunnerUp).map((q) => q.entryId)).toEqual([
      'b2-3',
    ]);
  });
});

describe('Additional cases implied by the spec', () => {
  it('ignores groups that are not finalized and reports them', () => {
    const tables: GroupTable[] = [
      group('g1', [30, 10, -2, -40]),
      { ...group('g2', [25, 12, -4, -40]), finalized: false },
    ];
    const result = computeQualifiers(tables, { perGroup: 2, bestRunnersUp: 0 });
    expect(ids(result)).toEqual(['g1-1', 'g1-2']);
    expect(result.pendingGroups).toEqual(['g2']);
  });

  it('skips a finalized group whose qualifying places are still tied', () => {
    const unresolved: GroupTable = {
      groupId: 'u1',
      finalized: true,
      rows: [
        row({ id: 'u1-1', rank: 1, played: 2, won: 1, pointsFor: 50, pointsAgainst: 50, tied: true }),
        row({ id: 'u1-2', rank: 1, played: 2, won: 1, pointsFor: 50, pointsAgainst: 50, tied: true }),
      ],
    };
    const result = computeQualifiers([group('g1', [30, 10, -2, -40]), unresolved], {
      perGroup: 2,
      bestRunnersUp: 0,
    });
    expect(result.unresolvedGroups).toEqual(['u1']);
    expect(ids(result)).toEqual(['g1-1', 'g1-2']);
  });

  it('takes what exists when a group is smaller than perGroup', () => {
    const small: GroupTable = {
      groupId: 's1',
      finalized: true,
      rows: [row({ id: 's1-1', rank: 1, played: 1, won: 1, pointsFor: 42, pointsAgainst: 0 })],
    };
    const result = computeQualifiers([small], { perGroup: 2, bestRunnersUp: 0 });
    expect(ids(result)).toEqual(['s1-1']);
  });

  it('takes fewer runners-up than asked for when there are not enough', () => {
    const result = computeQualifiers([group('g1', [30, 10, -2, -40])], {
      perGroup: 2,
      bestRunnersUp: 4,
    });
    expect(ids(result)).toEqual(['g1-1', 'g1-2', 'g1-3']);
  });

  it('returns nothing when no group is finalized', () => {
    const result = computeQualifiers(
      [{ ...group('g1', [30, 10, -2, -40]), finalized: false }],
      { perGroup: 2, bestRunnersUp: 1 },
    );
    expect(result.qualifiers).toEqual([]);
    expect(result.pendingGroups).toEqual(['g1']);
  });

  it('is deterministic when records are identical, falling back to group then entry', () => {
    const a = group('g1', [10, 5, -5, -10]);
    const b = group('g2', [10, 5, -5, -10]);
    const result = computeQualifiers([b, a], { perGroup: 1, bestRunnersUp: 1 });
    expect(ids(result)).toEqual(['g1-1', 'g2-1', 'g1-2']);
  });

  it('treats a player with no matches played as a zero ratio rather than dividing by zero', () => {
    const empty: GroupTable = {
      groupId: 'z1',
      finalized: true,
      rows: [
        row({ id: 'z1-1', rank: 1, played: 0, won: 0, pointsFor: 0, pointsAgainst: 0 }),
        row({ id: 'z1-2', rank: 2, played: 0, won: 0, pointsFor: 0, pointsAgainst: 0 }),
      ],
    };
    const result = computeQualifiers([empty], { perGroup: 1, bestRunnersUp: 1 });
    expect(result.qualifiers.map((q) => q.seed)).toEqual([1, 2]);
    expect(Number.isFinite(result.qualifiers[0]?.seed ?? Number.NaN)).toBe(true);
  });
});
