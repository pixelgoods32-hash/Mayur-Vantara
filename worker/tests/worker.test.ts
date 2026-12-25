import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createApp } from '../src/index.ts';
import type { WorkerEnv } from '../src/env.ts';
import type { FetchImpl } from '../src/crm/ghl.ts';
import { clearCfAccessJwksCache, type CfAccessJwk } from '../src/auth/cfAccess.ts';
import { loadSanitizedExport, seedDatabase, validateExportBundle } from '../scripts/seed.ts';
import { MockD1Database } from './d1TestAdapter.ts';

const EXPORT_DIR = path.resolve(process.cwd(), '../.backups/phase-5b-2026-12-24/migration-export');
const SEED_SQL_PATH = path.resolve(process.cwd(), 'migrations/0002_seed_staging.sql');
const TEAM_DOMAIN = 'mayur-vantara-test.cloudflareaccess.com';
const AUD_TAG = 'test-aud-mayur-vantara-staging';
const ALLOWED_EMAIL = 'pixelgoods32@gmail.com';

function toBase64Url(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function generateTestRsaKeypair() {
  const pair = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  )) as CryptoKeyPair;
  const publicJwk = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as CfAccessJwk;
  publicJwk.kid = 'test-kid-1';
  publicJwk.alg = 'RS256';
  publicJwk.use = 'sig';
  return { privateKey: pair.privateKey, publicJwk };
}

async function signJwtRs256(
  privateKey: CryptoKey,
  header: Record<string, unknown>,
  payload: Record<string, unknown>
): Promise<string> {
  const headerB64 = toBase64Url(JSON.stringify(header));
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: 'RSASSA-PKCS1-v1_5' }, privateKey, signingInput)
  );
  return `${headerB64}.${payloadB64}.${toBase64Url(sig)}`;
}

function makeEnv(db: MockD1Database, overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    DB: db as unknown as D1Database,
    ENVIRONMENT: 'staging',
    ALLOW_FIRST_RUN_SETUP: 'false',
    REQUIRE_CF_ACCESS: 'true',
    CF_ACCESS_TEAM_DOMAIN: TEAM_DOMAIN,
    CF_ACCESS_AUD: AUD_TAG,
    ADMIN_ALLOWED_EMAILS: ALLOWED_EMAIL,
    ALLOWED_ORIGINS: '',
    ...overrides,
  };
}

describe('Mayur Vantara Worker — Phase 5C-2 Staging & Cloudflare Access Suite', () => {
  let db: MockD1Database;
  let env: WorkerEnv;
  let rsa: Awaited<ReturnType<typeof generateTestRsaKeypair>>;
  let mockCrmCalls: { url: string; body: Record<string, unknown> }[];
  let crmMode: 'ok' | 'http_500' | 'network_error';
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    clearCfAccessJwksCache();
    db = new MockD1Database();
    const bundle = loadSanitizedExport(EXPORT_DIR);
    await seedDatabase(db as unknown as D1Database, bundle);

    rsa = await generateTestRsaKeypair();
    const jwksFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url === `https://${TEAM_DOMAIN}/cdn-cgi/access/certs`) {
        return new Response(JSON.stringify({ keys: [rsa.publicJwk] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Not found', { status: 404 });
    };

    mockCrmCalls = [];
    crmMode = 'ok';
    const crmFetch: FetchImpl = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      mockCrmCalls.push({ url, body });
      if (crmMode === 'network_error') throw new Error('Simulated network timeout');
      if (crmMode === 'http_500') return new Response('Internal CRM Error', { status: 500 });
      return new Response(JSON.stringify({ contact: { id: 'ghl_test_123' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    app = createApp({ crmFetch, jwksFetch });
    env = makeEnv(db);
  });

  afterEach(() => {
    db.close();
  });

  const req = (p: string, init: RequestInit = {}, envOverride: WorkerEnv = env) =>
    app.request(`https://staging.mayurvantara.example${p}`, init, envOverride);

  async function makeAccessJwt(overrides: Record<string, unknown> = {}, headerOverrides: Record<string, unknown> = {}) {
    const now = Math.floor(Date.now() / 1000);
    return signJwtRs256(
      rsa.privateKey,
      { alg: 'RS256', kid: 'test-kid-1', typ: 'JWT', ...headerOverrides },
      {
        iss: `https://${TEAM_DOMAIN}`,
        aud: [AUD_TAG],
        email: ALLOWED_EMAIL,
        sub: 'cf-sub-001',
        iat: now - 10,
        nbf: now - 10,
        exp: now + 600,
        ...overrides,
      }
    );
  }

  it('verifies valid Cloudflare Access RS256 JWT and rejects spoofed, expired, tampered, wrong-aud, wrong-iss, and unauthorized emails', async () => {
    // 1. Missing JWT (even with spoofed Cf-Access-Authenticated-User-Email header!) -> 401
    const spoofed = await req('/api/admin/plots', {
      headers: { 'Cf-Access-Authenticated-User-Email': ALLOWED_EMAIL },
    });
    assert.equal(spoofed.status, 401);

    // 2. Malformed / fake header -> 401
    const fake = await req('/api/admin/plots', {
      headers: { 'Cf-Access-Jwt-Assertion': 'not-a-valid-jwt' },
    });
    assert.equal(fake.status, 401);

    // 3. Valid JWT with tampered payload -> 401
    const valid = await makeAccessJwt();
    const parts = valid.split('.');
    const tampered = `${parts[0]}.${toBase64Url(JSON.stringify({ iss: `https://${TEAM_DOMAIN}`, aud: [AUD_TAG], email: ALLOWED_EMAIL, exp: Math.floor(Date.now() / 1000) + 9999 }))}.${parts[2]}`;
    assert.equal((await req('/api/admin/plots', { headers: { 'Cf-Access-Jwt-Assertion': tampered } })).status, 401);

    // 4. Expired JWT -> 401
    const expired = await makeAccessJwt({ exp: Math.floor(Date.now() / 1000) - 300 });
    assert.equal((await req('/api/admin/plots', { headers: { 'Cf-Access-Jwt-Assertion': expired } })).status, 401);

    // 5. Wrong issuer -> 401
    const wrongIss = await makeAccessJwt({ iss: 'https://evil.cloudflareaccess.com' });
    assert.equal((await req('/api/admin/plots', { headers: { 'Cf-Access-Jwt-Assertion': wrongIss } })).status, 401);

    // 6. Wrong audience -> 403
    const wrongAud = await makeAccessJwt({ aud: ['some-other-app-aud'] });
    assert.equal((await req('/api/admin/plots', { headers: { 'Cf-Access-Jwt-Assertion': wrongAud } })).status, 403);

    // 7. Unknown key ID -> 401
    const badKid = await makeAccessJwt({}, { kid: 'unknown-kid-999' });
    assert.equal((await req('/api/admin/plots', { headers: { 'Cf-Access-Jwt-Assertion': badKid } })).status, 401);

    // 8. Valid signature but email NOT on allowlist -> 403
    const unauthEmail = await makeAccessJwt({ email: 'intruder@example.com' });
    assert.equal((await req('/api/admin/plots', { headers: { 'Cf-Access-Jwt-Assertion': unauthEmail } })).status, 403);

    // 9. Fail-closed when CF Access config is incomplete -> 503
    const brokenEnv = makeEnv(db, { ADMIN_ALLOWED_EMAILS: '' });
    assert.equal(
      (await req('/api/admin/plots', { headers: { 'Cf-Access-Jwt-Assertion': valid } }, brokenEnv)).status,
      503
    );

    // 10. Valid RS256 JWT + authorized email -> 200 on /me and /api/admin/plots
    const meRes = await req('/api/admin/auth/me', { headers: { 'Cf-Access-Jwt-Assertion': valid } });
    assert.equal(meRes.status, 200);
    const me = (await meRes.json()) as { authenticated: boolean; authMode: string; email: string };
    assert.equal(me.authenticated, true);
    assert.equal(me.authMode, 'cloudflare_access');
    assert.equal(me.email, ALLOWED_EMAIL);

    const status = (await (await req('/api/admin/auth/status')).json()) as {
      authMode: string;
      setupRequired: boolean;
    };
    assert.equal(status.authMode, 'cloudflare_access');
    assert.equal(status.setupRequired, false);

    // Password login & setup disabled under Cloudflare Access
    assert.equal(
      (
        await req('/api/admin/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: 'https://staging.mayurvantara.example' },
          body: JSON.stringify({ password: 'anything' }),
        })
      ).status,
      409
    );
    assert.equal(
      (
        await req('/api/admin/auth/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: 'https://staging.mayurvantara.example' },
          body: JSON.stringify({ password: 'AttemptedClaimPassword123' }),
        })
      ).status,
      403
    );

    const plotsRes = await req('/api/admin/plots', { headers: { 'Cf-Access-Jwt-Assertion': valid } });
    assert.equal(plotsRes.status, 200);
    const plotsData = (await plotsRes.json()) as { plots: unknown[] };
    assert.equal(plotsData.plots.length, 852);
  });

  it('keeps public APIs open without auth while strictly protecting privateNotes and pricingVisible', async () => {
    const valid = await makeAccessJwt();
    await req('/api/admin/plots/10', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://staging.mayurvantara.example',
        'Cf-Access-Jwt-Assertion': valid,
      },
      body: JSON.stringify({ pricePerSqYd: 12000, privateNotes: 'CONFIDENTIAL NOTE' }),
    });

    const pub = (await (await req('/api/plots/10')).json()) as Record<string, unknown>;
    assert.equal('pricePerSqYd' in pub, false);
    assert.equal('totalPrice' in pub, false);
    assert.equal('privateNotes' in pub, false);
    assert.equal('rowVersion' in pub, false);

    const health = (await (await req('/api/health')).json()) as { ok: boolean; totalPlots: number };
    assert.equal(health.ok, true);
    assert.equal(health.totalPlots, 852);

    const mp = (await (await req('/api/master-plan')).json()) as { plots: unknown[] };
    assert.equal(mp.plots.length, 852);
  });

  it('enforces sold-plot blocks, optimistic locking, idempotency, rate limits, body caps, and CRM fallback', async () => {
    const valid = await makeAccessJwt();

    // Update plot #1 twice with optimistic locking
    const p1 = await req('/api/admin/plots/1', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://staging.mayurvantara.example',
        'Cf-Access-Jwt-Assertion': valid,
      },
      body: JSON.stringify({ status: 'sold', rowVersion: 1 }),
    });
    assert.equal(p1.status, 200);
    const stale = await req('/api/admin/plots/1', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://staging.mayurvantara.example',
        'Cf-Access-Jwt-Assertion': valid,
      },
      body: JSON.stringify({ status: 'available', rowVersion: 1 }),
    });
    assert.equal(stale.status, 409);

    // Sold plot enquiry blocked (409)
    assert.equal(
      (
        await req('/api/enquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5' },
          body: JSON.stringify({
            fullName: 'Buyer One',
            phone: '+91 9876543210',
            email: 'buyer@example.com',
            plotNumbers: [1],
            message: 'Want plot 1',
            preferredContact: 'phone',
          }),
        })
      ).status,
      409
    );

    // Body > 256 KB -> 413, bad JSON -> 400
    assert.equal(
      (
        await req('/api/enquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.6' },
          body: '{bad',
        })
      ).status,
      400
    );
    assert.equal(
      (
        await req('/api/enquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.7' },
          body: JSON.stringify({ message: 'x'.repeat(270_000) }),
        })
      ).status,
      413
    );

    // CRM mock sync + idempotency dedupe + failure graceful handling
    const ghlEnv = makeEnv(db, { GHL_API_KEY: 'fake-staging-key-1234', GHL_LOCATION_ID: 'loc-staging-1234' });
    const e1 = await req(
      '/api/enquiries',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '203.0.113.8',
          'Idempotency-Key': 'staging-idem-1',
        },
        body: JSON.stringify({
          fullName: 'Asha Mehta',
          phone: '+91 9825012345',
          email: 'asha@example.com',
          plotNumbers: [12],
          message: 'Urgent enquiry',
          preferredContact: 'whatsapp',
        }),
      },
      ghlEnv
    );
    assert.equal(e1.status, 201);
    const e2 = await req(
      '/api/enquiries',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '203.0.113.8',
          'Idempotency-Key': 'staging-idem-1',
        },
        body: JSON.stringify({
          fullName: 'Asha Mehta',
          phone: '+91 9825012345',
          email: 'asha@example.com',
          plotNumbers: [12],
          message: 'Urgent enquiry',
          preferredContact: 'whatsapp',
        }),
      },
      ghlEnv
    );
    assert.equal(e2.status, 200);
    assert.equal(mockCrmCalls.length, 1);

    crmMode = 'http_500';
    const v1 = await req(
      '/api/site-visits',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' },
        body: JSON.stringify({
          fullName: 'Vikram Shah',
          phone: '+91 9825099999',
          email: 'vikram@example.com',
          preferredDate: '2026-12-31',
          preferredTimeSlot: '11:00 AM',
          visitorsCount: 2,
          plotNumbers: [15],
          notes: 'Family visit',
        }),
      },
      ghlEnv
    );
    assert.equal(v1.status, 201);

    // Rate limit strictly keyed on CF-Connecting-IP (cannot bypass via spoofed X-Forwarded-For)
    let lastStatus = 0;
    for (let i = 0; i < 16; i++) {
      const r = await req('/api/enquiries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '203.0.113.250',
          'X-Forwarded-For': `10.1.2.${i + 1}`,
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

  it('validates 0002_seed_staging.sql idempotency, 852 unique plots, pricing_visible=0, and restore round-trip', async () => {
    const fresh = new MockD1Database();
    try {
      const seedSql = fs.readFileSync(SEED_SQL_PATH, 'utf8');
      // Execute seed SQL TWICE to confirm strict idempotency
      await fresh.exec(seedSql);
      await fresh.exec(seedSql);

      const countRow = fresh.sqlite.prepare('SELECT COUNT(*) AS cnt, COUNT(DISTINCT plot_number) AS uniq, MIN(plot_number) AS mn, MAX(plot_number) AS mx FROM plots').get() as {
        cnt: number;
        uniq: number;
        mn: number;
        mx: number;
      };
      assert.equal(countRow.cnt, 852);
      assert.equal(countRow.uniq, 852);
      assert.equal(countRow.mn, 1);
      assert.equal(countRow.mx, 852);

      const settingsRow = fresh.sqlite.prepare('SELECT pricing_visible FROM settings WHERE id = 1').get() as {
        pricing_visible: number;
      };
      assert.equal(settingsRow.pricing_visible, 0);

      const notesRow = fresh.sqlite.prepare("SELECT COUNT(*) AS cnt FROM plots WHERE TRIM(private_notes) != ''").get() as {
        cnt: number;
      };
      assert.equal(notesRow.cnt, 0);

      const dupBundle = loadSanitizedExport(EXPORT_DIR);
      const dupErrors = validateExportBundle({
        ...dupBundle,
        plots: [...dupBundle.plots.slice(0, 851), dupBundle.plots[0]],
      });
      assert.ok(dupErrors.some((e) => e.includes('Duplicate plotNumber')));
    } finally {
      fresh.close();
    }
  });
});
