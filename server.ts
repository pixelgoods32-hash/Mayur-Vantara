import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { z } from 'zod';
import {
  appendAudit,
  getPlotsForProject,
  getPublicConfig,
  loadStore,
  mutateStore,
  toPublicPlot,
  toPublicProject,
} from './server/store.ts';
import {
  deleteUploadedPlanImageByUrl,
  resolveUploadedPlanImage,
  savePlanImageDataUrl,
} from './server/uploads.ts';
import {
  clearAdminSessionCookie,
  createRateLimiter,
  extractSessionToken,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  safeEqualString,
  sanitizePlainText,
  setAdminSessionCookie,
  verifyCsrfOrigin,
  verifyPassword,
} from './server/security.ts';
import { isGhlConfigured, syncEnquiryToGhl, syncSiteVisitToGhl } from './server/crm.ts';
import { MASTER_PLAN_DATA } from './src/shared/masterPlanLayout.ts';
import type {
  EnquiryRecord,
  PlotColorKey,
  PlotRecord,
  PlotStatus,
  ProjectRecord,
  SiteVisitRecord,
} from './src/shared/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const VALID_COLOR_KEYS: PlotColorKey[] = [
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
];

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
const PLAN_IMAGE_UPLOAD_PATH_RE = /^\/api\/admin\/projects\/[a-z0-9-]+\/plan-image$/;
const defaultJsonParser = express.json({ limit: '256kb' });
const planImageJsonParser = express.json({ limit: '8mb' });
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.method === 'POST' && PLAN_IMAGE_UPLOAD_PATH_RE.test(req.path)) {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

// Security headers (iframe-safe: no X-Frame-Options)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  next();
});

// Explicitly block access to any server, data, or hidden files (while allowing Vite's .vite dep cache in dev)
app.use((req: Request, res: Response, next: NextFunction) => {
  const p = req.path.toLowerCase();
  const isViteDepCache =
    process.env.NODE_ENV !== 'production' &&
    p.startsWith('/node_modules/.vite/') &&
    !p.includes('..');
  if (
    !isViteDepCache &&
    (p.startsWith('/server') ||
      p.startsWith('/data') ||
      p.includes('/.env') ||
      p.includes('/.git') ||
      p.includes('/.') ||
      p.endsWith('store.json') ||
      p.endsWith('store.backup.json'))
  ) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  next();
});

// Rate limiters
const publicLeadLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 15,
  message: 'Too many submissions. Please wait a few minutes and try again.',
});
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 12,
  message: 'Too many authentication attempts. Please try again later.',
});

// Helper: Determine whether an env ADMIN_PASSWORD overrides the local hash
function getEnvAdminPassword(): string | null {
  const raw = process.env.ADMIN_PASSWORD;
  if (typeof raw === 'string' && raw.trim().length >= 10) {
    return raw.trim();
  }
  return null;
}

// Helper: Authenticate admin session (cookie or Authorization: Bearer)
function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const token = extractSessionToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const store = loadStore();
  const tokenHash = hashSessionToken(token);
  const now = Date.now();
  const session = store.adminAuth.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) {
    res.status(401).json({ error: 'Invalid or revoked session. Please sign in again.' });
    return;
  }
  if (session.passwordVersion !== store.adminAuth.passwordVersion) {
    res.status(401).json({ error: 'Session expired due to password change. Please sign in again.' });
    return;
  }
  if (new Date(session.expiresAt).getTime() <= now) {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }
  next();
}

// Helper: Hot lead scoring based on objective buyer intent signals
function evaluateHotLead(params: {
  plotNumbers: number[];
  message: string;
  isSiteVisit: boolean;
  budgetRange?: string;
}): { isHot: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const store = loadStore();

  if (params.isSiteVisit) reasons.push('Requested a site visit');
  if (params.plotNumbers.length >= 2) reasons.push(`Multi-plot interest (${params.plotNumbers.length} plots)`);

  for (const num of params.plotNumbers) {
    const plot = store.plots[String(num)];
    if (!plot) continue;
    if (plot.areaSqYd >= 450) {
      reasons.push(`Large estate plot #${num} (${plot.areaSqYd} sq. yd.)`);
      break;
    }
    if (plot.isPremium) {
      reasons.push(`Premium corner/road plot #${num}`);
      break;
    }
  }

  const lowerMsg = params.message.toLowerCase();
  if (
    lowerMsg.includes('urgent') ||
    lowerMsg.includes('immediate') ||
    lowerMsg.includes('book') ||
    lowerMsg.includes('token') ||
    lowerMsg.includes('ready')
  ) {
    reasons.push('High purchase urgency indicated');
  }
  if (params.budgetRange && /50l|75l|1cr|crore|above/i.test(params.budgetRange)) {
    reasons.push('High investment budget tier');
  }

  return { isHot: reasons.length >= 1, reasons };
}

// =========================================================================
// PUBLIC API ROUTES
// =========================================================================

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, project: 'Mayur Vantara', totalPlots: 852 });
});

app.get('/api/config', (_req: Request, res: Response) => {
  const store = loadStore();
  res.json(getPublicConfig(store));
});

app.get('/api/projects', (_req: Request, res: Response) => {
  const store = loadStore();
  const visible = (store.projects ?? [])
    .filter((p) => p.status !== 'hidden')
    .map((p) => toPublicProject(p, store));
  res.json({ projects: visible });
});

app.get('/api/projects/:id/plots', (req: Request, res: Response) => {
  const projectId = String(req.params.id || '').trim().toLowerCase();
  const store = loadStore();
  const project = (store.projects ?? []).find((p) => p.id === projectId);
  if (!project || project.status === 'hidden') {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  const plots = getPlotsForProject(store, project.id).map((plot) =>
    toPublicPlot(plot, store.settings)
  );
  res.json({
    projectId: project.id,
    pricingVisible: store.settings.pricingVisible,
    plots,
  });
});

app.get('/api/uploads/:filename', (req: Request, res: Response) => {
  const filename = String(req.params.filename || '');
  const resolved = resolveUploadedPlanImage(filename);
  if (!resolved) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', resolved.contentType);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(resolved.filePath);
});

app.get('/api/plots', (req: Request, res: Response) => {
  const store = loadStore();
  const { search, status, minArea, maxArea, zone, colorKey, minBudget, maxBudget, sort, premiumOnly } =
    req.query;

  let items = Object.values(store.plots).map((plot) => toPublicPlot(plot, store.settings));

  if (typeof search === 'string' && search.trim()) {
    const q = search.trim().toLowerCase().replace(/^#/, '');
    items = items.filter(
      (p) =>
        String(p.plotNumber).includes(q) ||
        p.zone.toLowerCase().includes(q) ||
        p.displayColorLabel.toLowerCase().includes(q)
    );
  }
  if (typeof status === 'string' && ['available', 'reserved', 'sold'].includes(status)) {
    items = items.filter((p) => p.status === status);
  }
  if (typeof zone === 'string' && zone.trim() && zone !== 'all') {
    items = items.filter((p) => p.zone === zone);
  }
  if (typeof colorKey === 'string' && VALID_COLOR_KEYS.includes(colorKey as PlotColorKey)) {
    items = items.filter((p) => p.colorKey === colorKey && p.status === 'available');
  }
  if (premiumOnly === 'true') {
    items = items.filter((p) => p.isPremium);
  }
  const minA = Number(minArea);
  if (Number.isFinite(minA) && minA > 0) items = items.filter((p) => p.areaSqYd >= minA);
  const maxA = Number(maxArea);
  if (Number.isFinite(maxA) && maxA > 0) items = items.filter((p) => p.areaSqYd <= maxA);

  // Budget filtering ONLY applies when pricing is enabled publicly
  if (store.settings.pricingVisible) {
    const minB = Number(minBudget);
    const maxB = Number(maxBudget);
    if (Number.isFinite(minB) && minB > 0) {
      items = items.filter((p) => typeof p.totalPrice === 'number' && p.totalPrice >= minB);
    }
    if (Number.isFinite(maxB) && maxB > 0) {
      items = items.filter((p) => typeof p.totalPrice === 'number' && p.totalPrice <= maxB);
    }
  }

  // Sorting (price sort falls back to plot number when pricing is hidden)
  switch (sort) {
    case 'area_asc':
      items.sort((a, b) => a.areaSqYd - b.areaSqYd || a.plotNumber - b.plotNumber);
      break;
    case 'area_desc':
      items.sort((a, b) => b.areaSqYd - a.areaSqYd || a.plotNumber - b.plotNumber);
      break;
    case 'price_asc':
      if (store.settings.pricingVisible) {
        items.sort((a, b) => (a.totalPrice ?? Infinity) - (b.totalPrice ?? Infinity));
      } else {
        items.sort((a, b) => a.plotNumber - b.plotNumber);
      }
      break;
    case 'price_desc':
      if (store.settings.pricingVisible) {
        items.sort((a, b) => (b.totalPrice ?? -1) - (a.totalPrice ?? -1));
      } else {
        items.sort((a, b) => a.plotNumber - b.plotNumber);
      }
      break;
    case 'plot_desc':
      items.sort((a, b) => b.plotNumber - a.plotNumber);
      break;
    default:
      items.sort((a, b) => a.plotNumber - b.plotNumber);
  }

  // Summary counts computed from full 852-plot inventory
  const allPlots = Object.values(store.plots);
  const summary = {
    total: allPlots.length,
    available: allPlots.filter((p) => p.status === 'available').length,
    reserved: allPlots.filter((p) => p.status === 'reserved').length,
    sold: allPlots.filter((p) => p.status === 'sold').length,
    pricingVisible: store.settings.pricingVisible,
  };

  res.json({ summary, totalMatched: items.length, plots: items });
});

app.get('/api/plots/:plotNumber', (req: Request, res: Response) => {
  const num = Number(req.params.plotNumber);
  if (!Number.isInteger(num) || num < 1 || num > 852) {
    res.status(400).json({ error: 'Invalid plot number. Valid range is 1 to 852.' });
    return;
  }
  const store = loadStore();
  const plot = store.plots[String(num)];
  if (!plot) {
    res.status(404).json({ error: 'Plot not found.' });
    return;
  }
  res.json(toPublicPlot(plot, store.settings));
});

app.get('/api/master-plan', (_req: Request, res: Response) => {
  const store = loadStore();
  const plots = MASTER_PLAN_DATA.plots.map((rect) => {
    const record = store.plots[String(rect.plotNumber)];
    const pub = toPublicPlot(record, store.settings);
    return {
      ...pub,
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      isStarred: rect.isStarred,
    };
  });
  res.json({
    pricingVisible: store.settings.pricingVisible,
    plotColors: store.settings.plotColors,
    plots,
  });
});

// Validation schemas for public lead capture
const enquirySchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name.').max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s()-]{8,20}$/, 'Please enter a valid contact phone number.'),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  plotNumbers: z.array(z.number().int().min(1).max(852)).max(15).default([]),
  message: z.string().trim().max(1000).default(''),
  budgetRange: z.string().trim().max(60).optional(),
  preferredContact: z.enum(['phone', 'whatsapp', 'email']).default('phone'),
  // Honeypot spam protection — must remain empty
  website_url: z.string().max(200).optional(),
});

app.post('/api/enquiries', publicLeadLimiter, async (req: Request, res: Response) => {
  const parsed = enquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Please review the submitted details.',
    });
    return;
  }
  const input = parsed.data;

  // Honeypot check (return generic 201 to confuse bots without storing spam)
  if (input.website_url && input.website_url.trim().length > 0) {
    res.status(201).json({ ok: true, id: 'accepted' });
    return;
  }

  const storeSnapshot = loadStore();
  const uniquePlotNumbers = Array.from(new Set(input.plotNumbers));

  // Reject enquiries for SOLD plots strictly on the backend!
  const soldSelected = uniquePlotNumbers.filter((n) => storeSnapshot.plots[String(n)]?.status === 'sold');
  if (soldSelected.length > 0) {
    res.status(409).json({
      error: `Enquiries are closed for sold plot${soldSelected.length > 1 ? 's' : ''} #${soldSelected.join(', #')}. Please select an available or reserved plot.`,
      soldPlots: soldSelected,
    });
    return;
  }

  const hot = evaluateHotLead({
    plotNumbers: uniquePlotNumbers,
    message: input.message,
    isSiteVisit: false,
    budgetRange: input.budgetRange,
  });

  const now = new Date().toISOString();
  const record: EnquiryRecord = {
    id: crypto.randomUUID(),
    fullName: sanitizePlainText(input.fullName, 120),
    phone: sanitizePlainText(input.phone, 24),
    email: sanitizePlainText(input.email, 160),
    plotNumbers: uniquePlotNumbers,
    message: sanitizePlainText(input.message, 1000),
    budgetRange: storeSnapshot.settings.pricingVisible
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

  // Step 1: Atomically save locally FIRST before calling external CRM
  await mutateStore((store) => {
    // Re-check sold plots inside mutex lock to avoid race conditions
    const recheckSold = uniquePlotNumbers.filter((n) => store.plots[String(n)]?.status === 'sold');
    if (recheckSold.length > 0) {
      throw new Error(`SOLD_RACE:${recheckSold.join(',')}`);
    }
    store.enquiries.unshift(record);
    appendAudit(store, 'ENQUIRY_CREATED', `Lead ${record.fullName} (Plots: ${record.plotNumbers.join(', ') || 'General'})`);
  }).catch((err: Error) => {
    if (err.message.startsWith('SOLD_RACE:')) {
      res.status(409).json({
        error: `Enquiries are closed for sold plot(s) #${err.message.replace('SOLD_RACE:', '')}.`,
      });
      return;
    }
    throw err;
  });

  if (res.headersSent) return;

  // Step 2: Attempt GoHighLevel CRM sync (non-blocking failure, retryable in admin)
  const crmResult = await syncEnquiryToGhl(record);
  await mutateStore((store) => {
    const saved = store.enquiries.find((e) => e.id === record.id);
    if (saved) {
      saved.crmSyncStatus = crmResult.status;
      saved.crmContactId = crmResult.contactId;
      saved.crmLastError = crmResult.error;
      saved.crmAttempts = crmResult.status === 'not_configured' ? 0 : 1;
      saved.updatedAt = new Date().toISOString();
    }
  });

  res.status(201).json({
    ok: true,
    id: record.id,
    message:
      'Thank you. Your enquiry for Mayur Vantara has been recorded. Our advisory team will contact you shortly.',
  });
});

const siteVisitSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name.').max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s()-]{8,20}$/, 'Please enter a valid contact phone number.'),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  preferredDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please select a valid preferred date.'),
  preferredTimeSlot: z.string().trim().min(2).max(40),
  visitorsCount: z.number().int().min(1).max(20).default(2),
  plotNumbers: z.array(z.number().int().min(1).max(852)).max(15).default([]),
  pickupCity: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(800).default(''),
  website_url: z.string().max(200).optional(),
});

app.post('/api/site-visits', publicLeadLimiter, async (req: Request, res: Response) => {
  const parsed = siteVisitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Please check your site visit details.',
    });
    return;
  }
  const input = parsed.data;

  if (input.website_url && input.website_url.trim().length > 0) {
    res.status(201).json({ ok: true, id: 'accepted' });
    return;
  }

  const uniquePlotNumbers = Array.from(new Set(input.plotNumbers));
  const hot = evaluateHotLead({
    plotNumbers: uniquePlotNumbers,
    message: input.notes,
    isSiteVisit: true,
  });

  const now = new Date().toISOString();
  const visit: SiteVisitRecord = {
    id: crypto.randomUUID(),
    fullName: sanitizePlainText(input.fullName, 120),
    phone: sanitizePlainText(input.phone, 24),
    email: sanitizePlainText(input.email, 160),
    preferredDate: input.preferredDate,
    preferredTimeSlot: sanitizePlainText(input.preferredTimeSlot, 40),
    visitorsCount: input.visitorsCount,
    plotNumbers: uniquePlotNumbers,
    pickupCity: sanitizePlainText(input.pickupCity || '', 80) || undefined,
    notes: sanitizePlainText(input.notes, 800),
    isHotLead: hot.isHot,
    status: 'requested',
    crmSyncStatus: 'pending',
    crmAttempts: 0,
    createdAt: now,
    updatedAt: now,
  };

  // Validate against sold plots inside mutex lock & store locally first
  try {
    await mutateStore((store) => {
      const soldSelected = uniquePlotNumbers.filter((n) => store.plots[String(n)]?.status === 'sold');
      if (soldSelected.length > 0) {
        throw new Error(`SOLD_PLOTS:${soldSelected.join(', #')}`);
      }
      store.siteVisits.unshift(visit);
      appendAudit(store, 'SITE_VISIT_BOOKED', `${visit.fullName} on ${visit.preferredDate}`);
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.startsWith('SOLD_PLOTS:')) {
      res.status(409).json({
        error: `Selected plot(s) #${msg.replace('SOLD_PLOTS:', '')} are already sold. Please choose available plots.`,
      });
      return;
    }
    throw err;
  }

  const crmResult = await syncSiteVisitToGhl(visit);
  await mutateStore((store) => {
    const saved = store.siteVisits.find((v) => v.id === visit.id);
    if (saved) {
      saved.crmSyncStatus = crmResult.status;
      saved.crmContactId = crmResult.contactId;
      saved.crmLastError = crmResult.error;
      saved.crmAttempts = crmResult.status === 'not_configured' ? 0 : 1;
      saved.updatedAt = new Date().toISOString();
    }
  });

  res.status(201).json({
    ok: true,
    id: visit.id,
    message:
      'Your site visit request is confirmed locally. Our Mirrikh Group team will reach out to coordinate your visit to Haripura, Dhandhuka.',
  });
});

// =========================================================================
// ADMIN AUTHENTICATION ROUTES
// =========================================================================

app.get('/api/admin/auth/status', (_req: Request, res: Response) => {
  const store = loadStore();
  const envConfigured = Boolean(getEnvAdminPassword());
  const claimed = Boolean(store.adminAuth.passwordHash);
  res.json({
    setupRequired: !envConfigured && !claimed,
    envManaged: envConfigured,
    ghlConfigured: isGhlConfigured(),
  });
});

app.get('/api/admin/auth/me', requireAdmin, (_req: Request, res: Response) => {
  const store = loadStore();
  res.json({
    authenticated: true,
    envManaged: Boolean(getEnvAdminPassword()),
    ghlConfigured: isGhlConfigured(),
    passwordVersion: store.adminAuth.passwordVersion,
  });
});

const passwordSchema = z.object({
  password: z
    .string()
    .min(10, 'Administrator password must be at least 10 characters.')
    .max(128),
});

app.post('/api/admin/auth/setup', authLimiter, verifyCsrfOrigin, async (req: Request, res: Response) => {
  if (getEnvAdminPassword()) {
    res.status(409).json({
      error: 'Administrator password is already managed by the server environment.',
    });
    return;
  }
  const parsed = passwordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password.' });
    return;
  }

  let token = '';
  try {
    await mutateStore((store) => {
      if (store.adminAuth.passwordHash) {
        throw new Error('ALREADY_CLAIMED');
      }
      store.adminAuth.passwordHash = hashPassword(parsed.data.password);
      store.adminAuth.passwordVersion += 1;
      store.adminAuth.sessions = [];
      token = generateSessionToken();
      store.adminAuth.sessions.push({
        tokenHash: hashSessionToken(token),
        passwordVersion: store.adminAuth.passwordVersion,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      });
      appendAudit(store, 'ADMIN_SETUP', 'First-run administrator password configured.');
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_CLAIMED') {
      res.status(409).json({ error: 'Administrator setup has already been completed.' });
      return;
    }
    throw err;
  }

  setAdminSessionCookie(res, token, SESSION_TTL_MS);
  res.status(201).json({ ok: true, token });
});

app.post('/api/admin/auth/login', authLimiter, verifyCsrfOrigin, async (req: Request, res: Response) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) {
    res.status(400).json({ error: 'Please enter the administrator password.' });
    return;
  }

  const storeSnapshot = loadStore();
  const envPass = getEnvAdminPassword();

  let valid = false;
  if (envPass) {
    valid = safeEqualString(password, envPass);
  } else if (storeSnapshot.adminAuth.passwordHash) {
    valid = verifyPassword(password, storeSnapshot.adminAuth.passwordHash);
  } else {
    res.status(409).json({
      error: 'Administrator password has not been set up yet. Complete first-run setup first.',
      setupRequired: true,
    });
    return;
  }

  if (!valid) {
    res.status(401).json({ error: 'Invalid administrator password.' });
    return;
  }

  const token = generateSessionToken();
  await mutateStore((store) => {
    const now = Date.now();
    store.adminAuth.sessions = store.adminAuth.sessions.filter(
      (s) => new Date(s.expiresAt).getTime() > now && s.passwordVersion === store.adminAuth.passwordVersion
    );
    store.adminAuth.sessions.push({
      tokenHash: hashSessionToken(token),
      passwordVersion: store.adminAuth.passwordVersion,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
    });
    appendAudit(store, 'ADMIN_LOGIN', 'Administrator signed in.');
  });

  setAdminSessionCookie(res, token, SESSION_TTL_MS);
  res.json({ ok: true, token });
});

app.post('/api/admin/auth/logout', verifyCsrfOrigin, async (req: Request, res: Response) => {
  const token = extractSessionToken(req);
  if (token) {
    const hash = hashSessionToken(token);
    await mutateStore((store) => {
      store.adminAuth.sessions = store.adminAuth.sessions.filter((s) => s.tokenHash !== hash);
    });
  }
  clearAdminSessionCookie(res);
  res.json({ ok: true });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.'),
  newPassword: z
    .string()
    .min(10, 'New password must be at least 10 characters.')
    .max(128),
});

app.post(
  '/api/admin/auth/change-password',
  requireAdmin,
  verifyCsrfOrigin,
  authLimiter,
  async (req: Request, res: Response) => {
    if (getEnvAdminPassword()) {
      res.status(400).json({
        error: 'Password is managed via the ADMIN_PASSWORD environment secret. Update it in Secrets settings.',
      });
      return;
    }
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password update.' });
      return;
    }

    let ok = false;
    await mutateStore((store) => {
      if (
        !store.adminAuth.passwordHash ||
        !verifyPassword(parsed.data.currentPassword, store.adminAuth.passwordHash)
      ) {
        ok = false;
        return;
      }
      store.adminAuth.passwordHash = hashPassword(parsed.data.newPassword);
      // Increment version and wipe ALL existing sessions to revoke every device immediately
      store.adminAuth.passwordVersion += 1;
      store.adminAuth.sessions = [];
      appendAudit(store, 'PASSWORD_CHANGED', 'Admin password updated and all active sessions revoked.');
      ok = true;
    });

    if (!ok) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    clearAdminSessionCookie(res);
    res.json({ ok: true, message: 'Password updated. All active sessions have been revoked. Please sign in again.' });
  }
);

// =========================================================================
// PROTECTED ADMIN MANAGEMENT ROUTES
// =========================================================================

app.get('/api/admin/plots', requireAdmin, (_req: Request, res: Response) => {
  const store = loadStore();
  const plots = Object.values(store.plots).sort((a, b) => a.plotNumber - b.plotNumber);
  res.json({
    plots,
    pricingVisible: store.settings.pricingVisible,
    plotColors: store.settings.plotColors,
  });
});

const patchPlotSchema = z.object({
  status: z.enum(['available', 'reserved', 'sold']).optional(),
  colorKey: z
    .enum([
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
    ])
    .optional(),
  pricePerSqYd: z.number().min(0).max(1_000_000).nullable().optional(),
  dimensionsLabel: z.string().trim().max(80).optional(),
  isPremium: z.boolean().optional(),
  privateNotes: z.string().trim().max(1000).optional(),
});

app.patch('/api/admin/plots/:plotNumber', requireAdmin, verifyCsrfOrigin, async (req: Request, res: Response) => {
  const num = Number(req.params.plotNumber);
  if (!Number.isInteger(num) || num < 1 || num > 852) {
    res.status(400).json({ error: 'Invalid plot number.' });
    return;
  }
  const parsed = patchPlotSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
    return;
  }

  const updated = await mutateStore((store) => {
    const plot = store.plots[String(num)];
    if (!plot) return null;
    const d = parsed.data;
    if (d.status !== undefined) plot.status = d.status;
    if (d.colorKey !== undefined) plot.colorKey = d.colorKey;
    if (d.dimensionsLabel !== undefined) plot.dimensionsLabel = sanitizePlainText(d.dimensionsLabel, 80);
    if (d.isPremium !== undefined) plot.isPremium = d.isPremium;
    if (d.privateNotes !== undefined) plot.privateNotes = sanitizePlainText(d.privateNotes, 1000);
    if (d.pricePerSqYd !== undefined) {
      plot.pricePerSqYd = d.pricePerSqYd && d.pricePerSqYd > 0 ? d.pricePerSqYd : null;
      plot.totalPrice =
        plot.pricePerSqYd && plot.pricePerSqYd > 0
          ? Math.round(plot.pricePerSqYd * plot.areaSqYd)
          : null;
    }
    plot.updatedAt = new Date().toISOString();
    appendAudit(store, 'PLOT_UPDATED', `Plot #${num} updated (status: ${plot.status}, color: ${plot.colorKey}).`);
    return plot;
  });

  if (!updated) {
    res.status(404).json({ error: 'Plot not found.' });
    return;
  }
  res.json(updated);
});

const bulkPlotSchema = z.object({
  plotNumbers: z.array(z.number().int().min(1).max(852)).min(1).max(852),
  status: z.enum(['available', 'reserved', 'sold']).optional(),
  colorKey: z
    .enum([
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
    ])
    .optional(),
  pricePerSqYd: z.number().min(0).max(1_000_000).nullable().optional(),
});

app.post('/api/admin/plots/bulk', requireAdmin, verifyCsrfOrigin, async (req: Request, res: Response) => {
  const parsed = bulkPlotSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid bulk update.' });
    return;
  }
  const count = await mutateStore((store) => {
    let changed = 0;
    const now = new Date().toISOString();
    for (const num of parsed.data.plotNumbers) {
      const plot = store.plots[String(num)];
      if (!plot) continue;
      if (parsed.data.status !== undefined) plot.status = parsed.data.status as PlotStatus;
      if (parsed.data.colorKey !== undefined) plot.colorKey = parsed.data.colorKey;
      if (parsed.data.pricePerSqYd !== undefined) {
        plot.pricePerSqYd =
          parsed.data.pricePerSqYd && parsed.data.pricePerSqYd > 0 ? parsed.data.pricePerSqYd : null;
        plot.totalPrice = plot.pricePerSqYd ? Math.round(plot.pricePerSqYd * plot.areaSqYd) : null;
      }
      plot.updatedAt = now;
      changed++;
    }
    appendAudit(store, 'BULK_PLOT_UPDATE', `Updated ${changed} plot(s).`);
    return changed;
  });
  res.json({ ok: true, updatedCount: count });
});

app.get('/api/admin/enquiries', requireAdmin, (_req: Request, res: Response) => {
  const store = loadStore();
  res.json({ enquiries: store.enquiries });
});

const patchEnquirySchema = z.object({
  followUpStatus: z.enum(['new', 'contacted', 'qualified', 'scheduled', 'closed']).optional(),
  isHotLead: z.boolean().optional(),
  adminNotes: z.string().trim().max(1000).optional(),
});

app.patch('/api/admin/enquiries/:id', requireAdmin, verifyCsrfOrigin, async (req: Request, res: Response) => {
  const parsed = patchEnquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid enquiry update.' });
    return;
  }
  const updated = await mutateStore((store) => {
    const item = store.enquiries.find((e) => e.id === req.params.id);
    if (!item) return null;
    if (parsed.data.followUpStatus !== undefined) item.followUpStatus = parsed.data.followUpStatus;
    if (parsed.data.isHotLead !== undefined) item.isHotLead = parsed.data.isHotLead;
    if (parsed.data.adminNotes !== undefined) item.adminNotes = sanitizePlainText(parsed.data.adminNotes, 1000);
    item.updatedAt = new Date().toISOString();
    appendAudit(store, 'ENQUIRY_UPDATED', `Enquiry ${item.fullName} set to ${item.followUpStatus}.`);
    return item;
  });
  if (!updated) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }
  res.json(updated);
});

app.post('/api/admin/enquiries/:id/sync', requireAdmin, verifyCsrfOrigin, async (req: Request, res: Response) => {
  const storeSnapshot = loadStore();
  const item = storeSnapshot.enquiries.find((e) => e.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Enquiry not found.' });
    return;
  }
  const result = await syncEnquiryToGhl(item);
  const updated = await mutateStore((store) => {
    const saved = store.enquiries.find((e) => e.id === req.params.id);
    if (!saved) return null;
    saved.crmSyncStatus = result.status;
    saved.crmContactId = result.contactId ?? saved.crmContactId;
    saved.crmLastError = result.error;
    saved.crmAttempts += 1;
    saved.updatedAt = new Date().toISOString();
    appendAudit(store, 'CRM_SYNC_RETRY', `Enquiry ${saved.fullName} sync status: ${result.status}.`);
    return saved;
  });
  res.json({ ok: true, enquiry: updated, syncResult: result });
});

app.get('/api/admin/site-visits', requireAdmin, (_req: Request, res: Response) => {
  const store = loadStore();
  res.json({ siteVisits: store.siteVisits });
});

const patchVisitSchema = z.object({
  status: z.enum(['requested', 'confirmed', 'completed', 'cancelled']).optional(),
  notes: z.string().trim().max(800).optional(),
});

app.patch('/api/admin/site-visits/:id', requireAdmin, verifyCsrfOrigin, async (req: Request, res: Response) => {
  const parsed = patchVisitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid visit update.' });
    return;
  }
  const updated = await mutateStore((store) => {
    const item = store.siteVisits.find((v) => v.id === req.params.id);
    if (!item) return null;
    if (parsed.data.status !== undefined) item.status = parsed.data.status;
    if (parsed.data.notes !== undefined) item.notes = sanitizePlainText(parsed.data.notes, 800);
    item.updatedAt = new Date().toISOString();
    appendAudit(store, 'SITE_VISIT_UPDATED', `Visit ${item.fullName} set to ${item.status}.`);
    return item;
  });
  if (!updated) {
    res.status(404).json({ error: 'Site visit not found.' });
    return;
  }
  res.json(updated);
});

app.get('/api/admin/settings', requireAdmin, (_req: Request, res: Response) => {
  const store = loadStore();
  res.json({
    ...store.settings,
    ghlConfigured: isGhlConfigured(),
  });
});

const settingsSchema = z.object({
  pricingVisible: z.boolean().optional(),
  whatsappNumber: z.string().trim().max(24).optional(),
  contactPhone: z.string().trim().max(24).optional(),
  contactEmail: z.string().trim().email().max(160).optional(),
  reraRegistrationNo: z.string().trim().max(120).optional(),
  reraNote: z.string().trim().max(1200).optional(),
  plotColors: z
    .array(
      z.object({
        key: z.enum([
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
        ]),
        label: z.string().trim().min(1).max(48),
        hex: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code.'),
        description: z.string().trim().max(160),
      })
    )
    .length(10)
    .optional(),
});

app.patch('/api/admin/settings', requireAdmin, verifyCsrfOrigin, async (req: Request, res: Response) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings payload.' });
    return;
  }
  const updated = await mutateStore((store) => {
    const d = parsed.data;
    if (d.pricingVisible !== undefined) store.settings.pricingVisible = d.pricingVisible;
    if (d.whatsappNumber !== undefined) store.settings.whatsappNumber = sanitizePlainText(d.whatsappNumber, 24);
    if (d.contactPhone !== undefined) store.settings.contactPhone = sanitizePlainText(d.contactPhone, 24);
    if (d.contactEmail !== undefined) store.settings.contactEmail = sanitizePlainText(d.contactEmail, 160);
    if (d.reraRegistrationNo !== undefined) {
      store.settings.reraRegistrationNo = sanitizePlainText(d.reraRegistrationNo, 120);
    }
    if (d.reraNote !== undefined) store.settings.reraNote = sanitizePlainText(d.reraNote, 1200);
    if (d.plotColors) store.settings.plotColors = d.plotColors;
    appendAudit(
      store,
      'SETTINGS_UPDATED',
      `Pricing visible: ${store.settings.pricingVisible}, colors count: ${store.settings.plotColors.length}`
    );
    return store.settings;
  });
  res.json({ ...updated, ghlConfigured: isGhlConfigured() });
});

app.get('/api/admin/audit', requireAdmin, (_req: Request, res: Response) => {
  const store = loadStore();
  res.json({ auditLog: store.auditLog });
});

// =========================================================================
// PROTECTED ADMIN MULTI-PROJECT & PLAN IMAGE ROUTES
// =========================================================================

const PROJECT_ID_RE = /^[a-z0-9][a-z0-9-]{1,48}$/;

function slugifyProjectId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 38);
  const suffix = crypto.randomBytes(2).toString('hex');
  return `${base || 'project'}-${suffix}`;
}

const createProjectSchema = z.object({
  id: z.string().trim().toLowerCase().regex(PROJECT_ID_RE, 'Project ID must use lowercase letters, numbers, and hyphens.').optional(),
  name: z.string().trim().min(2, 'Project name is required.').max(80),
  regionLabel: z.string().trim().min(2).max(100),
  corridorNote: z.string().trim().max(140).default(''),
  summary: z.string().trim().max(500).default(''),
  status: z.enum(['live', 'coming_soon', 'hidden']).default('coming_soon'),
  coordinates: z.object({
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
  }),
  zoomTarget: z.number().finite().min(4).max(20).default(15),
  defaultViewMode: z.enum(['3d', '2d']).default('2d'),
  rotationDeg: z.number().finite().min(-180).max(180).default(0),
  scaleMultiplier: z.number().finite().min(0.2).max(5).default(1),
});

const patchProjectSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  regionLabel: z.string().trim().min(2).max(100).optional(),
  corridorNote: z.string().trim().max(140).optional(),
  summary: z.string().trim().max(500).optional(),
  status: z.enum(['live', 'coming_soon', 'hidden']).optional(),
  coordinates: z
    .object({
      lat: z.number().finite().min(-90).max(90),
      lng: z.number().finite().min(-180).max(180),
    })
    .optional(),
  zoomTarget: z.number().finite().min(4).max(20).optional(),
  defaultViewMode: z.enum(['3d', '2d']).optional(),
  rotationDeg: z.number().finite().min(-180).max(180).optional(),
  scaleMultiplier: z.number().finite().min(0.2).max(5).optional(),
  planImageAspect: z.number().finite().min(0.1).max(10).nullable().optional(),
});

app.get('/api/admin/projects', requireAdmin, (_req: Request, res: Response) => {
  const store = loadStore();
  const projects = (store.projects ?? []).map((p) => toPublicProject(p, store));
  res.json({ projects });
});

app.post('/api/admin/projects', requireAdmin, verifyCsrfOrigin, async (req: Request, res: Response) => {
  const parsed = createProjectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid project data.' });
    return;
  }
  const d = parsed.data;
  try {
    const created = await mutateStore((store) => {
      if (!store.projects) store.projects = [];
      if (!store.projectPlots) store.projectPlots = {};
      let id = d.id || slugifyProjectId(d.name);
      if (store.projects.some((p) => p.id === id)) {
        if (d.id) throw new Error('DUPLICATE_ID');
        id = slugifyProjectId(d.name);
      }
      const now = new Date().toISOString();
      const record: ProjectRecord = {
        id,
        name: sanitizePlainText(d.name, 80),
        regionLabel: sanitizePlainText(d.regionLabel, 100),
        corridorNote: sanitizePlainText(d.corridorNote, 140),
        summary: sanitizePlainText(d.summary, 500),
        status: d.status,
        coordinates: { lat: d.coordinates.lat, lng: d.coordinates.lng },
        zoomTarget: d.zoomTarget,
        modelType: 'pin_only',
        defaultViewMode: '2d',
        rotationDeg: d.rotationDeg,
        scaleMultiplier: d.scaleMultiplier,
        planImageUrl: null,
        planImageAspect: null,
        isCanonical: false,
        updatedAt: now,
      };
      store.projects.push(record);
      store.projectPlots[id] = [];
      appendAudit(store, 'PROJECT_CREATED', `Created project "${record.name}" (${record.id}).`);
      return toPublicProject(record, store);
    });
    res.status(201).json(created);
  } catch (err) {
    if (err instanceof Error && err.message === 'DUPLICATE_ID') {
      res.status(409).json({ error: 'A project with that ID already exists.' });
      return;
    }
    throw err;
  }
});

app.patch('/api/admin/projects/:id', requireAdmin, verifyCsrfOrigin, async (req: Request, res: Response) => {
  const projectId = String(req.params.id || '').trim().toLowerCase();
  const parsed = patchProjectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid project update.' });
    return;
  }
  const updated = await mutateStore((store) => {
    const project = store.projects?.find((p) => p.id === projectId);
    if (!project) return null;
    const d = parsed.data;
    if (d.name !== undefined) project.name = sanitizePlainText(d.name, 80);
    if (d.regionLabel !== undefined) project.regionLabel = sanitizePlainText(d.regionLabel, 100);
    if (d.corridorNote !== undefined) project.corridorNote = sanitizePlainText(d.corridorNote, 140);
    if (d.summary !== undefined) project.summary = sanitizePlainText(d.summary, 500);
    if (d.status !== undefined) project.status = d.status;
    if (d.coordinates !== undefined) {
      project.coordinates = { lat: d.coordinates.lat, lng: d.coordinates.lng };
    }
    if (d.zoomTarget !== undefined) project.zoomTarget = d.zoomTarget;
    if (d.defaultViewMode !== undefined) {
      project.defaultViewMode = project.modelType === 'vantara_3d' ? d.defaultViewMode : '2d';
    }
    if (d.rotationDeg !== undefined) project.rotationDeg = d.rotationDeg;
    if (d.scaleMultiplier !== undefined) project.scaleMultiplier = d.scaleMultiplier;
    if (d.planImageAspect !== undefined) project.planImageAspect = d.planImageAspect;
    project.updatedAt = new Date().toISOString();
    appendAudit(store, 'PROJECT_UPDATED', `Updated project "${project.name}" (status: ${project.status}).`);
    return toPublicProject(project, store);
  });
  if (!updated) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  res.json(updated);
});

app.delete('/api/admin/projects/:id', requireAdmin, verifyCsrfOrigin, async (req: Request, res: Response) => {
  const projectId = String(req.params.id || '').trim().toLowerCase();
  try {
    const removed = await mutateStore((store) => {
      const idx = store.projects?.findIndex((p) => p.id === projectId) ?? -1;
      if (idx === -1 || !store.projects) return null;
      const target = store.projects[idx];
      if (target.isCanonical || target.id === 'mayur-vantara') {
        throw new Error('CANONICAL_PROTECTED');
      }
      store.projects.splice(idx, 1);
      if (store.projectPlots) {
        delete store.projectPlots[target.id];
      }
      appendAudit(store, 'PROJECT_DELETED', `Deleted project "${target.name}" (${target.id}).`);
      return target;
    });
    if (!removed) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (removed.planImageUrl) {
      deleteUploadedPlanImageByUrl(removed.planImageUrl);
    }
    res.json({ ok: true, id: removed.id });
  } catch (err) {
    if (err instanceof Error && err.message === 'CANONICAL_PROTECTED') {
      res.status(409).json({
        error: 'Mayur Vantara is the canonical flagship project and cannot be deleted. You can change its visibility status instead.',
      });
      return;
    }
    throw err;
  }
});

const uploadPlanImageSchema = z.object({
  dataUrl: z.string().min(32).max(8 * 1024 * 1024),
  aspectRatio: z.number().finite().min(0.1).max(10).optional(),
});

app.post(
  '/api/admin/projects/:id/plan-image',
  requireAdmin,
  verifyCsrfOrigin,
  planImageJsonParser,
  async (req: Request, res: Response) => {
    const projectId = String(req.params.id || '').trim().toLowerCase();
    const parsed = uploadPlanImageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid PNG, JPEG, or WebP image (max 5 MB).' });
      return;
    }

    const snapshot = loadStore();
    const existing = snapshot.projects?.find((p) => p.id === projectId);
    if (!existing) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (existing.isCanonical) {
      res.status(409).json({ error: 'Mayur Vantara uses the canonical 2D/3D master plan geometry.' });
      return;
    }

    let savedFile;
    try {
      savedFile = savePlanImageDataUrl(parsed.data.dataUrl);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid image upload.' });
      return;
    }

    const oldUrl = existing.planImageUrl;
    const updated = await mutateStore((store) => {
      const project = store.projects?.find((p) => p.id === projectId);
      if (!project) return null;
      project.planImageUrl = savedFile.publicUrl;
      project.planImageAspect = parsed.data.aspectRatio ?? project.planImageAspect ?? 1.2;
      project.modelType = 'image_2d';
      project.defaultViewMode = '2d';
      project.updatedAt = new Date().toISOString();
      appendAudit(
        store,
        'PROJECT_PLAN_UPLOADED',
        `Uploaded 2D plan image for "${project.name}" (${Math.round(savedFile.sizeBytes / 1024)} KB).`
      );
      return toPublicProject(project, store);
    });

    if (!updated) {
      deleteUploadedPlanImageByUrl(savedFile.publicUrl);
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (oldUrl && oldUrl !== savedFile.publicUrl) {
      deleteUploadedPlanImageByUrl(oldUrl);
    }
    res.status(201).json(updated);
  }
);

app.delete(
  '/api/admin/projects/:id/plan-image',
  requireAdmin,
  verifyCsrfOrigin,
  async (req: Request, res: Response) => {
    const projectId = String(req.params.id || '').trim().toLowerCase();
    let oldUrl: string | null | undefined = null;
    const updated = await mutateStore((store) => {
      const project = store.projects?.find((p) => p.id === projectId);
      if (!project) return null;
      oldUrl = project.planImageUrl;
      project.planImageUrl = null;
      project.planImageAspect = null;
      if (!project.isCanonical) project.modelType = 'pin_only';
      project.updatedAt = new Date().toISOString();
      appendAudit(store, 'PROJECT_PLAN_REMOVED', `Removed 2D plan image from "${project.name}".`);
      return toPublicProject(project, store);
    });
    if (!updated) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (oldUrl) deleteUploadedPlanImageByUrl(oldUrl);
    res.json(updated);
  }
);

app.get('/api/admin/projects/:id/plots', requireAdmin, (req: Request, res: Response) => {
  const projectId = String(req.params.id || '').trim().toLowerCase();
  const store = loadStore();
  const project = store.projects?.find((p) => p.id === projectId);
  if (!project) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  res.json({
    project: toPublicProject(project, store),
    plots: getPlotsForProject(store, project.id),
    pricingVisible: store.settings.pricingVisible,
    plotColors: store.settings.plotColors,
  });
});

const createProjectPlotsSchema = z.object({
  startPlotNumber: z.number().int().min(1).max(10000),
  endPlotNumber: z.number().int().min(1).max(10000).optional(),
  areaSqYd: z.number().finite().min(10).max(50000).default(180),
  zone: z.string().trim().min(1).max(60).default('Phase 1'),
  roadWidthMtr: z.number().finite().min(3).max(60).default(9),
  dimensionsLabel: z.string().trim().max(80).default('As per layout'),
  status: z.enum(['available', 'reserved', 'sold']).default('available'),
  colorKey: z
    .enum([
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
    ])
    .default('color_1'),
  pricePerSqYd: z.number().min(0).max(1_000_000).nullable().optional(),
  isPremium: z.boolean().default(false),
});

app.post('/api/admin/projects/:id/plots', requireAdmin, verifyCsrfOrigin, async (req: Request, res: Response) => {
  const projectId = String(req.params.id || '').trim().toLowerCase();
  const parsed = createProjectPlotsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid plot creation payload.' });
    return;
  }
  const d = parsed.data;
  const end = d.endPlotNumber ?? d.startPlotNumber;
  if (end < d.startPlotNumber || end - d.startPlotNumber + 1 > 500) {
    res.status(400).json({ error: 'Plot range must be valid and contain at most 500 plots per batch.' });
    return;
  }

  try {
    const result = await mutateStore((store) => {
      const project = store.projects?.find((p) => p.id === projectId);
      if (!project) return null;
      if (project.isCanonical || project.id === 'mayur-vantara') {
        throw new Error('CANONICAL_PROTECTED');
      }
      if (!store.projectPlots) store.projectPlots = {};
      if (!store.projectPlots[project.id]) store.projectPlots[project.id] = [];
      const list = store.projectPlots[project.id];
      const existingNums = new Set(list.map((p) => p.plotNumber));
      const now = new Date().toISOString();
      let added = 0;

      for (let num = d.startPlotNumber; num <= end; num++) {
        if (existingNums.has(num)) continue;
        const rate = d.pricePerSqYd && d.pricePerSqYd > 0 ? d.pricePerSqYd : null;
        list.push({
          plotNumber: num,
          areaSqYd: d.areaSqYd,
          zone: sanitizePlainText(d.zone, 60),
          roadWidthMtr: d.roadWidthMtr,
          isPremium: d.isPremium,
          dimensionsLabel: sanitizePlainText(d.dimensionsLabel, 80),
          status: d.status,
          colorKey: d.colorKey,
          pricePerSqYd: rate,
          totalPrice: rate ? Math.round(rate * d.areaSqYd) : null,
          privateNotes: '',
          updatedAt: now,
        });
        added++;
      }
      list.sort((a, b) => a.plotNumber - b.plotNumber);
      appendAudit(
        store,
        'PROJECT_PLOTS_ADDED',
        `Added ${added} plot(s) to "${project.name}" (range ${d.startPlotNumber}–${end}).`
      );
      return { added, total: list.length };
    });

    if (!result) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.status(201).json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof Error && err.message === 'CANONICAL_PROTECTED') {
      res.status(409).json({ error: 'Cannot add or remove plots from the canonical 852-plot Mayur Vantara layout.' });
      return;
    }
    throw err;
  }
});

app.patch(
  '/api/admin/projects/:id/plots/:plotNumber',
  requireAdmin,
  verifyCsrfOrigin,
  async (req: Request, res: Response) => {
    const projectId = String(req.params.id || '').trim().toLowerCase();
    const num = Number(req.params.plotNumber);
    if (!Number.isInteger(num) || num < 1 || num > 10000) {
      res.status(400).json({ error: 'Invalid plot number.' });
      return;
    }
    const parsed = patchPlotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid plot update payload.' });
      return;
    }

    const updated = await mutateStore((store) => {
      const project = store.projects?.find((p) => p.id === projectId);
      if (!project) return 'PROJECT_NOT_FOUND';

      let plot: PlotRecord | undefined;
      if (project.isCanonical || project.id === 'mayur-vantara') {
        plot = store.plots[String(num)];
      } else {
        plot = store.projectPlots?.[project.id]?.find((p) => p.plotNumber === num);
      }
      if (!plot) return 'PLOT_NOT_FOUND';

      const d = parsed.data;
      if (d.status !== undefined) plot.status = d.status;
      if (d.colorKey !== undefined) plot.colorKey = d.colorKey;
      if (d.dimensionsLabel !== undefined) plot.dimensionsLabel = sanitizePlainText(d.dimensionsLabel, 80);
      if (d.isPremium !== undefined) plot.isPremium = d.isPremium;
      if (d.privateNotes !== undefined) plot.privateNotes = sanitizePlainText(d.privateNotes, 1000);
      if (d.pricePerSqYd !== undefined) {
        plot.pricePerSqYd = d.pricePerSqYd && d.pricePerSqYd > 0 ? d.pricePerSqYd : null;
        plot.totalPrice =
          plot.pricePerSqYd && plot.pricePerSqYd > 0
            ? Math.round(plot.pricePerSqYd * plot.areaSqYd)
            : null;
      }
      plot.updatedAt = new Date().toISOString();
      appendAudit(
        store,
        'PROJECT_PLOT_UPDATED',
        `Updated ${project.name} plot #${num} (status: ${plot.status}, color: ${plot.colorKey}).`
      );
      return plot;
    });

    if (updated === 'PROJECT_NOT_FOUND') {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (updated === 'PLOT_NOT_FOUND') {
      res.status(404).json({ error: 'Plot not found.' });
      return;
    }
    res.json(updated);
  }
);

app.delete(
  '/api/admin/projects/:id/plots/:plotNumber',
  requireAdmin,
  verifyCsrfOrigin,
  async (req: Request, res: Response) => {
    const projectId = String(req.params.id || '').trim().toLowerCase();
    const num = Number(req.params.plotNumber);
    if (!Number.isInteger(num) || num < 1 || num > 10000) {
      res.status(400).json({ error: 'Invalid plot number.' });
      return;
    }
    try {
      const deleted = await mutateStore((store) => {
        const project = store.projects?.find((p) => p.id === projectId);
        if (!project) return 'PROJECT_NOT_FOUND';
        if (project.isCanonical || project.id === 'mayur-vantara') {
          throw new Error('CANONICAL_PROTECTED');
        }
        const list = store.projectPlots?.[project.id];
        if (!list) return 'PLOT_NOT_FOUND';
        const idx = list.findIndex((p) => p.plotNumber === num);
        if (idx === -1) return 'PLOT_NOT_FOUND';
        list.splice(idx, 1);
        appendAudit(store, 'PROJECT_PLOT_DELETED', `Deleted plot #${num} from "${project.name}".`);
        return 'OK';
      });
      if (deleted === 'PROJECT_NOT_FOUND') {
        res.status(404).json({ error: 'Project not found.' });
        return;
      }
      if (deleted === 'PLOT_NOT_FOUND') {
        res.status(404).json({ error: 'Plot not found.' });
        return;
      }
      res.json({ ok: true, plotNumber: num });
    } catch (err) {
      if (err instanceof Error && err.message === 'CANONICAL_PROTECTED') {
        res.status(409).json({ error: 'Cannot delete plots from the canonical Mayur Vantara layout.' });
        return;
      }
      throw err;
    }
  }
);

// =========================================================================
// VITE DEV MIDDLEWARE / STATIC PRODUCTION SERVING
// =========================================================================

async function startServer() {
  // Warm up store & verify integrity at boot
  loadStore();

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found.');
      }
    });
  }

  // Fallback error handler (never leaks stack traces)
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[Server Error]', err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mayur Vantara server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
