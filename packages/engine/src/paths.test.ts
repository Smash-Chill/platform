import { describe, expect, it } from 'vitest';
import { adminId, collectionPaths, docPaths, normalizePhone } from './paths.ts';
import { realtimePaths } from './types/realtime.ts';

describe('Firestore paths', () => {
  it('puts everything for a tournament under that tournament', () => {
    expect(docPaths.match('t1', 'm1')).toBe('tournaments/t1/matches/m1');
    expect(docPaths.category('t1', 'c1')).toBe('tournaments/t1/categories/c1');
    expect(docPaths.group('t1', 'g1')).toBe('tournaments/t1/groups/g1');
    expect(docPaths.entry('t1', 'e1')).toBe('tournaments/t1/entries/e1');
    expect(docPaths.registration('t1', 'r1')).toBe('tournaments/t1/registrations/r1');
    expect(docPaths.courtSecret('t1', '3')).toBe('tournaments/t1/courtSecrets/3');
    expect(docPaths.courtClaim('t1', '3')).toBe('tournaments/t1/courtClaims/3');
    expect(docPaths.auditEntry('t1', 'a1')).toBe('tournaments/t1/auditLog/a1');
  });

  it('keeps players and templates at the top level, since they outlive a tournament', () => {
    expect(docPaths.player('p1')).toBe('players/p1');
    expect(docPaths.playerPrivate('p1')).toBe('playerPrivate/p1');
    expect(docPaths.template('t1')).toBe('templates/t1');
  });

  it('gives every document path a matching collection path', () => {
    expect(collectionPaths.matches('t1')).toBe('tournaments/t1/matches');
    expect(docPaths.match('t1', 'm1').startsWith(collectionPaths.matches('t1'))).toBe(true);
    expect(collectionPaths.players()).toBe('players');
  });

  it('lower-cases an admin document ID so it always matches the email field', () => {
    expect(adminId('Someone@Gmail.com')).toBe('someone@gmail.com');
    expect(docPaths.admin('Someone@Gmail.com')).toBe('admins/someone@gmail.com');
  });
});

describe('phone normalization for the admin-only index', () => {
  it('adds the Indian country code to a ten-digit number', () => {
    expect(normalizePhone('9876543210')).toBe('+919876543210');
  });

  it('accepts a number that already carries the country code', () => {
    expect(normalizePhone('+91 98765 43210')).toBe('+919876543210');
    expect(normalizePhone('919876543210')).toBe('+919876543210');
  });

  it('drops a leading zero', () => {
    expect(normalizePhone('09876543210')).toBe('+919876543210');
  });

  it('strips spaces, dashes and brackets so one person is one index entry', () => {
    const forms = ['9876543210', '98765-43210', '(98765) 43210', '+91-98765-43210'];
    const normalized = new Set(forms.map(normalizePhone));
    expect(normalized.size).toBe(1);
  });

  it('uses the normalized number as the index document ID', () => {
    expect(docPaths.playerPhone('98765 43210')).toBe('playerPhones/+919876543210');
  });
});

describe('Realtime Database paths', () => {
  it('scopes live, claims and secrets to one tournament and court', () => {
    expect(realtimePaths.live('t1', '2')).toBe('live/t1/2');
    expect(realtimePaths.claim('t1', '2')).toBe('claims/t1/2');
    expect(realtimePaths.secret('t1', '2')).toBe('secrets/t1/2');
  });

  it('encodes an admin email, because a dot is a path separator', () => {
    expect(realtimePaths.adminMirror('First.Last@Gmail.com')).toBe(
      'adminMirror/first,last@gmail,com',
    );
  });
});
