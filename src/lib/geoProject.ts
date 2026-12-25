import { MercatorCoordinate } from 'maplibre-gl';
import {
  MASTER_PLAN_AMENITIES,
  MASTER_PLAN_FEATURES,
  MASTER_PLAN_HIGHWAYS,
  MASTER_PLAN_ROADS,
  MASTER_PLAN_VIEWBOX,
} from '../shared/masterPlanLayout.ts';
import type { MasterPlanApiPlot } from './api.ts';

export const WORLD_SCALE = 0.1;
export const METERS_PER_WORLD_UNIT = 4.2;
export const HALF_W = (MASTER_PLAN_VIEWBOX.width * WORLD_SCALE) / 2;
export const HALF_H = (MASTER_PLAN_VIEWBOX.height * WORLD_SCALE) / 2;

export interface GeoTransform {
  anchorLngLat: [number, number];
  rotationDeg: number;
  scaleMultiplier: number;
}

export function toWorldX(svgX: number): number {
  return svgX * WORLD_SCALE - HALF_W;
}

export function toWorldZ(svgY: number): number {
  return svgY * WORLD_SCALE - HALF_H;
}

/**
 * Exact Mercator projection matching MapLibre's Three.js CustomLayer localTransform:
 *   T(originMerc) * S(meterScale, -meterScale, meterScale) * Rz(rotationDeg) * Rx(+PI/2)
 */
export function createLocalToLngLat(transform: GeoTransform): (wx: number, wz: number) => [number, number] {
  const originMerc = MercatorCoordinate.fromLngLat(transform.anchorLngLat, 0);
  const meterScale =
    originMerc.meterInMercatorCoordinateUnits() *
    METERS_PER_WORLD_UNIT *
    Math.max(0.1, transform.scaleMultiplier);
  const theta = (transform.rotationDeg * Math.PI) / 180;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  return (wx: number, wz: number): [number, number] => {
    const x1 = wx;
    const y1 = -wz;
    const x2 = x1 * cosT - y1 * sinT;
    const y2 = x1 * sinT + y1 * cosT;
    const mercX = originMerc.x + meterScale * x2;
    const mercY = originMerc.y - meterScale * y2;
    const ll = new MercatorCoordinate(mercX, mercY, 0).toLngLat();
    return [ll.lng, ll.lat];
  };
}

export function svgPointToLngLat(
  svgX: number,
  svgY: number,
  transform: GeoTransform
): [number, number] {
  const project = createLocalToLngLat(transform);
  return project(toWorldX(svgX), toWorldZ(svgY));
}

export function plotCenterToLngLat(
  plot: Pick<MasterPlanApiPlot, 'x' | 'y' | 'w' | 'h'>,
  transform: GeoTransform
): [number, number] {
  return svgPointToLngLat(plot.x + plot.w / 2, plot.y + plot.h / 2, transform);
}

function rectToRing(
  x: number,
  y: number,
  w: number,
  h: number,
  project: (wx: number, wz: number) => [number, number]
): [number, number][] {
  const tl = project(toWorldX(x), toWorldZ(y));
  const tr = project(toWorldX(x + w), toWorldZ(y));
  const br = project(toWorldX(x + w), toWorldZ(y + h));
  const bl = project(toWorldX(x), toWorldZ(y + h));
  return [tl, tr, br, bl, tl];
}

export interface GeoPolygon {
  type: 'Polygon';
  coordinates: [number, number][][];
}

export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number];
}

export interface GeoFeature<G = GeoPolygon | GeoPoint> {
  type: 'Feature';
  id?: number | string;
  properties: Record<string, string | number | boolean | null>;
  geometry: G;
}

export interface GeoFeatureCollection<G = GeoPolygon | GeoPoint> {
  type: 'FeatureCollection';
  features: GeoFeature<G>[];
}

export interface Vantara2DGeoJsonLayers {
  basePolygons: GeoFeatureCollection<GeoPolygon>;
  plots: GeoFeatureCollection<GeoPolygon>;
  labels: GeoFeatureCollection<GeoPoint>;
  bounds: [[number, number], [number, number]];
}

/**
 * Generates flat 2D GeoJSON layers directly geo-aligned with the Three.js 3D model
 * so switching between 3D and 2D stays strictly on the satellite map canvas.
 */
export function buildVantara2DGeoJson(
  plots: MasterPlanApiPlot[],
  transform: GeoTransform,
  matchingPlotSet: Set<number> | null,
  selectedPlotNumber: number | null
): Vantara2DGeoJsonLayers {
  const project = createLocalToLngLat(transform);

  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  const track = (pt: [number, number]) => {
    if (pt[0] < minLng) minLng = pt[0];
    if (pt[0] > maxLng) maxLng = pt[0];
    if (pt[1] < minLat) minLat = pt[1];
    if (pt[1] > maxLat) maxLat = pt[1];
  };

  const baseFeatures: GeoFeature<GeoPolygon>[] = [];

  // 1. Site campus boundary plinth
  const boundaryRing = MASTER_PLAN_HIGHWAYS.siteBoundaryPoints.map((pt) => {
    const ll = project(toWorldX(pt.x), toWorldZ(pt.y));
    track(ll);
    return ll;
  });
  if (boundaryRing.length > 0) {
    boundaryRing.push(boundaryRing[0]);
    baseFeatures.push({
      type: 'Feature',
      properties: { kind: 'site', color: '#F3EEDF', opacity: 0.9, stroke: '#173B29' },
      geometry: { type: 'Polygon', coordinates: [boundaryRing] },
    });
  }

  // 2. Diagonal State Highway ribbon polygon
  const hwS = MASTER_PLAN_HIGHWAYS.stateHighwayStart;
  const hwE = MASTER_PLAN_HIGHWAYS.stateHighwayEnd;
  const dx = hwE.x - hwS.x;
  const dy = hwE.y - hwS.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (MASTER_PLAN_HIGHWAYS.stateHighwayWidth / 2);
  const ny = (dx / len) * (MASTER_PLAN_HIGHWAYS.stateHighwayWidth / 2);
  const hwRing: [number, number][] = [
    project(toWorldX(hwS.x + nx), toWorldZ(hwS.y + ny)),
    project(toWorldX(hwE.x + nx), toWorldZ(hwE.y + ny)),
    project(toWorldX(hwE.x - nx), toWorldZ(hwE.y - ny)),
    project(toWorldX(hwS.x - nx), toWorldZ(hwS.y - ny)),
  ];
  hwRing.push(hwRing[0]);
  baseFeatures.push({
    type: 'Feature',
    properties: { kind: 'highway', color: '#39403C', opacity: 0.92, stroke: '#F7F5EC' },
    geometry: { type: 'Polygon', coordinates: [hwRing] },
  });

  // 3. Internal CC roads
  for (const r of MASTER_PLAN_ROADS) {
    baseFeatures.push({
      type: 'Feature',
      properties: { kind: 'road', color: '#CBC9C0', opacity: 0.92, stroke: '#B0ADA0' },
      geometry: { type: 'Polygon', coordinates: [rectToRing(r.x, r.y, r.w, r.h, project)] },
    });
  }

  // 4. Landscaped parks
  for (const am of MASTER_PLAN_AMENITIES) {
    const ring = am.points.map(([x, y]) => project(toWorldX(x), toWorldZ(y)));
    if (ring.length > 0) {
      ring.push(ring[0]);
      baseFeatures.push({
        type: 'Feature',
        properties: { kind: 'park', color: '#7EA564', opacity: 0.9, stroke: '#5D8047' },
        geometry: { type: 'Polygon', coordinates: [ring] },
      });
    }
  }

  // 5. Key amenity footprints (clubhouse, pool, sports courts)
  const ch = MASTER_PLAN_FEATURES.clubhouse;
  baseFeatures.push({
    type: 'Feature',
    properties: { kind: 'amenity', color: '#173B29', opacity: 0.95, stroke: '#C4A46B' },
    geometry: { type: 'Polygon', coordinates: [rectToRing(ch.x, ch.y, ch.w, ch.h, project)] },
  });
  const pl = MASTER_PLAN_FEATURES.pool;
  baseFeatures.push({
    type: 'Feature',
    properties: { kind: 'water', color: '#2B93A8', opacity: 0.95, stroke: '#FFFFFF' },
    geometry: { type: 'Polygon', coordinates: [rectToRing(pl.x, pl.y, pl.w, pl.h, project)] },
  });
  const fb = MASTER_PLAN_FEATURES.footballPitch;
  baseFeatures.push({
    type: 'Feature',
    properties: { kind: 'park', color: '#4F8A46', opacity: 0.95, stroke: '#FFFFFF' },
    geometry: { type: 'Polygon', coordinates: [rectToRing(fb.x, fb.y, fb.w, fb.h, project)] },
  });
  const tc = MASTER_PLAN_FEATURES.tennisCourt;
  baseFeatures.push({
    type: 'Feature',
    properties: { kind: 'water', color: '#2F6DA3', opacity: 0.95, stroke: '#FFFFFF' },
    geometry: { type: 'Polygon', coordinates: [rectToRing(tc.x, tc.y, tc.w, tc.h, project)] },
  });

  // 6. Plot polygons & centroid labels
  const plotFeatures: GeoFeature<GeoPolygon>[] = [];
  const labelFeatures: GeoFeature<GeoPoint>[] = [];

  for (const p of plots) {
    const isSelected = selectedPlotNumber === p.plotNumber;
    const isDimmed = matchingPlotSet !== null && !matchingPlotSet.has(p.plotNumber);
    const padX = Math.max(0.5, p.w * 0.03);
    const padY = Math.max(0.5, p.h * 0.03);
    const ring = rectToRing(p.x + padX, p.y + padY, p.w - padX * 2, p.h - padY * 2, project);

    plotFeatures.push({
      type: 'Feature',
      id: p.plotNumber,
      properties: {
        plotNumber: p.plotNumber,
        displayColor: isDimmed ? '#D5D2C6' : p.displayColor,
        status: p.status,
        areaSqYd: p.areaSqYd,
        isSelected,
        isDimmed,
        strokeColor: isSelected ? '#C4A46B' : '#0B2317',
        strokeWidth: isSelected ? 3 : 0.65,
        fillOpacity: isDimmed ? 0.35 : isSelected ? 0.96 : 0.88,
      },
      geometry: { type: 'Polygon', coordinates: [ring] },
    });

    const center = project(toWorldX(p.x + p.w / 2), toWorldZ(p.y + p.h / 2));
    labelFeatures.push({
      type: 'Feature',
      properties: {
        label: String(p.plotNumber),
        isSelected,
        isDimmed,
      },
      geometry: { type: 'Point', coordinates: center },
    });
  }

  return {
    basePolygons: { type: 'FeatureCollection', features: baseFeatures },
    plots: { type: 'FeatureCollection', features: plotFeatures },
    labels: { type: 'FeatureCollection', features: labelFeatures },
    bounds: [
      [minLng, minLat],
      [maxLng, maxLat],
    ],
  };
}

/**
 * Returns the 4 [TL, TR, BR, BL] LngLat corners for a custom uploaded 2D plan image
 * draped directly on the satellite map using the project's live anchor, rotation, and scale.
 */
export function buildPlanImageQuad(
  transform: GeoTransform,
  aspectRatio = 1.25
): [[number, number], [number, number], [number, number], [number, number]] {
  const project = createLocalToLngLat(transform);
  const safeAspect = Number.isFinite(aspectRatio) && aspectRatio > 0.1 ? aspectRatio : 1.25;
  const baseWidthWorld = 110;
  const halfW = baseWidthWorld / 2;
  const halfH = baseWidthWorld / safeAspect / 2;
  return [
    project(-halfW, -halfH), // top-left
    project(halfW, -halfH), // top-right
    project(halfW, halfH), // bottom-right
    project(-halfW, halfH), // bottom-left
  ];
}
