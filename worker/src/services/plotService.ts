import { BROCHURE_OFFICES } from '../../../src/shared/brochureData.ts';
import { STATUS_OVERRIDES, TOTAL_PLOTS, VALID_COLOR_KEYS } from '../constants.ts';
import type {
  PlotColorKey,
  PlotQueryFilters,
  PublicConfig,
  PublicPlotRecord,
  StoredSettings,
  VersionedPlotRecord,
} from '../types.ts';

/**
 * Converts an internal PlotRecord into a strictly safe PublicPlotRecord.
 * - NEVER exposes `privateNotes` or `rowVersion`
 * - ALWAYS overrides custom colors when status is `reserved` or `sold`
 * - Completely omits price fields when `pricingVisible` is false
 */
export function toPublicPlot(
  plot: VersionedPlotRecord,
  settings: StoredSettings
): PublicPlotRecord {
  let displayColor = '#2E6B46';
  let displayColorLabel = 'Available';

  if (plot.status === 'sold') {
    displayColor = STATUS_OVERRIDES.sold.hex;
    displayColorLabel = STATUS_OVERRIDES.sold.label;
  } else if (plot.status === 'reserved') {
    displayColor = STATUS_OVERRIDES.reserved.hex;
    displayColorLabel = STATUS_OVERRIDES.reserved.label;
  } else {
    const color =
      settings.plotColors.find((c) => c.key === plot.colorKey) ?? settings.plotColors[0];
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

  if (
    settings.pricingVisible &&
    typeof plot.pricePerSqYd === 'number' &&
    plot.pricePerSqYd > 0
  ) {
    out.pricePerSqYd = plot.pricePerSqYd;
    out.totalPrice = Math.round(plot.pricePerSqYd * plot.areaSqYd);
  }

  return out;
}

export function toPublicConfig(settings: StoredSettings): PublicConfig {
  return {
    projectName: 'Mayur Vantara',
    developerName: 'Mirrikh Group',
    corporateEntity: 'Mirrikh Infratech Pvt. Ltd.',
    location: 'Haripura, Dhandhuka, Gujarat, India',
    nearbyRegion: 'Dholera Smart City',
    mainConnectivity: 'Dhandhuka–Fedra State Highway',
    totalPlots: TOTAL_PLOTS,
    pricingVisible: settings.pricingVisible,
    plotColors: settings.plotColors,
    statusOverrides: STATUS_OVERRIDES,
    whatsappNumber: settings.whatsappNumber,
    contactPhone: settings.contactPhone,
    contactEmail: settings.contactEmail,
    websiteUrl: 'https://www.mirrikh.com',
    reraNote: settings.reraNote,
    reraRegistrationNo: settings.reraRegistrationNo,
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

/** Filters & sorts public plot records with exact parity against Express `GET /api/plots` */
export function filterAndSortPublicPlots(
  allPlots: VersionedPlotRecord[],
  settings: StoredSettings,
  filters: PlotQueryFilters
) {
  let items = allPlots.map((p) => toPublicPlot(p, settings));

  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim().toLowerCase().replace(/^#/, '');
    items = items.filter(
      (p) =>
        String(p.plotNumber).includes(q) ||
        p.zone.toLowerCase().includes(q) ||
        p.displayColorLabel.toLowerCase().includes(q)
    );
  }
  if (filters.status && ['available', 'reserved', 'sold'].includes(filters.status)) {
    items = items.filter((p) => p.status === filters.status);
  }
  if (filters.zone && filters.zone.trim() && filters.zone !== 'all') {
    items = items.filter((p) => p.zone === filters.zone);
  }
  if (
    filters.colorKey &&
    (VALID_COLOR_KEYS as readonly string[]).includes(filters.colorKey)
  ) {
    items = items.filter(
      (p) => p.colorKey === (filters.colorKey as PlotColorKey) && p.status === 'available'
    );
  }
  if (filters.premiumOnly) {
    items = items.filter((p) => p.isPremium);
  }
  if (typeof filters.minArea === 'number' && Number.isFinite(filters.minArea) && filters.minArea > 0) {
    items = items.filter((p) => p.areaSqYd >= filters.minArea!);
  }
  if (typeof filters.maxArea === 'number' && Number.isFinite(filters.maxArea) && filters.maxArea > 0) {
    items = items.filter((p) => p.areaSqYd <= filters.maxArea!);
  }

  // Budget filter ONLY applies when pricing is enabled publicly
  if (settings.pricingVisible) {
    if (
      typeof filters.minBudget === 'number' &&
      Number.isFinite(filters.minBudget) &&
      filters.minBudget > 0
    ) {
      items = items.filter((p) => typeof p.totalPrice === 'number' && p.totalPrice >= filters.minBudget!);
    }
    if (
      typeof filters.maxBudget === 'number' &&
      Number.isFinite(filters.maxBudget) &&
      filters.maxBudget > 0
    ) {
      items = items.filter((p) => typeof p.totalPrice === 'number' && p.totalPrice <= filters.maxBudget!);
    }
  }

  switch (filters.sort) {
    case 'area_asc':
      items.sort((a, b) => a.areaSqYd - b.areaSqYd || a.plotNumber - b.plotNumber);
      break;
    case 'area_desc':
      items.sort((a, b) => b.areaSqYd - a.areaSqYd || a.plotNumber - b.plotNumber);
      break;
    case 'price_asc':
      if (settings.pricingVisible) {
        items.sort((a, b) => (a.totalPrice ?? Infinity) - (b.totalPrice ?? Infinity));
      } else {
        items.sort((a, b) => a.plotNumber - b.plotNumber);
      }
      break;
    case 'price_desc':
      if (settings.pricingVisible) {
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

  const summary = {
    total: allPlots.length,
    available: allPlots.filter((p) => p.status === 'available').length,
    reserved: allPlots.filter((p) => p.status === 'reserved').length,
    sold: allPlots.filter((p) => p.status === 'sold').length,
    pricingVisible: settings.pricingVisible,
  };

  return { summary, totalMatched: items.length, plots: items };
}
