// Demo data on top of the bare seed.
//
// The bare seed (scripts/seed.mjs) creates the minimum the app needs to run. This adds
// what it needs to look like a real club: finished matches with real scores, a tournament
// that has already been won, one with entries still open, and player records that have
// some history behind them.
//
// Everything here is deterministic. The scores come from a seeded generator, so running
// the seed twice produces the same tournament and a screenshot taken today still matches
// tomorrow.
//
// Emulators only; seed.mjs refuses to run anywhere else before this is called.

/** Names, so the demo does not read as "Player 7 & Player 18". */
export const NAMES = [
  'Arun Kumar', 'Divya Raman', 'Karthik S', 'Meera Nair', 'Vikram Rao', 'Priya Iyer',
  'Rahul Menon', 'Sneha Pillai', 'Ajay Krishnan', 'Lakshmi V', 'Surya Prakash', 'Anjali Das',
  'Naveen Reddy', 'Kavya Shree', 'Harish B', 'Deepa Mohan', 'Sanjay Gupta', 'Nithya Balan',
  'Ramesh C', 'Pooja Verma', 'Gopal Swamy', 'Shruti Hegde', 'Manoj Pillai', 'Revathi K',
];

/**
 * A small deterministic generator (mulberry32).
 *
 * The engine takes a seed for anything random (CLAUDE.md conventions) and the same rule
 * applies here: a demo that reshuffles itself on every seed is useless for comparing
 * screenshots or for reproducing a bug report.
 */
export function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Play a match out to a believable scoreline.
 *
 * `favourA` is the stronger side, which wins about two thirds of the time rather than
 * always: a demo where the seeding never upsets looks fake, and the standings are duller
 * for it.
 *
 * The history string is the real format the engine replays (a point per character, games
 * separated by `|`), built so the scoreline it encodes is the one in `games`.
 */
export function playMatch(random, favourA, bestOf = 3) {
  const needed = bestOf === 1 ? 1 : Math.ceil(bestOf / 2);
  const games = [];
  const history = [];
  let wonA = 0;
  let wonB = 0;

  while (wonA < needed && wonB < needed) {
    const aTakesIt = random() < (favourA ? 0.64 : 0.36);
    // A loser's score of 12 to 19 keeps every game plausible and some of them tight.
    const loserScore = 12 + Math.floor(random() * 8);
    games.push(aTakesIt ? { a: 21, b: loserScore } : { a: loserScore, b: 21 });
    // Alternate points up to the loser's score, then the winner takes the rest. The
    // winner is always two clear at 21, so this is a legal game under BWF rules.
    const winner = aTakesIt ? 'A' : 'B';
    const loser = aTakesIt ? 'B' : 'A';
    history.push((winner + loser).repeat(loserScore) + winner.repeat(21 - loserScore));
    if (aTakesIt) wonA += 1;
    else wonB += 1;
  }

  return { games, winner: wonA > wonB ? 'A' : 'B', history: history.join('|') };
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Everything beyond the bare seed.
 *
 * Takes the pieces seed.mjs already built so the two cannot drift apart: the same player
 * list, the same admins, the same clock.
 */
export async function seedDemoExtras({ db, now, owners, admins, players, tournamentId, courts }) {
  const summary = { finished: 0, tournaments: [] };

  // ---- results on the running tournament ----------------------------------
  // Two thirds of the group matches are played, which is what a board looks like in the
  // middle of an afternoon: some groups decided, some still open, a queue still to come.
  const matchSnapshot = await db.collection(`tournaments/${tournamentId}/matches`).get();
  const ordered = matchSnapshot.docs.sort(
    (x, y) => (x.data().number ?? 0) - (y.data().number ?? 0),
  );
  const toPlay = Math.floor(ordered.length * 0.67);
  const entryCache = new Map();

  const strengthOf = async (entryId) => {
    if (entryId === undefined) return 0;
    if (!entryCache.has(entryId)) {
      const doc = await db.doc(`tournaments/${tournamentId}/entries/${entryId}`).get();
      entryCache.set(entryId, doc.data()?.strength ?? 1200);
    }
    return entryCache.get(entryId);
  };

  const resultsBatch = db.batch();
  const played = new Map();

  for (let index = 0; index < toPlay; index += 1) {
    const doc = ordered[index];
    const data = doc.data();
    const entryA = data.slotA?.entryId;
    const entryB = data.slotB?.entryId;
    if (entryA === undefined || entryB === undefined) continue;

    const random = rng(7000 + data.number);
    const outcome = playMatch(random, (await strengthOf(entryA)) >= (await strengthOf(entryB)));
    const finishedAt = new Date(now.getTime() - (toPlay - index) * 11 * 60 * 1000);

    resultsBatch.update(doc.ref, {
      playedEntryA: entryA,
      playedEntryB: entryB,
      status: 'done',
      result: { ...outcome, reason: '' },
      refereeName: ['Ravi', 'Priya', 'Suresh', 'Anita'][index % 4],
      declaredBy: `device-demo-${String((index % 4) + 1)}`,
      startedAt: new Date(finishedAt.getTime() - 32 * 60 * 1000),
      finishedAt,
      version: 3,
      updatedAt: finishedAt,
    });

    const winnerEntry = outcome.winner === 'A' ? entryA : entryB;
    const loserEntry = outcome.winner === 'A' ? entryB : entryA;
    played.set(winnerEntry, (played.get(winnerEntry) ?? { played: 0, won: 0 }));
    played.get(winnerEntry).played += 1;
    played.get(winnerEntry).won += 1;
    played.set(loserEntry, (played.get(loserEntry) ?? { played: 0, won: 0 }));
    played.get(loserEntry).played += 1;
    summary.finished += 1;
  }
  await resultsBatch.commit();

  // The first two groups of the running category are finalized, so the knockout slots
  // that point at them resolve and the public standings stop saying "provisional".
  const groupsSnapshot = await db.collection(`tournaments/${tournamentId}/groups`).get();
  const finalizeBatch = db.batch();
  for (const group of groupsSnapshot.docs.slice(0, 2)) {
    finalizeBatch.update(group.ref, { status: 'finalized', version: 2, updatedAt: now });
  }
  await finalizeBatch.commit();

  // ---- a tournament that has already been won ------------------------------
  const pastId = 'spring-classic';
  const pastDate = new Date(now.getTime() - 21 * DAY);
  const past = db.batch();

  past.set(db.doc(`tournaments/${pastId}`), {
    name: 'Spring Classic',
    slug: 'spring-classic',
    date: pastDate.toISOString().slice(0, 10),
    venue: 'Nungambakkam indoor courts',
    status: 'completed',
    registrationOpensAt: new Date(pastDate.getTime() - 14 * DAY),
    registrationClosesAt: new Date(pastDate.getTime() - 2 * DAY),
    courts: ['1', '2'],
    sides: ['CSK', 'S&C'],
    footerMessages: ['Thanks for playing the Spring Classic'],
    languages: ['en'],
    createdBy: owners[0],
    version: 4,
    updatedAt: pastDate,
  });

  const pastScoring = {
    pointsToWin: 21,
    bestOf: 3,
    winBy2: true,
    goldenPointAt: 29,
    changeEndsAt: 11,
  };
  past.set(db.doc(`tournaments/${pastId}/categories/open-doubles`), {
    name: 'Open Doubles',
    kind: 'doubles',
    genderRule: 'any',
    stages: [
      {
        id: 'groups',
        order: 1,
        name: 'Group stage',
        type: 'groups',
        scoring: pastScoring,
        minRestSlots: 1,
        noShowMinutes: 10,
        groupCount: 2,
        groupSize: null,
        matchesPerEntry: 'full',
        drawMethod: 'snake',
        drawConstraints: { separateSeeds: true, balanceSides: true },
        qualify: { perGroup: 2, bestRunnersUp: 0 },
        tieBreaks: ['wins', 'headToHead', 'pointDiff', 'admin'],
        walkoverScoring: 'winOnly',
      },
      {
        id: 'knockout',
        order: 2,
        name: 'Knockout',
        type: 'knockout',
        scoring: pastScoring,
        minRestSlots: 1,
        noShowMinutes: 10,
        seeding: 'standard',
        thirdPlace: true,
      },
    ],
    status: 'completed',
    updatedAt: pastDate,
  });

  // Eight pairs, two groups of four.
  const pastEntries = [];
  for (let i = 0; i < 8; i += 1) {
    const first = players[(i * 2) % players.length];
    const second = players[(i * 2 + 1) % players.length];
    const entryId = `sc-entry-${String(i + 1).padStart(2, '0')}`;
    const groupId = `sc-group-${String((i % 2) + 1)}`;
    pastEntries.push({ entryId, groupId, first, second });
    past.set(db.doc(`tournaments/${pastId}/entries/${entryId}`), {
      categoryId: 'open-doubles',
      playerIds: [first.playerId, second.playerId],
      displayName: `${first.displayName} & ${second.displayName}`,
      side: i % 2 === 0 ? 'CSK' : 'S&C',
      strength: 1200 + i * 40,
      groupId,
      status: 'active',
      updatedAt: pastDate,
    });
  }

  for (let g = 0; g < 2; g += 1) {
    const groupId = `sc-group-${String(g + 1)}`;
    past.set(db.doc(`tournaments/${pastId}/groups/${groupId}`), {
      categoryId: 'open-doubles',
      stageId: 'groups',
      name: `G${String(g + 1)}`,
      entryIds: pastEntries.filter((entry) => entry.groupId === groupId).map((e) => e.entryId),
      drawSeed: 500 + g,
      status: 'finalized',
      version: 2,
      updatedAt: pastDate,
    });
  }

  // Group matches: every pair within each group, all played.
  let pastNumber = 0;
  const pastMatchIds = [];
  for (let g = 0; g < 2; g += 1) {
    const inGroup = pastEntries.filter((entry) => entry.groupId === `sc-group-${String(g + 1)}`);
    for (let i = 0; i < inGroup.length; i += 1) {
      for (let j = i + 1; j < inGroup.length; j += 1) {
        pastNumber += 1;
        const id = `sc-match-${String(pastNumber).padStart(3, '0')}`;
        const outcome = playMatch(rng(300 + pastNumber), i < j);
        past.set(db.doc(`tournaments/${pastId}/matches/${id}`), {
          number: pastNumber,
          categoryId: 'open-doubles',
          stageId: 'groups',
          groupId: `sc-group-${String(g + 1)}`,
          round: 1,
          roundName: 'Round 1',
          courtId: String((pastNumber % 2) + 1),
          queueOrder: pastNumber,
          slotA: { type: 'entry', entryId: inGroup[i].entryId },
          slotB: { type: 'entry', entryId: inGroup[j].entryId },
          playedEntryA: inGroup[i].entryId,
          playedEntryB: inGroup[j].entryId,
          rules: pastScoring,
          status: 'done',
          result: { ...outcome, reason: '' },
          locked: true,
          version: 3,
          refereeName: 'Ravi',
          declaredBy: 'device-demo-1',
          startedAt: pastDate,
          finishedAt: pastDate,
          updatedAt: pastDate,
        });
        pastMatchIds.push(id);
      }
    }
  }

  // Semi-finals, final and third place. The slots stay references (D-06); the played
  // entries record who actually turned up, which is what makes the history fixed.
  const semis = [
    { id: 'sc-sf-1', a: 'sc-group-1', b: 'sc-group-2', aRank: 1, bRank: 2 },
    { id: 'sc-sf-2', a: 'sc-group-2', b: 'sc-group-1', aRank: 1, bRank: 2 },
  ];
  const semiWinners = [];
  const semiLosers = [];
  semis.forEach((semi, index) => {
    pastNumber += 1;
    const entryA = pastEntries.filter((e) => e.groupId === semi.a)[semi.aRank - 1].entryId;
    const entryB = pastEntries.filter((e) => e.groupId === semi.b)[semi.bRank - 1].entryId;
    const outcome = playMatch(rng(900 + index), index === 0);
    semiWinners.push(outcome.winner === 'A' ? entryA : entryB);
    semiLosers.push(outcome.winner === 'A' ? entryB : entryA);
    past.set(db.doc(`tournaments/${pastId}/matches/${semi.id}`), {
      number: pastNumber,
      categoryId: 'open-doubles',
      stageId: 'knockout',
      groupId: '',
      round: 1,
      roundName: 'SF',
      bracketPosition: index + 1,
      courtId: String(index + 1),
      queueOrder: pastNumber,
      slotA: { type: 'groupRank', groupId: semi.a, rank: semi.aRank },
      slotB: { type: 'groupRank', groupId: semi.b, rank: semi.bRank },
      playedEntryA: entryA,
      playedEntryB: entryB,
      rules: pastScoring,
      status: 'done',
      result: { ...outcome, reason: '' },
      locked: true,
      version: 3,
      refereeName: 'Priya',
      declaredBy: 'device-demo-2',
      startedAt: pastDate,
      finishedAt: pastDate,
      updatedAt: pastDate,
    });
  });

  const finalOutcome = playMatch(rng(1234), true);
  pastNumber += 1;
  past.set(db.doc(`tournaments/${pastId}/matches/sc-final`), {
    number: pastNumber,
    categoryId: 'open-doubles',
    stageId: 'knockout',
    groupId: '',
    round: 2,
    roundName: 'Final',
    bracketPosition: 1,
    courtId: '1',
    queueOrder: pastNumber,
    slotA: { type: 'winnerOf', matchId: 'sc-sf-1' },
    slotB: { type: 'winnerOf', matchId: 'sc-sf-2' },
    playedEntryA: semiWinners[0],
    playedEntryB: semiWinners[1],
    rules: pastScoring,
    status: 'done',
    result: { ...finalOutcome, reason: '' },
    locked: true,
    version: 3,
    refereeName: 'Ravi',
    declaredBy: 'device-demo-1',
    startedAt: pastDate,
    finishedAt: pastDate,
    updatedAt: pastDate,
  });

  const thirdOutcome = playMatch(rng(4321), false);
  pastNumber += 1;
  past.set(db.doc(`tournaments/${pastId}/matches/sc-third`), {
    number: pastNumber,
    categoryId: 'open-doubles',
    stageId: 'knockout',
    groupId: '',
    round: 2,
    roundName: '3rd place',
    bracketPosition: 2,
    courtId: '2',
    queueOrder: pastNumber,
    slotA: { type: 'loserOf', matchId: 'sc-sf-1' },
    slotB: { type: 'loserOf', matchId: 'sc-sf-2' },
    playedEntryA: semiLosers[0],
    playedEntryB: semiLosers[1],
    rules: pastScoring,
    status: 'done',
    result: { ...thirdOutcome, reason: '' },
    locked: true,
    version: 3,
    refereeName: 'Anita',
    declaredBy: 'device-demo-3',
    startedAt: pastDate,
    finishedAt: pastDate,
    updatedAt: pastDate,
  });

  await past.commit();
  summary.tournaments.push(`${pastId} (completed, ${pastNumber} matches)`);

  // ---- a tournament taking entries now -------------------------------------
  const nextId = 'year-end-open';
  const nextDate = new Date(now.getTime() + 12 * DAY);
  const upcoming = db.batch();

  upcoming.set(db.doc(`tournaments/${nextId}`), {
    name: 'Year End Open',
    slug: 'year-end-open',
    date: nextDate.toISOString().slice(0, 10),
    venue: 'Club hall, Chennai',
    status: 'registration',
    // Open now and closing in a week, so the public form actually accepts an entry.
    registrationOpensAt: new Date(now.getTime() - 2 * DAY),
    registrationClosesAt: new Date(now.getTime() + 7 * DAY),
    courts: ['1', '2', '3', '4'],
    sides: ['CSK', 'S&C'],
    footerMessages: ['Entries close on Sunday'],
    languages: ['en'],
    createdBy: owners[0],
    version: 1,
    updatedAt: now,
  });

  // No stages: the format is chosen once entries are in, which is the whole point of
  // the format screen. This is the state an admin opens it in.
  for (const category of [
    { id: 'mens-doubles', name: "Men's Doubles", genderRule: 'men' },
    { id: 'womens-doubles', name: "Women's Doubles", genderRule: 'women' },
    { id: 'mixed-doubles', name: 'Mixed Doubles', genderRule: 'mixed' },
  ]) {
    upcoming.set(db.doc(`tournaments/${nextId}/categories/${category.id}`), {
      name: category.name,
      kind: 'doubles',
      genderRule: category.genderRule,
      stages: [],
      status: 'open',
      updatedAt: now,
    });
  }

  // Entries already approved for the men's draw, so the format screen has a real count
  // to work from: 14 is deliberately awkward, giving groups of 4,4,3,3.
  for (let i = 0; i < 14; i += 1) {
    const first = players[(i * 2 + 4) % players.length];
    const second = players[(i * 2 + 5) % players.length];
    upcoming.set(db.doc(`tournaments/${nextId}/entries/ye-entry-${String(i + 1).padStart(2, '0')}`), {
      categoryId: 'mens-doubles',
      playerIds: [first.playerId, second.playerId],
      displayName: `${first.displayName} & ${second.displayName}`,
      side: i % 2 === 0 ? 'CSK' : 'S&C',
      strength: 1100 + i * 30,
      groupId: '',
      status: 'active',
      updatedAt: now,
    });
  }

  // A few registrations still waiting on a decision, so the entries screen has work.
  ['pending', 'pending', 'pending', 'waitlist'].forEach((status, index) => {
    const player = players[index + 8];
    upcoming.set(db.doc(`tournaments/${nextId}/registrations/ye-reg-${String(index + 1)}`), {
      categoryId: ['mens-doubles', 'womens-doubles', 'mixed-doubles'][index % 3],
      players: [
        { name: player.displayName, phone: player.phone, gender: 'M', level: player.level },
      ],
      needsPartner: index % 2 === 0,
      consent: true,
      status,
      feePaid: false,
      feeReference: '',
      matchedPlayerIds: [],
      reviewedBy: '',
      createdAt: new Date(now.getTime() - index * 3600 * 1000),
      updatedAt: now,
    });
  });

  for (const courtId of courts) {
    upcoming.set(db.doc(`tournaments/${nextId}/courtSecrets/${courtId}`), {
      pin: String(100000 + Number(courtId) * 11111),
      rotatedBy: owners[0],
      rotatedAt: now,
      updatedAt: now,
    });
  }

  await upcoming.commit();
  summary.tournaments.push(`${nextId} (entries open, 14 entries in the men's draw)`);

  // ---- player records with some history behind them ------------------------
  const stats = db.batch();
  players.forEach((player, index) => {
    const matches = 6 + ((index * 5) % 24);
    const won = Math.floor(matches * (0.35 + ((index % 7) / 20)));
    stats.update(db.doc(`players/${player.playerId}`), {
      displayName: player.displayName,
      rating: Math.round(1000 + ((index * 137) % 650) + won * 6),
      ratingMatches: matches,
      stats: {
        played: matches,
        won,
        titles: index % 11 === 0 ? 1 : 0,
        tournaments: 1 + (index % 4),
      },
      updatedAt: now,
    });
  });
  await stats.commit();

  // ---- a couple more notices ----------------------------------------------
  const notices = db.batch();
  notices.set(db.doc('announcements/a-entries'), {
    title: 'Year End Open: entries are open',
    body: 'Men’s, women’s and mixed doubles. Entries close on Sunday night.',
    pinned: true,
    createdBy: admins[0].email,
    createdAt: new Date(now.getTime() - 2 * DAY),
    updatedAt: now,
  });
  notices.set(db.doc('announcements/a-results'), {
    title: 'Spring Classic results are up',
    body: 'Congratulations to the winners, and thanks to everyone who refereed.',
    pinned: false,
    createdBy: admins[0].email,
    createdAt: new Date(now.getTime() - 20 * DAY),
    updatedAt: now,
  });
  await notices.commit();

  return summary;
}
