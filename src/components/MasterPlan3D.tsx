import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  MASTER_PLAN_AMENITIES,
  MASTER_PLAN_FEATURES,
  MASTER_PLAN_HIGHWAYS,
  MASTER_PLAN_ROADS,
  MASTER_PLAN_VIEWBOX,
  stateHighwayNorthY,
} from '../shared/masterPlanLayout.ts';
import type { PlotStatus } from '../shared/types.ts';
import type { MasterPlanApiPlot } from '../lib/api.ts';

interface MasterPlan3DProps {
  plots: MasterPlanApiPlot[];
  statusFilter: 'all' | PlotStatus;
  selectedPlotNumber: number | null;
  onSelectPlot: (plotNumber: number) => void;
  fullScreen?: boolean;
}

type CameraPresetId = 'overview' | 'top' | 'entry' | 'highway' | 'clubhouse';

interface CameraPreset {
  id: CameraPresetId;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
}

// World scale: map SVG 1320x1140 -> centered 132x114 world units
const WORLD_SCALE = 0.1;
const HALF_W = (MASTER_PLAN_VIEWBOX.width * WORLD_SCALE) / 2;
const HALF_H = (MASTER_PLAN_VIEWBOX.height * WORLD_SCALE) / 2;

const PLOT_HEIGHT = 0.72;
const PREMIUM_EXTRA_H = 0.18;

function toWorldX(svgX: number): number {
  return svgX * WORLD_SCALE - HALF_W;
}
function toWorldZ(svgY: number): number {
  return svgY * WORLD_SCALE - HALF_H;
}

/** Build a flat extruded horizontal THREE.Shape from SVG 2D polygon points */
function createHorizontalPolygonGeo(
  points: { x: number; y: number }[],
  height: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // In Shape space (X, Y), rotateX(+PI/2) maps shape.x -> +worldX and shape.y -> +worldZ
  points.forEach((pt, idx) => {
    const wx = toWorldX(pt.x);
    const wz = toWorldZ(pt.y);
    if (idx === 0) shape.moveTo(wx, wz);
    else shape.lineTo(wx, wz);
  });
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  // Map shape (wx, wz, depth 0..height) -> world (wx, 0..height, wz)
  geo.rotateX(Math.PI / 2);
  geo.translate(0, height, 0);
  geo.computeVertexNormals();
  return geo;
}

const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'overview', label: 'Overview', pos: [4, 80, 96], target: [2, 0, 2] },
  { id: 'top', label: 'Top-Down', pos: [2, 138, 0.5], target: [2, 0, 0] },
  { id: 'entry', label: 'Entry Gate', pos: [22, 18, 66], target: [11.4, 0, 40] },
  { id: 'highway', label: 'Highway', pos: [-56, 28, 74], target: [4, 0, 40] },
  { id: 'clubhouse', label: 'Clubhouse Park', pos: [68, 22, 48], target: [50, 0, 25] },
];

// Reusable module-scoped math helpers (zero GC inside render/update loops)
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _dimColor = new THREE.Color('#D5D2C6');
const _tmpTarget = new THREE.Vector3();
const _tmpPos = new THREE.Vector3();

/** Detect software WebGL strictly from renderer string to adapt cost without altering scene content */
function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Generate a single 2048x2048 atlas texture containing crisp plot numbers 1..852 (32x32 grid) */
function createPlotNumberAtlas(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 2048;
  const cells = 32;
  const cell = size / cells;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 28px "Manrope", system-ui, sans-serif';

  for (let n = 1; n <= 852; n++) {
    const idx = n - 1;
    const col = idx % cells;
    const row = Math.floor(idx / cells);
    const cx = col * cell + cell / 2;
    const cy = row * cell + cell / 2;

    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(9, 24, 16, 0.72)';
    ctx.strokeText(String(n), cx, cy + 1);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(String(n), cx, cy + 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Create procedural subtle lawn/site grain texture */
function createGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ECE7D4';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(88,123,63,0.05)' : 'rgba(23,59,41,0.04)';
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.08, 0.08);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  return tex;
}

/** Create crisp highway/road signage banner texture */
function createSignTexture(
  text: string,
  bg: string,
  fg: string,
  width = 1024,
  height = 128,
  fontPx = 42
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);
  if (bg !== 'transparent') {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.fillStyle = fg;
  ctx.font = `700 ${fontPx}px "Manrope", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2 + 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Create composite 3D Clubhouse & Swimming Pool Pavilion (East Park, right of 820..825) */
function buildEastClubhouseAndPool(): THREE.Group {
  const group = new THREE.Group();

  // Oriented N-S matching Brochure Page 4: Club House north, blue swimming pool south
  const ch = MASTER_PLAN_FEATURES.clubhouse;
  const pl = MASTER_PLAN_FEATURES.pool;
  const chCx = toWorldX(ch.x + ch.w / 2);
  const chCz = toWorldZ(ch.y + ch.h / 2);
  const plCx = toWorldX(pl.x + pl.w / 2);
  const plCz = toWorldZ(pl.y + pl.h / 2);

  // Common stone plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(4.0, 0.3, 9.2),
    new THREE.MeshStandardMaterial({ color: '#E4DEC9', roughness: 0.88 })
  );
  plinth.position.set(chCx, 0.15, (chCz + plCz) / 2);
  plinth.receiveShadow = true;
  group.add(plinth);

  // Main Clubhouse pavilion
  const mainHall = new THREE.Mesh(
    new THREE.BoxGeometry(ch.w * WORLD_SCALE * 0.92, 1.8, ch.h * WORLD_SCALE * 0.9),
    new THREE.MeshStandardMaterial({ color: '#F7F3E6', roughness: 0.78 })
  );
  mainHall.position.set(chCx, 1.2, chCz);
  mainHall.castShadow = true;
  mainHall.receiveShadow = true;
  group.add(mainHall);

  const glazing = new THREE.Mesh(
    new THREE.BoxGeometry(ch.w * WORLD_SCALE * 0.96, 0.88, ch.h * WORLD_SCALE * 0.72),
    new THREE.MeshPhysicalMaterial({ color: '#1F3E33', roughness: 0.18, metalness: 0.62 })
  );
  glazing.position.set(chCx, 1.05, chCz);
  group.add(glazing);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(ch.w * WORLD_SCALE * 1.08, 0.24, ch.h * WORLD_SCALE * 1.02),
    new THREE.MeshStandardMaterial({ color: '#173B29', roughness: 0.58, metalness: 0.16 })
  );
  roof.position.set(chCx, 2.22, chCz);
  roof.castShadow = true;
  group.add(roof);

  const goldTrim = new THREE.Mesh(
    new THREE.BoxGeometry(ch.w * WORLD_SCALE * 1.11, 0.08, ch.h * WORLD_SCALE * 1.05),
    new THREE.MeshStandardMaterial({ color: '#C4A46B', roughness: 0.26, metalness: 0.85 })
  );
  goldTrim.position.set(chCx, 2.36, chCz);
  group.add(goldTrim);

  // Pergola timber beams overlooking the pool
  for (let i = 0; i < 3; i++) {
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.09, 1.45, 8),
      new THREE.MeshStandardMaterial({ color: '#6F5838', roughness: 0.75 })
    );
    beam.position.set(chCx - 1.1 + i * 1.1, 1.0, chCz + (ch.h * WORLD_SCALE) / 2 + 0.15);
    beam.castShadow = true;
    group.add(beam);
  }

  // Swimming pool deck & glossy water
  const poolDeck = new THREE.Mesh(
    new THREE.BoxGeometry(pl.w * WORLD_SCALE * 1.02, 0.18, pl.h * WORLD_SCALE * 1.04),
    new THREE.MeshStandardMaterial({ color: '#D3CCB2', roughness: 0.84 })
  );
  poolDeck.position.set(plCx, 0.34, plCz);
  group.add(poolDeck);

  const poolWater = new THREE.Mesh(
    new THREE.BoxGeometry(pl.w * WORLD_SCALE * 0.78, 0.14, pl.h * WORLD_SCALE * 0.78),
    new THREE.MeshPhysicalMaterial({
      color: '#2B93A8',
      roughness: 0.1,
      metalness: 0.18,
      clearcoat: 1.0,
    })
  );
  poolWater.position.set(plCx, 0.4, plCz);
  group.add(poolWater);

  return group;
}

/** Create composite circular courtyard fountain plaza matching Brochure Page 4 East Park */
function buildCourtyardFountain(): THREE.Group {
  const group = new THREE.Group();
  const r = MASTER_PLAN_FEATURES.fountainRadius * WORLD_SCALE;

  const stoneOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r + 0.25, 0.24, 32),
    new THREE.MeshStandardMaterial({ color: '#DAD4BD', roughness: 0.88 })
  );
  stoneOuter.position.y = 0.12;
  stoneOuter.receiveShadow = true;
  group.add(stoneOuter);

  const innerLawn = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.78, r * 0.78, 0.14, 32),
    new THREE.MeshStandardMaterial({ color: '#638C4D', roughness: 0.94 })
  );
  innerLawn.position.y = 0.26;
  group.add(innerLawn);

  // Water fountain basin
  const basin = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.44, r * 0.48, 0.22, 24),
    new THREE.MeshStandardMaterial({ color: '#F5F1E4', roughness: 0.8 })
  );
  basin.position.y = 0.38;
  group.add(basin);

  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.37, r * 0.37, 0.16, 24),
    new THREE.MeshPhysicalMaterial({
      color: '#3CA4B8',
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
    })
  );
  water.position.y = 0.46;
  group.add(water);

  // Central ornamental spire + gold finial
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.28, 1.3, 12),
    new THREE.MeshStandardMaterial({ color: '#ECE6D4', roughness: 0.75 })
  );
  spire.position.y = 1.05;
  spire.castShadow = true;
  group.add(spire);

  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 12, 12),
    new THREE.MeshStandardMaterial({ color: '#C4A46B', roughness: 0.25, metalness: 0.85 })
  );
  finial.position.y = 1.78;
  group.add(finial);

  return group;
}

/** Create composite Kids Play Area (West triangle left of 531..522) */
function buildKidsPlayArea(): THREE.Group {
  const group = new THREE.Group();
  const kp = MASTER_PLAN_FEATURES.kidsPlayground;
  const w = kp.w * WORLD_SCALE;
  const d = kp.h * WORLD_SCALE;

  // Sandy cushioned play pad
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.16, d),
    new THREE.MeshStandardMaterial({ color: '#DFC79C', roughness: 0.96 })
  );
  pad.position.y = 0.08;
  pad.receiveShadow = true;
  group.add(pad);

  // Play tower & slide
  const tower = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.35, 1.1),
    new THREE.MeshStandardMaterial({ color: '#C4A46B', roughness: 0.68 })
  );
  tower.position.set(-0.8, 0.8, -0.7);
  tower.castShadow = true;
  group.add(tower);

  const towerRoof = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 0.7, 4),
    new THREE.MeshStandardMaterial({ color: '#173B29', roughness: 0.65 })
  );
  towerRoof.rotation.y = Math.PI / 4;
  towerRoof.position.set(-0.8, 1.82, -0.7);
  towerRoof.castShadow = true;
  group.add(towerRoof);

  const slide = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.12, 1.6),
    new THREE.MeshStandardMaterial({ color: '#F47721', roughness: 0.4 })
  );
  slide.position.set(-0.8, 0.56, 0.55);
  slide.rotation.x = 0.52;
  group.add(slide);

  // Seesaw & benches
  const benchMat = new THREE.MeshStandardMaterial({ color: '#7B5434', roughness: 0.84 });
  for (const bz of [-1.8, 1.8]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.24, 0.35), benchMat);
    bench.position.set(1.1, 0.28, bz);
    bench.castShadow = true;
    group.add(bench);
  }

  return group;
}

/** Create Mini Football Turf & Blue Tennis Court (Upper-West triangle) */
function buildSportsCourts(): THREE.Group {
  const group = new THREE.Group();

  // Mini Football / Turf pitch
  const fb = MASTER_PLAN_FEATURES.footballPitch;
  const fbw = fb.w * WORLD_SCALE;
  const fbd = fb.h * WORLD_SCALE;
  const fbCx = toWorldX(fb.x + fb.w / 2);
  const fbCz = toWorldZ(fb.y + fb.h / 2);

  const turf = new THREE.Mesh(
    new THREE.BoxGeometry(fbw, 0.14, fbd),
    new THREE.MeshStandardMaterial({ color: '#4F8A46', roughness: 0.94 })
  );
  turf.position.set(fbCx, 0.24, fbCz);
  turf.receiveShadow = true;
  group.add(turf);

  const lineMat = new THREE.MeshStandardMaterial({ color: '#F7F5EC', roughness: 0.7 });
  const midLine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, fbd * 0.92), lineMat);
  midLine.position.set(fbCx, 0.32, fbCz);
  group.add(midLine);

  // Goalposts
  for (const dir of [-1, 1]) {
    const goal = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.95), lineMat);
    goal.position.set(fbCx + dir * (fbw * 0.46), 0.5, fbCz);
    group.add(goal);
  }

  // Blue Tennis / Badminton Court
  const tc = MASTER_PLAN_FEATURES.tennisCourt;
  const tcw = tc.w * WORLD_SCALE;
  const tcd = tc.h * WORLD_SCALE;
  const tcCx = toWorldX(tc.x + tc.w / 2);
  const tcCz = toWorldZ(tc.y + tc.h / 2);

  const courtDeck = new THREE.Mesh(
    new THREE.BoxGeometry(tcw + 0.3, 0.14, tcd + 0.3),
    new THREE.MeshStandardMaterial({ color: '#839D71', roughness: 0.92 })
  );
  courtDeck.position.set(tcCx, 0.22, tcCz);
  group.add(courtDeck);

  const courtBlue = new THREE.Mesh(
    new THREE.BoxGeometry(tcw * 0.88, 0.06, tcd * 0.88),
    new THREE.MeshStandardMaterial({ color: '#2F6DA3', roughness: 0.65 })
  );
  courtBlue.position.set(tcCx, 0.3, tcCz);
  group.add(courtBlue);

  const net = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, tcd * 0.9), lineMat);
  net.position.set(tcCx, 0.46, tcCz);
  group.add(net);

  return group;
}

/** Create Band 3 rectangular Bench Garden strip directly left of 487..478 */
function buildBenchGardenStrip(): THREE.Group {
  const group = new THREE.Group();
  const bg = MASTER_PLAN_FEATURES.benchGarden;
  const cx = toWorldX(bg.x + bg.w / 2);
  const cz = toWorldZ(bg.y + bg.h / 2);
  const w = bg.w * WORLD_SCALE;
  const d = bg.h * WORLD_SCALE;

  const border = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.14, d),
    new THREE.MeshStandardMaterial({ color: '#CFC9B2', roughness: 0.9 })
  );
  border.position.set(cx, 0.2, cz);
  group.add(border);

  const lawn = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.82, 0.16, d * 0.92),
    new THREE.MeshStandardMaterial({ color: '#709854', roughness: 0.95 })
  );
  lawn.position.set(cx, 0.22, cz);
  group.add(lawn);

  // 4 wooden benches matching brochure page 4
  const benchMat = new THREE.MeshStandardMaterial({ color: '#7B5434', roughness: 0.82 });
  for (let i = 0; i < 4; i++) {
    const bz = cz - d * 0.36 + (i * d * 0.72) / 3;
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 0.38), benchMat);
    bench.position.set(cx, 0.38, bz);
    bench.castShadow = true;
    group.add(bench);
  }
  return group;
}

/** Create composite 3D Main Entrance Gate & Security Cabin */
function buildEntranceGateModel(): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#ECE6D4', roughness: 0.82 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#173B29', roughness: 0.55, metalness: 0.18 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#C4A46B', roughness: 0.25, metalness: 0.85 });

  for (const offset of [-1.45, 1.45]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.48, 2.4, 0.62), stoneMat);
    pier.position.set(offset, 1.2, 0);
    pier.castShadow = true;
    group.add(pier);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.18, 0.76), goldMat);
    cap.position.set(offset, 2.48, 0);
    group.add(cap);
  }

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.4, 1.0), darkMat);
  canopy.position.set(0, 2.52, 0);
  canopy.castShadow = true;
  group.add(canopy);

  const emblemBand = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.08, 1.04), goldMat);
  emblemBand.position.set(0, 2.74, 0);
  group.add(emblemBand);

  // Orange triangular entry indicator matching brochure page 4
  const entryMarker = new THREE.Mesh(
    new THREE.ConeGeometry(0.62, 0.18, 3),
    new THREE.MeshStandardMaterial({ color: '#F47721', roughness: 0.45 })
  );
  entryMarker.rotation.x = Math.PI;
  entryMarker.rotation.y = Math.PI;
  entryMarker.position.set(0, 0.18, 1.05);
  group.add(entryMarker);

  // Security cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.18, 0.88), stoneMat);
  cabin.position.set(-2.15, 0.59, 0.15);
  cabin.castShadow = true;
  group.add(cabin);

  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.14, 1.1), darkMat);
  cabinRoof.position.set(-2.15, 1.24, 0.15);
  group.add(cabinRoof);

  return group;
}

/** Create North Compass indicator disc on ground */
function buildCompassDisc(): THREE.Group {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.strokeStyle = '#173B29';
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(128, 42);
  ctx.lineTo(148, 128);
  ctx.lineTo(128, 112);
  ctx.lineTo(108, 128);
  ctx.closePath();
  ctx.fillStyle = '#173B29';
  ctx.fill();

  ctx.fillStyle = '#173B29';
  ctx.font = '700 44px "DM Serif Display", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', 128, 206);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 7.2),
    new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      roughness: 0.9,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.08;
  group.add(plane);
  return group;
}

export const MasterPlan3D: React.FC<MasterPlan3DProps> = ({
  plots,
  statusFilter,
  selectedPlotNumber,
  onSelectPlot,
  fullScreen = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [showLabels, setShowLabels] = useState(true);
  const [dockOpen, setDockOpen] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 640 : true)
  );
  const [activePreset, setActivePreset] = useState<CameraPresetId>('overview');
  const [hoveredInfo, setHoveredInfo] = useState<{
    plotNumber: number;
    areaSqYd: number;
    status: string;
    zone: string;
  } | null>(null);

  const plotsRef = useRef(plots);
  plotsRef.current = plots;
  const statusFilterRef = useRef(statusFilter);
  statusFilterRef.current = statusFilter;
  const selectedPlotRef = useRef(selectedPlotNumber);
  selectedPlotRef.current = selectedPlotNumber;
  const onSelectPlotRef = useRef(onSelectPlot);
  onSelectPlotRef.current = onSelectPlot;
  const showLabelsRef = useRef(showLabels);
  showLabelsRef.current = showLabels;

  const sceneApiRef = useRef<{
    syncPlots: () => void;
    setLabelsVisible: (v: boolean) => void;
    flyToPreset: (preset: CameraPreset) => void;
    focusPlot: (plotNumber: number) => void;
    zoomBy: (factor: number) => void;
  } | null>(null);

  const plotIndexMap = useMemo(() => {
    const map = new Map<number, number>();
    plots.forEach((p, idx) => map.set(p.plotNumber, idx));
    return map;
  }, [plots]);
  const plotIndexMapRef = useRef(plotIndexMap);
  plotIndexMapRef.current = plotIndexMap;

  useEffect(() => {
    const container = mountRef.current;
    if (!container || plotsRef.current.length === 0) return;

    const disposableTextures: THREE.Texture[] = [];
    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];

    const trackTex = <T extends THREE.Texture>(t: T): T => {
      disposableTextures.push(t);
      return t;
    };
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposableMaterials.push(m);
      return m;
    };

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 580;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EAE6D8');
    scene.fog = new THREE.Fog('#EAE6D8', 155, 340);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 520);
    camera.position.set(4, 80, 96);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = trackTex(pmrem.fromScene(new RoomEnvironment(), 0.04).texture);
    scene.environment = envTex;
    pmrem.dispose();

    // Balanced outdoor daylight rig
    scene.add(new THREE.HemisphereLight('#DCE9F5', '#8C7B5C', 0.85));

    const sunLight = new THREE.DirectionalLight('#FFF3DC', 1.65);
    sunLight.position.set(68, 105, 62);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 290;
    sunLight.shadow.camera.left = -84;
    sunLight.shadow.camera.right = 84;
    sunLight.shadow.camera.top = 84;
    sunLight.shadow.camera.bottom = -84;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#B8D0BF', 0.55);
    rimLight.position.set(-76, 52, -64);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.screenSpacePanning = false;
    controls.minDistance = 12;
    controls.maxDistance = 205;
    controls.maxPolarAngle = Math.PI / 2.12;
    controls.target.set(2, 0, 2);
    controls.update();

    // Extended surrounding natural terrain (never floating in an empty void)
    const outerGround = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(580, 580)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#E3DEC8', roughness: 0.96, metalness: 0.0 }))
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.35;
    outerGround.receiveShadow = true;
    scene.add(outerGround);

    // Exact Brochure Page 4 Site Campus Plinth Polygon (excludes exterior bottom-left notch!)
    const groundTex = trackTex(createGroundTexture(maxAniso));
    const siteGeo = trackGeo(
      createHorizontalPolygonGeo(MASTER_PLAN_HIGHWAYS.siteBoundaryPoints, 0.28)
    );
    const siteMesh = new THREE.Mesh(
      siteGeo,
      trackMat(new THREE.MeshStandardMaterial({ map: groundTex, color: '#F5F1E2', roughness: 0.92 }))
    );
    siteMesh.position.y = -0.26;
    siteMesh.receiveShadow = true;
    scene.add(siteMesh);

    // Low perimeter boundary wall tracing exact site boundary (opening at Entry Gate)
    const wallMat = trackMat(new THREE.MeshStandardMaterial({ color: '#D3CCB4', roughness: 0.88 }));
    const bPts = MASTER_PLAN_HIGHWAYS.siteBoundaryPoints;
    const gateWorldX = toWorldX(MASTER_PLAN_HIGHWAYS.entryGateCenter.x);
    for (let i = 0; i < bPts.length - 1; i++) {
      const a = bPts[i];
      const b = bPts[i + 1];
      const ax = toWorldX(a.x);
      const az = toWorldZ(a.y);
      const bx = toWorldX(b.x);
      const bz = toWorldZ(b.y);
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 1) continue;
      const angle = Math.atan2(dz, dx);

      // Leave an entry opening on the south diagonal highway edge around the gate
      const isSouthEdge = Math.min(a.y, b.y) > 850 && Math.max(a.x, b.x) > 900;
      if (isSouthEdge) {
        const tGate = (gateWorldX - ax) / dx;
        const gapHalfT = 2.6 / len;
        if (tGate > gapHalfT && tGate < 1 - gapHalfT) {
          const seg1Len = len * (tGate - gapHalfT);
          const s1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(seg1Len, 0.65, 0.35)), wallMat);
          s1.position.set(ax + dx * ((tGate - gapHalfT) / 2), 0.325, az + dz * ((tGate - gapHalfT) / 2));
          s1.rotation.y = -angle;
          s1.castShadow = !isSoftwareGl;
          scene.add(s1);

          const startT = tGate + gapHalfT;
          const seg2Len = len * (1 - startT);
          const s2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(seg2Len, 0.65, 0.35)), wallMat);
          s2.position.set(ax + dx * ((startT + 1) / 2), 0.325, az + dz * ((startT + 1) / 2));
          s2.rotation.y = -angle;
          s2.castShadow = !isSoftwareGl;
          scene.add(s2);
          continue;
        }
      }

      const seg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, 0.65, 0.35)), wallMat);
      seg.position.set((ax + bx) / 2, 0.325, (az + bz) / 2);
      seg.rotation.y = -angle;
      seg.castShadow = !isSoftwareGl;
      seg.receiveShadow = true;
      scene.add(seg);
    }

    // =========================================================================
    // EXACT DIAGONAL 4-LANE STATE HIGHWAY (bottom-left -> mid-right)
    // =========================================================================
    const hwStart = MASTER_PLAN_HIGHWAYS.stateHighwayStart;
    const hwEnd = MASTER_PLAN_HIGHWAYS.stateHighwayEnd;
    const hwAx = toWorldX(hwStart.x);
    const hwAz = toWorldZ(hwStart.y);
    const hwBx = toWorldX(hwEnd.x);
    const hwBz = toWorldZ(hwEnd.y);
    const hwDx = hwBx - hwAx;
    const hwDz = hwBz - hwAz;
    const hwLen = Math.hypot(hwDx, hwDz) + 52;
    const hwAngle = Math.atan2(hwDz, hwDx);
    const hwWidth = MASTER_PLAN_HIGHWAYS.stateHighwayWidth * WORLD_SCALE;

    const highwayGroup = new THREE.Group();
    highwayGroup.position.set((hwAx + hwBx) / 2, 0.04, (hwAz + hwBz) / 2);
    highwayGroup.rotation.y = -hwAngle;

    const hwDeck = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(hwLen, 0.14, hwWidth)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#39403C', roughness: 0.86 }))
    );
    hwDeck.receiveShadow = true;
    highwayGroup.add(hwDeck);

    // Median dashed white stripes
    const dashMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F7F5EC', roughness: 0.7 }));
    const dashGeo = trackGeo(new THREE.BoxGeometry(2.8, 0.04, 0.14));
    for (let x = -hwLen / 2 + 4; x < hwLen / 2 - 4; x += 5.5) {
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.position.set(x, 0.09, 0);
      highwayGroup.add(dash);
    }

    const hwLeftSign = trackTex(
      createSignTexture('<<< TOWARDS DHANDHUKA', 'transparent', '#F7F5EC', 768, 96, 44)
    );
    const hwRightSign = trackTex(
      createSignTexture('STATE HIGHWAY · TOWARDS FEDRA >>>', 'transparent', '#F7F5EC', 920, 96, 42)
    );
    const signL = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(24, 3.0)),
      trackMat(new THREE.MeshBasicMaterial({ map: hwLeftSign, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 }))
    );
    signL.rotation.x = -Math.PI / 2;
    signL.position.set(-19, 0.11, 1.3);
    highwayGroup.add(signL);

    const signR = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(30, 3.1)),
      trackMat(new THREE.MeshBasicMaterial({ map: hwRightSign, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 }))
    );
    signR.rotation.x = -Math.PI / 2;
    signR.position.set(22, 0.11, 1.3);
    highwayGroup.add(signR);

    scene.add(highwayGroup);

    // =========================================================================
    // EXACT 2-SEGMENT DIAGONAL VILLAGE ROAD (NW boundary towards Vakhatpur)
    // =========================================================================
    const vrMat = trackMat(new THREE.MeshStandardMaterial({ color: '#454C48', roughness: 0.88 }));
    const vrWidth = MASTER_PLAN_HIGHWAYS.villageRoadWidth * WORLD_SCALE;
    const vrPts = MASTER_PLAN_HIGHWAYS.villageRoadPoints;
    for (let i = 0; i < vrPts.length - 1; i++) {
      const a = vrPts[i];
      const b = vrPts[i + 1];
      const ax = toWorldX(a.x);
      const az = toWorldZ(a.y);
      const bx = toWorldX(b.x);
      const bz = toWorldZ(b.y);
      const len = Math.hypot(bx - ax, bz - az) + (i === 0 ? 1.8 : 2.5);
      const ang = Math.atan2(bz - az, bx - ax);

      const segGroup = new THREE.Group();
      segGroup.position.set((ax + bx) / 2, 0.03, (az + bz) / 2);
      segGroup.rotation.y = -ang;

      const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, 0.14, vrWidth)), vrMat);
      deck.receiveShadow = true;
      segGroup.add(deck);

      for (let x = -len / 2 + 2.5; x < len / 2 - 2.5; x += 4.6) {
        const dMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.03, 0.1)), dashMat);
        dMesh.position.set(x, 0.085, 0);
        segGroup.add(dMesh);
      }

      const txt =
        i === 0
          ? '<<< DHANDHUKA–FEDRA HWY'
          : 'VILLAGE ROAD · VAKHATPUR >>>';
      const vrTex = trackTex(createSignTexture(txt, 'transparent', '#F7F5EC', 768, 84, 38));
      const vrLabel = new THREE.Mesh(
        trackGeo(new THREE.PlaneGeometry(Math.min(len * 0.82, 24), 2.3)),
        trackMat(new THREE.MeshBasicMaterial({ map: vrTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 }))
      );
      vrLabel.rotation.x = -Math.PI / 2;
      vrLabel.position.set(0, 0.1, 0);
      segGroup.add(vrLabel);

      scene.add(segGroup);
    }

    // =========================================================================
    // INTERNAL CC ROAD NETWORK (12 MTR, 9 MTR, 7.5 MTR, ENTRY) WITH DASHES & LABELS
    // =========================================================================
    const roadMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#CBC9C0',
        roughness: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    const roadDashMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F7F5EC', roughness: 0.72 }));

    // Cache small label textures once per unique string
    const roadLabelTexCache = new Map<string, THREE.CanvasTexture>();
    const getRoadLabelTex = (label: string) => {
      let t = roadLabelTexCache.get(label);
      if (!t) {
        t = trackTex(createSignTexture(label, 'transparent', '#2C342F', 256, 64, 34));
        roadLabelTexCache.set(label, t);
      }
      return t;
    };

    for (const r of MASTER_PLAN_ROADS) {
      const rw = r.w * WORLD_SCALE;
      const rd = r.h * WORLD_SCALE;
      const rx = toWorldX(r.x + r.w / 2);
      const rz = toWorldZ(r.y + r.h / 2);

      const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rw, 0.12, rd)), roadMat);
      mesh.position.set(rx, 0.05, rz);
      mesh.receiveShadow = true;
      scene.add(mesh);

      // Subtle dashed centerline matching brochure
      if (r.dashed) {
        const span = r.orientation === 'h' ? rw : rd;
        const count = Math.floor(span / 3.2);
        for (let i = 0; i < count; i++) {
          const offset = -span / 2 + 1.6 + i * 3.2;
          const dw = r.orientation === 'h' ? 1.4 : 0.08;
          const dd = r.orientation === 'h' ? 0.08 : 1.4;
          const dMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(dw, 0.03, dd)), roadDashMat);
          dMesh.position.set(
            rx + (r.orientation === 'h' ? offset : 0),
            0.12,
            rz + (r.orientation === 'v' ? offset : 0)
          );
          scene.add(dMesh);
        }
      }

      // Road width label painted directly onto the road surface
      const lblTex = getRoadLabelTex(r.label);
      const isH = r.orientation === 'h';
      const lw = isH ? Math.min(rw * 0.45, 5.2) : Math.min(rd * 0.45, 5.2);
      const lh = isH ? Math.min(rd * 0.85, 1.35) : Math.min(rw * 0.85, 1.35);
      if (lw > 1.2 && lh > 0.6) {
        const lPlane = new THREE.Mesh(
          trackGeo(new THREE.PlaneGeometry(lw, lh)),
          trackMat(new THREE.MeshBasicMaterial({ map: lblTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }))
        );
        lPlane.rotation.x = -Math.PI / 2;
        if (!isH) lPlane.rotation.z = Math.PI / 2;
        lPlane.position.set(rx, 0.135, rz);
        scene.add(lPlane);
      }
    }

    // =========================================================================
    // EXACT GREEN LANDSCAPED AMENITY POLYGONS
    // =========================================================================
    const parkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#87AE6D', roughness: 0.96 }));
    for (const am of MASTER_PLAN_AMENITIES) {
      const polyPts = am.points.map(([x, y]) => ({ x, y }));
      const pGeo = trackGeo(createHorizontalPolygonGeo(polyPts, 0.18));
      const pMesh = new THREE.Mesh(pGeo, parkMat);
      pMesh.position.y = 0.02;
      pMesh.receiveShadow = true;
      scene.add(pMesh);
    }

    // =========================================================================
    // COMPOSITE 3D LANDMARKS (EXACT BROCHURE PAGE 4 LOCATIONS)
    // =========================================================================
    // 1. East Park: Clubhouse + Swimming Pool (right of 820..825)
    scene.add(buildEastClubhouseAndPool());

    // 2. East Park: Circular Courtyard Fountain Plaza
    const gazebo = buildCourtyardFountain();
    gazebo.position.set(
      toWorldX(MASTER_PLAN_FEATURES.fountainCenter.x),
      0.16,
      toWorldZ(MASTER_PLAN_FEATURES.fountainCenter.y)
    );
    scene.add(gazebo);

    // 3. West Triangle (left of 531..522): Kids Play Area
    const kidsArea = buildKidsPlayArea();
    kidsArea.position.set(
      toWorldX(MASTER_PLAN_FEATURES.kidsPlayground.x + MASTER_PLAN_FEATURES.kidsPlayground.w / 2),
      0.18,
      toWorldZ(MASTER_PLAN_FEATURES.kidsPlayground.y + MASTER_PLAN_FEATURES.kidsPlayground.h / 2)
    );
    scene.add(kidsArea);

    // 4. Upper-West L-Triangle: Mini Football Turf & Blue Tennis Court
    scene.add(buildSportsCourts());

    // 5. Band 3 Parkside: Rectangular Bench Garden Strip (left of 487..478)
    scene.add(buildBenchGardenStrip());

    // 6. Main Entry Gate (aligned cleanly to diagonal State Highway angle)
    const gate = buildEntranceGateModel();
    gate.position.set(
      toWorldX(MASTER_PLAN_HIGHWAYS.entryGateCenter.x),
      0,
      toWorldZ(MASTER_PLAN_HIGHWAYS.entryGateCenter.y)
    );
    gate.rotation.y = -hwAngle;
    scene.add(gate);

    // North Compass Disc in open SW exterior zone
    const compass = buildCompassDisc();
    compass.position.set(-48, 0.05, 36);
    scene.add(compass);

    // =========================================================================
    // INSTANCED BOTANICAL TREES (Parks, Spine Boulevard & Diagonal Highway Frontage)
    // =========================================================================
    const treePositions: [number, number, number][] = [];

    // East Club House & Fountain Park framing trees
    const eastParkTrees: [number, number][] = [
      [1156, 756], [1182, 754], [1226, 756], [1258, 760], [1262, 796],
      [1262, 834], [1256, 868], [1162, 876], [1124, 886], [1102, 898],
    ];
    for (const [sx, sy] of eastParkTrees) {
      if (sy < stateHighwayNorthY(sx) - 10) {
        treePositions.push([toWorldX(sx), toWorldZ(sy), 0.9 + ((sx + sy) % 3) * 0.12]);
      }
    }

    // West Kids Play triangle trees
    const kidsTrees: [number, number][] = [
      [182, 466], [156, 514], [98, 636], [112, 610], [182, 646], [146, 650],
    ];
    for (const [sx, sy] of kidsTrees) {
      treePositions.push([toWorldX(sx), toWorldZ(sy), 0.78]);
    }

    // Upper-West Sports triangle trees
    const sportsTrees: [number, number][] = [
      [320, 240], [298, 256], [224, 362],
    ];
    for (const [sx, sy] of sportsTrees) {
      treePositions.push([toWorldX(sx), toWorldZ(sy), 0.72]);
    }

    // North triangular green lawns
    const northTrees: [number, number][] = [
      [534, 66], [516, 98], [492, 124], [446, 178],
    ];
    for (const [sx, sy] of northTrees) {
      treePositions.push([toWorldX(sx), toWorldZ(sy), 0.76]);
    }

    // Diagonal State Highway roadside trees (just south of the road verge)
    for (let sx = 300; sx <= 1260; sx += 76) {
      if (Math.abs(sx - MASTER_PLAN_HIGHWAYS.entryGateCenter.x) < 48) continue;
      const sy = stateHighwayNorthY(sx) + 64;
      treePositions.push([toWorldX(sx), toWorldZ(sy), 0.95]);
    }

    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.15, 1.0, 6));
    const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#634A33', roughness: 0.94 }));
    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    trunkMesh.castShadow = !isSoftwareGl;

    const canopyGeo = trackGeo(new THREE.DodecahedronGeometry(0.72, 1));
    const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.92 }));
    const canopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
    canopyMesh.castShadow = !isSoftwareGl;
    canopyMesh.receiveShadow = true;

    const leafPalette = ['#2F5D34', '#4B7B3E', '#3B6E3A', '#587B3F', '#274E2B'];
    treePositions.forEach(([tx, tz, sc], idx) => {
      _pos.set(tx, 0.5 * sc, tz);
      _quat.identity();
      _scale.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scale);
      trunkMesh.setMatrixAt(idx, _mat4);

      _pos.set(tx, 1.32 * sc, tz);
      _scale.set(sc * 1.05, sc * 0.95, sc * 1.05);
      _mat4.compose(_pos, _quat, _scale);
      canopyMesh.setMatrixAt(idx, _mat4);
      canopyMesh.setColorAt(idx, _color.set(leafPalette[idx % leafPalette.length]));
    });
    trunkMesh.instanceMatrix.needsUpdate = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
    trunkMesh.computeBoundingSphere();
    canopyMesh.computeBoundingSphere();
    scene.add(trunkMesh);
    scene.add(canopyMesh);

    // =========================================================================
    // ALL 852 PLOTS (1 InstancedMesh + 1 Merged Number-Atlas BufferGeometry)
    // =========================================================================
    const currentPlots = plotsRef.current;
    const parcelGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const parcelMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.68, metalness: 0.06 })
    );
    const parcelsMesh = new THREE.InstancedMesh(parcelGeo, parcelMat, currentPlots.length);
    parcelsMesh.castShadow = !isSoftwareGl;
    parcelsMesh.receiveShadow = true;
    parcelsMesh.layers.enable(1);
    scene.add(parcelsMesh);

    const atlasTex = trackTex(createPlotNumberAtlas(maxAniso));
    const cells = 32;
    const numPositions: number[] = [];
    const numUvs: number[] = [];
    const numIndices: number[] = [];

    currentPlots.forEach((p, idx) => {
      const cx = toWorldX(p.x + p.w / 2);
      const cz = toWorldZ(p.y + p.h / 2);
      const pw = Math.max(0.4, p.w * WORLD_SCALE * 0.92);
      const pd = Math.max(0.4, p.h * WORLD_SCALE * 0.92);
      const topY = PLOT_HEIGHT + (p.isPremium ? PREMIUM_EXTRA_H : 0) + 0.03;
      const lw = Math.min(pw * 0.95, Math.max(pd * 1.65, 1.35));
      const ld = Math.min(pd * 0.95, lw * 0.82);

      const hw = lw / 2;
      const hd = ld / 2;

      const cellIdx = p.plotNumber - 1;
      const col = cellIdx % cells;
      const row = Math.floor(cellIdx / cells);
      const u0 = col / cells;
      const u1 = (col + 1) / cells;
      const v1 = 1 - row / cells;
      const v0 = 1 - (row + 1) / cells;

      const baseVert = idx * 4;
      numPositions.push(
        cx - hw, topY, cz + hd,
        cx + hw, topY, cz + hd,
        cx + hw, topY, cz - hd,
        cx - hw, topY, cz - hd
      );
      numUvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
      numIndices.push(baseVert, baseVert + 1, baseVert + 2, baseVert, baseVert + 2, baseVert + 3);
    });

    const labelGeo = trackGeo(new THREE.BufferGeometry());
    labelGeo.setAttribute('position', new THREE.Float32BufferAttribute(numPositions, 3));
    labelGeo.setAttribute('uv', new THREE.Float32BufferAttribute(numUvs, 2));
    labelGeo.setIndex(numIndices);
    labelGeo.computeVertexNormals();

    const labelMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: atlasTex,
        transparent: true,
        alphaTest: 0.08,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    const labelsMesh = new THREE.Mesh(labelGeo, labelMat);
    labelsMesh.visible = showLabelsRef.current;
    scene.add(labelsMesh);

    // Champagne Gold Selection Highlight Frame + Crisp Floating Number Cap
    const selectionFrame = new THREE.Group();
    const selBorderMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#C4A46B',
        emissive: '#C4A46B',
        emissiveIntensity: 0.48,
        roughness: 0.24,
        metalness: 0.82,
      })
    );
    const selBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1, 1, 1)), selBorderMat);
    selectionFrame.add(selBox);

    const selCanvas = document.createElement('canvas');
    selCanvas.width = 256;
    selCanvas.height = 96;
    const selCtx = selCanvas.getContext('2d')!;
    const selLabelTex = trackTex(new THREE.CanvasTexture(selCanvas));
    selLabelTex.colorSpace = THREE.SRGBColorSpace;
    const selSprite = new THREE.Sprite(
      trackMat(new THREE.SpriteMaterial({ map: selLabelTex, depthTest: false, transparent: true }))
    );
    selSprite.scale.set(5.2, 1.95, 1);
    selSprite.renderOrder = 10;
    selectionFrame.add(selSprite);

    const updateSelectedBadge = (plotNum: number, x: number, topY: number, z: number) => {
      selCtx.clearRect(0, 0, 256, 96);
      selCtx.fillStyle = '#092B1B';
      selCtx.strokeStyle = '#C4A46B';
      selCtx.lineWidth = 6;
      selCtx.beginPath();
      selCtx.roundRect(8, 8, 240, 80, 18);
      selCtx.fill();
      selCtx.stroke();
      selCtx.fillStyle = '#FFFFFF';
      selCtx.font = '700 40px "Manrope", system-ui, sans-serif';
      selCtx.textAlign = 'center';
      selCtx.textBaseline = 'middle';
      selCtx.fillText(`Plot #${plotNum}`, 128, 50);
      selLabelTex.needsUpdate = true;
      selSprite.position.set(x, topY + 1.65, z);
    };

    selectionFrame.visible = false;
    scene.add(selectionFrame);

    // Subtle Hover Highlight Cap
    const hoverMesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1, 1, 1)),
      trackMat(
        new THREE.MeshBasicMaterial({
          color: '#FFFFFF',
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
        })
      )
    );
    hoverMesh.visible = false;
    scene.add(hoverMesh);

    // On-demand render scheduler
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let isDisposed = false;
    let activeTransition: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (isDisposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (isDisposed) return;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        renderDirty = false;

        let keepAnimating = false;
        if (activeTransition) {
          if (isSoftwareGl) {
            camera.position.copy(activeTransition.pos);
            controls.target.copy(activeTransition.target);
            activeTransition = null;
          } else {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, activeTransition.pos.x, 6.5, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, activeTransition.pos.y, 6.5, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, activeTransition.pos.z, 6.5, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, activeTransition.target.x, 7.5, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, activeTransition.target.y, 7.5, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, activeTransition.target.z, 7.5, dt);

            const dist =
              camera.position.distanceTo(activeTransition.pos) +
              controls.target.distanceTo(activeTransition.target);
            if (dist < 0.22) {
              camera.position.copy(activeTransition.pos);
              controls.target.copy(activeTransition.target);
              activeTransition = null;
            } else {
              keepAnimating = true;
            }
          }
        }

        const changed = controls.update();
        if (changed && !isSoftwareGl) keepAnimating = true;

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (!isDisposed && (renderDirty || keepAnimating)) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('start', () => {
      activeTransition = null;
    });
    controls.addEventListener('change', requestRender);

    const syncPlots = () => {
      const list = plotsRef.current;
      const filter = statusFilterRef.current;
      const selNum = selectedPlotRef.current;

      list.forEach((p, idx) => {
        const isSelected = selNum === p.plotNumber;
        const dimmed = filter !== 'all' && p.status !== filter;
        const h =
          (PLOT_HEIGHT + (p.isPremium ? PREMIUM_EXTRA_H : 0)) * (dimmed ? 0.35 : 1) +
          (isSelected ? 0.32 : 0);
        const w = Math.max(0.4, p.w * WORLD_SCALE * 0.94);
        const d = Math.max(0.4, p.h * WORLD_SCALE * 0.94);

        _pos.set(toWorldX(p.x + p.w / 2), h / 2, toWorldZ(p.y + p.h / 2));
        _quat.identity();
        _scale.set(w, h, d);
        _mat4.compose(_pos, _quat, _scale);
        parcelsMesh.setMatrixAt(idx, _mat4);

        if (dimmed) {
          parcelsMesh.setColorAt(idx, _dimColor);
        } else {
          _color.set(p.displayColor);
          parcelsMesh.setColorAt(idx, _color);
        }

        if (isSelected) {
          selectionFrame.visible = true;
          selBox.position.set(_pos.x, h + 0.08, _pos.z);
          selBox.scale.set(w + 0.24, 0.16, d + 0.24);
          updateSelectedBadge(p.plotNumber, _pos.x, h + 0.08, _pos.z);
        }
      });

      if (!selNum) selectionFrame.visible = false;
      parcelsMesh.instanceMatrix.needsUpdate = true;
      if (parcelsMesh.instanceColor) parcelsMesh.instanceColor.needsUpdate = true;
      parcelsMesh.computeBoundingSphere();
      requestRender();
    };

    syncPlots();

    if (!isSoftwareGl) renderer.compile(scene, camera);

    // Raycasting for click + throttled hover on all 852 plots
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverAt = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      const tapThreshold = ev.pointerType === 'touch' ? 12 : 6;
      if (dist > tapThreshold) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(parcelsMesh, false);
      if (hits.length > 0 && typeof hits[0].instanceId === 'number') {
        const hitPlot = plotsRef.current[hits[0].instanceId];
        if (hitPlot) onSelectPlotRef.current(hitPlot.plotNumber);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverAt < 55) return;
      lastHoverAt = now;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(parcelsMesh, false);
      if (hits.length > 0 && typeof hits[0].instanceId === 'number') {
        const p = plotsRef.current[hits[0].instanceId];
        if (p) {
          const h =
            PLOT_HEIGHT +
            (p.isPremium ? PREMIUM_EXTRA_H : 0) +
            (selectedPlotRef.current === p.plotNumber ? 0.32 : 0);
          hoverMesh.visible = true;
          hoverMesh.position.set(toWorldX(p.x + p.w / 2), h + 0.04, toWorldZ(p.y + p.h / 2));
          hoverMesh.scale.set(p.w * WORLD_SCALE * 0.96, 0.1, p.h * WORLD_SCALE * 0.96);
          renderer.domElement.style.cursor = 'pointer';
          setHoveredInfo({
            plotNumber: p.plotNumber,
            areaSqYd: p.areaSqYd,
            status: p.status,
            zone: p.zone,
          });
          requestRender();
          return;
        }
      }
      if (hoverMesh.visible) {
        hoverMesh.visible = false;
        renderer.domElement.style.cursor = 'grab';
        setHoveredInfo(null);
        requestRender();
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const resizeObserver = new ResizeObserver(() => {
      if (!container || isDisposed) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 580;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    sceneApiRef.current = {
      syncPlots,
      setLabelsVisible: (v: boolean) => {
        labelsMesh.visible = v;
        requestRender();
      },
      flyToPreset: (preset: CameraPreset) => {
        activeTransition = {
          pos: _tmpPos.set(...preset.pos).clone(),
          target: _tmpTarget.set(...preset.target).clone(),
        };
        requestRender();
      },
      focusPlot: (plotNumber: number) => {
        const idx = plotIndexMapRef.current.get(plotNumber);
        if (idx === undefined) return;
        const p = plotsRef.current[idx];
        if (!p) return;
        const wx = toWorldX(p.x + p.w / 2);
        const wz = toWorldZ(p.y + p.h / 2);
        activeTransition = {
          pos: new THREE.Vector3(wx + 8, 22, wz + 22),
          target: new THREE.Vector3(wx, 0.5, wz),
        };
        requestRender();
      },
      zoomBy: (factor: number) => {
        const dir = new THREE.Vector3().subVectors(camera.position, controls.target);
        const newLen = THREE.MathUtils.clamp(
          dir.length() * factor,
          controls.minDistance,
          controls.maxDistance
        );
        dir.normalize().multiplyScalar(newLen);
        activeTransition = {
          pos: controls.target.clone().add(dir),
          target: controls.target.clone(),
        };
        requestRender();
      },
    };

    requestRender();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      controls.dispose();
      disposableTextures.forEach((t) => t.dispose());
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
  }, [plots.length]);

  useEffect(() => {
    sceneApiRef.current?.syncPlots();
  }, [plots, statusFilter, selectedPlotNumber]);

  const prevExternalPlot = useRef<number | null>(null);
  useEffect(() => {
    if (selectedPlotNumber && selectedPlotNumber !== prevExternalPlot.current) {
      prevExternalPlot.current = selectedPlotNumber;
      sceneApiRef.current?.focusPlot(selectedPlotNumber);
    }
  }, [selectedPlotNumber]);

  useEffect(() => {
    sceneApiRef.current?.setLabelsVisible(showLabels);
  }, [showLabels]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === 'h') setDockOpen((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className={`relative w-full ${
        fullScreen ? 'h-full' : 'h-[430px] sm:h-[560px] lg:h-[620px]'
      } bg-[#EAE6D8] overflow-hidden select-none touch-none`}
    >
      <div ref={mountRef} className="w-full h-full touch-none" />

      <div className="absolute top-3 left-3 z-20 pointer-events-none px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#092B1B]/85 text-white text-[10px] sm:text-[11px] font-medium">
        <span className="sm:hidden">Drag · Pinch · Tap any plot</span>
        <span className="hidden sm:inline">Drag to orbit · Scroll to zoom · Right-drag to pan · Click plot</span>
      </div>

      {hoveredInfo && (
        <div className="hidden sm:block absolute top-3 right-3 z-20 pointer-events-none px-3.5 py-2 rounded-lg bg-[#F7F5EC]/95 border border-[#173B29]/25 text-xs shadow-sm">
          <div className="font-bold text-[#173B29] tabular-nums">
            Plot #{hoveredInfo.plotNumber} · {hoveredInfo.areaSqYd.toFixed(2)} Sq. Yds.
          </div>
          <div className="text-[11px] text-[#85877F]">
            {hoveredInfo.zone} · {hoveredInfo.status.toUpperCase()}
          </div>
        </div>
      )}

      <div className="absolute bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[calc(100%-1rem)] sm:w-auto sm:max-w-[95%]">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-white bg-[#173B29]/92 hover:bg-[#092B1B] rounded-t-md cursor-pointer"
        >
          {dockOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          <span>{dockOpen ? 'Hide Controls' : '3D Controls'}</span>
        </button>

        {dockOpen && (
          <div className="flex items-center justify-start sm:justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl bg-[#092B1B]/92 text-white border border-white/15 shadow-lg overflow-x-auto no-scrollbar max-w-full">
            {CAMERA_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setActivePreset(preset.id);
                  sceneApiRef.current?.flyToPreset(preset);
                }}
                className={`px-2.5 py-2 sm:py-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activePreset === preset.id
                    ? 'bg-[#C4A46B] text-[#092B1B]'
                    : 'text-white/85 hover:bg-white/15'
                }`}
              >
                {preset.label}
              </button>
            ))}

            <span className="w-px h-5 bg-white/20 mx-0.5 shrink-0" />

            <button
              type="button"
              onClick={() => setShowLabels((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-2 sm:py-1.5 text-[11px] font-medium text-white/90 hover:bg-white/15 rounded-md cursor-pointer whitespace-nowrap shrink-0"
            >
              {showLabels ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showLabels ? 'Hide #' : 'Show #'}</span>
            </button>

            <button
              type="button"
              onClick={() => sceneApiRef.current?.zoomBy(0.75)}
              aria-label="Zoom in 3D"
              className="p-2 sm:p-1.5 hover:bg-white/15 rounded-md cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => sceneApiRef.current?.zoomBy(1.3)}
              aria-label="Zoom out 3D"
              className="p-2 sm:p-1.5 hover:bg-white/15 rounded-md cursor-pointer shrink-0"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setActivePreset('overview');
                sceneApiRef.current?.flyToPreset(CAMERA_PRESETS[0]);
              }}
              aria-label="Reset 3D camera"
              className="p-2 sm:p-1.5 hover:bg-white/15 rounded-md cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
