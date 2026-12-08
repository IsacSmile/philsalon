/* global console */
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import {
  extractBundleExternalSpecifiers,
  findDisallowedBundleImports,
} from './vercel-bundle-lib.mjs';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const API_ROOT = path.resolve(currentDir, '..');
const ENTRY_FILE = path.join(API_ROOT, 'src/vercel.ts');
const OUT_FILE = path.join(API_ROOT, 'dist/vercel-bundle.mjs');

async function buildVercelBundle() {
  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });

  const result = await esbuild.build({
    entryPoints: [ENTRY_FILE],
    outfile: OUT_FILE,
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'esm',
    sourcemap: false,
    metafile: true,
    logLevel: 'silent',
    banner: {
      js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
    },
  });

  const code = await fs.readFile(OUT_FILE, 'utf8');
  const specifiers = extractBundleExternalSpecifiers(code, result.metafile);
  const disallowed = findDisallowedBundleImports(specifiers);

  if (disallowed.length > 0) {
    throw new Error(
      `Bundle contains unresolved or unbundled external imports: ${disallowed.join(', ')}`,
    );
  }

  const stat = await fs.stat(OUT_FILE);
  console.log(
    `Built self-contained Vercel bundle: dist/vercel-bundle.mjs (${Math.round(stat.size / 1024)}KB, unresolved=0)`,
  );
}

buildVercelBundle().catch((err) => {
  console.error('build:vercel failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});

