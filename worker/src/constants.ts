export const PROJECT_NAME = 'Mayur Vantara';
export const TOTAL_PLOTS = 852;
export const SESSION_COOKIE_NAME = 'mv_admin_session';
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const MAX_REQUEST_BODY_BYTES = 256 * 1024; // 256 KB
export const MAX_ACTIVE_SESSIONS_PER_USER = 10;

// Account-level brute-force protection
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

// WebCrypto PBKDF2-SHA256 iterations (Workers WebCrypto ceiling is 100,000; do NOT weaken silently)
export const PBKDF2_ITERATIONS = 100_000;
export const PBKDF2_SALT_BYTES = 16;
export const PBKDF2_KEY_BITS = 256;

// Legacy single-admin user ID used when authenticating via env ADMIN_PASSWORD or initial setup
export const PRIMARY_ADMIN_ID = '00000000-0000-4000-8000-000000000001';

export const STATUS_OVERRIDES = {
  reserved: { label: 'Reserved', hex: '#D97706' },
  sold: { label: 'Sold', hex: '#DC2626' },
} as const;

export const VALID_COLOR_KEYS = [
  'color_1',
  'color_2',
  'color_3',
  'color_4',
  'color_5',
  'color_6',
  'color_7',
  'color_8',
  'color_9',
  'color_10',
] as const;
