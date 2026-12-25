import type { WorkerEnv } from '../env.ts';
import type { CrmSyncResult, EnquiryRecord, SiteVisitRecord } from '../types.ts';

export type FetchImpl = typeof fetch;

export function isGhlConfigured(env: Pick<WorkerEnv, 'GHL_API_KEY' | 'GHL_LOCATION_ID'>): boolean {
  return Boolean(
    env.GHL_API_KEY &&
      env.GHL_API_KEY.trim().length > 8 &&
      env.GHL_LOCATION_ID &&
      env.GHL_LOCATION_ID.trim().length > 4
  );
}

/**
 * Workers-compatible GoHighLevel (LeadConnector v2 contacts/upsert) adapter.
 * - Uses Web-standard fetch + AbortController with guaranteed finally cleanup.
 * - Preserves exact field mappings and payload structure from server/crm.ts.
 * - Supports injectable fetchImpl for safe unit testing without touching live CRM.
 */
async function postUpsertContact(
  env: Pick<WorkerEnv, 'GHL_API_KEY' | 'GHL_LOCATION_ID'>,
  payload: Record<string, unknown>,
  fetchImpl: FetchImpl = fetch,
  timeoutMs = 8000
): Promise<CrmSyncResult> {
  if (!isGhlConfigured(env)) {
    return { status: 'not_configured' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl('https://services.leadconnectorhq.com/contacts/upsert', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${env.GHL_API_KEY!.trim()}`,
        'Content-Type': 'application/json',
        Version: '2021-07-28',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      return {
        status: 'failed',
        error: `CRM HTTP ${response.status}${text ? `: ${text.slice(0, 140)}` : ''}`,
      };
    }

    const data = (await response.json().catch(() => ({}))) as {
      contact?: { id?: string };
      id?: string;
    };
    return {
      status: 'synced',
      contactId: data.contact?.id || data.id,
    };
  } catch (err) {
    return {
      status: 'failed',
      error: err instanceof Error ? err.message.slice(0, 160) : 'Network error',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function syncEnquiryToGhl(
  env: Pick<WorkerEnv, 'GHL_API_KEY' | 'GHL_LOCATION_ID'>,
  enquiry: EnquiryRecord,
  fetchImpl: FetchImpl = fetch
): Promise<CrmSyncResult> {
  if (!isGhlConfigured(env)) return { status: 'not_configured' };

  const tags = [
    'mayur-vantara',
    'website-enquiry',
    ...enquiry.plotNumbers.map((n) => `plot-${n}`),
  ];
  if (enquiry.isHotLead) tags.push('hot-lead');

  const nameParts = enquiry.fullName.trim().split(/\s+/);
  const firstName = nameParts[0] || enquiry.fullName;
  const lastName = nameParts.slice(1).join(' ');

  return postUpsertContact(
    env,
    {
      locationId: env.GHL_LOCATION_ID!.trim(),
      firstName,
      lastName,
      name: enquiry.fullName,
      email: enquiry.email,
      phone: enquiry.phone,
      source: 'Mayur Vantara Website',
      tags,
      customFields: [
        { key: 'project_name', field_value: 'Mayur Vantara' },
        { key: 'interested_plots', field_value: enquiry.plotNumbers.join(', ') || 'General' },
        { key: 'enquiry_message', field_value: enquiry.message || '' },
      ],
    },
    fetchImpl
  );
}

export async function syncSiteVisitToGhl(
  env: Pick<WorkerEnv, 'GHL_API_KEY' | 'GHL_LOCATION_ID'>,
  visit: SiteVisitRecord,
  fetchImpl: FetchImpl = fetch
): Promise<CrmSyncResult> {
  if (!isGhlConfigured(env)) return { status: 'not_configured' };

  const tags = [
    'mayur-vantara',
    'site-visit-booking',
    ...visit.plotNumbers.map((n) => `plot-${n}`),
  ];
  if (visit.isHotLead) tags.push('hot-lead');

  const nameParts = visit.fullName.trim().split(/\s+/);
  const firstName = nameParts[0] || visit.fullName;
  const lastName = nameParts.slice(1).join(' ');

  return postUpsertContact(
    env,
    {
      locationId: env.GHL_LOCATION_ID!.trim(),
      firstName,
      lastName,
      name: visit.fullName,
      email: visit.email,
      phone: visit.phone,
      source: 'Mayur Vantara Site Visit',
      tags,
      customFields: [
        { key: 'preferred_visit_date', field_value: `${visit.preferredDate} ${visit.preferredTimeSlot}` },
        { key: 'interested_plots', field_value: visit.plotNumbers.join(', ') || 'General' },
      ],
    },
    fetchImpl
  );
}
