export interface WorkerEnv {
  DB: D1Database;
  ENVIRONMENT?: string;
  ALLOWED_ORIGINS?: string;
  ALLOW_FIRST_RUN_SETUP?: string;
  REQUIRE_CF_ACCESS?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  // Secrets configured exclusively via `wrangler secret put`
  ADMIN_PASSWORD?: string;
  GHL_API_KEY?: string;
  GHL_LOCATION_ID?: string;
}

export interface AdminPrincipal {
  userId: string;
  email: string | null;
  role: 'super_admin' | 'admin' | 'viewer';
  sessionTokenHash: string;
  passwordVersion: number;
}

export interface AppVariables {
  requestId: string;
  admin?: AdminPrincipal;
}

export type AppContextEnv = {
  Bindings: WorkerEnv;
  Variables: AppVariables;
};
