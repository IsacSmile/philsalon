import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MoneyStringSchema,
  PositiveMoneyStringSchema,
  normalizeMoneyString,
} from '@philsalon/shared';
import * as dbClient from '../db/client';
import { API_ROOT_DIR, hasConfirmFlag, resolveApiEnvPath } from '../db/loadEnv';
import { buildHealthPayload, createApp } from '../app';
import { resetEnvCacheForTest } from '../lib/env';
import { resolveClientIpFromRequest } from '../lib/rateLimit';
import {
  extractBundleExternalSpecifiers,
  findDisallowedBundleImports,
} from '../../scripts/vercel-bundle-lib.mjs';
import { decodeCursor, encodeCursor } from '../lib/cursor';
import { dubaiDayRange, parseDubaiLedgerRange } from '../lib/dubai';
import { AppError } from '../lib/errors';

describe('dubaiDayRange', () => {
  it('computes [startUtc, endUtc) in Asia/Dubai (UTC+4)', () => {
    const range = dubaiDayRange('2020-03-10');
    expect(range.date).toBe('2020-03-10');
    expect(range.startUtc.toISOString()).toBe('2020-03-09T20:00:00.000Z');
    expect(range.endUtc.toISOString()).toBe('2020-03-10T20:00:00.000Z');
  });

  it('keeps 23:59:59 Dubai inside the day and 00:00:00 next day outside', () => {
    const day1 = dubaiDayRange('2020-03-10');
    const day2 = dubaiDayRange('2020-03-11');

    const beforeMidnight = new Date('2020-03-10T19:59:59.000Z'); // 23:59:59 Dubai on 2020-03-10
    const atMidnight = new Date('2020-03-10T20:00:00.000Z'); // 00:00:00 Dubai on 2020-03-11

    expect(beforeMidnight >= day1.startUtc && beforeMidnight < day1.endUtc).toBe(true);
    expect(atMidnight >= day1.startUtc && atMidnight < day1.endUtc).toBe(false);
    expect(atMidnight >= day2.startUtc && atMidnight < day2.endUtc).toBe(true);
  });

  it('handles UTC timestamps that fall on a different calendar date in Dubai', () => {
    // 2020-03-10T21:30:00Z is 2020-03-11 01:30:00 in Asia/Dubai
    const utcEvening = new Date('2020-03-10T21:30:00.000Z');
    const march10 = dubaiDayRange('2020-03-10');
    const march11 = dubaiDayRange('2020-03-11');

    expect(utcEvening >= march10.startUtc && utcEvening < march10.endUtc).toBe(false);
    expect(utcEvening >= march11.startUtc && utcEvening < march11.endUtc).toBe(true);
  });

  it('rejects invalid calendar dates with 400 AppError', () => {
    for (const bad of ['2026-02-31', '2026-13-01', '2026-2-1', 'not-a-date', '2026-04-31']) {
      expect(() => dubaiDayRange(bad)).toThrowError(AppError);
      try {
        dubaiDayRange(bad);
      } catch (err) {
        expect((err as AppError).status).toBe(400);
      }
    }
  });
});

describe('parseDubaiLedgerRange', () => {
  it('interprets bare to-date as exclusive end of that Dubai day and HH:mm inclusively', () => {
    const bare = parseDubaiLedgerRange('2020-03-10', '2020-03-11');
    expect(bare.startUtc?.toISOString()).toBe('2020-03-09T20:00:00.000Z');
    expect(bare.endUtc?.toISOString()).toBe('2020-03-11T20:00:00.000Z');

    const withTime = parseDubaiLedgerRange('2020-03-10T09:15', '2020-03-10T23:59');
    expect(withTime.startUtc?.toISOString()).toBe('2020-03-10T05:15:00.000Z');
    expect(withTime.endUtc?.toISOString()).toBe('2020-03-10T20:00:00.000Z');
  });

  it('rejects inverted ranges', () => {
    expect(() => parseDubaiLedgerRange('2020-03-11', '2020-03-10')).toThrowError(AppError);
  });
});

describe('money validation & normalization', () => {
  it('validates valid decimals and rejects invalid amounts', () => {
    expect(MoneyStringSchema.safeParse('0').success).toBe(true);
    expect(MoneyStringSchema.safeParse('0.00').success).toBe(true);
    expect(MoneyStringSchema.safeParse('125.5').success).toBe(true);
    expect(MoneyStringSchema.safeParse('99999999.99').success).toBe(true);

    expect(PositiveMoneyStringSchema.safeParse('0').success).toBe(false);
    expect(PositiveMoneyStringSchema.safeParse('0.00').success).toBe(false);
    expect(PositiveMoneyStringSchema.safeParse('0.01').success).toBe(true);

    expect(MoneyStringSchema.safeParse('-10').success).toBe(false);
    expect(MoneyStringSchema.safeParse('10.123').success).toBe(false);
    expect(MoneyStringSchema.safeParse('987654321').success).toBe(false);
    expect(MoneyStringSchema.safeParse('abc').success).toBe(false);
  });

  it('normalizes money strings without floating-point math', () => {
    expect(normalizeMoneyString('50')).toBe('50.00');
    expect(normalizeMoneyString('050.5')).toBe('50.50');
    expect(normalizeMoneyString('0.00')).toBe('0.00');
    expect(normalizeMoneyString('87654321.9')).toBe('87654321.90');
  });
});

describe('cursor encode/decode', () => {
  it('round-trips a valid cursor', () => {
    const payload = {
      createdAt: '2020-03-10T19:59:59.000Z',
      id: '11111111-1111-4111-8111-111111111111',
    };
    const encoded = encodeCursor(payload);
    expect(decodeCursor(encoded)).toEqual(payload);
  });

  it('rejects malformed cursors with 400 AppError', () => {
    for (const bad of ['', 'not-base64-json', Buffer.from('{"id":"bad"}').toString('base64url')]) {
      expect(() => decodeCursor(bad)).toThrowError(AppError);
      try {
        decodeCursor(bad);
      } catch (err) {
        expect((err as AppError).status).toBe(400);
      }
    }
  });
});

describe('db safety helpers (ENV_FILE and --confirm)', () => {
  it('defaults resolveApiEnvPath to /api/.env and supports ENV_FILE overrides', () => {
    expect(resolveApiEnvPath(undefined, '/tmp')).toBe(path.resolve(API_ROOT_DIR, '.env'));
    expect(resolveApiEnvPath('  ', '/tmp')).toBe(path.resolve(API_ROOT_DIR, '.env'));
    expect(resolveApiEnvPath('/tmp/custom.env', '/anywhere')).toBe('/tmp/custom.env');
    expect(resolveApiEnvPath('nonexistent.env', '/tmp')).toBe(
      path.resolve(API_ROOT_DIR, 'nonexistent.env'),
    );
  });

  it('requires exact --confirm flag for credential overwrites', () => {
    expect(hasConfirmFlag(['node', 'set-credentials.ts'])).toBe(false);
    expect(hasConfirmFlag(['node', 'set-credentials.ts', '--confirm-production'])).toBe(false);
    expect(hasConfirmFlag(['node', 'set-credentials.ts', '--confirm'])).toBe(true);
  });
});

describe('API hardening (IP extraction, headers, health, error redaction, body limit)', () => {
  const savedNodeEnv = process.env.NODE_ENV;
  const savedDbUrl = process.env.DATABASE_URL;
  const savedJwtSecret = process.env.JWT_SECRET;
  const savedOrigins = process.env.ALLOWED_ORIGINS;

  afterEach(() => {
    process.env.NODE_ENV = savedNodeEnv;
    process.env.DATABASE_URL = savedDbUrl;
    process.env.JWT_SECRET = savedJwtSecret;
    process.env.ALLOWED_ORIGINS = savedOrigins;
    resetEnvCacheForTest();
    vi.restoreAllMocks();
  });

  it('extracts client IP safely: x-vercel-forwarded-for -> x-real-ip -> last XFF hop (never spoofed first hop)', () => {
    expect(
      resolveClientIpFromRequest({
        vercelForwardedFor: '198.51.100.9',
        realIp: '203.0.113.5',
        forwardedFor: '1.1.1.1, 2.2.2.2',
        nodeEnv: 'production',
      }),
    ).toBe('198.51.100.9');

    expect(
      resolveClientIpFromRequest({
        realIp: '203.0.113.5',
        forwardedFor: '1.1.1.1, 2.2.2.2',
        nodeEnv: 'production',
      }),
    ).toBe('203.0.113.5');

    // Spoofed first hop must be ignored; last hop wins
    expect(
      resolveClientIpFromRequest({
        forwardedFor: '9.9.9.9, 8.8.8.8, 198.51.100.42',
        nodeEnv: 'production',
      }),
    ).toBe('198.51.100.42');

    // Never collapses to constant "local" in production when IP headers are absent
    const prodFallback = resolveClientIpFromRequest({
      userAgent: 'PhilsalonApp/1.0',
      nodeEnv: 'production',
    });
    expect(prodFallback).not.toBe('local');
    expect(prodFallback.startsWith('unattributed-ua:')).toBe(true);
    expect(resolveClientIpFromRequest({ nodeEnv: 'development' })).toBe('local');
  });

  it('redacts /health in production, handles /health/db, sets security headers, and enforces 16KB limit + error redaction', async () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://user:supersecret@example.neon.tech/db';
    process.env.JWT_SECRET = 'abcdef9876543210abcdef9876543210';
    process.env.ALLOWED_ORIGINS = 'https://console.philsalon.example';
    resetEnvCacheForTest();

    expect(Object.keys(buildHealthPayload('production')).sort()).toEqual(['ok', 'serverTime']);
    expect(Object.keys(buildHealthPayload('development')).sort()).toEqual([
      'ok',
      'serverTime',
      'shop',
      'timezone',
    ]);

    const testApp = createApp();

    const rootRes = await testApp.request('/');
    expect(rootRes.status).toBe(200);
    expect(rootRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(rootRes.headers.get('referrer-policy')).toBe('no-referrer');
    const rootJson = (await rootRes.json()) as Record<string, unknown>;
    expect(Object.keys(rootJson).sort()).toEqual(['ok', 'serverTime']);

    const healthRes = await testApp.request('/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(healthRes.headers.get('referrer-policy')).toBe('no-referrer');
    const healthJson = (await healthRes.json()) as Record<string, unknown>;
    expect(Object.keys(healthJson).sort()).toEqual(['ok', 'serverTime']);

    // /health/db executes SELECT 1 and returns { ok } only
    const executeMock = vi.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] });
    vi.spyOn(dbClient, 'getDb').mockReturnValue({ execute: executeMock } as unknown as ReturnType<
      typeof dbClient.getDb
    >);
    const dbOkRes = await testApp.request('/health/db');
    expect(dbOkRes.status).toBe(200);
    expect(await dbOkRes.json()).toEqual({ ok: true });

    executeMock.mockRejectedValueOnce(new Error('postgresql://user:secret@host/db SELECT 1 failed'));
    const dbFailRes = await testApp.request('/health/db');
    expect(dbFailRes.status).toBe(503);
    expect(await dbFailRes.json()).toEqual({ ok: false });

    // Oversized > 16KB body rejected with 413 + Cache-Control: no-store on /auth/*
    const oversizedPayload = JSON.stringify({ pin: '1'.repeat(20_000) });
    const bigRes = await testApp.request('/auth/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: oversizedPayload,
    });
    expect(bigRes.status).toBe(413);
    expect(bigRes.headers.get('cache-control')).toBe('no-store');
    expect(bigRes.headers.get('x-content-type-options')).toBe('nosniff');

    // Production global error handler must never leak stack traces, SQL, or env values
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    executeMock.mockRejectedValueOnce(
      Object.assign(
        new Error('SELECT * FROM auth_attempts failed for postgresql://user:secret@db npg_123'),
        { stack: 'Error: leak\n at Object.<anonymous> (/api/src/db/client.ts:10:1)' },
      ),
    );
    const boomRes = await testApp.request('/auth/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '9876' }),
    });
    expect(boomRes.status).toBe(500);
    const boomText = await boomRes.text();
    expect(JSON.parse(boomText)).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    });
    expect(boomText).not.toContain('SELECT');
    expect(boomText).not.toContain('postgresql://');
    expect(boomText).not.toContain('npg_');
    expect(boomText).not.toContain('client.ts');
    expect(consoleSpy).toHaveBeenCalledWith('Unhandled API error:', 'Error');
  });

  it('rejects unresolved, workspace, or unbundled imports in the Vercel bundle guard', () => {
    const sample = `
      import fs from "node:fs";
      import crypto from "crypto";
      import { Shop } from "@philsalon/shared";
      import { helper } from "./relative";
      const x = __require("bufferutil");
      const y = __require("hono");
    `;
    const specs = extractBundleExternalSpecifiers(sample);
    const disallowed = findDisallowedBundleImports(specs);
    expect(disallowed).toEqual(['@philsalon/shared', './relative', 'hono']);

    expect(
      findDisallowedBundleImports([
        'node:module',
        'node:fs',
        'http',
        'crypto',
        'bufferutil',
        'utf-8-validate',
      ]),
    ).toEqual([]);
  });
});

