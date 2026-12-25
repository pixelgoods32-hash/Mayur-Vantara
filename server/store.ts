import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  BROCHURE_OFFICES,
  DEFAULT_PLOT_COLORS,
  OFFICIAL_PLOT_AREA_MAP,
} from '../src/shared/brochureData.ts';
import { MASTER_PLAN_DATA } from '../src/shared/masterPlanLayout.ts';
import { PROJECT_MAP_LOCATIONS } from '../src/shared/projectLocations.ts';
import type {
  AuditLogEntry,
  EnquiryRecord,
  PlotColorKey,
  PlotColorOption,
  PlotRecord,
  ProjectPlotSummary,
  ProjectRecord,
  PublicConfig,
  PublicPlotRecord,
  PublicProjectRecord,
  SiteVisitRecord,
} from '../src/shared/types.ts';

export interface StoredSession {
  tokenHash: string;
  passwordVersion: number;
  createdAt: string;
  expiresAt: string;
}

export interface AdminAuthState {
  passwordHash: string | null;
  passwordVersion: number;
  sessions: StoredSession[];
}

export interface AppSettings {
  pricingVisible: boolean;
  plotColors: PlotColorOption[];
  whatsappNumber: string;
  contactPhone: string;
  contactEmail: string;
  reraRegistrationNo: string;
  reraNote: string;
}

export interface DataStore {
  version: number;
  settings: AppSettings;
  adminAuth: AdminAuthState;
  plots: Record<string, PlotRecord>;
  projects?: ProjectRecord[];
  projectPlots?: Record<string, PlotRecord[]>;
  enquiries: EnquiryRecord[];
  siteVisits: SiteVisitRecord[];
  auditLog: AuditLogEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const BACKUP_PATH = path.join(DATA_DIR, 'store.backup.json');

export const STATUS_OVERRIDES = {
  reserved: { label: 'Reserved', hex: '#D97706' },
  sold: { label: 'Sold', hex: '#DC2626' },
} as const;

function buildInitialPlots(): Record<string, PlotRecord> {
  const plots: Record<string, PlotRecord> = {};
  for (let n = 1; n <= 852; n++) {
    const areaSqYd = OFFICIAL_PLOT_AREA_MAP[n];
    const rect = MASTER_PLAN_DATA.byNumber[n];
    const zone = rect?.zone ?? 'Residential';
    const roadWidthMtr = rect?.roadWidthMtr ?? 7.5;
    const isStarred = rect?.isStarred ?? false;

    let colorKey: PlotColorKey = 'color_1';
    if (areaSqYd >= 450) colorKey = 'color_6';
    else if (zone === 'Highway Estate' || zone === 'Main Entry') colorKey = 'color_5';
    else if (isStarred) colorKey = 'color_2';
    else if (roadWidthMtr >= 12) colorKey = 'color_3';
    else if (roadWidthMtr >= 9) colorKey = 'color_4';

    plots[String(n)] = {
      plotNumber: n,
      areaSqYd,
      zone,
      roadWidthMtr,
      isPremium: isStarred || areaSqYd >= 260,
      dimensionsLabel: 'Per Official Layout',
      status: 'available',
      colorKey,
      pricePerSqYd: null,
      totalPrice: null,
      privateNotes: '',
      updatedAt: new Date().toISOString(),
    };
  }
  return plots;
}

export function buildSeededProjects(): ProjectRecord[] {
  const now = new Date().toISOString();
  return PROJECT_MAP_LOCATIONS.map((loc) => {
    const isCanonical = loc.id === 'mayur-vantara';
    return {
      id: loc.id,
      name: loc.name,
      regionLabel: loc.regionLabel,
      corridorNote: loc.corridorNote,
      summary: loc.summary,
      status: loc.status,
      coordinates: {
        lat: loc.coordinates.lat,
        lng: loc.coordinates.lng,
      },
      zoomTarget: loc.zoomTarget,
      modelType: isCanonical ? 'vantara_3d' : 'pin_only',
      defaultViewMode: isCanonical ? '3d' : '2d',
      rotationDeg: 0,
      scaleMultiplier: 1,
      planImageUrl: null,
      planImageAspect: null,
      isCanonical,
      updatedAt: now,
    };
  });
}

function ensureProjectsInitialized(store: DataStore): void {
  if (!Array.isArray(store.projects) || store.projects.length === 0) {
    store.projects = buildSeededProjects();
  }
  if (!store.projectPlots || typeof store.projectPlots !== 'object') {
    store.projectPlots = {};
  }
}

export function buildDefaultStore(): DataStore {
  return {
    version: 1,
    settings: {
      // Hidden by default so no unverified pricing is ever published until admin enables & sets rates
      pricingVisible: false,
      plotColors: DEFAULT_PLOT_COLORS,
      whatsappNumber: '',
      contactPhone: '',
      contactEmail: 'info@mirrikh.com',
      reraRegistrationNo: 'Subject to official verification',
      reraNote:
        'Project details, plot areas, and distances presented on this website are based on the official Mayur Vantara brochure by Mirrikh Group. Prospective buyers are advised to independently verify MahaRERA/GujRERA registration details, title documents, actual dimensions, and availability with Mirrikh Infratech Pvt. Ltd. prior to any transaction.',
    },
    adminAuth: {
      passwordHash: null,
      passwordVersion: 1,
      sessions: [],
    },
    plots: buildInitialPlots(),
    projects: buildSeededProjects(),
    projectPlots: {},
    enquiries: [],
    siteVisits: [],
    auditLog: [],
  };
}

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function isValidStore(raw: unknown): raw is DataStore {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Partial<DataStore>;
  if (!candidate.settings || !candidate.plots || !candidate.adminAuth) return false;
  if (!Array.isArray(candidate.enquiries) || !Array.isArray(candidate.siteVisits)) return false;
  if (Object.keys(candidate.plots).length !== 852) return false;
  return true;
}

/** Atomic write via temp file + rename + backup snapshot */
function writeStoreAtomic(store: DataStore) {
  ensureDataDir();
  const payload = JSON.stringify(store, null, 2);
  const tmpPath = `${STORE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, payload, { encoding: 'utf8', mode: 0o600 });
  if (fs.existsSync(STORE_PATH)) {
    try {
      fs.copyFileSync(STORE_PATH, BACKUP_PATH);
    } catch {
      // Ignore backup failure so primary atomic rename still proceeds
    }
  }
  fs.renameSync(tmpPath, STORE_PATH);
}

let cachedStore: DataStore | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();

export function loadStore(): DataStore {
  if (cachedStore) return cachedStore;
  ensureDataDir();

  for (const filePath of [STORE_PATH, BACKUP_PATH]) {
    if (fs.existsSync(filePath)) {
      try {
        const text = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(text) as unknown;
        if (isValidStore(parsed)) {
          ensureProjectsInitialized(parsed);
          cachedStore = parsed;
          if (filePath === BACKUP_PATH) {
            writeStoreAtomic(parsed);
          }
          return cachedStore;
        }
      } catch {
        // Attempt fallback to backup file if primary is corrupt
      }
    }
  }

  const fresh = buildDefaultStore();
  writeStoreAtomic(fresh);
  cachedStore = fresh;
  return cachedStore;
}

/**
 * Serialized mutex update: prevents concurrent enquiry/plot overwrites
 * and persists atomically via temp file + rename.
 */
export function mutateStore<T>(mutator: (store: DataStore) => T | Promise<T>): Promise<T> {
  const next = writeQueue.then(async () => {
    const store = loadStore();
    const result = await mutator(store);
    writeStoreAtomic(store);
    return result;
  });
  writeQueue = next.catch(() => undefined);
  return next;
}

export function appendAudit(store: DataStore, action: string, detail: string) {
  store.auditLog.unshift({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    action,
    detail: detail.slice(0, 240),
  });
  if (store.auditLog.length > 250) {
    store.auditLog.length = 250;
  }
}

export function getPublicConfig(store: DataStore): PublicConfig {
  return {
    projectName: 'Mayur Vantara',
    developerName: 'Mirrikh Group',
    corporateEntity: 'Mirrikh Infratech Pvt. Ltd.',
    location: 'Haripura, Dhandhuka, Gujarat, India',
    nearbyRegion: 'Dholera Smart City',
    mainConnectivity: 'Dhandhuka–Fedra State Highway',
    totalPlots: 852,
    pricingVisible: store.settings.pricingVisible,
    plotColors: store.settings.plotColors,
    statusOverrides: STATUS_OVERRIDES,
    whatsappNumber: store.settings.whatsappNumber,
    contactPhone: store.settings.contactPhone,
    contactEmail: store.settings.contactEmail,
    websiteUrl: 'https://www.mirrikh.com',
    reraNote: store.settings.reraNote,
    reraRegistrationNo: store.settings.reraRegistrationNo,
    offices: BROCHURE_OFFICES,
    socialLinks: [
      { name: 'Facebook', url: 'https://www.mirrikh.com' },
      { name: 'Instagram', url: 'https://www.mirrikh.com' },
      { name: 'LinkedIn', url: 'https://www.mirrikh.com' },
      { name: 'X', url: 'https://www.mirrikh.com' },
      { name: 'YouTube', url: 'https://www.mirrikh.com' },
    ],
  };
}

/**
 * Converts an internal PlotRecord into a safe PublicPlotRecord.
 * - NEVER includes `privateNotes`
 * - ALWAYS overrides custom colors when status is `reserved` or `sold`
 * - Completely omits price fields when `pricingVisible` is false
 */
export function toPublicPlot(plot: PlotRecord, settings: AppSettings): PublicPlotRecord {
  let displayColor = '#2E6B46';
  let displayColorLabel = 'Available';

  if (plot.status === 'sold') {
    displayColor = STATUS_OVERRIDES.sold.hex;
    displayColorLabel = STATUS_OVERRIDES.sold.label;
  } else if (plot.status === 'reserved') {
    displayColor = STATUS_OVERRIDES.reserved.hex;
    displayColorLabel = STATUS_OVERRIDES.reserved.label;
  } else {
    const color = settings.plotColors.find((c) => c.key === plot.colorKey) ?? settings.plotColors[0];
    displayColor = color?.hex ?? '#2E6B46';
    displayColorLabel = color?.label ?? 'Available';
  }

  const out: PublicPlotRecord = {
    plotNumber: plot.plotNumber,
    areaSqYd: plot.areaSqYd,
    zone: plot.zone,
    roadWidthMtr: plot.roadWidthMtr,
    isPremium: plot.isPremium,
    dimensionsLabel: plot.dimensionsLabel,
    status: plot.status,
    colorKey: plot.colorKey,
    displayColor,
    displayColorLabel,
  };

  if (settings.pricingVisible && typeof plot.pricePerSqYd === 'number' && plot.pricePerSqYd > 0) {
    out.pricePerSqYd = plot.pricePerSqYd;
    out.totalPrice = Math.round(plot.pricePerSqYd * plot.areaSqYd);
  }

  return out;
}

export function getPlotsForProject(store: DataStore, projectId: string): PlotRecord[] {
  ensureProjectsInitialized(store);
  const project = store.projects!.find((p) => p.id === projectId);
  if (project?.isCanonical || projectId === 'mayur-vantara') {
    return Object.values(store.plots).sort((a, b) => a.plotNumber - b.plotNumber);
  }
  const list = store.projectPlots?.[projectId] ?? [];
  return [...list].sort((a, b) => a.plotNumber - b.plotNumber);
}

export function getProjectPlotSummary(store: DataStore, projectId: string): ProjectPlotSummary {
  const plots = getPlotsForProject(store, projectId);
  let available = 0;
  let reserved = 0;
  let sold = 0;
  for (const p of plots) {
    if (p.status === 'available') available++;
    else if (p.status === 'reserved') reserved++;
    else if (p.status === 'sold') sold++;
  }
  return {
    total: plots.length,
    available,
    reserved,
    sold,
  };
}

export function toPublicProject(project: ProjectRecord, store: DataStore): PublicProjectRecord {
  return {
    ...project,
    has3DModel: project.modelType === 'vantara_3d',
    plotSummary: getProjectPlotSummary(store, project.id),
  };
}

