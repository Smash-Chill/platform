import { describe, expect, it } from 'vitest';
import {
  resolveMatches,
  type ResolverGroup,
  type ResolverInput,
  type ResolverMatch,
} from './resolver.ts';

// The describe names are the test cases listed in docs/ENGINE.md section 8, verbatim.

const group = (id: string, name: string, finalized: boolean, ranked: string[]): ResolverGroup => ({
  id,
  name,
  stageId: 'groups',
  finalized,
  rankedEntryIds: ranked,
});

/** A knockout match with no result yet. */
const pending = (
  id: string,
  number: number,
  slotA: ResolverMatch['slotA'],
  slotB: ResolverMatch['slotB'],
): ResolverMatch => ({
  id,
  number,
  stageId: 'ko',
  slotA,
  slotB,
  status: 'scheduled',
  winner: null,
});

const won = (match: ResolverMatch, winner: 'A' | 'B'): ResolverMatch => ({
  ...match,
  status: 'done',
  winner,
});

describe('Before group finalization: knockout slots pending with labels.', () => {
  const input: ResolverInput = {
    matches: [
      pending('m1', 11, { type: 'groupRank', groupId: 'gA', rank: 1 }, { type: 'groupRank', groupId: 'gB', rank: 2 }),
      pending('m2', 12, { type: 'seedRank', stageId: 'groups', seed: 3 }, { type: 'bye' }),
    ],
    groups: [group('gA', 'A1', false, []), group('gB', 'B1', false, [])],
  };

  const resolution = resolveMatches(input);

  it('reports group-rank slots as pending with a readable label', () => {
    expect(resolution.get('m1')?.a).toEqual({ state: 'pending', label: 'Group A1, 1st' });
    expect(resolution.get('m1')?.b).toEqual({ state: 'pending', label: 'Group B1, 2nd' });
  });

  it('reports seed slots as pending until every group in the stage is finalized', () => {
    expect(resolution.get('m2')?.a).toEqual({ state: 'pending', label: 'Seed 3' });
  });

  it('labels winner and loser references by match number', () => {
    const later = resolveMatches({
      ...input,
      matches: [
        ...input.matches,
        pending('m3', 20, { type: 'winnerOf', matchId: 'm1' }, { type: 'loserOf', matchId: 'm1' }),
      ],
    });
    expect(later.get('m3')?.a).toEqual({ state: 'pending', label: 'Winner of M11' });
    expect(later.get('m3')?.b).toEqual({ state: 'pending', label: 'Loser of M11' });
  });

  it('stays pending when a group has rankings but is not finalized yet', () => {
    // The group's table is already computable from results, but group positions resolve
    // only after an admin finalizes the group (FR-RES-4, D-06). Without this case, an
    // implementation that skipped the finalized check would still look correct, because
    // an unfinalized group in the other tests has no rankings to return.
    const ranked = resolveMatches({
      matches: [
        pending('m1', 11, { type: 'groupRank', groupId: 'gA', rank: 1 }, { type: 'bye' }),
      ],
      groups: [group('gA', 'A1', false, ['a1', 'a2', 'a3'])],
    });
    expect(ranked.get('m1')?.a).toEqual({ state: 'pending', label: 'Group A1, 1st' });
  });

  it('resolves an entry reference immediately', () => {
    const direct = resolveMatches({
      matches: [pending('m9', 1, { type: 'entry', entryId: 'e1' }, { type: 'entry', entryId: 'e2' })],
      groups: [],
    });
    expect(direct.get('m9')?.a).toEqual({ state: 'entry', entryId: 'e1' });
  });
});

describe('After finalization: slots resolve to the right entries.', () => {
  const groups = [group('gA', 'A1', true, ['a1', 'a2', 'a3']), group('gB', 'B1', true, ['b1', 'b2', 'b3'])];

  it('resolves group-rank references once the group is finalized', () => {
    const resolution = resolveMatches({
      matches: [
        pending('m1', 11, { type: 'groupRank', groupId: 'gA', rank: 1 }, { type: 'groupRank', groupId: 'gB', rank: 2 }),
      ],
      groups,
    });
    expect(resolution.get('m1')?.a).toEqual({ state: 'entry', entryId: 'a1' });
    expect(resolution.get('m1')?.b).toEqual({ state: 'entry', entryId: 'b2' });
  });

  it('resolves seed references once every group in the stage is finalized', () => {
    const resolution = resolveMatches({
      matches: [pending('m2', 12, { type: 'seedRank', stageId: 'groups', seed: 2 }, { type: 'entry', entryId: 'x' })],
      groups,
      seedOrderByStage: new Map([['groups', ['a1', 'b1', 'a2', 'b2']]]),
    });
    expect(resolution.get('m2')?.a).toEqual({ state: 'entry', entryId: 'b1' });
  });

  it('keeps seed references pending while any group in the stage is unfinalized', () => {
    const resolution = resolveMatches({
      matches: [pending('m2', 12, { type: 'seedRank', stageId: 'groups', seed: 2 }, { type: 'entry', entryId: 'x' })],
      groups: [groups[0] as ResolverGroup, group('gB', 'B1', false, [])],
      seedOrderByStage: new Map([['groups', ['a1', 'b1']]]),
    });
    expect(resolution.get('m2')?.a).toEqual({ state: 'pending', label: 'Seed 2' });
  });

  it('gives the opposing slot the win automatically against a bye', () => {
    const resolution = resolveMatches({
      matches: [
        pending('m1', 11, { type: 'entry', entryId: 'a1' }, { type: 'bye' }),
        pending('m2', 12, { type: 'winnerOf', matchId: 'm1' }, { type: 'entry', entryId: 'b1' }),
      ],
      groups,
    });
    expect(resolution.get('m1')?.b).toEqual({ state: 'bye' });
    expect(resolution.get('m1')?.winnerEntryId).toBe('a1');
    expect(resolution.get('m2')?.a).toEqual({ state: 'entry', entryId: 'a1' });
  });

  it('stays pending when a rank is beyond the group size', () => {
    const resolution = resolveMatches({
      matches: [pending('m1', 11, { type: 'groupRank', groupId: 'gA', rank: 9 }, { type: 'entry', entryId: 'x' })],
      groups,
    });
    expect(resolution.get('m1')?.a).toEqual({ state: 'pending', label: 'Group A1, 9th' });
  });
});

describe('A corrected quarterfinal result changes the semifinal slot.', () => {
  const base: ResolverMatch[] = [
    won(pending('qf', 21, { type: 'entry', entryId: 'x' }, { type: 'entry', entryId: 'y' }), 'A'),
    pending('sf', 31, { type: 'winnerOf', matchId: 'qf' }, { type: 'entry', entryId: 'z' }),
  ];

  it('follows the recorded winner', () => {
    const resolution = resolveMatches({ matches: base, groups: [] });
    expect(resolution.get('sf')?.a).toEqual({ state: 'entry', entryId: 'x' });
  });

  it('changes the semifinal slot when the quarterfinal is corrected', () => {
    const corrected = [won(base[0] as ResolverMatch, 'B'), base[1] as ResolverMatch];
    const resolution = resolveMatches({ matches: corrected, groups: [] });
    expect(resolution.get('sf')?.a).toEqual({ state: 'entry', entryId: 'y' });
  });

  it('prefers the recorded played entries over the slot resolution', () => {
    // The entries that actually played are recorded at Start, so history is fixed (D-06)
    // even if the slots would now resolve differently.
    const played: ResolverMatch = {
      ...(base[0] as ResolverMatch),
      slotA: { type: 'entry', entryId: 'changed' },
      playedEntryA: 'x',
      playedEntryB: 'y',
    };
    const resolution = resolveMatches({ matches: [played, base[1] as ResolverMatch], groups: [] });
    expect(resolution.get('sf')?.a).toEqual({ state: 'entry', entryId: 'x' });
  });

  it('reports the loser of a finished match', () => {
    const resolution = resolveMatches({
      matches: [
        ...base,
        pending('third', 41, { type: 'loserOf', matchId: 'qf' }, { type: 'entry', entryId: 'w' }),
      ],
      groups: [],
    });
    expect(resolution.get('third')?.a).toEqual({ state: 'entry', entryId: 'y' });
  });

  it('keeps a winner reference pending while the match is unfinished', () => {
    const resolution = resolveMatches({
      matches: [
        pending('qf', 21, { type: 'entry', entryId: 'x' }, { type: 'entry', entryId: 'y' }),
        base[1] as ResolverMatch,
      ],
      groups: [],
    });
    expect(resolution.get('sf')?.a).toEqual({ state: 'pending', label: 'Winner of M21' });
  });

  it('treats a cancelled match as having no winner', () => {
    const cancelled: ResolverMatch = { ...(base[0] as ResolverMatch), status: 'cancelled' };
    const resolution = resolveMatches({ matches: [cancelled, base[1] as ResolverMatch], groups: [] });
    expect(resolution.get('sf')?.a.state).toBe('pending');
  });
});

describe('Chain of three rounds resolves correctly.', () => {
  const matches: ResolverMatch[] = [
    won(pending('qf1', 1, { type: 'entry', entryId: 'p1' }, { type: 'entry', entryId: 'p2' }), 'A'),
    won(pending('qf2', 2, { type: 'entry', entryId: 'p3' }, { type: 'entry', entryId: 'p4' }), 'B'),
    won(pending('qf3', 3, { type: 'entry', entryId: 'p5' }, { type: 'entry', entryId: 'p6' }), 'A'),
    won(pending('qf4', 4, { type: 'entry', entryId: 'p7' }, { type: 'entry', entryId: 'p8' }), 'B'),
    won(pending('sf1', 5, { type: 'winnerOf', matchId: 'qf1' }, { type: 'winnerOf', matchId: 'qf2' }), 'B'),
    won(pending('sf2', 6, { type: 'winnerOf', matchId: 'qf3' }, { type: 'winnerOf', matchId: 'qf4' }), 'A'),
    pending('final', 7, { type: 'winnerOf', matchId: 'sf1' }, { type: 'winnerOf', matchId: 'sf2' }),
  ];

  const resolution = resolveMatches({ matches, groups: [] });

  it('carries winners through three rounds', () => {
    expect(resolution.get('sf1')?.a).toEqual({ state: 'entry', entryId: 'p1' });
    expect(resolution.get('sf1')?.b).toEqual({ state: 'entry', entryId: 'p4' });
    expect(resolution.get('final')?.a).toEqual({ state: 'entry', entryId: 'p4' });
    expect(resolution.get('final')?.b).toEqual({ state: 'entry', entryId: 'p5' });
  });

  it('resolves a third-place match from both semifinal losers', () => {
    const withThird = resolveMatches({
      matches: [
        ...matches,
        pending('third', 8, { type: 'loserOf', matchId: 'sf1' }, { type: 'loserOf', matchId: 'sf2' }),
      ],
      groups: [],
    });
    expect(withThird.get('third')?.a).toEqual({ state: 'entry', entryId: 'p1' });
    // qf4 was won by B (p8), so p8 reached sf2 and lost it; p7 went out in the quarter.
    expect(withThird.get('third')?.b).toEqual({ state: 'entry', entryId: 'p8' });
  });

  it('resolves every match in the chain', () => {
    expect(resolution.size).toBe(matches.length);
  });
});

describe('Additional cases implied by the spec', () => {
  it('does not loop forever on a circular reference', () => {
    const resolution = resolveMatches({
      matches: [
        won(pending('m1', 1, { type: 'winnerOf', matchId: 'm2' }, { type: 'entry', entryId: 'x' }), 'A'),
        won(pending('m2', 2, { type: 'winnerOf', matchId: 'm1' }, { type: 'entry', entryId: 'y' }), 'A'),
      ],
      groups: [],
    });
    expect(resolution.get('m1')?.a.state).toBe('pending');
    expect(resolution.get('m2')?.a.state).toBe('pending');
  });

  it('stays pending when a referenced match does not exist', () => {
    const resolution = resolveMatches({
      matches: [pending('m1', 1, { type: 'winnerOf', matchId: 'ghost' }, { type: 'entry', entryId: 'x' })],
      groups: [],
    });
    expect(resolution.get('m1')?.a).toEqual({ state: 'pending', label: 'Winner of an unknown match' });
  });

  it('stays pending when a referenced group does not exist', () => {
    const resolution = resolveMatches({
      matches: [pending('m1', 1, { type: 'groupRank', groupId: 'ghost', rank: 1 }, { type: 'entry', entryId: 'x' })],
      groups: [],
    });
    expect(resolution.get('m1')?.a.state).toBe('pending');
  });

  it('uses ordinals a reader expects', () => {
    const ranks = [1, 2, 3, 4, 11, 12, 13, 21, 22, 23];
    const resolution = resolveMatches({
      matches: ranks.map((rank, i) =>
        pending(`m${String(i)}`, i, { type: 'groupRank', groupId: 'gA', rank }, { type: 'bye' }),
      ),
      groups: [group('gA', 'A1', false, [])],
    });
    const labels = ranks.map((_, i) => {
      const slot = resolution.get(`m${String(i)}`)?.a;
      return slot?.state === 'pending' ? slot.label : '';
    });
    expect(labels).toEqual([
      'Group A1, 1st',
      'Group A1, 2nd',
      'Group A1, 3rd',
      'Group A1, 4th',
      'Group A1, 11th',
      'Group A1, 12th',
      'Group A1, 13th',
      'Group A1, 21st',
      'Group A1, 22nd',
      'Group A1, 23rd',
    ]);
  });

  it('reports both winner and loser entries for a finished match', () => {
    const resolution = resolveMatches({
      matches: [won(pending('m1', 1, { type: 'entry', entryId: 'x' }, { type: 'entry', entryId: 'y' }), 'B')],
      groups: [],
    });
    expect(resolution.get('m1')?.winnerEntryId).toBe('y');
    expect(resolution.get('m1')?.loserEntryId).toBe('x');
  });
});
