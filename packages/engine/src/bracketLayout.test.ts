import { describe, expect, it } from 'vitest';
import { buildBracket } from './bracket.ts';
import { layoutBracket, type LayoutMatch } from './bracketLayout.ts';

// Real brackets from the engine's own builder, so the layout is tested on the shapes the
// draw actually produces, including the ones with byes.

function layoutFor(qualifierCount: number, thirdPlace = true) {
  const qualifiers = Array.from({ length: qualifierCount }, (_, index) => ({
    seed: index + 1,
    groupId: `g${String((index % 4) + 1)}`,
    groupRank: Math.floor(index / 4) + 1,
  }));
  const built = buildBracket({ stageId: 'groups', qualifiers, seeding: 'standard', thirdPlace, drawSeed: 7 });
  const matches: LayoutMatch[] = built.matches.map((match, index) => ({
    id: match.key,
    round: match.round,
    bracketPosition: match.bracketPosition,
    number: index + 1,
    slotA: match.slotA,
    slotB: match.slotB,
  }));
  return { matches, layout: layoutBracket(matches) };
}

const yOf = (layout: ReturnType<typeof layoutBracket>, id: string) => layout.nodes.find((n) => n.id === id)?.y;

describe('a full eight-team bracket', () => {
  const { layout } = layoutFor(8);

  it('has three columns: quarter-finals, semi-finals, final', () => {
    expect(layout.columns).toBe(3);
    expect(layout.nodes.filter((n) => n.column === 0)).toHaveLength(4);
    expect(layout.nodes.filter((n) => n.column === 1 && !n.thirdPlace)).toHaveLength(2);
  });

  it('puts each match between the two that feed it', () => {
    const [sf1, sf2] = layout.nodes.filter((n) => n.column === 1 && !n.thirdPlace);
    const quarters = layout.nodes.filter((n) => n.column === 0).map((n) => n.y);
    expect(sf1?.y).toBeCloseTo(((quarters[0] ?? 0) + (quarters[1] ?? 0)) / 2);
    expect(sf2?.y).toBeCloseTo(((quarters[2] ?? 0) + (quarters[3] ?? 0)) / 2);
  });

  it('links every non-final match to the match its winner feeds', () => {
    expect(layout.links).toHaveLength(6);
  });

  it('places the third-place match under the final, in the final column', () => {
    const third = layout.nodes.find((n) => n.thirdPlace);
    const final = layout.nodes.find((n) => n.column === 2 && !n.thirdPlace);
    expect(third?.column).toBe(2);
    expect(third?.y).toBeGreaterThan((final?.y ?? 0) + 0.99);
    expect(layout.height).toBeGreaterThan(third?.y ?? 99);
  });
});

describe('a six-team bracket, where two seeds skip the first round', () => {
  const { layout, matches } = layoutFor(6);

  it('has only two quarter-finals', () => {
    expect(layout.nodes.filter((n) => n.column === 0)).toHaveLength(2);
  });

  it('keeps every match at least one slot clear of its neighbour in the column', () => {
    for (let column = 0; column < layout.columns; column += 1) {
      const ys = layout.nodes.filter((n) => n.column === column && !n.thirdPlace).map((n) => n.y).sort((a, b) => a - b);
      for (let i = 1; i < ys.length; i += 1) expect((ys[i] ?? 0) - (ys[i - 1] ?? 0)).toBeGreaterThanOrEqual(1);
    }
  });

  it('puts a semi-final with one feeder level with that feeder', () => {
    for (const match of matches.filter((m) => m.round === 2)) {
      const feeders = [match.slotA, match.slotB].filter((s) => s.type === 'winnerOf');
      if (feeders.length === 1 && feeders[0]?.type === 'winnerOf') {
        expect(yOf(layout, match.id)).toBeCloseTo(yOf(layout, feeders[0].matchId) ?? -1);
      }
    }
  });
});

describe('a four-team bracket without a third-place match', () => {
  const { layout } = layoutFor(4, false);

  it('is two columns with no third-place node', () => {
    expect(layout.columns).toBe(2);
    expect(layout.nodes.some((n) => n.thirdPlace)).toBe(false);
    expect(layout.height).toBeCloseTo(2);
  });
});
