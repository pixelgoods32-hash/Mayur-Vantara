-- =============================================================================
-- Mayur Vantara — Cloudflare D1 Initial Schema Migration (0001_initial.sql)
-- Phase 5C-1 — Isolated Implementation (NOT executed on production D1)
-- =============================================================================

PRAGMA foreign_keys = ON;

-- 1. PLOTS (852 canonical residential plots, plot_number 1..852)
CREATE TABLE IF NOT EXISTS plots (
  plot_number       INTEGER PRIMARY KEY CHECK (plot_number >= 1 AND plot_number <= 852),
  area_sq_yd        REAL    NOT NULL CHECK (area_sq_yd > 0),
  zone              TEXT    NOT NULL,
  road_width_mtr    REAL    NOT NULL CHECK (road_width_mtr > 0),
  is_premium        INTEGER NOT NULL DEFAULT 0 CHECK (is_premium IN (0, 1)),
  dimensions_label  TEXT    NOT NULL DEFAULT 'Per Official Layout',
  status            TEXT    NOT NULL DEFAULT 'available'
                            CHECK (status IN ('available', 'reserved', 'sold')),
  color_key         TEXT    NOT NULL DEFAULT 'color_1'
                            CHECK (color_key IN (
                              'color_1','color_2','color_3','color_4','color_5',
                              'color_6','color_7','color_8','color_9','color_10'
                            )),
  -- Strictly private unless settings.pricing_visible = 1 (or authenticated admin)
  price_per_sq_yd   REAL    CHECK (price_per_sq_yd IS NULL OR (price_per_sq_yd >= 0 AND price_per_sq_yd <= 1000000)),
  total_price       INTEGER CHECK (total_price IS NULL OR total_price >= 0),
  -- Strictly admin-only — NEVER selected in public API queries
  private_notes     TEXT    NOT NULL DEFAULT '',
  -- Optimistic concurrency token to prevent lost concurrent admin updates
  row_version       INTEGER NOT NULL DEFAULT 1 CHECK (row_version >= 1),
  updated_at        TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_plots_status      ON plots (status);
CREATE INDEX IF NOT EXISTS idx_plots_zone        ON plots (zone);
CREATE INDEX IF NOT EXISTS idx_plots_color_avail ON plots (color_key, status);
CREATE INDEX IF NOT EXISTS idx_plots_area        ON plots (area_sq_yd);
CREATE INDEX IF NOT EXISTS idx_plots_premium     ON plots (is_premium) WHERE is_premium = 1;

-- 2. SETTINGS (singleton configuration row: id = 1)
CREATE TABLE IF NOT EXISTS settings (
  id                   INTEGER PRIMARY KEY CHECK (id = 1),
  pricing_visible      INTEGER NOT NULL DEFAULT 0 CHECK (pricing_visible IN (0, 1)),
  plot_colors_json     TEXT    NOT NULL,
  whatsapp_number      TEXT    NOT NULL DEFAULT '',
  contact_phone        TEXT    NOT NULL DEFAULT '',
  contact_email        TEXT    NOT NULL DEFAULT 'info@mirrikh.com',
  rera_registration_no TEXT    NOT NULL DEFAULT 'Subject to official verification',
  rera_note            TEXT    NOT NULL,
  updated_at           TEXT    NOT NULL
);

-- 3. ENQUIRIES (public lead capture + GoHighLevel CRM sync state)
CREATE TABLE IF NOT EXISTS enquiries (
  id                 TEXT    PRIMARY KEY,
  idempotency_key    TEXT    UNIQUE,
  full_name          TEXT    NOT NULL,
  phone              TEXT    NOT NULL,
  email              TEXT    NOT NULL,
  plot_numbers_json  TEXT    NOT NULL DEFAULT '[]',
  message            TEXT    NOT NULL DEFAULT '',
  budget_range       TEXT,
  preferred_contact  TEXT    NOT NULL DEFAULT 'phone'
                             CHECK (preferred_contact IN ('phone', 'whatsapp', 'email')),
  is_hot_lead        INTEGER NOT NULL DEFAULT 0 CHECK (is_hot_lead IN (0, 1)),
  hot_lead_reasons   TEXT    NOT NULL DEFAULT '[]',
  follow_up_status   TEXT    NOT NULL DEFAULT 'new'
                             CHECK (follow_up_status IN ('new','contacted','qualified','scheduled','closed')),
  crm_sync_status    TEXT    NOT NULL DEFAULT 'pending'
                             CHECK (crm_sync_status IN ('pending','synced','failed','not_configured')),
  crm_contact_id     TEXT,
  crm_last_error     TEXT,
  crm_attempts       INTEGER NOT NULL DEFAULT 0 CHECK (crm_attempts >= 0),
  admin_notes        TEXT    NOT NULL DEFAULT '',
  created_at         TEXT    NOT NULL,
  updated_at         TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_enquiries_created_at  ON enquiries (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_enquiries_followup    ON enquiries (follow_up_status);
CREATE INDEX IF NOT EXISTS idx_enquiries_crm_status  ON enquiries (crm_sync_status);
CREATE INDEX IF NOT EXISTS idx_enquiries_hot_lead    ON enquiries (is_hot_lead, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_enquiries_email_phone ON enquiries (email, phone);

CREATE TABLE IF NOT EXISTS enquiry_plots (
  enquiry_id   TEXT    NOT NULL REFERENCES enquiries (id) ON DELETE CASCADE,
  plot_number  INTEGER NOT NULL REFERENCES plots (plot_number),
  PRIMARY KEY (enquiry_id, plot_number)
);
CREATE INDEX IF NOT EXISTS idx_enquiry_plots_plot ON enquiry_plots (plot_number);

-- 4. SITE VISITS (site-visit scheduling + GoHighLevel CRM sync state)
CREATE TABLE IF NOT EXISTS site_visits (
  id                   TEXT    PRIMARY KEY,
  idempotency_key      TEXT    UNIQUE,
  full_name            TEXT    NOT NULL,
  phone                TEXT    NOT NULL,
  email                TEXT    NOT NULL,
  preferred_date       TEXT    NOT NULL,
  preferred_time_slot  TEXT    NOT NULL,
  visitors_count       INTEGER NOT NULL DEFAULT 2 CHECK (visitors_count BETWEEN 1 AND 20),
  plot_numbers_json    TEXT    NOT NULL DEFAULT '[]',
  pickup_city          TEXT,
  notes                TEXT    NOT NULL DEFAULT '',
  is_hot_lead          INTEGER NOT NULL DEFAULT 0 CHECK (is_hot_lead IN (0, 1)),
  status               TEXT    NOT NULL DEFAULT 'requested'
                               CHECK (status IN ('requested','confirmed','completed','cancelled')),
  crm_sync_status      TEXT    NOT NULL DEFAULT 'pending'
                               CHECK (crm_sync_status IN ('pending','synced','failed','not_configured')),
  crm_contact_id       TEXT,
  crm_last_error       TEXT,
  crm_attempts         INTEGER NOT NULL DEFAULT 0 CHECK (crm_attempts >= 0),
  created_at           TEXT    NOT NULL,
  updated_at           TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_visits_created_at     ON site_visits (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_visits_preferred_date ON site_visits (preferred_date);
CREATE INDEX IF NOT EXISTS idx_visits_status         ON site_visits (status);
CREATE INDEX IF NOT EXISTS idx_visits_crm_status     ON site_visits (crm_sync_status);

CREATE TABLE IF NOT EXISTS site_visit_plots (
  site_visit_id TEXT    NOT NULL REFERENCES site_visits (id) ON DELETE CASCADE,
  plot_number   INTEGER NOT NULL REFERENCES plots (plot_number),
  PRIMARY KEY (site_visit_id, plot_number)
);
CREATE INDEX IF NOT EXISTS idx_site_visit_plots_plot ON site_visit_plots (plot_number);

-- 5. ADMIN USERS (supports account lockout & future multi-user RBAC)
CREATE TABLE IF NOT EXISTS admin_users (
  id               TEXT    PRIMARY KEY,
  email            TEXT    UNIQUE,
  display_name     TEXT    NOT NULL DEFAULT 'Administrator',
  role             TEXT    NOT NULL DEFAULT 'admin' CHECK (role IN ('super_admin', 'admin', 'viewer')),
  -- WebCrypto PBKDF2-SHA256 format: pbkdf2-sha256$<iterations>$<salt_b64>$<hash_b64>
  password_hash    TEXT,
  password_version INTEGER NOT NULL DEFAULT 1 CHECK (password_version >= 1),
  is_active        INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  failed_attempts  INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until     TEXT,
  last_login_at    TEXT,
  created_at       TEXT    NOT NULL,
  updated_at       TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_users_active ON admin_users (is_active, role);

-- 6. ADMIN SESSIONS (hashed tokens only; separate from plots table)
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash       TEXT    PRIMARY KEY,
  admin_user_id    TEXT    NOT NULL REFERENCES admin_users (id) ON DELETE CASCADE,
  password_version INTEGER NOT NULL,
  created_at       TEXT    NOT NULL,
  expires_at       TEXT    NOT NULL,
  last_seen_at     TEXT    NOT NULL,
  revoked_at       TEXT
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_user    ON admin_sessions (admin_user_id);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions (expires_at);

-- 7. AUDIT LOGS (append-only operational trail, zero PII/secrets in detail)
CREATE TABLE IF NOT EXISTS audit_logs (
  id            TEXT    PRIMARY KEY,
  timestamp     TEXT    NOT NULL,
  actor_user_id TEXT    REFERENCES admin_users (id) ON DELETE SET NULL,
  action        TEXT    NOT NULL,
  entity_type   TEXT,
  entity_id     TEXT,
  detail        TEXT    NOT NULL,
  request_id    TEXT
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action    ON audit_logs (action, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity    ON audit_logs (entity_type, entity_id);

-- 8. RATE LIMIT BUCKETS (shared across Workers isolates for low-volume endpoints)
CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key   TEXT    PRIMARY KEY,
  count        INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
  window_start INTEGER NOT NULL,
  window_end   INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_window_end ON rate_limit_buckets (window_end);
