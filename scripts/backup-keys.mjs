// Generate the backup key pair (P0.6, OPERATIONS.md section 4).
//
// Run once, by an owner, on a machine they trust.
//
// The keys are written to files, never printed. An earlier version printed both halves
// to the terminal, and the first time it was run for real the private key went straight
// into a shell scrollback and the transcript of the session that ran it. A secret that
// is printed is a secret that gets copied somewhere nobody intended — so this writes
// 0600 files instead, says where they are, and leaves moving them to the owner.
//
// The public key becomes the BACKUP_PUBLIC_KEY organisation secret, so the nightly job
// can write a backup it cannot itself read. The private key goes to both owners — a
// password manager each, plus a sealed printed copy — and must never be added to GitHub.
// If it is lost, every encrypted backup taken with its public half is unreadable for
// ever; there is no recovery and no support line.
//
// Usage:
//   npm run backup:keys            # writes into the current directory
//   npm run backup:keys -- --out ~/snc-keys

import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { generateBackupKeyPair } from './crypto.mjs';

function argValue(name, fallback) {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : process.argv[index + 1];
}

const outDir = resolve(argValue('--out', process.cwd()));
const publicPath = join(outDir, 'snc-backup-public.pem');
const privatePath = join(outDir, 'snc-backup-private.pem');

// Never silently replace an existing pair: the old private key may be the only way to
// read backups already taken.
for (const path of [publicPath, privatePath]) {
  if (existsSync(path)) {
    console.error(`Refusing to overwrite ${path}.`);
    console.error('Move or delete it first. If backups were taken with that key, the');
    console.error('private half is the only way to read them.');
    process.exit(1);
  }
}

mkdirSync(outDir, { recursive: true });
const { publicKey, privateKey } = generateBackupKeyPair();

writeFileSync(publicPath, publicKey, { mode: 0o600 });
writeFileSync(privatePath, privateKey, { mode: 0o600 });
// Windows ignores the mode on write for the owner-only case; set it explicitly too.
try {
  chmodSync(privatePath, 0o600);
} catch {
  // Not fatal: on a filesystem without POSIX permissions the file is still only where
  // the owner put it, and the instructions below are what actually protect it.
}

console.log('Backup key pair written.\n');
console.log(`  public   ${publicPath}`);
console.log(`  private  ${privatePath}\n`);
console.log('Neither key was printed, so neither is in your terminal scrollback.\n');
console.log('Now, in this order:');
console.log('  1. Copy the PUBLIC key into GitHub as the organisation secret');
console.log('     BACKUP_PUBLIC_KEY (Settings, Secrets and variables, Actions).');
console.log('  2. Put the PRIVATE key in both owners’ password managers, and print a');
console.log('     sealed copy. It is never added to GitHub and never committed.');
console.log('  3. Delete both files from this machine once they are stored.\n');
console.log('If the private key is lost, every backup encrypted with this public key is');
console.log('unreadable for ever.');
