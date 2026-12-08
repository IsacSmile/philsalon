import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
export const API_ROOT_DIR = path.resolve(currentDir, '../..');

/**
 * Resolves ENV_FILE (when provided) or defaults to /api/.env, working consistently
 * from either the monorepo root (npm workspaces) or the /api workspace directory.
 */
export function resolveApiEnvPath(
  envFile: string | undefined = process.env.ENV_FILE,
  cwd: string = process.cwd(),
): string {
  const trimmed = envFile?.trim();
  if (!trimmed) {
    return path.resolve(API_ROOT_DIR, '.env');
  }
  if (path.isAbsolute(trimmed)) {
    return trimmed;
  }
  const fromCwd = path.resolve(cwd, trimmed);
  if (fs.existsSync(fromCwd)) {
    return fromCwd;
  }
  return path.resolve(API_ROOT_DIR, trimmed);
}

export function loadApiEnv(): string {
  const envFile = process.env.ENV_FILE?.trim();
  const resolvedPath = resolveApiEnvPath(envFile);
  dotenv.config({
    path: resolvedPath,
    override: Boolean(envFile),
    quiet: true,
  });
  return resolvedPath;
}

export function hasConfirmFlag(argv: readonly string[] = process.argv): boolean {
  return argv.includes('--confirm');
}

