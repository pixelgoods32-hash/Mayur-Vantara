import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Flame,
  LogOut,
  RefreshCw,
  Shield,
  X,
} from 'lucide-react';
import type {
  AuditLogEntry,
  EnquiryRecord,
  PlotColorKey,
  PlotColorOption,
  PlotRecord,
  PlotStatus,
  PublicProjectRecord,
  SiteVisitRecord,
} from '../shared/types.ts';
import {
  bulkUpdateAdminPlots,
  changeAdminPassword,
  createAdminProjectPlots,
  deleteAdminProjectPlot,
  fetchAdminAudit,
  fetchAdminAuthStatus,
  fetchAdminEnquiries,
  fetchAdminMe,
  fetchAdminPlots,
  fetchAdminProjectPlots,
  fetchAdminProjects,
  fetchAdminSettings,
  fetchAdminSiteVisits,
  formatINR,
  loginAdmin,
  logoutAdmin,
  retryEnquirySync,
  setupAdminPassword,
  updateAdminEnquiry,
  updateAdminPlot,
  updateAdminProjectPlot,
  updateAdminSettings,
  updateAdminSiteVisit,
  type AdminSettingsPayload,
} from '../lib/api.ts';
import { AdminProjectsTab } from './AdminProjectsTab.tsx';

interface AdminPortalModalProps {
  open: boolean;
  onClose: () => void;
  onDataChanged: () => void;
}

type AdminTab = 'projects' | 'plots' | 'enquiries' | 'visits' | 'settings' | 'security';

function parseRangeInput(raw: string): number[] {
  const result = new Set<number>();
  for (const part of raw.split(',')) {
    const token = part.trim();
    if (!token) continue;
    if (token.includes('-')) {
      const [aStr, bStr] = token.split('-').map((s) => s.trim());
      const a = Number(aStr);
      const b = Number(bStr);
      if (Number.isInteger(a) && Number.isInteger(b)) {
        const lo = Math.max(1, Math.min(a, b));
        const hi = Math.min(852, Math.max(a, b));
        for (let i = lo; i <= hi; i++) result.add(i);
      }
    } else {
      const n = Number(token);
      if (Number.isInteger(n) && n >= 1 && n <= 852) result.add(n);
    }
  }
  return Array.from(result).sort((a, b) => a - b);
}

export const AdminPortalModal: React.FC<AdminPortalModalProps> = ({
  open,
  onClose,
  onDataChanged,
}) => {
  const [authChecking, setAuthChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [authMode, setAuthMode] = useState<'cloudflare_access' | 'password'>('password');
  const [envManaged, setEnvManaged] = useState(false);
  const [ghlConfigured, setGhlConfigured] = useState(false);

  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('plots');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Loaded Admin Data
  const [projects, setProjects] = useState<PublicProjectRecord[]>([]);
  const [selectedPlotProjectId, setSelectedPlotProjectId] = useState<string>('mayur-vantara');
  const [plots, setPlots] = useState<PlotRecord[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [visits, setVisits] = useState<SiteVisitRecord[]>([]);
  const [settings, setSettings] = useState<AdminSettingsPayload | null>(null);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);

  // Plot editing state
  const [plotSearch, setPlotSearch] = useState('');
  const [editingPlot, setEditingPlot] = useState<PlotRecord | null>(null);
  const [editStatus, setEditStatus] = useState<PlotStatus>('available');
  const [editColor, setEditColor] = useState<PlotColorKey>('color_1');
  const [editRate, setEditRate] = useState('');
  const [editPremium, setEditPremium] = useState(false);
  const [editDims, setEditDims] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Custom project add-plot state
  const [newPlotStart, setNewPlotStart] = useState('1');
  const [newPlotEnd, setNewPlotEnd] = useState('10');
  const [newPlotArea, setNewPlotArea] = useState('180');
  const [newPlotZone, setNewPlotZone] = useState('Phase 1');
  const [newPlotRoad, setNewPlotRoad] = useState('9');

  // Bulk update state
  const [bulkRange, setBulkRange] = useState('');
  const [bulkStatus, setBulkStatus] = useState<'' | PlotStatus>('');
  const [bulkColor, setBulkColor] = useState<'' | PlotColorKey>('');
  const [bulkRate, setBulkRate] = useState('');

  // Password change state
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPwConfirm, setNewPwConfirm] = useState('');

  const flash = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4500);
  };

  const selectedPlotProject = useMemo(
    () => projects.find((p) => p.id === selectedPlotProjectId) ?? null,
    [projects, selectedPlotProjectId]
  );
  const isCanonicalPlotProject =
    selectedPlotProjectId === 'mayur-vantara' || Boolean(selectedPlotProject?.isCanonical);

  const loadPlotsForSelection = useCallback(async (projectId: string) => {
    if (projectId === 'mayur-vantara') {
      const pRes = await fetchAdminPlots();
      setPlots(pRes.plots);
    } else {
      const pRes = await fetchAdminProjectPlots(projectId);
      setPlots(pRes.plots);
    }
  }, []);

  const loadAllAdminData = useCallback(async () => {
    try {
      const [projRes, eRes, vRes, sRes, aRes] = await Promise.all([
        fetchAdminProjects(),
        fetchAdminEnquiries(),
        fetchAdminSiteVisits(),
        fetchAdminSettings(),
        fetchAdminAudit(),
      ]);
      setProjects(projRes.projects);
      setEnquiries(eRes.enquiries);
      setVisits(vRes.siteVisits);
      setSettings(sRes);
      setGhlConfigured(sRes.ghlConfigured);
      setAuditLog(aRes.auditLog);
      await loadPlotsForSelection(selectedPlotProjectId);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Failed to load admin data.');
    }
  }, [loadPlotsForSelection, selectedPlotProjectId]);

  useEffect(() => {
    if (!authenticated) return;
    loadPlotsForSelection(selectedPlotProjectId).catch((err) => {
      flash('err', err instanceof Error ? err.message : 'Could not load project plots.');
    });
  }, [authenticated, selectedPlotProjectId, loadPlotsForSelection]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setAuthChecking(true);
    setAuthError(null);
    Promise.all([fetchAdminAuthStatus(), fetchAdminMe().catch(() => null)])
      .then(([status, me]) => {
        if (!active) return;
        setAuthMode(status.authMode ?? me?.authMode ?? 'password');
        setSetupRequired(status.setupRequired);
        setEnvManaged(status.envManaged);
        setGhlConfigured(Boolean(me?.ghlConfigured ?? status.ghlConfigured));
        if (me?.authenticated) {
          setAuthenticated(true);
          void loadAllAdminData();
        } else {
          setAuthenticated(false);
        }
      })
      .catch(() => {
        if (active) setAuthError('Unable to reach server authentication status.');
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, [open, loadAllAdminData]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (setupRequired) {
      if (passwordInput.length < 10) {
        setAuthError('Password must be at least 10 characters.');
        return;
      }
      if (passwordInput !== confirmPasswordInput) {
        setAuthError('Passwords do not match.');
        return;
      }
    }
    setAuthBusy(true);
    try {
      if (setupRequired) {
        await setupAdminPassword(passwordInput);
        setSetupRequired(false);
      } else {
        await loginAdmin(passwordInput);
      }
      setPasswordInput('');
      setConfirmPasswordInput('');
      setAuthenticated(true);
      await loadAllAdminData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await logoutAdmin();
    setAuthenticated(false);
    setPlots([]);
    setEnquiries([]);
    setVisits([]);
    onClose();
  };

  const filteredPlots = useMemo(() => {
    const q = plotSearch.trim().toLowerCase().replace(/^#/, '');
    if (!q) return plots.slice(0, 60);
    return plots
      .filter(
        (p) =>
          String(p.plotNumber).includes(q) ||
          p.zone.toLowerCase().includes(q) ||
          p.status.includes(q)
      )
      .slice(0, 80);
  }, [plots, plotSearch]);

  const openPlotEditor = (p: PlotRecord) => {
    setEditingPlot(p);
    setEditStatus(p.status);
    setEditColor(p.colorKey);
    setEditRate(p.pricePerSqYd ? String(p.pricePerSqYd) : '');
    setEditPremium(p.isPremium);
    setEditDims(p.dimensionsLabel);
    setEditNotes(p.privateNotes || '');
  };

  const savePlotEdit = async () => {
    if (!editingPlot) return;
    try {
      const rateNum = editRate.trim() ? Number(editRate) : null;
      if (rateNum !== null && (!Number.isFinite(rateNum) || rateNum < 0)) {
        flash('err', 'Rate per sq. yd. must be a valid non-negative number.');
        return;
      }
      if (isCanonicalPlotProject) {
        await updateAdminPlot(editingPlot.plotNumber, {
          status: editStatus,
          colorKey: editColor,
          pricePerSqYd: rateNum,
          isPremium: editPremium,
          dimensionsLabel: editDims,
          privateNotes: editNotes,
        });
      } else {
        await updateAdminProjectPlot(selectedPlotProjectId, editingPlot.plotNumber, {
          status: editStatus,
          colorKey: editColor,
          pricePerSqYd: rateNum,
          isPremium: editPremium,
          dimensionsLabel: editDims,
          privateNotes: editNotes,
        });
      }
      setEditingPlot(null);
      await loadAllAdminData();
      onDataChanged();
      flash('ok', `Plot #${editingPlot.plotNumber} updated.`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not update plot.');
    }
  };

  const handleAddCustomProjectPlots = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCanonicalPlotProject) return;
    const startPlotNumber = Number(newPlotStart);
    const endPlotNumber = Number(newPlotEnd || newPlotStart);
    const areaSqYd = Number(newPlotArea);
    const roadWidthMtr = Number(newPlotRoad);
    if (!Number.isInteger(startPlotNumber) || startPlotNumber < 1) {
      flash('err', 'Enter a valid starting plot number.');
      return;
    }
    try {
      const res = await createAdminProjectPlots(selectedPlotProjectId, {
        startPlotNumber,
        endPlotNumber: Number.isInteger(endPlotNumber) ? endPlotNumber : startPlotNumber,
        areaSqYd: Number.isFinite(areaSqYd) && areaSqYd >= 10 ? areaSqYd : 180,
        zone: newPlotZone.trim() || 'Phase 1',
        roadWidthMtr: Number.isFinite(roadWidthMtr) && roadWidthMtr >= 3 ? roadWidthMtr : 9,
        status: 'available',
        colorKey: 'color_1',
      });
      await loadAllAdminData();
      onDataChanged();
      flash('ok', `Added ${res.added} plot(s) (total: ${res.total}).`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not add plots.');
    }
  };

  const handleDeleteCustomPlot = async (plotNumber: number) => {
    if (isCanonicalPlotProject) return;
    try {
      await deleteAdminProjectPlot(selectedPlotProjectId, plotNumber);
      await loadAllAdminData();
      onDataChanged();
      flash('ok', `Plot #${plotNumber} removed.`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not delete plot.');
    }
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nums = parseRangeInput(bulkRange);
    if (nums.length === 0) {
      flash('err', 'Enter valid plot numbers or ranges (e.g. 1-20, 45, 91).');
      return;
    }
    if (!bulkStatus && !bulkColor && !bulkRate.trim()) {
      flash('err', 'Choose at least one field to update.');
      return;
    }
    try {
      const payload: {
        plotNumbers: number[];
        status?: PlotStatus;
        colorKey?: PlotColorKey;
        pricePerSqYd?: number | null;
      } = { plotNumbers: nums };
      if (bulkStatus) payload.status = bulkStatus;
      if (bulkColor) payload.colorKey = bulkColor;
      if (bulkRate.trim()) {
        const parsedRate = Number(bulkRate);
        if (!Number.isFinite(parsedRate) || parsedRate < 0) {
          flash('err', 'Enter a valid bulk rate per sq. yd.');
          return;
        }
        payload.pricePerSqYd = parsedRate;
      }
      const res = await bulkUpdateAdminPlots(payload);
      setBulkRange('');
      setBulkStatus('');
      setBulkColor('');
      setBulkRate('');
      await loadAllAdminData();
      onDataChanged();
      flash('ok', `Updated ${res.updatedCount} plot(s).`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Bulk update failed.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      const updated = await updateAdminSettings({
        pricingVisible: settings.pricingVisible,
        whatsappNumber: settings.whatsappNumber,
        contactPhone: settings.contactPhone,
        contactEmail: settings.contactEmail,
        reraRegistrationNo: settings.reraRegistrationNo,
        reraNote: settings.reraNote,
        plotColors: settings.plotColors,
      });
      setSettings(updated);
      onDataChanged();
      flash('ok', 'Settings saved and applied across the public site.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not save settings.');
    }
  };

  const handleColorChange = (idx: number, patch: Partial<PlotColorOption>) => {
    if (!settings) return;
    const next = settings.plotColors.map((c, i) => (i === idx ? { ...c, ...patch } : c));
    setSettings({ ...settings, plotColors: next });
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw.length < 10) {
      flash('err', 'New password must be at least 10 characters.');
      return;
    }
    if (newPw !== newPwConfirm) {
      flash('err', 'New passwords do not match.');
      return;
    }
    try {
      const res = await changeAdminPassword(curPw, newPw);
      setCurPw('');
      setNewPw('');
      setNewPwConfirm('');
      setAuthenticated(false);
      flash('ok', res.message);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Password change failed.');
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#092B1B]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-[#F7F5EC] text-[#343A35] w-full max-w-6xl max-h-[92vh] rounded-xl overflow-hidden flex flex-col shadow-2xl border border-[#173B29]/20">
        {/* Header */}
        <div className="px-5 py-4 bg-[#173B29] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-[#C4A46B]" />
            <span className="font-display text-lg">Mayur Vantara · Admin &amp; CRM Console</span>
          </div>
          <div className="flex items-center gap-2">
            {authenticated && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 rounded cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin portal"
              className="p-1.5 hover:bg-white/15 rounded cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {authChecking ? (
          <div className="p-12 text-center text-sm text-[#85877F]">Checking session status...</div>
        ) : !authenticated && authMode === 'cloudflare_access' ? (
          <div className="p-8 sm:p-12 flex items-center justify-center">
            <div className="w-full max-w-md bg-white border border-[#173B29]/15 rounded-xl p-6 sm:p-8 space-y-4 text-center">
              <h3 className="font-display text-2xl text-[#173B29]">
                Protected by Cloudflare Access
              </h3>
              <p className="text-xs text-[#85877F] leading-relaxed">
                This private administration portal requires verification through your authorized
                Cloudflare Access account. Please sign in through Access and reload this page.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg cursor-pointer"
              >
                Return to Website
              </button>
            </div>
          </div>
        ) : !authenticated ? (
          <div className="p-8 sm:p-12 flex items-center justify-center">
            <form
              onSubmit={handleAuthSubmit}
              className="w-full max-w-md bg-white border border-[#173B29]/15 rounded-xl p-6 sm:p-8 space-y-4"
            >
              <h3 className="font-display text-2xl text-[#173B29]">
                {setupRequired ? 'First-Run Admin Setup' : 'Administrator Sign In'}
              </h3>
              <p className="text-xs text-[#85877F] leading-relaxed">
                {setupRequired
                  ? 'No administrator password is configured yet. Create a strong password (minimum 10 characters) to claim and protect the Mayur Vantara admin console.'
                  : 'Enter your administrator password to manage the 852-plot inventory, pricing visibility, custom plot colors, and CRM leads.'}
              </p>

              <div>
                <label className="block text-xs font-semibold text-[#173B29] mb-1">
                  {setupRequired ? 'Create Password (min. 10 chars)' : 'Password'}
                </label>
                <input
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••••"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
                />
              </div>

              {setupRequired && (
                <div>
                  <label className="block text-xs font-semibold text-[#173B29] mb-1">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B29]"
                  />
                </div>
              )}

              {authError && (
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 text-xs text-[#991B1B]">
                  {authError}
                </div>
              )}
              {toast && (
                <div
                  className={`p-3 rounded-lg text-xs ${
                    toast.type === 'ok'
                      ? 'bg-[#ECFDF5] border border-[#173B29]/30 text-[#173B29]'
                      : 'bg-[#FEF2F2] border border-[#DC2626]/30 text-[#991B1B]'
                  }`}
                >
                  {toast.text}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg cursor-pointer disabled:opacity-60"
              >
                {authBusy ? 'Verifying...' : setupRequired ? 'Set Password & Enter' : 'Sign In'}
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">
            {/* Tabs + Toast */}
            <div className="px-5 py-2.5 bg-white border-b border-[#173B29]/12 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ['projects', `Projects (${projects.length})`],
                    ['plots', `Plots (${plots.length})`],
                    ['enquiries', `Enquiries (${enquiries.length})`],
                    ['visits', `Site Visits (${visits.length})`],
                    ['settings', 'Pricing & Colors'],
                    ['security', 'Security & Audit'],
                  ] as [AdminTab, string][]
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === tab
                        ? 'bg-[#173B29] text-white'
                        : 'text-[#343A35] hover:bg-[#ECE9D8]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {toast && (
                <div
                  className={`px-3 py-1.5 rounded text-xs font-medium ${
                    toast.type === 'ok'
                      ? 'bg-[#ECFDF5] text-[#173B29] border border-[#173B29]/25'
                      : 'bg-[#FEF2F2] text-[#991B1B] border border-[#DC2626]/25'
                  }`}
                >
                  {toast.text}
                </div>
              )}
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-auto p-5 space-y-6">
              {/* TAB: PROJECTS */}
              {activeTab === 'projects' && (
                <AdminProjectsTab
                  projects={projects}
                  onRefresh={async () => {
                    await loadAllAdminData();
                    onDataChanged();
                  }}
                  onNotify={flash}
                  onManageProjectPlots={(projectId) => {
                    setSelectedPlotProjectId(projectId);
                    setActiveTab('plots');
                  }}
                />
              )}

              {/* TAB: PLOTS */}
              {activeTab === 'plots' && (
                <>
                  {/* Project Selector */}
                  <div className="bg-white p-3.5 rounded-xl border border-[#173B29]/12 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <label className="text-xs font-semibold text-[#173B29]">
                        Active Project Inventory:
                      </label>
                      <select
                        value={selectedPlotProjectId}
                        onChange={(e) => setSelectedPlotProjectId(e.target.value)}
                        className="px-3 py-1.5 text-xs font-semibold bg-[#F7F5EC] border border-[#173B29]/25 rounded-lg text-[#173B29]"
                      >
                        {projects.map((proj) => (
                          <option key={proj.id} value={proj.id}>
                            {proj.name} ({proj.plotSummary.total} plots)
                          </option>
                        ))}
                      </select>
                    </div>
                    <span className="text-[11px] text-[#85877F]">
                      {isCanonicalPlotProject
                        ? 'Canonical 852-plot Mayur Vantara layout'
                        : 'Custom project inventory — add, edit, or remove plots below'}
                    </span>
                  </div>

                  {/* Bulk update form (canonical Mayur Vantara) or Add-Plots form (custom projects) */}
                  {isCanonicalPlotProject ? (
                  <form
                    onSubmit={handleBulkSubmit}
                    className="bg-white p-4 rounded-xl border border-[#173B29]/12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                  >
                    <div>
                      <label className="block text-[11px] font-semibold text-[#173B29] mb-1">
                        Bulk Range (e.g. 1-20, 45)
                      </label>
                      <input
                        type="text"
                        value={bulkRange}
                        onChange={(e) => setBulkRange(e.target.value)}
                        placeholder="e.g. 1-10, 91"
                        className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#173B29] mb-1">
                        Status
                      </label>
                      <select
                        value={bulkStatus}
                        onChange={(e) => setBulkStatus(e.target.value as '' | PlotStatus)}
                        className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                      >
                        <option value="">Keep current</option>
                        <option value="available">Available</option>
                        <option value="reserved">Reserved</option>
                        <option value="sold">Sold</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#173B29] mb-1">
                        Custom Color Category
                      </label>
                      <select
                        value={bulkColor}
                        onChange={(e) => setBulkColor(e.target.value as '' | PlotColorKey)}
                        className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                      >
                        <option value="">Keep current</option>
                        {(settings?.plotColors || []).map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#173B29] mb-1">
                        Rate / Sq. Yd. (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={bulkRate}
                        onChange={(e) => setBulkRate(e.target.value)}
                        placeholder="Leave blank"
                        className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded tabular-nums"
                      />
                    </div>
                    <button
                      type="submit"
                      className="py-2 px-4 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded cursor-pointer"
                    >
                      Apply Bulk Update
                    </button>
                  </form>
                  ) : (
                  <form
                    onSubmit={handleAddCustomProjectPlots}
                    className="bg-white p-4 rounded-xl border border-[#173B29]/12 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end"
                  >
                    <div>
                      <label className="block text-[11px] font-semibold text-[#173B29] mb-1">
                        Start Plot #
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={newPlotStart}
                        onChange={(e) => setNewPlotStart(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#173B29] mb-1">
                        End Plot #
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={newPlotEnd}
                        onChange={(e) => setNewPlotEnd(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#173B29] mb-1">
                        Area (Sq. Yd.)
                      </label>
                      <input
                        type="number"
                        min={10}
                        value={newPlotArea}
                        onChange={(e) => setNewPlotArea(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#173B29] mb-1">
                        Zone / Phase
                      </label>
                      <input
                        type="text"
                        value={newPlotZone}
                        onChange={(e) => setNewPlotZone(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#173B29] mb-1">
                        Road (mtr)
                      </label>
                      <input
                        type="number"
                        min={3}
                        value={newPlotRoad}
                        onChange={(e) => setNewPlotRoad(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded tabular-nums"
                      />
                    </div>
                    <button
                      type="submit"
                      className="py-2 px-4 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded cursor-pointer"
                    >
                      Add Plot(s)
                    </button>
                  </form>
                  )}

                  {/* Search + table */}
                  <div className="bg-white rounded-xl border border-[#173B29]/12 overflow-hidden">
                    <div className="p-3.5 border-b border-[#173B29]/10 flex items-center justify-between gap-4">
                      <input
                        type="text"
                        value={plotSearch}
                        onChange={(e) => setPlotSearch(e.target.value)}
                        placeholder="Search plot #, sector, or status..."
                        className="w-full max-w-xs px-3 py-1.5 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                      />
                      <span className="text-[11px] text-[#85877F] shrink-0">
                        Showing {filteredPlots.length} rows
                      </span>
                    </div>
                    <div className="overflow-x-auto max-h-[420px]">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="sticky top-0 bg-[#ECE9D8] text-[#173B29] uppercase tracking-wider">
                          <tr>
                            <th className="py-2.5 px-3">Plot #</th>
                            <th className="py-2.5 px-3">Area</th>
                            <th className="py-2.5 px-3">Sector</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3">Color Tag</th>
                            <th className="py-2.5 px-3 text-right">Rate / Total</th>
                            <th className="py-2.5 px-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#173B29]/10">
                          {filteredPlots.map((p) => {
                            const cObj = settings?.plotColors.find((c) => c.key === p.colorKey);
                            return (
                              <tr key={p.plotNumber} className="hover:bg-[#F7F5EC]">
                                <td className="py-2.5 px-3 font-bold text-[#173B29] tabular-nums">
                                  #{p.plotNumber}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums">
                                  {p.areaSqYd.toFixed(2)} sq. yd.
                                </td>
                                <td className="py-2.5 px-3">{p.zone}</td>
                                <td className="py-2.5 px-3 font-semibold uppercase">
                                  <span
                                    style={{
                                      color:
                                        p.status === 'sold'
                                          ? '#B91C1C'
                                          : p.status === 'reserved'
                                            ? '#B45309'
                                            : '#173B29',
                                    }}
                                  >
                                    {p.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3">
                                  <span className="inline-flex items-center gap-1.5">
                                    <span
                                      className="w-2.5 h-2.5 rounded-sm"
                                      style={{ backgroundColor: cObj?.hex || '#2E6B46' }}
                                    />
                                    <span>{cObj?.label || p.colorKey}</span>
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right tabular-nums">
                                  {p.pricePerSqYd
                                    ? `${formatINR(p.pricePerSqYd)} / ${formatINR(p.totalPrice || 0)}`
                                    : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openPlotEditor(p)}
                                      className="px-2.5 py-1 text-xs font-semibold text-[#173B29] bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                    {!isCanonicalPlotProject && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteCustomPlot(p.plotNumber)}
                                        className="px-2 py-1 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] rounded cursor-pointer"
                                      >
                                        Delete
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}

              {/* TAB: ENQUIRIES */}
              {activeTab === 'enquiries' && (
                <div className="space-y-4">
                  <div className="text-xs text-[#85877F]">
                    GoHighLevel CRM status:{' '}
                    <strong className="text-[#173B29]">
                      {ghlConfigured ? 'Configured via server secrets' : 'Not configured (leads stored locally)'}
                    </strong>
                  </div>
                  {enquiries.length === 0 ? (
                    <div className="bg-white rounded-xl border border-[#173B29]/12 p-10 text-center text-sm text-[#85877F]">
                      No enquiries submitted yet.
                    </div>
                  ) : (
                    enquiries.map((enq) => (
                      <div
                        key={enq.id}
                        className="bg-white rounded-xl border border-[#173B29]/12 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-sm text-[#173B29]">{enq.fullName}</strong>
                            {enq.isHotLead && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F47721]">
                                <Flame className="w-3.5 h-3.5" />
                                Hot Lead
                              </span>
                            )}
                            <span className="text-xs text-[#85877F]">
                              · {new Date(enq.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <div className="text-xs text-[#343A35] tabular-nums">
                            {enq.phone} · {enq.email} · Plots:{' '}
                            <strong>{enq.plotNumbers.length ? enq.plotNumbers.map((n) => `#${n}`).join(', ') : 'General'}</strong>
                          </div>
                          {enq.message && (
                            <p className="text-xs text-[#85877F]">{enq.message}</p>
                          )}
                          <div className="text-[11px] text-[#85877F]">
                            CRM Sync: <strong className="text-[#173B29]">{enq.crmSyncStatus}</strong>
                            {enq.crmLastError && <span className="text-[#B91C1C]"> ({enq.crmLastError})</span>}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            aria-label="Update enquiry status"
                            value={enq.followUpStatus}
                            onChange={async (e) => {
                              try {
                                await updateAdminEnquiry(enq.id, {
                                  followUpStatus: e.target.value as EnquiryRecord['followUpStatus'],
                                });
                                await loadAllAdminData();
                              } catch (err) {
                                flash('err', err instanceof Error ? err.message : 'Update failed.');
                              }
                            }}
                            className="px-2.5 py-1.5 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                          >
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="qualified">Qualified</option>
                            <option value="scheduled">Scheduled</option>
                            <option value="closed">Closed</option>
                          </select>
                          <button
                            type="button"
                            onClick={async () => {
                              await updateAdminEnquiry(enq.id, { isHotLead: !enq.isHotLead });
                              await loadAllAdminData();
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded cursor-pointer"
                          >
                            {enq.isHotLead ? 'Unflag Hot' : 'Mark Hot'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const r = await retryEnquirySync(enq.id);
                                await loadAllAdminData();
                                flash('ok', `CRM sync status: ${r.enquiry.crmSyncStatus}`);
                              } catch (err) {
                                flash('err', err instanceof Error ? err.message : 'Sync failed.');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Sync CRM</span>
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB: SITE VISITS */}
              {activeTab === 'visits' && (
                <div className="space-y-4">
                  {visits.length === 0 ? (
                    <div className="bg-white rounded-xl border border-[#173B29]/12 p-10 text-center text-sm text-[#85877F]">
                      No site visits requested yet.
                    </div>
                  ) : (
                    visits.map((v) => (
                      <div
                        key={v.id}
                        className="bg-white rounded-xl border border-[#173B29]/12 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <strong className="text-sm text-[#173B29]">{v.fullName}</strong>
                          <div className="text-xs text-[#343A35] tabular-nums">
                            {v.preferredDate} · {v.preferredTimeSlot} · {v.visitorsCount} visitor(s)
                          </div>
                          <div className="text-xs text-[#85877F]">
                            {v.phone} · {v.email}
                            {v.plotNumbers.length > 0 && ` · Plots: ${v.plotNumbers.map((n) => `#${n}`).join(', ')}`}
                          </div>
                        </div>
                        <select
                          value={v.status}
                          onChange={async (e) => {
                            await updateAdminSiteVisit(v.id, {
                              status: e.target.value as SiteVisitRecord['status'],
                            });
                            await loadAllAdminData();
                          }}
                          className="px-3 py-1.5 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                        >
                          <option value="requested">Requested</option>
                          <option value="confirmed">Confirmed</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB: SETTINGS (Pricing Visibility + 10 Plot Colors) */}
              {activeTab === 'settings' && settings && (
                <form onSubmit={handleSaveSettings} className="space-y-6">
                  <div className="bg-white p-5 rounded-xl border border-[#173B29]/12 space-y-4">
                    <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#173B29]/10">
                      <div>
                        <h4 className="font-display text-xl text-[#173B29]">
                          Public Pricing Visibility
                        </h4>
                        <p className="text-xs text-[#85877F]">
                          When hidden, prices are completely stripped from public APIs, cards,
                          filters, and sorting.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-semibold text-[#173B29]">
                        <input
                          type="checkbox"
                          checked={settings.pricingVisible}
                          onChange={(e) =>
                            setSettings({ ...settings, pricingVisible: e.target.checked })
                          }
                          className="w-4 h-4 accent-[#173B29]"
                        />
                        <span>{settings.pricingVisible ? 'Shown Publicly' : 'Hidden Publicly'}</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#173B29] mb-1">
                          WhatsApp Number (digits w/ country code)
                        </label>
                        <input
                          type="text"
                          value={settings.whatsappNumber}
                          onChange={(e) =>
                            setSettings({ ...settings, whatsappNumber: e.target.value })
                          }
                          placeholder="e.g. 9198XXXXXXXX"
                          className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#173B29] mb-1">
                          Public Telephone
                        </label>
                        <input
                          type="text"
                          value={settings.contactPhone}
                          onChange={(e) =>
                            setSettings({ ...settings, contactPhone: e.target.value })
                          }
                          placeholder="+91 ..."
                          className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#173B29] mb-1">
                          Official Email
                        </label>
                        <input
                          type="email"
                          value={settings.contactEmail}
                          onChange={(e) =>
                            setSettings({ ...settings, contactEmail: e.target.value })
                          }
                          className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#173B29] mb-1">
                          MahaRERA / GujRERA Registration No.
                        </label>
                        <input
                          type="text"
                          value={settings.reraRegistrationNo}
                          onChange={(e) =>
                            setSettings({ ...settings, reraRegistrationNo: e.target.value })
                          }
                          className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#173B29] mb-1">
                          RERA Disclaimer Note
                        </label>
                        <input
                          type="text"
                          value={settings.reraNote}
                          onChange={(e) => setSettings({ ...settings, reraNote: e.target.value })}
                          className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 10 Configurable Plot Colors */}
                  <div className="bg-white p-5 rounded-xl border border-[#173B29]/12 space-y-4">
                    <div>
                      <h4 className="font-display text-xl text-[#173B29]">
                        10 Configurable Plot Colors &amp; Meanings
                      </h4>
                      <p className="text-xs text-[#85877F]">
                        Available plots display their assigned color below. Reserved (Amber
                        #D97706) and Sold (Red #DC2626) ALWAYS override custom plot colors.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {settings.plotColors.map((c, idx) => (
                        <div
                          key={c.key}
                          className="p-3 rounded-lg bg-[#F7F5EC] border border-[#173B29]/12 flex items-start gap-3"
                        >
                          <input
                            type="color"
                            value={c.hex}
                            onChange={(e) => handleColorChange(idx, { hex: e.target.value })}
                            aria-label={`Color ${idx + 1} swatch`}
                            className="w-9 h-9 rounded border border-[#173B29]/20 cursor-pointer shrink-0 bg-transparent"
                          />
                          <div className="flex-1 space-y-1.5 min-w-0">
                            <input
                              type="text"
                              value={c.label}
                              onChange={(e) => handleColorChange(idx, { label: e.target.value })}
                              className="w-full px-2 py-1 text-xs font-semibold bg-white border border-[#173B29]/15 rounded"
                            />
                            <input
                              type="text"
                              value={c.description}
                              onChange={(e) =>
                                handleColorChange(idx, { description: e.target.value })
                              }
                              className="w-full px-2 py-1 text-[11px] bg-white border border-[#173B29]/15 rounded text-[#85877F]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="px-6 py-2.5 text-sm font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg cursor-pointer"
                  >
                    Save Settings &amp; Colors
                  </button>
                </form>
              )}

              {/* TAB: SECURITY & AUDIT */}
              {activeTab === 'security' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <form
                    onSubmit={handlePasswordChange}
                    className="bg-white p-5 rounded-xl border border-[#173B29]/12 space-y-4 h-fit"
                  >
                    <h4 className="font-display text-xl text-[#173B29]">
                      Change Administrator Password
                    </h4>
                    {envManaged ? (
                      <p className="text-xs text-[#85877F] leading-relaxed">
                        Your administrator password is managed via the server{' '}
                        <strong>ADMIN_PASSWORD</strong> secret. Update it inside environment
                        secrets settings.
                      </p>
                    ) : (
                      <>
                        <p className="text-xs text-[#85877F]">
                          Changing your password immediately revokes all active administrator
                          sessions on every device. Minimum 10 characters required.
                        </p>
                        <input
                          type="password"
                          required
                          value={curPw}
                          onChange={(e) => setCurPw(e.target.value)}
                          placeholder="Current password"
                          className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                        />
                        <input
                          type="password"
                          required
                          value={newPw}
                          onChange={(e) => setNewPw(e.target.value)}
                          placeholder="New password (min. 10 chars)"
                          className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                        />
                        <input
                          type="password"
                          required
                          value={newPwConfirm}
                          onChange={(e) => setNewPwConfirm(e.target.value)}
                          placeholder="Confirm new password"
                          className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                        />
                        <button
                          type="submit"
                          className="px-5 py-2 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded cursor-pointer"
                        >
                          Update Password &amp; Revoke Sessions
                        </button>
                      </>
                    )}
                  </form>

                  <div className="bg-white p-5 rounded-xl border border-[#173B29]/12 space-y-3">
                    <h4 className="font-display text-xl text-[#173B29]">Recent Activity Log</h4>
                    <div className="max-h-72 overflow-auto divide-y divide-[#173B29]/10 text-xs">
                      {auditLog.map((entry) => (
                        <div key={entry.id} className="py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="text-[#173B29]">{entry.action}</strong>
                            <span className="text-[10px] text-[#85877F] tabular-nums">
                              {new Date(entry.timestamp).toLocaleString()}
                            </span>
                          </div>
                          <div className="text-[#85877F] mt-0.5">{entry.detail}</div>
                        </div>
                      ))}
                      {auditLog.length === 0 && (
                        <div className="py-6 text-center text-[#85877F]">No activity logged yet.</div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Individual Plot Editor Sub-Modal */}
      {editingPlot && (
        <div
          className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4"
          onClick={() => setEditingPlot(null)}
        >
          <div
            className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="font-display text-2xl text-[#173B29]">
              Edit Plot #{editingPlot.plotNumber}
            </h4>
            <div className="text-xs text-[#85877F]">
              Brochure Area: {editingPlot.areaSqYd.toFixed(2)} Sq. Yds. · {editingPlot.zone}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#173B29] mb-1">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as PlotStatus)}
                  className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                >
                  <option value="available">Available</option>
                  <option value="reserved">Reserved</option>
                  <option value="sold">Sold</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#173B29] mb-1">
                  Color Tag
                </label>
                <select
                  value={editColor}
                  onChange={(e) => setEditColor(e.target.value as PlotColorKey)}
                  className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                >
                  {(settings?.plotColors || []).map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#173B29] mb-1">
                  Rate / Sq. Yd. (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={editRate}
                  onChange={(e) => setEditRate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#173B29] mb-1">
                  Dimensions
                </label>
                <input
                  type="text"
                  value={editDims}
                  onChange={(e) => setEditDims(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#173B29]">
              <input
                type="checkbox"
                checked={editPremium}
                onChange={(e) => setEditPremium(e.target.checked)}
                className="accent-[#173B29]"
              />
              <span>Mark as Premium Plot</span>
            </label>
            <div>
              <label className="block text-[11px] font-semibold text-[#173B29] mb-1">
                Private Admin Notes (never shown publicly)
              </label>
              <textarea
                rows={2}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingPlot(null)}
                className="px-4 py-2 text-xs font-semibold text-[#343A35] bg-[#ECE9D8] rounded cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={savePlotEdit}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#173B29] rounded cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
