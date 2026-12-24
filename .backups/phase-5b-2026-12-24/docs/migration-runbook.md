# Mayur Vantara — Backup, Cutover & Rollback Runbook (Phase 5B)

> **Status:** Preparation documentation only. Do not run production cutover until Phase 5C (Cloudflare adaptation + staging validation) is explicitly approved and tested.

---

## 1. Pre-Migration Backup Procedure (Before Every Migration Step)

1. **Snapshot the live source store** (never edit or move the live file):
   ```bash
   STAMP=$(date -u +"%Y-%m-%dT%H-%M-%SZ")
   mkdir -p ".backups/manual-${STAMP}/raw-backup"
   chmod 700 ".backups/manual-${STAMP}" ".backups/manual-${STAMP}/raw-backup"
   cp -p data/store.json ".backups/manual-${STAMP}/raw-backup/store.backup.json"
   chmod 600 ".backups/manual-${STAMP}/raw-backup/store.backup.json"
   sha256sum data/store.json ".backups/manual-${STAMP}/raw-backup/store.backup.json"
   ```
   Confirm both SHA-256 digests match identically.
2. **Archive the project source** (excluding `node_modules`, `dist`, `.backups`, and `.env*`):
   ```bash
   tar -czf ".backups/manual-${STAMP}/project-source-checkpoint.tar.gz" \
     --exclude=./node_modules --exclude=./dist --exclude=./.backups \
     --exclude=./.env --exclude=./.env.local --exclude=./*.log .
   chmod 600 ".backups/manual-${STAMP}/project-source-checkpoint.tar.gz"
   sha256sum ".backups/manual-${STAMP}/project-source-checkpoint.tar.gz"
   ```
3. **Also initialize Git & push to a private repository** (Git is **not** currently initialized in this workspace; keeping a private GitHub repository provides independent version history and instant code rollback).
4. **Re-run sanitized migration export** (excludes `passwordHash`, `sessions`, `tokenHash`, cookies, and env secrets) and verify `manifest.json` checksums.

### Recommended Off-Platform Encrypted Backup
Because both Google Cloud Run local storage and Cloudflare deployment history / D1 Time Travel (7 days on Free plan) are **not** permanent independent backups:
- Download `.backups/<checkpoint>/` off-platform immediately after each backup.
- Encrypt the archive locally before storing in secondary cloud storage (e.g., Google Drive encrypted folder, Backblaze B2, or AWS S3 with Object Lock) using `gpg` or `age`:
  ```bash
  gpg --symmetric --cipher-algo AES256 ".backups/manual-${STAMP}/raw-backup/store.backup.json"
  ```
- Store the encryption passphrase in a dedicated password manager — **never** inside the repo, Cloudflare env vars, or alongside the backup file.
- For D1 in production, schedule a weekly `wrangler d1 export mayur-vantara --remote --output=backup.sql` encrypted and uploaded off-platform.

---

## 2. Backup Validation Checklist

Before trusting any backup or migration export, test against a **temporary directory** (never over live `data/store.json`):
1. Verify every SHA-256 checksum in `manifest.json` matches.
2. Confirm `raw-backup/store.backup.json` parses cleanly as JSON.
3. Confirm `plots` contains **852** unique `plotNumber` values (`1..852`, `0` missing, `0` duplicates).
4. Confirm plot areas match canonical `src/shared/brochureData.ts` (`0` mismatches).
5. Confirm `settings`, `enquiries`, `siteVisits`, and `auditLog` counts match `manifest.json`.
6. Confirm the sanitized export contains **zero** `scrypt:` hashes, `tokenHash`, `passwordHash`, session tokens, or API keys.
7. Confirm `.backups/` returns **HTTP 404** if requested via web browser.

---

## 3. Restoring Data Independently of App Deployment

### Scenario A — Restore legacy JSON store (`data/store.json`)
1. Stop/pause incoming traffic (or scale Cloud Run to maintenance mode).
2. Keep a copy of the corrupted file for forensics: `mv data/store.json data/store.corrupt.$(date +%s).json`.
3. Copy the verified backup: `cp .backups/<stamp>/raw-backup/store.backup.json data/store.json && chmod 600 data/store.json`.
4. Verify SHA-256 digest matches `manifest.json`.
5. Restart the Node server so `cachedStore` reloads cleanly from disk.
6. Verify `GET /api/health` and `GET /api/plots` (`summary.total === 852`).

### Scenario B — Restore Cloudflare D1 independently of Pages/Workers code
1. List available restore points: `wrangler d1 time-travel info mayur-vantara` (for recent 7-day Free-tier window) **or** select the latest encrypted off-platform `.sql` export.
2. Test restoring the SQL dump into a **temporary staging D1 database** first (`mayur-vantara-restore-test`) and validate row counts (`852` plots, exact enquiry/visit counts).
3. Restore to production D1 only after staging validation passes, then check `/api/health`, `/api/plots`, and `/api/admin/*`.

---

## 4. Zero-Lost-Enquiry Cutover Plan (Cloud Run -> Cloudflare)

Keep the **original Cloud Run deployment running untouched** until Cloudflare passes 48–72 hours of post-cutover checks.

1. **T-24h:** Deploy Cloudflare Pages (frontend) + Workers (API) + D1 (seeded with sanitized export) to a **preview/staging hostname**. Configure `ADMIN_PASSWORD`, `GHL_API_KEY`, and `GHL_LOCATION_ID` via `wrangler secret put` (never committed to `wrangler.toml`).
2. **T-24h to T-1h:** Run full functional verification on staging (852 plots, 2D/3D plans, search/filter, `pricingVisible=false`, admin `/admin` sign-in, plot status update, enquiry & site-visit submission to a test CRM tag, rollback test).
3. **T-15m (Freeze Admin Writes):** Briefly pause Admin Portal edits on Cloud Run so plot statuses/prices do not drift.
4. **T-10m (Final Delta Sync):** Export fresh `data/store.json` from Cloud Run. Run an idempotent upsert script into D1 for `plots`, `settings`, `enquiries`, `site_visits`, and `audit_logs` (using primary key `id` / `plot_number` so retries never duplicate leads).
5. **T-0 (Cutover):** Switch DNS / custom domain to Cloudflare Pages + Workers.
6. **T+5m (Dual-Submission Safety Catch):** Check Cloud Run logs/store for any in-flight `POST /api/enquiries` or `POST /api/site-visits` submitted during DNS propagation. If any landed on Cloud Run after T-10m, run the same idempotent upsert script once more to merge them into D1 (and check GoHighLevel contacts by email/phone — GHL `contacts/upsert` prevents duplicate CRM contacts).
7. **T+72h:** Only after confirming zero errors, verified lead capture, verified GHL sync, and off-platform D1 backup success, decide whether to keep Cloud Run as a cold standby or decommission it.

---

## 5. Fast Rollback Procedure

### Reverting Frontend to Previous Backend
1. **If custom domain DNS moved to Cloudflare:** Update DNS back to the preserved Cloud Run deployment (keep Cloud Run live and untouched during the observation window).
2. **If only API routing changed:** Point the frontend's API base URL / Cloudflare route rule back to the Cloud Run origin (redeploy previous Pages deployment — instant one-click rollback in Cloudflare Pages dashboard).
3. **Reconcile post-cutover leads before shutting down Cloudflare:** Export any new rows from D1 `enquiries` and `site_visits` where `created_at >= <cutover_timestamp>` and import them into the restored backend so zero customer submissions are lost during rollback.
