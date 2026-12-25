import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MapLibreMap,
} from 'maplibre-gl';
import {
  MASTER_PLAN_AMENITIES,
  MASTER_PLAN_FEATURES,
  MASTER_PLAN_HIGHWAYS,
  MASTER_PLAN_ROADS,
  stateHighwayNorthY,
} from '../shared/masterPlanLayout.ts';
import type { PlotStatus } from '../shared/types.ts';
import type { MasterPlanApiPlot } from './api.ts';
import {
  METERS_PER_WORLD_UNIT,
  WORLD_SCALE,
  toWorldX,
  toWorldZ,
} from './geoProject.ts';

const PLOT_HEIGHT = 1.05;
const PREMIUM_EXTRA_H = 0.28;

function createHorizontalPolygonGeo(
  points: { x: number; y: number }[],
  height: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  points.forEach((pt, idx) => {
    const wx = toWorldX(pt.x);
    const wz = toWorldZ(pt.y);
    if (idx === 0) shape.moveTo(wx, wz);
    else shape.lineTo(wx, wz);
  });
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, height, 0);
  geo.computeVertexNormals();
  return geo;
}

function createPlotNumberAtlas(): THREE.CanvasTexture {
  const size = 2048;
  const cells = 32;
  const cell = size / cells;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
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
      ctx.strokeStyle = 'rgba(9, 24, 16, 0.78)';
      ctx.strokeText(String(n), cx, cy + 1);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(String(n), cx, cy + 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSignTexture(
  text: string,
  fg: string,
  width = 1024,
  height = 128,
  fontPx = 42
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = fg;
    ctx.font = `700 ${fontPx}px "Manrope", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width / 2, height / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface Map3DMasterPlanController {
  layer: CustomLayerInterface;
  syncPlots: (
    plots: MasterPlanApiPlot[],
    statusFilter: 'all' | PlotStatus,
    selectedPlotNumber: number | null,
    matchingPlotSet?: Set<number> | null
  ) => void;
  updateTransform: (
    anchorLngLat: [number, number],
    rotationDeg: number,
    scaleMultiplier: number
  ) => void;
  setVisible: (visible: boolean) => void;
  setLabelsVisible: (visible: boolean) => void;
  pickPlotAtPoint: (pointX: number, pointY: number, width: number, height: number) => number | null;
}

/**
 * Creates a MapLibre GL CustomLayerInterface that renders the exact 852-plot
 * Mayur Vantara Three.js master plan geo-anchored directly on top of the
 * live satellite map tiles, with shared WebGL depth and camera-synced raycasting.
 */
export function createMap3DMasterPlanLayer(options: {
  id: string;
  anchorLngLat: [number, number];
  initialPlots: MasterPlanApiPlot[];
  initialStatusFilter: 'all' | PlotStatus;
  initialSelectedPlotNumber: number | null;
  rotationDeg?: number;
  scaleMultiplier?: number;
}): Map3DMasterPlanController {
  const {
    id,
    anchorLngLat,
    rotationDeg = 0,
    scaleMultiplier = 1,
  } = options;

  let currentPlots = options.initialPlots;
  let currentFilter: 'all' | PlotStatus = options.initialStatusFilter;
  let currentSelected: number | null = options.initialSelectedPlotNumber;
  let currentMatchingSet: Set<number> | null = null;
  let isVisible = true;
  let showLabels = true;

  let mapRef: MapLibreMap | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let parcelsMesh: THREE.InstancedMesh | null = null;
  let labelsMesh: THREE.Mesh | null = null;
  let selectionFrame: THREE.Group | null = null;
  let selBox: THREE.Mesh | null = null;
  let selSprite: THREE.Sprite | null = null;
  let selCtx: CanvasRenderingContext2D | null = null;
  let selLabelTex: THREE.CanvasTexture | null = null;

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

  // Precompute Mercator anchoring transform (SVG +X East -> +MercX, +Z South -> +MercY, +Y Up -> +MercZ)
  const rx = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  const localTransform = new THREE.Matrix4();

  const recomputeLocalTransform = (
    lngLat: [number, number],
    rotDeg: number,
    scaleMult: number
  ) => {
    const safeLng = Number.isFinite(lngLat[0]) ? lngLat[0] : 72.0897;
    const safeLat = Number.isFinite(lngLat[1]) ? Math.max(-85, Math.min(85, lngLat[1])) : 22.4112;
    const safeRot = Number.isFinite(rotDeg) ? rotDeg : 0;
    const safeScale = Number.isFinite(scaleMult) ? Math.max(0.1, scaleMult) : 1;
    const originMerc = MercatorCoordinate.fromLngLat([safeLng, safeLat], 0);
    const meterScale = originMerc.meterInMercatorCoordinateUnits() * METERS_PER_WORLD_UNIT * safeScale;
    const rz = new THREE.Matrix4().makeRotationAxis(
      new THREE.Vector3(0, 0, 1),
      (safeRot * Math.PI) / 180
    );
    localTransform
      .makeTranslation(originMerc.x, originMerc.y, originMerc.z ?? 0)
      .scale(new THREE.Vector3(meterScale, -meterScale, meterScale))
      .multiply(rz)
      .multiply(rx);
  };

  recomputeLocalTransform(anchorLngLat, rotationDeg, scaleMultiplier);

  const lastMvp = new THREE.Matrix4();
  const invMvp = new THREE.Matrix4();
  let hasMvp = false;

  const _mat4 = new THREE.Matrix4();
  const _quat = new THREE.Quaternion();
  const _pos = new THREE.Vector3();
  const _scale = new THREE.Vector3();
  const _color = new THREE.Color();
  const _dimColor = new THREE.Color('#D5D2C6');
  const raycaster = new THREE.Raycaster();
  const nearPt = new THREE.Vector3();
  const farPt = new THREE.Vector3();

  const updateSelectedBadge = (plotNum: number, x: number, topY: number, z: number) => {
    if (!selCtx || !selLabelTex || !selSprite) return;
    selCtx.clearRect(0, 0, 256, 96);
    selCtx.fillStyle = '#092B1B';
    selCtx.strokeStyle = '#C4A46B';
    selCtx.lineWidth = 6;
    selCtx.beginPath();
    if (typeof selCtx.roundRect === 'function') {
      selCtx.roundRect(8, 8, 240, 80, 18);
    } else {
      selCtx.rect(8, 8, 240, 80);
    }
    selCtx.fill();
    selCtx.stroke();
    selCtx.fillStyle = '#FFFFFF';
    selCtx.font = '700 40px "Manrope", system-ui, sans-serif';
    selCtx.textAlign = 'center';
    selCtx.textBaseline = 'middle';
    selCtx.fillText(`Plot #${plotNum}`, 128, 50);
    selLabelTex.needsUpdate = true;
    selSprite.position.set(x, topY + 2.2, z);
  };

  const applyPlotInstances = () => {
    if (!parcelsMesh || !selectionFrame || !selBox) return;

    let foundSelected = false;
    currentPlots.forEach((p, idx) => {
      if (idx >= parcelsMesh!.count) return;
      const isSelected = currentSelected === p.plotNumber;
      const statusDimmed = currentFilter !== 'all' && p.status !== currentFilter;
      const searchDimmed = currentMatchingSet !== null && !currentMatchingSet.has(p.plotNumber);
      const dimmed = statusDimmed || searchDimmed;
      const h =
        (PLOT_HEIGHT + (p.isPremium ? PREMIUM_EXTRA_H : 0)) * (dimmed ? 0.35 : 1) +
        (isSelected ? 0.52 : 0);
      const w = Math.max(0.4, p.w * WORLD_SCALE * 0.94);
      const d = Math.max(0.4, p.h * WORLD_SCALE * 0.94);

      _pos.set(toWorldX(p.x + p.w / 2), h / 2 + 0.1, toWorldZ(p.y + p.h / 2));
      _quat.identity();
      _scale.set(w, h, d);
      _mat4.compose(_pos, _quat, _scale);
      parcelsMesh!.setMatrixAt(idx, _mat4);

      if (dimmed) {
        parcelsMesh!.setColorAt(idx, _dimColor);
      } else {
        _color.set(p.displayColor);
        parcelsMesh!.setColorAt(idx, _color);
      }

      if (isSelected) {
        foundSelected = true;
        selectionFrame!.visible = true;
        selBox!.position.set(_pos.x, h + 0.22, _pos.z);
        selBox!.scale.set(w + 0.28, 0.24, d + 0.28);
        updateSelectedBadge(p.plotNumber, _pos.x, h + 0.22, _pos.z);
      }
    });

    if (!foundSelected) selectionFrame.visible = false;
    parcelsMesh.instanceMatrix.needsUpdate = true;
    if (parcelsMesh.instanceColor) parcelsMesh.instanceColor.needsUpdate = true;
    parcelsMesh.computeBoundingSphere();
    mapRef?.triggerRepaint();
  };

  const buildSceneContent = (root: THREE.Scene) => {
    // Balanced outdoor daylight rig (matches standalone 3D viewer)
    root.add(new THREE.HemisphereLight('#DCE9F5', '#8C7B5C', 0.95));

    const sunLight = new THREE.DirectionalLight('#FFF3DC', 1.65);
    sunLight.position.set(68, 120, 62);
    root.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#B8D0BF', 0.55);
    rimLight.position.set(-76, 56, -64);
    root.add(rimLight);

    // Site campus plinth polygon matching Brochure Page 4 footprint
    const siteGeo = trackGeo(
      createHorizontalPolygonGeo(MASTER_PLAN_HIGHWAYS.siteBoundaryPoints, 0.24)
    );
    const siteMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#F3EEDF',
        roughness: 0.92,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
      })
    );
    const siteMesh = new THREE.Mesh(siteGeo, siteMat);
    siteMesh.position.y = -0.14;
    root.add(siteMesh);

    // Low perimeter boundary wall with entry gate opening
    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#D3CCB4', roughness: 0.88 })
    );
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

      const isSouthEdge = Math.min(a.y, b.y) > 850 && Math.max(a.x, b.x) > 900;
      if (isSouthEdge) {
        const tGate = (gateWorldX - ax) / dx;
        const gapHalfT = 2.6 / len;
        if (tGate > gapHalfT && tGate < 1 - gapHalfT) {
          const seg1Len = len * (tGate - gapHalfT);
          const s1 = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(seg1Len, 0.72, 0.36)),
            wallMat
          );
          s1.position.set(
            ax + dx * ((tGate - gapHalfT) / 2),
            0.36,
            az + dz * ((tGate - gapHalfT) / 2)
          );
          s1.rotation.y = -angle;
          root.add(s1);

          const startT = tGate + gapHalfT;
          const seg2Len = len * (1 - startT);
          const s2 = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(seg2Len, 0.72, 0.36)),
            wallMat
          );
          s2.position.set(
            ax + dx * ((startT + 1) / 2),
            0.36,
            az + dz * ((startT + 1) / 2)
          );
          s2.rotation.y = -angle;
          root.add(s2);
          continue;
        }
      }

      const seg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(len, 0.72, 0.36)), wallMat);
      seg.position.set((ax + bx) / 2, 0.36, (az + bz) / 2);
      seg.rotation.y = -angle;
      root.add(seg);
    }

    // Diagonal 4-lane State Highway ribbon + directional labels
    const hwStart = MASTER_PLAN_HIGHWAYS.stateHighwayStart;
    const hwEnd = MASTER_PLAN_HIGHWAYS.stateHighwayEnd;
    const hwAx = toWorldX(hwStart.x);
    const hwAz = toWorldZ(hwStart.y);
    const hwBx = toWorldX(hwEnd.x);
    const hwBz = toWorldZ(hwEnd.y);
    const hwLen = Math.hypot(hwBx - hwAx, hwBz - hwAz) + 28;
    const hwAngle = Math.atan2(hwBz - hwAz, hwBx - hwAx);
    const hwWidth = MASTER_PLAN_HIGHWAYS.stateHighwayWidth * WORLD_SCALE;

    const highwayGroup = new THREE.Group();
    highwayGroup.position.set((hwAx + hwBx) / 2, 0.08, (hwAz + hwBz) / 2);
    highwayGroup.rotation.y = -hwAngle;

    const hwDeck = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(hwLen, 0.14, hwWidth)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#39403C', roughness: 0.86 }))
    );
    highwayGroup.add(hwDeck);

    const dashMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F7F5EC', roughness: 0.7 }));
    const dashGeo = trackGeo(new THREE.BoxGeometry(2.8, 0.05, 0.14));
    for (let x = -hwLen / 2 + 4; x < hwLen / 2 - 4; x += 5.5) {
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.position.set(x, 0.1, 0);
      highwayGroup.add(dash);
    }

    const hwLabelTex = trackTex(
      createSignTexture('DHANDHUKA – FEDRA STATE HIGHWAY', '#F7F5EC', 1024, 96, 40)
    );
    const hwLabel = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(34, 3.0)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: hwLabelTex,
          transparent: true,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
      )
    );
    hwLabel.rotation.x = -Math.PI / 2;
    hwLabel.position.set(0, 0.14, 1.3);
    highwayGroup.add(hwLabel);
    root.add(highwayGroup);

    // Internal CC road network
    const roadMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#CBC9C0',
        roughness: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      })
    );
    for (const r of MASTER_PLAN_ROADS) {
      const rw = r.w * WORLD_SCALE;
      const rd = r.h * WORLD_SCALE;
      const rxp = toWorldX(r.x + r.w / 2);
      const rzp = toWorldZ(r.y + r.h / 2);
      const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(rw, 0.14, rd)), roadMat);
      mesh.position.set(rxp, 0.08, rzp);
      root.add(mesh);
    }

    // Landscaped green amenity polygons
    const parkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: '#7EA564',
        roughness: 0.96,
        side: THREE.DoubleSide,
      })
    );
    for (const am of MASTER_PLAN_AMENITIES) {
      const polyPts = am.points.map(([x, y]) => ({ x, y }));
      const pGeo = trackGeo(createHorizontalPolygonGeo(polyPts, 0.2));
      const pMesh = new THREE.Mesh(pGeo, parkMat);
      pMesh.position.y = 0.04;
      root.add(pMesh);
    }

    // Composite East Clubhouse + Swimming Pool
    const ch = MASTER_PLAN_FEATURES.clubhouse;
    const pl = MASTER_PLAN_FEATURES.pool;
    const chCx = toWorldX(ch.x + ch.w / 2);
    const chCz = toWorldZ(ch.y + ch.h / 2);
    const plCx = toWorldX(pl.x + pl.w / 2);
    const plCz = toWorldZ(pl.y + pl.h / 2);

    const chBody = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(ch.w * WORLD_SCALE * 0.92, 2.3, ch.h * WORLD_SCALE * 0.9)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#F7F3E6', roughness: 0.78 }))
    );
    chBody.position.set(chCx, 1.35, chCz);
    root.add(chBody);

    const chRoof = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(ch.w * WORLD_SCALE * 1.1, 0.34, ch.h * WORLD_SCALE * 1.04)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#173B29', roughness: 0.52, metalness: 0.16 }))
    );
    chRoof.position.set(chCx, 2.66, chCz);
    root.add(chRoof);

    const chTrim = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(ch.w * WORLD_SCALE * 1.13, 0.12, ch.h * WORLD_SCALE * 1.07)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#C4A46B', roughness: 0.24, metalness: 0.85 }))
    );
    chTrim.position.set(chCx, 2.86, chCz);
    root.add(chTrim);

    const poolWater = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(pl.w * WORLD_SCALE * 0.82, 0.22, pl.h * WORLD_SCALE * 0.82)),
      trackMat(
        new THREE.MeshPhysicalMaterial({
          color: '#2B93A8',
          roughness: 0.1,
          metalness: 0.18,
          clearcoat: 1.0,
        })
      )
    );
    poolWater.position.set(plCx, 0.36, plCz);
    root.add(poolWater);

    // Circular Fountain Plaza
    const fr = MASTER_PLAN_FEATURES.fountainRadius * WORLD_SCALE;
    const fCx = toWorldX(MASTER_PLAN_FEATURES.fountainCenter.x);
    const fCz = toWorldZ(MASTER_PLAN_FEATURES.fountainCenter.y);
    const fBase = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(fr, fr + 0.25, 0.3, 24)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#DAD4BD', roughness: 0.88 }))
    );
    fBase.position.set(fCx, 0.28, fCz);
    root.add(fBase);

    const fWater = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(fr * 0.44, fr * 0.44, 0.22, 20)),
      trackMat(new THREE.MeshPhysicalMaterial({ color: '#3CA4B8', roughness: 0.08, clearcoat: 1 }))
    );
    fWater.position.set(fCx, 0.46, fCz);
    root.add(fWater);

    const fSpire = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.16, 0.3, 1.8, 12)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#C4A46B', roughness: 0.25, metalness: 0.85 }))
    );
    fSpire.position.set(fCx, 1.25, fCz);
    root.add(fSpire);

    // Mini Football Turf & Blue Tennis Court
    const fb = MASTER_PLAN_FEATURES.footballPitch;
    const turf = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(fb.w * WORLD_SCALE, 0.2, fb.h * WORLD_SCALE)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#4F8A46', roughness: 0.94 }))
    );
    turf.position.set(toWorldX(fb.x + fb.w / 2), 0.28, toWorldZ(fb.y + fb.h / 2));
    root.add(turf);

    const tc = MASTER_PLAN_FEATURES.tennisCourt;
    const court = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(tc.w * WORLD_SCALE * 0.9, 0.22, tc.h * WORLD_SCALE * 0.9)),
      trackMat(new THREE.MeshStandardMaterial({ color: '#2F6DA3', roughness: 0.65 }))
    );
    court.position.set(toWorldX(tc.x + tc.w / 2), 0.3, toWorldZ(tc.y + tc.h / 2));
    root.add(court);

    // Main Entrance Gate aligned to diagonal State Highway
    const gateGroup = new THREE.Group();
    const gStone = trackMat(new THREE.MeshStandardMaterial({ color: '#ECE6D4', roughness: 0.82 }));
    const gDark = trackMat(new THREE.MeshStandardMaterial({ color: '#173B29', roughness: 0.55 }));
    const gGold = trackMat(
      new THREE.MeshStandardMaterial({ color: '#C4A46B', roughness: 0.24, metalness: 0.85 })
    );
    for (const off of [-1.45, 1.45]) {
      const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.54, 2.8, 0.68)), gStone);
      pier.position.set(off, 1.4, 0);
      gateGroup.add(pier);
    }
    const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.1, 0.5, 1.1)), gDark);
    canopy.position.set(0, 2.9, 0);
    gateGroup.add(canopy);
    const band = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 0.12, 1.14)), gGold);
    band.position.set(0, 3.2, 0);
    gateGroup.add(band);
    gateGroup.position.set(
      toWorldX(MASTER_PLAN_HIGHWAYS.entryGateCenter.x),
      0,
      toWorldZ(MASTER_PLAN_HIGHWAYS.entryGateCenter.y)
    );
    gateGroup.rotation.y = -hwAngle;
    root.add(gateGroup);

    // Instanced Botanical Trees
    const treePositions: [number, number, number][] = [];
    const parkTrees: [number, number][] = [
      [1156, 756], [1182, 754], [1226, 756], [1258, 760], [1262, 796], [1262, 834],
      [1256, 868], [1162, 876], [182, 466], [156, 514], [98, 636], [182, 646],
      [320, 240], [298, 256], [534, 66], [516, 98], [446, 178],
    ];
    for (const [sx, sy] of parkTrees) {
      if (sy < stateHighwayNorthY(sx) - 10) {
        treePositions.push([toWorldX(sx), toWorldZ(sy), 1.05]);
      }
    }
    for (let sx = 300; sx <= 1260; sx += 90) {
      if (Math.abs(sx - MASTER_PLAN_HIGHWAYS.entryGateCenter.x) < 48) continue;
      treePositions.push([toWorldX(sx), toWorldZ(stateHighwayNorthY(sx) + 64), 1.1]);
    }
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.18, 1.3, 6));
    const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#634A33', roughness: 0.94 }));
    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);

    const canopyGeo = trackGeo(new THREE.DodecahedronGeometry(0.85, 1));
    const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.92 }));
    const canopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);

    const leafPalette = ['#2F5D34', '#4B7B3E', '#3B6E3A', '#587B3F', '#274E2B'];
    treePositions.forEach(([tx, tz, sc], idx) => {
      _pos.set(tx, 0.65 * sc, tz);
      _quat.identity();
      _scale.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scale);
      trunkMesh.setMatrixAt(idx, _mat4);

      _pos.set(tx, 1.7 * sc, tz);
      _scale.set(sc * 1.08, sc * 0.96, sc * 1.08);
      _mat4.compose(_pos, _quat, _scale);
      canopyMesh.setMatrixAt(idx, _mat4);
      canopyMesh.setColorAt(idx, _color.set(leafPalette[idx % leafPalette.length]));
    });
    trunkMesh.instanceMatrix.needsUpdate = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
    root.add(trunkMesh);
    root.add(canopyMesh);

    // ALL 852 PLOTS (1 InstancedMesh)
    const parcelGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const parcelMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.65, metalness: 0.06 })
    );
    parcelsMesh = new THREE.InstancedMesh(parcelGeo, parcelMat, currentPlots.length);
    parcelsMesh.layers.enable(1);
    root.add(parcelsMesh);

    // Crisp Merged Plot Number Atlas Geometry (1..852)
    const atlasTex = trackTex(createPlotNumberAtlas());
    const cells = 32;
    const numPositions: number[] = [];
    const numUvs: number[] = [];
    const numIndices: number[] = [];

    currentPlots.forEach((p, idx) => {
      const cx = toWorldX(p.x + p.w / 2);
      const cz = toWorldZ(p.y + p.h / 2);
      const pw = Math.max(0.4, p.w * WORLD_SCALE * 0.92);
      const pd = Math.max(0.4, p.h * WORLD_SCALE * 0.92);
      const topY = PLOT_HEIGHT + (p.isPremium ? PREMIUM_EXTRA_H : 0) + 0.16;
      const lw = Math.min(pw * 0.95, Math.max(pd * 1.65, 1.35));
      const ld = Math.min(pd * 0.95, lw * 0.82);
      const hw = lw / 2;
      const hd = ld / 2;

      const cellIdx = Math.max(0, Math.min(cells * cells - 1, p.plotNumber - 1));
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

    labelsMesh = new THREE.Mesh(
      labelGeo,
      trackMat(
        new THREE.MeshBasicMaterial({
          map: atlasTex,
          transparent: true,
          alphaTest: 0.08,
          depthWrite: false,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      )
    );
    labelsMesh.visible = showLabels;
    root.add(labelsMesh);

    // Champagne Gold Selection Highlight Frame + Label Sprite
    selectionFrame = new THREE.Group();
    selBox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1, 1, 1)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: '#C4A46B',
          emissive: '#C4A46B',
          emissiveIntensity: 0.5,
          roughness: 0.24,
          metalness: 0.82,
        })
      )
    );
    selectionFrame.add(selBox);

    const selCanvas = document.createElement('canvas');
    selCanvas.width = 256;
    selCanvas.height = 96;
    selCtx = selCanvas.getContext('2d');
    selLabelTex = trackTex(new THREE.CanvasTexture(selCanvas));
    selLabelTex.colorSpace = THREE.SRGBColorSpace;
    selSprite = new THREE.Sprite(
      trackMat(new THREE.SpriteMaterial({ map: selLabelTex, depthTest: false, transparent: true }))
    );
    selSprite.scale.set(6.5, 2.45, 1);
    selSprite.renderOrder = 10;
    selectionFrame.add(selSprite);
    selectionFrame.visible = false;
    root.add(selectionFrame);

    applyPlotInstances();
  };

  const layer: CustomLayerInterface = {
    id,
    type: 'custom',
    renderingMode: '3d',

    onAdd(map, gl) {
      mapRef = map;
      camera = new THREE.PerspectiveCamera();
      scene = new THREE.Scene();

      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      renderer.autoClear = false;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;

      renderer.resetState();
      let pmrem: THREE.PMREMGenerator | null = null;
      try {
        pmrem = new THREE.PMREMGenerator(renderer);
        const envTex = trackTex(pmrem.fromScene(new RoomEnvironment(), 0.04).texture);
        scene.environment = envTex;
      } catch (err) {
        console.warn('[map3DLayer] Skipping RoomEnvironment IBL due to WebGL constraint:', err);
      } finally {
        pmrem?.dispose();
        renderer.resetState();
      }

      buildSceneContent(scene);
      renderer.resetState();
    },

    render(_gl, renderInput: CustomRenderMethodInput) {
      if (!isVisible || !renderer || !scene || !camera) return;

      const mainMatrix = new THREE.Matrix4().fromArray(
        renderInput.defaultProjectionData.mainMatrix
      );
      lastMvp.copy(mainMatrix).multiply(localTransform);
      hasMvp = true;

      camera.projectionMatrix.copy(lastMvp);
      camera.projectionMatrixInverse.copy(lastMvp).invert();
      camera.matrixWorld.identity();
      camera.matrixWorldInverse.identity();

      renderer.resetState();
      renderer.render(scene, camera);
      renderer.resetState();
    },

    onRemove() {
      disposableTextures.forEach((t) => t.dispose());
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      disposableTextures.length = 0;
      disposableGeometries.length = 0;
      disposableMaterials.length = 0;
      renderer?.dispose();
      renderer = null;
      scene = null;
      camera = null;
      parcelsMesh = null;
      labelsMesh = null;
      selectionFrame = null;
      selBox = null;
      selSprite = null;
      mapRef = null;
      hasMvp = false;
    },
  };

  return {
    layer,
    syncPlots(plots, statusFilter, selectedPlotNumber, matchingPlotSet = null) {
      currentPlots = plots;
      currentFilter = statusFilter;
      currentSelected = selectedPlotNumber;
      currentMatchingSet = matchingPlotSet;
      applyPlotInstances();
    },
    updateTransform(nextAnchor, nextRotDeg, nextScaleMult) {
      recomputeLocalTransform(nextAnchor, nextRotDeg, nextScaleMult);
      mapRef?.triggerRepaint();
    },
    setVisible(visible) {
      isVisible = visible;
      mapRef?.triggerRepaint();
    },
    setLabelsVisible(visible) {
      showLabels = visible;
      if (labelsMesh) {
        labelsMesh.visible = visible;
        mapRef?.triggerRepaint();
      }
    },
    pickPlotAtPoint(pointX, pointY, width, height) {
      if (!isVisible || !hasMvp || !parcelsMesh || width <= 0 || height <= 0) return null;

      const ndcX = (pointX / width) * 2 - 1;
      const ndcY = -(pointY / height) * 2 + 1;

      invMvp.copy(lastMvp).invert();
      nearPt.set(ndcX, ndcY, -1).applyMatrix4(invMvp);
      farPt.set(ndcX, ndcY, 1).applyMatrix4(invMvp);

      raycaster.ray.origin.copy(nearPt);
      raycaster.ray.direction.copy(farPt).sub(nearPt).normalize();
      raycaster.layers.set(1);

      const hits = raycaster.intersectObject(parcelsMesh, false);
      if (hits.length > 0 && typeof hits[0].instanceId === 'number') {
        const hitPlot = currentPlots[hits[0].instanceId];
        return hitPlot ? hitPlot.plotNumber : null;
      }
      return null;
    },
  };
}
