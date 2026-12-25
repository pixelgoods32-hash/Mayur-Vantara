import type {
  AuditLogEntry,
  EnquiryRecord,
  PlotColorKey,
  PlotColorOption,
  PlotRecord,
  PlotStatus,
  PublicConfig,
  PublicPlotRecord,
  SiteVisitRecord,
} from '../../src/shared/types.ts';

export type {
  AuditLogEntry,
  EnquiryRecord,
  PlotColorKey,
  PlotColorOption,
  PlotRecord,
  PlotStatus,
  PublicConfig,
  PublicPlotRecord,
  SiteVisitRecord,
};

export interface VersionedPlotRecord extends PlotRecord {
  rowVersion: number;
}

export interface StoredSettings {
  pricingVisible: boolean;
  plotColors: PlotColorOption[];
  whatsappNumber: string;
  contactPhone: string;
  contactEmail: string;
  reraRegistrationNo: string;
  reraNote: string;
  updatedAt: string;
}

export interface AdminUserRecord {
  id: string;
  email: string | null;
  displayName: string;
  role: 'super_admin' | 'admin' | 'viewer';
  passwordHash: string | null;
  passwordVersion: number;
  isActive: boolean;
  failedAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSessionRecord {
  tokenHash: string;
  adminUserId: string;
  passwordVersion: number;
  createdAt: string;
  expiresAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
}

export interface PlotQueryFilters {
  search?: string;
  status?: string;
  zone?: string;
  colorKey?: string;
  premiumOnly?: boolean;
  minArea?: number;
  maxArea?: number;
  minBudget?: number;
  maxBudget?: number;
  sort?: string;
}

export interface CrmSyncResult {
  status: 'synced' | 'failed' | 'not_configured';
  contactId?: string;
  error?: string;
}
