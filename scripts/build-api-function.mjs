#!/usr/bin/env node
/**
 * Zabalí API do jediného souboru `api/index.js` pro Vercel Functions.
 *
 * Vercel zpracovává funkce z `api/` odděleně od build příkazu portálu, takže
 * soubor musí být v repu hotový. Žádné závislosti se nenačítají za běhu
 * (fastify, pg i pravidla her jsou uvnitř), proto nezáleží na tom, jak pnpm
 * ve workspace rozmístí `node_modules`.
 *
 *   node scripts/build-api-function.mjs          # přegeneruje api/index.js
 *   node scripts/build-api-function.mjs --check  # selže, když je soubor zastaralý
 */

import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const entry = resolve(root, 'apps/api/src/vercel.ts');
const outFile = resolve(root, 'api/index.js');
const check = process.argv.includes('--check');

const result = await build({
  entryPoints: [entry],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  minify: false,
  legalComments: 'none',
  logLevel: 'warning',
  // Vstup exportuje `default`; Vercel čeká `module.exports = handler`.
  footer: { js: 'module.exports = module.exports.default;' },
  banner: { js: '// GENEROVÁNO: node scripts/build-api-function.mjs. Needitovat, zdroj je apps/api/src.' },
});

const bundle = result.outputFiles[0].text;

if (check) {
  let current = '';
  try { current = readFileSync(outFile, 'utf8'); } catch { /* chybí */ }
  if (current !== bundle) {
    console.error('✗ api/index.js je zastaralý. Spusť: node scripts/build-api-function.mjs');
    process.exit(1);
  }
  console.log('✓ api/index.js odpovídá zdrojům.');
} else {
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, bundle);
  console.log(`✓ api/index.js (${(bundle.length / 1024).toFixed(0)} kB)`);
}
