// Locking a draw (P6.8), the one irreversible admin action.
//
// Locking creates every match in the category: league matches with fixed entries,
// knockout matches with slot references, each carrying a snapshot of the scoring rules,
// and court queues built across the whole tournament (ARCHITECTURE.md section 5.1).
//
// The engine does all the deciding. This file only writes what it produced, and holds
// the one piece of knowledge the engine cannot have: Firestore assigns document IDs on
// write, so the bracket's own match keys have to be swapped for real IDs as the
// documents are created (see P2.7).

import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  scoringForRound,
  buildBracket,
  buildCourtQueues,
  collectionPaths,
  docPaths,
  generateFixtures,
  proposeGroups,
  type BracketQualifier,
  type DrawEntry,
  type DrawProposal,
  type Entry,
  type GroupsStage,
  type KnockoutStage,
  type LeagueStage,
  type QueueInputMatch,
  type SlotRef,
  type StageConfig,
} from '@snc/engine';
import { db } from '../firebase/app.ts';

export interface LockInput {
  readonly tournamentId: string;
  readonly categoryId: string;
  readonly stages: readonly StageConfig[];
  /** Entry IDs per group, in the order the admin approved. */
  readonly groups: readonly { readonly id: string; readonly name: string; readonly entryIds: readonly string[] }[];
  readonly entries: readonly { readonly id: string; readonly data: Entry }[];
  readonly courts: readonly string[];
  /** Matches already on other courts, so the new queue continues rather than restarts. */
  readonly existingPerCourt: Readonly<Record<string, number>>;
  readonly startingMatchNumber: number;
  readonly adminEmail: string;
  /** Seed the draw was rolled with, stored on each group so a draw can be explained later. */
  readonly drawSeed: number;
  /** The groups stage these groups belong to. */
  readonly groupsStageId: string;
  /**
   * Current `version` of each group document that already exists, by group ID.
   *
   * Needed because the groups rule requires `versionIncreasedByOne()` on an update, and
   * a group document may already exist from an earlier *failed* lock: this screen used
   * to create the groups before the batch ran, so a failure left them behind. A group
   * that does not exist yet is absent here and is created at version 1.
   */
  readonly existingGroupVersions: Readonly<Record<string, number>>;
}

export interface LockResult {
  readonly matchesCreated: number;
  readonly warnings: readonly string[];
}

/** Draw entries for the engine, from the approved entries of one category. */
export function drawEntriesFor(
  entries: readonly { readonly id: string; readonly data: Entry }[],
  categoryId: string,
): DrawEntry[] {
  return entries
    .filter((entry) => entry.data.categoryId === categoryId && entry.data.status === 'active')
    .map((entry) => ({
      id: entry.id,
      strength: entry.data.strength,
      ...(entry.data.seed === undefined ? {} : { seed: entry.data.seed }),
      ...(entry.data.side === undefined ? {} : { side: entry.data.side }),
    }));
}

/** Proposes groups for a category, which the draw screen shows before anything is saved. */
export function propose(
  entries: readonly { readonly id: string; readonly data: Entry }[],
  categoryId: string,
  stage: GroupsStage,
  seed: number,
): DrawProposal {
  return proposeGroups(drawEntriesFor(entries, categoryId), {
    ...(stage.groupCount === null ? {} : { groupCount: stage.groupCount }),
    ...(stage.groupSize === null ? {} : { groupSize: stage.groupSize }),
    method: stage.drawMethod,
    constraints: stage.drawConstraints,
    seed,
  });
}

/**
 * Writes the locked draw.
 *
 * One batch: either the whole category is locked or nothing is, because a half-created
 * draw is worse than no draw. Firestore allows 500 writes per batch, which covers a
 * club category comfortably — 46 entries in 6 groups is about 120 matches.
 */
export async function lockDraw(input: LockInput): Promise<LockResult> {
  const warnings: string[] = [];
  const batch = writeBatch(db);
  let matchNumber = input.startingMatchNumber;

  const league = input.stages.find(
    (stage): stage is LeagueStage | GroupsStage =>
      stage.type === 'league' || (stage.type === 'groups' && stage.redrawFrom === undefined),
  );
  // With a second group round (Doomsday Showdown), the knockout is created by the Round 2
  // draw instead, because it depends on who qualifies from Round 2.
  const hasRoundTwo = input.stages.some(
    (stage) => stage.type === 'groups' && stage.redrawFrom !== undefined,
  );
  const knockout = hasRoundTwo
    ? undefined
    : input.stages.find((stage): stage is KnockoutStage => stage.type === 'knockout');

  /** Everything that needs a court, in one list, so the queue is built across courts. */
  const queueInputs: QueueInputMatch[] = [];
  const planned: {
    readonly id: string;
    readonly stageId: string;
    readonly groupId: string;
    readonly round: number;
    readonly roundName: string;
    readonly slotA: SlotRef;
    readonly slotB: SlotRef;
    readonly bracketPosition?: number;
    readonly number: number;
  }[] = [];

  if (league !== undefined) {
    for (const group of input.groups) {
      const report = generateFixtures(
        group.entryIds,
        league.matchesPerEntry,
        // Reproducible from the group's own draw seed, not a fresh random number.
        group.entryIds.length * 7919,
      );
      if (report.warning !== null) warnings.push(`${group.name}: ${report.warning}`);

      for (const fixture of report.matches) {
        matchNumber += 1;
        const id = doc(collection(db, collectionPaths.matches(input.tournamentId))).id;
        planned.push({
          id,
          stageId: league.id,
          groupId: group.id,
          round: fixture.round,
          roundName: `Round ${String(fixture.round)}`,
          slotA: { type: 'entry', entryId: fixture.a },
          slotB: { type: 'entry', entryId: fixture.b },
          number: matchNumber,
        });
        queueInputs.push({
          id,
          number: matchNumber,
          categoryId: input.categoryId,
          groupId: group.id,
          round: fixture.round,
          isKnockout: false,
          entryA: fixture.a,
          entryB: fixture.b,
        });
      }
    }
  }

  if (knockout !== undefined && league !== undefined) {
    // Qualifiers are seeded by group position; nobody is resolved yet, which is the
    // point of slot references (D-06).
    const qualifiers: BracketQualifier[] = [];
    let seed = 0;
    for (let rank = 1; rank <= league.qualify.perGroup; rank += 1) {
      for (const group of input.groups) {
        seed += 1;
        qualifiers.push({ seed, groupId: group.id, groupRank: rank });
      }
    }

    const bracket = buildBracket({
      stageId: league.id,
      qualifiers,
      seeding: knockout.seeding,
      thirdPlace: knockout.thirdPlace,
      drawSeed: qualifiers.length * 104_729,
    });
    warnings.push(...bracket.warnings);

    // The engine's keys become document IDs here (see the note at the top of this file).
    const idByKey = new Map(
      bracket.matches.map((match) => [match.key, doc(collection(db, collectionPaths.matches(input.tournamentId))).id]),
    );
    const realise = (slot: SlotRef): SlotRef =>
      slot.type === 'winnerOf' || slot.type === 'loserOf'
        ? { ...slot, matchId: idByKey.get(slot.matchId) ?? slot.matchId }
        : slot;

    for (const match of bracket.matches) {
      matchNumber += 1;
      const id = idByKey.get(match.key) ?? match.key;
      planned.push({
        id,
        stageId: knockout.id,
        groupId: '',
        round: match.round,
        roundName: match.roundName,
        slotA: realise(match.slotA),
        slotB: realise(match.slotB),
        bracketPosition: match.bracketPosition,
        number: matchNumber,
      });
      queueInputs.push({
        id,
        number: matchNumber,
        categoryId: input.categoryId,
        groupId: '',
        round: match.round,
        isKnockout: true,
        bracketPosition: match.bracketPosition,
        entryA: null,
        entryB: null,
      });
    }
  }

  const plan = buildCourtQueues(queueInputs, input.courts);
  warnings.push(...plan.warnings);
  const slotByMatch = new Map(plan.slots.map((slot) => [slot.matchId, slot]));

  /**
   * The rules stamped on one match.
   *
   * A knockout stage may carry per-round overrides, so the Final can be best of three
   * while the earlier rounds are a single game. The round name here is the one the
   * bracket produced, which is the same key the format screen wrote.
   */
  const scoringFor = (stageId: string, round: string) => {
    const stage = input.stages.find((candidate) => candidate.id === stageId);
    if (stage === undefined) return league?.scoring;
    return stage.type === 'knockout' ? scoringForRound(stage, round) : stage.scoring;
  };

  for (const match of planned) {
    const slot = slotByMatch.get(match.id);
    const courtId = slot?.courtId ?? input.courts[0] ?? '1';
    // Continue each court's existing numbering so a second category does not reuse
    // queue positions already taken by the first.
    const queueOrder = (input.existingPerCourt[courtId] ?? 0) + (slot?.queueOrder ?? 1);

    batch.set(doc(db, docPaths.match(input.tournamentId, match.id)), {
      number: match.number,
      categoryId: input.categoryId,
      stageId: match.stageId,
      groupId: match.groupId,
      round: match.round,
      roundName: match.roundName,
      ...(match.bracketPosition === undefined ? {} : { bracketPosition: match.bracketPosition }),
      courtId,
      queueOrder,
      slotA: match.slotA,
      slotB: match.slotB,
      // Snapshotted now, so editing the format later cannot change a played match.
      rules: scoringFor(match.stageId, match.roundName),
      status: 'scheduled',
      locked: false,
      version: 1,
      refereeName: '',
      declaredBy: '',
      updatedAt: serverTimestamp(),
    });
  }

  // The groups themselves, written here rather than before the batch.
  //
  // They used to be created by AdminDraw just before this function ran, and then merged
  // here with `version: 1`. Because the document already existed, that second write was
  // an *update*, and the groups rule requires `versionIncreasedByOne()` — so it asked for
  // version 2 and received 1, the rule denied it, and the whole batch rolled back. The
  // draw lock could never succeed. Worse, the pre-batch writes had already committed, so
  // every attempt left draft groups and entries pointing at them behind, while the screen
  // reported that nothing had been created.
  //
  // Creating them inside the batch fixes both halves: a group is written once, in its
  // final locked state, and either the entire lock lands or none of it does.
  for (const group of input.groups) {
    const existing = input.existingGroupVersions[group.id];
    batch.set(doc(db, docPaths.group(input.tournamentId, group.id)), {
      categoryId: input.categoryId,
      stageId: input.groupsStageId,
      name: group.name,
      entryIds: group.entryIds,
      drawSeed: input.drawSeed,
      status: 'locked',
      // Absent means this is a create, where the rule does not check the version at all.
      // Present means a leftover from an earlier failed lock, which must increase by one.
      version: existing === undefined ? 1 : existing + 1,
      updatedAt: serverTimestamp(),
    });
    // Each entry records its group, for the public pages.
    for (const entryId of group.entryIds) {
      batch.set(
        doc(db, docPaths.entry(input.tournamentId, entryId)),
        { groupId: group.id, updatedAt: serverTimestamp() },
        { merge: true },
      );
    }
  }
  batch.set(
    doc(db, docPaths.category(input.tournamentId, input.categoryId)),
    { status: 'running', updatedAt: serverTimestamp() },
    { merge: true },
  );
  batch.set(
    doc(db, docPaths.auditEntry(input.tournamentId, `draw-${input.categoryId}-${String(Date.now())}`)),
    {
      at: serverTimestamp(),
      by: input.adminEmail,
      byName: input.adminEmail,
      role: 'admin',
      action: 'drawLock',
      targetId: input.categoryId,
    },
  );

  await batch.commit();
  return { matchesCreated: planned.length, warnings };
}
