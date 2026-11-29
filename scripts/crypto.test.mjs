// The one piece of this project where a silent failure is unrecoverable.
//
// A backup that cannot be decrypted is worse than no backup, because nobody finds out
// until the day they need it. These tests are about that: that a round trip works, and
// that anything wrong fails loudly rather than returning plausible rubbish.

import { describe, expect, it } from 'vitest';
import {
  decryptFromBackup,
  encryptForBackup,
  generateBackupKeyPair,
  SCHEME,
} from './crypto.mjs';

// One key pair for the whole file: 4096-bit generation is slow and the tests do not
// each need their own.
const { publicKey, privateKey } = generateBackupKeyPair();

const PRIVATE_DATA = {
  'player-01': { phone: '+919876543210', consentAt: 1764300000000 },
  'player-02': { phone: '+919000011111', notes: 'Pays by UPI' },
};

describe('backup encryption', () => {
  it('round-trips the private data a backup actually holds', () => {
    const envelope = encryptForBackup(publicKey, PRIVATE_DATA);
    expect(decryptFromBackup(privateKey, envelope)).toEqual(PRIVATE_DATA);
  });

  it('never leaves a phone number readable in the file', () => {
    const envelope = encryptForBackup(publicKey, PRIVATE_DATA);
    expect(JSON.stringify(envelope)).not.toContain('9876543210');
  });

  it('names its scheme, so a future restore knows what it is holding', () => {
    expect(encryptForBackup(publicKey, PRIVATE_DATA).scheme).toBe(SCHEME);
  });

  it('produces a different file every time, even for identical data', () => {
    // A fresh session key and IV per file; reusing either under AES-GCM is fatal.
    const first = encryptForBackup(publicKey, PRIVATE_DATA);
    const second = encryptForBackup(publicKey, PRIVATE_DATA);
    expect(first.ciphertext).not.toBe(second.ciphertext);
    expect(first.iv).not.toBe(second.iv);
  });

  it('refuses a tampered ciphertext rather than returning wrong data', () => {
    const envelope = encryptForBackup(publicKey, PRIVATE_DATA);
    const bytes = Buffer.from(envelope.ciphertext, 'base64');
    bytes[0] ^= 0xff;
    expect(() =>
      decryptFromBackup(privateKey, { ...envelope, ciphertext: bytes.toString('base64') }),
    ).toThrow();
  });

  it('refuses a swapped authentication tag', () => {
    const envelope = encryptForBackup(publicKey, PRIVATE_DATA);
    const other = encryptForBackup(publicKey, { different: true });
    expect(() => decryptFromBackup(privateKey, { ...envelope, authTag: other.authTag })).toThrow();
  });

  it('refuses the wrong private key', () => {
    const stranger = generateBackupKeyPair();
    const envelope = encryptForBackup(publicKey, PRIVATE_DATA);
    expect(() => decryptFromBackup(stranger.privateKey, envelope)).toThrow();
  });

  it('refuses a file whose scheme it does not recognise', () => {
    const envelope = encryptForBackup(publicKey, PRIVATE_DATA);
    expect(() => decryptFromBackup(privateKey, { ...envelope, scheme: 'rot13' })).toThrow(
      /Unknown backup scheme/,
    );
  });

  it('handles an empty collection, which is what a new club has', () => {
    const envelope = encryptForBackup(publicKey, {});
    expect(decryptFromBackup(privateKey, envelope)).toEqual({});
  });

  it('survives the characters real names and notes contain', () => {
    const awkward = { 'player-03': { notes: 'Tamil: தமிழ், emoji: 🏸, quote: "x" \\ /' } };
    const envelope = encryptForBackup(publicKey, awkward);
    expect(decryptFromBackup(privateKey, envelope)).toEqual(awkward);
  });
});
