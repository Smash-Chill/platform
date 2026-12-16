import { describe, expect, it } from 'vitest';
import { buildDoomsdayKnockout, proposeRoundTwoGroups } from './doomsday.ts';
import { resolveMatches, type ResolverMatch } from './resolver.ts';

/** Four Round 1 groups of four, entry IDs like "A1".."D4" where the letter is the group. */
const roundOne = ['A', 'B', 'C', 'D'].map((letter) => [1, 2, 3, 4].map((rank) => `${letter}${String(rank)}`));

describe('proposeRoundTwoGroups', () => {
  it('makes three groups of four from the top three of each group', () => {
    const groups = proposeRoundTwoGroups(roundOne, 1);
    expect(groups).toHaveLength(3);
    for (const group of groups) expect(group).toHaveLength(4);
    const all = groups.flat();
    expect(new Set(all).size).toBe(12);
    expect(all.some((id) => id.endsWith('4'))).toBe(false);
  });

  it('never puts two teams from the same Round 1 group together', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      for (const group of proposeRoundTwoGroups(roundOne, seed)) {
        expect(new Set(group.map((id) => id[0])).size).toBe(4);
      }
    }
  });

  it('spreads ranks: one group has two winners, the others one', () => {
    for (let seed = 0; seed < 50; seed += 1) {
      const winners = proposeRoundTwoGroups(roundOne, seed)
        .map((group) => group.filter((id) => id.endsWith('1')).length)
        .sort();
      expect(winners).toEqual([1, 1, 2]);
    }
  });

  it('gives the same proposal for the same seed', () => {
    expect(proposeRoundTwoGroups(roundOne, 7)).toEqual(proposeRoundTwoGroups(roundOne, 7));
  });

  it('does not always pair the same two winners', () => {
    const pairs = new Set<string>();
    for (let seed = 0; seed < 100; seed += 1) {
      const shared = proposeRoundTwoGroups(roundOne, seed).find(
        (group) => group.filter((id) => id.endsWith('1')).length === 2,
      );
      pairs.add((shared ?? []).filter((id) => id.endsWith('1')).sort().join('+'));
    }
    expect(pairs.size).toBe(6);
  });

  it('rejects the wrong number of groups, or a group that is too small', () => {
    expect(() => proposeRoundTwoGroups(roundOne.slice(0, 3), 1)).toThrow();
    expect(() => proposeRoundTwoGroups([...roundOne.slice(0, 3), ['D1', 'D2']], 1)).toThrow();
  });
});

describe('buildDoomsdayKnockout', () => {
  const matches = buildDoomsdayKnockout('groups2');
  const byKey = new Map(matches.map((match) => [match.key, match]));

  it('plays 1 v 6, 2 v 5 and 3 v 4, then two semi-finals and a final', () => {
    expect(matches.map((match) => match.roundName)).toEqual(['QF', 'QF', 'QF', 'SF', 'SF', 'Final']);
    const seeds = ['r1m1', 'r1m2', 'r1m3'].map((key) => {
      const match = byKey.get(key);
      return [
        match?.slotA.type === 'seedRank' ? match.slotA.seed : null,
        match?.slotB.type === 'seedRank' ? match.slotB.seed : null,
      ];
    });
    expect(seeds).toEqual([
      [1, 6],
      [2, 5],
      [3, 4],
    ]);
  });

  it('puts the best losing team against the winner of the first quarter-final', () => {
    expect(byKey.get('r2m1')?.slotA).toEqual({ type: 'winnerOf', matchId: 'r1m1' });
    expect(byKey.get('r2m1')?.slotB).toEqual({
      type: 'bestLoserOf',
      matchIds: ['r1m1', 'r1m2', 'r1m3'],
      stageId: 'groups2',
    });
    expect(byKey.get('r2m2')?.slotA).toEqual({ type: 'winnerOf', matchId: 'r1m2' });
    expect(byKey.get('r2m2')?.slotB).toEqual({ type: 'winnerOf', matchId: 'r1m3' });
  });
});

describe('best losing team', () => {
  const seedOrder = new Map([['groups2', ['s1', 's2', 's3', 's4', 's5', 's6']]]);
  const slot = { type: 'bestLoserOf', matchIds: ['q1', 'q2', 'q3'], stageId: 'groups2' } as const;

  const quarter = (
    id: string,
    a: string,
    b: string,
    games: [number, number] | null,
  ): ResolverMatch => ({
    id,
    number: Number(id.slice(1)),
    stageId: 'ko',
    slotA: { type: 'entry', entryId: a },
    slotB: { type: 'entry', entryId: b },
    status: games === null ? 'scheduled' : 'done',
    winner: games === null ? null : games[0] > games[1] ? 'A' : 'B',
    games: games === null ? [] : [games],
  });

  const semi = (): ResolverMatch => ({
    id: 'sf1',
    number: 10,
    stageId: 'ko',
    slotA: { type: 'winnerOf', matchId: 'q1' },
    slotB: slot,
    status: 'scheduled',
    winner: null,
  });

  const resolveSemi = (quarters: ResolverMatch[]) =>
    resolveMatches({
      matches: [...quarters, semi()],
      groups: [],
      seedOrderByStage: seedOrder,
    }).get('sf1');

  it('stays pending until every quarter-final is decided', () => {
    const result = resolveSemi([
      quarter('q1', 's1', 's6', [21, 10]),
      quarter('q2', 's2', 's5', [21, 15]),
      quarter('q3', 's3', 's4', null),
    ]);
    expect(result?.b.state).toBe('pending');
  });

  it('takes the loser who lost by the least', () => {
    const result = resolveSemi([
      quarter('q1', 's1', 's6', [21, 10]),
      quarter('q2', 's2', 's5', [21, 19]),
      quarter('q3', 's3', 's4', [21, 12]),
    ]);
    expect(result?.b).toEqual({ state: 'entry', entryId: 's5' });
  });

  it('breaks a tie by the higher Round 2 finish', () => {
    const result = resolveSemi([
      quarter('q1', 's1', 's6', [21, 15]),
      quarter('q2', 's2', 's5', [21, 15]),
      quarter('q3', 's3', 's4', [21, 15]),
    ]);
    expect(result?.b).toEqual({ state: 'entry', entryId: 's4' });
  });

  it('follows a corrected score', () => {
    const before = resolveSemi([
      quarter('q1', 's1', 's6', [21, 10]),
      quarter('q2', 's2', 's5', [21, 19]),
      quarter('q3', 's3', 's4', [21, 12]),
    ]);
    const after = resolveSemi([
      quarter('q1', 's1', 's6', [21, 20]),
      quarter('q2', 's2', 's5', [21, 19]),
      quarter('q3', 's3', 's4', [21, 12]),
    ]);
    expect(before?.b).toEqual({ state: 'entry', entryId: 's5' });
    expect(after?.b).toEqual({ state: 'entry', entryId: 's6' });
  });
});
