import { describe, expect, it } from 'vitest';
import { stageKey } from './resolver.ts';
import { deriveTournamentState } from './tournamentState.ts';
import type { Category, Entry, Group, Match } from './types/firestore.ts';
import type { ScoringRules } from './types/stage.ts';

// Two groups of three feeding a four-team knockout: the shape that was reported stuck
// ("I finalized the groups and the next round never filled in").

const rules: ScoringRules = { pointsToWin: 21, bestOf: 3, winBy2: true, goldenPointAt: 29, changeEndsAt: 11 };

const category = {
  name: 'Open',
  stages: [
    {
      id: 'gs',
      type: 'groups',
      tieBreaks: ['wins', 'pointDiff'],
      walkoverScoring: 'winOnly',
      qualify: { perGroup: 2, bestRunnersUp: 0 },
    },
  ],
} as unknown as Category;

const entryRow = (id: string) => ({ id, data: { displayName: id } as unknown as Entry });

const groupRow = (
  id: string,
  entryIds: string[],
  status: 'open' | 'finalized',
  tieDecisions?: string[],
) => ({
  id,
  data: {
    name: id.toUpperCase(),
    categoryId: 'open',
    stageId: 'gs',
    entryIds,
    status,
    ...(tieDecisions === undefined ? {} : { tieDecisions }),
  } as unknown as Group,
});

let number = 0;
/** A finished group match: A wins both games, by `margin` points a game. */
function played(groupId: string, a: string, b: string, margin: number) {
  number += 1;
  return {
    id: `m${String(number)}`,
    data: {
      number,
      categoryId: 'open',
      stageId: 'gs',
      groupId,
      status: 'done',
      playedEntryA: a,
      playedEntryB: b,
      rules,
      slotA: { type: 'entry', entryId: a },
      slotB: { type: 'entry', entryId: b },
      result: { winner: 'A', games: [[21, 21 - margin], [21, 21 - margin]] },
    } as unknown as Match,
  };
}

const knockout = (id: string, nr: number, slotA: unknown, slotB: unknown) => ({
  id,
  data: { number: nr, categoryId: 'open', stageId: 'ko', groupId: '', status: 'scheduled', rules, slotA, slotB } as unknown as Match,
});

const groupMatches = [
  // a1 is best, a2 next; b1 best, b2 next. Margins make a1 the better winner than b1, and
  // b2 (loses by less) the better runner-up than a2.
  played('ga', 'a1', 'a2', 15),
  played('ga', 'a1', 'a3', 15),
  played('ga', 'a2', 'a3', 5),
  played('gb', 'b1', 'b2', 8),
  played('gb', 'b1', 'b3', 8),
  played('gb', 'b2', 'b3', 3),
];

const bracket = [
  knockout('sf1', 7, { type: 'seedRank', stageId: 'gs', seed: 1 }, { type: 'seedRank', stageId: 'gs', seed: 4 }),
  knockout('sf2', 8, { type: 'seedRank', stageId: 'gs', seed: 2 }, { type: 'seedRank', stageId: 'gs', seed: 3 }),
];

const entries = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'].map(entryRow);
const slot = (state: ReturnType<typeof deriveTournamentState>, match: string, side: 'a' | 'b') =>
  state.resolutions.get(match)?.[side];

describe('a standard-seeded knockout fills in once every group is finalized', () => {
  it('resolves Seed 1 to 4 from the group tables', () => {
    const state = deriveTournamentState({
      categories: [{ id: 'open', data: category }],
      entries,
      groups: [groupRow('ga', ['a1', 'a2', 'a3'], 'finalized'), groupRow('gb', ['b1', 'b2', 'b3'], 'finalized')],
      matches: [...groupMatches, ...bracket],
    });
    expect(state.seedOrderByStage.get(stageKey('open', 'gs'))).toEqual(['a1', 'b1', 'b2', 'a2']);
    expect(slot(state, 'sf1', 'a')).toEqual({ state: 'entry', entryId: 'a1' });
    expect(slot(state, 'sf1', 'b')).toEqual({ state: 'entry', entryId: 'a2' });
    expect(slot(state, 'sf2', 'a')).toEqual({ state: 'entry', entryId: 'b1' });
    expect(slot(state, 'sf2', 'b')).toEqual({ state: 'entry', entryId: 'b2' });
  });

  it('keeps every seed pending while one group is still open', () => {
    const state = deriveTournamentState({
      categories: [{ id: 'open', data: category }],
      entries,
      groups: [groupRow('ga', ['a1', 'a2', 'a3'], 'finalized'), groupRow('gb', ['b1', 'b2', 'b3'], 'open')],
      matches: [...groupMatches, ...bracket],
    });
    expect(slot(state, 'sf1', 'a')).toEqual({ state: 'pending', label: 'Seed 1' });
    expect(slot(state, 'sf2', 'b')).toEqual({ state: 'pending', label: 'Seed 3' });
  });
});

describe('a group-rank slot resolves from the table, not from the draw order', () => {
  it('puts the group winner in "1st" even when nobody was tied and no decision was recorded', () => {
    // Drawn as a3, a1, a2: draw order must not leak into who finishes first.
    const state = deriveTournamentState({
      categories: [{ id: 'open', data: category }],
      entries,
      groups: [groupRow('ga', ['a3', 'a1', 'a2'], 'finalized'), groupRow('gb', ['b1', 'b2', 'b3'], 'finalized')],
      matches: [
        ...groupMatches,
        knockout('x1', 9, { type: 'groupRank', groupId: 'ga', rank: 1 }, { type: 'groupRank', groupId: 'gb', rank: 2 }),
      ],
    });
    expect(slot(state, 'x1', 'a')).toEqual({ state: 'entry', entryId: 'a1' });
    expect(slot(state, 'x1', 'b')).toEqual({ state: 'entry', entryId: 'b2' });
  });

  it('stays pending until that group is finalized', () => {
    const state = deriveTournamentState({
      categories: [{ id: 'open', data: category }],
      entries,
      groups: [groupRow('ga', ['a1', 'a2', 'a3'], 'open'), groupRow('gb', ['b1', 'b2', 'b3'], 'finalized')],
      matches: [
        ...groupMatches,
        knockout('x1', 9, { type: 'groupRank', groupId: 'ga', rank: 1 }, { type: 'groupRank', groupId: 'gb', rank: 1 }),
      ],
    });
    expect(slot(state, 'x1', 'a')?.state).toBe('pending');
    expect(slot(state, 'x1', 'b')).toEqual({ state: 'entry', entryId: 'b1' });
  });
});

describe('two categories sharing the same stage ids do not interfere', () => {
  // Every category's stages are called "gs" here (and "groups" in real tournaments), which
  // is what broke: one category's knockout waited for the other's groups, and the other's
  // seed list overwrote its own.
  const womenCategory = category;
  const womenGroup = (id: string, ids: string[], status: 'open' | 'finalized') => {
    const row = groupRow(id, ids, status);
    return { ...row, data: { ...row.data, categoryId: 'women' } as Group };
  };
  const womenPlayed = (groupId: string, a: string, b: string) => {
    const m = played(groupId, a, b, 9);
    return { ...m, data: { ...m.data, categoryId: 'women' } as Match };
  };
  const menSemi = (id: string, nr: number, a: number, b: number) => {
    const m = knockout(id, nr, { type: 'seedRank', stageId: 'gs', seed: a }, { type: 'seedRank', stageId: 'gs', seed: b });
    return { ...m, data: { ...m.data, categoryId: 'open' } as Match };
  };

  const inputFor = (womenStatus: 'open' | 'finalized') => ({
    categories: [
      { id: 'open', data: category },
      { id: 'women', data: womenCategory },
    ],
    entries: [...entries, ...['w1', 'w2', 'w3', 'v1', 'v2', 'v3'].map(entryRow)],
    groups: [
      groupRow('ga', ['a1', 'a2', 'a3'], 'finalized'),
      groupRow('gb', ['b1', 'b2', 'b3'], 'finalized'),
      womenGroup('wa', ['w1', 'w2', 'w3'], womenStatus),
      womenGroup('wb', ['v1', 'v2', 'v3'], womenStatus),
    ],
    matches: [
      ...groupMatches.map((m) => ({ ...m, data: { ...m.data, categoryId: 'open' } as Match })),
      womenPlayed('wa', 'w1', 'w2'),
      womenPlayed('wa', 'w1', 'w3'),
      womenPlayed('wa', 'w2', 'w3'),
      womenPlayed('wb', 'v1', 'v2'),
      womenPlayed('wb', 'v1', 'v3'),
      womenPlayed('wb', 'v2', 'v3'),
      menSemi('sf1', 7, 1, 4),
      menSemi('sf2', 8, 2, 3),
    ],
  });

  it("resolves the men's knockout while the women's groups are still open", () => {
    const state = deriveTournamentState(inputFor('open'));
    expect(slot(state, 'sf1', 'a')).toEqual({ state: 'entry', entryId: 'a1' });
    expect(slot(state, 'sf2', 'a')).toEqual({ state: 'entry', entryId: 'b1' });
  });

  it("keeps each category's seed list separate once both are finalized", () => {
    const state = deriveTournamentState(inputFor('finalized'));
    expect(slot(state, 'sf1', 'a')).toEqual({ state: 'entry', entryId: 'a1' });
    expect(state.seedOrderByStage.size).toBe(2);
  });
});

describe('Doomsday Showdown: Round 2 tables seed the quarter-finals, and the best loser fills the semi-final', () => {
  const doomsdayCategory = {
    name: 'Doomsday',
    stages: [
      {
        id: 'g2',
        type: 'groups',
        redrawFrom: 'g1',
        tieBreaks: ['wins', 'pointDiff'],
        walkoverScoring: 'winOnly',
        qualify: { perGroup: 2, bestRunnersUp: 0 },
      },
    ],
  } as unknown as Category;

  // Each group of four: first beats everyone, second beats the last two, third beats fourth.
  // A bigger margin in a group puts its teams higher among the winners and the runners-up.
  const rosters = [
    { id: 'p', teams: ['w1', 'r1', 'x1', 'y1'], margin: 12 },
    { id: 'q', teams: ['w2', 'r2', 'x2', 'y2'], margin: 10 },
    { id: 'r', teams: ['w3', 'r3', 'x3', 'y3'], margin: 8 },
  ];
  const stageGroup = (id: string, entryIds: string[]) => {
    const row = groupRow(id, entryIds, 'finalized');
    return { ...row, data: { ...row.data, stageId: 'g2' } as Group };
  };
  const stageMatches = rosters.flatMap(({ id, teams, margin }) => {
    const [a, b, c, d] = teams as [string, string, string, string];
    return [
      played(id, a, b, margin),
      played(id, a, c, margin),
      played(id, a, d, margin),
      played(id, b, c, margin),
      played(id, b, d, margin),
      played(id, c, d, margin),
    ].map((m) => ({ ...m, data: { ...m.data, stageId: 'g2' } as Match }));
  });

  const quarter = (id: string, nr: number, a: number, b: number, score: [number, number] | null) => {
    const m = knockout(id, nr, { type: 'seedRank', stageId: 'g2', seed: a }, { type: 'seedRank', stageId: 'g2', seed: b });
    return {
      ...m,
      data: {
        ...m.data,
        ...(score === null ? {} : { status: 'done', result: { winner: 'A', games: [score] } }),
      } as unknown as Match,
    };
  };
  const semi = knockout(
    'sf1',
    20,
    { type: 'winnerOf', matchId: 'q1' },
    { type: 'bestLoserOf', matchIds: ['q1', 'q2', 'q3'], stageId: 'g2' },
  );

  const stateWith = (scores: ([number, number] | null)[]) =>
    deriveTournamentState({
      categories: [{ id: 'open', data: doomsdayCategory }],
      entries: rosters.flatMap((roster) => roster.teams).map(entryRow),
      groups: rosters.map((roster) => stageGroup(roster.id, roster.teams)),
      matches: [
        ...stageMatches,
        quarter('q1', 17, 1, 6, scores[0] ?? null),
        quarter('q2', 18, 2, 5, scores[1] ?? null),
        quarter('q3', 19, 3, 4, scores[2] ?? null),
        semi,
      ],
    });

  it('seeds winners then runners-up, and the best losing team reaches the semi-final', () => {
    // r2 (seed 5) loses by 2, the closest of the three losers.
    const state = stateWith([[21, 10], [21, 19], [21, 13]]);
    expect(state.seedOrderByStage.get(stageKey('open', 'g2'))).toEqual(['w1', 'w2', 'w3', 'r1', 'r2', 'r3']);
    expect(slot(state, 'q1', 'a')).toEqual({ state: 'entry', entryId: 'w1' });
    expect(slot(state, 'q1', 'b')).toEqual({ state: 'entry', entryId: 'r3' });
    expect(slot(state, 'sf1', 'a')).toEqual({ state: 'entry', entryId: 'w1' });
    expect(slot(state, 'sf1', 'b')).toEqual({ state: 'entry', entryId: 'r2' });
  });

  it('leaves the semi-final side pending while a quarter-final is unplayed', () => {
    const state = stateWith([[21, 10], [21, 19], null]);
    expect(slot(state, 'sf1', 'b')?.state).toBe('pending');
  });
});
