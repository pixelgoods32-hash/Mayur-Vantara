import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Compass,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Star,
} from 'lucide-react';
import {
  MASTER_PLAN_AMENITIES,
  MASTER_PLAN_FEATURES,
  MASTER_PLAN_HIGHWAYS,
  MASTER_PLAN_LANDMARKS,
  MASTER_PLAN_ROADS,
  MASTER_PLAN_VIEWBOX,
} from '../shared/masterPlanLayout.ts';
import type { PlotColorOption, PlotStatus } from '../shared/types.ts';
import { formatINR, type MasterPlanApiPlot } from '../lib/api.ts';
import { MasterPlan3D } from './MasterPlan3D.tsx';

interface MasterPlanSectionProps {
  plots: MasterPlanApiPlot[];
  plotColors: PlotColorOption[];
  pricingVisible: boolean;
  selectedPlotNumber: number | null;
  onSelectPlot: (plotNumber: number | null) => void;
  onEnquirePlot: (plotNumber: number) => void;
  onBookVisitPlot: (plotNumber: number) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

export const MasterPlanSection: React.FC<MasterPlanSectionProps> = ({
  plots,
  plotColors,
  pricingVisible,
  selectedPlotNumber,
  onSelectPlot,
  onEnquirePlot,
  onBookVisitPlot,
  loading,
  error,
  onRetry,
}) => {
  const [viewMode, setViewMode] = useState<'3d' | 'interactive' | 'reference'>('3d');
  const [statusFilter, setStatusFilter] = useState<'all' | PlotStatus>('all');
  const [searchInput, setSearchInput] = useState('');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const pinchDistRef = useRef<number | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const plotMap = useMemo(() => {
    const m: Record<number, MasterPlanApiPlot> = {};
    for (const p of plots) m[p.plotNumber] = p;
    return m;
  }, [plots]);

  const selectedPlot = selectedPlotNumber ? plotMap[selectedPlotNumber] ?? null : null;

  const stats = useMemo(() => {
    let available = 0;
    let reserved = 0;
    let sold = 0;
    for (const p of plots) {
      if (p.status === 'available') available++;
      else if (p.status === 'reserved') reserved++;
      else sold++;
    }
    return { available, reserved, sold };
  }, [plots]);

  const clampZoom = (z: number) => Math.min(5, Math.max(0.85, Number(z.toFixed(2))));

  const handleReset = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  // Center selected plot smoothly when jumped from outside (table / search)
  const focusPlot = useCallback(
    (num: number) => {
      const target = plotMap[num];
      if (!target) return;
      onSelectPlot(num);
      if (viewMode === 'reference') setViewMode('3d');
      const nextZoom = Math.max(zoom, 2.3);
      const cx = target.x + target.w / 2;
      const cy = target.y + target.h / 2;
      const vW = MASTER_PLAN_VIEWBOX.width;
      const vH = MASTER_PLAN_VIEWBOX.height;
      setZoom(nextZoom);
      setPan({
        x: ((vW / 2 - cx) / vW) * 100 * nextZoom * 0.85,
        y: ((vH / 2 - cy) / vH) * 100 * nextZoom * 0.85,
      });
    },
    [plotMap, onSelectPlot, zoom]
  );

  // Sync external focus requests (e.g. clicking a row in Plot Explorer or Area Statement)
  const lastFocusedRef = useRef<number | null>(null);
  useEffect(() => {
    if (selectedPlotNumber && selectedPlotNumber !== lastFocusedRef.current && plotMap[selectedPlotNumber]) {
      lastFocusedRef.current = selectedPlotNumber;
    }
  }, [selectedPlotNumber, plotMap]);

  const handleSearchJump = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(searchInput.trim().replace(/^#/, ''));
    if (Number.isInteger(num) && num >= 1 && num <= 852) {
      focusPlot(num);
    }
  };

  // Mouse drag pan
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    setIsDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragStartRef.current) return;
    const dx = ((e.clientX - dragStartRef.current.x) / (viewportRef.current?.clientWidth || 700)) * 100;
    const dy = ((e.clientY - dragStartRef.current.y) / (viewportRef.current?.clientHeight || 560)) * 100;
    setPan({
      x: Math.max(-140, Math.min(140, dragStartRef.current.panX + dx)),
      y: Math.max(-140, Math.min(140, dragStartRef.current.panY + dy)),
    });
  };

  const onPointerUp = () => {
    dragStartRef.current = null;
    setIsDragging(false);
  };

  // Mobile pinch-to-zoom
  const onTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchDistRef.current !== null) {
        const delta = (dist - pinchDistRef.current) / 140;
        setZoom((z) => clampZoom(z + delta));
      }
      pinchDistRef.current = dist;
    }
  };

  const onTouchEnd = () => {
    pinchDistRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey && zoom <= 1 && e.deltaY > 0) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.22 : 0.22;
    setZoom((z) => clampZoom(z + delta));
  };

  return (
    <section id="master-plan" className="bg-[#ECE9D8] py-14 sm:py-20 border-b border-[#343A35]/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        {/* Section Heading */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6 mb-6 sm:mb-8">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-[#587B3F] mb-2">
              Brochure Page 4 · 852-Plot Layout
            </p>
            <h2 className="font-display text-[clamp(1.75rem,3.2vw,2.9rem)] text-[#173B29]">
              Interactive Master Plan
            </h2>
            <p className="text-sm text-[#343A35]/85 mt-2 max-w-2xl">
              Zoom, pan, or pinch to explore every plot across Mayur Vantara’s 852-plot layout.
              Tap any plot to open its verified brochure details popup.
            </p>
          </div>

          {/* View Mode Segmented Control */}
          <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-[#F7F5EC] border border-[#173B29]/15 rounded-lg w-full sm:w-auto lg:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2.5 sm:py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === '3d'
                  ? 'bg-[#173B29] text-white'
                  : 'text-[#343A35] hover:bg-[#ECE9D8]'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>3D Plan</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('interactive')}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2.5 sm:py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'interactive'
                  ? 'bg-[#173B29] text-white'
                  : 'text-[#343A35] hover:bg-[#ECE9D8]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>2D Plan</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('reference')}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2.5 sm:py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'reference'
                  ? 'bg-[#173B29] text-white'
                  : 'text-[#343A35] hover:bg-[#ECE9D8]'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Brochure Map</span>
              <span className="sm:hidden">Brochure</span>
            </button>
          </div>
        </div>

        {/* Error banner with retry */}
        {error && (
          <div className="mb-6 p-4 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-sm text-[#991B1B]">
              Live plot availability could not be loaded: {error}
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded cursor-pointer self-start sm:self-auto"
            >
              Retry
            </button>
          </div>
        )}

        {/* Main Workspace Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Interactive Canvas (8 cols) */}
          <div className="lg:col-span-8 flex flex-col bg-[#F7F5EC] rounded-xl border border-[#173B29]/15 overflow-hidden">
            {/* Toolbar */}
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 px-3 sm:px-4 py-3 border-b border-[#173B29]/12 bg-white">
              <form onSubmit={handleSearchJump} className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:flex-none">
                  <Search className="w-3.5 h-3.5 text-[#85877F] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Plot # (1–852)"
                    className="w-full sm:w-36 pl-8 pr-2.5 py-2 sm:py-1.5 text-base sm:text-xs bg-[#F7F5EC] border border-[#173B29]/20 rounded focus:outline-none focus:ring-2 focus:ring-[#173B29] tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 sm:px-3 py-2 sm:py-1.5 text-xs font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded transition-colors cursor-pointer shrink-0"
                >
                  Locate
                </button>
              </form>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
                {(['all', 'available', 'reserved', 'sold'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      statusFilter === st
                        ? 'bg-[#173B29] text-white'
                        : 'text-[#343A35] hover:bg-[#ECE9D8]'
                    }`}
                  >
                    {st === 'all'
                      ? 'All'
                      : st === 'available'
                        ? `Available (${stats.available})`
                        : st === 'reserved'
                          ? `Reserved (${stats.reserved})`
                          : `Sold (${stats.sold})`}
                  </button>
                ))}
              </div>
            </div>

            {/* Viewport */}
            {viewMode === '3d' ? (
              loading ? (
                <div className="h-[430px] sm:h-[560px] lg:h-[620px] flex items-center justify-center text-sm text-[#85877F] bg-[#EAE6D8]">
                  Building 3D 852-plot master plan...
                </div>
              ) : (
                <MasterPlan3D
                  plots={plots}
                  statusFilter={statusFilter}
                  selectedPlotNumber={selectedPlotNumber}
                  onSelectPlot={onSelectPlot}
                />
              )
            ) : (
            <div
              ref={viewportRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerLeave={onPointerUp}
              onTouchMove={onTouchMove}
              onTouchEnd={onTouchEnd}
              onWheel={handleWheel}
              className={`relative h-[430px] sm:h-[560px] lg:h-[620px] overflow-hidden bg-[#FAF9F3] select-none touch-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {/* Floating Zoom Controls */}
              <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5 bg-white/95 border border-[#173B29]/15 rounded-lg p-1 shadow-sm">
                <button
                  type="button"
                  onClick={() => setZoom((z) => clampZoom(z + 0.45))}
                  aria-label="Zoom in"
                  className="w-8 h-8 flex items-center justify-center text-[#173B29] hover:bg-[#ECE9D8] rounded cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => clampZoom(z - 0.45))}
                  aria-label="Zoom out"
                  className="w-8 h-8 flex items-center justify-center text-[#173B29] hover:bg-[#ECE9D8] rounded cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Reset view"
                  className="w-8 h-8 flex items-center justify-center text-[#173B29] hover:bg-[#ECE9D8] rounded cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* North Indicator */}
              <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5 px-2.5 py-1.5 bg-white/90 border border-[#173B29]/15 rounded-lg text-[11px] font-semibold text-[#173B29] pointer-events-none">
                <Compass className="w-3.5 h-3.5 text-[#587B3F]" />
                <span>N ↑</span>
                <span className="text-[#85877F] font-normal tabular-nums ml-1">
                  {Math.round(zoom * 100)}%
                </span>
              </div>

              {loading ? (
                <div className="w-full h-full flex items-center justify-center text-sm text-[#85877F]">
                  Loading 852-plot master plan...
                </div>
              ) : viewMode === 'interactive' ? (
                <div
                  className="w-full h-full flex items-center justify-center"
                  style={{
                    transform: `translate(${pan.x}%, ${pan.y}%) scale(${zoom})`,
                    transformOrigin: 'center center',
                    transition: isDragging ? 'none' : 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  <svg
                    viewBox={`0 0 ${MASTER_PLAN_VIEWBOX.width} ${MASTER_PLAN_VIEWBOX.height}`}
                    className="w-full h-full max-h-full"
                    role="img"
                    aria-label="Interactive 852-plot master plan of Mayur Vantara"
                  >
                    {/* Exact Brochure Site Perimeter Polygon */}
                    <polygon
                      points={MASTER_PLAN_HIGHWAYS.siteBoundaryPoints
                        .map((pt) => `${pt.x},${pt.y}`)
                        .join(' ')}
                      fill="#F2EFE2"
                      stroke="#173B29"
                      strokeOpacity="0.28"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />

                    {/* Diagonal 4-Lane Dhandhuka–Fedra State Highway */}
                    <line
                      x1={MASTER_PLAN_HIGHWAYS.stateHighwayStart.x - 140}
                      y1={
                        MASTER_PLAN_HIGHWAYS.stateHighwayStart.y +
                        Math.tan(MASTER_PLAN_HIGHWAYS.highwayAngleRad) * -140
                      }
                      x2={MASTER_PLAN_HIGHWAYS.stateHighwayEnd.x + 80}
                      y2={
                        MASTER_PLAN_HIGHWAYS.stateHighwayEnd.y +
                        Math.tan(MASTER_PLAN_HIGHWAYS.highwayAngleRad) * 80
                      }
                      stroke="#3B423D"
                      strokeWidth={MASTER_PLAN_HIGHWAYS.stateHighwayWidth}
                    />
                    <line
                      x1={MASTER_PLAN_HIGHWAYS.stateHighwayStart.x - 140}
                      y1={
                        MASTER_PLAN_HIGHWAYS.stateHighwayStart.y +
                        Math.tan(MASTER_PLAN_HIGHWAYS.highwayAngleRad) * -140
                      }
                      x2={MASTER_PLAN_HIGHWAYS.stateHighwayEnd.x + 80}
                      y2={
                        MASTER_PLAN_HIGHWAYS.stateHighwayEnd.y +
                        Math.tan(MASTER_PLAN_HIGHWAYS.highwayAngleRad) * 80
                      }
                      stroke="#F7F5EC"
                      strokeWidth="1.6"
                      strokeDasharray="14 12"
                      opacity="0.7"
                    />

                    {/* 2-Segment Diagonal Village Road (NW boundary -> Vakhatpur) */}
                    <polyline
                      points={MASTER_PLAN_HIGHWAYS.villageRoadPoints
                        .map((pt) => `${pt.x},${pt.y}`)
                        .join(' ')}
                      fill="none"
                      stroke="#444C47"
                      strokeWidth={MASTER_PLAN_HIGHWAYS.villageRoadWidth}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                    <polyline
                      points={MASTER_PLAN_HIGHWAYS.villageRoadPoints
                        .map((pt) => `${pt.x},${pt.y}`)
                        .join(' ')}
                      fill="none"
                      stroke="#F7F5EC"
                      strokeWidth="1.2"
                      strokeDasharray="10 10"
                      opacity="0.65"
                    />

                    {/* Internal Road Corridors with dashed centerlines & labels */}
                    {MASTER_PLAN_ROADS.map((road, idx) => (
                      <g key={idx}>
                        <rect
                          x={road.x}
                          y={road.y}
                          width={road.w}
                          height={road.h}
                          fill="#DCDAD0"
                        />
                        {road.dashed &&
                          (road.orientation === 'h' ? (
                            <line
                              x1={road.x + 6}
                              y1={road.y + road.h / 2}
                              x2={road.x + road.w - 6}
                              y2={road.y + road.h / 2}
                              stroke="#FFFFFF"
                              strokeWidth="0.9"
                              strokeDasharray="5 5"
                              opacity="0.85"
                            />
                          ) : (
                            <line
                              x1={road.x + road.w / 2}
                              y1={road.y + 6}
                              x2={road.x + road.w / 2}
                              y2={road.y + road.h - 6}
                              stroke="#FFFFFF"
                              strokeWidth="0.9"
                              strokeDasharray="5 5"
                              opacity="0.85"
                            />
                          ))}
                        {road.w >= 14 && road.h >= 14 && (
                          <text
                            x={road.x + road.w / 2}
                            y={road.y + road.h / 2 + 2.2}
                            textAnchor="middle"
                            fontSize={road.orientation === 'h' ? '6.6' : '5.8'}
                            fill="#3A423C"
                            fontWeight="700"
                            letterSpacing="0.08em"
                            transform={
                              road.orientation === 'v' && road.h > 48
                                ? `rotate(-90 ${road.x + road.w / 2} ${road.y + road.h / 2})`
                                : undefined
                            }
                          >
                            {road.label}
                          </text>
                        )}
                      </g>
                    ))}

                    {/* Main Entry Gate orange triangle marker */}
                    <polygon
                      points={`${MASTER_PLAN_HIGHWAYS.entryGateCenter.x - 10},${MASTER_PLAN_HIGHWAYS.entryGateCenter.y + 4} ${MASTER_PLAN_HIGHWAYS.entryGateCenter.x + 10},${MASTER_PLAN_HIGHWAYS.entryGateCenter.y + 4} ${MASTER_PLAN_HIGHWAYS.entryGateCenter.x},${MASTER_PLAN_HIGHWAYS.entryGateCenter.y - 12}`}
                      fill="#F47721"
                      stroke="#FFFFFF"
                      strokeWidth="1"
                    />

                    {/* Open Green Amenity Polygons */}
                    {MASTER_PLAN_AMENITIES.map((am) => (
                      <g key={am.id}>
                        <polygon
                          points={am.points.map(([px, py]) => `${px},${py}`).join(' ')}
                          fill="#B8D4A1"
                          stroke="#587B3F"
                          strokeWidth="1.2"
                          strokeLinejoin="round"
                        />
                        <text
                          x={am.labelPos[0]}
                          y={am.labelPos[1]}
                          textAnchor="middle"
                          fontSize="6.5"
                          fontWeight="700"
                          fill="#173B29"
                          letterSpacing="0.06em"
                        >
                          {am.short.toUpperCase()}
                        </text>
                      </g>
                    ))}

                    {/* Amenity Sub-features (Club House, Pool, Fountain, Kids Play, Football, Tennis, Benches) */}
                    {/* East Club House */}
                    <rect
                      x={MASTER_PLAN_FEATURES.clubhouse.x}
                      y={MASTER_PLAN_FEATURES.clubhouse.y}
                      width={MASTER_PLAN_FEATURES.clubhouse.w}
                      height={MASTER_PLAN_FEATURES.clubhouse.h}
                      rx="2"
                      fill="#173B29"
                      stroke="#C4A46B"
                      strokeWidth="1.2"
                    />
                    <text
                      x={MASTER_PLAN_FEATURES.clubhouse.x + MASTER_PLAN_FEATURES.clubhouse.w / 2}
                      y={MASTER_PLAN_FEATURES.clubhouse.y + MASTER_PLAN_FEATURES.clubhouse.h / 2 + 2}
                      textAnchor="middle"
                      fontSize="5"
                      fontWeight="700"
                      fill="#FFFFFF"
                    >
                      CLUB
                    </text>

                    {/* East Swimming Pool */}
                    <rect
                      x={MASTER_PLAN_FEATURES.pool.x}
                      y={MASTER_PLAN_FEATURES.pool.y}
                      width={MASTER_PLAN_FEATURES.pool.w}
                      height={MASTER_PLAN_FEATURES.pool.h}
                      rx="2"
                      fill="#2B93A8"
                      stroke="#ECE6D4"
                      strokeWidth="2"
                    />

                    {/* East Circular Fountain Courtyard */}
                    <circle
                      cx={MASTER_PLAN_FEATURES.fountainCenter.x}
                      cy={MASTER_PLAN_FEATURES.fountainCenter.y}
                      r={MASTER_PLAN_FEATURES.fountainRadius}
                      fill="#DAD4BD"
                      stroke="#587B3F"
                      strokeWidth="1.2"
                    />
                    <circle
                      cx={MASTER_PLAN_FEATURES.fountainCenter.x}
                      cy={MASTER_PLAN_FEATURES.fountainCenter.y}
                      r={MASTER_PLAN_FEATURES.fountainRadius * 0.72}
                      fill="#638C4D"
                    />
                    <circle
                      cx={MASTER_PLAN_FEATURES.fountainCenter.x}
                      cy={MASTER_PLAN_FEATURES.fountainCenter.y}
                      r={MASTER_PLAN_FEATURES.fountainRadius * 0.36}
                      fill="#3CA4B8"
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />

                    {/* West Kids Play Area */}
                    <rect
                      x={MASTER_PLAN_FEATURES.kidsPlayground.x}
                      y={MASTER_PLAN_FEATURES.kidsPlayground.y}
                      width={MASTER_PLAN_FEATURES.kidsPlayground.w}
                      height={MASTER_PLAN_FEATURES.kidsPlayground.h}
                      rx="3"
                      fill="#DFC79C"
                      stroke="#7B5434"
                      strokeWidth="1"
                    />
                    <text
                      x={
                        MASTER_PLAN_FEATURES.kidsPlayground.x +
                        MASTER_PLAN_FEATURES.kidsPlayground.w / 2
                      }
                      y={
                        MASTER_PLAN_FEATURES.kidsPlayground.y +
                        MASTER_PLAN_FEATURES.kidsPlayground.h / 2 +
                        2
                      }
                      textAnchor="middle"
                      fontSize="6"
                      fontWeight="700"
                      fill="#5A3C22"
                    >
                      KIDS PLAY
                    </text>

                    {/* Upper-West Football Turf Pitch */}
                    <rect
                      x={MASTER_PLAN_FEATURES.footballPitch.x}
                      y={MASTER_PLAN_FEATURES.footballPitch.y}
                      width={MASTER_PLAN_FEATURES.footballPitch.w}
                      height={MASTER_PLAN_FEATURES.footballPitch.h}
                      rx="1.5"
                      fill="#4F8A46"
                      stroke="#FFFFFF"
                      strokeWidth="0.9"
                    />
                    <line
                      x1={
                        MASTER_PLAN_FEATURES.footballPitch.x +
                        MASTER_PLAN_FEATURES.footballPitch.w / 2
                      }
                      y1={MASTER_PLAN_FEATURES.footballPitch.y}
                      x2={
                        MASTER_PLAN_FEATURES.footballPitch.x +
                        MASTER_PLAN_FEATURES.footballPitch.w / 2
                      }
                      y2={
                        MASTER_PLAN_FEATURES.footballPitch.y +
                        MASTER_PLAN_FEATURES.footballPitch.h
                      }
                      stroke="#FFFFFF"
                      strokeWidth="0.7"
                    />

                    {/* Upper-West Blue Tennis Court */}
                    <rect
                      x={MASTER_PLAN_FEATURES.tennisCourt.x}
                      y={MASTER_PLAN_FEATURES.tennisCourt.y}
                      width={MASTER_PLAN_FEATURES.tennisCourt.w}
                      height={MASTER_PLAN_FEATURES.tennisCourt.h}
                      rx="1.5"
                      fill="#2F6DA3"
                      stroke="#FFFFFF"
                      strokeWidth="0.9"
                    />
                    <line
                      x1={MASTER_PLAN_FEATURES.tennisCourt.x}
                      y1={
                        MASTER_PLAN_FEATURES.tennisCourt.y +
                        MASTER_PLAN_FEATURES.tennisCourt.h / 2
                      }
                      x2={
                        MASTER_PLAN_FEATURES.tennisCourt.x +
                        MASTER_PLAN_FEATURES.tennisCourt.w
                      }
                      y2={
                        MASTER_PLAN_FEATURES.tennisCourt.y +
                        MASTER_PLAN_FEATURES.tennisCourt.h / 2
                      }
                      stroke="#FFFFFF"
                      strokeWidth="0.8"
                    />

                    {/* Band 3 Bench Garden Strip (4 wooden benches left of 487..478) */}
                    {[0, 1, 2, 3].map((bi) => (
                      <rect
                        key={bi}
                        x={MASTER_PLAN_FEATURES.benchGarden.x + 8}
                        y={MASTER_PLAN_FEATURES.benchGarden.y + 14 + bi * 28}
                        width={MASTER_PLAN_FEATURES.benchGarden.w - 16}
                        height="6"
                        rx="1"
                        fill="#7B5434"
                      />
                    ))}

                    {/* Highway & Village Landmarks */}
                    {MASTER_PLAN_LANDMARKS.map((lm, idx) => (
                      <text
                        key={idx}
                        x={lm.x}
                        y={lm.y}
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="700"
                        fill={lm.color}
                        letterSpacing="0.12em"
                        transform={lm.angle ? `rotate(${lm.angle} ${lm.x} ${lm.y})` : undefined}
                      >
                        {lm.text}
                      </text>
                    ))}

                    {/* All 852 Plots */}
                    {plots.map((plot) => {
                      const isSelected = selectedPlotNumber === plot.plotNumber;
                      const dimmed = statusFilter !== 'all' && plot.status !== statusFilter;
                      return (
                        <g
                          key={plot.plotNumber}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectPlot(plot.plotNumber);
                          }}
                          className="cursor-pointer"
                          opacity={dimmed ? 0.16 : 1}
                        >
                          <rect
                            x={plot.x}
                            y={plot.y}
                            width={plot.w}
                            height={plot.h}
                            rx="1"
                            fill={plot.displayColor}
                            stroke={isSelected ? '#C4A46B' : '#FFFFFF'}
                            strokeWidth={isSelected ? '2.4' : '0.6'}
                          />
                          {plot.isPremium && (
                            <circle
                              cx={plot.x + plot.w - 3.2}
                              cy={plot.y + 3.2}
                              r="1.15"
                              fill="#F7F5EC"
                              pointerEvents="none"
                            />
                          )}
                          <text
                            x={plot.x + plot.w / 2}
                            y={plot.y + plot.h / 2 + 1.9}
                            textAnchor="middle"
                            fontSize={plot.h < 8 ? '4.4' : '5.6'}
                            fontWeight={isSelected ? '700' : '600'}
                            fill="#FFFFFF"
                            pointerEvents="none"
                          >
                            {plot.plotNumber}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              ) : (
                <div
                  className="w-full h-full flex items-center justify-center p-2"
                  style={{
                    transform: `translate(${pan.x}%, ${pan.y}%) scale(${zoom})`,
                    transformOrigin: 'center center',
                    transition: isDragging ? 'none' : 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  <img
                    src="/assets/editorial/master_plan_ref.jpg"
                    alt="Official Mayur Vantara 852-plot brochure master plan page 4"
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-full object-contain rounded"
                  />
                </div>
              )}
            </div>
            )}

            {/* Availability + Custom Color Legend Footer */}
            <div className="px-4 py-3.5 bg-white border-t border-[#173B29]/12 space-y-2.5">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[#343A35]">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-sm bg-[#2E6B46]" />
                  <span>Available (Custom color-coded)</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-sm bg-[#D97706]" />
                  <span>Reserved (Overrides custom color)</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-sm bg-[#DC2626]" />
                  <span>Sold (Overrides custom color)</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#85877F]">
                {plotColors.slice(0, 6).map((c) => (
                  <span key={c.key} className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>{c.label}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Selected Plot Details Panel (Desktop only; mobile & all devices get popup modal on tap) */}
          <aside className="hidden lg:flex lg:col-span-4 bg-white rounded-xl border border-[#173B29]/15 p-6 flex-col justify-between">
            {selectedPlot ? (
              <div>
                <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#173B29]/12">
                  <div>
                    <div className="text-xs font-semibold tracking-[0.16em] text-[#85877F]">
                      Plot Selected
                    </div>
                    <h3 className="font-display text-4xl text-[#173B29] tabular-nums mt-1">
                      #{selectedPlot.plotNumber}
                    </h3>
                  </div>
                  <div className="text-right">
                    <span
                      className="inline-block text-xs font-bold tracking-wide"
                      style={{
                        color:
                          selectedPlot.status === 'sold'
                            ? '#B91C1C'
                            : selectedPlot.status === 'reserved'
                              ? '#B45309'
                              : '#173B29',
                      }}
                    >
                      {selectedPlot.status.toUpperCase()}
                    </span>
                    <div className="text-[11px] text-[#85877F] mt-1">
                      {selectedPlot.displayColorLabel}
                    </div>
                  </div>
                </div>

                <dl className="divide-y divide-[#173B29]/10 text-sm my-4">
                  <div className="py-3 flex items-center justify-between gap-3">
                    <dt className="text-[#85877F]">Brochure Area</dt>
                    <dd className="font-semibold text-[#173B29] tabular-nums">
                      {selectedPlot.areaSqYd.toFixed(2)} Sq. Yds.
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-3">
                    <dt className="text-[#85877F]">Sector / Block</dt>
                    <dd className="font-medium text-[#343A35]">{selectedPlot.zone}</dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-3">
                    <dt className="text-[#85877F]">Adjoining Road</dt>
                    <dd className="font-medium text-[#343A35] tabular-nums">
                      {selectedPlot.roadWidthMtr} mtr
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-3">
                    <dt className="text-[#85877F]">Dimensions</dt>
                    <dd className="font-medium text-[#343A35]">{selectedPlot.dimensionsLabel}</dd>
                  </div>
                  {selectedPlot.isPremium && (
                    <div className="py-3 flex items-center justify-between gap-3">
                      <dt className="text-[#85877F]">Category</dt>
                      <dd className="inline-flex items-center gap-1 font-semibold text-[#587B3F]">
                        <Star className="w-3.5 h-3.5" />
                        <span>Premium Corner / Wide Access</span>
                      </dd>
                    </div>
                  )}
                  {pricingVisible && typeof selectedPlot.totalPrice === 'number' && (
                    <>
                      <div className="py-3 flex items-center justify-between gap-3">
                        <dt className="text-[#85877F]">Rate / Sq. Yd.</dt>
                        <dd className="font-medium text-[#343A35] tabular-nums">
                          {formatINR(selectedPlot.pricePerSqYd || 0)}
                        </dd>
                      </div>
                      <div className="py-3 flex items-center justify-between gap-3">
                        <dt className="text-[#85877F]">Total Plot Price</dt>
                        <dd className="font-display text-2xl text-[#173B29] tabular-nums">
                          {formatINR(selectedPlot.totalPrice)}
                        </dd>
                      </div>
                    </>
                  )}
                </dl>

                {selectedPlot.status === 'sold' ? (
                  <div className="p-4 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/25 text-xs text-[#991B1B] leading-relaxed">
                    This plot has been marked as <strong>Sold</strong>. Enquiries are closed for
                    sold inventory. Please select an available or reserved plot on the master plan.
                  </div>
                ) : (
                  <div className="space-y-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => onEnquirePlot(selectedPlot.plotNumber)}
                      className="w-full py-3 text-sm font-semibold text-white bg-[#173B29] hover:bg-[#092B1B] rounded-lg transition-colors cursor-pointer"
                    >
                      Enquire About Plot #{selectedPlot.plotNumber}
                    </button>
                    <button
                      type="button"
                      onClick={() => onBookVisitPlot(selectedPlot.plotNumber)}
                      className="w-full py-3 text-sm font-semibold text-[#173B29] bg-[#ECE9D8] hover:bg-[#DFDAC3] rounded-lg transition-colors cursor-pointer"
                    >
                      Schedule Site Visit for Plot #{selectedPlot.plotNumber}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 px-4">
                <Compass className="w-10 h-10 text-[#587B3F]/60 mb-4 stroke-[1.5]" />
                <h3 className="font-display text-2xl text-[#173B29] mb-2">
                  Select a Plot
                </h3>
                <p className="text-sm text-[#85877F] leading-relaxed max-w-xs">
                  Click any numbered parcel on the 852-plot master plan or search by plot number
                  above to inspect its verified brochure area, road frontage, and live status.
                </p>
              </div>
            )}

            <div className="pt-5 mt-5 border-t border-[#173B29]/10 text-[11px] text-[#85877F] leading-relaxed">
              Plot areas reflect brochure-stated square yards including undivided proportionate
              share in common roads and plots. Not a legal document; graphical presentation only.
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
};
