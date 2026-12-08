/* global console */
import process from 'node:process';
import { validateReleaseApiUrl } from './release-api-guard.mjs';

function parseProfileArg(argv) {
  const idx = argv.indexOf('--profile');
  if (idx !== -1 && argv[idx + 1]) {
    return argv[idx + 1];
  }
  return process.env.EAS_BUILD_PROFILE || process.env.NODE_ENV || 'development';
}

const profile = parseProfileArg(process.argv.slice(2));
const apiUrl = process.env.EXPO_PUBLIC_API_URL;

try {
  const result = validateReleaseApiUrl(apiUrl, profile);
  if (result.strict) {
    console.log(`Release API URL guard passed (${profile}): ${result.normalizedUrl}`);
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : 'Release API URL guard failed');
  process.exit(1);
}

