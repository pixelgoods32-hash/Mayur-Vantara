import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createApp } from '../src/index.ts';
import type { WorkerEnv } from '../src/env.ts';
import type { FetchImpl } from '../src/crm/ghl.ts';
import { loadSanitizedExport, seedDatabase, validateExportBundle } from '../scripts/seed.ts';
import { MockD1Database } from './d1TestAdapter.ts';

const EXPORT_DIR = path.resolve(process.cwd(), '../.backups/phase-5b-2026-12-24/migration-export');

function makeEnv(db: MockD1Database, overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    DB: db as unknown as D1Database,
    ENVIRONMENT: 'production',
    ALLOW_FIRST_RUN_SETUP: 'false',
    REQUIRE_CF_ACCESS: 'false',
    ALLOWED_ORIGINS: '',
    ADMIN_PASSWORD: 'TestStrongPassword!2026',
    ...overrides,
  };
}

function getCookieHeader(res: Response): string {
  const raw = res.headers.get('set-cookie') || '';
  const match = raw.match(/mv_admin_session=[^;]+/);
  return match ? match[0] : '';
}

describe('Mayur Vantara Worker — Phase 5C-1 Test Suite', () => {
  let db: MockD1Database;
  let env: WorkerEnv;
  let mockCrmCalls: { url: string; body: Record<string, unknown> }[];
  let crmMode: 'ok' | 'http_500' | 'network_error';
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    db = new MockD1Database();
    const bundle = loadSanitizedExport(EXPORT_DIR);
    await seedDatabase(db as unknown as D1Database, bundle);

    mockCrmCalls = [];
    crmMode = 'ok';
    const crmFetch: FetchImpl = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      mockCrmCalls.push({ url, body });
      if (crmMode === 'network_error') {
        throw new Error('Simulated network timeout');
      }
      if (crmMode === 'http_500') {
        return new Response('Internal CRM Error', { status: 500 });
      }
      return new Response(JSON.stringify({ contact: { id: 'ghl_test_123' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    app = createApp({ crmFetch });
    env = makeEnv(db);
  });

  afterEach(() => {
    db.close();
  });

  const req = (
    p: string,
    init: RequestInit = {},
    envOverride: WorkerEnv = env
  ) => app.request(`https://mayurvantara.example${p}`, init, envOverride);

  async function adminLogin(envOverride: WorkerEnv = env, password = 'TestStrongPassword!2026') {
    const res = await req(
      '/api/admin/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://mayurvantara.example',
          'CF-Connecting-IP': '203.0.113.10',
        },
        body: JSON.stringify({ password }),
      },
      envOverride
    );
    return { res, cookie: getCookieHeader(res) };
  }

  it('starts cleanly, serves /api/health with 852 plots, and returns 404 for unknown routes', async () => {
    const health = await req('/api/health');
    assert.equal(health.status, 200);
    const body = (await health.json()) as { ok: boolean; totalPlots: number };
    assert.equal(body.ok, true);
    assert.equal(body.totalPlots, 852);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');

    const missing = await req('/api/does-not-exist');
    assert.equal(missing.status, 404);
  });

  it('preserves all 852 plots, master-plan geometry, search, filters, and sort', async () => {
    const allRes = await req('/api/plots');
    assert.equal(allRes.status, 200);
    const all = (await allRes.json()) as {
      summary: { total: number; available: number; reserved: number; sold: number; pricingVisible: boolean };
      totalMatched: number;
      plots: { plotNumber: number; areaSqYd: number; zone: string; isPremium: boolean; status: string }[];
    };
    assert.equal(all.summary.total, 852);
    assert.equal(all.totalMatched, 852);
    assert.equal(all.plots[0].plotNumber, 1);
    assert.equal(all.plots[851].plotNumber, 852);

    const mpRes = await req('/api/master-plan');
    const mp = (await mpRes.json()) as { plots: { plotNumber: number; x: number; y: number }[] };
    assert.equal(mp.plots.length, 852);

    const filteredRes = await req('/api/plots?premiumOnly=true&minArea=400&sort=area_desc');
    const filtered = (await filteredRes.json()) as { totalMatched: number; plots: { areaSqYd: number }[] };
    assert.ok(filtered.totalMatched > 0 && filtered.totalMatched < 852);
    assert.ok(filtered.plots[0].areaSqYd >= filtered.plots[filtered.plots.length - 1].areaSqYd);

    // Invalid plot number validation
    assert.equal((await req('/api/plots/0')).status, 400);
    assert.equal((await req('/api/plots/999')).status, 400);
    assert.equal((await req('/api/plots/abc')).status, 400);
  });

  it('strictly protects privateNotes and enforces pricingVisible on public endpoints', async () => {
    const { cookie } = await adminLogin();
    const patchRes = await req('/api/admin/plots/10', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://mayurvantara.example',
        Cookie: cookie,
      },
      body: JSON.stringify({
        pricePerSqYd: 12000,
        privateNotes: 'CONFIDENTIAL OWNER NOTE',
      }),
    });
    assert.equal(patchRes.status, 200);

    // With pricingVisible = false
    const pubSingle = (await (await req('/api/plots/10')).json()) as Record<string, unknown>;
    assert.equal('pricePerSqYd' in pubSingle, false);
    assert.equal('totalPrice' in pubSingle, false);
    assert.equal('privateNotes' in pubSingle, false);
    assert.equal('rowVersion' in pubSingle, false);

    // Budget filter must be ignored when pricing is hidden
    const budgetHidden = (await (await req('/api/plots?minBudget=999999999')).json()) as { totalMatched: number };
    assert.equal(budgetHidden.totalMatched, 852);

    // Enable pricingVisible via admin settings
    const sRes = await req('/api/admin/settings', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://mayurvantara.example',
        Cookie: cookie,
      },
      body: JSON.stringify({ pricingVisible: true }),
    });
    assert.equal(sRes.status, 200);

    const pubVisible = (await (await req('/api/plots/10')).json()) as Record<string, unknown>;
    assert.equal(pubVisible.pricePerSqYd, 12000);
    assert.ok(typeof pubVisible.totalPrice === 'number' && pubVisible.totalPrice > 0);
    assert.equal('privateNotes' in pubVisible, false); // NEVER leaked even when pricingVisible = true
  });

  it('excludes sold plots from colorKey filter and blocks enquiries & site visits for sold plots', async () => {
    const { cookie } = await adminLogin();
    await req('/api/admin/plots/5', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://mayurvantara.example',
        Cookie: cookie,
      },
      body: JSON.stringify({ status: 'sold', colorKey: 'color_1' }),
    });

    const colorRes = (await (await req('/api/plots?colorKey=color_1')).json()) as {
      plots: { plotNumber: number }[];
    };
    assert.equal(colorRes.plots.some((p) => p.plotNumber === 5), false);

    const enqRes = await req('/api/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.20' },
      body: JSON.stringify({
        fullName: 'Ramesh Patel',
        phone: '+91 9876543210',
        email: 'ramesh@example.com',
        plotNumbers: [4, 5],
        message: 'Interested in plots',
        preferredContact: 'phone',
      }),
    });
    assert.equal(enqRes.status, 409);

    const visitRes = await req('/api/site-visits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.21' },
      body: JSON.stringify({
        fullName: 'Ramesh Patel',
        phone: '+91 9876543210',
        email: 'ramesh@example.com',
        preferredDate: '2026-12-30',
        preferredTimeSlot: '10:00 AM',
        visitorsCount: 2,
        plotNumbers: [5],
        notes: 'Site visit',
      }),
    });
    assert.equal(visitRes.status, 409);
  });

  it('prevents concurrent admin plot updates using optimistic rowVersion locking', async () => {
    const { cookie } = await adminLogin();
    const first = await req('/api/admin/plots/1', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://mayurvantara.example',
        Cookie: cookie,
      },
      body: JSON.stringify({ status: 'reserved', rowVersion: 1 }),
    });
    assert.equal(first.status, 200);
    const updated = (await first.json()) as { rowVersion: number };
    assert.equal(updated.rowVersion, 2);

    // Stale writer still using rowVersion 1 gets 409 Conflict
    const stale = await req('/api/admin/plots/1', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://mayurvantara.example',
        Cookie: cookie,
      },
      body: JSON.stringify({ status: 'sold', rowVersion: 1 }),
    });
    assert.equal(stale.status, 409);
  });

  it('validates enquiries, site visits, honeypot, idempotency, request size, and malformed JSON', async () => {
    // Bad JSON -> 400
    const badJson = await req('/api/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.30' },
      body: '{invalid',
    });
    assert.equal(badJson.status, 400);

    // Oversized body -> 413
    const huge = await req('/api/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.31' },
      body: JSON.stringify({ message: 'x'.repeat(270_000) }),
    });
    assert.equal(huge.status, 413);

    // Honeypot -> 201 without storing row
    const bot = await req('/api/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.32' },
      body: JSON.stringify({
        fullName: 'Bot User',
        phone: '9999999999',
        email: 'bot@example.com',
        website_url: 'http://spam.example',
      }),
    });
    assert.equal(bot.status, 201);
    const botJson = (await bot.json()) as { id: string };
    assert.equal(botJson.id, 'accepted');

    // Valid enquiry with Idempotency-Key + mock CRM sync
    const ghlEnv = makeEnv(db, { GHL_API_KEY: 'fake-test-key-1234', GHL_LOCATION_ID: 'loc-test-1234' });
    const first = await req(
      '/api/enquiries',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '203.0.113.33',
          'Idempotency-Key': 'enq-idem-0001',
        },
        body: JSON.stringify({
          fullName: 'Asha Mehta',
          phone: '+91 9825012345',
          email: 'asha@example.com',
          plotNumbers: [12],
          message: 'Urgent booking enquiry',
          preferredContact: 'whatsapp',
        }),
      },
      ghlEnv
    );
    assert.equal(first.status, 201);
    const firstData = (await first.json()) as { id: string };
    assert.equal(mockCrmCalls.length, 1);

    // Duplicate retry with same idempotency key returns 200 duplicate without second CRM call
    const dup = await req(
      '/api/enquiries',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '203.0.113.33',
          'Idempotency-Key': 'enq-idem-0001',
        },
        body: JSON.stringify({
          fullName: 'Asha Mehta',
          phone: '+91 9825012345',
          email: 'asha@example.com',
          plotNumbers: [12],
          message: 'Urgent booking enquiry',
          preferredContact: 'whatsapp',
        }),
      },
      ghlEnv
    );
    assert.equal(dup.status, 200);
    const dupData = (await dup.json()) as { id: string; duplicate: boolean };
    assert.equal(dupData.duplicate, true);
    assert.equal(dupData.id, firstData.id);
    assert.equal(mockCrmCalls.length, 1);

    // Confirm site-visit CRM failure handling doesn't fail the lead capture
    crmMode = 'http_500';
    const visit = await req(
      '/api/site-visits',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.34' },
        body: JSON.stringify({
          fullName: 'Vikram Shah',
          phone: '+91 9825099999',
          email: 'vikram@example.com',
          preferredDate: '2026-12-31',
          preferredTimeSlot: '11:00 AM',
          visitorsCount: 3,
          plotNumbers: [15],
          notes: 'Family visit',
        }),
      },
      ghlEnv
    );
    assert.equal(visit.status, 201);

    const { cookie } = await adminLogin(ghlEnv);
    const adminVisits = (await (
      await req('/api/admin/site-visits', { headers: { Cookie: cookie } }, ghlEnv)
    ).json()) as { siteVisits: { crmSyncStatus: string }[] };
    assert.equal(adminVisits.siteVisits[0].crmSyncStatus, 'failed');
  });

  it('enforces auth, HttpOnly Lax cookies, no raw token in JSON, production setup lockdown, CSRF, lockout, and revocation', async () => {
    // Unauthenticated protected route -> 401
    assert.equal((await req('/api/admin/plots')).status, 401);
    assert.equal((await req('/api/admin/enquiries')).status, 401);
    assert.equal((await req('/api/admin/settings')).status, 401);

    // First-run setup disabled in production -> 403
    const setupEnv = makeEnv(db, { ADMIN_PASSWORD: '', ENVIRONMENT: 'production', ALLOW_FIRST_RUN_SETUP: 'true' });
    const setupBlocked = await req(
      '/api/admin/auth/setup',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://mayurvantara.example' },
        body: JSON.stringify({ password: 'AttemptedClaimPassword123' }),
      },
      setupEnv
    );
    assert.equal(setupBlocked.status, 403);

    // Cross-origin CSRF rejected -> 403
    const csrfRes = await req('/api/admin/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example',
        'CF-Connecting-IP': '203.0.113.40',
      },
      body: JSON.stringify({ password: 'TestStrongPassword!2026' }),
    });
    assert.equal(csrfRes.status, 403);

    // Successful login sets HttpOnly; SameSite=Lax; Secure cookie and omits raw token from JSON
    const { res: loginRes, cookie } = await adminLogin();
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get('set-cookie') || '';
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /SameSite=Lax/);
    assert.match(setCookie, /Secure/);
    const loginBody = (await loginRes.json()) as Record<string, unknown>;
    assert.equal('token' in loginBody, false);

    // Protected route works with cookie
    assert.equal((await req('/api/admin/auth/me', { headers: { Cookie: cookie } })).status, 200);

    // Logout revokes session in D1
    const logoutRes = await req('/api/admin/auth/logout', {
      method: 'POST',
      headers: { Origin: 'https://mayurvantara.example', Cookie: cookie },
    });
    assert.equal(logoutRes.status, 200);
    assert.equal((await req('/api/admin/auth/me', { headers: { Cookie: cookie } })).status, 401);

    // Account lockout after 5 failed attempts (even across different CF-Connecting-IPs!)
    for (let i = 0; i < 5; i++) {
      const bad = await req('/api/admin/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://mayurvantara.example',
          'CF-Connecting-IP': `198.51.100.${i + 1}`,
        },
        body: JSON.stringify({ password: 'wrong-password' }),
      });
      assert.equal(bad.status, 401);
    }
    const locked = await req('/api/admin/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://mayurvantara.example',
        'CF-Connecting-IP': '198.51.100.99',
      },
      body: JSON.stringify({ password: 'TestStrongPassword!2026' }),
    });
    assert.equal(locked.status, 423);
  });

  it('rate limits using CF-Connecting-IP and cannot be bypassed via spoofed X-Forwarded-For', async () => {
    let lastStatus = 0;
    for (let i = 0; i < 16; i++) {
      const r = await req('/api/enquiries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '203.0.113.200',
          // Attacker rotates spoofed X-Forwarded-For on every request
          'X-Forwarded-For': `10.0.0.${i + 1}`,
        },
        body: JSON.stringify({
          fullName: 'Rate Check',
          phone: '+91 9876500000',
          email: 'rate@example.com',
          website_url: 'http://bot.example',
        }),
      });
      lastStatus = r.status;
    }
    assert.equal(lastStatus, 429);
  });

  it('supports idempotent re-seeding and rejects duplicate plot numbers', async () => {
    const bundle = loadSanitizedExport(EXPORT_DIR);
    const secondRun = await seedDatabase(db as unknown as D1Database, bundle);
    assert.equal(secondRun.inserted.plots, 0);
    assert.equal(secondRun.skipped.plots, 852);
    assert.equal(secondRun.inserted.settings, 0);
    assert.equal(secondRun.skipped.settings, 1);
    assert.equal(secondRun.failed.plots, 0);

    const dupBundle = {
      ...bundle,
      plots: [...bundle.plots.slice(0, 851), bundle.plots[0]],
    };
    const errors = validateExportBundle(dupBundle);
    assert.ok(errors.some((e) => e.includes('Duplicate plotNumber')));
  });
});
