/* global URL */

function isPrivateOrLoopbackIPv4(hostname) {
  const parts = hostname.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^\d{1,3}$/.test(p))) {
    return false;
  }
  const octets = parts.map((p) => Number(p));
  if (octets.some((n) => n < 0 || n > 255)) {
    return false;
  }
  const a = octets[0];
  const b = octets[1];

  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 10) return true; // 10.0.0.0/8 private (includes 10.0.2.2 Android emulator)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 0) return true; // 0.0.0.0/8

  return false;
}

function isDisallowedHostname(rawHostname) {
  const hostname = rawHostname.toLowerCase().replace(/^\[|\]$/g, '');

  if (
    hostname === 'localhost' ||
    hostname === '::1' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.internal')
  ) {
    return true;
  }

  if (isPrivateOrLoopbackIPv4(hostname)) {
    return true;
  }

  // IPv6 loopback, ULA (fc00::/7), link-local (fe80::/10), or mapped IPv4 (::ffff:a.b.c.d)
  if (hostname.includes(':')) {
    if (hostname === '::' || hostname === '::1') return true;
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(hostname) || /^fe[89ab][0-9a-f]:/i.test(hostname)) {
      return true;
    }
    const mappedV4 = hostname.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (mappedV4?.[1] && isPrivateOrLoopbackIPv4(mappedV4[1])) {
      return true;
    }
  }

  return false;
}

/**
 * Enforces HTTPS + public non-private URLs for preview and production builds.
 * Returns { ok: true, normalizedUrl } or throws an Error with a clear explanation.
 */
export function validateReleaseApiUrl(apiUrl, profile = 'development') {
  const normalizedProfile = (profile || 'development').trim().toLowerCase();
  const isStrictProfile = normalizedProfile === 'preview' || normalizedProfile === 'production';

  const trimmed = typeof apiUrl === 'string' ? apiUrl.trim() : '';
  if (!isStrictProfile) {
    if (!trimmed) {
      return { ok: true, strict: false, normalizedUrl: null };
    }
    const devParsed = new URL(trimmed);
    if (devParsed.protocol !== 'http:' && devParsed.protocol !== 'https:') {
      throw new Error(`Invalid EXPO_PUBLIC_API_URL protocol "${devParsed.protocol}"`);
    }
    return { ok: true, strict: false, normalizedUrl: devParsed.origin };
  }

  if (!trimmed) {
    throw new Error(
      `Release guard failed (${normalizedProfile}): EXPO_PUBLIC_API_URL must be set to your HTTPS API URL.`,
    );
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      `Release guard failed (${normalizedProfile}): EXPO_PUBLIC_API_URL ("${trimmed}") is not a valid URL.`,
    );
  }

  if (parsed.protocol !== 'https:') {
    throw new Error(
      `Release guard failed (${normalizedProfile}): EXPO_PUBLIC_API_URL must use https:// (got "${parsed.protocol}//${parsed.hostname}").`,
    );
  }

  if (isDisallowedHostname(parsed.hostname)) {
    throw new Error(
      `Release guard failed (${normalizedProfile}): EXPO_PUBLIC_API_URL hostname "${parsed.hostname}" is localhost or a private/loopback address.`,
    );
  }

  return { ok: true, strict: true, normalizedUrl: parsed.origin };
}

