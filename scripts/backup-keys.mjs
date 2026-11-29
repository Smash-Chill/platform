// Generate the backup key pair (P0.6, OPERATIONS.md section 4).
//
// Run once, by an owner, on a machine they trust. It prints both halves and never writes
// them anywhere: a private key that lands in a file is a private key that lands in a
// backup, a sync folder or a shell history.
//
// The public key becomes the BACKUP_PUBLIC_KEY organisation secret, so the nightly job
// can write a backup it cannot itself read. The private key goes to both owners — a
// password manager each, plus a sealed printed copy — and must never be added to GitHub.
// If it is lost, every encrypted backup taken with its public half is unreadable for
// ever; there is no recovery and no support line.
//
// Usage:
//   node scripts/backup-keys.mjs

import { generateBackupKeyPair } from './crypto.mjs';

const { publicKey, privateKey } = generateBackupKeyPair();

console.log('='.repeat(78));
console.log('PUBLIC KEY — add to GitHub as the organisation secret BACKUP_PUBLIC_KEY');
console.log('='.repeat(78));
console.log(publicKey.trim());
console.log('');
console.log('='.repeat(78));
console.log('PRIVATE KEY — both owners keep a copy. NEVER put this in GitHub or a repo.');
console.log('Password manager each, plus a sealed printed copy.');
console.log('Lose it and every encrypted backup is unreadable for ever.');
console.log('='.repeat(78));
console.log(privateKey.trim());
console.log('');
console.log('Next: store both halves as described above, then delete this terminal');
console.log('output and its scrollback.');
