# Mayur Vantara — Isolated Cloudflare Worker API (Phase 5C-1)

This isolated directory prepares the **Hono + Cloudflare Workers + D1** backend without touching the live Express / Cloud Run application (`server.ts`, `server/`, `data/store.json`, `src/`).

## Structure
- `src/index.ts` — Hono app & Worker entrypoint
- `src/routes/` — `public.ts`, `adminAuth.ts`, `admin.ts`
- `src/middleware/` — `security.ts` (headers, CORS, CSRF, body cap, PII-free logs), `rateLimit.ts` (`CF-Connecting-IP` D1 limiter), `auth.ts` (D1 sessions + Cloudflare Access hook)
- `src/repositories/` — Interfaces + D1 SQLite implementations (`plots`, `settings`, `enquiries`, `site_visits`, `admin_users`, `admin_sessions`, `audit_logs`)
- `src/auth/` — WebCrypto `PBKDF2-SHA256` + `HttpOnly; Secure; SameSite=Lax` cookie helpers
- `src/crm/ghl.ts` — Workers-compatible GoHighLevel v2 adapter (`fetch` + `AbortController`)
- `migrations/0001_initial.sql` — D1 schema migration
- `scripts/seed.ts` — Idempotent validator & importer for `.backups/phase-5b-2026-12-24/migration-export/`
- `tests/` — Automated suite backed by real `node:sqlite` + WebCrypto PBKDF2 benchmark

## Local Verification (Does NOT Deploy or Touch Production)
```bash
npm run typecheck
npm test
npm run benchmark:auth
npm run seed:dry-run
```

## Security Notes
- Public first-run admin setup is **always disabled** when `ENVIRONMENT === 'production'`.
- Configure `ADMIN_PASSWORD`, `GHL_API_KEY`, and `GHL_LOCATION_ID` only via `wrangler secret put` in Phase 5C-2.
- Raw session tokens are **never** returned in JSON responses; only `HttpOnly; Secure; SameSite=Lax` cookies are issued.
- Before enabling `REQUIRE_CF_ACCESS = "true"`, wire full JWKS JWT signature verification against `https://<CF_ACCESS_TEAM_DOMAIN>/cdn-cgi/access/certs`.
