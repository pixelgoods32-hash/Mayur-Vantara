import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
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
  Map as MapIcon,
  Maximize2,
  Minimize2,
  RotateCcw,
  Satellite,
  X,
} from 'lucide-react';
import {
  PROJECT_MAP_LOCATIONS,
  type ProjectMapLocation,
} from '../shared/projectLocations.ts';
import type { PlotStatus } from '../shared/types.ts';
import type { MasterPlanApiPlot } from '../lib/api.ts';
import {
  createMap3DMasterPlanLayer,
  type Map3DMasterPlanController,
} from '../lib/map3DLayer.ts';

type BaseLayerMode = 'hybrid' | 'street';

export interface ProjectMapViewProps {
  masterPlanPlots: MasterPlanApiPlot[];
  statusFilter: 'all' | PlotStatus;
  selectedPlotNumber: number | null;
  onSelectPlot: (plotNumber: number) => void;
  onRegisterInterest: (projectName: string) => void;
  onSwitchTo2D: () => void;
  onOpenStandalone3D: () => void;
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
const MAYUR_VANTARA = PROJECT_MAP_LOCATIONS.find((p) => p.id === 'mayur-vantara')!;
const PIN_HIDE_ZOOM = 14.35;

function buildMapStyle(): StyleSpecification {
  return {
    version: 8,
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
    ],
  };
}

function getAllBounds(): LngLatBounds {
  const bounds = new LngLatBounds();
  PROJECT_MAP_LOCATIONS.forEach((p) => bounds.extend([p.coordinates.lng, p.coordinates.lat]));
  return bounds;
}

function createPinElement(project: ProjectMapLocation): HTMLButtonElement {
  const isLive = project.status === 'live';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute(
    'aria-label',
    `${project.name} (${isLive ? 'Live 3D Master Plan on map' : 'Coming Soon'})`
  );
  // Keep btn free of transform transitions/overrides because MapLibre positions Markers via btn.style.transform.
  btn.style.cssText =
    'display:block;background:transparent;border:none;padding:0;cursor:pointer;outline:none;transition:opacity 180ms ease;';

  const inner = document.createElement('div');
  inner.style.cssText =
    'display:flex;flex-direction:column;align-items:center;transform-origin:bottom center;transition:transform 150ms cubic-bezier(0.16,1,0.3,1);';

  const pill = document.createElement('div');
  pill.style.cssText = isLive
    ? `display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:9999px;background:#092B1B;color:#FFFFFF;border:2px solid #C4A46B;box-shadow:0 8px 20px rgba(9,43,27,0.45);font-family:'Manrope',system-ui,sans-serif;font-size:12px;font-weight:700;white-space:nowrap;`
    : `display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:9999px;background:#F7F5EC;color:#343A35;border:1.5px solid rgba(52,58,53,0.45);box-shadow:0 4px 12px rgba(9,43,27,0.28);font-family:'Manrope',system-ui,sans-serif;font-size:11px;font-weight:600;white-space:nowrap;`;

  const nameSpan = document.createElement('span');
  nameSpan.textContent = project.name;
  pill.appendChild(nameSpan);

  const badgeSpan = document.createElement('span');
  if (isLive) {
    badgeSpan.textContent = '3D';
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

  inner.appendChild(pill);
  inner.appendChild(stem);
  inner.appendChild(dot);
  btn.appendChild(inner);

  btn.addEventListener('mouseenter', () => {
    inner.style.transform = 'scale(1.06)';
  });
  btn.addEventListener('mouseleave', () => {
    inner.style.transform = 'scale(1)';
  });

  return btn;
}

export const ProjectMapView: React.FC<ProjectMapViewProps> = ({
  masterPlanPlots,
  statusFilter,
  selectedPlotNumber,
  onSelectPlot,
  onRegisterInterest,
  onSwitchTo2D,
  onOpenStandalone3D,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const layer3DRef = useRef<Map3DMasterPlanController | null>(null);
  const layerAddedPlotsCountRef = useRef(0);
  const liveMarkerElRef = useRef<HTMLButtonElement | null>(null);

  const [baseLayer, setBaseLayer] = useState<BaseLayerMode>('hybrid');
  const [selectedProject, setSelectedProject] = useState<ProjectMapLocation | null>(null);
  const [isZoomedInto3D, setIsZoomedInto3D] = useState(false);
  const [isTilted, setIsTilted] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [tileError, setTileError] = useState(false);

  const plotsRef = useRef(masterPlanPlots);
  plotsRef.current = masterPlanPlots;
  const statusFilterRef = useRef(statusFilter);
  statusFilterRef.current = statusFilter;
  const selectedPlotRef = useRef(selectedPlotNumber);
  selectedPlotRef.current = selectedPlotNumber;
  const onSelectPlotRef = useRef(onSelectPlot);
  onSelectPlotRef.current = onSelectPlot;

  const flyToAllPins = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    setSelectedProject(null);
    map.fitBounds(getAllBounds(), {
      padding: { top: 72, bottom: 72, left: 64, right: 64 },
      pitch: 0,
      bearing: 0,
      maxZoom: 12,
      duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 950,
    });
  }, []);

  const flyToProject = useCallback((project: ProjectMapLocation) => {
    const map = mapRef.current;
    if (!map) return;
    setSelectedProject(project);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (project.has3DModel) {
      map.flyTo({
        center: [project.coordinates.lng, project.coordinates.lat],
        zoom: 16.35,
        pitch: 58,
        bearing: -14,
        duration: reduced ? 0 : 1400,
        essential: true,
      });
      setIsTilted(true);
    } else {
      map.flyTo({
        center: [project.coordinates.lng, project.coordinates.lat],
        zoom: 13.4,
        pitch: 24,
        bearing: 0,
        duration: reduced ? 0 : 950,
      });
    }
  }, []);

  const toggleTilt = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const nextPitch = isTilted ? 0 : 58;
    setIsTilted(!isTilted);
    map.easeTo({
      pitch: nextPitch,
      bearing: nextPitch === 0 ? 0 : -14,
      duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 550,
    });
  }, [isTilted]);

  // Mount MapLibre GL map once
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
        maxZoom: 19,
        maxPitch: 75,
        pitch: 0,
        bearing: 0,
        attributionControl: { compact: true },
        canvasContextAttributes: { antialias: true },
      });
      mapRef.current = map;
      map.addControl(new NavigationControl({ visualizePitch: true }), 'bottom-right');
    } catch {
      setWebglError(true);
      return;
    }

    const updateZoomUi = () => {
      const z = map.getZoom();
      const closeEnough = z >= PIN_HIDE_ZOOM;
      setIsZoomedInto3D(closeEnough);
      if (liveMarkerElRef.current) {
        liveMarkerElRef.current.style.opacity = closeEnough ? '0' : '1';
        liveMarkerElRef.current.style.pointerEvents = closeEnough ? 'none' : 'auto';
      }
      if (layer3DRef.current) {
        layer3DRef.current.setVisible(true);
      }
    };

    map.on('load', () => {
      map.fitBounds(getAllBounds(), {
        padding: { top: 72, bottom: 72, left: 64, right: 64 },
        maxZoom: 12,
        animate: false,
      });

      // Add HTML pins for every project location
      PROJECT_MAP_LOCATIONS.forEach((project) => {
        const pinEl = createPinElement(project);
        pinEl.addEventListener('click', (ev) => {
          ev.stopPropagation();
          flyToProject(project);
        });
        if (project.has3DModel) {
          liveMarkerElRef.current = pinEl;
        }
        new Marker({ element: pinEl, anchor: 'bottom' })
          .setLngLat([project.coordinates.lng, project.coordinates.lat])
          .addTo(map);
      });

      // Mount the geo-anchored 3D Three.js master plan right on top of the satellite map
      if (plotsRef.current.length > 0 && !map.getLayer(LAYER_ID_3D)) {
        try {
          const controller = createMap3DMasterPlanLayer({
            id: LAYER_ID_3D,
            anchorLngLat: [MAYUR_VANTARA.coordinates.lng, MAYUR_VANTARA.coordinates.lat],
            initialPlots: plotsRef.current,
            initialStatusFilter: statusFilterRef.current,
            initialSelectedPlotNumber: selectedPlotRef.current,
          });
          layer3DRef.current = controller;
          layerAddedPlotsCountRef.current = plotsRef.current.length;
          map.addLayer(controller.layer);
        } catch (err) {
          console.warn('[ProjectMapView] Failed to mount 3D layer:', err);
          layer3DRef.current = null;
        }
      }

      updateZoomUi();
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

    // Click directly on any of the 852 extruded 3D plots on the map
    map.on('click', (e: MapMouseEvent) => {
      if (!layer3DRef.current || map.getZoom() < 14.0) return;
      const canvas = map.getCanvas();
      const plotNum = layer3DRef.current.pickPlotAtPoint(
        e.point.x,
        e.point.y,
        canvas.clientWidth,
        canvas.clientHeight
      );
      if (plotNum !== null) {
        onSelectPlotRef.current(plotNum);
      }
    });

    // Pointer feedback when hovering extruded 3D plots up close
    let lastHoverAt = 0;
    map.on('mousemove', (e: MapMouseEvent) => {
      if (!layer3DRef.current || map.getZoom() < 14.5) {
        map.getCanvas().style.cursor = '';
        return;
      }
      const now = performance.now();
      if (now - lastHoverAt < 65) return;
      lastHoverAt = now;
      const canvas = map.getCanvas();
      const hit = layer3DRef.current.pickPlotAtPoint(
        e.point.x,
        e.point.y,
        canvas.clientWidth,
        canvas.clientHeight
      );
      map.getCanvas().style.cursor = hit !== null ? 'pointer' : '';
    });

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      try {
        if (map.getLayer(LAYER_ID_3D)) {
          map.removeLayer(LAYER_ID_3D);
        }
      } catch {
        // Ignore if style was not initialized
      }
      layer3DRef.current = null;
      liveMarkerElRef.current = null;
      layerAddedPlotsCountRef.current = 0;
      try {
        map.remove();
      } catch {
        // Ignore removal errors on destroyed context
      }
      mapRef.current = null;
    };
  }, [flyToProject]);

  // Mount 3D layer if plot inventory arrives after map load, or sync live plot updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !Array.isArray(masterPlanPlots) || masterPlanPlots.length === 0) return;

    try {
      if (!layer3DRef.current && map.isStyleLoaded() && !map.getLayer(LAYER_ID_3D)) {
        const controller = createMap3DMasterPlanLayer({
          id: LAYER_ID_3D,
          anchorLngLat: [MAYUR_VANTARA.coordinates.lng, MAYUR_VANTARA.coordinates.lat],
          initialPlots: masterPlanPlots,
          initialStatusFilter: statusFilter,
          initialSelectedPlotNumber: selectedPlotNumber,
        });
        layer3DRef.current = controller;
        layerAddedPlotsCountRef.current = masterPlanPlots.length;
        map.addLayer(controller.layer);
        return;
      }

      if (layer3DRef.current && layerAddedPlotsCountRef.current === masterPlanPlots.length) {
        layer3DRef.current.syncPlots(masterPlanPlots, statusFilter, selectedPlotNumber);
      }
    } catch (err) {
      console.warn('[ProjectMapView] Failed to update 3D layer:', err);
    }
  }, [masterPlanPlots, statusFilter, selectedPlotNumber]);

  // Sync plot number labels toggle
  useEffect(() => {
    layer3DRef.current?.setLabelsVisible(showLabels);
  }, [showLabels]);

  // Switch between Satellite/Hybrid and OpenStreetMap Street layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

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
    } catch {
      // Ignore if style is still loading
    }
  }, [baseLayer]);

  // Lock page scroll & handle Escape in full-screen map mode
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
        <h3 className="font-display text-2xl text-[#173B29]">Interactive 3D Map Unavailable</h3>
        <p className="text-sm text-[#85877F] max-w-md leading-relaxed">
          Your device or browser could not initialize WebGL for the 3D satellite map. You can still
          inspect all 852 verified plots in the 2D Plan or Brochure view.
        </p>
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onSwitchTo2D}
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
          : 'space-y-3'
      }
    >
      {/* Compact Toolbar: Quick Project Jump + Map Style + 3D Controls */}
      <div className="bg-white rounded-xl border border-[#173B29]/15 px-3 sm:px-4 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
          {PROJECT_MAP_LOCATIONS.map((project) => {
            const isLive = project.status === 'live';
            const isSelected = selectedProject?.id === project.id;
            return (
              <button
                key={project.id}
                type="button"
                onClick={() => flyToProject(project)}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#173B29] ${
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

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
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
            onClick={toggleTilt}
            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold text-[#173B29] bg-[#F7F5EC] hover:bg-[#ECE9D8] border border-[#173B29]/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Box className="w-3.5 h-3.5" />
            <span>{isTilted ? 'Flat 2D' : 'Tilt 3D'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold text-[#173B29] bg-[#F7F5EC] hover:bg-[#ECE9D8] border border-[#173B29]/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {showLabels ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showLabels ? 'Hide #' : 'Show #'}</span>
          </button>

          <button
            type="button"
            onClick={flyToAllPins}
            title="Show all project pins"
            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold text-[#173B29] bg-[#F7F5EC] hover:bg-[#ECE9D8] border border-[#173B29]/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">All Pins</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullScreen((v) => !v)}
            aria-label={isFullScreen ? 'Exit full screen map' : 'Open full screen map'}
            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 text-[11px] font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isFullScreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Exit</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Full Screen</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main WebGL Map + Inline 3D Master Plan Viewport */}
      <div
        className={`relative w-full ${
          isFullScreen ? 'flex-1 min-h-0' : 'h-[480px] sm:h-[580px] lg:h-[620px]'
        } rounded-xl overflow-hidden border border-[#173B29]/15 bg-[#DCE2D7]`}
      >
        <div ref={containerRef} className="w-full h-full" />

        {/* Contextual Top-Left Hint */}
        <div className="absolute top-3 left-3 z-10 pointer-events-none px-3 py-1.5 rounded-lg bg-[#092B1B]/88 backdrop-blur-sm text-white text-[11px] border border-white/15 max-w-[85vw]">
          {isZoomedInto3D ? (
            <span>
              <strong className="text-[#C4A46B]">3D on Map:</strong> Tap any plot · Right-drag or
              two-finger rotate to orbit
            </span>
          ) : (
            <span>
              Tap <strong className="text-[#C4A46B]">Mayur Vantara</strong> to zoom straight onto
              its 3D master plan
            </span>
          )}
        </div>

        {/* Tile Error Fallback */}
        {tileError && (
          <div className="absolute top-14 left-3 z-20 max-w-xs p-3 rounded-xl bg-[#FFFBEB] border border-[#D97706]/40 shadow-lg text-xs text-[#92400E] space-y-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Satellite imagery could not load cleanly on this network. Switch to Street Map or
                view the 2D / Studio 3D master plan.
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
                onClick={onSwitchTo2D}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-[#D97706]/40 text-[#92400E] rounded-md cursor-pointer"
              >
                2D Plan
              </button>
            </div>
          </div>
        )}

        {/* Coming Soon Preview Card */}
        {selectedProject && selectedProject.status === 'coming_soon' && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-[340px] z-20 bg-[#F7F5EC]/98 backdrop-blur-sm rounded-xl border border-[#173B29]/20 shadow-xl p-4 animate-mv-sheet">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#85877F]">
                  Coming Soon · Placeholder Site
                </div>
                <h3 className="font-display text-2xl text-[#173B29] leading-tight mt-0.5">
                  {selectedProject.name}
                </h3>
                <div className="text-xs text-[#587B3F] font-medium mt-0.5">
                  {selectedProject.regionLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                aria-label="Close project preview"
                className="p-1.5 rounded-lg text-[#85877F] hover:text-[#173B29] hover:bg-[#ECE9D8] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#343A35]/85 leading-relaxed mt-2.5">
              {selectedProject.summary}
            </p>

            <div className="flex items-center gap-2 mt-3.5">
              <button
                type="button"
                onClick={() => {
                  setIsFullScreen(false);
                  onRegisterInterest(selectedProject.name);
                }}
                className="flex-1 min-h-[40px] px-4 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors cursor-pointer"
              >
                Register Interest
              </button>
              <button
                type="button"
                onClick={() => flyToProject(MAYUR_VANTARA)}
                className="min-h-[40px] px-3 text-xs font-semibold text-[#173B29] bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                View 3D Site
              </button>
            </div>
          </div>
        )}

        {/* Quick 2D/Studio 3D action when zoomed directly onto the 3D model on the map */}
        {isZoomedInto3D && (
          <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5">
            <button
              type="button"
              onClick={flyToAllPins}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#092B1B]/90 hover:bg-[#092B1B] border border-white/20 rounded-lg shadow-lg cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#C4A46B]" />
              <span>Zoom Out to Map</span>
            </button>
            <button
              type="button"
              onClick={onSwitchTo2D}
              className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 px-3 text-xs font-semibold text-[#173B29] bg-[#F7F5EC]/95 hover:bg-white border border-[#173B29]/20 rounded-lg shadow-lg cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>2D Plan</span>
            </button>
          </div>
        )}
      </div>

      {/* Honest Scale & Placement Footnote */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px] text-[#85877F] px-1 shrink-0">
        <span className="inline-flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-[#587B3F] shrink-0" />
          <span>
            Live 3D master plan rendered directly on free satellite tiles. Model scale and
            orientation over Haripura, Dhandhuka are illustrative; Coming Soon pins are
            placeholders.
          </span>
        </span>
      </div>
    </div>
  );
};
