import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { apiRequest, configureApiClient, setApiBaseUrlForTest } from '@/api/client';
import {
  ApiClientError,
  classifyFetchError,
  classifyHttpError,
  isConnectivityError,
  toUserErrorMessage,
} from '@/api/errors';
import {
  validateAdminPasswordChange,
  validateBarberName,
  validateCounterNo,
  validateStaffPinChange,
  suggestNextFreeCounter,
} from '@/domain/adminForms';
import { computeAuditTimeline } from '@/domain/auditDiff';
import {
  buildCalendarCells,
  canGoNextMonth,
  daysInMonth,
  stepMonth,
} from '@/domain/calendar';
import {
  canGoNextDubaiDate,
  formatDubaiDateLabel,
  shiftDateString,
  stepDubaiDate,
} from '@/domain/dates';
import {
  applyTimeDigitKey,
  buildLedgerQueryParams,
  formatDigitsToHHmm,
  getLedgerPresetRange,
} from '@/domain/ledger';
import {
  addMoneyStrings,
  computeBarberCollectedTotal,
  formatAedAmount,
  formatAedWithCurrency,
} from '@/domain/moneyFormat';
import {
  parseRememberedAdminCred,
  parseRememberedStaffPin,
} from '@/domain/remembered';
import {
  computeEntryPatchDiff,
  isEntryFormValid,
  nextIdempotencyKeyAfterOutcome,
  pruneDraftServices,
} from '@/domain/entryForm';
import {
  applyMoneyKey,
  isPositiveMoneyInput,
  moneyStringToEditableInput,
  toApiMoneyString,
} from '@/domain/keypad';
import {
  computeServicePatchDiff,
  moveServiceId,
  validateServiceName,
} from '@/domain/services';
import { computeLayoutInfo } from '@/domain/layout';
import { getMaxFontSizeMultiplier } from '@/theme/tokens';
import { resolveStartRoute } from '@/session/routing';
import { validateReleaseApiUrl } from '../../../scripts/release-api-guard.mjs';

describe('resolveStartRoute', () => {
  it('routes to /staff-login when no staff token is present', () => {
    expect(
      resolveStartRoute({
        staffToken: null,
        barberToken: null,
        lockedBarberId: null,
        hasBarberProfile: false,
      }),
    ).toEqual({ action: 'navigate', route: '/staff-login' });

    expect(
      resolveStartRoute({
        staffToken: null,
        barberToken: null,
        lockedBarberId: 2,
        hasBarberProfile: false,
      }),
    ).toEqual({ action: 'navigate', route: '/staff-login' });
  });

  it('requests barber token when staff token and lockedBarberId are present', () => {
    expect(
      resolveStartRoute({
        staffToken: 'staff-jwt',
        barberToken: null,
        lockedBarberId: 3,
        hasBarberProfile: false,
      }),
    ).toEqual({ action: 'resolve_locked_barber', barberId: 3 });
  });

  it('routes to /barber-picker when staff token is present without a lock', () => {
    expect(
      resolveStartRoute({
        staffToken: 'staff-jwt',
        barberToken: null,
        lockedBarberId: null,
        hasBarberProfile: false,
      }),
    ).toEqual({ action: 'navigate', route: '/barber-picker' });
  });

  it('routes directly to /(staff) when barber token and profile are present', () => {
    expect(
      resolveStartRoute({
        staffToken: 'staff-jwt',
        barberToken: 'barber-jwt',
        lockedBarberId: 1,
        hasBarberProfile: true,
      }),
    ).toEqual({ action: 'navigate', route: '/(staff)' });
  });
});

describe('API error classification & client', () => {
  afterEach(() => {
    setApiBaseUrlForTest(null);
  });

  it('classifies HTTP 401, 429 with Retry-After, 4xx validation, and 5xx server errors', () => {
    const err401 = classifyHttpError(401, {
      error: { code: 'UNAUTHORIZED', message: 'Expired token' },
    });
    expect(err401).toBeInstanceOf(ApiClientError);
    expect(err401.kind).toBe('unauthorized');

    const err429 = classifyHttpError(
      429,
      { error: { code: 'RATE_LIMITED', message: 'Slow down' } },
      '125',
    );
    expect(err429.kind).toBe('rate_limited');
    expect(err429.retryAfterSeconds).toBe(125);
    expect(err429.message).toBe('Too many attempts, try again in 3 minutes');

    const err429OneMin = classifyHttpError(429, null, '40');
    expect(err429OneMin.message).toBe('Too many attempts, try again in 1 minute');

    const err400 = classifyHttpError(400, {
      error: { code: 'VALIDATION_ERROR', message: 'Invalid input' },
    });
    expect(err400.kind).toBe('validation');
    expect(err400.message).toBe('Invalid input');

    const err500 = classifyHttpError(500, {
      error: { code: 'INTERNAL_ERROR', message: 'Boom' },
    });
    expect(err500.kind).toBe('server');
  });

  it('classifies network and abort timeout fetch errors', () => {
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    expect(classifyFetchError(abortErr).kind).toBe('timeout');

    expect(classifyFetchError(new TypeError('Network request failed')).kind).toBe('network');
  });

  it('triggers onUnauthorized on 401 for scoped calls and enforces role token isolation', async () => {
    setApiBaseUrlForTest('http://127.0.0.1:3001');
    const onUnauthorized = vi.fn();

    configureApiClient({
      getStaffToken: () => 'staff-tok',
      getBarberToken: () => null,
      getAdminToken: () => 'admin-tok',
      onUnauthorized,
    });

    const mockFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe('Bearer staff-tok');
      return new Response(
        JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }),
        { status: 401, headers: { 'content-type': 'application/json' } },
      );
    });

    await expect(
      apiRequest({
        path: '/barbers',
        authScope: 'staff',
        fetchImpl: mockFetch as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ kind: 'unauthorized', status: 401 });

    expect(onUnauthorized).toHaveBeenCalledWith('staff');

    await expect(
      apiRequest({
        path: '/entries',
        authScope: 'barber',
        responseSchema: z.object({ items: z.array(z.unknown()) }),
        fetchImpl: mockFetch as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ kind: 'unauthorized', status: 401 });
    expect(onUnauthorized).toHaveBeenCalledWith('barber');
  });
});

describe('keypad input reducer & money helpers', () => {
  it('enforces no leading zeros, single dot, max 2 decimals, and max 8 integer digits', () => {
    expect(applyMoneyKey('', '0')).toBe('0');
    expect(applyMoneyKey('0', '0')).toBe('0');
    expect(applyMoneyKey('0', '5')).toBe('5');
    expect(applyMoneyKey('', '.')).toBe('0.');
    expect(applyMoneyKey('0', '.')).toBe('0.');
    expect(applyMoneyKey('12.3', '.')).toBe('12.3');
    expect(applyMoneyKey('12.34', '5')).toBe('12.34');
    expect(applyMoneyKey('87654321', '9')).toBe('87654321');
    expect(applyMoneyKey('87654321', '.')).toBe('87654321.');
    expect(applyMoneyKey('87654321.', '5')).toBe('87654321.5');
    expect(applyMoneyKey('50.5', 'BACK')).toBe('50.');
    expect(applyMoneyKey('', 'BACK')).toBe('');
  });

  it('normalizes money strings cleanly without floating point', () => {
    expect(toApiMoneyString('')).toBe('0.00');
    expect(toApiMoneyString('0.')).toBe('0.00');
    expect(toApiMoneyString('65')).toBe('65.00');
    expect(toApiMoneyString('65.5')).toBe('65.50');
    expect(isPositiveMoneyInput('0')).toBe(false);
    expect(isPositiveMoneyInput('0.00')).toBe(false);
    expect(isPositiveMoneyInput('0.5')).toBe(true);
    expect(moneyStringToEditableInput('0.00')).toBe('');
    expect(moneyStringToEditableInput('50.00')).toBe('50');
    expect(moneyStringToEditableInput('50.50')).toBe('50.5');
    expect(moneyStringToEditableInput('50.25')).toBe('50.25');
  });
});

describe('entry form validity, diff, draft pruning & idempotency', () => {
  it('validates required services, payment method, and positive amount', () => {
    expect(isEntryFormValid({ serviceIds: [], paymentMethod: 'CASH', amount: '50' })).toBe(false);
    expect(isEntryFormValid({ serviceIds: [1], paymentMethod: null, amount: '50' })).toBe(false);
    expect(isEntryFormValid({ serviceIds: [1], paymentMethod: 'CASH', amount: '0' })).toBe(false);
    expect(isEntryFormValid({ serviceIds: [1], paymentMethod: 'CARD', amount: '45.5' })).toBe(true);
  });

  it('computes pure edit diff and rejects no-op edits', () => {
    const original = {
      services: [{ id: 1, name: 'Haircut' }, { id: 2, name: 'Beard Trim' }],
      paymentMethod: 'CASH' as const,
      amount: '50.00',
      tip: '0.00',
    };

    expect(
      computeEntryPatchDiff(original, {
        serviceIds: [1, 2],
        paymentMethod: 'CASH',
        amount: '50',
        tip: '',
      }),
    ).toEqual({ hasChanges: false, patch: {} });

    expect(
      computeEntryPatchDiff(original, {
        serviceIds: [1, 2],
        paymentMethod: 'CARD',
        amount: '55',
        tip: '0',
      }),
    ).toEqual({
      hasChanges: true,
      patch: { paymentMethod: 'CARD', amount: '55.00' },
    });

    expect(
      computeEntryPatchDiff(original, {
        serviceIds: [1],
        paymentMethod: 'CASH',
        amount: '50.00',
        tip: '5.5',
      }),
    ).toEqual({
      hasChanges: true,
      patch: { serviceIds: [1], tip: '5.50' },
    });
  });

  it('prunes deleted or archived services from restored draft and reports count', () => {
    const draft = {
      serviceIds: [1, 2, 3],
      paymentMethod: 'CASH' as const,
      amount: '80',
      tip: '10',
      idempotencyKey: '11111111-1111-4111-8111-111111111111',
    };

    const pruned = pruneDraftServices(draft, new Set([1, 3]));
    expect(pruned.removedCount).toBe(1);
    expect(pruned.draft.serviceIds).toEqual([1, 3]);
    expect(pruned.draft.amount).toBe('80');

    const intact = pruneDraftServices(draft, new Set([1, 2, 3]));
    expect(intact.removedCount).toBe(0);
    expect(intact.draft.serviceIds).toEqual([1, 2, 3]);
  });

  it('reuses idempotency key on error/retry and regenerates after success or reset', () => {
    const gen = vi.fn(() => '22222222-2222-4222-8222-222222222222');
    const initial = '11111111-1111-4111-8111-111111111111';

    expect(nextIdempotencyKeyAfterOutcome(initial, 'error', gen)).toBe(initial);
    expect(gen).not.toHaveBeenCalled();

    expect(nextIdempotencyKeyAfterOutcome(initial, 'success', gen)).toBe(
      '22222222-2222-4222-8222-222222222222',
    );
    expect(nextIdempotencyKeyAfterOutcome(initial, 'reset', gen)).toBe(
      '22222222-2222-4222-8222-222222222222',
    );
  });
});

describe('Dubai date navigation helpers', () => {
  it('handles month, leap-year, and year boundaries purely in calendar arithmetic', () => {
    expect(shiftDateString('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDateString('2024-03-01', -1)).toBe('2024-02-29');
    expect(shiftDateString('2026-01-01', -1)).toBe('2025-12-31');
    expect(shiftDateString('2025-12-31', 1)).toBe('2026-01-01');
  });

  it('prevents stepping past todayDubai and formats labels cleanly', () => {
    const today = '2026-12-08';
    expect(canGoNextDubaiDate(today, today)).toBe(false);
    expect(stepDubaiDate(today, 1, today)).toBe(today);
    expect(stepDubaiDate(today, -1, today)).toBe('2026-12-07');
    expect(canGoNextDubaiDate('2026-12-07', today)).toBe(true);
    expect(stepDubaiDate('2026-12-07', 1, today)).toBe(today);

    expect(formatDubaiDateLabel('2026-12-08', today)).toBe('Today · 08 Dec');
    expect(formatDubaiDateLabel('2026-12-07', today)).toBe('Yesterday · 07 Dec');
    expect(formatDubaiDateLabel('2026-12-05', today)).toBe('05 Dec 2026');
  });
});

describe('services management domain helpers', () => {
  const activeServices = [
    { id: 1, name: 'Haircut' },
    { id: 2, name: 'Beard Trim' },
  ];

  it('validates service names (empty, whitespace, 40 vs 41 chars, active duplicates, archived names allowed)', () => {
    expect(validateServiceName('', activeServices).valid).toBe(false);
    expect(validateServiceName('   ', activeServices).valid).toBe(false);

    const exact40 = 'A'.repeat(40);
    const exact41 = 'A'.repeat(41);
    expect(validateServiceName(exact40, activeServices)).toEqual({
      valid: true,
      trimmed: exact40,
      error: null,
    });
    expect(validateServiceName(exact41, activeServices).valid).toBe(false);

    // Case-insensitive duplicate against active services rejected
    expect(validateServiceName('  haircut ', activeServices).valid).toBe(false);
    // Editing own service keeping same name allowed
    expect(validateServiceName('Haircut', activeServices, 1).valid).toBe(true);
    // Name matching an archived service (not in activeServices) is allowed
    expect(validateServiceName('Old Archived Cut', activeServices).valid).toBe(true);
  });

  it('moves service IDs up and down and respects list boundaries', () => {
    const ids = [10, 20, 30];
    expect(moveServiceId(ids, 10, 'up')).toEqual([10, 20, 30]);
    expect(moveServiceId(ids, 30, 'down')).toEqual([10, 20, 30]);
    expect(moveServiceId(ids, 20, 'up')).toEqual([20, 10, 30]);
    expect(moveServiceId(ids, 20, 'down')).toEqual([10, 30, 20]);
    expect(ids).toEqual([10, 20, 30]);
  });

  it('computes service edit diff and detects no-op edits', () => {
    const original = { name: 'Haircut', icon: 'scissors' };
    expect(computeServicePatchDiff(original, { name: '  Haircut ', icon: 'scissors' })).toEqual({
      hasChanges: false,
      patch: {},
    });
    expect(computeServicePatchDiff(original, { name: 'Classic Cut', icon: 'scissors' })).toEqual({
      hasChanges: true,
      patch: { name: 'Classic Cut' },
    });
    expect(computeServicePatchDiff(original, { name: 'Haircut', icon: 'beard' })).toEqual({
      hasChanges: true,
      patch: { icon: 'beard' },
    });
  });

  it('prunes a newly archived service from a half-filled draft cleanly', () => {
    const draft = {
      serviceIds: [1, 2],
      paymentMethod: 'CARD' as const,
      amount: '75',
      tip: '10',
      idempotencyKey: '33333333-3333-4333-8333-333333333333',
    };
    const afterArchive = pruneDraftServices(draft, new Set([1]));
    expect(afterArchive.removedCount).toBe(1);
    expect(afterArchive.draft).toEqual({
      ...draft,
      serviceIds: [1],
    });
  });
});

describe('Phase 6 admin pure helpers', () => {
  it('computes audit before/after diffs across multiple edits, services, amount-only, and void', () => {
    const currentEntry = {
      services: [
        { id: 1, name: 'Haircut' },
        { id: 2, name: 'Beard Trim' },
      ],
      paymentMethod: 'CARD' as const,
      amount: '75.00',
      tip: '10.00',
      isVoided: true,
    };

    // Audits newest-first: [2: void, 1: amount+method edit, 0: services edit]
    const audits = [
      {
        id: 3,
        entryId: '11111111-1111-4111-8111-111111111111',
        changedAt: '2026-12-08T10:15:00.000Z',
        changedDubaiTime: '2:15 PM',
        changedBy: 1,
        changedByName: 'Barber 1',
        previous: {
          services: [
            { id: 1, name: 'Haircut' },
            { id: 2, name: 'Beard Trim' },
          ],
          payment_method: 'CARD' as const,
          amount: '75.00',
          tip: '10.00',
          is_voided: false,
        },
      },
      {
        id: 2,
        entryId: '11111111-1111-4111-8111-111111111111',
        changedAt: '2026-12-08T10:10:00.000Z',
        changedDubaiTime: '2:10 PM',
        changedBy: 1,
        changedByName: 'Barber 1',
        previous: {
          services: [
            { id: 1, name: 'Haircut' },
            { id: 2, name: 'Beard Trim' },
          ],
          payment_method: 'CARD' as const,
          amount: '60.00',
          tip: '10.00',
        },
      },
      {
        id: 1,
        entryId: '11111111-1111-4111-8111-111111111111',
        changedAt: '2026-12-08T10:05:00.000Z',
        changedDubaiTime: '2:05 PM',
        changedBy: 1,
        changedByName: 'Barber 1',
        previous: {
          services: [{ id: 1, name: 'Haircut' }],
          payment_method: 'CASH' as const,
          amount: '60.00',
          tip: '10.00',
        },
      },
    ];

    const timeline = computeAuditTimeline(currentEntry, audits);
    expect(timeline).toHaveLength(3);

    expect(timeline[0]!.diffs).toEqual([
      { field: 'Status', before: 'Active', after: 'Voided' },
    ]);
    expect(timeline[1]!.diffs).toEqual([
      { field: 'Amount', before: 'AED 60.00', after: 'AED 75.00' },
    ]);
    expect(timeline[2]!.diffs).toEqual([
      { field: 'Services', before: 'Haircut', after: 'Haircut, Beard Trim' },
      { field: 'Payment Method', before: 'CASH', after: 'CARD' },
    ]);
  });

  it('maps ledger filters and presets to query params including Dubai local times', () => {
    const preset7 = getLedgerPresetRange('last7', '2026-12-08');
    expect(preset7).toEqual({ fromDate: '2026-12-02', toDate: '2026-12-08' });

    const params = buildLedgerQueryParams(
      {
        fromDate: '2026-12-02',
        toDate: '2026-12-08',
        fromTime: '09:30',
        toTime: '22:15',
        barberId: 2,
        paymentMethod: 'CARD',
        includeVoided: false,
      },
      'cursor-abc',
      50,
    );

    expect(params.get('from')).toBe('2026-12-02T09:30');
    expect(params.get('to')).toBe('2026-12-08T22:15');
    expect(params.get('barberId')).toBe('2');
    expect(params.get('paymentMethod')).toBe('CARD');
    expect(params.get('includeVoided')).toBe('false');
    expect(params.get('cursor')).toBe('cursor-abc');

    let digits = '';
    for (const k of ['1', '4', '3', '0'] as const) {
      digits = applyTimeDigitKey(digits, k);
    }
    expect(formatDigitsToHHmm(digits)).toBe('14:30');
    expect(applyTimeDigitKey('', '3')).toBe('');
  });

  it('builds calendar grids across month/leap-year boundaries and blocks dates past todayDubai', () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(stepMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(stepMonth(2025, 12, 1)).toEqual({ year: 2026, month: 1 });
    expect(canGoNextMonth(2026, 12, '2026-12-08')).toBe(false);
    expect(canGoNextMonth(2026, 11, '2026-12-08')).toBe(true);

    const cells = buildCalendarCells(2026, 12, '2026-12-08');
    const dec8 = cells.find((c) => c.date === '2026-12-08');
    const dec9 = cells.find((c) => c.date === '2026-12-09');
    expect(dec8?.disabled).toBe(false);
    expect(dec9?.disabled).toBe(true);
  });

  it('formats AED money strings with thousands separators without float math', () => {
    expect(formatAedAmount('0')).toBe('0.00');
    expect(formatAedAmount('1250.5')).toBe('1,250.50');
    expect(formatAedAmount('1000000')).toBe('1,000,000.00');
    expect(formatAedWithCurrency('99999999.99')).toBe('AED 99,999,999.99');
  });

  it('validates barber and credential forms and suggests next free counter', () => {
    expect(suggestNextFreeCounter([{ counterNo: 1 }, { counterNo: 2 }, { counterNo: 4 }])).toBe(3);
    expect(validateBarberName('   ').valid).toBe(false);
    expect(validateBarberName('A'.repeat(41)).valid).toBe(false);
    expect(validateBarberName('  Barber 5 ').valid).toBe(true);

    const used = new Set([1, 2, 3, 4]);
    expect(validateCounterNo('3', used).valid).toBe(false);
    expect(validateCounterNo('100', used).valid).toBe(false);
    expect(validateCounterNo('5', used)).toEqual({ valid: true, value: 5, error: null });

    expect(
      validateStaffPinChange({ currentPassword: 'pw', newPin: '123', confirmPin: '123' }).valid,
    ).toBe(false);
    expect(
      validateStaffPinChange({ currentPassword: 'pw', newPin: '2468', confirmPin: '2469' }).valid,
    ).toBe(false);
    expect(
      validateStaffPinChange({ currentPassword: 'pw', newPin: '246856', confirmPin: '246856' }).valid,
    ).toBe(true);

    expect(
      validateAdminPasswordChange({
        currentPassword: 'oldpassword1',
        newPassword: 'short',
        confirmPassword: 'short',
      }).valid,
    ).toBe(false);
    expect(
      validateAdminPasswordChange({
        currentPassword: 'samepassword1',
        newPassword: 'samepassword1',
        confirmPassword: 'samepassword1',
      }).valid,
    ).toBe(false);
    expect(
      validateAdminPasswordChange({
        currentPassword: 'oldpassword1',
        newPassword: 'newstrongpassword1',
        confirmPassword: 'newstrongpassword1',
      }).valid,
    ).toBe(true);
  });

  it('maps API and unknown errors via central toUserErrorMessage safely', () => {
    expect(isConnectivityError(new ApiClientError({ kind: 'network', message: 'raw' }))).toBe(
      true,
    );
    expect(isConnectivityError(new ApiClientError({ kind: 'timeout', message: 'raw' }))).toBe(
      true,
    );
    expect(isConnectivityError(new ApiClientError({ kind: 'server', message: 'raw' }))).toBe(
      false,
    );

    expect(
      toUserErrorMessage(new ApiClientError({ kind: 'network', message: 'http://10.0.0.1' })),
    ).toBe('Cannot reach the shop server. Check your Wi-Fi connection and retry.');
    expect(
      toUserErrorMessage(new ApiClientError({ kind: 'timeout', message: 'AbortError' })),
    ).toBe('Request timed out. Check your Wi-Fi connection and retry.');
    expect(
      toUserErrorMessage(
        new ApiClientError({ kind: 'rate_limited', retryAfterSeconds: 61, message: '429' }),
      ),
    ).toBe('Too many attempts, try again in 2 minutes');
    expect(
      toUserErrorMessage(
        new ApiClientError({ kind: 'server', status: 500, message: 'SQL stack trace' }),
      ),
    ).toBe('Server error. Please try again in a moment.');
    expect(
      toUserErrorMessage(
        new ApiClientError({ kind: 'conflict', status: 409, message: 'Keep at least one active service' }),
      ),
    ).toBe('Keep at least one active service');

    const rawErr = new Error('ECONNREFUSED http://127.0.0.1:3001 at Object.<anonymous>');
    expect(toUserErrorMessage(rawErr, 'Could not load entries.')).toBe('Could not load entries.');
  });

  it('computes phone/tablet responsive layout breakpoints and font scaling caps', () => {
    // Phone portrait
    expect(computeLayoutInfo(390, 844)).toEqual({
      width: 390,
      height: 844,
      isTablet: false,
      isLandscape: false,
      isShortHeight: false,
      columns: 2,
      touchTarget: 48,
      contentMaxWidth: 520,
    });
    // Phone landscape (short height)
    expect(computeLayoutInfo(844, 390)).toEqual({
      width: 844,
      height: 390,
      isTablet: true,
      isLandscape: true,
      isShortHeight: true,
      columns: 4,
      touchTarget: 56,
      contentMaxWidth: 920,
    });
    // Narrow phone landscape (< 600 wide, < 500 tall)
    expect(computeLayoutInfo(568, 320)).toEqual({
      width: 568,
      height: 320,
      isTablet: false,
      isLandscape: true,
      isShortHeight: true,
      columns: 3,
      touchTarget: 48,
      contentMaxWidth: 520,
    });
    // Tablet portrait
    expect(computeLayoutInfo(768, 1024)).toEqual({
      width: 768,
      height: 1024,
      isTablet: true,
      isLandscape: false,
      isShortHeight: false,
      columns: 3,
      touchTarget: 56,
      contentMaxWidth: 720,
    });
    // Tablet landscape
    expect(computeLayoutInfo(1024, 768)).toEqual({
      width: 1024,
      height: 768,
      isTablet: true,
      isLandscape: true,
      isShortHeight: false,
      columns: 4,
      touchTarget: 56,
      contentMaxWidth: 920,
    });

    // Dense vs body font scaling caps
    expect(getMaxFontSizeMultiplier('numeralLarge')).toBe(1.3);
    expect(getMaxFontSizeMultiplier('label')).toBe(1.3);
    expect(getMaxFontSizeMultiplier('body', true)).toBe(1.3);
    expect(getMaxFontSizeMultiplier('body')).toBe(1.6);
    expect(getMaxFontSizeMultiplier('title')).toBe(1.4);
  });

  it('enforces HTTPS and non-private hosts in preview and production release guard', () => {
    expect(validateReleaseApiUrl('https://philsalon-api.vercel.app', 'preview')).toEqual({
      ok: true,
      strict: true,
      normalizedUrl: 'https://philsalon-api.vercel.app',
    });
    expect(validateReleaseApiUrl('https://api.philsalon.ae/v1', 'production')).toEqual({
      ok: true,
      strict: true,
      normalizedUrl: 'https://api.philsalon.ae',
    });

    for (const bad of [
      '',
      'http://philsalon-api.vercel.app',
      'https://localhost:3001',
      'https://127.0.0.1:3001',
      'https://10.0.2.2:3001',
      'https://10.0.0.5',
      'https://192.168.1.38',
      'https://172.16.5.10',
      'https://philsalon-mac.local',
      'https://[::1]:3001',
    ]) {
      expect(() => validateReleaseApiUrl(bad, 'preview')).toThrow();
      expect(() => validateReleaseApiUrl(bad, 'production')).toThrow();
    }

    // Development allows localhost and LAN URLs cleanly
    expect(validateReleaseApiUrl('http://localhost:3001', 'development').ok).toBe(true);
    expect(validateReleaseApiUrl('http://192.168.1.38:3001', 'development').ok).toBe(true);
    expect(validateReleaseApiUrl('http://10.0.2.2:3001', 'development').ok).toBe(true);
  });

  it('adds decimal money strings accurately without JS floats and parses remembered credentials', () => {
    expect(addMoneyStrings('0.10', '0.20', '100.05')).toBe('100.35');
    expect(addMoneyStrings()).toBe('0.00');
    expect(
      computeBarberCollectedTotal({
        cash: '125.50',
        card: '80.00',
        cashTips: '10.00',
        cardTips: '5.25',
      }),
    ).toBe('220.75');

    expect(parseRememberedStaffPin(null)).toBeNull();
    expect(parseRememberedStaffPin('{bad')).toBeNull();
    expect(parseRememberedStaffPin(JSON.stringify({ pin: '12' }))).toBeNull();
    expect(parseRememberedStaffPin(JSON.stringify({ pin: '2468' }))).toBe('2468');

    expect(parseRememberedAdminCred(null)).toBeNull();
    expect(parseRememberedAdminCred(JSON.stringify({ email: '', password: 'x' }))).toBeNull();
    expect(
      parseRememberedAdminCred(JSON.stringify({ email: 'admin@philsalon.ae', password: 'secret' })),
    ).toEqual({ email: 'admin@philsalon.ae', password: 'secret' });
  });
});
