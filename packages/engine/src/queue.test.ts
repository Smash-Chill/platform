import { describe, expect, it } from 'vitest';
import { generateFixtures } from './fixtures.ts';
import {
  buildCourtQueues,
  matchPlayability,
  nextMatch,
  listPlayability,
  type QueueInputMatch,
  type QueuedMatch,
} from './queue.ts';

// The describe names are the test cases listed in docs/ENGINE.md section 9.

/** A full round robin for four entries: three rounds of two matches. */
function groupOfFour(): QueueInputMatch[] {
  const pairs: [number, string, string][] = [
    [1, 'e1', 'e2'],
    [1, 'e3', 'e4'],
    [2, 'e1', 'e3'],
    [2, 'e2', 'e4'],
    [3, 'e1', 'e4'],
    [3, 'e2', 'e3'],
  ];
  return pairs.map(([round, a, b], index) => ({
    id: `m${String(index + 1)}`,
    number: index + 1,
    categoryId: 'c1',
    groupId: 'gA',
    round,
    isKnockout: false,
    entryA: a,
    entryB: b,
  }));
}

/** A full round robin for six entries, built with the engine's own fixture generator. */
function groupOfSix(): QueueInputMatch[] {
  const entries = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6'];
  const report = generateFixtures(entries, 'full', 99);
  return report.matches.map((match, index) => ({
    id: `s${String(index + 1)}`,
    number: index + 1,
    categoryId: 'c1',
    groupId: 'gA',
    round: match.round,
    isKnockout: false,
    entryA: match.a,
    entryB: match.b,
  }));
}

describe('there is no rest rule', () => {
  const matches = groupOfSix();
  const plan = buildCourtQueues(matches, ['1', '2']);

  it('queues every match, in round order, with no warnings', () => {
    expect(plan.slots).toHaveLength(matches.length);
    expect(plan.warnings).toEqual([]);
    const rounds = plan.slots.map((slot) => matches.find((m) => m.id === slot.matchId)?.round ?? 0);
    expect(rounds).toEqual([...rounds].sort((x, y) => x - y));
  });

  it('does not hold a match back because its entries played recently', () => {
    const rematch: QueueInputMatch[] = [1, 2].map((n) => ({
      id: `x${String(n)}`,
      number: n,
      categoryId: 'c1',
      groupId: 'gA',
      round: n,
      isKnockout: false,
      entryA: 'p1',
      entryB: 'p2',
    }));
    const tight = buildCourtQueues(rematch, ['1']);
    expect(tight.slots.map((s) => s.matchId)).toEqual(['x1', 'x2']);
    expect(tight.warnings).toEqual([]);
  });
});

describe('every match is assigned once', () => {
  const matches = groupOfFour();
  const plan = buildCourtQueues(matches, ['1', '2', '3']);

  it('assigns each match exactly once', () => {
    expect(plan.slots).toHaveLength(matches.length);
    expect(new Set(plan.slots.map((s) => s.matchId)).size).toBe(matches.length);
  });

  it('spreads courts round-robin in queue order', () => {
    expect(plan.slots.map((s) => s.courtId)).toEqual(['1', '2', '3', '1', '2', '3']);
  });

  it('numbers each court\'s queue from 1', () => {
    for (const courtId of ['1', '2', '3']) {
      const orders = plan.slots.filter((s) => s.courtId === courtId).map((s) => s.queueOrder);
      expect(orders).toEqual([1, 2]);
    }
  });

  it('interleaves groups and categories within a round', () => {
    const twoGroups: QueueInputMatch[] = [
      ...groupOfFour().map((m) => ({ ...m, groupId: 'gA' })),
      ...groupOfFour().map((m) => ({
        ...m,
        id: `${m.id}b`,
        number: m.number + 10,
        groupId: 'gB',
        entryA: `${m.entryA ?? ''}b`,
        entryB: `${m.entryB ?? ''}b`,
      })),
    ];
    const interleaved = buildCourtQueues(twoGroups, ['1', '2']);
    const groupOrder = interleaved.slots.map(
      (s) => twoGroups.find((m) => m.id === s.matchId)?.groupId,
    );
    // The first two slots must not both come from the same group.
    expect(groupOrder[0]).not.toBe(groupOrder[1]);
  });

  it('puts knockout matches after the league matches of their category, in bracket order', () => {
    const withKnockout: QueueInputMatch[] = [
      ...groupOfFour(),
      {
        id: 'k2',
        number: 52,
        categoryId: 'c1',
        groupId: '',
        round: 2,
        isKnockout: true,
        bracketPosition: 1,
        entryA: null,
        entryB: null,
      },
      {
        id: 'k1',
        number: 51,
        categoryId: 'c1',
        groupId: '',
        round: 1,
        isKnockout: true,
        bracketPosition: 1,
        entryA: null,
        entryB: null,
      },
    ];
    const plan2 = buildCourtQueues(withKnockout, ['1', '2']);
    const ids = plan2.slots.map((s) => s.matchId);
    expect(ids.slice(-2)).toEqual(['k1', 'k2']);
  });
});

describe('deterministic', () => {
  it('gives the same plan for the same input', () => {
    const a = buildCourtQueues(groupOfFour(), ['1', '2']);
    const b = buildCourtQueues(groupOfFour(), ['1', '2']);
    expect(a).toEqual(b);
  });

  it('does not depend on the order matches are passed in', () => {
    const forwards = buildCourtQueues(groupOfFour(), ['1', '2']);
    const backwards = buildCourtQueues([...groupOfFour()].reverse(), ['1', '2']);
    expect(backwards.slots.map((s) => s.matchId)).toEqual(forwards.slots.map((s) => s.matchId));
  });

  it('returns nothing when there are no courts', () => {
    const plan = buildCourtQueues(groupOfFour(), []);
    expect(plan.slots).toEqual([]);
    expect(plan.warnings.join(' ')).toMatch(/court/i);
  });
});

describe('next match skips unplayable matches with the right reason', () => {
  const queued = (
    id: string,
    number: number,
    queueOrder: number,
    a: QueuedMatch['a'],
    b: QueuedMatch['b'],
    status: QueuedMatch['status'] = 'scheduled',
  ): QueuedMatch => ({
    id,
    number,
    courtId: '1',
    queueOrder,
    status,
    a,
    b,
  });

  const entry = (entryId: string) => ({ state: 'entry' as const, entryId });

  it('returns the first playable match', () => {
    const result = nextMatch(
      [queued('m1', 1, 1, entry('e1'), entry('e2'))],
      { liveEntryCourts: new Map(), },
    );
    expect(result.next?.id).toBe('m1');
    expect(result.blocked).toEqual([]);
  });

  it('skips a match waiting on an unresolved slot and says what it waits for', () => {
    const result = nextMatch(
      [
        queued('m1', 1, 1, { state: 'pending', label: 'Winner of M12' }, entry('e2')),
        queued('m2', 2, 2, entry('e3'), entry('e4')),
      ],
      { liveEntryCourts: new Map(), },
    );
    expect(result.next?.id).toBe('m2');
    expect(result.blocked).toEqual([{ matchId: 'm1', reason: 'Waiting for Winner of M12' }]);
  });

  it('skips a match whose entry is on another court and names the court', () => {
    const result = nextMatch(
      [
        queued('m1', 1, 1, entry('e1'), entry('e2')),
        queued('m2', 2, 2, entry('e3'), entry('e4')),
      ],
      {
        liveEntryCourts: new Map([['e2', '2']]),
        entryNames: new Map([['e2', 'Arun & Bala']]),
      },
    );
    expect(result.next?.id).toBe('m2');
    expect(result.blocked[0]?.reason).toBe('Arun & Bala are on court 2');
  });

  it('skips a match that is not scheduled', () => {
    const result = nextMatch(
      [
        queued('m1', 1, 1, entry('e1'), entry('e2'), 'done'),
        queued('m2', 2, 2, entry('e3'), entry('e4')),
      ],
      { liveEntryCourts: new Map(), },
    );
    expect(result.next?.id).toBe('m2');
    expect(result.blocked[0]?.reason).toMatch(/done/i);
  });

  it('returns no match when nothing in the queue is playable', () => {
    const result = nextMatch(
      [queued('m1', 1, 1, { state: 'pending', label: 'Winner of M12' }, entry('e2'))],
      { liveEntryCourts: new Map(), },
    );
    expect(result.next).toBeNull();
    expect(result.blocked).toHaveLength(1);
  });

  it('treats a bye slot as not playable, since there is nobody to play', () => {
    const playability = matchPlayability(
      queued('m1', 1, 1, entry('e1'), { state: 'bye' }),
      { liveEntryCourts: new Map(), },
    );
    expect(playability.playable).toBe(false);
  });
});

describe('a referee can start any playable match on their court', () => {
  const entry = (entryId: string) => ({ state: 'entry' as const, entryId });
  const queued = (
    id: string,
    queueOrder: number,
    a: QueuedMatch['a'],
    b: QueuedMatch['b'],
    status: QueuedMatch['status'] = 'scheduled',
  ): QueuedMatch => ({ id, number: queueOrder, courtId: '3', queueOrder, status, a, b });
  const free = { liveEntryCourts: new Map<string, string>() };

  it('lists every scheduled match in queue order, not only the first', () => {
    const list = listPlayability(
      [
        queued('m2', 2, entry('e3'), entry('e4')),
        queued('m1', 1, entry('e1'), entry('e2')),
        queued('m0', 0, entry('e5'), entry('e6'), 'done'),
      ],
      free,
    );
    expect(list.map((item) => item.match.id)).toEqual(['m1', 'm2']);
    expect(list.every((item) => item.playability.playable)).toBe(true);
  });

  it('keeps a match playable after an entry played earlier, whatever the order courts finished in', () => {
    // The bug this replaces: courts 1 and 2 finished their later matches first, and a
    // team that had already played was told it needed four more slots of rest.
    const list = listPlayability([queued('m3', 1, entry('e1'), entry('e2'))], free);
    expect(list[0]?.playability).toEqual({ playable: true });
  });

  it('still refuses a match when one of its entries is on another court', () => {
    const list = listPlayability(
      [queued('m1', 1, entry('e1'), entry('e2')), queued('m2', 2, entry('e3'), entry('e4'))],
      { liveEntryCourts: new Map([['e1', '2']]), entryNames: new Map([['e1', 'Arun & Bala']]) },
    );
    expect(list[0]?.playability).toEqual({ playable: false, reason: 'Arun & Bala are on court 2' });
    expect(list[1]?.playability).toEqual({ playable: true });
  });

  it('still refuses a match whose slot has not resolved', () => {
    const list = listPlayability(
      [queued('m1', 1, { state: 'pending', label: 'Winner of M12' }, entry('e2'))],
      free,
    );
    expect(list[0]?.playability).toEqual({ playable: false, reason: 'Waiting for Winner of M12' });
  });
});
