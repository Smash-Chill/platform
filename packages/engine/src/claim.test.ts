import { describe, expect, it } from 'vitest';
import { claimProblem, holdsClaim, isValidPin, isValidRefereeName } from './claim.ts';

// Kept deliberately short: these mirror limits the rules tests already prove on the
// server. What matters here is that the screen and the rules agree.

describe('claim validation matches the rules', () => {
  it('accepts exactly six digits as a PIN', () => {
    expect(isValidPin('123456')).toBe(true);
    expect(isValidPin('12345')).toBe(false);
    expect(isValidPin('1234567')).toBe(false);
    expect(isValidPin('12345a')).toBe(false);
    expect(isValidPin('')).toBe(false);
  });

  it('accepts a referee name of 1 to 40 characters, trimmed', () => {
    expect(isValidRefereeName('Priya')).toBe(true);
    expect(isValidRefereeName('  Priya  ')).toBe(true);
    expect(isValidRefereeName('')).toBe(false);
    expect(isValidRefereeName('   ')).toBe(false);
    expect(isValidRefereeName('n'.repeat(40))).toBe(true);
    expect(isValidRefereeName('n'.repeat(41))).toBe(false);
  });

  it('reports the PIN problem before the name problem', () => {
    expect(claimProblem('12345', '')).toBe('pin');
    expect(claimProblem('123456', '')).toBe('name');
    expect(claimProblem('123456', 'Priya')).toBeNull();
  });

  it('says a device has been taken over when the claim names another', () => {
    expect(holdsClaim({ deviceId: 'me' }, 'me')).toBe(true);
    expect(holdsClaim({ deviceId: 'other' }, 'me')).toBe(false);
    expect(holdsClaim(null, 'me')).toBe(false);
    expect(holdsClaim(undefined, 'me')).toBe(false);
  });
});
