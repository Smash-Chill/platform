// Locking the Round 2 draw of the Doomsday Showdown format.
//
// The first draw lock creates Round 1 only. Round 2's groups depend on who qualified, so
// they are drawn after Round 1 is finalized and written here in one batch: the three
// groups, their fixtures, and the quarter-finals, semi-finals and final, whose sides are
// slot references that screens resolve from results (D-06).
//
// As with `lockDraw`, the engine decides everything and this file only writes it.

import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  buildCourtQueues,
  buildDoomsdayKnockout,
  collectionPaths,
  docPaths,
  generateFixtures,
  scoringForRound,
  type GroupsStage,
  type KnockoutStage,
  type QueueInputMatch,
  type SlotRef,
  type StageConfig,
} from '@snc/engine';
import { db } from '../firebase/app.ts';
import type { LockResult } from './drawLock.ts';

export interface RoundTwoLockInput {
  readonly tournamentId: string;
  readonly categoryId: string;
  readonly stages: readonly StageConfig[];
  /** The three Round 2 groups, in the order the admin approved. */
  readonly groups: readonly { readonly id: string; readonly name: string; readonly entryIds: readonly string[] }[];
  readonly courts: readonly string[];
  readonly existingPerCourt: Readonly<Record<string, number>>;
  readonly startingMatchNumber: number;
  readonly adminEmail: string;
  readonly drawSeed: number;
}

/** The Round 2 stage of a Doomsday format: a groups stage that is drawn again. */
export const roundTwoStageOf = (stages: readonly StageConfig[]): GroupsStage | undefined =>
  stages.find(
    (stage): stage is GroupsStage => stage.type === 'groups' && stage.redrawFrom !== undefined,
  );

export async function lockRoundTwo(input: RoundTwoLockInput): Promise<LockResult> {
  const roundTwo = roundTwoStageOf(input.stages);
  if (roundTwo === undefined) throw new Error('This category has no Round 2 stage.');
  const knockout = input.stages.find(
    (stage): stage is KnockoutStage => stage.type === 'knockout',
  );

  const warnings: string[] = [];
  const batch = writeBatch(db);
  let matchNumber = input.startingMatchNumber;
  const newId = () => doc(collection(db, collectionPaths.matches(input.tournamentId))).id;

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
    readonly rules: ReturnType<typeof scoringForRound>;
  }[] = [];

  for (const group of input.groups) {
    const report = generateFixtures(group.entryIds, roundTwo.matchesPerEntry, group.entryIds.length * 7919);
    if (report.warning !== null) warnings.push(`${group.name}: ${report.warning}`);
    for (const fixture of report.matches) {
      matchNumber += 1;
      const id = newId();
      planned.push({
        id,
        stageId: roundTwo.id,
        groupId: group.id,
        round: fixture.round,
        roundName: `Round ${String(fixture.round)}`,
        slotA: { type: 'entry', entryId: fixture.a },
        slotB: { type: 'entry', entryId: fixture.b },
        number: matchNumber,
        rules: roundTwo.scoring,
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

  if (knockout !== undefined) {
    const bracket = buildDoomsdayKnockout(roundTwo.id);
    // The engine's keys become document IDs here, as in `lockDraw`.
    const idByKey = new Map(bracket.map((match) => [match.key, newId()]));
    const realId = (key: string) => idByKey.get(key) ?? key;
    const realise = (slot: SlotRef): SlotRef => {
      if (slot.type === 'winnerOf' || slot.type === 'loserOf') {
        return { ...slot, matchId: realId(slot.matchId) };
      }
      if (slot.type === 'bestLoserOf') return { ...slot, matchIds: slot.matchIds.map(realId) };
      return slot;
    };

    for (const match of bracket) {
      matchNumber += 1;
      const id = realId(match.key);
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
        rules: scoringForRound(knockout, match.roundName),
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

  for (const match of planned) {
    const slot = slotByMatch.get(match.id);
    const courtId = slot?.courtId ?? input.courts[0] ?? '1';
    batch.set(doc(db, docPaths.match(input.tournamentId, match.id)), {
      number: match.number,
      categoryId: input.categoryId,
      stageId: match.stageId,
      groupId: match.groupId,
      round: match.round,
      roundName: match.roundName,
      ...(match.bracketPosition === undefined ? {} : { bracketPosition: match.bracketPosition }),
      courtId,
      queueOrder: (input.existingPerCourt[courtId] ?? 0) + (slot?.queueOrder ?? 1),
      slotA: match.slotA,
      slotB: match.slotB,
      // Snapshotted now, so editing the format later cannot change a played match.
      rules: match.rules,
      status: 'scheduled',
      locked: false,
      version: 1,
      refereeName: '',
      declaredBy: '',
      updatedAt: serverTimestamp(),
    });
  }

  for (const group of input.groups) {
    batch.set(doc(db, docPaths.group(input.tournamentId, group.id)), {
      categoryId: input.categoryId,
      stageId: roundTwo.id,
      name: group.name,
      entryIds: group.entryIds,
      drawSeed: input.drawSeed,
      status: 'locked',
      version: 1,
      updatedAt: serverTimestamp(),
    });
  }
  batch.set(
    doc(db, docPaths.auditEntry(input.tournamentId, `draw2-${input.categoryId}-${String(Date.now())}`)),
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
