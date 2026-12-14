// Where each knockout match sits when the bracket is drawn: a column per round, a vertical
// position per match, and the links from a match to the one its winner feeds.
//
// Positions follow the "winner of" references, not the match numbers. The draw numbers
// matches 1..n within each round and leaves out a match against a bye (BRACKET above), so a
// six-team bracket has two quarter-finals, not four, and a round's index says nothing about
// where it belongs vertically. Each match is centred between the matches that feed it; one
// with a single feeder sits level with it (the other side is a seed that skipped a round);
// one with no feeders takes the next free row. The third-place match, whose slots are "loser
// of" references, sits in the final's column just under the final: that column holds nothing
// else, so it costs no extra height.

import type { SlotRef } from './types/firestore.ts';

export interface LayoutMatch {
  readonly id: string;
  readonly round: number;
  readonly bracketPosition?: number;
  readonly number: number;
  readonly slotA: SlotRef;
  readonly slotB: SlotRef;
}

export interface LayoutNode {
  readonly id: string;
  /** 0 for the first round shown, increasing towards the final. */
  readonly column: number;
  /** Vertical centre, in units of one first-round match slot. */
  readonly y: number;
  readonly thirdPlace: boolean;
}

export interface LayoutLink {
  readonly from: string;
  readonly to: string;
  /** Which of the child's two slots this winner fills. */
  readonly side: 'a' | 'b';
}

export interface BracketLayout {
  readonly nodes: readonly LayoutNode[];
  readonly links: readonly LayoutLink[];
  readonly columns: number;
  /** Total height in slot units, including the third-place match. */
  readonly height: number;
}

const isThirdPlace = (match: LayoutMatch): boolean =>
  match.slotA.type === 'loserOf' || match.slotB.type === 'loserOf';

export function layoutBracket(matches: readonly LayoutMatch[]): BracketLayout {
  const third = matches.filter(isThirdPlace);
  const tree = matches.filter((match) => !isThirdPlace(match));
  const ids = new Set(tree.map((match) => match.id));

  const rounds = [...new Set(tree.map((match) => match.round))].sort((x, y) => x - y);
  const columnOf = new Map(rounds.map((round, index) => [round, index]));
  const y = new Map<string, number>();
  const links: LayoutLink[] = [];

  for (const round of rounds) {
    const inRound = tree
      .filter((match) => match.round === round)
      .sort((x, z) => (x.bracketPosition ?? 0) - (z.bracketPosition ?? 0) || x.number - z.number);

    let previous = -1;
    for (const match of inRound) {
      const feeders: number[] = [];
      for (const [slot, side] of [
        [match.slotA, 'a'],
        [match.slotB, 'b'],
      ] as const) {
        if (slot.type === 'winnerOf' && ids.has(slot.matchId)) {
          links.push({ from: slot.matchId, to: match.id, side });
          const feederY = y.get(slot.matchId);
          if (feederY !== undefined) feeders.push(feederY);
        }
      }
      const wanted = feeders.length === 0 ? previous + 1 : feeders.reduce((sum, value) => sum + value, 0) / feeders.length;
      // Never closer than one slot to the match above it, so cards cannot overlap.
      const placed = Math.max(wanted, previous + 1);
      y.set(match.id, placed);
      previous = placed;
    }
  }

  const nodes: LayoutNode[] = tree.map((match) => ({
    id: match.id,
    column: columnOf.get(match.round) ?? 0,
    y: y.get(match.id) ?? 0,
    thirdPlace: false,
  }));

  const columns = rounds.length;
  let height = nodes.reduce((max, node) => Math.max(max, node.y + 1), 0);

  if (third.length > 0 && columns > 0) {
    const finalColumn = columns - 1;
    const finalNode = nodes.find((node) => node.column === finalColumn);
    const below = (finalNode?.y ?? 0) + 1.3;
    for (const match of third) {
      nodes.push({ id: match.id, column: finalColumn, y: below, thirdPlace: true });
    }
    height = Math.max(height, below + 1);
  }

  return { nodes, links, columns, height };
}
