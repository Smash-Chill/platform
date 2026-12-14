import { layoutBracket, type BracketLayout, type MatchStatus } from '@snc/engine';
import type { PublicTournament } from '../hooks/usePublicTournament.ts';

/** One side of a knockout match as the bracket draws it. */
export interface BracketSide {
  readonly name: string;
  /** Still a reference ("Winner of M12", "Seed 3") rather than a team. */
  readonly pending: boolean;
  readonly won: boolean;
  /** This side's points in each finished game. */
  readonly games: readonly number[];
  /** Current points while the match is live, otherwise null. */
  readonly live: number | null;
}

export interface BracketMatchView {
  readonly id: string;
  readonly number: number;
  readonly roundName: string;
  readonly status: MatchStatus;
  readonly decided: boolean;
  readonly isLive: boolean;
  readonly thirdPlace: boolean;
  readonly a: BracketSide;
  readonly b: BracketSide;
}

export interface Champion {
  readonly name: string;
  readonly runnerUp: string;
  /** Final score by game, for example "21-15  18-21  21-19". */
  readonly score: string;
  readonly thirdPlace: string | null;
}

export interface BracketModel {
  readonly matches: ReadonlyMap<string, BracketMatchView>;
  readonly layout: BracketLayout;
  readonly champion: Champion | null;
}

const isThirdPlace = (slotA: { type: string }, slotB: { type: string }): boolean =>
  slotA.type === 'loserOf' || slotB.type === 'loserOf';

/** The drawable knockout bracket of one category, derived from the live tournament data. */
export function buildBracketModel(data: PublicTournament, categoryId: string): BracketModel {
  const knockout = data.matches.filter(
    (match) => match.data.categoryId === categoryId && match.data.groupId === '',
  );

  const views = new Map<string, BracketMatchView>();
  for (const match of knockout) {
    const result = match.data.result;
    const live = data.liveAvailable ? data.liveByCourt[match.data.courtId] : undefined;
    const showingLive =
      match.data.status === 'live' && live !== undefined && live.matchId === match.id;

    const side = (which: 'a' | 'b'): BracketSide => ({
      name: data.nameOf(match.id, which),
      pending: data.slotOf(match.id, which)?.state !== 'entry',
      won: result?.winner === (which === 'a' ? 'A' : 'B'),
      games: (result?.games ?? []).map((game) => (which === 'a' ? game[0] : game[1])),
      live: showingLive ? (which === 'a' ? live.a : live.b) : null,
    });

    views.set(match.id, {
      id: match.id,
      number: match.data.number,
      roundName: match.data.roundName,
      status: match.data.status,
      decided: result !== undefined,
      isLive: showingLive,
      thirdPlace: isThirdPlace(match.data.slotA, match.data.slotB),
      a: side('a'),
      b: side('b'),
    });
  }

  const layout = layoutBracket(
    knockout.map((match) => ({
      id: match.id,
      round: match.data.round,
      number: match.data.number,
      slotA: match.data.slotA,
      slotB: match.data.slotB,
      ...(match.data.bracketPosition === undefined ? {} : { bracketPosition: match.data.bracketPosition }),
    })),
  );

  const finalMatch = knockout.find((match) => match.data.roundName === 'Final');
  const finalView = finalMatch === undefined ? undefined : views.get(finalMatch.id);
  const thirdView = [...views.values()].find((view) => view.thirdPlace && view.decided);

  let champion: Champion | null = null;
  if (finalMatch !== undefined && finalView !== undefined && finalView.decided) {
    const winner = finalView.a.won ? finalView.a : finalView.b.won ? finalView.b : null;
    const loser = winner === finalView.a ? finalView.b : finalView.a;
    if (winner !== null) {
      champion = {
        name: winner.name,
        runnerUp: loser.name,
        score: (finalMatch.data.result?.games ?? []).map((game) => `${game[0]}-${game[1]}`).join('  '),
        thirdPlace:
          thirdView === undefined ? null : thirdView.a.won ? thirdView.a.name : thirdView.b.won ? thirdView.b.name : null,
      };
    }
  }

  return { matches: views, layout, champion };
}
