// Seed script (P3.6): owners, two admins, one tournament, two categories, six groups,
// four courts with PINs, sample registrations and players.
//
// Runs against the emulators only. It refuses to start unless the emulator host
// variables are set and the project ID is a demo- one, so "never point local development
// at prod" (CLAUDE.md) is enforced rather than remembered — the same guard the web app
// uses in apps/web/src/firebase/config.ts.
//
// Phone numbers go only into playerPrivate and playerPhones, never into a publicly
// readable document (non-negotiable 8).
//
// Usage:
//   npm run emulators        # in one terminal
//   npm run seed             # in another

import { randomBytes } from 'node:crypto';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
// The real engine, so the seeded draw is built by the same code the admin screens will
// use at draw lock (P6.8) rather than by a second implementation that could disagree.
// Node strips the TypeScript types natively.
import { buildCourtQueues, generateFixtures } from '@snc/engine';
import { NAMES, seedDemoExtras } from './demo-data.mjs';

const PROJECT_ID = process.env.GCLOUD_PROJECT ?? 'demo-snc';
const TOURNAMENT_ID = 'demo-tournament';

const OWNERS = ['smashandchill26@gmail.com', 'darshansadashiva@gmail.com'];
const ADMINS = [
  { email: 'admin.one@example.com', name: 'Admin One' },
  { email: 'admin.two@example.com', name: 'Admin Two' },
];

const COURTS = ['1', '2', '3', '4'];

function refuseIfNotEmulated() {
  const problems = [];
  if (!PROJECT_ID.startsWith('demo-')) {
    problems.push(
      `project "${PROJECT_ID}" is not a demo- project, so it may be a real one`,
    );
  }
  if (process.env.FIRESTORE_EMULATOR_HOST === undefined) {
    problems.push('FIRESTORE_EMULATOR_HOST is not set');
  }
  if (
    process.env.FIREBASE_DATABASE_EMULATOR_HOST === undefined &&
    process.env.DATABASE_EMULATOR_HOST === undefined
  ) {
    problems.push('FIREBASE_DATABASE_EMULATOR_HOST is not set');
  }
  if (problems.length > 0) {
    console.error('Refusing to seed:');
    for (const problem of problems) console.error(`  - ${problem}`);
    console.error('\nStart the emulators first: npm run emulators');
    process.exit(1);
  }
}

/** A six-digit PIN from a cryptographic source, not from the seeded draw generator. */
const pin = () => String(randomBytes(4).readUInt32BE(0) % 1_000_000).padStart(6, '0');

const LEVELS = ['A', 'B', 'C', 'D'];
const BASELINE = { A: 1600, B: 1400, C: 1200, D: 1000 };

const BWF_SCORING = {
  pointsToWin: 21,
  bestOf: 3,
  winBy2: true,
  goldenPointAt: 29,
  changeEndsAt: 11,
};

function groupsStage(id) {
  return {
    id,
    order: 1,
    name: 'Groups',
    type: 'groups',
    scoring: BWF_SCORING,
    minRestSlots: 1,
    noShowMinutes: 10,
    groupCount: 3,
    groupSize: null,
    matchesPerEntry: 'full',
    drawMethod: 'snake',
    drawConstraints: { separateSeeds: true, balanceSides: true },
    qualify: { perGroup: 2, bestRunnersUp: 2 },
    tieBreaks: ['wins', 'headToHead', 'pointDiff', 'admin'],
    walkoverScoring: 'winOnly',
  };
}

function knockoutStage(id) {
  return {
    id,
    order: 2,
    name: 'Knockout',
    type: 'knockout',
    scoring: BWF_SCORING,
    minRestSlots: 1,
    noShowMinutes: 10,
    seeding: 'standard',
    thirdPlace: true,
  };
}

async function main() {
  refuseIfNotEmulated();

  const app = initializeApp({
    projectId: PROJECT_ID,
    databaseURL: `http://${process.env.FIREBASE_DATABASE_EMULATOR_HOST ?? '127.0.0.1:9000'}/?ns=${PROJECT_ID}-default-rtdb`,
  });

  const db = getFirestore();
  const rtdb = getDatabase();
  const now = new Date();
  const HOUR = 60 * 60 * 1000;

  // --- admins ---------------------------------------------------------------
  // Owners are not written here: they live in the rules files (D-09) and an owner
  // cannot be added or removed through this collection. They are listed so a reader of
  // the seeded data knows who they are.
  const batch = db.batch();
  for (const admin of ADMINS) {
    batch.set(db.doc(`admins/${admin.email}`), {
      email: admin.email,
      name: admin.name,
      active: true,
      addedBy: OWNERS[0],
      addedAt: now,
      updatedAt: now,
    });
  }

  // --- players --------------------------------------------------------------
  const players = [];
  for (let i = 1; i <= 24; i += 1) {
    const level = LEVELS[i % LEVELS.length];
    const playerId = `player-${String(i).padStart(2, '0')}`;
    const phone = `+9190000${String(10000 + i)}`;
    const displayName = NAMES[(i - 1) % NAMES.length];
    players.push({ playerId, level, phone, displayName });

    batch.set(db.doc(`players/${playerId}`), {
      displayName,
      gender: i % 3 === 0 ? 'F' : 'M',
      level,
      rating: BASELINE[level],
      ratingMatches: 0,
      side: i % 2 === 0 ? 'CSK' : 'S&C',
      publicProfile: true,
      stats: { played: 0, won: 0, titles: 0, tournaments: 0 },
      createdAt: now,
      updatedAt: now,
    });
    // Private data in its own admin-only collection (non-negotiable 8).
    batch.set(db.doc(`playerPrivate/${playerId}`), {
      phone,
      consentAt: now,
      updatedAt: now,
    });
    batch.set(db.doc(`playerPhones/${phone}`), { playerId, updatedAt: now });
  }

  // --- tournament, categories ----------------------------------------------
  batch.set(db.doc(`tournaments/${TOURNAMENT_ID}`), {
    name: 'Smash and Chill Demo Open',
    slug: 'demo-open',
    date: now.toISOString().slice(0, 10),
    venue: 'Club hall, Chennai',
    status: 'running',
    registrationOpensAt: new Date(now.getTime() - HOUR),
    registrationClosesAt: new Date(now.getTime() + HOUR),
    courts: COURTS,
    sides: ['CSK', 'S&C'],
    footerMessages: ['Welcome to the Smash and Chill Demo Open'],
    languages: ['en'],
    createdBy: OWNERS[0],
    version: 1,
    updatedAt: now,
  });

  const categories = [
    { id: 'mens-doubles-b', name: "Men's Doubles B", kind: 'doubles', genderRule: 'men' },
    { id: 'mixed-doubles', name: 'Mixed Doubles', kind: 'doubles', genderRule: 'mixed' },
  ];
  for (const [index, category] of categories.entries()) {
    // The first category is a tournament in progress. The second is left open with no
    // stages at all, so the format screen has something real to work on: this is exactly
    // the state an admin is in once registration closes and the shape is still undecided.
    const open = index === 1;
    batch.set(db.doc(`tournaments/${TOURNAMENT_ID}/categories/${category.id}`), {
      name: category.name,
      kind: category.kind,
      genderRule: category.genderRule,
      stages: open ? [] : [groupsStage('groups'), knockoutStage('ko')],
      status: open ? 'open' : 'running',
      updatedAt: now,
    });
  }

  // --- club notices ---------------------------------------------------------
  const notices = [
    {
      id: 'a-welcome',
      title: 'Demo Open is running today',
      body: 'Follow the live scores on the board, or tap a tournament below for fixtures.',
      pinned: true,
    },
    {
      id: 'a-next',
      title: 'Next tournament: mixed doubles',
      body: 'Entries open next week. Watch this page.',
      pinned: false,
    },
  ];
  for (const notice of notices) {
    batch.set(db.doc(`announcements/${notice.id}`), {
      title: notice.title,
      body: notice.body,
      pinned: notice.pinned,
      createdBy: OWNERS[0],
      createdAt: now,
      updatedAt: now,
    });
  }

  // --- entries and groups ---------------------------------------------------
  // Six groups in total: three per category, as the stage config says.
  let entryNumber = 0;
  const groupsPerCategory = 3;
  for (const category of categories) {
    const groupEntries = Array.from({ length: groupsPerCategory }, () => []);
    for (let i = 0; i < 12; i += 1) {
      const first = players[(entryNumber * 2) % players.length];
      const second = players[(entryNumber * 2 + 1) % players.length];
      entryNumber += 1;
      const entryId = `${category.id}-entry-${String(i + 1).padStart(2, '0')}`;
      const strength = (BASELINE[first.level] + BASELINE[second.level]) / 2;
      const groupIndex = i % groupsPerCategory;
      const groupId = `${category.id}-group-${String(groupIndex + 1)}`;

      batch.set(db.doc(`tournaments/${TOURNAMENT_ID}/entries/${entryId}`), {
        categoryId: category.id,
        playerIds: [first.playerId, second.playerId],
        displayName: `${first.displayName} & ${second.displayName}`,
        side: i % 2 === 0 ? 'CSK' : 'S&C',
        strength,
        groupId,
        status: 'active',
        updatedAt: now,
      });
      groupEntries[groupIndex].push(entryId);
    }

    for (let g = 0; g < groupsPerCategory; g += 1) {
      const groupId = `${category.id}-group-${String(g + 1)}`;
      batch.set(db.doc(`tournaments/${TOURNAMENT_ID}/groups/${groupId}`), {
        categoryId: category.id,
        stageId: 'groups',
        name: `${category.id === 'mixed-doubles' ? 'X' : 'A'}${String(g + 1)}`,
        entryIds: groupEntries[g],
        drawSeed: 1000 + g,
        status: 'draft',
        version: 1,
        updatedAt: now,
      });
    }
  }

  // --- courts with PINs -----------------------------------------------------
  const pins = {};
  for (const courtId of COURTS) {
    pins[courtId] = pin();
    batch.set(db.doc(`tournaments/${TOURNAMENT_ID}/courtSecrets/${courtId}`), {
      pin: pins[courtId],
      rotatedBy: OWNERS[0],
      rotatedAt: now,
      updatedAt: now,
    });
  }

  // --- sample registrations -------------------------------------------------
  const registrationStatuses = ['pending', 'pending', 'approved', 'waitlist', 'rejected'];
  registrationStatuses.forEach((status, index) => {
    const player = players[index];
    batch.set(
      db.doc(`tournaments/${TOURNAMENT_ID}/registrations/registration-${String(index + 1)}`),
      {
        categoryId: categories[index % categories.length].id,
        players: [
          {
            name: player.displayName,
            phone: player.phone,
            gender: 'M',
            level: player.level,
          },
        ],
        needsPartner: index % 2 === 0,
        consent: true,
        status,
        feePaid: status === 'approved',
        feeReference: status === 'approved' ? 'UPI-DEMO-001' : '',
        matchedPlayerIds: status === 'approved' ? [player.playerId] : [],
        reviewedBy: status === 'pending' ? '' : ADMINS[0].email,
        createdAt: now,
        updatedAt: now,
      },
    );
  });

  // --- matches: a locked draw for the first category --------------------------
  // P3.6 did not seed matches, on the grounds that they come from locking a draw. That
  // left the Phase 4 referee screen with nothing to score, and PLAN.md builds the live
  // path *before* the admin screens on purpose. So the seed locks one category's draw
  // here, using the engine's own fixture and queue code.
  const firstCategory = categories[0];
  const fixtureMatches = [];
  let matchNumber = 0;

  for (let g = 0; g < groupsPerCategory; g += 1) {
    const groupId = `${firstCategory.id}-group-${String(g + 1)}`;
    const entryIds = Array.from({ length: 4 }, (_, i) =>
      `${firstCategory.id}-entry-${String(g + 1 + i * groupsPerCategory).padStart(2, '0')}`,
    );
    const report = generateFixtures(entryIds, 'full', 2000 + g);
    for (const fixture of report.matches) {
      matchNumber += 1;
      fixtureMatches.push({
        id: `match-${String(matchNumber).padStart(3, '0')}`,
        number: matchNumber,
        categoryId: firstCategory.id,
        groupId,
        round: fixture.round,
        entryA: fixture.a,
        entryB: fixture.b,
        isKnockout: false,
        minRestSlots: 1,
      });
    }
  }

  const plan = buildCourtQueues(fixtureMatches, COURTS);
  const slotByMatch = new Map(plan.slots.map((slot) => [slot.matchId, slot]));

  for (const fixture of fixtureMatches) {
    const slot = slotByMatch.get(fixture.id);
    batch.set(db.doc(`tournaments/${TOURNAMENT_ID}/matches/${fixture.id}`), {
      number: fixture.number,
      categoryId: fixture.categoryId,
      stageId: 'groups',
      groupId: fixture.groupId,
      round: fixture.round,
      roundName: `Round ${String(fixture.round)}`,
      courtId: slot?.courtId ?? COURTS[0],
      queueOrder: slot?.queueOrder ?? 1,
      // League matches hold fixed entries; knockout slots are references (D-06).
      slotA: { type: 'entry', entryId: fixture.entryA },
      slotB: { type: 'entry', entryId: fixture.entryB },
      // The rules are snapshotted into the match at draw lock (non-negotiable 7).
      rules: BWF_SCORING,
      status: 'scheduled',
      locked: false,
      version: 1,
      refereeName: '',
      declaredBy: '',
      updatedAt: now,
    });
  }

  await batch.commit();

  // --- Realtime Database ----------------------------------------------------
  // The admin mirror is what the Realtime Database rules read; it must stay in step
  // with the Firestore admins collection (SECURITY.md section 6).
  const mirror = {};
  for (const admin of ADMINS) mirror[admin.email.replaceAll('.', ',')] = true;
  await rtdb.ref('adminMirror').set(mirror);

  const secrets = {};
  const live = {};
  for (const courtId of COURTS) {
    secrets[courtId] = { pin: pins[courtId] };
    live[courtId] = {
      matchId: '',
      a: 0,
      b: 0,
      games: [],
      gameNo: 1,
      status: 'idle',
      by: ADMINS[0].email,
      updatedAt: Date.now(),
    };
  }
  await rtdb.ref(`secrets/${TOURNAMENT_ID}`).set(secrets);
  await rtdb.ref(`live/${TOURNAMENT_ID}`).set(live);

  // Demo data on top: played matches, a finished tournament, one taking entries.
  const extras = await seedDemoExtras({
    db,
    now,
    owners: OWNERS,
    admins: ADMINS,
    players,
    tournamentId: TOURNAMENT_ID,
    courts: COURTS,
  });

  console.log(`Seeded project ${PROJECT_ID}:`);
  console.log(`  owners (in the rules files, not seeded): ${OWNERS.join(', ')}`);
  console.log(`  admins: ${ADMINS.map((a) => a.email).join(', ')}`);
  console.log(`  tournament: ${TOURNAMENT_ID}`);
  console.log(`  categories: ${categories.length}, groups: ${categories.length * groupsPerCategory}`);
  console.log(`  players: ${players.length}, registrations: ${registrationStatuses.length}`);
  console.log('  court PINs:');
  for (const courtId of COURTS) console.log(`    court ${courtId}: ${pins[courtId]}`);
  console.log(`  matches: ${String(fixtureMatches.length)} across ${String(COURTS.length)} courts`);
  if (plan.warnings.length > 0) {
    console.log('  queue warnings:');
    for (const warning of plan.warnings) console.log(`    ${warning}`);
  }
  console.log(`  matches played out: ${extras.finished}`);
  for (const line of extras.tournaments) console.log(`  also seeded: ${line}`);
  console.log('');
  console.log('Only the first category of the demo tournament has a locked draw. The');
  console.log('second, and every category of the Year End Open, is left open so the');
  console.log('format screen has a real entry count to work from.');

  // The Realtime Database client holds a socket open, so Node would never exit and
  // `emulators:exec` would wait for ever. Closing the app releases it.
  await deleteApp(app);
}

main().catch((error) => {
  console.error('Seeding failed:', error);
  process.exit(1);
});

