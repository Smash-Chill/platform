import { describe, expect, it } from 'vitest';
import { buildBracket, seedPairs, type BracketQualifier } from './bracket.ts';

// The describe names are the test cases listed in docs/ENGINE.md section 7, verbatim.

/** `n` qualifiers from `groups` groups, seeded 1..n, winners first then runners-up. */
function qualifiers(n: number, groups = n): BracketQualifier[] {
  const perRank = Math.ceil(n / groups);
  const out: BracketQualifier[] = [];
  let seed = 1;
  for (let rank = 1; rank <= perRank && seed <= n; rank += 1) {
    for (let g = 1; g <= groups && seed <= n; g += 1) {
      out.push({ seed, groupId: `g${String(g)}`, groupRank: rank });
      seed += 1;
    }
  }
  return out;
}

const standard = (n: number) =>
  buildBracket({
    stageId: 's1',
    qualifiers: qualifiers(n),
    seeding: 'standard',
    thirdPlace: false,
    drawSeed: 1,
  });

describe('8 qualifiers: 4 QF, 2 SF, 1 Final, plus 3rd place when enabled; every reference valid.', () => {
  const bracket = standard(8);

  it('creates 4 quarter-finals, 2 semi-finals and a final', () => {
    expect(bracket.bracketSize).toBe(8);
    const byName = (name: string) => bracket.matches.filter((m) => m.roundName === name);
    expect(byName('QF')).toHaveLength(4);
    expect(byName('SF')).toHaveLength(2);
    expect(byName('Final')).toHaveLength(1);
    expect(bracket.matches).toHaveLength(7);
  });

  it('pairs the first round 1 v 8, 4 v 5, 3 v 6, 2 v 7', () => {
    const first = bracket.matches.filter((m) => m.round === 1);
    const pairs = first.map((m) => [
      m.slotA.type === 'seedRank' ? m.slotA.seed : null,
      m.slotB.type === 'seedRank' ? m.slotB.seed : null,
    ]);
    expect(pairs).toEqual([
      [1, 8],
      [4, 5],
      [3, 6],
      [2, 7],
    ]);
  });

  it('references winners of earlier matches in later rounds', () => {
    const semis = bracket.matches.filter((m) => m.roundName === 'SF');
    for (const semi of semis) {
      expect(semi.slotA.type).toBe('winnerOf');
      expect(semi.slotB.type).toBe('winnerOf');
    }
  });

  it('adds a third-place match referencing the losers of both semi-finals when enabled', () => {
    const withThird = buildBracket({
      stageId: 's1',
      qualifiers: qualifiers(8),
      seeding: 'standard',
      thirdPlace: true,
      drawSeed: 1,
    });
    const third = withThird.matches.find((m) => m.roundName === '3rd place');
    expect(third).toBeDefined();
    expect(third?.slotA.type).toBe('loserOf');
    expect(third?.slotB.type).toBe('loserOf');

    const semiKeys = withThird.matches.filter((m) => m.roundName === 'SF').map((m) => m.key);
    const referenced = [third?.slotA, third?.slotB].map((slot) =>
      slot !== undefined && 'matchId' in slot ? slot.matchId : null,
    );
    expect(referenced.sort()).toEqual([...semiKeys].sort());
  });

  it('has only valid references: every matchId names a match in this bracket', () => {
    const keys = new Set(bracket.matches.map((m) => m.key));
    for (const match of bracket.matches) {
      for (const slot of [match.slotA, match.slotB]) {
        if (slot.type === 'winnerOf' || slot.type === 'loserOf') {
          expect(keys.has(slot.matchId)).toBe(true);
        } else if (slot.type === 'seedRank') {
          expect(slot.seed).toBeGreaterThanOrEqual(1);
          expect(slot.seed).toBeLessThanOrEqual(8);
          expect(slot.stageId).toBe('s1');
        }
      }
    }
  });

  it('names rounds by the number of entries in them', () => {
    expect(standard(2).matches.map((m) => m.roundName)).toEqual(['Final']);
    expect(standard(4).matches.map((m) => m.roundName)).toEqual(['SF', 'SF', 'Final']);
    expect(new Set(standard(16).matches.map((m) => m.roundName))).toEqual(
      new Set(['R16', 'QF', 'SF', 'Final']),
    );
    expect(standard(32).matches.some((m) => m.roundName === 'Round of 32')).toBe(true);
  });
});

describe('6 qualifiers: seeds 1 and 2 have byes; only 2 QF matches are created.', () => {
  const bracket = standard(6);

  it('rounds the bracket up to 8', () => {
    expect(bracket.bracketSize).toBe(8);
  });

  it('creates only the two first-round matches that have no bye', () => {
    const first = bracket.matches.filter((m) => m.round === 1);
    expect(first).toHaveLength(2);
    const pairs = first.map((m) => [
      m.slotA.type === 'seedRank' ? m.slotA.seed : null,
      m.slotB.type === 'seedRank' ? m.slotB.seed : null,
    ]);
    // 1 v 8 and 2 v 7 are byes, so only 4 v 5 and 3 v 6 are played.
    expect(pairs).toEqual([
      [4, 5],
      [3, 6],
    ]);
  });

  it('lets the seeded slot of the next round reference the seed directly', () => {
    const semis = bracket.matches.filter((m) => m.roundName === 'SF');
    expect(semis).toHaveLength(2);
    const firstSemi = semis[0];
    expect(firstSemi?.slotA).toEqual({ type: 'seedRank', stageId: 's1', seed: 1 });
    expect(firstSemi?.slotB.type).toBe('winnerOf');
    const secondSemi = semis[1];
    expect(secondSemi?.slotB).toEqual({ type: 'seedRank', stageId: 's1', seed: 2 });
  });

  it('never creates a match against a bye', () => {
    for (const match of bracket.matches) {
      expect(match.slotA.type).not.toBe('bye');
      expect(match.slotB.type).not.toBe('bye');
    }
  });
});

describe('12 qualifiers from 6 groups with crossover: no same-group pair in the first round.', () => {
  const crossover = buildBracket({
    stageId: 's1',
    qualifiers: qualifiers(12, 6),
    seeding: 'crossover',
    thirdPlace: false,
    drawSeed: 1,
  });

  it('uses group-rank references', () => {
    for (const match of crossover.matches.filter((m) => m.round === 1)) {
      for (const slot of [match.slotA, match.slotB]) {
        expect(slot.type).toBe('groupRank');
      }
    }
  });

  it('never pairs two entries from the same group in the first round', () => {
    for (const match of crossover.matches.filter((m) => m.round === 1)) {
      const a = match.slotA.type === 'groupRank' ? match.slotA.groupId : 'a';
      const b = match.slotB.type === 'groupRank' ? match.slotB.groupId : 'b';
      expect(a).not.toBe(b);
    }
  });

  it('places every runner-up in the half opposite its own group winner', () => {
    expect(crossover.warnings).toEqual([]);
    const halfOf = new Map(crossover.placements.map((p) => [`${p.groupId}#${String(p.groupRank)}`, p.half]));
    for (let g = 1; g <= 6; g += 1) {
      const winner = halfOf.get(`g${String(g)}#1`);
      const runnerUp = halfOf.get(`g${String(g)}#2`);
      expect(winner).toBeDefined();
      expect(runnerUp).toBeDefined();
      expect(runnerUp).not.toBe(winner);
    }
  });

  it('still separates winner and runner-up when the slots do not line up by luck', () => {
    // 12 from 6 is a trap: that bracket's runner-up slots happen to be the exact
    // complement of the winners' halves, so even assigning them in order satisfies the
    // rule. 10 from 5 does not line up, and assigning in order would put g2 and g4 in
    // the same half as their own group winner.
    const awkward = buildBracket({
      stageId: 's1',
      qualifiers: qualifiers(10, 5),
      seeding: 'crossover',
      thirdPlace: false,
      drawSeed: 1,
    });
    expect(awkward.warnings).toEqual([]);
    const halfOf = new Map(
      awkward.placements.map((pl) => [`${pl.groupId}#${String(pl.groupRank)}`, pl.half]),
    );
    for (let g = 1; g <= 5; g += 1) {
      expect(halfOf.get(`g${String(g)}#2`)).not.toBe(halfOf.get(`g${String(g)}#1`));
    }
    for (const match of awkward.matches.filter((m) => m.round === 1)) {
      const a = match.slotA.type === 'groupRank' ? match.slotA.groupId : 'a';
      const b = match.slotB.type === 'groupRank' ? match.slotB.groupId : 'b';
      expect(a).not.toBe(b);
    }
  });

  it('places all 12 qualifiers and leaves 4 byes', () => {
    expect(crossover.placements).toHaveLength(12);
    expect(crossover.bracketSize).toBe(16);
  });
});

describe('Every non-final match is referenced exactly once by a later match (plus once by the third-place match for semifinals).', () => {
  for (const count of [4, 6, 8, 11, 12, 16]) {
    it(`holds for ${String(count)} qualifiers`, () => {
      const bracket = buildBracket({
        stageId: 's1',
        qualifiers: qualifiers(count),
        seeding: 'standard',
        thirdPlace: true,
        drawSeed: 1,
      });

      const counts = new Map(bracket.matches.map((m) => [m.key, 0]));
      for (const match of bracket.matches) {
        for (const slot of [match.slotA, match.slotB]) {
          if (slot.type === 'winnerOf' || slot.type === 'loserOf') {
            counts.set(slot.matchId, (counts.get(slot.matchId) ?? 0) + 1);
          }
        }
      }

      for (const match of bracket.matches) {
        const references = counts.get(match.key) ?? 0;
        if (match.roundName === 'Final' || match.roundName === '3rd place') {
          expect(references).toBe(0);
        } else if (match.roundName === 'SF') {
          // Once by the final, once by the third-place match.
          expect(references).toBe(2);
        } else {
          expect(references).toBe(1);
        }
      }
    });
  }
});

describe('Additional cases implied by the spec', () => {
  it('generates the documented 16 placement', () => {
    expect(seedPairs(16)).toEqual([
      [1, 16],
      [8, 9],
      [5, 12],
      [4, 13],
      [3, 14],
      [6, 11],
      [7, 10],
      [2, 15],
    ]);
  });

  it('keeps the two top seeds apart until the final', () => {
    const pairs = seedPairs(16);
    const halfOf = (seed: number) =>
      pairs.findIndex(([a, b]) => a === seed || b === seed) < pairs.length / 2 ? 'A' : 'B';
    expect(halfOf(1)).not.toBe(halfOf(2));
  });

  it('skips the third-place match when there are not two semi-finals', () => {
    const tiny = buildBracket({
      stageId: 's1',
      qualifiers: qualifiers(2),
      seeding: 'standard',
      thirdPlace: true,
      drawSeed: 1,
    });
    expect(tiny.matches.map((m) => m.roundName)).toEqual(['Final']);
    expect(tiny.warnings.join(' ')).toMatch(/third/i);
  });

  it('produces nothing for fewer than two qualifiers', () => {
    const none = buildBracket({
      stageId: 's1',
      qualifiers: qualifiers(1),
      seeding: 'standard',
      thirdPlace: false,
      drawSeed: 1,
    });
    expect(none.matches).toEqual([]);
    expect(none.warnings.join(' ')).toMatch(/qualifier/i);
  });

  it('is deterministic for random seeding and varies by draw seed', () => {
    const build = (drawSeed: number) =>
      buildBracket({
        stageId: 's1',
        qualifiers: qualifiers(8),
        seeding: 'random',
        thirdPlace: false,
        drawSeed,
      });
    expect(build(7)).toEqual(build(7));
    expect(build(7).matches).not.toEqual(build(8).matches);
  });

  it('gives every match a distinct key and bracket position within its round', () => {
    const bracket = standard(16);
    expect(new Set(bracket.matches.map((m) => m.key)).size).toBe(bracket.matches.length);
    for (const round of [1, 2, 3, 4]) {
      const positions = bracket.matches
        .filter((m) => m.round === round)
        .map((m) => m.bracketPosition);
      expect(new Set(positions).size).toBe(positions.length);
    }
  });
});
