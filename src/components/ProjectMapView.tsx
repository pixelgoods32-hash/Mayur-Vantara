import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type ImageSource,
  type MapMouseEvent,
  type StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  AlertTriangle,
  Box,
  Compass,
  Eye,
  EyeOff,
  Layers,
  List,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  RotateCcw,
  Satellite,
  X,
} from 'lucide-react';
import { PROJECT_MAP_LOCATIONS } from '../shared/projectLocations.ts';
import type {
  PlotColorOption,
  PlotStatus,
  PublicPlotRecord,
  PublicProjectRecord,
} from '../shared/types.ts';
import { fetchPublicProjectPlots, type MasterPlanApiPlot } from '../lib/api.ts';
import {
  DEFAULT_PLOT_FILTER,
  getMatchingPlotNumberSet,
  countActivePlotFilters,
  type PlotFilterCriteria,
} from '../lib/plotFilter.ts';
import {
  buildPlanImageQuad,
  buildVantara2DGeoJson,
  plotCenterToLngLat,
  type GeoFeatureCollection,
  type GeoTransform,
} from '../lib/geoProject.ts';
import {
  createMap3DMasterPlanLayer,
  type Map3DMasterPlanController,
} from '../lib/map3DLayer.ts';
import { MapPlotsDrawer, type DrawerTab } from './MapPlotsDrawer.tsx';

type BaseLayerMode = 'hybrid' | 'street';
type MapViewDimension = '3d' | '2d';

export interface ProjectMapViewProps {
  projects: PublicProjectRecord[];
  masterPlanPlots: MasterPlanApiPlot[];
  canonicalPlots: PublicPlotRecord[];
  plotColors: PlotColorOption[];
  pricingVisible: boolean;
  selectedPlotNumber: number | null;
  onSelectPlot: (plotNumber: number, openModalIfNeeded?: boolean) => void;
  onEnquirePlot: (plotNumber: number) => void;
  onBookVisitPlot: (plotNumber: number) => void;
  onRegisterInterest: (projectName: string) => void;
  onSwitchToFallback2D: () => void;
  onOpenStandalone3D: () => void;
  externalFocusRequest?: { plotNumber: number; nonce: number } | null;
  loading?: boolean;
}

const ESRI_IMAGERY_TILES = [
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
];
const ESRI_TRANSPORT_TILES = [
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
];
const ESRI_PLACES_TILES = [
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
];
const OSM_STREET_TILES = ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'];

const LAYER_ID_3D = 'mayur-vantara-3d-masterplan';
const SRC_2D_BASE = 'vantara-2d-base-src';
const SRC_2D_PLOTS = 'vantara-2d-plots-src';
const SRC_2D_LABELS = 'vantara-2d-labels-src';
const LYR_2D_BASE_FILL = 'vantara-2d-base-fill';
const LYR_2D_BASE_LINE = 'vantara-2d-base-line';
const LYR_2D_PLOTS_FILL = 'vantara-2d-plots-fill';
const LYR_2D_PLOTS_LINE = 'vantara-2d-plots-line';
const LYR_2D_LABELS = 'vantara-2d-labels-sym';

const PIN_HIDE_ZOOM = 14.35;

function fallbackProjectsFromRegistry(): PublicProjectRecord[] {
  const now = new Date().toISOString();
  return PROJECT_MAP_LOCATIONS.map((loc) => ({
    id: loc.id,
    name: loc.name,
    regionLabel: loc.regionLabel,
    corridorNote: loc.corridorNote,
    summary: loc.summary,
    status: loc.status,
    coordinates: loc.coordinates,
    zoomTarget: loc.zoomTarget,
    modelType: loc.id === 'mayur-vantara' ? 'vantara_3d' : 'pin_only',
    defaultViewMode: loc.id === 'mayur-vantara' ? '3d' : '2d',
    rotationDeg: 0,
    scaleMultiplier: 1,
    planImageUrl: null,
    planImageAspect: null,
    isCanonical: loc.id === 'mayur-vantara',
    has3DModel: loc.has3DModel,
    plotSummary: {
      total: loc.totalPlots ?? 0,
      available: loc.totalPlots ?? 0,
      reserved: 0,
      sold: 0,
    },
    updatedAt: now,
  }));
}

function buildMapStyle(): StyleSpecification {
  const emptyFc: GeoFeatureCollection = { type: 'FeatureCollection', features: [] };
  return {
    version: 8,
    glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
    sources: {
      'esri-imagery': {
        type: 'raster',
        tiles: ESRI_IMAGERY_TILES,
        tileSize: 256,
        maxzoom: 19,
        attribution: 'Tiles © Esri — Maxar, Earthstar Geographics',
      },
      'esri-transport': {
        type: 'raster',
        tiles: ESRI_TRANSPORT_TILES,
        tileSize: 256,
        maxzoom: 19,
      },
      'esri-places': {
        type: 'raster',
        tiles: ESRI_PLACES_TILES,
        tileSize: 256,
        maxzoom: 19,
      },
      'osm-street': {
        type: 'raster',
        tiles: OSM_STREET_TILES,
        tileSize: 256,
        maxzoom: 19,
        attribution: '© OpenStreetMap contributors',
      },
      [SRC_2D_BASE]: { type: 'geojson', data: emptyFc },
      [SRC_2D_PLOTS]: { type: 'geojson', data: emptyFc },
      [SRC_2D_LABELS]: { type: 'geojson', data: emptyFc },
    },
    layers: [
      {
        id: 'layer-esri-imagery',
        type: 'raster',
        source: 'esri-imagery',
        layout: { visibility: 'visible' },
      },
      {
        id: 'layer-esri-transport',
        type: 'raster',
        source: 'esri-transport',
        paint: { 'raster-opacity': 0.92 },
        layout: { visibility: 'visible' },
      },
      {
        id: 'layer-esri-places',
        type: 'raster',
        source: 'esri-places',
        paint: { 'raster-opacity': 0.94 },
        layout: { visibility: 'visible' },
      },
      {
        id: 'layer-osm-street',
        type: 'raster',
        source: 'osm-street',
        layout: { visibility: 'none' },
      },
      // Flat 2D on-map layers (shown when toggled to 2D)
      {
        id: LYR_2D_BASE_FILL,
        type: 'fill',
        source: SRC_2D_BASE,
        layout: { visibility: 'none' },
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': ['get', 'opacity'],
        },
      },
      {
        id: LYR_2D_BASE_LINE,
        type: 'line',
        source: SRC_2D_BASE,
        layout: { visibility: 'none' },
        paint: {
          'line-color': ['get', 'stroke'],
          'line-width': 1,
          'line-opacity': 0.65,
        },
      },
      {
        id: LYR_2D_PLOTS_FILL,
        type: 'fill',
        source: SRC_2D_PLOTS,
        layout: { visibility: 'none' },
        paint: {
          'fill-color': ['get', 'displayColor'],
          'fill-opacity': ['get', 'fillOpacity'],
        },
      },
      {
        id: LYR_2D_PLOTS_LINE,
        type: 'line',
        source: SRC_2D_PLOTS,
        layout: { visibility: 'none' },
        paint: {
          'line-color': ['get', 'strokeColor'],
          'line-width': ['get', 'strokeWidth'],
        },
      },
      {
        id: LYR_2D_LABELS,
        type: 'symbol',
        source: SRC_2D_LABELS,
        minzoom: 15.2,
        layout: {
          visibility: 'none',
          'text-field': ['get', 'label'],
          'text-size': 10,
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: {
          'text-color': '#FFFFFF',
          'text-halo-color': 'rgba(9, 24, 16, 0.85)',
          'text-halo-width': 1.2,
        },
      },
    ],
  };
}

function isFiniteLngLat(coords: { lat: number; lng: number } | null | undefined): coords is { lat: number; lng: number } {
  return Boolean(
    coords &&
      Number.isFinite(coords.lng) &&
      Number.isFinite(coords.lat) &&
      coords.lng >= -180 &&
      coords.lng <= 180 &&
      coords.lat >= -85 &&
      coords.lat <= 85
  );
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

function getBoundsForProjects(list: PublicProjectRecord[]): LngLatBounds | null {
  const bounds = new LngLatBounds();
  let count = 0;
  list.forEach((p) => {
    if (isFiniteLngLat(p.coordinates)) {
      bounds.extend([p.coordinates.lng, p.coordinates.lat]);
      count += 1;
    }
  });
  return count > 0 ? bounds : null;
}

function createPinElement(project: PublicProjectRecord): HTMLButtonElement {
  const isLive = project.status === 'live';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute(
    'aria-label',
    `${project.name} (${isLive ? 'Live master plan on map' : 'Coming Soon'})`
  );
  btn.style.cssText =
    'display:flex;flex-direction:column;align-items:center;background:transparent;border:none;padding:0;cursor:pointer;outline:none;transition:opacity 180ms ease,transform 150ms cubic-bezier(0.16,1,0.3,1);';

  const pill = document.createElement('div');
  pill.style.cssText = isLive
    ? `display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:9999px;background:#092B1B;color:#FFFFFF;border:2px solid #C4A46B;box-shadow:0 8px 20px rgba(9,43,27,0.45);font-family:'Manrope',system-ui,sans-serif;font-size:12px;font-weight:700;white-space:nowrap;`
    : `display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:9999px;background:#F7F5EC;color:#343A35;border:1.5px solid rgba(52,58,53,0.45);box-shadow:0 4px 12px rgba(9,43,27,0.28);font-family:'Manrope',system-ui,sans-serif;font-size:11px;font-weight:600;white-space:nowrap;`;

  const nameSpan = document.createElement('span');
  nameSpan.textContent = project.name;
  pill.appendChild(nameSpan);

  const badgeSpan = document.createElement('span');
  if (isLive) {
    badgeSpan.textContent = project.modelType === 'vantara_3d' ? '3D / 2D' : '2D Plan';
    badgeSpan.style.cssText =
      'font-size:10px;font-weight:700;color:#C4A46B;border-left:1px solid rgba(196,164,107,0.4);padding-left:6px;';
  } else {
    badgeSpan.textContent = 'Soon';
    badgeSpan.style.cssText =
      'font-size:10px;font-weight:500;color:#6E7068;border-left:1px solid rgba(52,58,53,0.2);padding-left:5px;';
  }
  pill.appendChild(badgeSpan);

  const stem = document.createElement('div');
  stem.style.cssText = `width:2px;height:8px;background:${isLive ? '#C4A46B' : '#343A35'};`;

  const dot = document.createElement('div');
  dot.style.cssText = `width:8px;height:8px;border-radius:9999px;background:${isLive ? '#C4A46B' : '#343A35'};border:1.5px solid #FFFFFF;box-shadow:0 1px 4px rgba(0,0,0,0.4);`;

  btn.appendChild(pill);
  btn.appendChild(stem);
  btn.appendChild(dot);

  btn.addEventListener('mouseenter', () => {
    btn.style.transform = 'scale(1.06)';
  });
  btn.addEventListener('mouseleave', () => {
    btn.style.transform = 'scale(1)';
  });

  return btn;
}

export const ProjectMapView: React.FC<ProjectMapViewProps> = ({
  projects: propProjects,
  masterPlanPlots,
  canonicalPlots,
  plotColors,
  pricingVisible,
  selectedPlotNumber,
  onSelectPlot,
  onEnquirePlot,
  onBookVisitPlot,
  onRegisterInterest,
  onSwitchToFallback2D,
  onOpenStandalone3D,
  externalFocusRequest,
  loading = false,
}) => {
  const visibleProjects = useMemo(() => {
    const raw = Array.isArray(propProjects) && propProjects.length > 0
      ? propProjects
      : fallbackProjectsFromRegistry();
    return raw.filter((p) => p && p.status !== 'hidden' && isFiniteLngLat(p.coordinates));
  }, [propProjects]);

  const canonicalProject = useMemo(
    () =>
      visibleProjects.find((p) => p.isCanonical || p.id === 'mayur-vantara') ??
      fallbackProjectsFromRegistry()[0],
    [visibleProjects]
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const layer3DRef = useRef<Map3DMasterPlanController | null>(null);
  const layerAddedPlotsCountRef = useRef(0);
  const markersRef = useRef<{ marker: Marker; el: HTMLButtonElement; projectId: string }[]>([]);
  const customImageLayerIdsRef = useRef<Set<string>>(new Set());

  const [mapReady, setMapReady] = useState(false);
  const [baseLayer, setBaseLayer] = useState<BaseLayerMode>('hybrid');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<MapViewDimension>('3d');
  const [isZoomedIntoModel, setIsZoomedIntoModel] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('plots');
  const [criteria, setCriteria] = useState<PlotFilterCriteria>(DEFAULT_PLOT_FILTER);
  const [webglError, setWebglError] = useState(false);
  const [tileError, setTileError] = useState(false);

  // Per-project fetched plots for non-canonical projects
  const [customPlotsCache, setCustomPlotsCache] = useState<Record<string, PublicPlotRecord[]>>({});
  const [customPlotsLoading, setCustomPlotsLoading] = useState(false);

  const activeProject = useMemo(
    () => visibleProjects.find((p) => p.id === selectedProjectId) ?? null,
    [visibleProjects, selectedProjectId]
  );
  const drawerProject = activeProject ?? canonicalProject;
  const isCanonicalActive = Boolean(
    drawerProject.isCanonical || drawerProject.id === 'mayur-vantara'
  );

  useEffect(() => {
    if (isCanonicalActive || !drawerProject.id) return;
    if (customPlotsCache[drawerProject.id]) return;
    let cancelled = false;
    setCustomPlotsLoading(true);
    fetchPublicProjectPlots(drawerProject.id)
      .then((res) => {
        if (!cancelled) {
          setCustomPlotsCache((prev) => ({
            ...prev,
            [drawerProject.id]: Array.isArray(res?.plots) ? res.plots : [],
          }));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCustomPlotsCache((prev) => ({ ...prev, [drawerProject.id]: [] }));
        }
      })
      .finally(() => {
        if (!cancelled) setCustomPlotsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isCanonicalActive, drawerProject.id, customPlotsCache]);

  const safeMasterPlanPlots = useMemo(
    () => (Array.isArray(masterPlanPlots) ? masterPlanPlots : []),
    [masterPlanPlots]
  );
  const safeCanonicalPlots = useMemo(
    () => (Array.isArray(canonicalPlots) ? canonicalPlots : []),
    [canonicalPlots]
  );
  const drawerPlots = isCanonicalActive
    ? safeCanonicalPlots
    : Array.isArray(customPlotsCache[drawerProject.id])
      ? customPlotsCache[drawerProject.id]
      : [];

  const activeFilterCount = useMemo(
    () => countActivePlotFilters(criteria, pricingVisible),
    [criteria, pricingVisible]
  );

  const matchingPlotSet = useMemo(() => {
    if (activeFilterCount === 0) return null;
    return getMatchingPlotNumberSet(safeMasterPlanPlots, criteria, pricingVisible);
  }, [activeFilterCount, safeMasterPlanPlots, criteria, pricingVisible]);

  const canonicalTransform = useMemo<GeoTransform>(
    () => ({
      anchorLngLat: [canonicalProject.coordinates.lng, canonicalProject.coordinates.lat],
      rotationDeg: canonicalProject.rotationDeg || 0,
      scaleMultiplier: canonicalProject.scaleMultiplier || 1,
    }),
    [canonicalProject]
  );

  const plotsRef = useRef(masterPlanPlots);
  plotsRef.current = masterPlanPlots;
  const criteriaStatusRef = useRef<PlotStatus | 'all'>(criteria.status);
  criteriaStatusRef.current = criteria.status;
  const matchingSetRef = useRef<Set<number> | null>(matchingPlotSet);
  matchingSetRef.current = matchingPlotSet;
  const selectedPlotRef = useRef(selectedPlotNumber);
  selectedPlotRef.current = selectedPlotNumber;
  const onSelectPlotRef = useRef(onSelectPlot);
  onSelectPlotRef.current = onSelectPlot;
  const viewModeRef = useRef<MapViewDimension>(viewMode);
  viewModeRef.current = viewMode;
  const canonicalTransformRef = useRef(canonicalTransform);
  canonicalTransformRef.current = canonicalTransform;
  const visibleProjectsRef = useRef(visibleProjects);
  visibleProjectsRef.current = visibleProjects;
  const drawerOpenRef = useRef(drawerOpen);
  drawerOpenRef.current = drawerOpen;

  const flyToAllPins = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    setSelectedProjectId(null);
    setDrawerOpen(false);
    const bounds = getBoundsForProjects(visibleProjectsRef.current);
    if (!bounds) return;
    map.fitBounds(bounds, {
      padding: { top: 72, bottom: 72, left: 64, right: 64 },
      pitch: 0,
      bearing: 0,
      maxZoom: 12,
      duration: prefersReducedMotion() ? 0 : 950,
    });
  }, []);

  const flyToProject = useCallback((project: PublicProjectRecord) => {
    const map = mapRef.current;
    if (!map || !isFiniteLngLat(project.coordinates)) return;
    setSelectedProjectId(project.id);
    const reduced = prefersReducedMotion();
    const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;

    if (project.modelType === 'vantara_3d') {
      const targetDim: MapViewDimension = project.defaultViewMode === '2d' ? '2d' : '3d';
      setViewMode(targetDim);
      setDrawerOpen(isDesktop);
      map.flyTo({
        center: [project.coordinates.lng, project.coordinates.lat],
        zoom: Math.max(15.6, project.zoomTarget || 16.35),
        pitch: targetDim === '3d' ? 58 : 0,
        bearing: targetDim === '3d' ? -14 : 0,
        padding: isDesktop ? { top: 24, bottom: 24, left: 24, right: 380 } : undefined,
        duration: reduced ? 0 : 1350,
        essential: true,
      });
    } else if (project.modelType === 'image_2d' && project.planImageUrl) {
      setViewMode('2d');
      setDrawerOpen(isDesktop && project.plotSummary.total > 0);
      map.flyTo({
        center: [project.coordinates.lng, project.coordinates.lat],
        zoom: Math.max(14.8, project.zoomTarget || 16),
        pitch: 0,
        bearing: 0,
        duration: reduced ? 0 : 1100,
      });
    } else {
      setViewMode('2d');
      map.flyTo({
        center: [project.coordinates.lng, project.coordinates.lat],
        zoom: project.zoomTarget || 13.4,
        pitch: 18,
        bearing: 0,
        duration: reduced ? 0 : 900,
      });
    }
  }, []);

  const handleSetViewMode = useCallback((next: MapViewDimension) => {
    setViewMode(next);
    const map = mapRef.current;
    if (!map) return;
    const reduced = prefersReducedMotion();
    if (map.getZoom() < 14.5) {
      map.flyTo({
        center: canonicalTransformRef.current.anchorLngLat,
        zoom: 16.35,
        pitch: next === '3d' ? 58 : 0,
        bearing: next === '3d' ? -14 : 0,
        duration: reduced ? 0 : 1100,
      });
    } else {
      map.easeTo({
        pitch: next === '3d' ? 58 : 0,
        bearing: next === '3d' ? -14 : 0,
        duration: reduced ? 0 : 550,
      });
    }
  }, []);

  const handleLocatePlot = useCallback(
    (plotNumber: number) => {
      onSelectPlot(plotNumber, false);
      const map = mapRef.current;
      if (!map || !isCanonicalActive) return;
      const plot = masterPlanPlots.find((p) => p.plotNumber === plotNumber);
      if (!plot) return;
      const targetLngLat = plotCenterToLngLat(plot, canonicalTransformRef.current);
      const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
      setSelectedProjectId(canonicalProject.id);
      map.flyTo({
        center: targetLngLat,
        zoom: Math.max(map.getZoom(), 17.6),
        pitch: viewModeRef.current === '3d' ? 56 : 0,
        bearing: viewModeRef.current === '3d' ? -14 : 0,
        padding: isDesktop && drawerOpenRef.current ? { top: 20, bottom: 20, left: 20, right: 380 } : undefined,
        duration: prefersReducedMotion() ? 0 : 750,
      });
    },
    [onSelectPlot, isCanonicalActive, masterPlanPlots, canonicalProject.id]
  );

  // External focus requests (e.g. from PlotDetailsModal "View on Plan")
  const lastExtNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (
      externalFocusRequest &&
      externalFocusRequest.nonce !== lastExtNonceRef.current &&
      mapReady
    ) {
      lastExtNonceRef.current = externalFocusRequest.nonce;
      setDrawerOpen(true);
      setDrawerTab('plots');
      handleLocatePlot(externalFocusRequest.plotNumber);
    }
  }, [externalFocusRequest, mapReady, handleLocatePlot]);

  // Mount MapLibre GL once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    let map: MapLibreMap;
    try {
      setWorkerUrl(new URL('/vendor/maplibre-gl-worker.js', window.location.origin).href);
      map = new MapLibreMap({
        container: el,
        style: buildMapStyle(),
        center: [72.105, 22.4112],
        zoom: 11,
        minZoom: 7,
        maxZoom: 20,
        maxPitch: 75,
        pitch: 0,
        bearing: 0,
        attributionControl: { compact: true },
        canvasContextAttributes: { antialias: true },
      });
      mapRef.current = map;
      map.addControl(new NavigationControl({ visualizePitch: true }), 'bottom-right');
    } catch (err) {
      console.error('[ProjectMapView] Failed to initialize MapLibre GL:', err);
      setWebglError(true);
      return;
    }

    const updateZoomUi = () => {
      const z = map.getZoom();
      const closeEnough = z >= PIN_HIDE_ZOOM;
      setIsZoomedIntoModel(closeEnough);
      for (const item of markersRef.current) {
        const proj = visibleProjectsRef.current.find((p) => p.id === item.projectId);
        const shouldHide =
          closeEnough && (proj?.modelType === 'vantara_3d' || proj?.modelType === 'image_2d');
        item.el.style.opacity = shouldHide ? '0' : '1';
        item.el.style.pointerEvents = shouldHide ? 'none' : 'auto';
      }
    };

    map.on('load', () => {
      try {
        const bounds = getBoundsForProjects(visibleProjectsRef.current);
        if (bounds) {
          map.fitBounds(bounds, {
            padding: { top: 72, bottom: 72, left: 64, right: 64 },
            maxZoom: 12,
            animate: false,
          });
        }
      } catch (err) {
        console.warn('[ProjectMapView] Initial fitBounds skipped:', err);
      }

      if (plotsRef.current.length > 0 && !map.getLayer(LAYER_ID_3D)) {
        try {
          const controller = createMap3DMasterPlanLayer({
            id: LAYER_ID_3D,
            anchorLngLat: canonicalTransformRef.current.anchorLngLat,
            rotationDeg: canonicalTransformRef.current.rotationDeg,
            scaleMultiplier: canonicalTransformRef.current.scaleMultiplier,
            initialPlots: plotsRef.current,
            initialStatusFilter: criteriaStatusRef.current,
            initialSelectedPlotNumber: selectedPlotRef.current,
          });
          layer3DRef.current = controller;
          layerAddedPlotsCountRef.current = plotsRef.current.length;
          controller.setVisible(viewModeRef.current === '3d');
          map.addLayer(controller.layer);
        } catch (err) {
          console.warn('[ProjectMapView] 3D custom layer unavailable, falling back to 2D on map:', err);
          layer3DRef.current = null;
          setViewMode('2d');
        }
      }

      updateZoomUi();
      setMapReady(true);
    });

    map.on('zoom', updateZoomUi);

    let tileErrCount = 0;
    map.on('error', (e: { error?: { message?: string }; sourceId?: string }) => {
      if (e.error && /webgl/i.test(String(e.error.message || ''))) {
        setWebglError(true);
        return;
      }
      if (e.sourceId === 'esri-imagery') {
        tileErrCount += 1;
        if (tileErrCount >= 3) setTileError(true);
      }
    });

    // Click handler works in BOTH 3D (Three.js raycast) and 2D (GeoJSON feature query)
    map.on('click', (e: MapMouseEvent) => {
      if (map.getZoom() < 14.0) return;

      if (viewModeRef.current === '2d') {
        if (map.getLayer(LYR_2D_PLOTS_FILL)) {
          const features = map.queryRenderedFeatures(e.point, { layers: [LYR_2D_PLOTS_FILL] });
          const hit = features[0];
          const num = Number(hit?.properties?.plotNumber);
          if (Number.isInteger(num) && num > 0) {
            onSelectPlotRef.current(num, window.innerWidth < 1024 || !drawerOpenRef.current);
          }
        }
        return;
      }

      if (layer3DRef.current) {
        const canvas = map.getCanvas();
        const plotNum = layer3DRef.current.pickPlotAtPoint(
          e.point.x,
          e.point.y,
          canvas.clientWidth,
          canvas.clientHeight
        );
        if (plotNum !== null) {
          onSelectPlotRef.current(plotNum, window.innerWidth < 1024 || !drawerOpenRef.current);
        }
      }
    });

    // Pointer cursor feedback on plot hover
    let lastHoverAt = 0;
    map.on('mousemove', (e: MapMouseEvent) => {
      if (map.getZoom() < 14.5) {
        map.getCanvas().style.cursor = '';
        return;
      }
      const now = performance.now();
      if (now - lastHoverAt < 65) return;
      lastHoverAt = now;

      if (viewModeRef.current === '2d') {
        const features = map.getLayer(LYR_2D_PLOTS_FILL)
          ? map.queryRenderedFeatures(e.point, { layers: [LYR_2D_PLOTS_FILL] })
          : [];
        map.getCanvas().style.cursor = features.length > 0 ? 'pointer' : '';
        return;
      }

      if (layer3DRef.current) {
        const canvas = map.getCanvas();
        const hit = layer3DRef.current.pickPlotAtPoint(
          e.point.x,
          e.point.y,
          canvas.clientWidth,
          canvas.clientHeight
        );
        map.getCanvas().style.cursor = hit !== null ? 'pointer' : '';
      }
    });

    const resizeObserver =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => {
            try {
              map.resize();
            } catch {
              // Ignore resize during unmount
            }
          })
        : null;
    resizeObserver?.observe(el);

    const customIdsRef = customImageLayerIdsRef;
    return () => {
      resizeObserver?.disconnect();
      markersRef.current.forEach((m) => m.marker.remove());
      markersRef.current = [];
      customIdsRef.current.clear();
      try {
        if (map.getLayer(LAYER_ID_3D)) {
          map.removeLayer(LAYER_ID_3D);
        }
      } catch {
        // Ignore if style was not initialized yet
      }
      layer3DRef.current = null;
      layerAddedPlotsCountRef.current = 0;
      try {
        map.remove();
      } catch {
        // Ignore removal errors on destroyed context
      }
      mapRef.current = null;
    };
  }, []);

  // Keep HTML project pins synced with admin-managed projects
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    try {
      markersRef.current.forEach((m) => m.marker.remove());
      markersRef.current = [];

      const closeEnough = map.getZoom() >= PIN_HIDE_ZOOM;
      visibleProjects.forEach((project) => {
        if (!isFiniteLngLat(project.coordinates)) return;
        const pinEl = createPinElement(project);
        pinEl.addEventListener('click', (ev) => {
          ev.stopPropagation();
          flyToProject(project);
        });
        const shouldHide =
          closeEnough && (project.modelType === 'vantara_3d' || project.modelType === 'image_2d');
        pinEl.style.opacity = shouldHide ? '0' : '1';
        pinEl.style.pointerEvents = shouldHide ? 'none' : 'auto';

        const marker = new Marker({ element: pinEl, anchor: 'bottom' })
          .setLngLat([project.coordinates.lng, project.coordinates.lat])
          .addTo(map);
        markersRef.current.push({ marker, el: pinEl, projectId: project.id });
      });
    } catch (err) {
      console.warn('[ProjectMapView] Failed to sync project pins:', err);
    }
  }, [mapReady, visibleProjects, flyToProject]);

  // Sync custom uploaded 2D plan images for non-canonical projects
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    try {
      const desiredIds = new Set<string>();
      for (const proj of visibleProjects) {
        if (proj.modelType !== 'image_2d' || !proj.planImageUrl) continue;
        const srcId = `plan-img-src-${proj.id}`;
        const lyrId = `plan-img-lyr-${proj.id}`;
        desiredIds.add(proj.id);

        const coords = buildPlanImageQuad(
          {
            anchorLngLat: [proj.coordinates.lng, proj.coordinates.lat],
            rotationDeg: proj.rotationDeg || 0,
            scaleMultiplier: proj.scaleMultiplier || 1,
          },
          proj.planImageAspect || 1.25
        );

        const existingSrc = map.getSource(srcId) as ImageSource | undefined;
        if (existingSrc) {
          existingSrc.updateImage({ url: proj.planImageUrl, coordinates: coords });
        } else {
          map.addSource(srcId, {
            type: 'image',
            url: proj.planImageUrl,
            coordinates: coords,
          });
          const beforeLayer = map.getLayer(LAYER_ID_3D) ? LAYER_ID_3D : undefined;
          map.addLayer(
            {
              id: lyrId,
              type: 'raster',
              source: srcId,
              paint: { 'raster-opacity': 0.92, 'raster-fade-duration': 0 },
            },
            beforeLayer
          );
        }
        customImageLayerIdsRef.current.add(proj.id);
      }

      for (const prevId of Array.from(customImageLayerIdsRef.current)) {
        if (!desiredIds.has(prevId)) {
          const lyrId = `plan-img-lyr-${prevId}`;
          const srcId = `plan-img-src-${prevId}`;
          if (map.getLayer(lyrId)) map.removeLayer(lyrId);
          if (map.getSource(srcId)) map.removeSource(srcId);
          customImageLayerIdsRef.current.delete(prevId);
        }
      }
    } catch (err) {
      console.warn('[ProjectMapView] Failed to sync custom 2D plan image layer:', err);
    }
  }, [mapReady, visibleProjects]);

  // Mount or update 3D Three.js layer + 2D GeoJSON layers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || masterPlanPlots.length === 0) return;

    // 1. Mount 3D layer if inventory loaded after map
    try {
      if (!layer3DRef.current && !map.getLayer(LAYER_ID_3D)) {
        const controller = createMap3DMasterPlanLayer({
          id: LAYER_ID_3D,
          anchorLngLat: canonicalTransform.anchorLngLat,
          rotationDeg: canonicalTransform.rotationDeg,
          scaleMultiplier: canonicalTransform.scaleMultiplier,
          initialPlots: masterPlanPlots,
          initialStatusFilter: criteria.status,
          initialSelectedPlotNumber: selectedPlotNumber,
        });
        layer3DRef.current = controller;
        layerAddedPlotsCountRef.current = masterPlanPlots.length;
        controller.setVisible(viewMode === '3d');
        map.addLayer(controller.layer);
      } else if (layer3DRef.current) {
        layer3DRef.current.updateTransform(
          canonicalTransform.anchorLngLat,
          canonicalTransform.rotationDeg,
          canonicalTransform.scaleMultiplier
        );
        if (layerAddedPlotsCountRef.current === masterPlanPlots.length) {
          layer3DRef.current.syncPlots(
            masterPlanPlots,
            criteria.status,
            selectedPlotNumber,
            matchingPlotSet
          );
        }
        layer3DRef.current.setVisible(viewMode === '3d');
      }
    } catch (err) {
      console.warn('[ProjectMapView] 3D master plan layer error, switching to 2D on map:', err);
      layer3DRef.current = null;
      if (viewMode === '3d') {
        setViewMode('2d');
      }
    }

    // 2. Sync aligned flat 2D GeoJSON layers
    try {
      const layers2d = buildVantara2DGeoJson(
        masterPlanPlots,
        canonicalTransform,
        matchingPlotSet,
        selectedPlotNumber
      );
      (map.getSource(SRC_2D_BASE) as GeoJSONSource | undefined)?.setData(layers2d.basePolygons);
      (map.getSource(SRC_2D_PLOTS) as GeoJSONSource | undefined)?.setData(layers2d.plots);
      (map.getSource(SRC_2D_LABELS) as GeoJSONSource | undefined)?.setData(layers2d.labels);

      const vis2d = viewMode === '2d' ? 'visible' : 'none';
      [LYR_2D_BASE_FILL, LYR_2D_BASE_LINE, LYR_2D_PLOTS_FILL, LYR_2D_PLOTS_LINE].forEach((lid) => {
        if (map.getLayer(lid)) map.setLayoutProperty(lid, 'visibility', vis2d);
      });
      if (map.getLayer(LYR_2D_LABELS)) {
        map.setLayoutProperty(
          LYR_2D_LABELS,
          'visibility',
          viewMode === '2d' && showLabels ? 'visible' : 'none'
        );
      }
    } catch (err) {
      console.warn('[ProjectMapView] Failed to sync 2D GeoJSON layers:', err);
    }
  }, [
    mapReady,
    masterPlanPlots,
    canonicalTransform,
    criteria.status,
    matchingPlotSet,
    selectedPlotNumber,
    viewMode,
    showLabels,
  ]);

  // Sync plot number labels toggle in 3D
  useEffect(() => {
    layer3DRef.current?.setLabelsVisible(showLabels);
  }, [showLabels]);

  // Switch between Satellite/Hybrid and OSM Street layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    setTileError(false);
    const isHybrid = baseLayer === 'hybrid';
    try {
      if (map.getLayer('layer-esri-imagery')) {
        map.setLayoutProperty('layer-esri-imagery', 'visibility', isHybrid ? 'visible' : 'none');
      }
      if (map.getLayer('layer-esri-transport')) {
        map.setLayoutProperty('layer-esri-transport', 'visibility', isHybrid ? 'visible' : 'none');
      }
      if (map.getLayer('layer-esri-places')) {
        map.setLayoutProperty('layer-esri-places', 'visibility', isHybrid ? 'visible' : 'none');
      }
      if (map.getLayer('layer-osm-street')) {
        map.setLayoutProperty('layer-osm-street', 'visibility', isHybrid ? 'none' : 'visible');
      }
    } catch (err) {
      console.warn('[ProjectMapView] Failed to toggle base layer visibility:', err);
    }
  }, [baseLayer, mapReady]);

  // Lock page scroll & Escape handling in full-screen mode
  useEffect(() => {
    if (!isFullScreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[aria-labelledby="plot-popup-title"]')) {
        setIsFullScreen(false);
      }
    };
    const onExit = () => setIsFullScreen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('mv-exit-map-fullscreen', onExit);
    const timer = window.setTimeout(() => mapRef.current?.resize(), 40);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mv-exit-map-fullscreen', onExit);
      window.clearTimeout(timer);
      window.setTimeout(() => mapRef.current?.resize(), 40);
    };
  }, [isFullScreen]);

  if (webglError) {
    return (
      <div className="bg-white rounded-xl border border-[#173B29]/15 h-[420px] sm:h-[520px] flex flex-col items-center justify-center p-6 text-center space-y-3">
        <Compass className="w-8 h-8 text-[#85877F]" />
        <h3 className="font-display text-2xl text-[#173B29]">Interactive Map Unavailable</h3>
        <p className="text-sm text-[#85877F] max-w-md leading-relaxed">
          Your device or browser could not initialize WebGL for the unified 3D/2D satellite map. You
          can still inspect all 852 verified plots in the standalone 2D Plan or Brochure view.
        </p>
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onSwitchToFallback2D}
            className="min-h-[42px] px-5 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors cursor-pointer"
          >
            Open 2D Plan
          </button>
          <button
            type="button"
            onClick={onOpenStandalone3D}
            className="min-h-[42px] px-5 text-xs font-semibold text-[#173B29] bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded-lg transition-colors cursor-pointer"
          >
            Try 3D Studio View
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        isFullScreen
          ? 'fixed inset-0 z-[55] bg-[#ECE9D8] flex flex-col p-2.5 sm:p-4 gap-2.5'
          : 'space-y-2.5'
      }
    >
      {/* Unified Compact Map Toolbar */}
      <div className="bg-white rounded-xl border border-[#173B29]/15 px-3 sm:px-3.5 py-2 flex flex-col xl:flex-row xl:items-center justify-between gap-2 shrink-0">
        {/* Project Pin Quick-Jump */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
          {visibleProjects.map((project) => {
            const isLive = project.status === 'live';
            const isSelected = activeProject?.id === project.id;
            return (
              <button
                key={project.id}
                type="button"
                onClick={() => flyToProject(project)}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173B29] ${
                  isLive
                    ? isSelected
                      ? 'bg-[#092B1B] text-white border-[#C4A46B]'
                      : 'bg-[#173B29] text-white border-[#173B29] hover:bg-[#092B1B]'
                    : isSelected
                      ? 'bg-[#ECE9D8] text-[#173B29] border-[#173B29]/45'
                      : 'bg-[#F7F5EC] text-[#343A35] border-[#173B29]/15 hover:bg-[#ECE9D8]'
                }`}
              >
                {isLive && <Box className="w-3.5 h-3.5 text-[#C4A46B]" />}
                <span>{project.name}</span>
                {!isLive && <span className="text-[10px] font-medium text-[#85877F]">· Soon</span>}
              </button>
            );
          })}
        </div>

        {/* Mode & Map Controls */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {/* Smooth On-Map 3D | 2D Toggle */}
          <div
            role="group"
            aria-label="Master plan dimension"
            className="inline-flex items-center p-0.5 bg-[#ECE9D8] border border-[#173B29]/15 rounded-lg shrink-0"
          >
            <button
              type="button"
              onClick={() => handleSetViewMode('3d')}
              aria-pressed={viewMode === '3d'}
              className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === '3d'
                  ? 'bg-[#173B29] text-white shadow-sm'
                  : 'text-[#343A35] hover:bg-white/60'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>3D</span>
            </button>
            <button
              type="button"
              onClick={() => handleSetViewMode('2d')}
              aria-pressed={viewMode === '2d'}
              className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === '2d'
                  ? 'bg-[#173B29] text-white shadow-sm'
                  : 'text-[#343A35] hover:bg-white/60'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>2D</span>
            </button>
          </div>

          {/* Satellite / Street */}
          <div className="inline-flex items-center p-0.5 bg-[#F7F5EC] border border-[#173B29]/15 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setBaseLayer('hybrid')}
              aria-pressed={baseLayer === 'hybrid'}
              className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                baseLayer === 'hybrid'
                  ? 'bg-[#173B29] text-white'
                  : 'text-[#343A35] hover:bg-[#ECE9D8]'
              }`}
            >
              <Satellite className="w-3 h-3" />
              <span>Satellite</span>
            </button>
            <button
              type="button"
              onClick={() => setBaseLayer('street')}
              aria-pressed={baseLayer === 'street'}
              className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                baseLayer === 'street'
                  ? 'bg-[#173B29] text-white'
                  : 'text-[#343A35] hover:bg-[#ECE9D8]'
              }`}
            >
              <MapIcon className="w-3 h-3" />
              <span>Street</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            title="Toggle plot numbers"
            className="min-h-[34px] inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold text-[#173B29] bg-[#F7F5EC] hover:bg-[#ECE9D8] border border-[#173B29]/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {showLabels ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showLabels ? 'Hide #' : 'Show #'}</span>
          </button>

          <button
            type="button"
            onClick={flyToAllPins}
            title="Zoom out to all project pins"
            className="min-h-[34px] inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold text-[#173B29] bg-[#F7F5EC] hover:bg-[#ECE9D8] border border-[#173B29]/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">All Pins</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-expanded={drawerOpen}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              drawerOpen
                ? 'bg-[#092B1B] text-white border-[#C4A46B]'
                : 'bg-[#F7F5EC] text-[#173B29] border-[#173B29]/25 hover:bg-[#ECE9D8]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Plots & Info</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullScreen((v) => !v)}
            aria-label={isFullScreen ? 'Exit full screen map' : 'Open full screen map'}
            className="min-h-[34px] inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isFullScreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Main Unified Map Canvas + Compact Collapsible Drawer */}
      <div
        className={`relative w-full ${
          isFullScreen ? 'flex-1 min-h-0' : 'h-[520px] sm:h-[620px] lg:h-[670px]'
        } rounded-xl overflow-hidden border border-[#173B29]/15 bg-[#DCE2D7]`}
      >
        <div ref={containerRef} className="w-full h-full" />

        {/* Contextual Top-Left Instruction */}
        <div className="absolute top-3 left-3 z-10 pointer-events-none px-3 py-1.5 rounded-lg bg-[#092B1B]/88 backdrop-blur-sm text-white text-[11px] border border-white/15 max-w-[82vw]">
          {isZoomedIntoModel ? (
            <span>
              <strong className="text-[#C4A46B]">{viewMode.toUpperCase()} on Map:</strong> Tap any
              plot · Toggle 3D / 2D anytime
            </span>
          ) : (
            <span>
              Click <strong className="text-[#C4A46B]">Mayur Vantara</strong> to zoom straight into
              the master plan
            </span>
          )}
        </div>

        {/* Tile Error Fallback */}
        {tileError && (
          <div className="absolute top-14 left-3 z-20 max-w-xs p-3 rounded-xl bg-[#FFFBEB] border border-[#D97706]/40 shadow-lg text-xs text-[#92400E] space-y-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Satellite imagery could not load on this network. Switch to Street Map or open the
                standalone 2D Plan.
              </span>
            </div>
            <div className="flex items-center gap-2">
              {baseLayer === 'hybrid' && (
                <button
                  type="button"
                  onClick={() => setBaseLayer('street')}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[#D97706] text-white rounded-md cursor-pointer"
                >
                  Street Map
                </button>
              )}
              <button
                type="button"
                onClick={onSwitchToFallback2D}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-[#D97706]/40 text-[#92400E] rounded-md cursor-pointer"
              >
                2D Plan
              </button>
            </div>
          </div>
        )}

        {/* Coming Soon Preview Card (when drawer is closed) */}
        {activeProject && activeProject.status === 'coming_soon' && !drawerOpen && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-[340px] z-20 bg-[#F7F5EC]/98 backdrop-blur-sm rounded-xl border border-[#173B29]/20 shadow-xl p-4 animate-mv-sheet">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#85877F]">
                  Coming Soon · Upcoming Site
                </div>
                <h3 className="font-display text-2xl text-[#173B29] leading-tight mt-0.5">
                  {activeProject.name}
                </h3>
                <div className="text-xs text-[#587B3F] font-medium mt-0.5">
                  {activeProject.regionLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProjectId(null)}
                aria-label="Close project preview"
                className="p-1.5 rounded-lg text-[#85877F] hover:text-[#173B29] hover:bg-[#ECE9D8] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#343A35]/85 leading-relaxed mt-2.5">
              {activeProject.summary}
            </p>

            <div className="flex items-center gap-2 mt-3.5">
              <button
                type="button"
                onClick={() => {
                  setIsFullScreen(false);
                  onRegisterInterest(activeProject.name);
                }}
                className="flex-1 min-h-[40px] px-4 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors cursor-pointer"
              >
                Register Interest
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activeProject.plotSummary.total > 0) {
                    setDrawerOpen(true);
                    setDrawerTab('plots');
                  } else {
                    flyToProject(canonicalProject);
                  }
                }}
                className="min-h-[40px] px-3 text-xs font-semibold text-[#173B29] bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {activeProject.plotSummary.total > 0
                  ? `View ${activeProject.plotSummary.total} Plots`
                  : 'View Flagship'}
              </button>
            </div>
          </div>
        )}

        {/* Quick bottom-left return control when zoomed into the model */}
        {isZoomedIntoModel && (
          <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5">
            <button
              type="button"
              onClick={flyToAllPins}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#092B1B]/90 hover:bg-[#092B1B] border border-white/20 rounded-lg shadow-lg cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#C4A46B]" />
              <span>All Projects</span>
            </button>
          </div>
        )}

        {/* Compact Collapsible Plots, Areas & Brochure Drawer */}
        <MapPlotsDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          activeProject={drawerProject}
          isCanonical={isCanonicalActive}
          plots={drawerPlots}
          plotColors={plotColors}
          pricingVisible={pricingVisible}
          criteria={criteria}
          onCriteriaChange={setCriteria}
          onResetCriteria={() => setCriteria(DEFAULT_PLOT_FILTER)}
          selectedPlotNumber={selectedPlotNumber}
          onLocatePlot={handleLocatePlot}
          onEnquirePlot={(num) => {
            setIsFullScreen(false);
            onEnquirePlot(num);
          }}
          onBookVisitPlot={(num) => {
            setIsFullScreen(false);
            onBookVisitPlot(num);
          }}
          onRegisterInterest={(name) => {
            setIsFullScreen(false);
            onRegisterInterest(name);
          }}
          loading={isCanonicalActive ? loading : customPlotsLoading}
          activeTab={drawerTab}
          onTabChange={setDrawerTab}
        />
      </div>

      {/* Honest Scale & Placement Footnote */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px] text-[#85877F] px-1 shrink-0">
        <span className="inline-flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-[#587B3F] shrink-0" />
          <span>
            Both 3D and 2D master plans render directly on live satellite tiles. Scale and rotation
            are managed in the Admin Panel and are illustrative over Haripura, Dhandhuka.
          </span>
        </span>
      </div>
    </div>
  );
};
