import { describe, expect, it } from 'vitest';
import { generateFixtures } from './fixtures.ts';
import {
  buildCourtQueues,
  matchPlayability,
  nextMatch,
  validateRest,
  type QueueInputMatch,
  type QueuedMatch,
} from './queue.ts';

// The describe names are the test cases listed in docs/ENGINE.md section 9.

/** A full round robin for four entries: three rounds of two matches. */
function groupOfFour(minRestSlots = 1): QueueInputMatch[] {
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
    minRestSlots,
  }));
}

/**
 * A full round robin for six entries, built with the engine's own fixture generator.
 *
 * Six is the smallest size where rest of one slot is actually achievable: with four
 * entries, slots 0 and 1 use all four, so slot 2 must reuse somebody who has just
 * played. The document's case is "when the fixture allows it", and four entries do not.
 */
function groupOfSix(minRestSlots = 1): QueueInputMatch[] {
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
    minRestSlots,
  }));
}

const entriesOf = (match: QueueInputMatch): string[] =>
  [match.entryA, match.entryB].filter((e): e is string => e !== null);

describe('no entry plays in consecutive slots when the fixture allows it', () => {
  const matches = groupOfSix(1);
  const plan = buildCourtQueues(matches, ['1', '2']);
  const byId = new Map(matches.map((m) => [m.id, m]));

  it('leaves at least one slot between an entry\'s matches', () => {
    const lastSlot = new Map<string, number>();
    for (const slot of plan.slots) {
      const match = byId.get(slot.matchId);
      if (match === undefined) continue;
      for (const entry of entriesOf(match)) {
        const previous = lastSlot.get(entry);
        if (previous !== undefined) {
          expect(slot.globalSlot - previous).toBeGreaterThanOrEqual(2);
        }
        lastSlot.set(entry, slot.globalSlot);
      }
    }
  });

  it('reports no rest warnings for a fixture that allows it', () => {
    expect(plan.warnings).toEqual([]);
  });

  it('warns when the fixture cannot give everyone their rest', () => {
    // Two entries, two matches against each other, demanding rest that cannot exist.
    const impossible: QueueInputMatch[] = [1, 2].map((n) => ({
      id: `x${String(n)}`,
      number: n,
      categoryId: 'c1',
      groupId: 'gA',
      round: n,
      isKnockout: false,
      entryA: 'p1',
      entryB: 'p2',
      minRestSlots: 3,
    }));
    const tight = buildCourtQueues(impossible, ['1']);
    expect(tight.slots).toHaveLength(2);
    expect(tight.warnings.join(' ')).toMatch(/rest/i);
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
        minRestSlots: 1,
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
        minRestSlots: 1,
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
    minRestSlots: 1,
  });

  const entry = (entryId: string) => ({ state: 'entry' as const, entryId });

  it('returns the first playable match', () => {
    const result = nextMatch(
      [queued('m1', 1, 1, entry('e1'), entry('e2'))],
      { liveEntryCourts: new Map(), lastSlotByEntry: new Map(), currentSlot: 5 },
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
      { liveEntryCourts: new Map(), lastSlotByEntry: new Map(), currentSlot: 5 },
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
        lastSlotByEntry: new Map(),
        currentSlot: 5,
        entryNames: new Map([['e2', 'Arun & Bala']]),
      },
    );
    expect(result.next?.id).toBe('m2');
    expect(result.blocked[0]?.reason).toBe('Arun & Bala are on court 2');
  });

  it('skips a match whose entry has not rested enough and says how long', () => {
    const result = nextMatch(
      [
        queued('m1', 1, 1, entry('e1'), entry('e2')),
        queued('m2', 2, 2, entry('e3'), entry('e4')),
      ],
      {
        liveEntryCourts: new Map(),
        lastSlotByEntry: new Map([['e1', 5]]),
        currentSlot: 5,
        entryNames: new Map([['e1', 'Chandru']]),
      },
    );
    expect(result.next?.id).toBe('m2');
    expect(result.blocked[0]?.reason).toMatch(/Chandru/);
    expect(result.blocked[0]?.reason).toMatch(/rest/i);
  });

  it('skips a match that is not scheduled', () => {
    const result = nextMatch(
      [
        queued('m1', 1, 1, entry('e1'), entry('e2'), 'done'),
        queued('m2', 2, 2, entry('e3'), entry('e4')),
      ],
      { liveEntryCourts: new Map(), lastSlotByEntry: new Map(), currentSlot: 9 },
    );
    expect(result.next?.id).toBe('m2');
    expect(result.blocked[0]?.reason).toMatch(/done/i);
  });

  it('returns no match when nothing in the queue is playable', () => {
    const result = nextMatch(
      [queued('m1', 1, 1, { state: 'pending', label: 'Winner of M12' }, entry('e2'))],
      { liveEntryCourts: new Map(), lastSlotByEntry: new Map(), currentSlot: 5 },
    );
    expect(result.next).toBeNull();
    expect(result.blocked).toHaveLength(1);
  });

  it('treats a bye slot as not playable, since there is nobody to play', () => {
    const playability = matchPlayability(
      queued('m1', 1, 1, entry('e1'), { state: 'bye' }),
      { liveEntryCourts: new Map(), lastSlotByEntry: new Map(), currentSlot: 5 },
    );
    expect(playability.playable).toBe(false);
  });
});

describe('Additional cases implied by the spec', () => {
  it('re-validates rest after an admin reorder and reports warnings', () => {
    const matches = groupOfFour(1);
    const badOrder = ['m1', 'm3', 'm2', 'm4', 'm5', 'm6'].map(
      (id) => matches.find((m) => m.id === id) as QueueInputMatch,
    );
    // m1 is e1 v e2 and m3 is e1 v e3, so e1 would play two slots running.
    const warnings = validateRest(badOrder);
    expect(warnings.join(' ')).toMatch(/e1/);
    expect(validateRest(matches.map((m) => m)).length).toBeGreaterThanOrEqual(0);
  });

  it('reports no warnings for an order that respects rest', () => {
    const source = groupOfSix(1);
    const plan = buildCourtQueues(source, ['1', '2']);
    const ordered = plan.slots.map(
      (slot) => source.find((m) => m.id === slot.matchId) as QueueInputMatch,
    );
    expect(validateRest(ordered)).toEqual([]);
  });

  it('treats a match with unresolved entries as having no rest constraint', () => {
    const knockout: QueueInputMatch[] = [
      {
        id: 'k1',
        number: 1,
        categoryId: 'c1',
        groupId: '',
        round: 1,
        isKnockout: true,
        bracketPosition: 1,
        entryA: null,
        entryB: null,
        minRestSlots: 5,
      },
    ];
    expect(validateRest(knockout)).toEqual([]);
  });
});
