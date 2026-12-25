import type { WorkerRepositories } from '../interfaces.ts';
import { createD1AdminRepository } from './adminRepository.ts';
import { createD1AuditRepository } from './auditRepository.ts';
import { createD1EnquiryRepository } from './enquiryRepository.ts';
import { createD1PlotRepository } from './plotRepository.ts';
import { createD1SettingsRepository } from './settingsRepository.ts';
import { createD1SiteVisitRepository } from './siteVisitRepository.ts';

export function createD1Repositories(db: D1Database): WorkerRepositories {
  return {
    plots: createD1PlotRepository(db),
    settings: createD1SettingsRepository(db),
    enquiries: createD1EnquiryRepository(db),
    siteVisits: createD1SiteVisitRepository(db),
    admin: createD1AdminRepository(db),
    audit: createD1AuditRepository(db),
  };
}
