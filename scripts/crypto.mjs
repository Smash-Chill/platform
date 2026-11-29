// Encryption for the private half of a backup (OPERATIONS.md section 4).
//
// Phone numbers must never sit in an unencrypted backup (non-negotiable 8), but the
// backup has to be written by an unattended GitHub Action that nobody trusts with a
// decryption key. That rules out a shared password and points at public-key encryption:
// the Action holds only the public key and can write a backup it cannot itself read.
// Only an owner, with the private key held outside GitHub, can restore it.
//
// RSA alone cannot encrypt more than a few hundred bytes, so this is the standard hybrid:
// a fresh AES-256-GCM key per file, and that key encrypted with RSA-OAEP. GCM is
// authenticated, so a corrupted or tampered backup fails loudly on restore instead of
// yielding quietly wrong data.
//
// Built on node:crypto alone. A backup must stay readable in five years with whatever
// Node is current then (CLAUDE.md: minimal dependencies), and a package that has gone
// unmaintained is exactly the failure this is meant to protect against.

import {
  createCipheriv,
  createDecipheriv,
  generateKeyPairSync,
  privateDecrypt,
  publicEncrypt,
  randomBytes,
  constants,
} from 'node:crypto';

/** Named in each file, so a future reader knows what they are holding. */
export const SCHEME = 'rsa-oaep-sha256+aes-256-gcm';

const OAEP = {
  padding: constants.RSA_PKCS1_OAEP_PADDING,
  oaepHash: 'sha256',
};

/**
 * A backup key pair.
 *
 * 4096 bits because these keys are written once and then live for years in a password
 * manager; the cost is a slower keygen, which happens once.
 */
export function generateBackupKeyPair() {
  return generateKeyPairSync('rsa', {
    modulusLength: 4096,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

/**
 * Encrypt a value with the backup public key.
 *
 * Returns a self-describing object: everything needed to decrypt it, except the private
 * key, travels with the ciphertext. A restore five years from now should not depend on
 * remembering which IV length was used.
 */
export function encryptForBackup(publicKeyPem, value) {
  const plaintext = Buffer.from(JSON.stringify(value), 'utf8');
  const sessionKey = randomBytes(32);
  // 12 bytes is the size GCM is defined for; anything else weakens it.
  const iv = randomBytes(12);

  const cipher = createCipheriv('aes-256-gcm', sessionKey, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);

  return {
    scheme: SCHEME,
    encryptedKey: publicEncrypt({ key: publicKeyPem, ...OAEP }, sessionKey).toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  };
}

/**
 * Decrypt a value with the backup private key.
 *
 * Throws if the file was tampered with, truncated or encrypted for a different key: GCM
 * verifies the tag before returning anything, so a restore cannot half-succeed.
 */
export function decryptFromBackup(privateKeyPem, envelope) {
  if (envelope?.scheme !== SCHEME) {
    throw new Error(`Unknown backup scheme: ${String(envelope?.scheme)}`);
  }

  const sessionKey = privateDecrypt(
    { key: privateKeyPem, ...OAEP },
    Buffer.from(envelope.encryptedKey, 'base64'),
  );

  const decipher = createDecipheriv(
    'aes-256-gcm',
    sessionKey,
    Buffer.from(envelope.iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(envelope.authTag, 'base64'));

  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(plaintext.toString('utf8'));
}
