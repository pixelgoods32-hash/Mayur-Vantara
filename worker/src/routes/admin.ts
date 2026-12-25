import { Hono } from 'hono';
import { TOTAL_PLOTS } from '../constants.ts';
import { isGhlConfigured, syncEnquiryToGhl, type FetchImpl } from '../crm/ghl.ts';
import type { AppContextEnv } from '../env.ts';
import { createRequireAdmin } from '../middleware/auth.ts';
import { readJsonBodySafe, verifyCsrfOrigin } from '../middleware/security.ts';
import { createD1Repositories } from '../repositories/d1/index.ts';
import {
  bulkPlotSchema,
  patchEnquirySchema,
  patchPlotSchema,
  patchVisitSchema,
  sanitizePlainText,
  settingsSchema,
} from '../schemas/validation.ts';

export function createAdminRoutes(options?: {
  crmFetch?: FetchImpl;
  jwksFetch?: typeof fetch;
}) {
  const app = new Hono<AppContextEnv>();
  const requireAdmin = createRequireAdmin({ jwksFetch: options?.jwksFetch });
  const actorUserId = (admin?: { userId: string; authMode: 'cloudflare_access' | 'password' }) =>
    admin?.authMode === 'password' ? admin.userId : undefined;

  app.use('*', requireAdmin, verifyCsrfOrigin);

  app.get('/plots', async (c) => {
    const repos = createD1Repositories(c.env.DB);
    const [plots, settings] = await Promise.all([repos.plots.getAll(), repos.settings.get()]);
    return c.json({
      plots,
      pricingVisible: settings.pricingVisible,
      plotColors: settings.plotColors,
    });
  });

  app.patch('/plots/:plotNumber', async (c) => {
    const num = Number(c.req.param('plotNumber'));
    if (!Number.isInteger(num) || num < 1 || num > TOTAL_PLOTS) {
      return c.json({ error: 'Invalid plot number.' }, 400);
    }

    const bodyRes = await readJsonBodySafe(c.req.raw);
    if (!bodyRes.ok) return c.json({ error: bodyRes.error }, bodyRes.status);

    const parsed = patchPlotSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' }, 400);
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const repos = createD1Repositories(c.env.DB);
    const result = await repos.plots.updatePlot(
      num,
      {
        status: d.status,
        colorKey: d.colorKey,
        pricePerSqYd: d.pricePerSqYd,
        dimensionsLabel:
          d.dimensionsLabel !== undefined ? sanitizePlainText(d.dimensionsLabel, 80) : undefined,
        isPremium: d.isPremium,
        privateNotes:
          d.privateNotes !== undefined ? sanitizePlainText(d.privateNotes, 1000) : undefined,
        expectedRowVersion: d.rowVersion,
      },
      now
    );

    if (!result.ok) {
      if (result.reason === 'not_found') {
        return c.json({ error: 'Plot not found.' }, 404);
      }
      return c.json(
        { error: 'Plot was modified by another session. Reload and retry your update.' },
        409
      );
    }

    await repos.audit.append({
      timestamp: now,
      actorUserId: actorUserId(c.get('admin')),
      action: 'PLOT_UPDATED',
      entityType: 'plot',
      entityId: String(num),
      detail: `Plot #${num} updated (status: ${result.plot.status}, color: ${result.plot.colorKey}, v${result.plot.rowVersion})`,
      requestId: c.get('requestId'),
    });

    return c.json(result.plot);
  });

  app.post('/plots/bulk', async (c) => {
    const bodyRes = await readJsonBodySafe(c.req.raw);
    if (!bodyRes.ok) return c.json({ error: bodyRes.error }, bodyRes.status);

    const parsed = bulkPlotSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message || 'Invalid bulk update.' }, 400);
    }

    const now = new Date().toISOString();
    const repos = createD1Repositories(c.env.DB);
    const count = await repos.plots.bulkUpdate(parsed.data, now);

    await repos.audit.append({
      timestamp: now,
      actorUserId: actorUserId(c.get('admin')),
      action: 'BULK_PLOT_UPDATE',
      entityType: 'plot',
      detail: `Bulk updated ${count} plot(s).`,
      requestId: c.get('requestId'),
    });

    return c.json({ ok: true, updatedCount: count });
  });

  app.get('/enquiries', async (c) => {
    const repos = createD1Repositories(c.env.DB);
    const enquiries = await repos.enquiries.list();
    return c.json({ enquiries });
  });

  app.patch('/enquiries/:id', async (c) => {
    const bodyRes = await readJsonBodySafe(c.req.raw);
    if (!bodyRes.ok) return c.json({ error: bodyRes.error }, bodyRes.status);

    const parsed = patchEnquirySchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message || 'Invalid enquiry update.' }, 400);
    }

    const now = new Date().toISOString();
    const repos = createD1Repositories(c.env.DB);
    const updated = await repos.enquiries.update(
      c.req.param('id'),
      {
        followUpStatus: parsed.data.followUpStatus,
        isHotLead: parsed.data.isHotLead,
        adminNotes:
          parsed.data.adminNotes !== undefined
            ? sanitizePlainText(parsed.data.adminNotes, 1000)
            : undefined,
      },
      now
    );

    if (!updated) {
      return c.json({ error: 'Enquiry not found.' }, 404);
    }

    await repos.audit.append({
      timestamp: now,
      actorUserId: actorUserId(c.get('admin')),
      action: 'ENQUIRY_UPDATED',
      entityType: 'enquiry',
      entityId: updated.id,
      detail: `Enquiry updated (status: ${updated.followUpStatus}).`,
      requestId: c.get('requestId'),
    });

    return c.json(updated);
  });

  app.post('/enquiries/:id/sync', async (c) => {
    const repos = createD1Repositories(c.env.DB);
    const item = await repos.enquiries.findById(c.req.param('id'));
    if (!item) {
      return c.json({ error: 'Enquiry not found.' }, 404);
    }

    const syncResult = await syncEnquiryToGhl(c.env, item, options?.crmFetch);
    const now = new Date().toISOString();
    const updated = await repos.enquiries.updateCrmSync(item.id, syncResult, true, now);

    await repos.audit.append({
      timestamp: now,
      actorUserId: actorUserId(c.get('admin')),
      action: 'CRM_SYNC_RETRY',
      entityType: 'enquiry',
      entityId: item.id,
      detail: `CRM sync retry status: ${syncResult.status}.`,
      requestId: c.get('requestId'),
    });

    return c.json({ ok: true, enquiry: updated, syncResult });
  });

  app.get('/site-visits', async (c) => {
    const repos = createD1Repositories(c.env.DB);
    const siteVisits = await repos.siteVisits.list();
    return c.json({ siteVisits });
  });

  app.patch('/site-visits/:id', async (c) => {
    const bodyRes = await readJsonBodySafe(c.req.raw);
    if (!bodyRes.ok) return c.json({ error: bodyRes.error }, bodyRes.status);

    const parsed = patchVisitSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message || 'Invalid visit update.' }, 400);
    }

    const now = new Date().toISOString();
    const repos = createD1Repositories(c.env.DB);
    const updated = await repos.siteVisits.update(
      c.req.param('id'),
      {
        status: parsed.data.status,
        notes:
          parsed.data.notes !== undefined ? sanitizePlainText(parsed.data.notes, 800) : undefined,
      },
      now
    );

    if (!updated) {
      return c.json({ error: 'Site visit not found.' }, 404);
    }

    await repos.audit.append({
      timestamp: now,
      actorUserId: actorUserId(c.get('admin')),
      action: 'SITE_VISIT_UPDATED',
      entityType: 'site_visit',
      entityId: updated.id,
      detail: `Site visit updated (status: ${updated.status}).`,
      requestId: c.get('requestId'),
    });

    return c.json(updated);
  });

  app.get('/settings', async (c) => {
    const repos = createD1Repositories(c.env.DB);
    const settings = await repos.settings.get();
    return c.json({
      pricingVisible: settings.pricingVisible,
      plotColors: settings.plotColors,
      whatsappNumber: settings.whatsappNumber,
      contactPhone: settings.contactPhone,
      contactEmail: settings.contactEmail,
      reraRegistrationNo: settings.reraRegistrationNo,
      reraNote: settings.reraNote,
      ghlConfigured: isGhlConfigured(c.env),
    });
  });

  app.patch('/settings', async (c) => {
    const bodyRes = await readJsonBodySafe(c.req.raw);
    if (!bodyRes.ok) return c.json({ error: bodyRes.error }, bodyRes.status);

    const parsed = settingsSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message || 'Invalid settings payload.' }, 400);
    }

    const d = parsed.data;
    const now = new Date().toISOString();
    const repos = createD1Repositories(c.env.DB);
    const updated = await repos.settings.update(
      {
        pricingVisible: d.pricingVisible,
        plotColors: d.plotColors,
        whatsappNumber:
          d.whatsappNumber !== undefined ? sanitizePlainText(d.whatsappNumber, 24) : undefined,
        contactPhone:
          d.contactPhone !== undefined ? sanitizePlainText(d.contactPhone, 24) : undefined,
        contactEmail:
          d.contactEmail !== undefined ? sanitizePlainText(d.contactEmail, 160) : undefined,
        reraRegistrationNo:
          d.reraRegistrationNo !== undefined
            ? sanitizePlainText(d.reraRegistrationNo, 120)
            : undefined,
        reraNote: d.reraNote !== undefined ? sanitizePlainText(d.reraNote, 1200) : undefined,
      },
      now
    );

    await repos.audit.append({
      timestamp: now,
      actorUserId: actorUserId(c.get('admin')),
      action: 'SETTINGS_UPDATED',
      entityType: 'settings',
      entityId: '1',
      detail: `Settings updated (pricingVisible: ${updated.pricingVisible}, colors: ${updated.plotColors.length}).`,
      requestId: c.get('requestId'),
    });

    return c.json({
      pricingVisible: updated.pricingVisible,
      plotColors: updated.plotColors,
      whatsappNumber: updated.whatsappNumber,
      contactPhone: updated.contactPhone,
      contactEmail: updated.contactEmail,
      reraRegistrationNo: updated.reraRegistrationNo,
      reraNote: updated.reraNote,
      ghlConfigured: isGhlConfigured(c.env),
    });
  });

  app.get('/audit', async (c) => {
    const repos = createD1Repositories(c.env.DB);
    const auditLog = await repos.audit.list(250);
    return c.json({ auditLog });
  });

  return app;
}
