import { describe, expect, it } from 'vitest';
import { detectConflicts, type ConflictMatch } from './conflicts.ts';
import { resolveMatches, type ResolverMatch } from './resolver.ts';

// The describe names are the test cases listed in docs/ENGINE.md section 10.

/** A quarter-final and the semi-final it feeds, both already played. */
function bracket(quarterWinner: 'A' | 'B') {
  const resolverMatches: ResolverMatch[] = [
    {
      id: 'qf',
      number: 21,
      stageId: 'ko',
      slotA: { type: 'entry', entryId: 'x' },
      slotB: { type: 'entry', entryId: 'y' },
      status: 'done',
      winner: quarterWinner,
      playedEntryA: 'x',
      playedEntryB: 'y',
    },
    {
      id: 'sf',
      number: 31,
      stageId: 'ko',
      slotA: { type: 'winnerOf', matchId: 'qf' },
      slotB: { type: 'entry', entryId: 'z' },
      status: 'done',
      winner: 'A',
      // The semi-final was played by x, who won the quarter-final at the time.
      playedEntryA: 'x',
      playedEntryB: 'z',
    },
  ];

  const matches: ConflictMatch[] = resolverMatches.map((match) => ({
    id: match.id,
    number: match.number,
    status: match.status,
    courtId: '1',
    ...(match.playedEntryA === undefined ? {} : { playedEntryA: match.playedEntryA }),
    ...(match.playedEntryB === undefined ? {} : { playedEntryB: match.playedEntryB }),
  }));

  return {
    matches,
    resolutions: resolveMatches({ matches: resolverMatches, groups: [] }),
  };
}

describe('correction of a feeder after the dependent match started produces exactly one conflict', () => {
  it('reports exactly one conflict when the quarter-final is corrected', () => {
    const { matches, resolutions } = bracket('B');
    const conflicts = detectConflicts({
      matches,
      resolutions,
      entryNames: new Map([
        ['x', 'Arun & Bala'],
        ['y', 'Chandru & Dinesh'],
      ]),
    });

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.kind).toBe('playedEntryChanged');
    expect(conflicts[0]?.matchId).toBe('sf');
  });

  it('writes a message an admin can act on', () => {
    const { matches, resolutions } = bracket('B');
    const [conflict] = detectConflicts({
      matches,
      resolutions,
      entryNames: new Map([
        ['x', 'Arun & Bala'],
        ['y', 'Chandru & Dinesh'],
      ]),
    });
    expect(conflict?.message).toContain('M31');
    expect(conflict?.message).toContain('Arun & Bala');
    expect(conflict?.message).toContain('Chandru & Dinesh');
  });

  it('reports a conflict when the slot no longer resolves at all', () => {
    const resolverMatches: ResolverMatch[] = [
      {
        id: 'qf',
        number: 21,
        stageId: 'ko',
        slotA: { type: 'entry', entryId: 'x' },
        slotB: { type: 'entry', entryId: 'y' },
        // Reopened by an admin, so there is no winner any more.
        status: 'scheduled',
        winner: null,
      },
      {
        id: 'sf',
        number: 31,
        stageId: 'ko',
        slotA: { type: 'winnerOf', matchId: 'qf' },
        slotB: { type: 'entry', entryId: 'z' },
        status: 'done',
        winner: 'A',
        playedEntryA: 'x',
        playedEntryB: 'z',
      },
    ];
    const conflicts = detectConflicts({
      matches: [
        { id: 'qf', number: 21, status: 'scheduled', courtId: '1' },
        { id: 'sf', number: 31, status: 'done', courtId: '1', playedEntryA: 'x', playedEntryB: 'z' },
      ],
      resolutions: resolveMatches({ matches: resolverMatches, groups: [] }),
    });
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.kind).toBe('playedEntryUnresolved');
    expect(conflicts[0]?.message).toMatch(/Winner of M21/);
  });
});

describe('no conflicts in a clean tournament', () => {
  it('finds nothing when the recorded entries still match the bracket', () => {
    const { matches, resolutions } = bracket('A');
    expect(detectConflicts({ matches, resolutions })).toEqual([]);
  });

  it('ignores scheduled matches, which have nothing recorded to disagree with', () => {
    const resolverMatches: ResolverMatch[] = [
      {
        id: 'm1',
        number: 1,
        stageId: 'ko',
        slotA: { type: 'winnerOf', matchId: 'ghost' },
        slotB: { type: 'entry', entryId: 'z' },
        status: 'scheduled',
        winner: null,
      },
    ];
    const conflicts = detectConflicts({
      matches: [{ id: 'm1', number: 1, status: 'scheduled', courtId: '1' }],
      resolutions: resolveMatches({ matches: resolverMatches, groups: [] }),
    });
    expect(conflicts).toEqual([]);
  });

  it('ignores a reopened match that still carries stale played entries', () => {
    // An admin reopening a match means it will be replayed, so the entries recorded from
    // the old attempt are not a conflict. Without this case, an implementation that
    // skipped the status check would look correct, because the other scheduled match in
    // these tests has nothing recorded to compare.
    const resolverMatches: ResolverMatch[] = [
      {
        id: 'm1',
        number: 9,
        stageId: 'ko',
        slotA: { type: 'entry', entryId: 'new-a' },
        slotB: { type: 'entry', entryId: 'new-b' },
        status: 'scheduled',
        winner: null,
        playedEntryA: 'old-a',
        playedEntryB: 'old-b',
      },
    ];
    const conflicts = detectConflicts({
      matches: [
        {
          id: 'm1',
          number: 9,
          status: 'scheduled',
          courtId: '1',
          playedEntryA: 'old-a',
          playedEntryB: 'old-b',
        },
      ],
      resolutions: resolveMatches({ matches: resolverMatches, groups: [] }),
    });
    expect(conflicts).toEqual([]);
  });

  it('finds nothing in an empty tournament', () => {
    expect(detectConflicts({ matches: [], resolutions: new Map() })).toEqual([]);
  });
});

describe('Additional cases implied by the spec', () => {
  const liveMatch = (id: string, number: number, a: string, b: string): ConflictMatch => ({
    id,
    number,
    status: 'live',
    courtId: number === 1 ? '1' : '2',
    playedEntryA: a,
    playedEntryB: b,
  });

  it('reports the same entry live in two matches', () => {
    const conflicts = detectConflicts({
      matches: [liveMatch('m1', 1, 'x', 'y'), liveMatch('m2', 2, 'x', 'z')],
      resolutions: new Map(),
      entryNames: new Map([['x', 'Arun & Bala']]),
    });
    const found = conflicts.filter((c) => c.kind === 'entryInTwoLiveMatches');
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain('Arun & Bala');
    expect(found[0]?.message).toMatch(/M1 and M2/);
  });

  it('does not report an entry live in only one match', () => {
    const conflicts = detectConflicts({
      matches: [liveMatch('m1', 1, 'x', 'y'), liveMatch('m2', 2, 'p', 'q')],
      resolutions: new Map(),
    });
    expect(conflicts.filter((c) => c.kind === 'entryInTwoLiveMatches')).toEqual([]);
  });

  it('reports a live match on a court whose claim has changed', () => {
    const conflicts = detectConflicts({
      matches: [liveMatch('m1', 1, 'x', 'y')],
      resolutions: new Map(),
      claims: [{ courtId: '1', deviceId: 'device-2' }],
      scoringDeviceByMatch: new Map([['m1', 'device-1']]),
    });
    const found = conflicts.filter((c) => c.kind === 'claimChanged');
    expect(found).toHaveLength(1);
    expect(found[0]?.courtId).toBe('1');
  });

  it('does not report a court still held by the scoring device', () => {
    const conflicts = detectConflicts({
      matches: [liveMatch('m1', 1, 'x', 'y')],
      resolutions: new Map(),
      claims: [{ courtId: '1', deviceId: 'device-1' }],
      scoringDeviceByMatch: new Map([['m1', 'device-1']]),
    });
    expect(conflicts.filter((c) => c.kind === 'claimChanged')).toEqual([]);
  });

  it('includes stale referee writes reported by the app', () => {
    const conflicts = detectConflicts({
      matches: [{ id: 'm1', number: 7, status: 'done', courtId: '1' }],
      resolutions: new Map(),
      rejectedStaleWrites: [{ matchId: 'm1', by: 'Priya' }],
    });
    const found = conflicts.filter((c) => c.kind === 'staleWrite');
    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain('M7');
    expect(found[0]?.message).toContain('Priya');
    expect(found[0]?.message).toMatch(/kept on that phone/);
  });

  it('reports one conflict per side when both sides changed', () => {
    const resolverMatches: ResolverMatch[] = [
      {
        id: 'm1',
        number: 5,
        stageId: 'ko',
        slotA: { type: 'entry', entryId: 'new-a' },
        slotB: { type: 'entry', entryId: 'new-b' },
        status: 'done',
        winner: 'A',
      },
    ];
    const conflicts = detectConflicts({
      matches: [
        { id: 'm1', number: 5, status: 'done', courtId: '1', playedEntryA: 'old-a', playedEntryB: 'old-b' },
      ],
      resolutions: resolveMatches({ matches: resolverMatches, groups: [] }),
    });
    expect(conflicts).toHaveLength(2);
  });
});
