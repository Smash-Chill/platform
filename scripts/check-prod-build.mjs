// Refuse to ship a build that still points at the emulators.
//
// The deploy workflow already checks this, but the first deploy is done by hand from a
// laptop to create the Worker (OPERATIONS.md section 2), and that path went straight
// round the guard: the site went live built from .env.local, so every page of it tried
// to reach 127.0.0.1 and nothing worked. It looked like a successful deploy.
//
// This is the same check, runnable before any manual deploy. A dead site discovered in
// the hall on the morning of an event is the failure being prevented here.
//
// Usage:
//   npm run deploy -w @snc/web      # runs this, then wrangler deploy

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const distDir = new URL('../apps/web/dist/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

/** Anything that only ever appears in a local or emulator build. */
const GIVEAWAYS = ['demo-snc', '127.0.0.1:8080', '127.0.0.1:9000', 'localhost:8080'];

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) files.push(...walk(path));
    else files.push(path);
  }
  return files;
}

const found = [];
try {
  for (const file of walk(distDir)) {
    if (!/\.(js|css|html|webmanifest)$/.test(file)) continue;
    const text = readFileSync(file, 'utf8');
    for (const giveaway of GIVEAWAYS) {
      if (text.includes(giveaway)) found.push(`${file.replace(distDir, '')}: ${giveaway}`);
    }
  }
} catch (error) {
  console.error('Could not read the build. Run `npm run build` first.');
  console.error(String(error));
  process.exit(1);
}

if (found.length > 0) {
  console.error('Refusing to deploy: this build still points at the emulators.\n');
  for (const line of new Set(found)) console.error(`  ${line}`);
  console.error('\nIt was built from .env.local. A real deploy needs the snc-prod values,');
  console.error('and those belong in GitHub secrets, not in a file on a laptop.');
  console.error('\nDeploys to production come from CI on merge to main (OPERATIONS.md');
  console.error('section 2). Deploy by hand only to create the Worker, or in an');
  console.error('emergency, and note it in the repository if you do.');
  process.exit(1);
}

console.log('Build looks like a real one: no emulator settings found.');
