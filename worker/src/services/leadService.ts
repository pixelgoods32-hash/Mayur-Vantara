import type { VersionedPlotRecord } from '../types.ts';

/** Objective buyer-intent hot-lead scoring matching server.ts */
export function evaluateHotLead(params: {
  selectedPlots: VersionedPlotRecord[];
  message: string;
  isSiteVisit: boolean;
  budgetRange?: string;
}): { isHot: boolean; reasons: string[] } {
  const reasons: string[] = [];

  if (params.isSiteVisit) reasons.push('Requested a site visit');
  if (params.selectedPlots.length >= 2) {
    reasons.push(`Multi-plot interest (${params.selectedPlots.length} plots)`);
  }

  for (const plot of params.selectedPlots) {
    if (plot.areaSqYd >= 450) {
      reasons.push(`Large estate plot #${plot.plotNumber} (${plot.areaSqYd} sq. yd.)`);
      break;
    }
    if (plot.isPremium) {
      reasons.push(`Premium corner/road plot #${plot.plotNumber}`);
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
