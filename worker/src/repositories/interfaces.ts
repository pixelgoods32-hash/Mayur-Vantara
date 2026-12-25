import type {
  AdminSessionRecord,
  AdminUserRecord,
  AuditLogEntry,
  CrmSyncResult,
  EnquiryRecord,
  PlotColorKey,
  PlotColorOption,
  PlotStatus,
  SiteVisitRecord,
  StoredSettings,
  VersionedPlotRecord,
} from '../types.ts';

export interface PlotPatchInput {
  status?: PlotStatus;
  colorKey?: PlotColorKey;
  pricePerSqYd?: number | null;
  dimensionsLabel?: string;
  isPremium?: boolean;
  privateNotes?: string;
  expectedRowVersion?: number;
}

export interface BulkPlotInput {
  plotNumbers: number[];
  status?: PlotStatus;
  colorKey?: PlotColorKey;
  pricePerSqYd?: number | null;
}

export interface PlotRepository {
  getAll(): Promise<VersionedPlotRecord[]>;
  getByNumber(plotNumber: number): Promise<VersionedPlotRecord | null>;
  getByNumbers(plotNumbers: number[]): Promise<VersionedPlotRecord[]>;
  count(): Promise<number>;
  updatePlot(plotNumber: number, patch: PlotPatchInput, nowIso: string): Promise<
    | { ok: true; plot: VersionedPlotRecord }
    | { ok: false; reason: 'not_found' | 'version_conflict' }
  >;
  bulkUpdate(input: BulkPlotInput, nowIso: string): Promise<number>;
}

export interface SettingsRepository {
  get(): Promise<StoredSettings>;
  update(
    patch: Partial<{
      pricingVisible: boolean;
      plotColors: PlotColorOption[];
      whatsappNumber: string;
      contactPhone: string;
      contactEmail: string;
      reraRegistrationNo: string;
      reraNote: string;
    }>,
    nowIso: string
  ): Promise<StoredSettings>;
}

export interface CreateEnquiryResult {
  status: 'created' | 'duplicate' | 'sold_conflict';
  enquiry?: EnquiryRecord;
  soldPlots?: number[];
}

export interface EnquiryRepository {
  list(): Promise<EnquiryRecord[]>;
  findById(id: string): Promise<EnquiryRecord | null>;
  findByIdempotencyKey(key: string): Promise<EnquiryRecord | null>;
  createIfPlotsNotSold(
    record: EnquiryRecord,
    idempotencyKey?: string
  ): Promise<CreateEnquiryResult>;
  update(
    id: string,
    patch: Partial<Pick<EnquiryRecord, 'followUpStatus' | 'isHotLead' | 'adminNotes'>>,
    nowIso: string
  ): Promise<EnquiryRecord | null>;
  updateCrmSync(id: string, result: CrmSyncResult, incrementAttempt: boolean, nowIso: string): Promise<EnquiryRecord | null>;
}

export interface CreateSiteVisitResult {
  status: 'created' | 'duplicate' | 'sold_conflict';
  visit?: SiteVisitRecord;
  soldPlots?: number[];
}

export interface SiteVisitRepository {
  list(): Promise<SiteVisitRecord[]>;
  findById(id: string): Promise<SiteVisitRecord | null>;
  findByIdempotencyKey(key: string): Promise<SiteVisitRecord | null>;
  createIfPlotsNotSold(
    record: SiteVisitRecord,
    idempotencyKey?: string
  ): Promise<CreateSiteVisitResult>;
  update(
    id: string,
    patch: Partial<Pick<SiteVisitRecord, 'status' | 'notes'>>,
    nowIso: string
  ): Promise<SiteVisitRecord | null>;
  updateCrmSync(id: string, result: CrmSyncResult, incrementAttempt: boolean, nowIso: string): Promise<SiteVisitRecord | null>;
}

export interface AdminRepository {
  findUserById(id: string): Promise<AdminUserRecord | null>;
  ensurePrimaryUser(nowIso: string): Promise<AdminUserRecord>;
  setPasswordHash(
    userId: string,
    passwordHash: string,
    nowIso: string,
    onlyIfUnset: boolean
  ): Promise<{ ok: boolean; user: AdminUserRecord | null }>;
  recordFailedLogin(userId: string, maxAttempts: number, lockoutMs: number, nowIso: string): Promise<AdminUserRecord>;
  recordSuccessfulLogin(userId: string, nowIso: string): Promise<void>;
  createSession(session: AdminSessionRecord, maxActivePerUser: number): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<AdminSessionRecord | null>;
  revokeSession(tokenHash: string): Promise<void>;
  revokeAllUserSessions(userId: string): Promise<void>;
  pruneExpiredSessions(nowIso: string): Promise<void>;
}

export interface AuditRepository {
  append(entry: Omit<AuditLogEntry, 'id'> & { actorUserId?: string; entityType?: string; entityId?: string; requestId?: string }): Promise<void>;
  list(limit?: number): Promise<AuditLogEntry[]>;
}

export interface WorkerRepositories {
  plots: PlotRepository;
  settings: SettingsRepository;
  enquiries: EnquiryRepository;
  siteVisits: SiteVisitRepository;
  admin: AdminRepository;
  audit: AuditRepository;
}
