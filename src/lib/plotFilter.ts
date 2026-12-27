import type { PlotStatus, PublicPlotRecord } from '../shared/types.ts';

export type PlotAreaBucket = 'all' | 'under150' | '150to250' | '250to450' | 'over450';

export type PlotSortOption =
  | 'plot_asc'
  | 'plot_desc'
  | 'area_asc'
  | 'area_desc'
  | 'price_asc'
  | 'price_desc';

export type PlotQuickFilterId =
  | 'all'
  | 'available'
  | 'premium'
  | 'estate450'
  | 'road12m';

export interface PlotFilterCriteria {
  search: string;
  status: 'all' | PlotStatus;
  zone: string;
  colorKey: string;
  areaBucket: PlotAreaBucket;
  roadWidthMtr: 'all' | number;
  premiumOnly: boolean;
  /** Applied only when `pricingVisible` is true and value is positive. */
  maxBudgetLakhs: string;
  sortBy: PlotSortOption;
}

export const DEFAULT_PLOT_FILTER: PlotFilterCriteria = {
  search: '',
  status: 'all',
  zone: 'all',
  colorKey: 'all',
  areaBucket: 'all',
  roadWidthMtr: 'all',
  premiumOnly: false,
  maxBudgetLakhs: '',
  sortBy: 'plot_asc',
};

/**
 * Pure predicate returning whether a single plot record matches the active filter criteria.
 * Respects `pricingVisible` so hidden prices can never leak into filter behavior.
 */
export function matchesPlotFilter(
  plot: PublicPlotRecord,
  criteria: PlotFilterCriteria,
  pricingVisible: boolean
): boolean {
  const q = criteria.search.trim().toLowerCase().replace(/^#/, '');
  if (q) {
    const matchesQuery =
      String(plot.plotNumber).includes(q) ||
      plot.zone.toLowerCase().includes(q) ||
      plot.displayColorLabel.toLowerCase().includes(q);
    if (!matchesQuery) return false;
  }

  if (criteria.status !== 'all' && plot.status !== criteria.status) {
    return false;
  }

  if (criteria.zone !== 'all' && plot.zone !== criteria.zone) {
    return false;
  }

  // Custom color tags apply strictly to available plots (Reserved/Sold override colors).
  if (criteria.colorKey !== 'all') {
    if (plot.status !== 'available' || plot.colorKey !== criteria.colorKey) {
      return false;
    }
  }

  if (criteria.roadWidthMtr !== 'all' && plot.roadWidthMtr !== criteria.roadWidthMtr) {
    return false;
  }

  if (criteria.premiumOnly && !plot.isPremium) {
    return false;
  }

  switch (criteria.areaBucket) {
    case 'under150':
      if (plot.areaSqYd >= 150) return false;
      break;
    case '150to250':
      if (plot.areaSqYd < 150 || plot.areaSqYd > 250) return false;
      break;
    case '250to450':
      if (plot.areaSqYd <= 250 || plot.areaSqYd > 450) return false;
      break;
    case 'over450':
      if (plot.areaSqYd <= 450) return false;
      break;
    default:
      break;
  }

  if (pricingVisible && criteria.maxBudgetLakhs.trim()) {
    const cap = Number(criteria.maxBudgetLakhs) * 100_000;
    if (Number.isFinite(cap) && cap > 0) {
      if (typeof plot.totalPrice !== 'number' || plot.totalPrice > cap) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Pure filter + deterministic sort pipeline shared by Map, 3D, and List views.
 */
export function filterAndSortPlots<T extends PublicPlotRecord>(
  plots: readonly T[],
  criteria: PlotFilterCriteria,
  pricingVisible: boolean
): T[] {
  if (!Array.isArray(plots)) return [];
  const filtered = plots.filter((plot) => matchesPlotFilter(plot, criteria, pricingVisible));

  switch (criteria.sortBy) {
    case 'plot_desc':
      return filtered.sort((a, b) => b.plotNumber - a.plotNumber);
    case 'area_asc':
      return filtered.sort((a, b) => a.areaSqYd - b.areaSqYd || a.plotNumber - b.plotNumber);
    case 'area_desc':
      return filtered.sort((a, b) => b.areaSqYd - a.areaSqYd || a.plotNumber - b.plotNumber);
    case 'price_asc':
      if (pricingVisible) {
        return filtered.sort(
          (a, b) => (a.totalPrice ?? Infinity) - (b.totalPrice ?? Infinity) || a.plotNumber - b.plotNumber
        );
      }
      return filtered.sort((a, b) => a.plotNumber - b.plotNumber);
    case 'price_desc':
      if (pricingVisible) {
        return filtered.sort(
          (a, b) => (b.totalPrice ?? -1) - (a.totalPrice ?? -1) || a.plotNumber - b.plotNumber
        );
      }
      return filtered.sort((a, b) => a.plotNumber - b.plotNumber);
    default:
      return filtered.sort((a, b) => a.plotNumber - b.plotNumber);
  }
}

/**
 * Returns a Set of matching plot numbers for fast dimming/highlighting in 2D/3D plans.
 */
export function getMatchingPlotNumberSet(
  plots: readonly PublicPlotRecord[],
  criteria: PlotFilterCriteria,
  pricingVisible: boolean
): Set<number> {
  const set = new Set<number>();
  if (!Array.isArray(plots)) return set;
  for (const plot of plots) {
    if (matchesPlotFilter(plot, criteria, pricingVisible)) {
      set.add(plot.plotNumber);
    }
  }
  return set;
}

/**
 * Counts how many non-default filter constraints are currently active.
 */
export function countActivePlotFilters(
  criteria: PlotFilterCriteria,
  pricingVisible: boolean
): number {
  let count = 0;
  if (criteria.search.trim()) count++;
  if (criteria.status !== 'all') count++;
  if (criteria.zone !== 'all') count++;
  if (criteria.colorKey !== 'all') count++;
  if (criteria.areaBucket !== 'all') count++;
  if (criteria.roadWidthMtr !== 'all') count++;
  if (criteria.premiumOnly) count++;
  if (pricingVisible && criteria.maxBudgetLakhs.trim()) count++;
  return count;
}

/**
 * Applies a quick-filter preset while preserving unrelated search/sort preferences.
 */
export function applyQuickPlotFilter(
  current: PlotFilterCriteria,
  preset: PlotQuickFilterId
): PlotFilterCriteria {
  switch (preset) {
    case 'available':
      return { ...DEFAULT_PLOT_FILTER, search: current.search, sortBy: current.sortBy, status: 'available' };
    case 'premium':
      return { ...DEFAULT_PLOT_FILTER, search: current.search, sortBy: current.sortBy, premiumOnly: true };
    case 'estate450':
      return { ...DEFAULT_PLOT_FILTER, search: current.search, sortBy: current.sortBy, areaBucket: 'over450' };
    case 'road12m':
      return { ...DEFAULT_PLOT_FILTER, search: current.search, sortBy: current.sortBy, roadWidthMtr: 12 };
    default:
      return { ...DEFAULT_PLOT_FILTER, search: current.search, sortBy: current.sortBy };
  }
}

/**
 * Derives live availability counts strictly from verified plot records.
 */
export function summarizePlotAvailability(plots: readonly PublicPlotRecord[]): {
  total: number;
  available: number;
  reserved: number;
  sold: number;
} {
  let available = 0;
  let reserved = 0;
  let sold = 0;
  if (!Array.isArray(plots)) {
    return { total: 0, available: 0, reserved: 0, sold: 0 };
  }
  for (const plot of plots) {
    if (plot.status === 'available') available++;
    else if (plot.status === 'reserved') reserved++;
    else if (plot.status === 'sold') sold++;
  }
  return { total: plots.length, available, reserved, sold };
}
