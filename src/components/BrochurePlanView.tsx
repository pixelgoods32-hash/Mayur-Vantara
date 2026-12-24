import React, { useCallback, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { ResponsiveImage } from './ui/ResponsiveImage.tsx';

/**
 * Zoomable & pannable official Brochure Page 4 master-plan image view.
 * Uses ResponsiveImage preferring full resolution so plot numbers remain sharp when zoomed.
 */
export const BrochurePlanView: React.FC = () => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const pinchDistRef = useRef<number | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const clampZoom = (z: number) => Math.min(4.5, Math.max(1, Number(z.toFixed(2))));

  const handleReset = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || zoom <= 1) return;
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    setIsDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragStartRef.current) return;
    const dx = ((e.clientX - dragStartRef.current.x) / (viewportRef.current?.clientWidth || 700)) * 100;
    const dy = ((e.clientY - dragStartRef.current.y) / (viewportRef.current?.clientHeight || 520)) * 100;
    setPan({
      x: Math.max(-120, Math.min(120, dragStartRef.current.panX + dx)),
      y: Math.max(-120, Math.min(120, dragStartRef.current.panY + dy)),
    });
  };

  const onPointerUp = () => {
    dragStartRef.current = null;
    setIsDragging(false);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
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

  return (
    <div className="bg-white rounded-xl border border-[#173B29]/15 overflow-hidden">
      <div
        ref={viewportRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        className={`relative h-[400px] sm:h-[540px] lg:h-[600px] bg-[#FAF9F3] overflow-hidden flex items-center justify-center select-none ${
          zoom > 1 ? (isDragging ? 'cursor-grabbing touch-none' : 'cursor-grab touch-none') : ''
        }`}
      >
        {/* Floating zoom controls */}
        <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5 bg-white/95 border border-[#173B29]/15 rounded-lg p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z + 0.5))}
            aria-label="Zoom in brochure plan"
            className="w-9 h-9 flex items-center justify-center text-[#173B29] hover:bg-[#ECE9D8] rounded cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z - 0.5))}
            aria-label="Zoom out brochure plan"
            className="w-9 h-9 flex items-center justify-center text-[#173B29] hover:bg-[#ECE9D8] rounded cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset brochure zoom"
            className="w-9 h-9 flex items-center justify-center text-[#173B29] hover:bg-[#ECE9D8] rounded cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="absolute top-3 left-3 z-20 px-2.5 py-1.5 bg-white/90 border border-[#173B29]/15 rounded-lg text-[11px] font-medium text-[#173B29] pointer-events-none tabular-nums">
          Brochure Page 4 · {Math.round(zoom * 100)}%
        </div>

        <div
          className="w-full h-full flex items-center justify-center p-2"
          style={{
            transform: `translate(${pan.x}%, ${pan.y}%) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: isDragging ? 'none' : 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <ResponsiveImage
            src="/assets/editorial/master_plan_ref.jpg"
            alt="Official Mayur Vantara 852-plot brochure master plan page 4"
            preferFullRes={true}
            className="max-w-full max-h-full object-contain rounded"
          />
        </div>
      </div>

      <div className="px-4 py-3 bg-[#F7F5EC]/70 border-t border-[#173B29]/10 text-[11px] text-[#85877F] leading-relaxed">
        Official Mayur Vantara brochure artwork (Page 4). Zoom in to read individual plot markings
        or switch to <strong>2D Plan</strong> to tap plots directly.
      </div>
    </div>
  );
};
