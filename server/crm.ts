import type { EnquiryRecord, SiteVisitRecord } from '../src/shared/types.ts';

export interface CrmSyncResult {
  status: 'synced' | 'failed' | 'not_configured';
  contactId?: string;
  error?: string;
}

export function isGhlConfigured(): boolean {
  return Boolean(
    process.env.GHL_API_KEY &&
      process.env.GHL_API_KEY.trim().length > 8 &&
      process.env.GHL_LOCATION_ID &&
      process.env.GHL_LOCATION_ID.trim().length > 4
  );
}

/**
 * Syncs an enquiry lead to GoHighLevel (LeadConnector v2 API).
 * Server-side credentials only; never exposed to browser clients.
 */
export async function syncEnquiryToGhl(enquiry: EnquiryRecord): Promise<CrmSyncResult> {
  if (!isGhlConfigured()) {
    return { status: 'not_configured' };
  }

  const apiKey = process.env.GHL_API_KEY!.trim();
  const locationId = process.env.GHL_LOCATION_ID!.trim();

  const tags = [
    'mayur-vantara',
    'website-enquiry',
    ...enquiry.plotNumbers.map((n) => `plot-${n}`),
  ];
  if (enquiry.isHotLead) tags.push('hot-lead');

  const nameParts = enquiry.fullName.trim().split(/\s+/);
  const firstName = nameParts[0] || enquiry.fullName;
  const lastName = nameParts.slice(1).join(' ');

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch('https://services.leadconnectorhq.com/contacts/upsert', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Version: '2021-07-28',
      },
      body: JSON.stringify({
        locationId,
        firstName,
        lastName,
        name: enquiry.fullName,
        email: enquiry.email,
        phone: enquiry.phone,
        source: 'Mayur Vantara Website',
        tags,
        customFields: [
          {
            key: 'project_name',
            field_value: 'Mayur Vantara',
          },
          {
            key: 'interested_plots',
            field_value: enquiry.plotNumbers.join(', ') || 'General',
          },
          {
            key: 'enquiry_message',
            field_value: enquiry.message || '',
          },
        ],
      }),
    });
    clearTimeout(timeout);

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
  }
}

export async function syncSiteVisitToGhl(visit: SiteVisitRecord): Promise<CrmSyncResult> {
  if (!isGhlConfigured()) {
    return { status: 'not_configured' };
  }

  const apiKey = process.env.GHL_API_KEY!.trim();
  const locationId = process.env.GHL_LOCATION_ID!.trim();

  const tags = [
    'mayur-vantara',
    'site-visit-booking',
    ...visit.plotNumbers.map((n) => `plot-${n}`),
  ];
  if (visit.isHotLead) tags.push('hot-lead');

  const nameParts = visit.fullName.trim().split(/\s+/);
  const firstName = nameParts[0] || visit.fullName;
  const lastName = nameParts.slice(1).join(' ');

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch('https://services.leadconnectorhq.com/contacts/upsert', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Version: '2021-07-28',
      },
      body: JSON.stringify({
        locationId,
        firstName,
        lastName,
        name: visit.fullName,
        email: visit.email,
        phone: visit.phone,
        source: 'Mayur Vantara Site Visit',
        tags,
        customFields: [
          {
            key: 'preferred_visit_date',
            field_value: `${visit.preferredDate} ${visit.preferredTimeSlot}`,
          },
          {
            key: 'interested_plots',
            field_value: visit.plotNumbers.join(', ') || 'General',
          },
        ],
      }),
    });
    clearTimeout(timeout);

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
  }
}
