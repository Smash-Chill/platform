// Group draw and balance report (ENGINE.md section 3).
//
// Readings the document left open, settled here:
//
// 1. A pot (tier) is `groupCount` entries wide, taken from the canonical order. That is
//    the document's "pots of one row each", and it is the unit within which entries may
//    be swapped. Swaps never cross a tier, so a repair cannot move a strong entry into a
//    weak group.
// 2. Entries with no side are ignored when balancing sides. An undeclared side cannot be
//    balanced, and guessing one would be worse than leaving it out.
// 3. Side balance is best effort ("where the totals allow it"). When no arrangement can
//    get every group within one, the report carries a warning instead of the draw
//    failing: an admin can still lock it, and should see why it is uneven.
// 4. Seed separation applies only while there are at least as many groups as seeds.
//    Beyond that it is impossible, so the report warns and the draw proceeds.
// 5. When seed separation is on, seeded entries are placed one per group before anything
//    else. Strict within-tier swapping cannot repair a clash afterwards: if the seeds are
//    the whole of tier 0, a group holding two of them has no tier-0 partner to trade
//    with. Placing them first satisfies the constraint by construction.

import { createRandom, shuffle, type Random } from './random.ts';
import type { DrawConstraints, DrawMethod } from './types/stage.ts';

export interface DrawEntry {
  readonly id: string;
  /** Rating snapshot; higher is stronger. */
  readonly strength: number;
  /** Admin-set seed number, 1 is the top seed. */
  readonly seed?: number;
  /** For example CSK or S&C. */
  readonly side?: string;
}

export interface DrawOptions {
  /** Exactly one of groupCount or groupSize (DATA_MODEL.md section 4). */
  readonly groupCount?: number;
  readonly groupSize?: number;
  readonly method: DrawMethod;
  readonly constraints: DrawConstraints;
  readonly seed: number;
}

export interface GroupBalance {
  readonly size: number;
  readonly averageStrength: number;
  /** Every side in the draw, including those this group has none of. */
  readonly sideCounts: Readonly<Record<string, number>>;
}

export interface BalanceReport {
  readonly groups: readonly GroupBalance[];
  /** Largest group average strength minus smallest. */
  readonly spread: number;
  readonly warnings: readonly string[];
}

export interface DrawProposal {
  /** Entry IDs per group, in dealt order. */
  readonly groups: readonly (readonly string[])[];
  readonly report: BalanceReport;
}

/**
 * Seeded entries first by seed number, then the rest by strength, strongest first.
 * Ties break by ID so the order never depends on the caller's array order.
 */
function canonicalOrder(entries: readonly DrawEntry[]): DrawEntry[] {
  return [...entries].sort((x, y) => {
    const xSeed = x.seed ?? Number.POSITIVE_INFINITY;
    const ySeed = y.seed ?? Number.POSITIVE_INFINITY;
    if (xSeed !== ySeed) return xSeed - ySeed;
    if (x.strength !== y.strength) return y.strength - x.strength;
    return x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
  });
}

/** Sizes differing by at most one: 46 in 6 groups gives 8, 8, 8, 8, 7, 7. */
function groupSizes(total: number, groups: number): number[] {
  const base = Math.floor(total / groups);
  const remainder = total % groups;
  return Array.from({ length: groups }, (_, i) => base + (i < remainder ? 1 : 0));
}

function ascending(groups: number): number[] {
  return Array.from({ length: groups }, (_, i) => i);
}

/** Deals left to right, then right to left, skipping groups that are already full. */
function dealSerpentine(
  order: readonly string[],
  groups: string[][],
  sizes: readonly number[],
  startRow: number,
): void {
  let row = startRow;
  let index = 0;
  const up = ascending(groups.length);
  const down = [...up].reverse();

  while (index < order.length) {
    let placed = 0;
    for (const groupIndex of row % 2 === 0 ? up : down) {
      if (index >= order.length) break;
      const group = groups[groupIndex];
      const size = sizes[groupIndex] ?? 0;
      if (group !== undefined && group.length < size) {
        group.push(order[index] as string);
        index += 1;
        placed += 1;
      }
    }
    if (placed === 0) break;
    row += 1;
  }
}

/** Deals one per group repeatedly, always left to right, skipping full groups. */
function dealInOrder(
  order: readonly string[],
  groups: string[][],
  sizes: readonly number[],
): void {
  let index = 0;
  const up = ascending(groups.length);
  while (index < order.length) {
    let placed = 0;
    for (const groupIndex of up) {
      if (index >= order.length) break;
      const group = groups[groupIndex];
      const size = sizes[groupIndex] ?? 0;
      if (group !== undefined && group.length < size) {
        group.push(order[index] as string);
        index += 1;
        placed += 1;
      }
    }
    if (placed === 0) break;
  }
}

/** Pots of one row each by the canonical order, shuffled within each pot. */
function potOrder(order: readonly DrawEntry[], groupCount: number, random: Random): string[] {
  const result: string[] = [];
  for (let start = 0; start < order.length; start += groupCount) {
    const pot = order.slice(start, start + groupCount);
    for (const entry of shuffle(pot, random)) result.push(entry.id);
  }
  return result;
}

function sidesIn(entries: readonly DrawEntry[]): string[] {
  const sides = new Set<string>();
  for (const entry of entries) if (entry.side !== undefined) sides.add(entry.side);
  return [...sides].sort();
}

function countSides(
  group: readonly string[],
  byId: ReadonlyMap<string, DrawEntry>,
  sides: readonly string[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const side of sides) counts[side] = 0;
  for (const id of group) {
    const side = byId.get(id)?.side;
    if (side !== undefined) counts[side] = (counts[side] ?? 0) + 1;
  }
  return counts;
}

/** How far a group is from an even split of sides, summed over groups. */
function sideImbalance(
  groups: readonly (readonly string[])[],
  byId: ReadonlyMap<string, DrawEntry>,
  sides: readonly string[],
): number {
  if (sides.length < 2) return 0;
  let total = 0;
  for (const group of groups) {
    const counts = Object.values(countSides(group, byId, sides));
    total += Math.max(...counts) - Math.min(...counts);
  }
  return total;
}

function seedsPerGroupOk(
  groups: readonly (readonly string[])[],
  byId: ReadonlyMap<string, DrawEntry>,
): boolean {
  return groups.every(
    (group) => group.filter((id) => byId.get(id)?.seed !== undefined).length <= 1,
  );
}

/**
 * Improves side balance by swapping entries that sit in the same tier, taking any swap
 * that lowers the imbalance and never one that would put two seeds together. Iteration
 * order is fixed, so the result stays reproducible from the seed.
 */
function repairSides(
  groups: string[][],
  byId: ReadonlyMap<string, DrawEntry>,
  sides: readonly string[],
  tierOf: ReadonlyMap<string, number>,
  mustSeparateSeeds: boolean,
): void {
  let best = sideImbalance(groups, byId, sides);
  if (best === 0) return;

  for (let pass = 0; pass < 100; pass += 1) {
    let improved = false;

    for (let i = 0; i < groups.length; i += 1) {
      for (let j = i + 1; j < groups.length; j += 1) {
        const left = groups[i];
        const right = groups[j];
        if (left === undefined || right === undefined) continue;

        for (let x = 0; x < left.length; x += 1) {
          for (let y = 0; y < right.length; y += 1) {
            const a = left[x] as string;
            const b = right[y] as string;
            const entryA = byId.get(a);
            const entryB = byId.get(b);
            if (entryA?.side === undefined || entryB?.side === undefined) continue;
            if (entryA.side === entryB.side) continue;
            if (tierOf.get(a) !== tierOf.get(b)) continue;

            left[x] = b;
            right[y] = a;
            const after = sideImbalance(groups, byId, sides);
            const seedsStillOk = !mustSeparateSeeds || seedsPerGroupOk(groups, byId);

            if (after < best && seedsStillOk) {
              best = after;
              improved = true;
            } else {
              left[x] = a;
              right[y] = b;
            }
          }
        }
      }
    }

    if (!improved || best === 0) return;
  }
}

/**
 * Proposes groups and the report an admin reads before locking.
 *
 * The same seed always gives the same proposal, which is what `drawSeed` on a group
 * exists for: an admin who reloads, or who restores a backup years later, sees the draw
 * that was actually played.
 */
export function proposeGroups(
  entries: readonly DrawEntry[],
  options: DrawOptions,
): DrawProposal {
  const total = entries.length;

  const groupCount =
    options.groupCount ??
    (options.groupSize === undefined ? undefined : Math.ceil(total / options.groupSize));

  if (groupCount === undefined) {
    throw new Error('The draw needs either groupCount or groupSize (DATA_MODEL.md section 4).');
  }
  if (groupCount > total) {
    throw new Error(
      `The draw has more groups than entries: ${String(groupCount)} groups for ` +
        `${String(total)} entries.`,
    );
  }

  const warnings: string[] = [];
  const random = createRandom(options.seed);
  const order = canonicalOrder(entries);
  const byId = new Map(entries.map((entry) => [entry.id, entry]));

  const tierOf = new Map<string, number>();
  order.forEach((entry, index) => tierOf.set(entry.id, Math.floor(index / groupCount)));

  const sizes = groupSizes(total, groupCount);
  const groups: string[][] = Array.from({ length: groupCount }, () => []);

  const seeded = order.filter((entry) => entry.seed !== undefined);
  const separateSeeds = options.constraints.separateSeeds && seeded.length > 0;

  if (options.constraints.separateSeeds && seeded.length > groupCount) {
    warnings.push(
      `Seeds (${String(seeded.length)}) outnumber groups (${String(groupCount)}), so seeded ` +
        'entries have to share groups.',
    );
  }

  let remaining = order;

  if (separateSeeds && seeded.length <= groupCount) {
    // One seed per group, before anything else. See reading 5 at the top of this file.
    const targets =
      options.method === 'snake'
        ? ascending(groupCount)
        : shuffle(ascending(groupCount), random);
    seeded.forEach((entry, index) => {
      const groupIndex = targets[index] ?? index;
      groups[groupIndex]?.push(entry.id);
    });
    const placed = new Set(seeded.map((entry) => entry.id));
    remaining = order.filter((entry) => !placed.has(entry.id));
  }

  const remainingIds = remaining.map((entry) => entry.id);

  switch (options.method) {
    case 'snake':
      // A pre-placed row of seeds counts as row 0, so the rest starts right to left and
      // the group holding the weakest seed gets the strongest of the next row.
      dealSerpentine(remainingIds, groups, sizes, remainingIds.length === total ? 0 : 1);
      break;
    case 'potRandom':
      dealInOrder(potOrder(remaining, groupCount, random), groups, sizes);
      break;
    case 'random':
      dealInOrder(
        shuffle(remaining, random).map((entry) => entry.id),
        groups,
        sizes,
      );
      break;
  }

  const sides = sidesIn(entries);
  if (options.constraints.balanceSides && sides.length > 1) {
    repairSides(groups, byId, sides, tierOf, separateSeeds && seeded.length <= groupCount);
  }

  const report = buildReport(groups, byId, sides, warnings, options.constraints.balanceSides);
  return { groups: groups.map((group) => [...group]), report };
}

function buildReport(
  groups: readonly (readonly string[])[],
  byId: ReadonlyMap<string, DrawEntry>,
  sides: readonly string[],
  warnings: string[],
  balanceSides: boolean,
): BalanceReport {
  const rows: GroupBalance[] = groups.map((group) => {
    const strengths = group.map((id) => byId.get(id)?.strength ?? 0);
    const sum = strengths.reduce((runningTotal, value) => runningTotal + value, 0);
    return {
      size: group.length,
      averageStrength: group.length === 0 ? 0 : sum / group.length,
      sideCounts: countSides(group, byId, sides),
    };
  });

  const averages = rows.map((row) => row.averageStrength);
  const spread = averages.length === 0 ? 0 : Math.max(...averages) - Math.min(...averages);

  if (balanceSides && sides.length > 1) {
    const uneven = rows.filter((row) => {
      const counts = Object.values(row.sideCounts);
      return Math.max(...counts) - Math.min(...counts) > 1;
    }).length;
    if (uneven > 0) {
      warnings.push(
        `Side counts differ by more than one in ${String(uneven)} group(s); the totals do ` +
          'not allow an even split.',
      );
    }
  }

  return { groups: rows, spread, warnings: [...warnings] };
}
