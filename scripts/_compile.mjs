// Self-contained test setup: compile the needed TS lib modules with the
// repo's own typescript into a fresh temp dir, so every scripts/test-*.mjs
// runs standalone from a clean state (no pre-built /tmp/piper-test).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function compileLibs(files) {
  const out = mkdtempSync(join(tmpdir(), 'piper-test-'));
  const root = new URL('..', import.meta.url).pathname;
  execFileSync(join(root, 'node_modules/.bin/tsc'),
    [...files.map(f => join(root, 'src/lib', f)), '--skipLibCheck',
     '--module', 'esnext', '--moduleResolution', 'bundler',
     '--target', 'es2022', '--outDir', out],
    { stdio: 'inherit' });
  // Bundler-style extensionless relative imports need .js for Node ESM.
  for (const f of readdirSync(out).filter(x => x.endsWith('.js'))) {
    const p = join(out, f);
    writeFileSync(p, readFileSync(p, 'utf8').replace(
      /(from\s+['"])(\.\/[\w-]+)(['"])/g, '$1$2.js$3'));
  }
  return name => import(pathToFileURL(join(out, name)).href);
}
