export type PlotStatus = 'available' | 'reserved' | 'sold';

export type PlotColorKey =
  | 'color_1'
  | 'color_2'
  | 'color_3'
  | 'color_4'
  | 'color_5'
  | 'color_6'
  | 'color_7'
  | 'color_8'
  | 'color_9'
  | 'color_10';

export interface PlotColorOption {
  key: PlotColorKey;
  label: string;
  hex: string;
  description: string;
}

export interface PlotAreaRange {
  rangeLabel: string;
  start: number;
  end: number;
  areaSqYd: number;
}

export interface PlotGeometry {
  x: number;
  y: number;
  w: number;
  h: number;
  zone: string;
  roadWidthMtr: number;
}

export interface PlotRecord {
  plotNumber: number;
  areaSqYd: number;
  zone: string;
  roadWidthMtr: number;
  isPremium: boolean;
  dimensionsLabel: string;
  status: PlotStatus;
  colorKey: PlotColorKey;
  /** Only returned by admin endpoints or when pricingVisible is true */
  pricePerSqYd?: number | null;
  totalPrice?: number | null;
  /** Strictly admin-only — NEVER included in public responses */
  privateNotes?: string;
  updatedAt?: string;
}

export interface PublicPlotRecord {
  plotNumber: number;
  areaSqYd: number;
  zone: string;
  roadWidthMtr: number;
  isPremium: boolean;
  dimensionsLabel: string;
  status: PlotStatus;
  colorKey: PlotColorKey;
  displayColor: string;
  displayColorLabel: string;
  pricePerSqYd?: number;
  totalPrice?: number;
}

export interface PublicConfig {
  projectName: string;
  developerName: string;
  corporateEntity: string;
  location: string;
  nearbyRegion: string;
  mainConnectivity: string;
  totalPlots: number;
  pricingVisible: boolean;
  plotColors: PlotColorOption[];
  statusOverrides: {
    reserved: { label: string; hex: string };
    sold: { label: string; hex: string };
  };
  whatsappNumber: string;
  contactPhone: string;
  contactEmail: string;
  websiteUrl: string;
  reraNote: string;
  reraRegistrationNo: string;
  offices: {
    label: string;
    address: string;
  }[];
  socialLinks: {
    name: string;
    url: string;
  }[];
}

export interface ConnectivityItem {
  id: string;
  name: string;
  brochureDistanceKm: number;
  category: 'highway' | 'amenity' | 'junction' | 'airport' | 'heritage' | 'dsir';
  note: string;
  /** Normalized pin coordinates on brochure connectivity map (0..100%) */
  mapX: number;
  mapY: number;
}

export interface EnquiryRecord {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  plotNumbers: number[];
  message: string;
  budgetRange?: string;
  preferredContact: 'phone' | 'whatsapp' | 'email';
  isHotLead: boolean;
  hotLeadReasons: string[];
  followUpStatus: 'new' | 'contacted' | 'qualified' | 'scheduled' | 'closed';
  crmSyncStatus: 'pending' | 'synced' | 'failed' | 'not_configured';
  crmContactId?: string;
  crmLastError?: string;
  crmAttempts: number;
  adminNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SiteVisitRecord {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  preferredDate: string;
  preferredTimeSlot: string;
  visitorsCount: number;
  plotNumbers: number[];
  pickupCity?: string;
  notes: string;
  isHotLead: boolean;
  status: 'requested' | 'confirmed' | 'completed' | 'cancelled';
  crmSyncStatus: 'pending' | 'synced' | 'failed' | 'not_configured';
  crmContactId?: string;
  crmLastError?: string;
  crmAttempts: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  detail: string;
}

export interface MasterPlanBlockLayout {
  zone: string;
  label: string;
  plots: {
    plotNumber: number;
    x: number;
    y: number;
    w: number;
    h: number;
    roadWidthMtr: number;
    zone: string;
  }[];
}

export type ProjectStatus = 'live' | 'coming_soon' | 'hidden';
export type ProjectModelType = 'vantara_3d' | 'image_2d' | 'pin_only';
export type ProjectDefaultViewMode = '3d' | '2d';

export interface ProjectPlotSummary {
  total: number;
  available: number;
  reserved: number;
  sold: number;
}

export interface ProjectRecord {
  id: string;
  name: string;
  regionLabel: string;
  corridorNote: string;
  summary: string;
  status: ProjectStatus;
  coordinates: {
    lat: number;
    lng: number;
  };
  zoomTarget: number;
  modelType: ProjectModelType;
  defaultViewMode: ProjectDefaultViewMode;
  rotationDeg: number;
  scaleMultiplier: number;
  planImageUrl?: string | null;
  planImageAspect?: number | null;
  isCanonical?: boolean;
  updatedAt: string;
}

export interface PublicProjectRecord extends ProjectRecord {
  has3DModel: boolean;
  plotSummary: ProjectPlotSummary;
}

