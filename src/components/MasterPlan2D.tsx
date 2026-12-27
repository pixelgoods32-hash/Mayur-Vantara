import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Minus, Plus, RotateCcw } from 'lucide-react';
import {
  MASTER_PLAN_AMENITIES,
  MASTER_PLAN_FEATURES,
  MASTER_PLAN_HIGHWAYS,
  MASTER_PLAN_LANDMARKS,
  MASTER_PLAN_ROADS,
  MASTER_PLAN_VIEWBOX,
} from '../shared/masterPlanLayout.ts';
import type { PlotColorOption } from '../shared/types.ts';
import type { MasterPlanApiPlot } from '../lib/api.ts';

export interface MasterPlan2DProps {
  plots: MasterPlanApiPlot[];
  plotColors: PlotColorOption[];
  selectedPlotNumber: number | null;
  matchingPlotSet: Set<number> | null;
  focusRequest?: { plotNumber: number; nonce: number } | null;
  onSelectPlot: (plotNumber: number) => void;
  loading?: boolean;
}

/**
 * Memoized static architectural layer preserving exact Brochure Page 4 geometry
 * verbatim from src/shared/masterPlanLayout.ts (never redrawn or approximated).
 */
const StaticMasterPlanLayer = memo(() => (
  <>
    {/* Exact Brochure Site Perimeter Polygon */}
    <polygon
      points={MASTER_PLAN_HIGHWAYS.siteBoundaryPoints.map((pt) => `${pt.x},${pt.y}`).join(' ')}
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
      points={MASTER_PLAN_HIGHWAYS.villageRoadPoints.map((pt) => `${pt.x},${pt.y}`).join(' ')}
      fill="none"
      stroke="#444C47"
      strokeWidth={MASTER_PLAN_HIGHWAYS.villageRoadWidth}
      strokeLinejoin="round"
      strokeLinecap="round"
    />
    <polyline
      points={MASTER_PLAN_HIGHWAYS.villageRoadPoints.map((pt) => `${pt.x},${pt.y}`).join(' ')}
      fill="none"
      stroke="#F7F5EC"
      strokeWidth="1.2"
      strokeDasharray="10 10"
      opacity="0.65"
    />

    {/* Internal Road Corridors with dashed centerlines & labels */}
    {MASTER_PLAN_ROADS.map((road, idx) => (
      <g key={idx}>
        <rect x={road.x} y={road.y} width={road.w} height={road.h} fill="#DCDAD0" />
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
      x={MASTER_PLAN_FEATURES.kidsPlayground.x + MASTER_PLAN_FEATURES.kidsPlayground.w / 2}
      y={MASTER_PLAN_FEATURES.kidsPlayground.y + MASTER_PLAN_FEATURES.kidsPlayground.h / 2 + 2}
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
      x1={MASTER_PLAN_FEATURES.footballPitch.x + MASTER_PLAN_FEATURES.footballPitch.w / 2}
      y1={MASTER_PLAN_FEATURES.footballPitch.y}
      x2={MASTER_PLAN_FEATURES.footballPitch.x + MASTER_PLAN_FEATURES.footballPitch.w / 2}
      y2={MASTER_PLAN_FEATURES.footballPitch.y + MASTER_PLAN_FEATURES.footballPitch.h}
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
      y1={MASTER_PLAN_FEATURES.tennisCourt.y + MASTER_PLAN_FEATURES.tennisCourt.h / 2}
      x2={MASTER_PLAN_FEATURES.tennisCourt.x + MASTER_PLAN_FEATURES.tennisCourt.w}
      y2={MASTER_PLAN_FEATURES.tennisCourt.y + MASTER_PLAN_FEATURES.tennisCourt.h / 2}
      stroke="#FFFFFF"
      strokeWidth="0.8"
    />

    {/* Band 3 Bench Garden Strip */}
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
  </>
));
StaticMasterPlanLayer.displayName = 'StaticMasterPlanLayer';

export const MasterPlan2D: React.FC<MasterPlan2DProps> = ({
  plots,
  plotColors,
  selectedPlotNumber,
  matchingPlotSet,
  focusRequest,
  onSelectPlot,
  loading = false,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
    moved: boolean;
  } | null>(null);
  const pinchDistRef = useRef<number | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const lastFocusNonceRef = useRef<number | null>(null);

  const plotMap = useMemo(() => {
    const m: Record<number, MasterPlanApiPlot> = {};
    if (Array.isArray(plots)) {
      for (const p of plots) m[p.plotNumber] = p;
    }
    return m;
  }, [plots]);

  const clampZoom = (z: number) => Math.min(5, Math.max(0.85, Number(z.toFixed(2))));

  const handleReset = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  // Center and zoom smoothly on externally requested plots (from Search, Plot List, or Area Statement)
  useEffect(() => {
    if (!focusRequest || focusRequest.nonce === lastFocusNonceRef.current) return;
    const target = plotMap[focusRequest.plotNumber];
    if (!target) return;
    lastFocusNonceRef.current = focusRequest.nonce;

    const nextZoom = Math.max(zoom, 2.35);
    const cx = target.x + target.w / 2;
    const cy = target.y + target.h / 2;
    const vW = MASTER_PLAN_VIEWBOX.width;
    const vH = MASTER_PLAN_VIEWBOX.height;
    setZoom(nextZoom);
    setPan({
      x: Math.max(-140, Math.min(140, ((vW / 2 - cx) / vW) * 100 * nextZoom * 0.85)),
      y: Math.max(-140, Math.min(140, ((vH / 2 - cy) / vH) * 100 * nextZoom * 0.85)),
    });
  }, [focusRequest, plotMap, zoom]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
      moved: false,
    };
    setIsDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragStartRef.current) return;
    const rawDx = e.clientX - dragStartRef.current.x;
    const rawDy = e.clientY - dragStartRef.current.y;
    if (!dragStartRef.current.moved && Math.hypot(rawDx, rawDy) > 6) {
      dragStartRef.current.moved = true;
    }
    if (!dragStartRef.current.moved) return;

    const dx = (rawDx / (viewportRef.current?.clientWidth || 700)) * 100;
    const dy = (rawDy / (viewportRef.current?.clientHeight || 560)) * 100;
    setPan({
      x: Math.max(-140, Math.min(140, dragStartRef.current.panX + dx)),
      y: Math.max(-140, Math.min(140, dragStartRef.current.panY + dy)),
    });
  };

  const onPointerUp = () => {
    setIsDragging(false);
    // Keep moved flag readable by the synchronous click event that immediately follows pointerup.
    window.setTimeout(() => {
      dragStartRef.current = null;
    }, 0);
  };

  // Single delegated click listener instead of 852 individual React click closures
  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (dragStartRef.current?.moved) return;
    const target = (e.target as Element).closest('[data-plot-number]');
    if (!target) return;
    const num = Number(target.getAttribute('data-plot-number'));
    if (Number.isInteger(num) && num >= 1 && num <= 852) {
      onSelectPlot(num);
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      dragStartRef.current = null;
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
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
    <div className="bg-white rounded-xl border border-[#173B29]/15 overflow-hidden flex flex-col">
      <div
        ref={viewportRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onWheel={handleWheel}
        className={`relative h-[420px] sm:h-[540px] lg:h-[600px] overflow-hidden bg-[#FAF9F3] select-none touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Floating Zoom Controls (44px friendly tap targets) */}
        <div className="absolute top-3 right-3 z-20 flex flex-col gap-1 bg-white/95 border border-[#173B29]/15 rounded-lg p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z + 0.45))}
            aria-label="Zoom in master plan"
            className="w-9 h-9 flex items-center justify-center text-[#173B29] hover:bg-[#ECE9D8] rounded cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z - 0.45))}
            aria-label="Zoom out master plan"
            className="w-9 h-9 flex items-center justify-center text-[#173B29] hover:bg-[#ECE9D8] rounded cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset zoom and pan"
            className="w-9 h-9 flex items-center justify-center text-[#173B29] hover:bg-[#ECE9D8] rounded cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* North Indicator & Zoom readout */}
        <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5 px-2.5 py-1.5 bg-white/90 border border-[#173B29]/15 rounded-lg text-[11px] font-semibold text-[#173B29] pointer-events-none">
          <Compass className="w-3.5 h-3.5 text-[#587B3F]" />
          <span>N ↑</span>
          <span className="text-[#85877F] font-normal tabular-nums ml-1">
            {Math.round(zoom * 100)}%
          </span>
        </div>

        {/* Subtle gesture hint on mobile */}
        <div className="sm:hidden absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-[#092B1B]/75 text-white text-[10px] font-medium pointer-events-none whitespace-nowrap">
          Pinch to zoom · Drag to pan · Tap plot
        </div>

        {loading ? (
          <div className="w-full h-full flex items-center justify-center text-sm text-[#85877F]">
            Loading 852-plot master plan…
          </div>
        ) : (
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
              onClick={handleSvgClick}
            >
              <StaticMasterPlanLayer />

              {/* All 852 Plots */}
              {(Array.isArray(plots) ? plots : []).map((plot) => {
                const isSelected = selectedPlotNumber === plot.plotNumber;
                const dimmed =
                  matchingPlotSet !== null && !matchingPlotSet.has(plot.plotNumber);
                return (
                  <g
                    key={plot.plotNumber}
                    data-plot-number={plot.plotNumber}
                    className="cursor-pointer"
                    opacity={dimmed ? 0.14 : 1}
                  >
                    <rect
                      x={plot.x}
                      y={plot.y}
                      width={plot.w}
                      height={plot.h}
                      rx="1"
                      fill={plot.displayColor}
                      stroke={isSelected ? '#C4A46B' : '#FFFFFF'}
                      strokeWidth={isSelected ? '2.6' : '0.6'}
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
        )}
      </div>

      {/* Availability + All 10 Configurable Plot Colors Legend */}
      <div className="px-3.5 sm:px-4 py-3 bg-white border-t border-[#173B29]/12 space-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-[#343A35]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#2E6B46] shrink-0" />
            <span>Available (color-coded)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#D97706] shrink-0" />
            <span>Reserved (overrides)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#DC2626] shrink-0" />
            <span>Sold (overrides)</span>
          </span>
        </div>

        <div className="flex items-center gap-x-3.5 gap-y-1.5 overflow-x-auto no-scrollbar sm:flex-wrap text-[11px] text-[#85877F] pb-0.5 sm:pb-0">
          {(Array.isArray(plotColors) ? plotColors : []).map((c) => (
            <span
              key={c.key}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0 border border-black/10"
                style={{ backgroundColor: c.hex }}
              />
              <span>{c.label}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
