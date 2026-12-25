import React, { useEffect, useRef, useState } from 'react';
import {
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type MapMouseEvent,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Eye,
  EyeOff,
  ImagePlus,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ProjectDefaultViewMode,
  ProjectStatus,
  PublicProjectRecord,
} from '../shared/types.ts';
import {
  createAdminProject,
  deleteAdminProject,
  deleteAdminProjectPlanImage,
  updateAdminProject,
  uploadAdminProjectPlanImage,
} from '../lib/api.ts';

interface AdminProjectsTabProps {
  projects: PublicProjectRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (type: 'ok' | 'err', text: string) => void;
  onManageProjectPlots: (projectId: string) => void;
}

const MINI_MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'esri-sat': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
    },
    'esri-lbl': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
    },
  },
  layers: [
    { id: 'sat', type: 'raster', source: 'esri-sat' },
    { id: 'lbl', type: 'raster', source: 'esri-lbl', paint: { 'raster-opacity': 0.9 } },
  ],
};

const MAX_CLIENT_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

function readImageFileAsDataUrl(file: File): Promise<{ dataUrl: string; aspectRatio: number }> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      reject(new Error('Only PNG, JPEG, or WebP images are allowed (SVG is blocked).'));
      return;
    }
    if (file.size > MAX_CLIENT_IMAGE_BYTES) {
      reject(new Error('Image exceeds the 5 MB upload limit.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Empty image data.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const aspect = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1.25;
        resolve({ dataUrl, aspectRatio: Number(aspect.toFixed(4)) });
      };
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

interface MiniPinPickerProps {
  lat: number;
  lng: number;
  onChange: (nextLat: number, nextLng: number) => void;
}

const MiniPinPicker: React.FC<MiniPinPickerProps> = ({ lat, lng, onChange }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    try {
      setWorkerUrl(new URL('/vendor/maplibre-gl-worker.js', window.location.origin).href);
      const map = new MapLibreMap({
        container: el,
        style: MINI_MAP_STYLE,
        center: [lng, lat],
        zoom: 13.5,
        attributionControl: false,
      });
      map.addControl(new NavigationControl({ showCompass: false }), 'top-right');

      const marker = new Marker({ color: '#C4A46B', draggable: true })
        .setLngLat([lng, lat])
        .addTo(map);

      marker.on('dragend', () => {
        const ll = marker.getLngLat();
        onChangeRef.current(Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6)));
      });

      map.on('click', (e: MapMouseEvent) => {
        marker.setLngLat(e.lngLat);
        onChangeRef.current(Number(e.lngLat.lat.toFixed(6)), Number(e.lngLat.lng.toFixed(6)));
      });

      mapRef.current = map;
      markerRef.current = marker;

      return () => {
        marker.remove();
        map.remove();
        mapRef.current = null;
        markerRef.current = null;
      };
    } catch {
      return undefined;
    }
    // Initialize map once; subsequent lat/lng updates sync via second effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!markerRef.current || !mapRef.current) return;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const cur = markerRef.current.getLngLat();
    if (Math.abs(cur.lat - lat) > 0.00001 || Math.abs(cur.lng - lng) > 0.00001) {
      markerRef.current.setLngLat([lng, lat]);
      mapRef.current.easeTo({ center: [lng, lat], duration: 300 });
    }
  }, [lat, lng]);

  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-semibold text-[#173B29] flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1">
          <MapPin className="w-3.5 h-3.5 text-[#587B3F]" />
          <span>Satellite Pin Picker (drag marker or click map)</span>
        </span>
        <span className="text-[10px] font-normal text-[#85877F] tabular-nums">
          {lat.toFixed(5)}° N, {lng.toFixed(5)}° E
        </span>
      </div>
      <div
        ref={containerRef}
        className="w-full h-[220px] rounded-lg overflow-hidden border border-[#173B29]/20 bg-[#DCE2D7]"
      />
    </div>
  );
};

interface FormState {
  mode: 'create' | 'edit';
  id?: string;
  isCanonical?: boolean;
  planImageUrl?: string | null;
  name: string;
  regionLabel: string;
  corridorNote: string;
  summary: string;
  status: ProjectStatus;
  lat: number;
  lng: number;
  zoomTarget: number;
  defaultViewMode: ProjectDefaultViewMode;
  rotationDeg: number;
  scaleMultiplier: number;
}

const DEFAULT_NEW_FORM: FormState = {
  mode: 'create',
  name: '',
  regionLabel: 'Dholera Region · Gujarat',
  corridorNote: 'Upcoming Mirrikh Group site',
  summary: '',
  status: 'coming_soon',
  lat: 22.4112,
  lng: 72.12,
  zoomTarget: 15,
  defaultViewMode: '2d',
  rotationDeg: 0,
  scaleMultiplier: 1,
};

export const AdminProjectsTab: React.FC<AdminProjectsTabProps> = ({
  projects,
  onRefresh,
  onNotify,
  onManageProjectPlots,
}) => {
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const openCreate = () => setForm({ ...DEFAULT_NEW_FORM });

  const openEdit = (p: PublicProjectRecord) => {
    setForm({
      mode: 'edit',
      id: p.id,
      isCanonical: Boolean(p.isCanonical || p.id === 'mayur-vantara'),
      planImageUrl: p.planImageUrl,
      name: p.name,
      regionLabel: p.regionLabel,
      corridorNote: p.corridorNote,
      summary: p.summary,
      status: p.status,
      lat: p.coordinates.lat,
      lng: p.coordinates.lng,
      zoomTarget: p.zoomTarget,
      defaultViewMode: p.defaultViewMode,
      rotationDeg: p.rotationDeg,
      scaleMultiplier: p.scaleMultiplier,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (form.name.trim().length < 2) {
      onNotify('err', 'Please enter a project name (at least 2 characters).');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: form.name.trim(),
        regionLabel: form.regionLabel.trim(),
        corridorNote: form.corridorNote.trim(),
        summary: form.summary.trim(),
        status: form.status,
        coordinates: { lat: form.lat, lng: form.lng },
        zoomTarget: form.zoomTarget,
        defaultViewMode: form.defaultViewMode,
        rotationDeg: form.rotationDeg,
        scaleMultiplier: form.scaleMultiplier,
      };
      if (form.mode === 'create') {
        await createAdminProject(payload);
        onNotify('ok', `Project "${payload.name}" created.`);
      } else if (form.id) {
        await updateAdminProject(form.id, payload);
        onNotify('ok', `Project "${payload.name}" updated.`);
      }
      setForm(null);
      await onRefresh();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not save project.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickStatus = async (p: PublicProjectRecord, nextStatus: ProjectStatus) => {
    try {
      await updateAdminProject(p.id, { status: nextStatus });
      await onRefresh();
      onNotify('ok', `${p.name} set to ${nextStatus.replace('_', ' ').toUpperCase()}.`);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not update status.');
    }
  };

  const handleDelete = async (p: PublicProjectRecord) => {
    if (p.isCanonical || p.id === 'mayur-vantara') return;
    try {
      await deleteAdminProject(p.id);
      if (form?.id === p.id) setForm(null);
      await onRefresh();
      onNotify('ok', `Project "${p.name}" deleted.`);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not delete project.');
    }
  };

  const handlePlanImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !form?.id || form.isCanonical) return;
    setUploadingImage(true);
    try {
      const { dataUrl, aspectRatio } = await readImageFileAsDataUrl(file);
      const updated = await uploadAdminProjectPlanImage(form.id, dataUrl, aspectRatio);
      setForm((prev) => (prev ? { ...prev, planImageUrl: updated.planImageUrl } : prev));
      await onRefresh();
      onNotify('ok', '2D plan image uploaded and draped onto the satellite map.');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Plan image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleRemovePlanImage = async () => {
    if (!form?.id || form.isCanonical) return;
    setUploadingImage(true);
    try {
      await deleteAdminProjectPlanImage(form.id);
      setForm((prev) => (prev ? { ...prev, planImageUrl: null } : prev));
      await onRefresh();
      onNotify('ok', '2D plan image removed.');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not remove plan image.');
    } finally {
      setUploadingImage(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-display text-2xl text-[#173B29]">Map Projects</h4>
          <p className="text-xs text-[#85877F]">
            Add, edit, hide, or delete map pins, adjust live rotation and scale, or upload custom
            2D plan images for upcoming sites.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Project</span>
        </button>
      </div>

      {/* Create / Edit Editor Panel */}
      {form && (
        <form
          onSubmit={handleSave}
          className="bg-white rounded-xl border border-[#C4A46B] shadow-md p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#173B29]/12">
            <div>
              <h5 className="font-display text-xl text-[#173B29]">
                {form.mode === 'create' ? 'New Map Project' : `Edit: ${form.name}`}
              </h5>
              {form.isCanonical && (
                <p className="text-[11px] text-[#587B3F] font-medium">
                  Canonical flagship project — coordinates, rotation, scale, status, and default
                  view can be tuned live; deletion and plot geometry replacement are locked.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setForm(null)}
              aria-label="Close project editor"
              className="p-1.5 rounded hover:bg-[#ECE9D8] text-[#85877F] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Left column: details */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-xs">
                  <span className="font-semibold text-[#173B29]">Project Name</span>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="mt-1 w-full px-3 py-2 bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg text-xs"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-[#173B29]">Region Label</span>
                  <input
                    type="text"
                    required
                    value={form.regionLabel}
                    onChange={(e) => setForm({ ...form, regionLabel: e.target.value })}
                    className="mt-1 w-full px-3 py-2 bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg text-xs"
                  />
                </label>
              </div>

              <label className="block text-xs">
                <span className="font-semibold text-[#173B29]">Corridor Note</span>
                <input
                  type="text"
                  value={form.corridorNote}
                  onChange={(e) => setForm({ ...form, corridorNote: e.target.value })}
                  className="mt-1 w-full px-3 py-2 bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg text-xs"
                />
              </label>

              <label className="block text-xs">
                <span className="font-semibold text-[#173B29]">Summary</span>
                <textarea
                  rows={2}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  className="mt-1 w-full px-3 py-2 bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg text-xs"
                />
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <label className="block text-xs">
                  <span className="font-semibold text-[#173B29]">Status</span>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}
                    className="mt-1 w-full px-2.5 py-2 bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg text-xs"
                  >
                    <option value="live">Live</option>
                    <option value="coming_soon">Coming Soon</option>
                    <option value="hidden">Hidden</option>
                  </select>
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-[#173B29]">Default View</span>
                  <select
                    value={form.defaultViewMode}
                    disabled={!form.isCanonical}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        defaultViewMode: e.target.value as ProjectDefaultViewMode,
                      })
                    }
                    className="mt-1 w-full px-2.5 py-2 bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg text-xs disabled:opacity-60"
                  >
                    {form.isCanonical && <option value="3d">3D on Map</option>}
                    <option value="2d">2D on Map</option>
                  </select>
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-[#173B29]">Zoom Target</span>
                  <input
                    type="number"
                    min={8}
                    max={19}
                    step={0.1}
                    value={form.zoomTarget}
                    onChange={(e) =>
                      setForm({ ...form, zoomTarget: Number(e.target.value) || 15 })
                    }
                    className="mt-1 w-full px-2.5 py-2 bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg text-xs tabular-nums"
                  />
                </label>
              </div>

              {/* Numeric coords + rotation/scale sliders */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="block text-xs">
                  <span className="font-semibold text-[#173B29]">Latitude</span>
                  <input
                    type="number"
                    step="0.00001"
                    value={form.lat}
                    onChange={(e) => setForm({ ...form, lat: Number(e.target.value) })}
                    className="mt-1 w-full px-2.5 py-2 bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg text-xs tabular-nums"
                  />
                </label>
                <label className="block text-xs">
                  <span className="font-semibold text-[#173B29]">Longitude</span>
                  <input
                    type="number"
                    step="0.00001"
                    value={form.lng}
                    onChange={(e) => setForm({ ...form, lng: Number(e.target.value) })}
                    className="mt-1 w-full px-2.5 py-2 bg-[#F7F5EC] border border-[#173B29]/20 rounded-lg text-xs tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#173B29]">Rotation</span>
                    <span className="tabular-nums text-[#85877F]">{form.rotationDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={form.rotationDeg}
                    onChange={(e) => setForm({ ...form, rotationDeg: Number(e.target.value) })}
                    className="mt-1.5 w-full accent-[#173B29]"
                  />
                </label>
                <label className="block text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#173B29]">Scale</span>
                    <span className="tabular-nums text-[#85877F]">
                      {form.scaleMultiplier.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={3}
                    step={0.05}
                    value={form.scaleMultiplier}
                    onChange={(e) =>
                      setForm({ ...form, scaleMultiplier: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full accent-[#173B29]"
                  />
                </label>
              </div>
            </div>

            {/* Right column: satellite pin picker + 2D plan upload */}
            <div className="space-y-4">
              <MiniPinPicker
                lat={form.lat}
                lng={form.lng}
                onChange={(nextLat, nextLng) =>
                  setForm((prev) => (prev ? { ...prev, lat: nextLat, lng: nextLng } : prev))
                }
              />

              {/* Custom 2D plan image uploader (for saved non-canonical projects) */}
              {form.mode === 'edit' && !form.isCanonical && (
                <div className="p-3.5 rounded-lg bg-[#F7F5EC] border border-[#173B29]/15 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#173B29]">
                      Custom 2D Plan Overlay (PNG / JPG / WebP, max 5 MB)
                    </span>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-md cursor-pointer shrink-0">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{uploadingImage ? 'Uploading...' : form.planImageUrl ? 'Replace' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        disabled={uploadingImage}
                        onChange={handlePlanImageUpload}
                      />
                    </label>
                  </div>
                  {form.planImageUrl ? (
                    <div className="flex items-center gap-3">
                      <img
                        src={form.planImageUrl}
                        alt="Uploaded 2D plan preview"
                        className="w-24 h-16 rounded object-cover border border-[#173B29]/15 bg-white"
                      />
                      <div className="text-[11px] text-[#343A35] space-y-1">
                        <div>Draped live on the satellite map using your coordinates, rotation, and scale.</div>
                        <button
                          type="button"
                          onClick={handleRemovePlanImage}
                          disabled={uploadingImage}
                          className="text-[#B91C1C] font-semibold hover:underline cursor-pointer"
                        >
                          Remove overlay image
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#85877F]">
                      No 2D layout image uploaded yet. Upload one to drape it directly onto the
                      satellite map at this pin.
                    </p>
                  )}
                </div>
              )}

              {form.mode === 'create' && (
                <div className="p-3 rounded-lg bg-[#F7F5EC] border border-[#173B29]/12 text-[11px] text-[#85877F]">
                  Save the project first to upload a custom 2D master plan image or add plot rows.
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#173B29]/12">
            <button
              type="button"
              onClick={() => setForm(null)}
              className="px-4 py-2 text-xs font-semibold text-[#343A35] bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Saving...' : form.mode === 'create' ? 'Create Project' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Projects Table */}
      <div className="bg-white rounded-xl border border-[#173B29]/12 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#ECE9D8] text-[#173B29] uppercase tracking-wider">
              <tr>
                <th className="py-2.5 px-3">Project</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Model</th>
                <th className="py-2.5 px-3">Coordinates</th>
                <th className="py-2.5 px-3 text-right">Plots (Avail/Total)</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#173B29]/10">
              {projects.map((p) => {
                const isCanonical = Boolean(p.isCanonical || p.id === 'mayur-vantara');
                return (
                  <tr key={p.id} className="hover:bg-[#F7F5EC]">
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#173B29]">{p.name}</div>
                      <div className="text-[11px] text-[#85877F]">{p.regionLabel}</div>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        aria-label={`Status for ${p.name}`}
                        value={p.status}
                        onChange={(e) => handleQuickStatus(p, e.target.value as ProjectStatus)}
                        className="px-2 py-1 text-[11px] font-semibold rounded border border-[#173B29]/20 bg-[#F7F5EC] text-[#173B29]"
                      >
                        <option value="live">LIVE</option>
                        <option value="coming_soon">COMING SOON</option>
                        <option value="hidden">HIDDEN</option>
                      </select>
                    </td>
                    <td className="py-3 px-3 text-[#343A35]">
                      {p.modelType === 'vantara_3d'
                        ? '3D + 2D Canonical'
                        : p.modelType === 'image_2d'
                          ? '2D Plan Overlay'
                          : 'Pin Only'}
                      <div className="text-[10px] text-[#85877F] tabular-nums">
                        {p.rotationDeg}° · {p.scaleMultiplier.toFixed(2)}×
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[11px] tabular-nums text-[#343A35]">
                      {p.coordinates.lat.toFixed(4)}° N
                      <br />
                      {p.coordinates.lng.toFixed(4)}° E
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <button
                        type="button"
                        onClick={() => onManageProjectPlots(p.id)}
                        className="font-semibold text-[#173B29] hover:underline cursor-pointer"
                      >
                        {p.plotSummary.available} / {p.plotSummary.total}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          className="px-2.5 py-1 text-xs font-semibold text-[#173B29] bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickStatus(p, p.status === 'hidden' ? 'coming_soon' : 'hidden')
                          }
                          title={p.status === 'hidden' ? 'Show on map' : 'Hide from map'}
                          className="p-1.5 text-[#343A35] hover:bg-[#ECE9D8] rounded cursor-pointer"
                        >
                          {p.status === 'hidden' ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {!isCanonical && (
                          <button
                            type="button"
                            onClick={() => handleDelete(p)}
                            title={`Delete ${p.name}`}
                            className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
    </div>
  );
};
