import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { and, eq, inArray, like, or, sql } from 'drizzle-orm';
import { app } from '../app';
import * as dbClient from '../db/client';
import { getDb } from '../db/client';
import { admins, authAttempts, barbers, entries, entryAudit, services, settings } from '../db/schema';
import { signAdminToken, signBarberToken, signStaffToken } from '../lib/auth';
import {
  ADMIN_TOKEN_VERSION_KEY,
  STAFF_TOKEN_VERSION_KEY,
  getTokenVersions,
} from '../lib/tokenVersion';

const TEST_COUNTER_1 = 9001;
const TEST_COUNTER_2 = 9002;
const TEST_COUNTER_3 = 9003;
const TEST_IDEM_PREFIX = 'test-philsalon-';
const TEST_ADMIN_EMAIL = `test-admin-${crypto.randomUUID()}@philsalon.test`;
const TEST_ADMIN_PASSWORD = 'TestAdminPassword123!';
const TEST_RATE_IP_BLOCK = '198.51.100.77';
const TEST_RATE_IP_RESET = '198.51.100.78';

let barber1Id = 0;
let barber2Id = 0;
let barber3Id = 0;
let service1Id = 0;
let service2Id = 0;
let adminToken = '';
let staffToken = '';
let barber1Token = '';
let barber2Token = '';

let origStaffPinHash: string | null = null;
let origStaffTokenVersion: string | null = null;
let origAdminTokenVersion: string | null = null;

const createdEntryIds: string[] = [];

async function jsonRequest(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
) {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.token) {
    headers.authorization = `Bearer ${options.token}`;
  }
  let bodyStr: string | undefined;
  if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
    bodyStr = JSON.stringify(options.body);
  }
  const res = await app.request(path, {
    method: options.method ?? 'GET',
    headers,
    body: bodyStr,
  });
  const data = (await res.json()) as Record<string, unknown>;
  return { status: res.status, headers: res.headers, data };
}

beforeAll(async () => {
  const db = getDb();

  // Snapshot original settings so credential tests always restore them in afterAll
  const origSettings = await db
    .select()
    .from(settings)
    .where(
      inArray(settings.key, [
        'staff_pin_hash',
        STAFF_TOKEN_VERSION_KEY,
        ADMIN_TOKEN_VERSION_KEY,
      ]),
    );
  const origMap = new Map(origSettings.map((s) => [s.key, s.value]));
  origStaffPinHash = origMap.get('staff_pin_hash') ?? null;
  origStaffTokenVersion = origMap.get(STAFF_TOKEN_VERSION_KEY) ?? null;
  origAdminTokenVersion = origMap.get(ADMIN_TOKEN_VERSION_KEY) ?? null;

  // Ensure any stale test records from an aborted previous run are removed first
  await cleanupTestData();

  const [b1] = await db
    .insert(barbers)
    .values({ name: 'Test Barber 9001', counterNo: TEST_COUNTER_1, isActive: true })
    .returning();
  const [b2] = await db
    .insert(barbers)
    .values({ name: 'Test Barber 9002', counterNo: TEST_COUNTER_2, isActive: true })
    .returning();
  const [b3] = await db
    .insert(barbers)
    .values({ name: 'Test Barber 9003 Inactive', counterNo: TEST_COUNTER_3, isActive: false })
    .returning();

  barber1Id = b1!.id;
  barber2Id = b2!.id;
  barber3Id = b3!.id;

  const [s1] = await db
    .insert(services)
    .values({ name: 'TestSvc-Cut', icon: 'scissors', sortOrder: 901, isActive: true })
    .returning();
  const [s2] = await db
    .insert(services)
    .values({ name: 'TestSvc-Rename', icon: 'beard', sortOrder: 902, isActive: true })
    .returning();

  service1Id = s1!.id;
  service2Id = s2!.id;

  const passwordHash = await bcrypt.hash(TEST_ADMIN_PASSWORD, 10);
  const [testAdmin] = await db
    .insert(admins)
    .values({ email: TEST_ADMIN_EMAIL, passwordHash })
    .returning();

  const { staffTokenVersion, adminTokenVersion } = await getTokenVersions();
  adminToken = await signAdminToken(testAdmin!.id, testAdmin!.email, adminTokenVersion);
  staffToken = await signStaffToken(staffTokenVersion);
  barber1Token = await signBarberToken(barber1Id, staffTokenVersion);
  barber2Token = await signBarberToken(barber2Id, staffTokenVersion);
});

async function cleanupTestData() {
  const db = getDb();
  const testBarberRows = await db
    .select({ id: barbers.id })
    .from(barbers)
    .where(inArray(barbers.counterNo, [TEST_COUNTER_1, TEST_COUNTER_2, TEST_COUNTER_3]));
  const testBarberIds = testBarberRows.map((b) => b.id);

  const entryConditions = [like(entries.idempotencyKey, `${TEST_IDEM_PREFIX}%`)];
  if (testBarberIds.length > 0) {
    entryConditions.push(inArray(entries.barberId, testBarberIds));
  }
  if (createdEntryIds.length > 0) {
    entryConditions.push(inArray(entries.id, createdEntryIds));
  }

  const entryRows = await db
    .select({ id: entries.id })
    .from(entries)
    .where(or(...entryConditions));
  const entryIdsToDelete = entryRows.map((e) => e.id);

  if (entryIdsToDelete.length > 0) {
    await db.delete(entryAudit).where(inArray(entryAudit.entryId, entryIdsToDelete));
    await db.delete(entries).where(inArray(entries.id, entryIdsToDelete));
  }

  await db
    .delete(barbers)
    .where(inArray(barbers.counterNo, [TEST_COUNTER_1, TEST_COUNTER_2, TEST_COUNTER_3, 98]));
  await db
    .delete(services)
    .where(or(like(services.name, 'TestSvc-%')));
  await db.delete(admins).where(like(admins.email, 'test-admin-%'));
  await db
    .delete(authAttempts)
    .where(
      or(
        like(authAttempts.key, `${TEST_RATE_IP_BLOCK}:%`),
        like(authAttempts.key, `${TEST_RATE_IP_RESET}:%`),
      ),
    );
}

afterAll(async () => {
  const db = getDb();
  try {
    await cleanupTestData();
  } finally {
    if (origStaffPinHash !== null) {
      await db
        .insert(settings)
        .values({ key: 'staff_pin_hash', value: origStaffPinHash })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: origStaffPinHash },
        });
    }
    if (origStaffTokenVersion !== null) {
      await db
        .insert(settings)
        .values({ key: STAFF_TOKEN_VERSION_KEY, value: origStaffTokenVersion })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: origStaffTokenVersion },
        });
    } else {
      await db.delete(settings).where(eq(settings.key, STAFF_TOKEN_VERSION_KEY));
    }
    if (origAdminTokenVersion !== null) {
      await db
        .insert(settings)
        .values({ key: ADMIN_TOKEN_VERSION_KEY, value: origAdminTokenVersion })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: origAdminTokenVersion },
        });
    } else {
      await db.delete(settings).where(eq(settings.key, ADMIN_TOKEN_VERSION_KEY));
    }
  }
});

describe('Philsalon API integration (Neon)', () => {
  it('enforces role guards across staff, barber, and admin routes', async () => {
    const unauth = await jsonRequest('/entries');
    expect(unauth.status).toBe(401);

    const staffOnEntries = await jsonRequest('/entries', { token: staffToken });
    expect(staffOnEntries.status).toBe(403);

    const adminOnEntries = await jsonRequest('/entries', { token: adminToken });
    expect(adminOnEntries.status).toBe(403);

    const adminOnBarbers = await jsonRequest('/barbers', { token: adminToken });
    expect(adminOnBarbers.status).toBe(403);

    const barberOnAdminSummary = await jsonRequest('/admin/summary?date=2020-03-10', {
      token: barber1Token,
    });
    expect(barberOnAdminSummary.status).toBe(403);

    const barberOnAdminBarbers = await jsonRequest('/admin/barbers', {
      token: barber1Token,
    });
    expect(barberOnAdminBarbers.status).toBe(403);
  });

  it('handles midnight Dubai boundary, cash/card/tips summary totals, void exclusion, and zero rows', async () => {
    const db = getDb();

    // 2020-03-10 Dubai: [2020-03-09T20:00:00Z, 2020-03-10T20:00:00Z)
    await db.insert(entries).values([
      {
        barberId: barber1Id,
        counterNo: TEST_COUNTER_1,
        services: [{ id: service1Id, name: 'TestSvc-Cut' }],
        paymentMethod: 'CASH',
        amount: '50.00',
        tip: '10.00',
        createdAt: new Date('2020-03-10T10:00:00.000Z'), // 14:00 Dubai 2020-03-10
        idempotencyKey: `${TEST_IDEM_PREFIX}sum-1`,
      },
      {
        barberId: barber1Id,
        counterNo: TEST_COUNTER_1,
        services: [{ id: service1Id, name: 'TestSvc-Cut' }],
        paymentMethod: 'CARD',
        amount: '75.50',
        tip: '5.25',
        createdAt: new Date('2020-03-10T19:59:59.000Z'), // 23:59:59 Dubai 2020-03-10
        idempotencyKey: `${TEST_IDEM_PREFIX}sum-2`,
      },
      {
        // Voided entry on 2020-03-10 must NOT count in totals
        barberId: barber1Id,
        counterNo: TEST_COUNTER_1,
        services: [{ id: service1Id, name: 'TestSvc-Cut' }],
        paymentMethod: 'CASH',
        amount: '200.00',
        tip: '50.00',
        isVoided: true,
        voidedAt: new Date('2020-03-10T12:00:00.000Z'),
        voidedBy: barber1Id,
        createdAt: new Date('2020-03-10T11:00:00.000Z'),
        idempotencyKey: `${TEST_IDEM_PREFIX}sum-void`,
      },
      {
        // Inactive barber with an entry on 2020-03-10 must appear in perBarber
        barberId: barber3Id,
        counterNo: TEST_COUNTER_3,
        services: [{ id: service1Id, name: 'TestSvc-Cut' }],
        paymentMethod: 'CASH',
        amount: '30.00',
        tip: '0.00',
        createdAt: new Date('2020-03-10T15:00:00.000Z'),
        idempotencyKey: `${TEST_IDEM_PREFIX}sum-inactive`,
      },
      {
        // Exactly 00:00:00 Dubai on 2020-03-11 -> belongs to 2020-03-11, not 2020-03-10
        barberId: barber2Id,
        counterNo: TEST_COUNTER_2,
        services: [{ id: service1Id, name: 'TestSvc-Cut' }],
        paymentMethod: 'CARD',
        amount: '40.00',
        tip: '4.00',
        createdAt: new Date('2020-03-10T20:00:00.000Z'),
        idempotencyKey: `${TEST_IDEM_PREFIX}sum-nextday`,
      },
    ]);

    const resDay1 = await jsonRequest('/admin/summary?date=2020-03-10', { token: adminToken });
    expect(resDay1.status).toBe(200);
    expect(resDay1.data.date).toBe('2020-03-10');
    expect(resDay1.data.todayDubai).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(typeof resDay1.data.updatedDubaiTime).toBe('string');
    expect(resDay1.data.voidedCount).toBe(1);
    expect(resDay1.data.totals).toEqual({
      cash: '80.00',
      card: '75.50',
      cashCollected: '90.00',
      cardCollected: '80.75',
      grandTotal: '170.75',
      cashTips: '10.00',
      cardTips: '5.25',
      totalTips: '15.25',
      customerCount: 3,
    });

    const perBarber = resDay1.data.perBarber as Array<Record<string, unknown>>;
    const rowB1 = perBarber.find((b) => b.barberId === barber1Id);
    const rowB2 = perBarber.find((b) => b.barberId === barber2Id);
    const rowB3 = perBarber.find((b) => b.barberId === barber3Id);

    expect(rowB1).toMatchObject({
      customers: 2,
      cash: '50.00',
      card: '75.50',
      cashTips: '10.00',
      cardTips: '5.25',
    });
    expect(rowB2).toMatchObject({
      customers: 0,
      cash: '0.00',
      card: '0.00',
      cashTips: '0.00',
      cardTips: '0.00',
    });
    expect(rowB3).toMatchObject({
      customers: 1,
      cash: '30.00',
      card: '0.00',
    });

    const resDay2 = await jsonRequest('/admin/summary?date=2020-03-11', { token: adminToken });
    expect(resDay2.status).toBe(200);
    expect(resDay2.data.totals).toEqual({
      cash: '0.00',
      card: '40.00',
      cashCollected: '0.00',
      cardCollected: '44.00',
      grandTotal: '44.00',
      cashTips: '0.00',
      cardTips: '4.00',
      totalTips: '4.00',
      customerCount: 1,
    });

    const badDate = await jsonRequest('/admin/summary?date=2026-02-31', { token: adminToken });
    expect(badDate.status).toBe(400);
  });

  it('supports idempotent POST /entries, edit + audit trail, ownership checks, and voiding', async () => {
    const idempotencyKey = crypto.randomUUID();

    const first = await jsonRequest('/entries', {
      method: 'POST',
      token: barber1Token,
      body: {
        serviceIds: [service1Id, service2Id],
        paymentMethod: 'CASH',
        amount: '60',
        tip: '5.5',
        idempotencyKey,
      },
    });
    expect(first.status).toBe(201);
    const entryId = first.data.id as string;
    createdEntryIds.push(entryId);
    expect(first.data.amount).toBe('60.00');
    expect(first.data.tip).toBe('5.50');
    expect(typeof first.data.dubaiTime).toBe('string');

    // Repeat with same idempotencyKey -> 200, same entry, still 1 DB row
    const second = await jsonRequest('/entries', {
      method: 'POST',
      token: barber1Token,
      body: {
        serviceIds: [service1Id, service2Id],
        paymentMethod: 'CASH',
        amount: '60',
        tip: '5.5',
        idempotencyKey,
      },
    });
    expect(second.status).toBe(200);
    expect(second.data.id).toBe(entryId);

    const db = getDb();
    const [countRow] = await db
      .select({ rowCount: sql<number>`count(*)::int` })
      .from(entries)
      .where(eq(entries.idempotencyKey, idempotencyKey));
    expect(countRow?.rowCount).toBe(1);

    // Barber 2 cannot edit or void Barber 1's entry
    const otherEdit = await jsonRequest(`/entries/${entryId}`, {
      method: 'PATCH',
      token: barber2Token,
      body: { amount: '99.00' },
    });
    expect(otherEdit.status).toBe(403);

    const otherVoid = await jsonRequest(`/entries/${entryId}/void`, {
      method: 'POST',
      token: barber2Token,
    });
    expect(otherVoid.status).toBe(403);

    // No-op edit rejected with 400
    const noopEdit = await jsonRequest(`/entries/${entryId}`, {
      method: 'PATCH',
      token: barber1Token,
      body: { amount: '60.00', tip: '5.50' },
    });
    expect(noopEdit.status).toBe(400);

    // Service rename + archive does not alter past entry snapshots
    const renamed = await jsonRequest(`/services/${service2Id}`, {
      method: 'PATCH',
      token: staffToken,
      body: { name: 'TestSvc-Renamed' },
    });
    expect(renamed.status).toBe(200);

    const archived = await jsonRequest(`/services/${service2Id}`, {
      method: 'DELETE',
      token: staffToken,
    });
    expect(archived.status).toBe(200);

    // Edit entry amount while keeping archived service2Id -> preserves old snapshot "TestSvc-Rename"
    const edited = await jsonRequest(`/entries/${entryId}`, {
      method: 'PATCH',
      token: barber1Token,
      body: { serviceIds: [service1Id, service2Id], amount: '70.00', paymentMethod: 'CARD' },
    });
    expect(edited.status).toBe(200);
    expect(edited.data.editCount).toBe(1);
    expect(edited.data.editedAt).toBeTruthy();
    expect(typeof edited.data.editedDubaiTime).toBe('string');
    expect(edited.data.services).toEqual([
      { id: service1Id, name: 'TestSvc-Cut' },
      { id: service2Id, name: 'TestSvc-Rename' },
    ]);

    // GET /entries returns date, todayDubai, and items with editedDubaiTime
    const myTodayEntries = await jsonRequest('/entries', { token: barber1Token });
    expect(myTodayEntries.status).toBe(200);
    expect(myTodayEntries.data.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(myTodayEntries.data.todayDubai).toBe(myTodayEntries.data.date);
    const listedEdited = (myTodayEntries.data.items as Array<Record<string, unknown>>).find(
      (i) => i.id === entryId,
    );
    expect(listedEdited).toBeTruthy();
    expect(typeof listedEdited?.editedDubaiTime).toBe('string');

    // Audit history visible to admin with resolved barber name
    const auditRes = await jsonRequest(`/admin/entries/${entryId}/audit`, { token: adminToken });
    expect(auditRes.status).toBe(200);
    const audits = auditRes.data.audits as Array<Record<string, unknown>>;
    expect(audits.length).toBe(1);
    expect(audits[0]!.changedByName).toBe('Test Barber 9001');
    expect(audits[0]!.previous).toMatchObject({
      payment_method: 'CASH',
      amount: '60.00',
      tip: '5.50',
      edit_count: 0,
    });

    // Void entry -> sets isVoided, creates audit row, blocks subsequent edit (409), idempotent repeat
    const voidRes = await jsonRequest(`/entries/${entryId}/void`, {
      method: 'POST',
      token: barber1Token,
    });
    expect(voidRes.status).toBe(200);
    expect(voidRes.data.isVoided).toBe(true);

    const voidAgain = await jsonRequest(`/entries/${entryId}/void`, {
      method: 'POST',
      token: barber1Token,
    });
    expect(voidAgain.status).toBe(200);

    const editAfterVoid = await jsonRequest(`/entries/${entryId}`, {
      method: 'PATCH',
      token: barber1Token,
      body: { amount: '80.00' },
    });
    expect(editAfterVoid.status).toBe(409);

    const auditAfterVoid = await jsonRequest(`/admin/entries/${entryId}/audit`, {
      token: adminToken,
    });
    expect((auditAfterVoid.data.audits as unknown[]).length).toBe(2);
  });

  it('paginates and filters /admin/ledger using cursor pagination', async () => {
    const page1 = await jsonRequest(
      `/admin/ledger?from=2020-03-10&to=2020-03-11&limit=2`,
      { token: adminToken },
    );
    expect(page1.status).toBe(200);
    const items1 = page1.data.items as Array<Record<string, unknown>>;
    expect(items1.length).toBe(2);
    expect(typeof page1.data.nextCursor).toBe('string');

    const page2 = await jsonRequest(
      `/admin/ledger?from=2020-03-10&to=2020-03-11&limit=2&cursor=${encodeURIComponent(page1.data.nextCursor as string)}`,
      { token: adminToken },
    );
    expect(page2.status).toBe(200);
    const items2 = page2.data.items as Array<Record<string, unknown>>;
    expect(items2.length).toBe(2);

    const page3 = await jsonRequest(
      `/admin/ledger?from=2020-03-10&to=2020-03-11&limit=2&cursor=${encodeURIComponent(page2.data.nextCursor as string)}`,
      { token: adminToken },
    );
    expect(page3.status).toBe(200);
    const items3 = page3.data.items as Array<Record<string, unknown>>;
    expect(items3.length).toBe(1);
    expect(page3.data.nextCursor).toBeNull();

    const allIds = [...items1, ...items2, ...items3].map((i) => i.id);
    expect(new Set(allIds).size).toBe(5);

    const filtered = await jsonRequest(
      `/admin/ledger?from=2020-03-10&to=2020-03-11&barberId=${barber1Id}&paymentMethod=CASH&includeVoided=false`,
      { token: adminToken },
    );
    expect(filtered.status).toBe(200);
    const filteredItems = filtered.data.items as Array<Record<string, unknown>>;
    expect(filteredItems.length).toBe(1);
    expect(filteredItems[0]!.amount).toBe('50.00');
  });

  it('rate limits /auth/* after 5 failed attempts and resets on success', async () => {
    for (let i = 0; i < 5; i += 1) {
      const fail = await jsonRequest('/auth/staff', {
        method: 'POST',
        headers: { 'x-forwarded-for': TEST_RATE_IP_BLOCK },
        body: { pin: '000000' },
      });
      expect(fail.status).toBe(401);
    }

    const blocked = await jsonRequest('/auth/staff', {
      method: 'POST',
      headers: { 'x-forwarded-for': TEST_RATE_IP_BLOCK },
      body: { pin: '000000' },
    });
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);

    // Reset on success verified via /auth/admin with test admin
    for (let i = 0; i < 2; i += 1) {
      const failAdmin = await jsonRequest('/auth/admin', {
        method: 'POST',
        headers: { 'x-forwarded-for': TEST_RATE_IP_RESET },
        body: { email: TEST_ADMIN_EMAIL, password: 'wrong-password' },
      });
      expect(failAdmin.status).toBe(401);
    }

    const okAdmin = await jsonRequest('/auth/admin', {
      method: 'POST',
      headers: { 'x-forwarded-for': TEST_RATE_IP_RESET },
      body: { email: TEST_ADMIN_EMAIL, password: TEST_ADMIN_PASSWORD },
    });
    expect(okAdmin.status).toBe(200);

    const db = getDb();
    const remaining = await db
      .select()
      .from(authAttempts)
      .where(and(eq(authAttempts.key, `${TEST_RATE_IP_RESET}:auth:admin`)));
    expect(remaining.length).toBe(0);
  });

  it('rejects duplicate/inactive ids on POST /services/reorder and blocks archiving the last active service (409)', async () => {
    const createA = await jsonRequest('/services', {
      method: 'POST',
      token: staffToken,
      body: { name: 'TestSvc-OrderA', icon: 'scissors' },
    });
    expect(createA.status).toBe(201);
    const idA = createA.data.id as number;

    const createB = await jsonRequest('/services', {
      method: 'POST',
      token: staffToken,
      body: { name: 'TestSvc-OrderB', icon: 'beard' },
    });
    expect(createB.status).toBe(201);
    const idB = createB.data.id as number;

    // Duplicate ids rejected with 400
    const dupRes = await jsonRequest('/services/reorder', {
      method: 'POST',
      token: staffToken,
      body: { orderedIds: [idA, idA] },
    });
    expect(dupRes.status).toBe(400);

    // Archive B, then try reordering [idA, idB] -> 400 because B is inactive
    const archB = await jsonRequest(`/services/${idB}`, {
      method: 'DELETE',
      token: staffToken,
    });
    expect(archB.status).toBe(200);
    expect(archB.data.isActive).toBe(false);

    const inactiveReorder = await jsonRequest('/services/reorder', {
      method: 'POST',
      token: staffToken,
      body: { orderedIds: [idA, idB] },
    });
    expect(inactiveReorder.status).toBe(400);

    // Restore B -> succeeds and puts it at end; then valid reorder succeeds
    const restoreB = await jsonRequest(`/services/${idB}`, {
      method: 'PATCH',
      token: staffToken,
      body: { isActive: true },
    });
    expect(restoreB.status).toBe(200);
    expect(restoreB.data.isActive).toBe(true);

    const listActive = await jsonRequest('/services', { token: staffToken });
    const allActiveIds = (listActive.data.items as Array<{ id: number }>).map((s) => s.id);
    const swapped = [...allActiveIds];
    const idxA = swapped.indexOf(idA);
    const idxB = swapped.indexOf(idB);
    swapped[idxA] = idB;
    swapped[idxB] = idA;

    const validReorder = await jsonRequest('/services/reorder', {
      method: 'POST',
      token: staffToken,
      body: { orderedIds: swapped },
    });
    expect(validReorder.status).toBe(200);
    const reorderedIds = (validReorder.data.items as Array<{ id: number }>).map((s) => s.id);
    expect(reorderedIds.indexOf(idB)).toBeLessThan(reorderedIds.indexOf(idA));

    // Simulate last active service inside isolated tx spy without touching the 10 seeded services
    const spy = vi
      .spyOn(dbClient, 'withTransaction')
      .mockImplementationOnce(async (fn) => {
        const fakeTx = {
          select: () => ({
            from: () => ({
              where: () => ({
                for: async () => [
                  {
                    id: idA,
                    name: 'TestSvc-OrderA',
                    icon: 'scissors',
                    sortOrder: 1,
                    isActive: true,
                    createdAt: new Date(),
                  },
                ],
              }),
            }),
          }),
        };
        return fn(fakeTx as never);
      });

    try {
      const lastArchive = await jsonRequest(`/services/${idA}`, {
        method: 'DELETE',
        token: staffToken,
      });
      expect(lastArchive.status).toBe(409);
      expect((lastArchive.data.error as { code: string }).code).toBe('LAST_ACTIVE_SERVICE');
    } finally {
      spy.mockRestore();
    }
  });

  it('enforces cross-role service isolation, barber deactivation safety, and token version invalidation', async () => {
    // 1. Cross-role /admin/services vs /services
    const staffOnAdminSvc = await jsonRequest('/admin/services', { token: staffToken });
    expect(staffOnAdminSvc.status).toBe(403);
    const barberOnAdminSvc = await jsonRequest('/admin/services', { token: barber1Token });
    expect(barberOnAdminSvc.status).toBe(403);
    const adminOnStaffSvc = await jsonRequest('/services', { token: adminToken });
    expect(adminOnStaffSvc.status).toBe(403);
    const adminOnAdminSvc = await jsonRequest('/admin/services?includeArchived=true', {
      token: adminToken,
    });
    expect(adminOnAdminSvc.status).toBe(200);

    // 2. Barber creation counter limit (max 99) and deactivation immediately rejects barber token (401)
    const tooHighCounter = await jsonRequest('/admin/barbers', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Bad Counter', counterNo: 100 },
    });
    expect(tooHighCounter.status).toBe(400);

    const createdBarber = await jsonRequest('/admin/barbers', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Temp Counter 98', counterNo: 98 },
    });
    expect(createdBarber.status).toBe(201);
    const tempBarberId = createdBarber.data.id as number;

    const { staffTokenVersion } = await getTokenVersions();
    const tempBarberToken = await signBarberToken(tempBarberId, staffTokenVersion);

    const okWhileActive = await jsonRequest('/entries', { token: tempBarberToken });
    expect(okWhileActive.status).toBe(200);

    const deactivate = await jsonRequest(`/admin/barbers/${tempBarberId}`, {
      method: 'PATCH',
      token: adminToken,
      body: { isActive: false },
    });
    expect(deactivate.status).toBe(200);
    expect(deactivate.data.isActive).toBe(false);

    const rejectedAfterDeactivate = await jsonRequest('/entries', { token: tempBarberToken });
    expect(rejectedAfterDeactivate.status).toBe(401);
    expect((rejectedAfterDeactivate.data.error as { code: string }).code).toBe('BARBER_INACTIVE');

    // Last active barber check inside isolated tx spy
    const barberSpy = vi
      .spyOn(dbClient, 'withTransaction')
      .mockImplementationOnce(async (fn) => {
        const fakeTx = {
          select: () => ({
            from: () => ({
              where: () => ({
                for: async () => [
                  {
                    id: barber1Id,
                    name: 'Test Barber 9001',
                    counterNo: TEST_COUNTER_1,
                    isActive: true,
                    createdAt: new Date(),
                  },
                ],
              }),
            }),
          }),
        };
        return fn(fakeTx as never);
      });

    try {
      const lastBarberRes = await jsonRequest(`/admin/barbers/${barber1Id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { isActive: false },
      });
      expect(lastBarberRes.status).toBe(409);
      expect((lastBarberRes.data.error as { code: string }).code).toBe('LAST_ACTIVE_BARBER');
    } finally {
      barberSpy.mockRestore();
    }

    // 3. Changing staff PIN invalidates old staff/barber tokens and new PIN works
    const wrongCurrentPw = await jsonRequest('/admin/settings/staff-pin', {
      method: 'PATCH',
      token: adminToken,
      headers: { 'x-forwarded-for': TEST_RATE_IP_RESET },
      body: { currentPassword: 'wrong-password', newPin: '56789' },
    });
    expect(wrongCurrentPw.status).toBe(401);

    const changePinRes = await jsonRequest('/admin/settings/staff-pin', {
      method: 'PATCH',
      token: adminToken,
      headers: { 'x-forwarded-for': TEST_RATE_IP_RESET },
      body: { currentPassword: TEST_ADMIN_PASSWORD, newPin: '56789' },
    });
    expect(changePinRes.status).toBe(200);

    const oldStaffRejected = await jsonRequest('/barbers', { token: staffToken });
    expect(oldStaffRejected.status).toBe(401);
    expect((oldStaffRejected.data.error as { code: string }).code).toBe('TOKEN_REVOKED');

    const oldBarberRejected = await jsonRequest('/entries', { token: barber1Token });
    expect(oldBarberRejected.status).toBe(401);

    const newPinLogin = await jsonRequest('/auth/staff', {
      method: 'POST',
      headers: { 'x-forwarded-for': TEST_RATE_IP_RESET },
      body: { pin: '56789' },
    });
    expect(newPinLogin.status).toBe(200);
    const freshStaffTok = newPinLogin.data.token as string;
    const barbersWithFresh = await jsonRequest('/barbers', { token: freshStaffTok });
    expect(barbersWithFresh.status).toBe(200);

    // 4. Changing admin password invalidates old admin token and returns fresh working token
    const changePwRes = await jsonRequest('/admin/settings/password', {
      method: 'PATCH',
      token: adminToken,
      headers: { 'x-forwarded-for': TEST_RATE_IP_RESET },
      body: {
        currentPassword: TEST_ADMIN_PASSWORD,
        newPassword: 'UpdatedAdminPassword999!',
      },
    });
    expect(changePwRes.status).toBe(200);
    const freshAdminTok = changePwRes.data.token as string;
    expect(typeof freshAdminTok).toBe('string');

    const oldAdminRejected = await jsonRequest('/admin/barbers', { token: adminToken });
    expect(oldAdminRejected.status).toBe(401);
    expect((oldAdminRejected.data.error as { code: string }).code).toBe('TOKEN_REVOKED');

    const newAdminOk = await jsonRequest('/admin/barbers', { token: freshAdminTok });
    expect(newAdminOk.status).toBe(200);
  });
});

