/* global AbortController, URL, clearTimeout, console, fetch, setTimeout */
import crypto from 'node:crypto';
import process from 'node:process';

const REQUEST_TIMEOUT_MS = 15_000;

function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function assertOk(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function requestJson(baseUrl, path, options = {}) {
  const { method = 'GET', token, body } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const headers = {};
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(new URL(path, `${baseUrl}/`).toString(), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: res.status, json };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const rawBaseUrl = requireEnv('API_URL').replace(/\/+$/, '');
  const parsedUrl = new URL(rawBaseUrl);
  assertOk(
    parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:',
    'API_URL must start with http:// or https://',
  );

  const mode = (process.env.MODE?.trim() || 'readonly').toLowerCase();
  assertOk(
    mode === 'readonly' || mode === 'full',
    `Unsupported MODE="${mode}". Use MODE=readonly (default) or MODE=full.`,
  );

  if (mode === 'full') {
    assertOk(
      process.env.SMOKE_ALLOW_WRITES?.trim() === 'yes',
      'Refusing MODE=full without SMOKE_ALLOW_WRITES=yes (single live database safeguard).',
    );
  }

  const staffPin = requireEnv('STAFF_PIN');
  const adminEmail = requireEnv('ADMIN_EMAIL');
  const adminPassword = requireEnv('ADMIN_PASSWORD');

  console.log(`Running smoke-remote (${mode}) against ${parsedUrl.origin}...`);

  const health = await requestJson(rawBaseUrl, '/health');
  assertOk(health.status === 200 && health.json?.ok === true, `Health check failed (${health.status})`);
  console.log('1. GET /health OK');

  const healthDb = await requestJson(rawBaseUrl, '/health/db');
  assertOk(healthDb.status === 200 && healthDb.json?.ok === true, `DB health check failed (${healthDb.status})`);
  console.log('1b. GET /health/db OK');

  const staffLogin = await requestJson(rawBaseUrl, '/auth/staff', {
    method: 'POST',
    body: { pin: staffPin },
  });
  assertOk(
    staffLogin.status === 200 && typeof staffLogin.json?.token === 'string',
    `POST /auth/staff failed (${staffLogin.status})`,
  );
  const staffToken = staffLogin.json.token;
  console.log('2. POST /auth/staff OK');

  const barbersRes = await requestJson(rawBaseUrl, '/barbers', { token: staffToken });
  assertOk(
    barbersRes.status === 200 && Array.isArray(barbersRes.json?.items) && barbersRes.json.items.length > 0,
    `GET /barbers failed or empty (${barbersRes.status})`,
  );
  const firstBarber = barbersRes.json.items[0];
  console.log(`3. GET /barbers OK (active=${barbersRes.json.items.length})`);

  const servicesRes = await requestJson(rawBaseUrl, '/services', { token: staffToken });
  assertOk(
    servicesRes.status === 200 && Array.isArray(servicesRes.json?.items) && servicesRes.json.items.length > 0,
    `GET /services failed or empty (${servicesRes.status})`,
  );
  const firstService = servicesRes.json.items[0];
  console.log(`4. GET /services OK (active=${servicesRes.json.items.length})`);

  const adminLogin = await requestJson(rawBaseUrl, '/auth/admin', {
    method: 'POST',
    body: { email: adminEmail, password: adminPassword },
  });
  assertOk(
    adminLogin.status === 200 && typeof adminLogin.json?.token === 'string',
    `POST /auth/admin failed (${adminLogin.status})`,
  );
  const adminToken = adminLogin.json.token;
  console.log('5. POST /auth/admin OK');

  const summaryRes = await requestJson(rawBaseUrl, '/admin/summary', { token: adminToken });
  assertOk(summaryRes.status === 200 && summaryRes.json?.totals, `GET /admin/summary failed (${summaryRes.status})`);
  console.log(`6. GET /admin/summary OK (date=${summaryRes.json.date})`);

  const ledgerRes = await requestJson(rawBaseUrl, '/admin/ledger?limit=5', { token: adminToken });
  assertOk(ledgerRes.status === 200 && Array.isArray(ledgerRes.json?.items), `GET /admin/ledger failed (${ledgerRes.status})`);
  console.log(`7. GET /admin/ledger OK (items=${ledgerRes.json.items.length})`);

  const adminBarbersRes = await requestJson(rawBaseUrl, '/admin/barbers', { token: adminToken });
  assertOk(adminBarbersRes.status === 200 && Array.isArray(adminBarbersRes.json?.items), `GET /admin/barbers failed (${adminBarbersRes.status})`);
  console.log(`8. GET /admin/barbers OK (total=${adminBarbersRes.json.items.length})`);

  if (mode === 'readonly') {
    console.log('Readonly smoke completed cleanly (no database writes).');
    return;
  }

  // MODE=full: exercises one test entry and always voids it at the end.
  // Never creates barbers, services, or credential changes.
  const selectBarberRes = await requestJson(rawBaseUrl, '/auth/staff/barber', {
    method: 'POST',
    token: staffToken,
    body: { barberId: firstBarber.id },
  });
  assertOk(
    selectBarberRes.status === 200 && typeof selectBarberRes.json?.token === 'string',
    `POST /auth/staff/barber failed (${selectBarberRes.status})`,
  );
  const barberToken = selectBarberRes.json.token;

  const idempotencyKey = crypto.randomUUID();
  const createRes = await requestJson(rawBaseUrl, '/entries', {
    method: 'POST',
    token: barberToken,
    body: {
      serviceIds: [firstService.id],
      paymentMethod: 'CASH',
      amount: '1.00',
      tip: '0.00',
      idempotencyKey,
    },
  });
  assertOk(createRes.status === 201 && typeof createRes.json?.id === 'string', `POST /entries failed (${createRes.status})`);
  const createdEntryId = createRes.json.id;

  try {
    const retryRes = await requestJson(rawBaseUrl, '/entries', {
      method: 'POST',
      token: barberToken,
      body: {
        serviceIds: [firstService.id],
        paymentMethod: 'CASH',
        amount: '1.00',
        tip: '0.00',
        idempotencyKey,
      },
    });
    assertOk(
      retryRes.status === 200 && retryRes.json?.id === createdEntryId,
      `Idempotent POST /entries retry failed (${retryRes.status})`,
    );

    const auditRes = await requestJson(rawBaseUrl, `/admin/entries/${createdEntryId}/audit`, {
      token: adminToken,
    });
    assertOk(auditRes.status === 200 && auditRes.json?.entry?.id === createdEntryId, `GET /admin/entries/:id/audit failed (${auditRes.status})`);
  } finally {
    const voidRes = await requestJson(rawBaseUrl, `/entries/${createdEntryId}/void`, {
      method: 'POST',
      token: barberToken,
    });
    assertOk(
      voidRes.status === 200 && voidRes.json?.isVoided === true,
      `Failed to void smoke test entry (${voidRes.status})`,
    );
    console.log(`Voided test entry id: ${createdEntryId}`);
  }

  console.log('Full smoke completed cleanly.');
}

main().catch((err) => {
  console.error('smoke-remote failed:', err instanceof Error ? err.message : 'Unknown error');
  process.exit(1);
});

