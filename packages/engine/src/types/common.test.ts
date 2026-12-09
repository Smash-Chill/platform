import { describe, expect, it } from 'vitest';
import {
  AUDIT_ACTIONS,
  GENDERS,
  LEVELS,
  MATCH_STATUSES,
  TOURNAMENT_STATUSES,
  isOneOf,
} from './common.ts';
import { decodeAdminEmail, encodeAdminEmail } from './realtime.ts';

// These lists are what P2.11 validates imported template JSON against and what P3.1
// checks when decoding a document, so they have to match DATA_MODEL.md exactly.

describe('union value lists match DATA_MODEL.md', () => {
  it('has the four self-declared levels', () => {
    expect(LEVELS).toEqual(['A', 'B', 'C', 'D']);
  });

  it('has three genders, with X meaning prefer not to say', () => {
    expect(GENDERS).toEqual(['M', 'F', 'X']);
  });

  it('has the five tournament statuses in lifecycle order', () => {
    expect(TOURNAMENT_STATUSES).toEqual([
      'draft',
      'registration',
      'draw',
      'running',
      'completed',
    ]);
  });

  it('has the six match statuses and does not include a stored playable flag', () => {
    expect(MATCH_STATUSES).toEqual([
      'scheduled',
      'live',
      'done',
      'walkover',
      'retired',
      'cancelled',
    ]);
    expect(MATCH_STATUSES).not.toContain('playable');
  });

  it('covers every audited action in DATA_MODEL.md', () => {
    expect(AUDIT_ACTIONS).toHaveLength(20);
    for (const action of [
      'finish',
      'drawLock',
      'formatSet',
      'pinRotate',
      'groupFinalize',
      'close',
      // Distinct from 'start', which is a referee starting a match.
      'tournamentStart',
      'tournamentEdit',
      'tournamentDelete',
    ]) {
      expect(AUDIT_ACTIONS).toContain(action);
    }
  });
});

describe('isOneOf', () => {
  it('accepts a member of the set', () => {
    expect(isOneOf(LEVELS, 'B')).toBe(true);
  });

  it('rejects a non-member, including one differing only by case', () => {
    expect(isOneOf(LEVELS, 'E')).toBe(false);
    expect(isOneOf(LEVELS, 'a')).toBe(false);
  });

  it('rejects values that are not strings, which is what arrives from imported JSON', () => {
    expect(isOneOf(LEVELS, undefined)).toBe(false);
    expect(isOneOf(LEVELS, null)).toBe(false);
    expect(isOneOf(LEVELS, 1)).toBe(false);
    expect(isOneOf(LEVELS, ['A'])).toBe(false);
  });

  it('narrows the type, so a checked string is usable as the union', () => {
    const value: unknown = 'C';
    if (isOneOf(LEVELS, value)) {
      const level: 'A' | 'B' | 'C' | 'D' = value;
      expect(level).toBe('C');
    } else {
      expect.unreachable('C is a valid level');
    }
  });
});

describe('admin email encoding for Realtime Database keys', () => {
  it('encodes dots as commas, because a dot is a path separator', () => {
    expect(encodeAdminEmail('first.last@gmail.com')).toBe('first,last@gmail,com');
  });

  it('lower-cases, so the key matches the admins document ID', () => {
    expect(encodeAdminEmail('First.Last@Gmail.com')).toBe('first,last@gmail,com');
  });

  it('round-trips an already lower-case address', () => {
    const email = 'smashandchill26@gmail.com';
    expect(decodeAdminEmail(encodeAdminEmail(email))).toBe(email);
  });
});
