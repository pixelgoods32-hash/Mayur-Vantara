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
  slotH: number,
  zone: string,
  roadWidthMtr: number,
  lastSlotScale = 1,
  firstSlotScale = 1
): PlotRect[] {
  const step = startNum <= endNum ? 1 : -1;
  const count = Math.abs(endNum - startNum) + 1;
  const rects: PlotRect[] = [];
  let curY = yStart;
  for (let i = 0; i < count; i++) {
    const plotNumber = startNum + i * step;
    const isFirst = i === 0;
    const isLast = i === count - 1;
    const h = slotH * (isFirst ? firstSlotScale : isLast ? lastSlotScale : 1);
    rects.push({
      plotNumber,
      x,
      y: curY,
      w,
      h: h - 0.8,
      zone,
      roadWidthMtr,
      isStarred: isFirst || isLast,
    });
    curY += h;
  }
  return rects;
}

export const MASTER_PLAN_VIEWBOX = { width: 1120, height: 1120 };

export const MASTER_PLAN_ROADS = [
  // Horizontal Spine Roads (sitting cleanly between bands)
  { x: 170, y: 199, w: 544, h: 21, label: '9 MTR ROAD', orientation: 'h' as const },
  { x: 56, y: 392, w: 658, h: 24, label: '12 MTR ROAD', orientation: 'h' as const },
  { x: 116, y: 660, w: 598, h: 16, label: '9 MTR ROAD', orientation: 'h' as const },
  { x: 170, y: 871, w: 876, h: 19, label: '9 MTR ROAD', orientation: 'h' as const },
  // Vertical Roads (North Band)
  { x: 463, y: 30, w: 16, h: 170, label: '7.5M', orientation: 'v' as const },
  { x: 554, y: 30, w: 16, h: 170, label: '7.5M', orientation: 'v' as const },
  // Vertical Roads (Upper-Mid Band)
  { x: 244, y: 224, w: 15, h: 168, label: '7.5M', orientation: 'v' as const },
  { x: 330, y: 224, w: 15, h: 168, label: '7.5M', orientation: 'v' as const },
  { x: 416, y: 224, w: 15, h: 168, label: '7.5M', orientation: 'v' as const },
  { x: 502, y: 224, w: 15, h: 168, label: '7.5M', orientation: 'v' as const },
  { x: 588, y: 224, w: 15, h: 168, label: '7.5M', orientation: 'v' as const },
  // Vertical Roads (Central Spine Band)
  { x: 104, y: 420, w: 15, h: 240, label: '7.5M', orientation: 'v' as const },
  { x: 190, y: 420, w: 15, h: 240, label: '7.5M', orientation: 'v' as const },
  { x: 277, y: 420, w: 16, h: 240, label: '7.5M', orientation: 'v' as const },
  { x: 367, y: 420, w: 16, h: 240, label: '7.5M', orientation: 'v' as const },
  { x: 457, y: 420, w: 16, h: 240, label: '7.5M', orientation: 'v' as const },
  { x: 547, y: 420, w: 17, h: 240, label: '7.5M', orientation: 'v' as const },
  // Vertical Roads (Lower-Mid Band)
  { x: 160, y: 678, w: 16, h: 192, label: '7.5M', orientation: 'v' as const },
  { x: 251, y: 678, w: 17, h: 192, label: '7.5M', orientation: 'v' as const },
  { x: 343, y: 678, w: 17, h: 192, label: '7.5M', orientation: 'v' as const },
  { x: 435, y: 678, w: 17, h: 192, label: '7.5M', orientation: 'v' as const },
  { x: 527, y: 678, w: 57, h: 192, label: '12 MTR AVE', orientation: 'v' as const },
  // Main 12 MTR North–South Boulevard & East Cluster Roads
  { x: 645, y: 30, w: 20, h: 840, label: '12 MTR BOULEVARD', orientation: 'v' as const },
  { x: 716, y: 678, w: 22, h: 192, label: '7.5M', orientation: 'v' as const },
  { x: 813, y: 740, w: 15, h: 130, label: '7.5M', orientation: 'v' as const },
  { x: 901, y: 740, w: 15, h: 130, label: '7.5M', orientation: 'v' as const },
  // Main South Entry Gate
  { x: 585, y: 892, w: 29, h: 112, label: 'ENTRY', orientation: 'v' as const },
  { x: 664, y: 892, w: 32, h: 112, label: 'GATE', orientation: 'v' as const },
];

export const MASTER_PLAN_AMENITIES = [
  { x: 62, y: 616, w: 126, h: 36, label: 'CLUB HOUSE & LAWN', short: 'Club House' },
  { x: 742, y: 682, w: 245, h: 48, label: 'CENTRAL GARDEN & KIDS PLAY ZONE', short: 'Garden' },
  { x: 60, y: 240, w: 102, h: 138, label: 'LANDSCAPED ENTRY COURT', short: 'Landscape' },
];

export const MASTER_PLAN_LANDMARKS = [
  { x: 46, y: 320, text: 'VILLAGE ROAD · VAKHATPUR >>>', angle: -56 },
  { x: 550, y: 1094, text: '<<< TOWARDS DHANDHUKA  ·  4-LANE STATE HIGHWAY  ·  TOWARDS FEDRA >>>', angle: 0 },
];

export function buildMasterPlanLayout(): {
  plots: PlotRect[];
  byNumber: Record<number, PlotRect>;
  blocks: MasterPlanBlockLayout[];
} {
  const plots: PlotRect[] = [];
  const w = 36;
  const wWide = 40;

  // =========================================================
  // BAND 1: NORTH SECTOR (y: 36 -> 210)
  // =========================================================
  const nY = 38;
  const nH = 12.2;
  // Far left angled strip (581-585, 615-626)
  plots.push(...buildCol(584, 581, 198, nY + 95, w - 4, nH, 'North Sector', 7.5, 1.3, 1.3));
  plots.push(...buildCol(585, 588, 258, nY + 95, w - 4, nH, 'North Sector', 7.5, 1.3, 1.3));
  plots.push(...buildCol(626, 615, 296, nY + 6, w - 4, nH, 'North Sector', 7.5, 1.3, 1.5));

  // Pair 627-639 | 678-666
  plots.push(...buildCol(627, 639, 326, nY + 2, w - 2, nH, 'North Sector', 7.5, 1.3, 1.2));
  plots.push(...buildCol(678, 666, 362, nY + 2, w - 2, nH, 'North Sector', 7.5, 1.3, 1.2));

  // Pair 679-691 | 730-718
  plots.push(...buildCol(679, 691, 418, nY + 2, w - 2, nH, 'North Sector', 7.5, 1.3, 1.2));
  plots.push(...buildCol(730, 718, 454, nY + 2, w - 2, nH, 'North Sector', 7.5, 1.3, 1.2));

  // East outer col 731-743 (east of 12M spine road)
  plots.push(...buildCol(731, 743, 728, nY + 2, wWide, nH, 'East Boulevard', 12, 1.3, 1.2));

  // =========================================================
  // BAND 2: UPPER-MID SECTOR (y: 236 -> 412)
  // =========================================================
  const uY = 236;
  const uH = 12.2;
  // Far left mini-pair 536-532 | 537-541
  plots.push(...buildCol(536, 532, 86, uY + 95, w - 2, uH + 1, 'Upper West', 7.5, 1.3, 1.2));
  plots.push(...buildCol(537, 541, 122, uY + 95, w - 2, uH + 1, 'Upper West', 7.5, 1.3, 1.2));

  // Pair 554-542 | 555-567
  plots.push(...buildCol(554, 542, 182, uY + 2, w - 4, uH, 'Upper West', 7.5, 1.3, 1.2));
  plots.push(...buildCol(555, 567, 210, uY + 2, w - 4, uH, 'Upper West', 7.5, 1.3, 1.2));
  // Pair 580-568 | 589-601
  plots.push(...buildCol(580, 568, 258, uY + 2, w - 4, uH, 'Upper Central', 7.5, 1.3, 1.2));
  plots.push(...buildCol(589, 601, 290, uY + 2, w - 4, uH, 'Upper Central', 7.5, 1.3, 1.2));
  // Pair 614-602 | 640-652
  plots.push(...buildCol(614, 602, 338, uY + 2, w - 4, uH, 'Upper Central', 7.5, 1.3, 1.2));
  plots.push(...buildCol(640, 652, 370, uY + 2, w - 4, uH, 'Upper Central', 7.5, 1.3, 1.2));
  // Pair 665-653 | 692-704
  plots.push(...buildCol(665, 653, 418, uY + 2, w - 4, uH, 'Upper East', 7.5, 1.3, 1.2));
  plots.push(...buildCol(692, 704, 450, uY + 2, w - 4, uH, 'Upper East', 7.5, 1.3, 1.2));
  // Col 717-705
  plots.push(...buildCol(717, 705, 502, uY + 2, w, uH, 'Upper East', 12, 1.3, 1.2));
  // East outer col 744-756
  plots.push(...buildCol(744, 756, 728, uY + 2, wWide, uH, 'East Boulevard', 12, 1.3, 1.2));

  // =========================================================
  // BAND 3: CENTRAL SPINE SECTOR (y: 444 -> 742)
  // =========================================================
  const cY = 446;
  const cH = 14.1;
  // Far left strip 531-522 (10 plots)
  plots.push(...buildCol(531, 522, 126, cY, w - 2, 17, 'Central West', 12, 1.5, 1.4));
  // Pair 513-521 (9) | 512-504 (9)
  plots.push(...buildCol(513, 521, 172, cY, w - 2, 18, 'Central West', 7.5, 1.4, 1.3));
  plots.push(...buildCol(512, 504, 206, cY, w - 2, 18, 'Central West', 7.5, 1.4, 1.3));

  // Pair 497-503 (7) | 496-477 (20)
  plots.push(...buildCol(497, 503, 258, cY, w - 2, 16, 'Central Parkside', 7.5, 1.3, 1.2));
  plots.push(...buildCol(496, 477, 294, cY, w - 2, 13.8, 'Central Parkside', 7.5, 1.9, 1.2));

  // Pair 346-364 (19) | 345-327 (19)
  plots.push(...buildCol(346, 364, 344, cY, w - 2, cH, 'Central Block D', 7.5, 1.35, 1.35));
  plots.push(...buildCol(345, 327, 378, cY, w - 2, cH, 'Central Block D', 7.5, 1.35, 1.35));

  // Pair 240-258 (19) | 239-221 (19)
  plots.push(...buildCol(240, 258, 428, cY, w - 2, cH, 'Central Block C', 7.5, 1.35, 1.35));
  plots.push(...buildCol(239, 221, 462, cY, w - 2, cH, 'Central Block C', 7.5, 1.35, 1.35));

  // Pair 140-158 (19) | 139-121 (19)
  plots.push(...buildCol(140, 158, 512, cY, w - 2, cH, 'Central Block B', 7.5, 1.35, 1.35));
  plots.push(...buildCol(139, 121, 546, cY, w - 2, cH, 'Central Block B', 7.5, 1.35, 1.35));

  // Pair 46-64 (19) | 45-27 (19)
  plots.push(...buildCol(46, 64, 598, cY, w - 2, cH, 'Central Block A', 7.5, 1.35, 1.35));
  plots.push(...buildCol(45, 27, 632, cY, w - 2, cH, 'Central Block A', 12, 1.35, 1.35));

  // Rightmost Boulevard col 757-775 (19 plots)
  plots.push(...buildCol(757, 775, 728, cY, wWide, cH, 'East Boulevard', 12, 1.35, 1.35));

  // =========================================================
  // NOTE: RE-LAYOUT CLEANLY SO X COORDINATES MATCH BROCHURE PAGE 4
  // (West -> East numeric order 439..460 on left -> 65..86 -> 26..5 on right)
  // =========================================================
  plots.length = 0;

  // Compute exact non-overlapping X columns matching Brochure Page 4 left-to-right order!
  // --- BAND 1 (NORTH): top left to right ---
  const b1Y = 30;
  const b1Slot = 12.2;
  // Far left Vakhatpur strip: 584..581 (left) | 585..588 (right)
  plots.push(...buildCol(584, 581, 354, b1Y + 94, 34, b1Slot, 'North West', 7.5, 1.4, 1.2));
  plots.push(...buildCol(585, 588, 390, b1Y + 94, 34, b1Slot, 'North West', 7.5, 1.4, 1.2));
  // 626..615 (12 plots)
  plots.push(...buildCol(626, 615, 426, b1Y + 6, 36, b1Slot, 'North West', 7.5, 1.35, 1.6));
  // Road gap -> 627..639 | 678..666
  plots.push(...buildCol(627, 639, 480, b1Y, 36, b1Slot, 'North Central', 7.5, 1.35, 1.2));
  plots.push(...buildCol(678, 666, 517, b1Y, 36, b1Slot, 'North Central', 7.5, 1.35, 1.2));
  // Road gap -> 679..691 | 730..718
  plots.push(...buildCol(679, 691, 571, b1Y, 36, b1Slot, 'North East', 7.5, 1.35, 1.2));
  plots.push(...buildCol(730, 718, 608, b1Y, 36, b1Slot, 'North East', 7.5, 1.35, 1.2));
  // 12M spine road -> 731..743
  plots.push(...buildCol(731, 743, 666, b1Y, 44, b1Slot, 'East Boulevard', 12, 1.35, 1.2));

  // --- BAND 2 (UPPER-MID): left to right ---
  const b2Y = 224;
  const b2Slot = 12.1;
  // Far left mini-block: 536..532 | 537..541
  plots.push(...buildCol(536, 532, 174, b2Y + 86, 34, b2Slot + 1.2, 'Upper West', 7.5, 1.4, 1.2));
  plots.push(...buildCol(537, 541, 209, b2Y + 86, 34, b2Slot + 1.2, 'Upper West', 7.5, 1.4, 1.2));
  // Pair 554..542 | 555..567
  plots.push(...buildCol(554, 542, 260, b2Y, 34, b2Slot, 'Upper West', 7.5, 1.3, 1.25));
  plots.push(...buildCol(555, 567, 295, b2Y, 34, b2Slot, 'Upper West', 7.5, 1.3, 1.25));
  // Pair 580..568 | 589..601
  plots.push(...buildCol(580, 568, 346, b2Y, 34, b2Slot, 'Upper Central', 7.5, 1.3, 1.25));
  plots.push(...buildCol(589, 601, 381, b2Y, 34, b2Slot, 'Upper Central', 7.5, 1.3, 1.25));
  // Pair 614..602 | 640..652
  plots.push(...buildCol(614, 602, 432, b2Y, 34, b2Slot, 'Upper Central', 7.5, 1.3, 1.25));
  plots.push(...buildCol(640, 652, 467, b2Y, 34, b2Slot, 'Upper Central', 7.5, 1.3, 1.25));
  // Pair 665..653 | 692..704
  plots.push(...buildCol(665, 653, 518, b2Y, 34, b2Slot, 'Upper East', 7.5, 1.3, 1.25));
  plots.push(...buildCol(692, 704, 553, b2Y, 34, b2Slot, 'Upper East', 7.5, 1.3, 1.25));
  // Solo 717..705
  plots.push(...buildCol(717, 705, 604, b2Y, 40, b2Slot, 'Upper East', 12, 1.3, 1.25));
  // 12M spine road -> 744..756
  plots.push(...buildCol(744, 756, 666, b2Y, 44, b2Slot, 'East Boulevard', 12, 1.3, 1.25));

  // --- BAND 3 (CENTRAL SPINE): left to right ---
  const b3Y = 420;
  const b3Slot = 12.2;
  // Far left 531..522 (10 plots)
  plots.push(...buildCol(531, 522, 62, b3Y + 12, 42, 15.6, 'Central West', 12, 1.45, 1.45));
  // Pair 513..521 (9) | 512..504 (9)
  plots.push(...buildCol(513, 521, 120, b3Y + 12, 34, 15.4, 'Central West', 7.5, 1.4, 1.3));
  plots.push(...buildCol(512, 504, 155, b3Y + 12, 34, 15.4, 'Central West', 7.5, 1.4, 1.3));
  // Pair 497..503 (7) | 496..478 (19) & 477 large corner
  plots.push(...buildCol(497, 503, 206, b3Y, 34, b3Slot, 'Central Parkside', 7.5, 1.2, 1.2));
  plots.push(...buildCol(496, 478, 241, b3Y, 34, b3Slot, 'Central Parkside', 7.5, 1.6, 1.2));
  // Plot 477 (placed at bottom of west highway corner in Band 5 too? No — only once!)

  // Pair 346..364 | 345..327
  plots.push(...buildCol(346, 364, 294, b3Y, 35, b3Slot, 'Central Block D', 7.5, 1.35, 1.35));
  plots.push(...buildCol(345, 327, 330, b3Y, 35, b3Slot, 'Central Block D', 7.5, 1.35, 1.35));
  // Pair 240..258 | 239..221
  plots.push(...buildCol(240, 258, 384, b3Y, 35, b3Slot, 'Central Block C', 7.5, 1.35, 1.35));
  plots.push(...buildCol(239, 221, 420, b3Y, 35, b3Slot, 'Central Block C', 7.5, 1.35, 1.35));
  // Pair 140..158 | 139..121
  plots.push(...buildCol(140, 158, 474, b3Y, 35, b3Slot, 'Central Block B', 7.5, 1.35, 1.35));
  plots.push(...buildCol(139, 121, 510, b3Y, 35, b3Slot, 'Central Block B', 7.5, 1.35, 1.35));
  // Pair 46..64 | 45..27
  plots.push(...buildCol(46, 64, 566, b3Y, 35, b3Slot, 'Central Block A', 7.5, 1.35, 1.35));
  plots.push(...buildCol(45, 27, 602, b3Y, 35, b3Slot, 'Central Block A', 12, 1.35, 1.35));
  // 12M spine road -> 757..775
  plots.push(...buildCol(757, 775, 666, b3Y, 44, b3Slot, 'East Boulevard', 12, 1.35, 1.35));

  // --- BAND 4 (LOWER-MID SECTOR, 22 rows): left to right ---
  const b4Y = 678;
  const b4Slot = 8.4;
  // Far left 439..460 (22 plots)
  plots.push(...buildCol(439, 460, 120, b4Y, 38, b4Slot, 'Lower Block E', 7.5, 1.4, 1.4));
  // Pair 438..417 | 365..386
  plots.push(...buildCol(438, 417, 178, b4Y, 35, b4Slot, 'Lower Block D', 7.5, 1.4, 1.4));
  plots.push(...buildCol(365, 386, 214, b4Y, 35, b4Slot, 'Lower Block D', 7.5, 1.4, 1.4));
  // Pair 326..305 | 259..280
  plots.push(...buildCol(326, 305, 270, b4Y, 35, b4Slot, 'Lower Block C', 7.5, 1.4, 1.4));
  plots.push(...buildCol(259, 280, 306, b4Y, 35, b4Slot, 'Lower Block C', 7.5, 1.4, 1.4));
  // Pair 220..199 | 159..180
  plots.push(...buildCol(220, 199, 362, b4Y, 35, b4Slot, 'Lower Block B', 7.5, 1.4, 1.4));
  plots.push(...buildCol(159, 180, 398, b4Y, 35, b4Slot, 'Lower Block B', 7.5, 1.4, 1.4));
  // Pair 120..99 | 65..86
  plots.push(...buildCol(120, 99, 454, b4Y, 35, b4Slot, 'Lower Block A', 7.5, 1.4, 1.4));
  plots.push(...buildCol(65, 86, 490, b4Y, 35, b4Slot, 'Lower Block A', 7.5, 1.4, 1.4));
  // Pair 26..5 (22 plots!) along 12M west edge
  plots.push(...buildCol(26, 5, 586, b4Y, 44, b4Slot, 'Entry East', 12, 1.4, 1.4));

  // East Wing Pocket (right of 12M road, above lower 9M road)
  plots.push(...buildCol(776, 789, 666, b4Y, 44, 12.2, 'East Wing', 12, 1.4, 1.2));
  // Mini-pairs: 795..790 | 796..801
  plots.push(...buildCol(795, 790, 742, b4Y + 62, 34, 15.5, 'East Cluster', 7.5, 1.35, 1.35));
  plots.push(...buildCol(796, 801, 777, b4Y + 62, 34, 15.5, 'East Cluster', 7.5, 1.35, 1.35));
  // 807..802 | 808..813
  plots.push(...buildCol(807, 802, 830, b4Y + 62, 34, 15.5, 'East Cluster', 7.5, 1.35, 1.35));
  plots.push(...buildCol(808, 813, 865, b4Y + 62, 34, 15.5, 'East Cluster', 7.5, 1.35, 1.35));
  // 819..814 | 820..825
  plots.push(...buildCol(819, 814, 918, b4Y + 62, 34, 15.5, 'East Cluster', 7.5, 1.35, 1.35));
  plots.push(...buildCol(820, 825, 953, b4Y + 62, 34, 15.5, 'East Cluster', 7.5, 1.35, 1.35));

  // --- BAND 5 (SOUTH / HIGHWAY ENTRY): below 9M road (y: 896+) ---
  const b5Y = 892;
  const b5Slot = 9.0;
  // Far left highway corner: 461..477 (17 plots)
  plots.push(...buildCol(461, 477, 178, b5Y, 36, b5Slot, 'South Highway', 9, 2.2, 1.35));
  // Pair 416..401 (16) | 387..400 (14)
  plots.push(...buildCol(416, 401, 215, b5Y, 35, b5Slot, 'South Highway', 9, 2.0, 1.35));
  plots.push(...buildCol(387, 400, 270, b5Y, 35, b5Slot, 'South Highway', 9, 2.0, 1.35));
  // Pair 304..292 (13) | 281..291 (11)
  plots.push(...buildCol(304, 292, 306, b5Y, 35, b5Slot, 'South Highway', 9, 2.1, 1.35));
  plots.push(...buildCol(281, 291, 362, b5Y, 35, b5Slot, 'South Highway', 9, 2.1, 1.35));
  // Pair 198..189 (10) | 181..188 (8)
  plots.push(...buildCol(198, 189, 398, b5Y, 35, b5Slot, 'South Highway', 9, 2.2, 1.35));
  plots.push(...buildCol(181, 188, 454, b5Y, 35, b5Slot, 'South Highway', 9, 2.2, 1.35));
  // Pair 98..92 (7) | 87..91 (5)
  plots.push(...buildCol(98, 92, 490, b5Y, 35, b5Slot, 'Main Entry', 9, 2.4, 1.35));
  plots.push(...buildCol(87, 91, 548, b5Y, 35, b5Slot, 'Main Entry', 9, 2.5, 1.35));
  // Right of Main Entry: 4..1 (4 plots)
  plots.push(...buildCol(4, 1, 616, b5Y, 44, 15, 'Main Entry', 9, 2.1, 1.4));

  // South-East Highway Cluster (below lower 9M road, east of 12M road)
  plots.push(...buildCol(844, 851, 700, b5Y, 36, 11.5, 'Highway Estate', 9, 1.2, 1.2));
  plots.push(...buildCol(843, 837, 737, b5Y, 36, 11.5, 'Highway Estate', 9, 1.2, 1.2));
  plots.push(...buildCol(830, 834, 796, b5Y, 36, 12.2, 'Highway Estate', 9, 1.2, 1.2));
  // Signature Highway Estate Plots (852, 836, 835, 829, 828, 827, 826)
  plots.push(
    { plotNumber: 836, x: 700, y: b5Y + 104, w: 36, h: 46, zone: 'Highway Estate', roadWidthMtr: 9, isStarred: true },
    { plotNumber: 852, x: 737, y: b5Y + 92, w: 46, h: 58, zone: 'Highway Estate', roadWidthMtr: 9, isStarred: true },
    { plotNumber: 835, x: 796, y: b5Y + 68, w: 40, h: 42, zone: 'Highway Estate', roadWidthMtr: 9, isStarred: true },
    { plotNumber: 829, x: 842, y: b5Y, w: 48, h: 98, zone: 'Highway Estate', roadWidthMtr: 9, isStarred: true },
    { plotNumber: 828, x: 894, y: b5Y, w: 46, h: 92, zone: 'Highway Estate', roadWidthMtr: 9, isStarred: true },
    { plotNumber: 827, x: 944, y: b5Y, w: 44, h: 86, zone: 'Highway Estate', roadWidthMtr: 9, isStarred: true },
    { plotNumber: 826, x: 992, y: b5Y, w: 50, h: 82, zone: 'Highway Estate', roadWidthMtr: 9, isStarred: true },
  );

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
