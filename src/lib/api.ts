import type {
  AuditLogEntry,
  EnquiryRecord,
  PlotColorKey,
  PlotColorOption,
  PlotRecord,
  PlotStatus,
  ProjectDefaultViewMode,
  ProjectStatus,
  PublicConfig,
  PublicPlotRecord,
  PublicProjectRecord,
  SiteVisitRecord,
} from '../shared/types.ts';

export interface MasterPlanApiPlot extends PublicPlotRecord {
  x: number;
  y: number;
  w: number;
  h: number;
  isStarred: boolean;
}

export interface PlotsApiResponse {
  summary: {
    total: number;
    available: number;
    reserved: number;
    sold: number;
    pricingVisible: boolean;
  };
  totalMatched: number;
  plots: PublicPlotRecord[];
}

export interface MasterPlanApiResponse {
  pricingVisible: boolean;
  plotColors: PlotColorOption[];
  plots: MasterPlanApiPlot[];
}

// In-memory admin token fallback paired with HttpOnly cookie
let memoryAdminToken: string | null = null;

export function setMemoryAdminToken(token: string | null) {
  memoryAdminToken = token;
}

function buildHeaders(includeJson = true): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'MayurVantara',
  };
  if (includeJson) headers['Content-Type'] = 'application/json';
  if (memoryAdminToken) headers['Authorization'] = `Bearer ${memoryAdminToken}`;
  return headers;
}

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : null) || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export async function fetchPublicConfig(): Promise<PublicConfig> {
  const res = await fetch(apiUrl('/api/config'), { credentials: 'same-origin' });
  return handleJson<PublicConfig>(res);
}

export async function fetchPlots(params?: Record<string, string | number | boolean | undefined>): Promise<PlotsApiResponse> {
  const qs = new URLSearchParams();
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '' && v !== 'all') qs.set(k, String(v));
    }
  }
  const url = apiUrl(`/api/plots${qs.toString() ? `?${qs.toString()}` : ''}`);
  const res = await fetch(url, { credentials: 'same-origin' });
  return handleJson<PlotsApiResponse>(res);
}

export async function fetchMasterPlan(): Promise<MasterPlanApiResponse> {
  const res = await fetch(apiUrl('/api/master-plan'), { credentials: 'same-origin' });
  return handleJson<MasterPlanApiResponse>(res);
}

export async function fetchPublicProjects(): Promise<{ projects: PublicProjectRecord[] }> {
  const res = await fetch(apiUrl('/api/projects'), { credentials: 'same-origin' });
  return handleJson<{ projects: PublicProjectRecord[] }>(res);
}

export async function fetchPublicProjectPlots(
  projectId: string
): Promise<{ projectId: string; pricingVisible: boolean; plots: PublicPlotRecord[] }> {
  const res = await fetch(apiUrl(`/api/projects/${encodeURIComponent(projectId)}/plots`), {
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function submitEnquiry(payload: {
  fullName: string;
  phone: string;
  email: string;
  plotNumbers: number[];
  message: string;
  budgetRange?: string;
  preferredContact: 'phone' | 'whatsapp' | 'email';
  website_url?: string;
}): Promise<{ ok: boolean; id: string; message: string }> {
  const res = await fetch(apiUrl('/api/enquiries'), {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function submitSiteVisit(payload: {
  fullName: string;
  phone: string;
  email: string;
  preferredDate: string;
  preferredTimeSlot: string;
  visitorsCount: number;
  plotNumbers: number[];
  pickupCity?: string;
  notes: string;
  website_url?: string;
}): Promise<{ ok: boolean; id: string; message: string }> {
  const res = await fetch(apiUrl('/api/site-visits'), {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

// Admin API helpers
export async function fetchAdminAuthStatus(): Promise<{
  authMode?: 'cloudflare_access' | 'password';
  setupRequired: boolean;
  envManaged: boolean;
  ghlConfigured?: boolean;
}> {
  const res = await fetch(apiUrl('/api/admin/auth/status'), { credentials: 'same-origin' });
  return handleJson(res);
}

export async function fetchAdminMe(): Promise<{
  authenticated: boolean;
  authMode?: 'cloudflare_access' | 'password';
  email?: string | null;
  role?: string;
  envManaged: boolean;
  ghlConfigured: boolean;
  passwordVersion: number;
}> {
  const res = await fetch(apiUrl('/api/admin/auth/me'), {
    credentials: 'same-origin',
    headers: buildHeaders(false),
  });
  return handleJson(res);
}

export async function setupAdminPassword(password: string): Promise<{ ok: boolean; token: string }> {
  const res = await fetch('/api/admin/auth/setup', {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify({ password }),
  });
  const data = await handleJson<{ ok: boolean; token: string }>(res);
  setMemoryAdminToken(data.token);
  return data;
}

export async function loginAdmin(password: string): Promise<{ ok: boolean; token: string }> {
  const res = await fetch('/api/admin/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify({ password }),
  });
  const data = await handleJson<{ ok: boolean; token: string }>(res);
  setMemoryAdminToken(data.token);
  return data;
}

export async function logoutAdmin(): Promise<void> {
  await fetch('/api/admin/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(true),
  }).catch(() => undefined);
  setMemoryAdminToken(null);
}

export async function changeAdminPassword(currentPassword: string, newPassword: string): Promise<{ ok: boolean; message: string }> {
  const res = await fetch('/api/admin/auth/change-password', {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await handleJson<{ ok: boolean; message: string }>(res);
  setMemoryAdminToken(null);
  return data;
}

export async function fetchAdminPlots(): Promise<{
  plots: PlotRecord[];
  pricingVisible: boolean;
  plotColors: PlotColorOption[];
}> {
  const res = await fetch('/api/admin/plots', {
    credentials: 'same-origin',
    headers: buildHeaders(false),
  });
  return handleJson(res);
}

export async function updateAdminPlot(
  plotNumber: number,
  patch: Partial<{
    status: PlotStatus;
    colorKey: PlotColorKey;
    pricePerSqYd: number | null;
    dimensionsLabel: string;
    isPremium: boolean;
    privateNotes: string;
  }>
): Promise<PlotRecord> {
  const res = await fetch(`/api/admin/plots/${plotNumber}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify(patch),
  });
  return handleJson(res);
}

export async function bulkUpdateAdminPlots(payload: {
  plotNumbers: number[];
  status?: PlotStatus;
  colorKey?: PlotColorKey;
  pricePerSqYd?: number | null;
}): Promise<{ ok: boolean; updatedCount: number }> {
  const res = await fetch('/api/admin/plots/bulk', {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function fetchAdminEnquiries(): Promise<{ enquiries: EnquiryRecord[] }> {
  const res = await fetch('/api/admin/enquiries', {
    credentials: 'same-origin',
    headers: buildHeaders(false),
  });
  return handleJson(res);
}

export async function updateAdminEnquiry(
  id: string,
  patch: Partial<Pick<EnquiryRecord, 'followUpStatus' | 'isHotLead' | 'adminNotes'>>
): Promise<EnquiryRecord> {
  const res = await fetch(`/api/admin/enquiries/${id}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify(patch),
  });
  return handleJson(res);
}

export async function retryEnquirySync(id: string): Promise<{ ok: boolean; enquiry: EnquiryRecord }> {
  const res = await fetch(`/api/admin/enquiries/${id}/sync`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(true),
  });
  return handleJson(res);
}

export async function fetchAdminSiteVisits(): Promise<{ siteVisits: SiteVisitRecord[] }> {
  const res = await fetch('/api/admin/site-visits', {
    credentials: 'same-origin',
    headers: buildHeaders(false),
  });
  return handleJson(res);
}

export async function updateAdminSiteVisit(
  id: string,
  patch: Partial<Pick<SiteVisitRecord, 'status' | 'notes'>>
): Promise<SiteVisitRecord> {
  const res = await fetch(`/api/admin/site-visits/${id}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify(patch),
  });
  return handleJson(res);
}

export interface AdminSettingsPayload {
  pricingVisible: boolean;
  plotColors: PlotColorOption[];
  whatsappNumber: string;
  contactPhone: string;
  contactEmail: string;
  reraRegistrationNo: string;
  reraNote: string;
  ghlConfigured: boolean;
}

export async function fetchAdminSettings(): Promise<AdminSettingsPayload> {
  const res = await fetch('/api/admin/settings', {
    credentials: 'same-origin',
    headers: buildHeaders(false),
  });
  return handleJson(res);
}

export async function updateAdminSettings(
  patch: Partial<Omit<AdminSettingsPayload, 'ghlConfigured'>>
): Promise<AdminSettingsPayload> {
  const res = await fetch('/api/admin/settings', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify(patch),
  });
  return handleJson(res);
}

export async function fetchAdminAudit(): Promise<{ auditLog: AuditLogEntry[] }> {
  const res = await fetch('/api/admin/audit', {
    credentials: 'same-origin',
    headers: buildHeaders(false),
  });
  return handleJson(res);
}

export interface ProjectUpsertPayload {
  name: string;
  regionLabel: string;
  corridorNote?: string;
  summary?: string;
  status: ProjectStatus;
  coordinates: { lat: number; lng: number };
  zoomTarget: number;
  defaultViewMode?: ProjectDefaultViewMode;
  rotationDeg?: number;
  scaleMultiplier?: number;
}

export async function fetchAdminProjects(): Promise<{ projects: PublicProjectRecord[] }> {
  const res = await fetch('/api/admin/projects', {
    credentials: 'same-origin',
    headers: buildHeaders(false),
  });
  return handleJson(res);
}

export async function createAdminProject(
  payload: ProjectUpsertPayload
): Promise<PublicProjectRecord> {
  const res = await fetch('/api/admin/projects', {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function updateAdminProject(
  projectId: string,
  patch: Partial<ProjectUpsertPayload & { planImageAspect: number | null }>
): Promise<PublicProjectRecord> {
  const res = await fetch(`/api/admin/projects/${encodeURIComponent(projectId)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify(patch),
  });
  return handleJson(res);
}

export async function deleteAdminProject(projectId: string): Promise<{ ok: boolean; id: string }> {
  const res = await fetch(`/api/admin/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: buildHeaders(true),
  });
  return handleJson(res);
}

export async function uploadAdminProjectPlanImage(
  projectId: string,
  dataUrl: string,
  aspectRatio?: number
): Promise<PublicProjectRecord> {
  const res = await fetch(`/api/admin/projects/${encodeURIComponent(projectId)}/plan-image`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify({ dataUrl, aspectRatio }),
  });
  return handleJson(res);
}

export async function deleteAdminProjectPlanImage(
  projectId: string
): Promise<PublicProjectRecord> {
  const res = await fetch(`/api/admin/projects/${encodeURIComponent(projectId)}/plan-image`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: buildHeaders(true),
  });
  return handleJson(res);
}

export async function fetchAdminProjectPlots(projectId: string): Promise<{
  project: PublicProjectRecord;
  plots: PlotRecord[];
  pricingVisible: boolean;
  plotColors: PlotColorOption[];
}> {
  const res = await fetch(`/api/admin/projects/${encodeURIComponent(projectId)}/plots`, {
    credentials: 'same-origin',
    headers: buildHeaders(false),
  });
  return handleJson(res);
}

export async function createAdminProjectPlots(
  projectId: string,
  payload: {
    startPlotNumber: number;
    endPlotNumber?: number;
    areaSqYd: number;
    zone: string;
    roadWidthMtr: number;
    dimensionsLabel?: string;
    status: PlotStatus;
    colorKey: PlotColorKey;
    pricePerSqYd?: number | null;
    isPremium?: boolean;
  }
): Promise<{ ok: boolean; added: number; total: number }> {
  const res = await fetch(`/api/admin/projects/${encodeURIComponent(projectId)}/plots`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function updateAdminProjectPlot(
  projectId: string,
  plotNumber: number,
  patch: Partial<{
    status: PlotStatus;
    colorKey: PlotColorKey;
    pricePerSqYd: number | null;
    dimensionsLabel: string;
    isPremium: boolean;
    privateNotes: string;
  }>
): Promise<PlotRecord> {
  const res = await fetch(
    `/api/admin/projects/${encodeURIComponent(projectId)}/plots/${plotNumber}`,
    {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: buildHeaders(true),
      body: JSON.stringify(patch),
    }
  );
  return handleJson(res);
}

export async function deleteAdminProjectPlot(
  projectId: string,
  plotNumber: number
): Promise<{ ok: boolean; plotNumber: number }> {
  const res = await fetch(
    `/api/admin/projects/${encodeURIComponent(projectId)}/plots/${plotNumber}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: buildHeaders(true),
    }
  );
  return handleJson(res);
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}
