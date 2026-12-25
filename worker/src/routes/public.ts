import { Hono } from 'hono';
import { MASTER_PLAN_DATA } from '../../../src/shared/masterPlanLayout.ts';
import { PROJECT_NAME, TOTAL_PLOTS } from '../constants.ts';
import { syncEnquiryToGhl, syncSiteVisitToGhl, type FetchImpl } from '../crm/ghl.ts';
import type { AppContextEnv } from '../env.ts';
import { createD1RateLimiter } from '../middleware/rateLimit.ts';
import { logEvent, readJsonBodySafe } from '../middleware/security.ts';
import { createD1Repositories } from '../repositories/d1/index.ts';
import { enquirySchema, sanitizePlainText, siteVisitSchema } from '../schemas/validation.ts';
import { evaluateHotLead } from '../services/leadService.ts';
import { filterAndSortPublicPlots, toPublicConfig, toPublicPlot } from '../services/plotService.ts';
import type { EnquiryRecord, SiteVisitRecord } from '../types.ts';

export function createPublicRoutes(options?: { crmFetch?: FetchImpl }) {
  const app = new Hono<AppContextEnv>();
  const leadLimiter = createD1RateLimiter({
    bucketPrefix: 'lead',
    windowMs: 10 * 60 * 1000,
    max: 15,
    message: 'Too many submissions. Please wait a few minutes and try again.',
  });

  app.get('/health', async (c) => {
    const repos = createD1Repositories(c.env.DB);
    try {
      const plotCount = await repos.plots.count();
      return c.json({ ok: true, project: PROJECT_NAME, totalPlots: plotCount });
    } catch {
      return c.json({ ok: false, error: 'Database unavailable.' }, 503);
    }
  });

  app.get('/config', async (c) => {
    const repos = createD1Repositories(c.env.DB);
    const settings = await repos.settings.get();
    return c.json(toPublicConfig(settings));
  });

  app.get('/plots', async (c) => {
    const repos = createD1Repositories(c.env.DB);
    const [allPlots, settings] = await Promise.all([repos.plots.getAll(), repos.settings.get()]);

    const parseOptNum = (v?: string) => {
      if (!v) return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };

    const result = filterAndSortPublicPlots(allPlots, settings, {
      search: c.req.query('search'),
      status: c.req.query('status'),
      zone: c.req.query('zone'),
      colorKey: c.req.query('colorKey'),
      premiumOnly: c.req.query('premiumOnly') === 'true',
      minArea: parseOptNum(c.req.query('minArea')),
      maxArea: parseOptNum(c.req.query('maxArea')),
      minBudget: parseOptNum(c.req.query('minBudget')),
      maxBudget: parseOptNum(c.req.query('maxBudget')),
      sort: c.req.query('sort'),
    });

    return c.json(result);
  });

  app.get('/plots/:plotNumber', async (c) => {
    const num = Number(c.req.param('plotNumber'));
    if (!Number.isInteger(num) || num < 1 || num > TOTAL_PLOTS) {
      return c.json({ error: 'Invalid plot number. Valid range is 1 to 852.' }, 400);
    }
    const repos = createD1Repositories(c.env.DB);
    const [plot, settings] = await Promise.all([
      repos.plots.getByNumber(num),
      repos.settings.get(),
    ]);
    if (!plot) {
      return c.json({ error: 'Plot not found.' }, 404);
    }
    return c.json(toPublicPlot(plot, settings));
  });

  app.get('/master-plan', async (c) => {
    const repos = createD1Repositories(c.env.DB);
    const [allPlots, settings] = await Promise.all([repos.plots.getAll(), repos.settings.get()]);
    const byNum = new Map(allPlots.map((p) => [p.plotNumber, p]));

    const plots = MASTER_PLAN_DATA.plots
      .map((rect) => {
        const record = byNum.get(rect.plotNumber);
        if (!record) return null;
        return {
          ...toPublicPlot(record, settings),
          x: rect.x,
          y: rect.y,
          w: rect.w,
          h: rect.h,
          isStarred: rect.isStarred,
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    return c.json({
      pricingVisible: settings.pricingVisible,
      plotColors: settings.plotColors,
      plots,
    });
  });

  app.post('/enquiries', leadLimiter, async (c) => {
    const bodyRes = await readJsonBodySafe(c.req.raw);
    if (!bodyRes.ok) {
      return c.json({ error: bodyRes.error }, bodyRes.status);
    }

    const parsed = enquirySchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return c.json(
        { error: parsed.error.issues[0]?.message || 'Please review the submitted details.' },
        400
      );
    }
    const input = parsed.data;

    // Honeypot check — silently accept bots without writing to D1 or CRM
    if (input.website_url && input.website_url.trim().length > 0) {
      return c.json({ ok: true, id: 'accepted' }, 201);
    }

    const repos = createD1Repositories(c.env.DB);
    const uniquePlots = Array.from(new Set(input.plotNumbers));
    const [settings, selectedPlots] = await Promise.all([
      repos.settings.get(),
      repos.plots.getByNumbers(uniquePlots),
    ]);

    // Validate every requested plot exists in D1
    if (selectedPlots.length !== uniquePlots.length) {
      const found = new Set(selectedPlots.map((p) => p.plotNumber));
      const missing = uniquePlots.filter((n) => !found.has(n));
      return c.json(
        { error: `Selected plot(s) #${missing.join(', #')} were not found.` },
        404
      );
    }

    const hot = evaluateHotLead({
      selectedPlots,
      message: input.message,
      isSiteVisit: false,
      budgetRange: input.budgetRange,
    });

    const now = new Date().toISOString();
    const idempotencyKey =
      c.req.header('idempotency-key')?.trim().slice(0, 120) || input.idempotencyKey;

    const record: EnquiryRecord = {
      id: crypto.randomUUID(),
      fullName: sanitizePlainText(input.fullName, 120),
      phone: sanitizePlainText(input.phone, 24),
      email: sanitizePlainText(input.email, 160),
      plotNumbers: uniquePlots,
      message: sanitizePlainText(input.message, 1000),
      budgetRange: settings.pricingVisible
        ? sanitizePlainText(input.budgetRange || '', 60) || undefined
        : undefined,
      preferredContact: input.preferredContact,
      isHotLead: hot.isHot,
      hotLeadReasons: hot.reasons,
      followUpStatus: 'new',
      crmSyncStatus: 'pending',
      crmAttempts: 0,
      adminNotes: '',
      createdAt: now,
      updatedAt: now,
    };

    const createRes = await repos.enquiries.createIfPlotsNotSold(record, idempotencyKey);
    if (createRes.status === 'duplicate' && createRes.enquiry) {
      return c.json(
        {
          ok: true,
          id: createRes.enquiry.id,
          duplicate: true,
          message:
            'Thank you. Your enquiry for Mayur Vantara has already been recorded.',
        },
        200
      );
    }
    if (createRes.status === 'sold_conflict') {
      const sold = createRes.soldPlots ?? [];
      return c.json(
        {
          error: `Enquiries are closed for sold plot${sold.length > 1 ? 's' : ''} #${sold.join(', #')}. Please select an available or reserved plot.`,
          soldPlots: sold,
        },
        409
      );
    }

    await repos.audit.append({
      timestamp: now,
      action: 'ENQUIRY_CREATED',
      entityType: 'enquiry',
      entityId: record.id,
      detail: `Enquiry recorded (plots: ${uniquePlots.length}, hot: ${record.isHotLead})`,
      requestId: c.get('requestId'),
    });

    const crmResult = await syncEnquiryToGhl(c.env, record, options?.crmFetch);
    await repos.enquiries.updateCrmSync(
      record.id,
      crmResult,
      crmResult.status !== 'not_configured',
      new Date().toISOString()
    );

    logEvent('info', 'enquiry_created', {
      requestId: c.get('requestId'),
      plotCount: uniquePlots.length,
      crmStatus: crmResult.status,
    });

    return c.json(
      {
        ok: true,
        id: record.id,
        message:
          'Thank you. Your enquiry for Mayur Vantara has been recorded. Our advisory team will contact you shortly.',
      },
      201
    );
  });

  app.post('/site-visits', leadLimiter, async (c) => {
    const bodyRes = await readJsonBodySafe(c.req.raw);
    if (!bodyRes.ok) {
      return c.json({ error: bodyRes.error }, bodyRes.status);
    }

    const parsed = siteVisitSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return c.json(
        { error: parsed.error.issues[0]?.message || 'Please check your site visit details.' },
        400
      );
    }
    const input = parsed.data;

    if (input.website_url && input.website_url.trim().length > 0) {
      return c.json({ ok: true, id: 'accepted' }, 201);
    }

    const repos = createD1Repositories(c.env.DB);
    const uniquePlots = Array.from(new Set(input.plotNumbers));
    const selectedPlots = await repos.plots.getByNumbers(uniquePlots);

    if (selectedPlots.length !== uniquePlots.length) {
      const found = new Set(selectedPlots.map((p) => p.plotNumber));
      const missing = uniquePlots.filter((n) => !found.has(n));
      return c.json(
        { error: `Selected plot(s) #${missing.join(', #')} were not found.` },
        404
      );
    }

    const hot = evaluateHotLead({
      selectedPlots,
      message: input.notes,
      isSiteVisit: true,
    });

    const now = new Date().toISOString();
    const idempotencyKey =
      c.req.header('idempotency-key')?.trim().slice(0, 120) || input.idempotencyKey;

    const visit: SiteVisitRecord = {
      id: crypto.randomUUID(),
      fullName: sanitizePlainText(input.fullName, 120),
      phone: sanitizePlainText(input.phone, 24),
      email: sanitizePlainText(input.email, 160),
      preferredDate: input.preferredDate,
      preferredTimeSlot: sanitizePlainText(input.preferredTimeSlot, 40),
      visitorsCount: input.visitorsCount,
      plotNumbers: uniquePlots,
      pickupCity: sanitizePlainText(input.pickupCity || '', 80) || undefined,
      notes: sanitizePlainText(input.notes, 800),
      isHotLead: hot.isHot,
      status: 'requested',
      crmSyncStatus: 'pending',
      crmAttempts: 0,
      createdAt: now,
      updatedAt: now,
    };

    const createRes = await repos.siteVisits.createIfPlotsNotSold(visit, idempotencyKey);
    if (createRes.status === 'duplicate' && createRes.visit) {
      return c.json(
        {
          ok: true,
          id: createRes.visit.id,
          duplicate: true,
          message: 'Your site visit request has already been recorded.',
        },
        200
      );
    }
    if (createRes.status === 'sold_conflict') {
      const sold = createRes.soldPlots ?? [];
      return c.json(
        {
          error: `Selected plot(s) #${sold.join(', #')} are already sold. Please choose available plots.`,
          soldPlots: sold,
        },
        409
      );
    }

    await repos.audit.append({
      timestamp: now,
      action: 'SITE_VISIT_BOOKED',
      entityType: 'site_visit',
      entityId: visit.id,
      detail: `Site visit booked (date: ${visit.preferredDate}, plots: ${uniquePlots.length})`,
      requestId: c.get('requestId'),
    });

    const crmResult = await syncSiteVisitToGhl(c.env, visit, options?.crmFetch);
    await repos.siteVisits.updateCrmSync(
      visit.id,
      crmResult,
      crmResult.status !== 'not_configured',
      new Date().toISOString()
    );

    logEvent('info', 'site_visit_created', {
      requestId: c.get('requestId'),
      plotCount: uniquePlots.length,
      crmStatus: crmResult.status,
    });

    return c.json(
      {
        ok: true,
        id: visit.id,
        message:
          'Your site visit request is confirmed locally. Our Mirrikh Group team will reach out to coordinate your visit to Haripura, Dhandhuka.',
      },
      201
    );
  });

  return app;
}
