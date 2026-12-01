// The only place Firestore time becomes engine time, and back (D-19).
//
// The engine speaks `Instant`, epoch milliseconds, because it imports no Firebase
// (non-negotiable 2). Firestore stores `Timestamp`. Everything crossing that line goes
// through this file, so there is exactly one place to look when a date is wrong.

import { Timestamp, serverTimestamp, type FieldValue } from 'firebase/firestore';
import type { Instant } from '@snc/engine';

/**
 * Firestore time to epoch milliseconds.
 *
 * A document read back immediately after a write with `serverTimestamp()` can have null
 * in the field, because the server has not filled it in yet. Treating that as 0 rather
 * than throwing keeps a screen rendering; the next snapshot carries the real value.
 */
export function toInstant(value: unknown): Instant {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  if (value instanceof Date) return value.getTime();
  return 0;
}

/** Optional Firestore time to epoch milliseconds, keeping "absent" distinct from 0. */
export function toOptionalInstant(value: unknown): Instant | undefined {
  if (value === null || value === undefined) return undefined;
  return toInstant(value);
}

export function fromInstant(value: Instant): Timestamp {
  return Timestamp.fromMillis(value);
}

/**
 * The server's own clock, for the fields the rules insist equal server time: a
 * registration's created time, a claim's claimed time, a live record's updated time
 * (SECURITY.md sections 5 and 6).
 */
export function serverTime(): FieldValue {
  return serverTimestamp();
}

/** Drops undefined values, which Firestore rejects, while keeping nulls. */
export function withoutUndefined<T extends object>(value: T): Partial<T> {
  const result: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(value)) {
    if (field !== undefined) result[key] = field;
  }
  return result as Partial<T>;
}

/**
 * Score pairs cross the storage boundary as `{a, b}` maps, because Firestore rejects
 * nested arrays and a list of two-element arrays is exactly that. The engine keeps
 * tuples, which are far nicer to compute with, so the conversion lives here with the
 * Timestamp one.
 */
export function scorePairsToStored(
  pairs: readonly (readonly [number, number])[],
): { a: number; b: number }[] {
  return pairs.map(([a, b]) => ({ a, b }));
}

export function storedToScorePairs(value: unknown): [number, number][] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => {
    if (Array.isArray(entry)) return [Number(entry[0] ?? 0), Number(entry[1] ?? 0)];
    const pair = entry as { a?: unknown; b?: unknown };
    return [Number(pair.a ?? 0), Number(pair.b ?? 0)];
  });
}
