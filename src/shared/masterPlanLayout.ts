import type { MasterPlanBlockLayout } from './types.ts';

export interface PlotRect {
  plotNumber: number;
  x: number;
  y: number;
  w: number;
  h: number;
  zone: string;
  roadWidthMtr: number;
  isStarred: boolean;
}

export interface RoadSegment {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  orientation: 'h' | 'v';
  dashed?: boolean;
}

export interface AmenityPolygon {
  id: string;
  label: string;
  short: string;
  points: [number, number][];
  labelPos: [number, number];
  kind: 'clubhouse-park' | 'kids-play' | 'sports-courts' | 'bench-garden' | 'north-lawn';
}

export interface Point2D {
  x: number;
  y: number;
}

export interface MasterPlanHighwayGeom {
  /** 4-lane Dhandhuka–Fedra State Highway centerline (bottom-left -> mid-right) */
  stateHighwayStart: Point2D;
  stateHighwayEnd: Point2D;
  stateHighwayWidth: number;
  /** Adjoining Village Road towards Vakhatpur (polyline along NW edge) */
  villageRoadPoints: Point2D[];
  villageRoadWidth: number;
  /** Exact site perimeter polygon inside the two highways (excludes exterior notches) */
  siteBoundaryPoints: Point2D[];
  /** Main entry point where 12 MTR spine road meets the State Highway */
  entryGateCenter: Point2D;
  /** Highway angle in radians (dy/dx) for rotating signs, gate, and angled geometry */
  highwayAngleRad: number;
}

export interface AmenityFeatureRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

/**
 * Generates rectangular coordinates for a vertical column of sequential plots.
 * If startNum <= endNum, goes ascending top->bottom.
 * If startNum > endNum, goes descending top->bottom.
 */
function buildCol(
  startNum: number,
  endNum: number,
  x: number,
  yStart: number,
  w: number,
  totalHeight: number,
  zone: string,
  roadWidthMtr: number,
  opts?: {
    firstScale?: number;
    lastScale?: number;
    starred?: 'ends' | 'all' | 'first' | 'last' | 'none' | number[];
    gap?: number;
  }
): PlotRect[] {
  const step = startNum <= endNum ? 1 : -1;
  const count = Math.abs(endNum - startNum) + 1;
  const firstScale = opts?.firstScale ?? 1;
  const lastScale = opts?.lastScale ?? 1;
  const gap = opts?.gap ?? 0.8;
  const starred = opts?.starred ?? 'ends';

  // Normalize weights so the column spans EXACTLY [yStart, yStart + totalHeight]
  const weights: number[] = [];
  let sumW = 0;
  for (let i = 0; i < count; i++) {
    const wt = i === 0 ? firstScale : i === count - 1 ? lastScale : 1;
    weights.push(wt);
    sumW += wt;
  }

  const rects: PlotRect[] = [];
  let curY = yStart;
  for (let i = 0; i < count; i++) {
    const plotNumber = startNum + i * step;
    const isFirst = i === 0;
    const isLast = i === count - 1;
    const slotH = (weights[i] / sumW) * totalHeight;

    let isStarred = false;
    if (starred === 'all') isStarred = true;
    else if (starred === 'ends') isStarred = isFirst || isLast;
    else if (starred === 'first') isStarred = isFirst;
    else if (starred === 'last') isStarred = isLast;
    else if (Array.isArray(starred)) isStarred = starred.includes(plotNumber);

    rects.push({
      plotNumber,
      x,
      y: curY,
      w,
      h: Math.max(2, slotH - gap),
      zone,
      roadWidthMtr,
      isStarred,
    });
    curY += slotH;
  }
  return rects;
}

/**
 * ViewBox proportioned to comfortably hold the full diagonal State Highway,
 * adjoining Village Road towards Vakhatpur, all 852 plots, and the East Club House park.
 */
export const MASTER_PLAN_VIEWBOX = { width: 1320, height: 1140 };

// =========================================================================
// UNIFIED ARCHITECTURAL COLUMN & BAND CONSTANTS (matches Brochure Page 4)
// =========================================================================
const PW = 34; // Standard plot column width
const BG = 1.2; // Back-to-back plot divider
const R75 = 18; // 7.5 MTR internal road width
const R9 = 22; // 9 MTR internal road width
const R12 = 28; // 12 MTR spine / main horizontal road width

const PAIR_W = PW * 2 + BG; // 69.2
const STEP = PAIR_W + R75; // 87.2

// Central continuous 12 MTR North–South spine boulevard (becomes ENTRY in Band 5)
const SPINE_X = 760;
const SPINE_R = SPINE_X + R12; // 788

// Left-of-spine pairs indexed right -> left (exact blueprint vertical alignment!)
const P1_X = SPINE_X - PAIR_W; // 690.8 .. 760.0
const P2_X = P1_X - STEP; // 603.6 .. 672.8
const P3_X = P2_X - STEP; // 516.4 .. 585.6
const P4_X = P3_X - STEP; // 429.2 .. 498.4
const P5_X = P4_X - STEP; // 342.0 .. 411.2
const P6_X = P5_X - STEP; // 254.8 .. 324.0
const HALF7_X = P6_X - R75 - PW; // 202.8 .. 236.8 (531..522)

// Right-of-spine columns (East Boulevard & East Wing Cluster)
const E0L_X = SPINE_R; // 788.0 .. 826.0 (w=38: 731..789, 844..852)
const E0L_W = 38;
const E0R_X = E0L_X + E0L_W + BG; // 827.2 .. 861.2 (w=34: 795..790, 843..836)
const E1L_X = E0R_X + PW + R75; // 879.2 .. 913.2 (796..801, 830..835)
const E1R_X = E1L_X + PW + BG; // 914.4 .. 948.4 (807..802)
const E2L_X = E1R_X + PW + R75; // 966.4 .. 1000.4 (808..813)
const E2R_X = E2L_X + PW + BG; // 1001.6 .. 1035.6 (819..814)
const E3L_X = E2R_X + PW + R75; // 1053.6 .. 1087.6 (820..825)

// Band Y extents
const B1_Y = 40;
const B1_H = 158; // 13 rows -> ends 198
const HROAD_1_Y = B1_Y + B1_H; // 198 .. 220 (9 MTR)
const B2_Y = HROAD_1_Y + R9; // 220
const B2_H = 158; // 13 rows -> ends 378
const HROAD_2_Y = B2_Y + B2_H; // 378 .. 406 (12 MTR)
const B3_Y = HROAD_2_Y + R12; // 406
const B3_H = 242; // 19 rows -> ends 648
const HROAD_3_Y = B3_Y + B3_H; // 648 .. 668 (Band 3/4 divider road, 20px)
const B4_Y = HROAD_3_Y + 20; // 668
const B4_H = 166; // 22 rows -> ends 834
const HROAD_4_Y = B4_Y + B4_H; // 834 .. 856 (9 MTR)
const B5_Y = HROAD_4_Y + R9; // 856

/** Linear diagonal North edge of the 4-lane Dhandhuka–Fedra State Highway */
export function stateHighwayNorthY(x: number): number {
  const x0 = P5_X; // 342 (left edge of plot 477)
  const y0 = 1104;
  const x1 = E3L_X + PW; // 1087.6 (right edge of plot 826)
  const y1 = 928;
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

const HW_SLOPE = (928 - 1104) / (E3L_X + PW - P5_X);
const HW_ANGLE_RAD = Math.atan(HW_SLOPE);

/** Diagonal Highway & Village Road Geometry shared by 2D SVG and 3D Three.js */
export const MASTER_PLAN_HIGHWAYS: MasterPlanHighwayGeom = {
  stateHighwayStart: { x: 230, y: stateHighwayNorthY(230) + 28 },
  stateHighwayEnd: { x: 1320, y: stateHighwayNorthY(1320) + 28 },
  stateHighwayWidth: 52,
  villageRoadPoints: [
    { x: 24, y: 690 },
    { x: 170, y: 406 },
    { x: 506, y: 22 },
  ],
  villageRoadWidth: 28,
  siteBoundaryPoints: [
    { x: 516, y: 28 },
    { x: 834, y: 28 },
    { x: 834, y: 742 },
    { x: 1278, y: 742 },
    { x: 1278, y: stateHighwayNorthY(1278) - 2 },
    { x: 320, y: stateHighwayNorthY(320) - 2 },
    { x: 320, y: 668 },
    { x: 58, y: 668 },
    { x: 184, y: 406 },
    { x: 516, y: 28 },
  ],
  entryGateCenter: {
    x: SPINE_X + R12 / 2,
    y: stateHighwayNorthY(SPINE_X + R12 / 2) - 4,
  },
  highwayAngleRad: HW_ANGLE_RAD,
};

/** Exact Internal Road Network — strictly sits inside the lanes between plot blocks */
export const MASTER_PLAN_ROADS: RoadSegment[] = [
  // ---- Horizontal Roads ----
  // Band 1 / Band 2 divider (9 MTR)
  { x: 416, y: HROAD_1_Y, w: SPINE_X - 416, h: R9, label: '9 MTR', orientation: 'h', dashed: true },
  // Band 2 / Band 3 divider (12 MTR)
  { x: 192, y: HROAD_2_Y, w: SPINE_X - 192, h: R12, label: '12 MTR', orientation: 'h', dashed: true },
  // Band 3 / Band 4 divider (dashed road)
  { x: 324, y: HROAD_3_Y, w: SPINE_X - 324, h: 20, label: '9 MTR', orientation: 'h', dashed: true },
  // Band 4 / Band 5 West divider (9 MTR)
  { x: 320, y: HROAD_4_Y, w: SPINE_X - 320, h: R9, label: '9 MTR', orientation: 'h', dashed: true },
  // Band 4 / Band 5 East divider (9 MTR)
  { x: SPINE_R, y: HROAD_4_Y, w: E3L_X + PW - SPINE_R + 4, h: R9, label: '9 MTR', orientation: 'h', dashed: true },

  // ---- Continuous North–South 12 MTR Spine Road & South ENTRY ----
  { x: SPINE_X, y: B1_Y, w: R12, h: HROAD_4_Y + R9 - B1_Y, label: '12 MTR', orientation: 'v', dashed: true },
  {
    x: SPINE_X,
    y: B5_Y,
    w: R12,
    h: Math.max(80, stateHighwayNorthY(SPINE_X + R12 / 2) - B5_Y),
    label: 'ENTRY',
    orientation: 'v',
    dashed: false,
  },

  // ---- Band 1 Vertical 7.5 MTR Roads ----
  { x: P3_X - R75, y: B1_Y, w: R75, h: B1_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P2_X - R75, y: B1_Y, w: R75, h: B1_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P1_X - R75, y: B1_Y, w: R75, h: B1_H, label: '7.5 MTR', orientation: 'v', dashed: true },

  // ---- Band 2 Vertical 7.5 MTR Roads ----
  { x: P5_X - R75, y: B2_Y, w: R75, h: B2_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P4_X - R75, y: B2_Y, w: R75, h: B2_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P3_X - R75, y: B2_Y, w: R75, h: B2_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P2_X - R75, y: B2_Y, w: R75, h: B2_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P1_X - R75, y: B2_Y, w: R75, h: B2_H, label: '7.5 MTR', orientation: 'v', dashed: true },

  // ---- Band 3 Vertical 7.5 MTR Roads ----
  { x: P6_X - R75, y: B3_Y, w: R75, h: B3_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P5_X - R75, y: B3_Y, w: R75, h: B3_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P4_X - R75, y: B3_Y, w: R75, h: B3_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P3_X - R75, y: B3_Y, w: R75, h: B3_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P2_X - R75, y: B3_Y, w: R75, h: B3_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P1_X - R75, y: B3_Y, w: R75, h: B3_H, label: '7.5 MTR', orientation: 'v', dashed: true },

  // ---- Band 4 Vertical 7.5 MTR Roads (including outer west road left of 439..460) ----
  { x: P5_X - R75, y: B4_Y, w: R75, h: B4_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P4_X - R75, y: B4_Y, w: R75, h: B4_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P3_X - R75, y: B4_Y, w: R75, h: B4_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P2_X - R75, y: B4_Y, w: R75, h: B4_H, label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: P1_X - R75, y: B4_Y, w: R75, h: B4_H, label: '7.5 MTR', orientation: 'v', dashed: true },

  // ---- Band 4 East Wing Vertical 7.5 MTR Roads ----
  { x: E1L_X - R75, y: 742, w: R75, h: B4_H - (742 - B4_Y), label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: E2L_X - R75, y: 742, w: R75, h: B4_H - (742 - B4_Y), label: '7.5 MTR', orientation: 'v', dashed: true },
  { x: E3L_X - R75, y: 742, w: R75, h: B4_H - (742 - B4_Y), label: '7.5 MTR', orientation: 'v', dashed: true },

  // ---- Band 5 Vertical Roads (outer west is 9 MTR; interior lanes are 7.5 MTR) ----
  {
    x: P5_X - R9,
    y: B5_Y,
    w: R9,
    h: Math.round(stateHighwayNorthY(P5_X - R9 / 2) - B5_Y),
    label: '9 MTR',
    orientation: 'v',
    dashed: true,
  },
  {
    x: P4_X - R75,
    y: B5_Y,
    w: R75,
    h: Math.round(stateHighwayNorthY(P4_X - R75 / 2) - B5_Y),
    label: '7.5 MTR',
    orientation: 'v',
    dashed: true,
  },
  {
    x: P3_X - R75,
    y: B5_Y,
    w: R75,
    h: Math.round(stateHighwayNorthY(P3_X - R75 / 2) - B5_Y),
    label: '7.5 MTR',
    orientation: 'v',
    dashed: true,
  },
  {
    x: P2_X - R75,
    y: B5_Y,
    w: R75,
    h: Math.round(stateHighwayNorthY(P2_X - R75 / 2) - B5_Y),
    label: '7.5 MTR',
    orientation: 'v',
    dashed: true,
  },
  {
    x: P1_X - R75,
    y: B5_Y,
    w: R75,
    h: Math.round(stateHighwayNorthY(P1_X - R75 / 2) - B5_Y),
    label: '7.5 MTR',
    orientation: 'v',
    dashed: true,
  },
  // East Band 5 Vertical 7.5 MTR road (between 843/836 and 830/835)
  {
    x: E1L_X - R75,
    y: B5_Y,
    w: R75,
    h: Math.round(stateHighwayNorthY(E1L_X - R75 / 2) - B5_Y),
    label: '7.5 MTR',
    orientation: 'v',
    dashed: true,
  },
];

/** Exact Green Landscaped Amenity Zones matching Brochure Page 4 */
export const MASTER_PLAN_AMENITIES: AmenityPolygon[] = [
  {
    id: 'east-clubhouse-park',
    label: 'CLUB HOUSE & GARDEN',
    short: 'Club House',
    kind: 'clubhouse-park',
    points: [
      [1092, 742],
      [1276, 742],
      [1276, Math.round(stateHighwayNorthY(1276) - 6)],
      [1092, Math.round(stateHighwayNorthY(1092) - 6)],
    ],
    labelPos: [1184, 770],
  },
  {
    id: 'west-kids-play',
    label: 'KIDS PLAY AREA',
    short: 'Kids Play',
    kind: 'kids-play',
    points: [
      [196, 406],
      [196, 666],
      [62, 666],
    ],
    labelPos: [148, 636],
  },
  {
    id: 'upper-west-sports',
    label: 'SPORTS COURTS',
    short: 'Sports',
    kind: 'sports-courts',
    points: [
      [338, 220],
      [338, 308],
      [285, 308],
      [285, 378],
      [204, 378],
      [282, 276],
    ],
    labelPos: [308, 248],
  },
  {
    id: 'band3-bench-garden',
    label: 'GARDEN',
    short: 'Garden',
    kind: 'bench-garden',
    points: [
      [P5_X, B3_Y + 114],
      [P5_X + PW, B3_Y + 114],
      [P5_X + PW, B3_Y + B3_H],
      [P5_X, B3_Y + B3_H],
    ],
    labelPos: [P5_X + PW / 2, B3_Y + 178],
  },
  {
    id: 'north-lawn-upper',
    label: 'GREEN LAWN',
    short: 'Lawn',
    kind: 'north-lawn',
    points: [
      [547, 40],
      [547, 138],
      [444, 138],
    ],
    labelPos: [516, 114],
  },
  {
    id: 'north-lawn-west',
    label: 'GREEN LAWN',
    short: 'Lawn',
    kind: 'north-lawn',
    points: [
      [459, 144],
      [459, 196],
      [402, 196],
    ],
    labelPos: [440, 178],
  },
];

/** Exact Sub-feature Coordinates for both 2D SVG & 3D Three.js models */
export const MASTER_PLAN_FEATURES: {
  clubhouse: AmenityFeatureRect;
  pool: AmenityFeatureRect;
  fountainCenter: Point2D;
  fountainRadius: number;
  kidsPlayground: AmenityFeatureRect;
  footballPitch: AmenityFeatureRect;
  tennisCourt: AmenityFeatureRect;
  benchGarden: AmenityFeatureRect;
} = {
  clubhouse: { id: 'clubhouse', x: 1108, y: 760, w: 34, h: 48, label: 'CLUB HOUSE' },
  pool: { id: 'pool', x: 1108, y: 816, w: 34, h: 28, label: 'POOL' },
  fountainCenter: { x: 1206, y: 818 },
  fountainRadius: 34,
  kidsPlayground: { id: 'kids-pad', x: 132, y: 544, w: 54, h: 64, label: 'PLAY' },
  footballPitch: { id: 'football', x: 282, y: 274, w: 46, h: 26, label: 'TURF' },
  tennisCourt: { id: 'tennis', x: 238, y: 326, w: 42, h: 36, label: 'COURT' },
  benchGarden: {
    id: 'benches',
    x: P5_X + 2,
    y: B3_Y + 118,
    w: PW - 4,
    h: B3_H - 120,
    label: 'GARDEN',
  },
};

export const MASTER_PLAN_LANDMARKS = [
  {
    x: 114,
    y: 500,
    text: '<<< TOWARDS DHANDHUKA–FEDRA HIGHWAY',
    angle: -62,
    color: '#FFFFFF',
  },
  {
    x: 340,
    y: 204,
    text: 'VILLAGE ROAD · TOWARDS VAKHATPUR >>>',
    angle: -49,
    color: '#FFFFFF',
  },
  {
    x: 615,
    y: Math.round(stateHighwayNorthY(615) + 32),
    text: '<<< TOWARDS DHANDHUKA',
    angle: (HW_ANGLE_RAD * 180) / Math.PI,
    color: '#FFFFFF',
  },
  {
    x: 1030,
    y: Math.round(stateHighwayNorthY(1030) + 32),
    text: 'STATE HIGHWAY · TOWARDS FEDRA >>>',
    angle: (HW_ANGLE_RAD * 180) / Math.PI,
    color: '#FFFFFF',
  },
];

export function buildMasterPlanLayout(): {
  plots: PlotRect[];
  byNumber: Record<number, PlotRect>;
  blocks: MasterPlanBlockLayout[];
} {
  const plots: PlotRect[] = [];

  // =========================================================
  // BAND 1: NORTH SECTOR (y: 40 -> 198, 85 plots)
  // =========================================================
  // Col 584..581 (4 plots, ALL *)
  plots.push(
    ...buildCol(584, 581, P4_X + PW + BG, B1_Y + 104, PW, B1_H - 104, 'North West', 7.5, {
      starred: 'all',
    })
  );
  // Pair 585..588 (4 plots, bottom aligned with 615) | 626..615 (12 plots)
  plots.push(
    ...buildCol(585, 588, P3_X, B1_Y + 104, PW, B1_H - 104, 'North West', 7.5, {
      starred: [585, 588],
    })
  );
  plots.push(
    ...buildCol(626, 615, P3_X + PW + BG, B1_Y, PW, B1_H, 'North West', 7.5, {
      firstScale: 1.45,
      lastScale: 1.25,
      starred: [626, 625, 624, 623, 622, 621, 620, 619, 615],
    })
  );
  // Pair 627..639 | 678..666 (13 each)
  plots.push(
    ...buildCol(627, 639, P2_X, B1_Y, PW, B1_H, 'North Central', 7.5, {
      firstScale: 1.15,
      lastScale: 1.25,
      starred: [639],
    })
  );
  plots.push(
    ...buildCol(678, 666, P2_X + PW + BG, B1_Y, PW, B1_H, 'North Central', 7.5, {
      firstScale: 1.15,
      lastScale: 1.25,
      starred: [666],
    })
  );
  // Pair 679..691 | 730..718 (13 each)
  plots.push(
    ...buildCol(679, 691, P1_X, B1_Y, PW, B1_H, 'North East', 7.5, {
      firstScale: 1.15,
      lastScale: 1.25,
      starred: [691],
    })
  );
  plots.push(
    ...buildCol(730, 718, P1_X + PW + BG, B1_Y, PW, B1_H, 'North East', 12, {
      firstScale: 1.15,
      lastScale: 1.25,
      starred: [730, 729, 728, 727, 726, 725, 724, 723, 722, 721, 720, 719, 718],
    })
  );
  // East Outer Col 731..743 (13 plots, ALL *)
  plots.push(
    ...buildCol(731, 743, E0L_X, B1_Y, E0L_W, B1_H, 'East Boulevard', 12, {
      firstScale: 1.15,
      lastScale: 1.25,
      starred: 'all',
    })
  );

  // =========================================================
  // BAND 2: UPPER-MID SECTOR (y: 220 -> 378, 140 plots)
  // =========================================================
  const b2MiniH = 66;
  const b2MiniY = B2_Y + B2_H - b2MiniH;
  // Far left col 536..532 (5 plots, ALL *)
  plots.push(
    ...buildCol(536, 532, P6_X + PW + BG, b2MiniY, PW, b2MiniH, 'Upper West', 7.5, {
      starred: 'all',
    })
  );
  // Back-to-back pair: 537..541 (lower 5) | 554..542 (13 full height)
  plots.push(
    ...buildCol(537, 541, P5_X, b2MiniY, PW, b2MiniH, 'Upper West', 7.5, {
      starred: [537, 541],
    })
  );
  plots.push(
    ...buildCol(554, 542, P5_X + PW + BG, B2_Y, PW, B2_H, 'Upper West', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: [554, 553, 552, 551, 550, 549, 548, 547, 542],
    })
  );
  // Pair 555..567 | 580..568
  plots.push(
    ...buildCol(555, 567, P4_X, B2_Y, PW, B2_H, 'Upper Central', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: 'ends',
    })
  );
  plots.push(
    ...buildCol(580, 568, P4_X + PW + BG, B2_Y, PW, B2_H, 'Upper Central', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: 'ends',
    })
  );
  // Pair 589..601 | 614..602
  plots.push(
    ...buildCol(589, 601, P3_X, B2_Y, PW, B2_H, 'Upper Central', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: 'ends',
    })
  );
  plots.push(
    ...buildCol(614, 602, P3_X + PW + BG, B2_Y, PW, B2_H, 'Upper Central', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: 'ends',
    })
  );
  // Pair 640..652 | 665..653
  plots.push(
    ...buildCol(640, 652, P2_X, B2_Y, PW, B2_H, 'Upper East', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: 'ends',
    })
  );
  plots.push(
    ...buildCol(665, 653, P2_X + PW + BG, B2_Y, PW, B2_H, 'Upper East', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: 'ends',
    })
  );
  // Pair 692..704 | 717..705 (facing 12M spine -> all *)
  plots.push(
    ...buildCol(692, 704, P1_X, B2_Y, PW, B2_H, 'Upper East', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: 'ends',
    })
  );
  plots.push(
    ...buildCol(717, 705, P1_X + PW + BG, B2_Y, PW, B2_H, 'Upper East', 12, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: 'all',
    })
  );
  // East Outer Col 744..756 (ALL *)
  plots.push(
    ...buildCol(744, 756, E0L_X, B2_Y, E0L_W, B2_H, 'East Boulevard', 12, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: 'all',
    })
  );

  // =========================================================
  // BAND 3: CENTRAL SPINE SECTOR (y: 406 -> 648, 225 plots)
  // =========================================================
  // Far left strip 531..522 (10 plots, ALL *, facing Kids Play Area)
  plots.push(
    ...buildCol(531, 522, HALF7_X, B3_Y, PW, 134, 'Central West', 7.5, {
      firstScale: 1.35,
      lastScale: 1.4,
      starred: 'all',
    })
  );
  // Pair 513..521 (9) | 512..505 (8) (slightly taller corner plots 521 & 505)
  plots.push(
    ...buildCol(513, 521, P6_X, B3_Y, PW, 130, 'Central West', 7.5, {
      firstScale: 1.2,
      lastScale: 1.5,
      starred: [513],
    })
  );
  plots.push(
    ...buildCol(512, 505, P6_X + PW + BG, B3_Y, PW, 122, 'Central West', 7.5, {
      firstScale: 1.2,
      lastScale: 1.75,
      starred: [512],
    })
  );
  // Special Parkside Pair: 497..503 (7) + 504* (1) above Bench Garden | 496..478 (19 full height!)
  plots.push(
    ...buildCol(497, 504, P5_X, B3_Y, PW, 110, 'Central Parkside', 7.5, {
      firstScale: 1.2,
      lastScale: 1.85,
      starred: [497, 504],
    })
  );
  plots.push(
    ...buildCol(496, 478, P5_X + PW + BG, B3_Y, PW, B3_H, 'Central Parkside', 7.5, {
      firstScale: 1.2,
      lastScale: 1.35,
      starred: [496, 487, 486, 485, 484, 483, 482, 481, 480, 479, 478],
    })
  );
  // Pair 346..364 | 345..327 (19 rows each)
  plots.push(
    ...buildCol(346, 364, P4_X, B3_Y, PW, B3_H, 'Central Block D', 7.5, {
      firstScale: 1.25,
      lastScale: 1.25,
      starred: 'ends',
    })
  );
  plots.push(
    ...buildCol(345, 327, P4_X + PW + BG, B3_Y, PW, B3_H, 'Central Block D', 7.5, {
      firstScale: 1.25,
      lastScale: 1.25,
      starred: 'ends',
    })
  );
  // Pair 240..258 | 239..221 (19 rows each)
  plots.push(
    ...buildCol(240, 258, P3_X, B3_Y, PW, B3_H, 'Central Block C', 7.5, {
      firstScale: 1.25,
      lastScale: 1.25,
      starred: 'ends',
    })
  );
  plots.push(
    ...buildCol(239, 221, P3_X + PW + BG, B3_Y, PW, B3_H, 'Central Block C', 7.5, {
      firstScale: 1.25,
      lastScale: 1.25,
      starred: 'ends',
    })
  );
  // Pair 140..158 | 139..121 (19 rows each)
  plots.push(
    ...buildCol(140, 158, P2_X, B3_Y, PW, B3_H, 'Central Block B', 7.5, {
      firstScale: 1.25,
      lastScale: 1.25,
      starred: 'ends',
    })
  );
  plots.push(
    ...buildCol(139, 121, P2_X + PW + BG, B3_Y, PW, B3_H, 'Central Block B', 7.5, {
      firstScale: 1.25,
      lastScale: 1.25,
      starred: 'ends',
    })
  );
  // Pair 46..64 | 45..27 (19 rows each; 45..27 face 12M spine -> all *)
  plots.push(
    ...buildCol(46, 64, P1_X, B3_Y, PW, B3_H, 'Central Block A', 7.5, {
      firstScale: 1.25,
      lastScale: 1.25,
      starred: 'ends',
    })
  );
  plots.push(
    ...buildCol(45, 27, P1_X + PW + BG, B3_Y, PW, B3_H, 'Central Block A', 12, {
      firstScale: 1.25,
      lastScale: 1.25,
      starred: 'all',
    })
  );
  // East Outer Col 757..775 (19 plots, ALL *)
  plots.push(
    ...buildCol(757, 775, E0L_X, B3_Y, E0L_W, B3_H, 'East Boulevard', 12, {
      firstScale: 1.25,
      lastScale: 1.25,
      starred: 'all',
    })
  );

  // =========================================================
  // BAND 4: LOWER-MID SECTOR (y: 668 -> 834, 270 plots)
  // EXACT brochure pairings!
  // =========================================================
  const b4Opts = { firstScale: 1.35, lastScale: 1.35, starred: 'ends' as const, gap: 0.65 };
  // Pair 1: 439..460 | 438..417
  plots.push(...buildCol(439, 460, P5_X, B4_Y, PW, B4_H, 'Lower Block E', 7.5, b4Opts));
  plots.push(...buildCol(438, 417, P5_X + PW + BG, B4_Y, PW, B4_H, 'Lower Block E', 7.5, b4Opts));
  // Pair 2: 365..386 | 326..305
  plots.push(...buildCol(365, 386, P4_X, B4_Y, PW, B4_H, 'Lower Block D', 7.5, b4Opts));
  plots.push(...buildCol(326, 305, P4_X + PW + BG, B4_Y, PW, B4_H, 'Lower Block D', 7.5, b4Opts));
  // Pair 3: 259..280 | 220..199
  plots.push(...buildCol(259, 280, P3_X, B4_Y, PW, B4_H, 'Lower Block C', 7.5, b4Opts));
  plots.push(...buildCol(220, 199, P3_X + PW + BG, B4_Y, PW, B4_H, 'Lower Block C', 7.5, b4Opts));
  // Pair 4: 159..180 | 120..99
  plots.push(...buildCol(159, 180, P2_X, B4_Y, PW, B4_H, 'Lower Block B', 7.5, b4Opts));
  plots.push(...buildCol(120, 99, P2_X + PW + BG, B4_Y, PW, B4_H, 'Lower Block B', 7.5, b4Opts));
  // Pair 5: 65..86 | 26..5 (26..5 face 12M spine -> all *)
  plots.push(...buildCol(65, 86, P1_X, B4_Y, PW, B4_H, 'Lower Block A', 7.5, b4Opts));
  plots.push(
    ...buildCol(26, 5, P1_X + PW + BG, B4_Y, PW, B4_H, 'Lower Block A', 12, {
      firstScale: 1.35,
      lastScale: 1.35,
      starred: 'all',
      gap: 0.65,
    })
  );

  // East Wing (right of 12M spine, north of East 9M road)
  plots.push(
    ...buildCol(776, 789, E0L_X, B4_Y, E0L_W, B4_H, 'East Wing', 12, {
      firstScale: 1.25,
      lastScale: 1.3,
      starred: 'all',
    })
  );
  // Mini-pairs aligned flush with bottom of 776..789 (y = 834)
  const ewH = 92;
  const ewY = B4_Y + B4_H - ewH; // 742
  plots.push(
    ...buildCol(795, 790, E0R_X, ewY, PW, ewH, 'East Cluster', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: [790],
    })
  );
  plots.push(
    ...buildCol(796, 801, E1L_X, ewY, PW, ewH, 'East Cluster', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: [801],
    })
  );
  plots.push(
    ...buildCol(807, 802, E1R_X, ewY, PW, ewH, 'East Cluster', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: [802],
    })
  );
  plots.push(
    ...buildCol(808, 813, E2L_X, ewY, PW, ewH, 'East Cluster', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: [813],
    })
  );
  plots.push(
    ...buildCol(819, 814, E2R_X, ewY, PW, ewH, 'East Cluster', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: [814],
    })
  );
  plots.push(
    ...buildCol(820, 825, E3L_X, ewY, PW, ewH, 'East Cluster', 7.5, {
      firstScale: 1.2,
      lastScale: 1.2,
      starred: 'all',
    })
  );

  // =========================================================
  // BAND 5: SOUTH / HIGHWAY ENTRY (y: 856 -> diagonal State Highway, 132 plots)
  // EXACT brochure pairings!
  // =========================================================
  const b5HeightAt = (xCenter: number, pad = 2) =>
    Math.max(46, Math.round(stateHighwayNorthY(xCenter) - B5_Y - pad));

  // Pair 1: 461..477 (17) | 416..401 (16)
  plots.push(
    ...buildCol(461, 477, P5_X, B5_Y, PW, b5HeightAt(P5_X + PW / 2), 'South Highway', 9, {
      firstScale: 1.35,
      lastScale: 3.1,
      starred: 'ends',
      gap: 0.7,
    })
  );
  plots.push(
    ...buildCol(416, 401, P5_X + PW + BG, B5_Y, PW, b5HeightAt(P5_X + PW * 1.5), 'South Highway', 9, {
      firstScale: 1.35,
      lastScale: 2.9,
      starred: 'ends',
      gap: 0.7,
    })
  );
  // Pair 2: 387..400 (14) | 304..292 (13)
  plots.push(
    ...buildCol(387, 400, P4_X, B5_Y, PW, b5HeightAt(P4_X + PW / 2), 'South Highway', 9, {
      firstScale: 1.35,
      lastScale: 3.0,
      starred: 'ends',
      gap: 0.7,
    })
  );
  plots.push(
    ...buildCol(304, 292, P4_X + PW + BG, B5_Y, PW, b5HeightAt(P4_X + PW * 1.5), 'South Highway', 9, {
      firstScale: 1.35,
      lastScale: 2.9,
      starred: 'ends',
      gap: 0.7,
    })
  );
  // Pair 3: 281..291 (11) | 198..189 (10)
  plots.push(
    ...buildCol(281, 291, P3_X, B5_Y, PW, b5HeightAt(P3_X + PW / 2), 'South Highway', 9, {
      firstScale: 1.35,
      lastScale: 3.0,
      starred: 'ends',
      gap: 0.7,
    })
  );
  plots.push(
    ...buildCol(198, 189, P3_X + PW + BG, B5_Y, PW, b5HeightAt(P3_X + PW * 1.5), 'South Highway', 9, {
      firstScale: 1.35,
      lastScale: 2.9,
      starred: 'ends',
      gap: 0.7,
    })
  );
  // Pair 4: 181..188 (8) | 98..92 (7)
  plots.push(
    ...buildCol(181, 188, P2_X, B5_Y, PW, b5HeightAt(P2_X + PW / 2), 'South Highway', 9, {
      firstScale: 1.35,
      lastScale: 3.0,
      starred: 'ends',
      gap: 0.7,
    })
  );
  plots.push(
    ...buildCol(98, 92, P2_X + PW + BG, B5_Y, PW, b5HeightAt(P2_X + PW * 1.5), 'South Highway', 9, {
      firstScale: 1.35,
      lastScale: 2.9,
      starred: 'ends',
      gap: 0.7,
    })
  );
  // Pair 5 (west side of ENTRY): 87..91 (5) | 4..1 (4, ALL *)
  plots.push(
    ...buildCol(87, 91, P1_X, B5_Y, PW, b5HeightAt(P1_X + PW / 2), 'Main Entry', 9, {
      firstScale: 1.35,
      lastScale: 3.1,
      starred: 'ends',
      gap: 0.7,
    })
  );
  plots.push(
    ...buildCol(4, 1, P1_X + PW + BG, B5_Y, PW, b5HeightAt(P1_X + PW * 1.5), 'Main Entry', 12, {
      firstScale: 1.35,
      lastScale: 3.0,
      starred: 'all',
      gap: 0.7,
    })
  );

  // ---- East of ENTRY (below East 9M road) ----
  // Left col: 844..851 (8 rows, ALL *) + tall 852*
  const h852Col = b5HeightAt(E0L_X + E0L_W / 2);
  const h852 = 50;
  plots.push(
    ...buildCol(844, 851, E0L_X, B5_Y, E0L_W, h852Col - h852, 'Highway Estate', 12, {
      firstScale: 1.35,
      starred: 'all',
      gap: 0.7,
    })
  );
  plots.push({
    plotNumber: 852,
    x: E0L_X,
    y: B5_Y + (h852Col - h852),
    w: E0L_W,
    h: h852 - 1,
    zone: 'Highway Estate',
    roadWidthMtr: 12,
    isStarred: true,
  });

  // Right col: 843..837 (7 rows, 843*) + tall 836*
  const h836Col = b5HeightAt(E0R_X + PW / 2);
  const h836 = 46;
  plots.push(
    ...buildCol(843, 837, E0R_X, B5_Y, PW, h836Col - h836, 'Highway Estate', 7.5, {
      firstScale: 1.35,
      starred: [843],
      gap: 0.7,
    })
  );
  plots.push({
    plotNumber: 836,
    x: E0R_X,
    y: B5_Y + (h836Col - h836),
    w: PW,
    h: h836 - 1,
    zone: 'Highway Estate',
    roadWidthMtr: 7.5,
    isStarred: true,
  });

  // Col east of 7.5 MTR road: 830..834 (5 rows, 830*) + tall 835*
  const h835Col = b5HeightAt(E1L_X + PW / 2);
  const h835 = 42;
  plots.push(
    ...buildCol(830, 834, E1L_X, B5_Y, PW, h835Col - h835, 'Highway Estate', 7.5, {
      firstScale: 1.35,
      starred: [830],
      gap: 0.7,
    })
  );
  plots.push({
    plotNumber: 835,
    x: E1L_X,
    y: B5_Y + (h835Col - h835),
    w: PW,
    h: h835 - 1,
    zone: 'Highway Estate',
    roadWidthMtr: 7.5,
    isStarred: true,
  });

  // 4 Signature Highway Estate Plots side-by-side (left -> right: 829, 828, 827, 826)
  // Spanning continuously from E1R_X to E3L_X + PW (no vertical road cuts between them!)
  const estStartX = E1R_X;
  const estEndX = E3L_X + PW;
  const estCount = 4;
  const estGap = 1.6;
  const estW = (estEndX - estStartX - estGap * (estCount - 1)) / estCount;
  const estateNumbers = [829, 828, 827, 826];
  estateNumbers.forEach((plotNum, idx) => {
    const px = estStartX + idx * (estW + estGap);
    const ph = b5HeightAt(px + estW / 2, 3);
    plots.push({
      plotNumber: plotNum,
      x: px,
      y: B5_Y,
      w: estW,
      h: ph,
      zone: 'Highway Estate',
      roadWidthMtr: 9,
      isStarred: true,
    });
  });

  // Build lookup and block groups
  const byNumber: Record<number, PlotRect> = {};
  const zoneMap = new Map<string, PlotRect[]>();
  for (const p of plots) {
    byNumber[p.plotNumber] = p;
    const arr = zoneMap.get(p.zone) || [];
    arr.push(p);
    zoneMap.set(p.zone, arr);
  }

  const blocks: MasterPlanBlockLayout[] = Array.from(zoneMap.entries()).map(([zone, items]) => ({
    zone,
    label: zone,
    plots: items,
  }));

  return { plots, byNumber, blocks };
}

export const MASTER_PLAN_DATA = buildMasterPlanLayout();

/** All unique zone names sorted cleanly */
export const MASTER_PLAN_ZONES: string[] = Array.from(
  new Set(MASTER_PLAN_DATA.plots.map((p) => p.zone))
).sort();
