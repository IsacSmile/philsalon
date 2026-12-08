import { builtinModules } from 'node:module';

const NODE_BUILTINS = new Set([
  ...builtinModules,
  ...builtinModules.map((mod) => `node:${mod}`),
]);

// `ws` attempts optional performance native addons inside try/catch blocks.
// Everything else in the emitted Vercel bundle must be bundled inline or a Node built-in.
const OPTIONAL_WS_NATIVE_ADDONS = new Set(['bufferutil', 'utf-8-validate']);

export function extractBundleExternalSpecifiers(code, metafile = null) {
  const found = new Set();

  for (const match of code.matchAll(/^\s*(?:import|export)\s+[^;]*?\sfrom\s+["']([^"']+)["']/gm)) {
    if (match[1]) found.add(match[1]);
  }
  for (const match of code.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) {
    if (match[1]) found.add(match[1]);
  }
  for (const match of code.matchAll(/(?:__require|require)\(\s*["']([^"']+)["']\s*\)/g)) {
    if (match[1]) found.add(match[1]);
  }

  if (metafile?.outputs) {
    for (const out of Object.values(metafile.outputs)) {
      for (const imp of out?.imports ?? []) {
        if (imp?.path) found.add(imp.path);
      }
    }
  }

  return [...found];
}

export function findDisallowedBundleImports(specifiers) {
  return specifiers.filter(
    (specifier) =>
      !NODE_BUILTINS.has(specifier) && !OPTIONAL_WS_NATIVE_ADDONS.has(specifier),
  );
}

