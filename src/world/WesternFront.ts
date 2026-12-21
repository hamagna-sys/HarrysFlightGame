import {
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import type { BalloonSite, FrontlineLayout, GroundLaneSpec } from '../combat/GroundTargets';
import { smoothstep } from '../flight/math';
import type { Airfield } from './Airfield';
import { fbm, valueNoise } from './noise';
import { distanceToPolyline, type MapLabel } from './Somme';

/**
 * Western Front (1917) — Fictionalized sector purpose-built for Frontline (WW1).
 *
 * Orientation: Allied forces in the West (-X), German forces in the East (+X), North = -Z.
 * Action is focused inside an 8 km × 6 km bowl featuring:
 * - Commanding central ridge ("Mont Saint-Denis") topped by a ruined concrete fort
 * - S-curved multi-line trench network, communication trenches, barbed wire, & flooded shell craters
 * - Canal du Nord winding across the south sector & Ruisseau de Lys across the north flank
 * - 4 battle lanes whose exact polylines are draped as cobbled/mud roads with auto-aligned stone bridges
 * - Narrow-gauge rail spurs linking both HQ railheads to their forward supply depots
 * - Blasted dead tree stumps near the front contrasting against intact autumnal woods in the rear
 * - Ruined villages (Ste-Claire Abbey & Hautmont), observation towers, and drifting battle smoke
 */

export const WF_ALLIED_FIELD: Airfield = {
  name: 'St-Omer Strip (RFC)',
  x: -4900,
  z: 150,
  heading: Math.PI / 2, // east toward Mont Saint-Denis
  length: 900,
  width: 120,
};

export const WF_GERMAN_FIELD: Airfield = {
  name: 'Valencourt Feld',
  x: 4900,
  z: -150,
  heading: -Math.PI / 2, // west toward No Man's Land
  length: 900,
  width: 120,
};

export const WF_ALLIED_BASE = { x: -3200, z: 150, name: 'Allied HQ & Railhead' } as const;
export const WF_GERMAN_BASE = { x: 3200, z: -150, name: 'German HQ & Railhead' } as const;

/** Winding North -> South front line stretching across the entire 32 km sector. */
export const WF_FRONT_LINE: readonly [number, number][] = [
  [-620, -14500],
  [-240, -10800],
  [210, -7600],
  [-180, -4800],
  [-140, -3200],
  [120, -2350],
  [-110, -1620],
  [-250, -960], // German salient bulge west around Mont Saint-Denis
  [-90, -320],
  [210, 260], // Allied salient east past Ste-Claire Abbey
  [110, 960],
  [-170, 1780],
  [70, 2650],
  [290, 3800],
  [-140, 6200],
  [260, 9600],
  [-80, 14500],
];

/** Winding southern canal / river ("Canal du Nord") flowing west -> east. */
export const WF_RIVER_PATH: readonly [number, number][] = [
  [-15500, 2650],
  [-11200, 2350],
  [-7400, 2120],
  [-4800, 2060],
  [-3200, 1940],
  [-1950, 1920],
  [-950, 1620],
  [0, 1420], // Crossing point for Canal Road
  [980, 1680],
  [2080, 1880],
  [3400, 1680],
  [5200, 1860],
  [8400, 1520],
  [11800, 1720],
  [15500, 1580],
];

/** Smaller northern stream ("Ruisseau de Lys") winding across the north flank. */
export const WF_BROOK_PATH: readonly [number, number][] = [
  [-15500, -2950],
  [-11000, -2620],
  [-7000, -2480],
  [-4100, -2320],
  [-2350, -2260],
  [-950, -2520],
  [450, -2380],
  [1950, -2480],
  [3800, -2240],
  [6600, -2520],
  [10500, -2300],
  [15500, -2650],
];

/**
 * The 4 Frontline combat/supply lanes — these exact polylines are used both for
 * ground-unit navigation AND for the 3D roads & stone bridges draped on the map!
 */
export const WF_LANES: readonly GroundLaneSpec[] = [
  {
    id: 'wf-assault-north',
    name: 'Ridge Road',
    kind: 'assault',
    waypoints: [
      [-2650, -1020],
      [-1650, -1080],
      [-760, -960],
      [-140, -1080],
      [620, -950],
      [1620, -1060],
      [2650, -980],
    ],
  },
  {
    id: 'wf-assault-center',
    name: 'Abbey Causeway',
    kind: 'assault',
    waypoints: [
      [-2650, 140],
      [-1650, 110],
      [-700, 180],
      [140, 130],
      [960, 40],
      [1820, -40],
      [2650, -130],
    ],
  },
  {
    id: 'wf-convoy-north',
    name: 'North Supply Road',
    kind: 'convoy',
    waypoints: [
      [-3080, -40],
      [-2550, -1550],
      [-1250, -1960],
      [0, -1820],
      [1250, -1900],
      [2550, -1520],
      [3080, -320],
    ],
  },
  {
    id: 'wf-convoy-south',
    name: 'Canal Road',
    kind: 'convoy',
    waypoints: [
      [-3080, 320],
      [-2350, 1280],
      [-1600, 1420],
      [-1360, 2180], // crosses Canal du Nord cleanly on West Stone Bridge
      [0, 2240], // south bank causeway
      [1380, 2160], // crosses Canal du Nord cleanly on East Stone Bridge
      [1660, 1440],
      [2450, 1180],
      [3080, 30],
    ],
  },
];

/** Visual-only connecting roads tying airfields, rear highways, and villages together. */
export const WF_EXTRA_ROADS: readonly (readonly [number, number][])[] = [
  // West airfield -> Allied HQ -> continuing off-map west
  [
    [-12500, 420],
    [-7600, 260],
    [-4900, 150],
    [-3200, 150],
  ],
  // East airfield -> German HQ -> continuing off-map east
  [
    [3200, -150],
    [4900, -150],
    [7600, -280],
    [12500, -460],
  ],
  // Allied north–south rear supply road
  [
    [-2550, -4800],
    [-2550, -1550],
    [-2650, -1020],
    [-2650, 140],
    [-2350, 1280],
    [-2480, 4600],
  ],
  // German north–south rear supply road
  [
    [2550, -4800],
    [2550, -1520],
    [2650, -980],
    [2650, -130],
    [2450, 1180],
    [2520, 4600],
  ],
  // Lateral crossroads behind Mont Saint-Denis tying north & south roads cleanly across Canal du Nord
  [
    [-760, -960],
    [-700, 180],
    [-480, 2210],
  ],
  [
    [620, -950],
    [960, 40],
    [560, 2205],
  ],
];

/** Narrow-gauge supply railways connecting HQ railheads to both depots and trailing off-map. */
export const WF_RAIL_LINES: readonly (readonly [number, number][])[] = [
  [
    [-12500, -950],
    [-6400, -760],
    [-3450, -220],
    [-3200, 150],
  ],
  [
    [-3200, 150],
    [-2860, -680],
    [-2550, -1550],
  ],
  [
    [-3200, 150],
    [-2780, 740],
    [-2350, 1280],
  ],
  [
    [3200, -150],
    [6200, 620],
    [12500, 780],
  ],
  [
    [3200, -150],
    [2880, -860],
    [2550, -1520],
  ],
  [
    [3200, -150],
    [2840, 560],
    [2450, 1180],
  ],
];

/** German observation balloon sites used by Balloon Busting mode on this map. */
export const WF_GERMAN_BALLOON_SITES: readonly BalloonSite[] = [
  { x: 2150, z: -1320, agl: 405, name: 'Kamm North Balloon', team: 'enemy' },
  { x: 2350, z: -120, agl: 420, name: 'Hautmont Balloon', team: 'enemy' },
  { x: 2050, z: 1220, agl: 395, name: 'Canal East Balloon', team: 'enemy' },
];

/** Full two-sided Frontline battle layout aligned with every road, depot, ridge, and canal crossing. */
export const WF_FRONTLINE_LAYOUT: FrontlineLayout = {
  friendlyBase: WF_ALLIED_BASE,
  enemyBase: WF_GERMAN_BASE,
  balloons: [
    { x: -2150, z: -1350, agl: 390, name: 'Côte 112 Balloon', team: 'player' },
    { x: -2050, z: 1450, agl: 385, name: 'Canal West Balloon', team: 'player' },
    { x: 2150, z: -1320, agl: 405, name: 'Kamm North Balloon', team: 'enemy' },
    { x: 2050, z: 1220, agl: 395, name: 'Canal East Balloon', team: 'enemy' },
  ],
  artillery: [
    { x: -1780, z: -1620, team: 'player', name: 'Allied Battery Alpha', targetX: 850, targetZ: -1350 },
    { x: -1620, z: -380, team: 'player', name: 'Allied Battery Bravo', targetX: 920, targetZ: -280 },
    { x: -1580, z: 920, team: 'player', name: 'Allied Battery Charlie', targetX: 1050, targetZ: 720 },
    { x: 1750, z: -1580, team: 'enemy', name: 'German Battery 1', targetX: -850, targetZ: -1250 },
    { x: 1620, z: -380, team: 'enemy', name: 'German Battery 2', targetX: -900, targetZ: -220 },
    { x: 1660, z: 880, team: 'enemy', name: 'German Battery 3', targetX: -980, targetZ: 680 },
  ],
  depots: [
    { x: -2550, z: -1550, team: 'player', name: 'Allied North Depot' },
    { x: -2350, z: 1280, team: 'player', name: 'Allied South Depot' },
    { x: 2550, z: -1520, team: 'enemy', name: 'German North Depot' },
    { x: 2450, z: 1180, team: 'enemy', name: 'German South Depot' },
  ],
  aaPits: [
    { x: -1120, z: -1100, team: 'player' },
    { x: -1050, z: 820, team: 'player' },
    { x: 1080, z: -1080, team: 'enemy' },
    { x: 1100, z: 780, team: 'enemy' },
  ],
  lanes: WF_LANES,
};

/** Named locations for the Tactical Map overlay (spaced cleanly across the 12.8 km tactical view). */
export const WF_LABELS: readonly MapLabel[] = [
  { name: WF_ALLIED_FIELD.name, x: WF_ALLIED_FIELD.x, z: WF_ALLIED_FIELD.z, kind: 'airfield' },
  { name: WF_GERMAN_FIELD.name, x: WF_GERMAN_FIELD.x, z: WF_GERMAN_FIELD.z, kind: 'airfield' },
  { name: 'Fort Saint-Denis', x: -80, z: -720, kind: 'ridge' },
  { name: 'Ste-Claire Abbey', x: -460, z: 360, kind: 'town' },
  { name: 'Hautmont', x: 1180, z: -140, kind: 'town' },
  { name: 'Côte 112', x: -1950, z: -1900, kind: 'ridge' },
  { name: 'Kamm Ost', x: 2050, z: 980, kind: 'ridge' },
  { name: 'Dead Wood', x: 320, z: -1620, kind: 'wood' },
  { name: 'Bois d’Omer', x: -3850, z: -1750, kind: 'wood' },
  { name: 'Valencourt Wald', x: 3850, z: 1150, kind: 'wood' },
  { name: 'Canal du Nord', x: -3300, z: 1960, kind: 'river' },
  { name: 'Ruisseau de Lys', x: 3250, z: -2300, kind: 'river' },
  { name: 'North Sector', x: -40, z: -4350, kind: 'front' },
  { name: 'South Sector', x: 140, z: 4200, kind: 'front' },
];

/**
 * Signed distance to the Western Front line (< 0 = Allied West, > 0 = German East).
 */
export function wfFrontLineOffset(x: number, z: number): number {
  let bestD = Infinity;
  let bestSign = 1;
  for (let i = 0; i < WF_FRONT_LINE.length - 1; i++) {
    const [ax, az] = WF_FRONT_LINE[i];
    const [bx, bz] = WF_FRONT_LINE[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    const px = ax + t * dx;
    const pz = az + t * dz;
    const d = Math.hypot(x - px, z - pz);
    if (d < bestD) {
      bestD = d;
      // Polyline runs north -> south (+Z); cross >= 0 is east (+X / German side).
      const cross = (x - ax) * dz - (z - az) * dx;
      bestSign = cross >= 0 ? 1 : -1;
    }
  }
  return bestD * bestSign;
}

/** True if (x, z) lies inside the Canal du Nord or Ruisseau de Lys water ribbon. */
export function isWfWater(x: number, z: number): boolean {
  return distanceToPolyline(x, z, WF_RIVER_PATH) < 62 || distanceToPolyline(x, z, WF_BROOK_PATH) < 28;
}

/**
 * Purpose-built analytic WW1 heightfield:
 * - Rolling Picardy/Flanders plain (~64 m baseline)
 * - Commanding central Mont Saint-Denis ridge (~135 m crest) with saddle for Ridge Road
 * - Flanking Allied (Côte 112) & German (Kamm Ost) artillery ridges
 * - Gently carved canal/brook valleys (staying safely above sea level so ground units never drown)
 * - Subtle shell-torn relief across No Man's Land
 */
export function westernFrontNaturalHeight(x: number, z: number, half: number): number {
  const rolling = (fbm(x / 4200, z / 4200, 4, 1917) - 0.5) * 44;
  const fine = (fbm(x / 1100 + 7, z / 1100 - 3, 3, 1918) - 0.5) * 14;
  let h = 68 + rolling + fine;

  // Mont Saint-Denis: central scarred ridge between Abbey Causeway and Ridge Road.
  const mainRidge =
    Math.exp(-(((x + 90) * (x + 90)) / (640 * 640) + ((z + 640) * (z + 640)) / (480 * 480))) * 68;
  // Slightly carve a navigable saddle along Ridge Road (z ~ -1060) so tanks climb naturally.
  const saddleDip = Math.exp(-(((x + 120) * (x + 120)) / (700 * 700) + ((z + 1050) * (z + 1050)) / (210 * 210))) * 18;

  // Flanking rear ridges cradling the artillery batteries.
  const cote112 = Math.exp(-(((x + 1850) * (x + 1850)) / (850 * 850) + ((z + 1550) * (z + 1550)) / (650 * 650))) * 38;
  const kammOst = Math.exp(-(((x - 1850) * (x - 1850)) / (850 * 850) + ((z - 1150) * (z - 1150)) / (680 * 680))) * 36;

  // Gently carved hills further north/south to frame horizon silhouettes.
  const farNorth = Math.exp(-(((x - 450) * (x - 450)) / (2200 * 2200) + ((z + 5600) * (z + 5600)) / (1800 * 1800))) * 64;
  const farSouth = Math.exp(-(((x + 700) * (x + 700)) / (2400 * 2400) + ((z - 5400) * (z - 5400)) / (1900 * 1900))) * 56;

  h += mainRidge - saddleDip + cote112 + kammOst + farNorth + farSouth;

  // River & brook valley carving (always stays >= 28 m so units never treat river banks as sea).
  const dRiver = distanceToPolyline(x, z, WF_RIVER_PATH);
  const dBrook = distanceToPolyline(x, z, WF_BROOK_PATH);
  const riverCut = (1 - smoothstep(45, 340, dRiver)) * 28;
  const brookCut = (1 - smoothstep(20, 180, dBrook)) * 13;
  h -= Math.max(riverCut, brookCut);

  // Subtle shell-torn terrain roughness inside No Man's Land.
  const dFront = Math.abs(wfFrontLineOffset(x, z));
  if (dFront < 540 && dRiver > 80) {
    const scar = 1 - smoothstep(220, 540, dFront);
    h += (valueNoise(x / 115, z / 115, 77) - 0.5) * 6.5 * scar;
  }

  h = Math.max(28, h);

  // Soft outer rim drop only at the extreme edge of the 32 km world.
  const r = Math.max(Math.abs(x), Math.abs(z)) / half;
  const edgeMask = 1 - smoothstep(0.945, 0.995, r);
  return h * edgeMask + -120 * (1 - edgeMask);
}

/** Deterministic PRNG so Western Front landmarks match on every load. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mat = (color: number, extra: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) =>
  new MeshStandardMaterial({ color, flatShading: true, roughness: 0.94, metalness: 0.03, ...extra });

/** Lay an instanced ribbon along a polyline draped tightly over the terrain. */
function buildDrapedRibbon(
  poly: readonly [number, number][],
  heightAt: (x: number, z: number) => number,
  width: number,
  thickness: number,
  yOffset: number,
  step: number,
  material: MeshStandardMaterial,
  skipFn?: (x: number, z: number) => boolean,
): InstancedMesh {
  const segs: { x: number; y: number; z: number; len: number; yaw: number; pitch: number }[] = [];
  for (let i = 0; i < poly.length - 1; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[i + 1];
    const total = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(total / step));
    for (let k = 0; k < n; k++) {
      const t0 = k / n;
      const t1 = (k + 1) / n;
      const x0 = ax + (bx - ax) * t0;
      const z0 = az + (bz - az) * t0;
      const x1 = ax + (bx - ax) * t1;
      const z1 = az + (bz - az) * t1;
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      if (skipFn && skipFn(mx, mz)) continue;
      const y0 = heightAt(x0, z0);
      const y1 = heightAt(x1, z1);
      const dx = x1 - x0;
      const dy = y1 - y0;
      const dz = z1 - z0;
      const horiz = Math.hypot(dx, dz);
      segs.push({
        x: mx,
        y: (y0 + y1) / 2 + yOffset,
        z: mz,
        len: Math.hypot(horiz, dy) + 6,
        yaw: Math.atan2(dx, dz),
        pitch: -Math.atan2(dy, horiz),
      });
    }
  }
  const mesh = new InstancedMesh(new BoxGeometry(width, thickness, 1), material, Math.max(1, segs.length));
  mesh.count = segs.length;
  const m4 = new Matrix4();
  const q = new Quaternion();
  const qYaw = new Quaternion();
  const qPitch = new Quaternion();
  const p = new Vector3();
  const s = new Vector3();
  const yAxis = new Vector3(0, 1, 0);
  const xAxis = new Vector3(1, 0, 0);
  segs.forEach((seg, i) => {
    qYaw.setFromAxisAngle(yAxis, seg.yaw);
    qPitch.setFromAxisAngle(xAxis, seg.pitch);
    q.copy(qYaw).multiply(qPitch);
    p.set(seg.x, seg.y, seg.z);
    s.set(1, 1, seg.len);
    m4.compose(p, q, s);
    mesh.setMatrixAt(i, m4);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/** Offset a polyline laterally by `offset` metres (positive = East/German side) with zig-zag bays. */
function offsetPolyline(poly: readonly [number, number][], offset: number, zigAmp: number, step: number): [number, number][] {
  const out: [number, number][] = [];
  let idx = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[i + 1];
    const segLen = Math.hypot(bx - ax, bz - az);
    const nx = (bz - az) / segLen; // left normal (+X when heading south)
    const nz = -(bx - ax) / segLen;
    const n = Math.max(1, Math.round(segLen / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const zig = (idx++ % 2 === 0 ? 1 : -1) * zigAmp;
      out.push([ax + (bx - ax) * t + nx * (offset + zig), az + (bz - az) * t + nz * (offset + zig)]);
    }
  }
  const last = poly[poly.length - 1];
  out.push([last[0] + offset, last[1]]);
  return out;
}

/** Exact 2D segment intersection points between two polylines, plus the crossing road angle. */
function findCrossings(
  road: readonly [number, number][],
  water: readonly [number, number][],
): { x: number; z: number; yaw: number }[] {
  const hits: { x: number; z: number; yaw: number }[] = [];
  for (let i = 0; i < road.length - 1; i++) {
    const [ax, az] = road[i];
    const [bx, bz] = road[i + 1];
    const rdx = bx - ax;
    const rdz = bz - az;
    for (let j = 0; j < water.length - 1; j++) {
      const [cx, cz] = water[j];
      const [dx, dz] = water[j + 1];
      const wdx = dx - cx;
      const wdz = dz - cz;
      const denom = rdx * wdz - rdz * wdx;
      if (Math.abs(denom) < 1e-6) continue;
      const t = ((cx - ax) * wdz - (cz - az) * wdx) / denom;
      const u = ((cx - ax) * rdz - (cz - az) * rdx) / denom;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        hits.push({
          x: ax + rdx * t,
          z: az + rdz * t,
          yaw: Math.atan2(rdx, rdz),
        });
      }
    }
  }
  return hits;
}

/** Build a low-poly stone arch bridge oriented along `yaw`. */
function createStoneBridge(x: number, y: number, z: number, yaw: number, span: number, width: number): Group {
  const g = new Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  const stone = mat(0x8c8172);
  const deck = mat(0x6c6254);
  const parapet = mat(0xa29684);

  // Road deck spanning across water.
  g.add(new Mesh(new BoxGeometry(width, 2.6, span), deck).translateY(2.8));
  // Low stone parapets on both sides.
  for (const sx of [-width / 2 + 1, width / 2 - 1]) {
    g.add(new Mesh(new BoxGeometry(2.0, 2.2, span), parapet).translateX(sx).translateY(5.0));
  }
  // Stone piers seated firmly into the valley floor.
  for (const pz of [-span * 0.34, 0, span * 0.34]) {
    g.add(new Mesh(new BoxGeometry(width + 3, 9, 8), stone).translateZ(pz).translateY(-1.2));
  }
  // Approach ramps at both ends.
  for (const dir of [-1, 1]) {
    const ramp = new Mesh(new BoxGeometry(width, 1.8, 22), deck);
    ramp.position.set(0, 1.5, dir * (span / 2 + 9));
    ramp.rotation.x = dir * 0.14;
    g.add(ramp);
  }
  return g;
}

/** Build a ruined cottage or roofless brick gable wall cluster. */
function addRuinedHouse(parent: Group, x: number, y: number, z: number, w: number, l: number, h: number, yaw: number, seed: number): void {
  const brick = mat(seed % 2 === 0 ? 0x8b5c49 : 0x9b8f7e);
  const dark = mat(0x3a342e);
  const house = new Group();
  house.position.set(x, y, z);
  house.rotation.y = yaw;

  // Standing walls around hollow charred interior (looks great from above!).
  house.add(new Mesh(new BoxGeometry(w, h, 1.4), brick).translateZ(-l / 2 + 0.7).translateY(h / 2));
  house.add(new Mesh(new BoxGeometry(w, h * 0.65, 1.4), brick).translateZ(l / 2 - 0.7).translateY(h * 0.325));
  house.add(new Mesh(new BoxGeometry(1.4, h * 0.85, l), brick).translateX(-w / 2 + 0.7).translateY(h * 0.425));
  house.add(new Mesh(new BoxGeometry(1.4, h * 0.45, l * 0.7), brick).translateX(w / 2 - 0.7).translateY(h * 0.225));
  // Partial broken gable / rubble floor.
  house.add(new Mesh(new BoxGeometry(w - 1.5, 0.8, l - 1.5), dark).translateY(0.4));
  if (seed % 3 === 0) {
    house.add(new Mesh(new ConeGeometry(w * 0.6, 4.2, 4).rotateY(Math.PI / 4), mat(0x4b4846)).translateZ(-l * 0.16).translateY(h + 1.8));
  }
  parent.add(house);
}

export interface AnimatedSmokePuff {
  mesh: Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  height: number;
  radius: number;
}

export interface WesternFrontLandmarks {
  group: Group;
  /** Lightweight per-frame animation for rising distant battle smoke plumes. */
  update(dt: number): void;
}

/**
 * Build rich, low-poly WW1 Western Front landmarks draped onto our analytic heightfield:
 * - Canal du Nord & Ruisseau de Lys water ribbons
 * - 1:1 roads matched to every Frontline combat/convoy lane + extra highway & rear supply roads
 * - Auto-aligned stone arch bridges at every road/canal crossing
 * - Narrow-gauge rail spurs + parked wooden boxcars near both HQ depots
 * - Multi-line zig-zag trenches + communication trenches + barbed wire strips
 * - Dense flooded & chalk-rimmed shell craters in No Man's Land
 * - Shattered dead tree stumps near the front vs. autumnal deciduous woods in the rear
 * - Fort Saint-Denis bastion, Ste-Claire ruined abbey, Hautmont ruined village
 * - Drifting battlefield smoke plumes for living atmosphere
 */
export function createWesternFrontLandmarks(
  heightAt: (x: number, z: number) => number,
  includeGermanBalloons = true,
): WesternFrontLandmarks {
  const root = new Group();
  root.name = 'western-front-landmarks';
  const rand = mulberry32(191711);

  // 1. Canal du Nord & Ruisseau de Lys water ribbons.
  const riverMat = new MeshStandardMaterial({
    color: 0x3b6070,
    roughness: 0.32,
    metalness: 0.18,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  root.add(buildDrapedRibbon(WF_RIVER_PATH, heightAt, 96, 0.8, 0.55, 190, riverMat));
  root.add(buildDrapedRibbon(WF_BROOK_PATH, heightAt, 40, 0.7, 0.45, 190, riverMat));

  // 2. Draped roads matching every Frontline ground lane + rear connecting highways.
  const mainRoadMat = mat(0x9a8f7b, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -5 });
  const mudRoadMat = mat(0x786952, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const shoulderMat = mat(0x5b4f3d, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 });
  const allRoads: (readonly [number, number][])[] = [...WF_LANES.map((l) => l.waypoints), ...WF_EXTRA_ROADS];

  for (const lane of WF_LANES) {
    const w = lane.kind === 'convoy' ? 22 : 19;
    root.add(buildDrapedRibbon(lane.waypoints, heightAt, w + 9, 0.45, 0.25, 140, shoulderMat, isWfWater));
    root.add(
      buildDrapedRibbon(
        lane.waypoints,
        heightAt,
        w,
        0.55,
        0.48,
        140,
        lane.kind === 'convoy' ? mainRoadMat : mudRoadMat,
        isWfWater,
      ),
    );
  }
  for (const road of WF_EXTRA_ROADS) {
    root.add(buildDrapedRibbon(road, heightAt, 18, 0.5, 0.42, 180, mainRoadMat, isWfWater));
  }

  // Auto-aligned stone arch bridges everywhere a road crosses Canal du Nord or Ruisseau de Lys.
  const seenBridge: [number, number][] = [];
  for (const road of allRoads) {
    for (const [water, span] of [
      [WF_RIVER_PATH, 128] as const,
      [WF_BROOK_PATH, 62] as const,
    ]) {
      for (const hit of findCrossings(road, water)) {
        if (seenBridge.some(([bx, bz]) => Math.hypot(bx - hit.x, bz - hit.z) < 80)) continue;
        seenBridge.push([hit.x, hit.z]);
        root.add(createStoneBridge(hit.x, heightAt(hit.x, hit.z), hit.z, hit.yaw, span, 28));
      }
    }
  }

  // 3. Narrow-gauge supply railways & ballast beds + parked boxcars at both railheads.
  const ballastMat = mat(0x555048, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 });
  const railMat = mat(0x3a3735, { metalness: 0.55, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -7 });
  for (const line of WF_RAIL_LINES) {
    root.add(buildDrapedRibbon(line, heightAt, 13, 0.45, 0.25, 160, ballastMat, isWfWater));
    root.add(buildDrapedRibbon(line, heightAt, 3.2, 0.6, 0.52, 160, railMat, isWfWater));
  }
  const boxcarMat = mat(0x6e4a38);
  const boxcarRoofMat = mat(0x3f3c3a);
  for (const [bx, bz, yaw] of [
    [-3060, -140, -0.35],
    [-3030, -200, -0.35],
    [-2940, 420, 0.52],
    [3060, -340, 0.45],
    [3020, 220, -0.45],
    [2950, 310, -0.45],
  ] as const) {
    const car = new Group();
    car.position.set(bx, heightAt(bx, bz), bz);
    car.rotation.y = yaw;
    car.add(new Mesh(new BoxGeometry(6.2, 5.2, 16), boxcarMat).translateY(3.1));
    car.add(new Mesh(new BoxGeometry(6.7, 0.8, 16.5), boxcarRoofMat).translateY(6.0));
    root.add(car);
  }

  // 4. Multi-line zig-zag trenches (front, support, reserve) + chalk parapets + barbed wire belts.
  const trenchDark = mat(0x231d15, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -9 });
  const chalkLip = mat(0xc7bca4, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  const wireMat = mat(0x36322d, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 });
  const skipWaterAndRoad = (x: number, z: number) => isWfWater(x, z);

  for (const [off, zig, width] of [
    [-760, 26, 5.5], // Allied reserve
    [-420, 30, 6.2], // Allied support
    [-165, 34, 7.2], // Allied front firing line
    [165, 34, 7.2], // German front firing line
    [420, 30, 6.2], // German support
    [760, 26, 5.5], // German reserve
  ] as const) {
    const line = offsetPolyline(WF_FRONT_LINE, off, zig, 145);
    root.add(buildDrapedRibbon(line, heightAt, width + 10, 0.55, 0.3, 140, chalkLip, skipWaterAndRoad));
    root.add(buildDrapedRibbon(line, heightAt, width, 0.85, 0.55, 140, trenchDark, skipWaterAndRoad));
  }
  // Low dark barbed-wire entanglement strips fronting both firing lines.
  for (const off of [-108, 108]) {
    const wire = offsetPolyline(WF_FRONT_LINE, off, 14, 175);
    root.add(buildDrapedRibbon(wire, heightAt, 8.5, 0.45, 0.35, 175, wireMat, skipWaterAndRoad));
  }
  // Perpendicular communication trenches tying front -> support -> reserve across the core sector.
  for (const cz of [-2850, -2100, -1480, -480, 640, 1180, 2240, 2980]) {
    const center = WF_FRONT_LINE.reduce((best, p) => (Math.abs(p[1] - cz) < Math.abs(best[1] - cz) ? p : best), WF_FRONT_LINE[0]);
    for (const dir of [-1, 1]) {
      const comm: [number, number][] = [
        [center[0] + dir * 165, cz],
        [center[0] + dir * 420, cz + (rand() - 0.5) * 90],
        [center[0] + dir * 790, cz + (rand() - 0.5) * 140],
      ];
      root.add(buildDrapedRibbon(comm, heightAt, 10, 0.45, 0.28, 110, chalkLip, skipWaterAndRoad));
      root.add(buildDrapedRibbon(comm, heightAt, 4.4, 0.7, 0.5, 110, trenchDark, skipWaterAndRoad));
    }
  }

  // 5. Dense shell craters across No Man's Land — many waterlogged with rainwater puddles!
  const craterCount = 420;
  const craterRimMesh = new InstancedMesh(new CircleGeometry(1, 8).rotateX(-Math.PI / 2), chalkLip, craterCount);
  const craterPitMesh = new InstancedMesh(new CircleGeometry(1, 8).rotateX(-Math.PI / 2), trenchDark, craterCount);
  const puddleMat = mat(0x4b6472, { roughness: 0.22, metalness: 0.25, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -10 });
  const puddleMesh = new InstancedMesh(new CircleGeometry(1, 7).rotateX(-Math.PI / 2), puddleMat, 180);

  const m4 = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const s = new Vector3();
  const yAxis = new Vector3(0, 1, 0);

  let placedCraters = 0;
  let placedPuddles = 0;
  for (let i = 0; i < craterCount * 3 && placedCraters < craterCount; i++) {
    // Concentrate 80% of craters in the primary combat sector (z in -3600..+3200).
    const zTarget = i % 5 === 0 ? (rand() * 2 - 1) * 11000 : -3600 + rand() * 6800;
    let cx = 0;
    let bestDz = Infinity;
    for (let k = 0; k < WF_FRONT_LINE.length - 1; k++) {
      const [ax, az] = WF_FRONT_LINE[k];
      const [bx, bz] = WF_FRONT_LINE[k + 1];
      if ((zTarget >= az && zTarget <= bz) || (zTarget >= bz && zTarget <= az)) {
        const t = Math.abs(bz - az) > 1e-4 ? (zTarget - az) / (bz - az) : 0;
        cx = ax + (bx - ax) * t;
        bestDz = 0;
        break;
      }
      const d = Math.abs(az - zTarget);
      if (d < bestDz) {
        bestDz = d;
        cx = ax;
      }
    }
    const x = cx + (rand() - 0.5) * 1280;
    const z = zTarget + (rand() - 0.5) * 180;
    if (isWfWater(x, z)) continue;
    // Keep craters off main road centers so convoys aren't visibly driving through pits.
    if (allRoads.some((rd) => distanceToPolyline(x, z, rd) < 26)) continue;
    const y = heightAt(x, z);
    if (y <= 15) continue;
    const r = 7 + rand() * 14;
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    p.set(x, y + 0.34, z);
    s.set(r, 1, r);
    m4.compose(p, q, s);
    craterRimMesh.setMatrixAt(placedCraters, m4);
    p.y += 0.14;
    s.set(r * 0.62, 1, r * 0.62);
    m4.compose(p, q, s);
    craterPitMesh.setMatrixAt(placedCraters, m4);

    // Flooded craters in lower ground & near the canal look super authentic.
    if (placedPuddles < 180 && (y < 78 || rand() < 0.35)) {
      p.y += 0.12;
      s.set(r * 0.44, 1, r * 0.44);
      m4.compose(p, q, s);
      puddleMesh.setMatrixAt(placedPuddles++, m4);
    }
    placedCraters++;
  }
  craterRimMesh.count = craterPitMesh.count = placedCraters;
  puddleMesh.count = placedPuddles;
  craterRimMesh.instanceMatrix.needsUpdate = true;
  craterPitMesh.instanceMatrix.needsUpdate = true;
  puddleMesh.instanceMatrix.needsUpdate = true;
  root.add(craterRimMesh, craterPitMesh, puddleMesh);

  // 6. Shattered dead woods near No Man's Land vs. autumnal intact forests in the rear.
  const deadStumps: { x: number; y: number; z: number; h: number }[] = [];
  const deadWoodCenters: [number, number, number, number][] = [
    [180, -1560, 380, 62], // Dead Wood (north of Fort Saint-Denis)
    [-580, -340, 290, 44], // Blasted slope below fort
    [540, 560, 320, 48], // Shattered copse east of Ste-Claire
    [-640, 1080, 280, 42], // Marsh stumps near canal
  ];
  for (const [wx, wz, rad, count] of deadWoodCenters) {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * rad;
      const x = wx + Math.cos(a) * d;
      const z = wz + Math.sin(a) * d;
      if (isWfWater(x, z)) continue;
      if (allRoads.some((rd) => distanceToPolyline(x, z, rd) < 28)) continue;
      deadStumps.push({ x, y: heightAt(x, z), z, h: 6 + rand() * 11 });
    }
  }
  const stumpMesh = new InstancedMesh(new CylinderGeometry(0.45, 1.35, 1, 5), mat(0x3a3026), deadStumps.length);
  const stumpEuler = new Euler();
  deadStumps.forEach((t, i) => {
    stumpEuler.set((rand() - 0.5) * 0.24, rand() * Math.PI * 2, (rand() - 0.5) * 0.24);
    q.setFromEuler(stumpEuler);
    p.set(t.x, t.y + t.h * 0.45, t.z);
    s.set(0.9 + rand() * 0.4, t.h, 0.9 + rand() * 0.4);
    m4.compose(p, q, s);
    stumpMesh.setMatrixAt(i, m4);
  });
  stumpMesh.instanceMatrix.needsUpdate = true;
  root.add(stumpMesh);

  // Intact autumnal rear woods (muted olive green + ochre/russet crowns).
  const rearWoodSpecs: [number, number, number, number][] = [
    [-3750, -1650, 560, 64], // Bois d'Omer
    [-3900, 1250, 520, 56], // Allied south-west wood
    [-1900, -3400, 600, 58], // Northern Allied forest
    [3750, 1150, 580, 64], // Valencourt Wald
    [3950, -1700, 540, 58], // German north-east forest
    [2200, -3450, 620, 60], // Northern German forest
    [-4200, 3250, 620, 54], // Far SW canal wood
    [4300, 3100, 620, 54], // Far SE canal wood
  ];
  const liveTrees: { x: number; y: number; z: number; h: number; russet: boolean }[] = [];
  for (const [wx, wz, rad, count] of rearWoodSpecs) {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * rad;
      const x = wx + Math.cos(a) * d;
      const z = wz + Math.sin(a) * d;
      if (isWfWater(x, z)) continue;
      if (allRoads.some((rd) => distanceToPolyline(x, z, rd) < 30)) continue;
      liveTrees.push({ x, y: heightAt(x, z), z, h: 12 + rand() * 8, russet: rand() < 0.34 });
    }
  }
  const oliveTrees = liveTrees.filter((t) => !t.russet);
  const russetTrees = liveTrees.filter((t) => t.russet);
  const trunks = new InstancedMesh(new CylinderGeometry(0.9, 1.35, 1, 5), mat(0x4b3826), liveTrees.length);
  const oliveCrowns = new InstancedMesh(new DodecahedronGeometry(6.6, 0), mat(0x4c6033), Math.max(1, oliveTrees.length));
  const russetCrowns = new InstancedMesh(new DodecahedronGeometry(6.4, 0), mat(0x886234), Math.max(1, russetTrees.length));
  liveTrees.forEach((t, i) => {
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    p.set(t.x, t.y + t.h * 0.28, t.z);
    s.set(1, t.h * 0.56, 1);
    m4.compose(p, q, s);
    trunks.setMatrixAt(i, m4);
  });
  oliveTrees.forEach((t, i) => {
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    p.set(t.x, t.y + t.h * 0.72, t.z);
    const sc = 0.85 + (t.h - 12) * 0.05;
    s.set(sc * 1.12, sc * 0.9, sc * 1.12);
    m4.compose(p, q, s);
    oliveCrowns.setMatrixAt(i, m4);
  });
  russetTrees.forEach((t, i) => {
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    p.set(t.x, t.y + t.h * 0.74, t.z);
    const sc = 0.82 + (t.h - 12) * 0.05;
    s.set(sc * 1.08, sc * 0.88, sc * 1.08);
    m4.compose(p, q, s);
    russetCrowns.setMatrixAt(i, m4);
  });
  oliveCrowns.count = oliveTrees.length;
  russetCrowns.count = russetTrees.length;
  trunks.instanceMatrix.needsUpdate = true;
  oliveCrowns.instanceMatrix.needsUpdate = true;
  russetCrowns.instanceMatrix.needsUpdate = true;
  root.add(trunks, oliveCrowns, russetCrowns);

  // 7. Fort Saint-Denis — iconic hexagonal concrete bastion on the crest of Mont Saint-Denis!
  {
    const fx = -80;
    const fz = -680;
    const fy = heightAt(fx, fz);
    const fort = new Group();
    fort.position.set(fx, fy - 1.5, fz);
    const concrete = mat(0x888479);
    const earth = mat(0x615543);
    const steel = mat(0x3a3b3c, { metalness: 0.45, roughness: 0.65 });
    // Outer earthwork glacis mound.
    fort.add(new Mesh(new CylinderGeometry(78, 108, 14, 6), earth).translateY(6));
    // Recessed concrete pentagonal casemate block.
    fort.add(new Mesh(new CylinderGeometry(48, 56, 15, 6), concrete).translateY(11));
    fort.add(new Mesh(new BoxGeometry(74, 11, 40), concrete).translateY(17));
    // Concrete observation cupolas & twin armoured turret domes.
    for (const [cx, cz, r] of [
      [-18, 0, 7.5],
      [18, 0, 7.5],
      [0, -14, 5.2],
    ] as const) {
      fort.add(new Mesh(new SphereGeometry(r, 7, 5), steel).translateX(cx).translateY(22.5).translateZ(cz));
    }
    // Blasted parapet lip.
    fort.add(new Mesh(new BoxGeometry(28, 7, 14), concrete).translateX(-26).translateY(19).translateZ(20));
    root.add(fort);
  }

  // 8. Ste-Claire Abbey & ruined village (center No Man's Land edge along Abbey Causeway).
  {
    const vx = -260;
    const vz = 220;
    const vy = heightAt(vx, vz);
    const village = new Group();
    village.position.set(vx, vy, vz);
    const stone = mat(0xa89f8d);
    const roof = mat(0x474548);
    // Ruined Gothic abbey nave & broken bell tower (unmistakable aerial landmark!).
    village.add(new Mesh(new BoxGeometry(20, 18, 48), stone).translateY(9));
    village.add(new Mesh(new BoxGeometry(14, 54, 14), stone).translateY(27).translateZ(-24));
    // Jagged broken top edge instead of intact spire.
    village.add(new Mesh(new BoxGeometry(7, 11, 10), stone).translateX(-3.5).translateY(57).translateZ(-24));
    village.add(new Mesh(new ConeGeometry(9, 12, 4).rotateY(Math.PI / 4), roof).translateX(2).translateY(56).translateZ(-24).rotateZ(-0.22));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + (rand() - 0.5) * 0.25;
      const d = 52 + rand() * 145;
      const hx = Math.cos(a) * d;
      const hz = Math.sin(a) * d;
      if (allRoads.some((rd) => distanceToPolyline(vx + hx, vz + hz, rd) < 28)) continue;
      addRuinedHouse(village, hx, heightAt(vx + hx, vz + hz) - vy, hz, 10 + rand() * 8, 13 + rand() * 10, 6 + rand() * 6, rand() * Math.PI, i);
    }
    root.add(village);
  }

  // 9. Hautmont Village (eastern German edge along Abbey Causeway).
  {
    const vx = 1120;
    const vz = -140;
    const vy = heightAt(vx, vz);
    const town = new Group();
    town.position.set(vx, vy, vz);
    const brick = mat(0x8e5645);
    const slate = mat(0x3f4148);
    // Damaged town belfry.
    town.add(new Mesh(new BoxGeometry(11, 40, 11), brick).translateY(20));
    town.add(new Mesh(new ConeGeometry(8, 14, 4).rotateY(Math.PI / 4), slate).translateY(46));
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + (rand() - 0.5) * 0.2;
      const d = 42 + rand() * 155;
      const hx = Math.cos(a) * d;
      const hz = Math.sin(a) * d;
      if (allRoads.some((rd) => distanceToPolyline(vx + hx, vz + hz, rd) < 28)) continue;
      addRuinedHouse(town, hx, heightAt(vx + hx, vz + hz) - vy, hz, 10 + rand() * 8, 12 + rand() * 9, 6 + rand() * 5, rand() * Math.PI, i + 1);
    }
    root.add(town);
  }

  // 10. Decorative observation balloons when NOT in Frontline / Balloon Busting mode.
  if (includeGermanBalloons) {
    const balloons: [number, number, number, number][] = [
      [-2150, -1350, 390, 0xc8ccd0],
      [-2050, 1450, 385, 0xc8ccd0],
      ...WF_GERMAN_BALLOON_SITES.map((s): [number, number, number, number] => [s.x, s.z, s.agl, 0xc4a86b]),
    ];
    const cableMat = mat(0x282828);
    for (const [bx, bz, agl, hex] of balloons) {
      const gy = heightAt(bx, bz);
      if (gy <= 5) continue;
      const bMat = mat(hex);
      const g = new Group();
      g.position.set(bx, gy + agl, bz);
      const body = new Mesh(new SphereGeometry(11, 10, 8), bMat);
      body.scale.set(0.95, 0.95, 2.35);
      g.add(body);
      for (let k = 0; k < 3; k++) {
        const fin = new Mesh(new BoxGeometry(1.5, 9, 11), bMat);
        const a = (k * Math.PI * 2) / 3;
        fin.position.set(Math.sin(a) * 8, Math.cos(a) * 8, 17);
        fin.rotation.z = -a;
        g.add(fin);
      }
      const cable = new Mesh(new CylinderGeometry(0.18, 0.18, agl, 4), cableMat);
      cable.position.set(0, -agl / 2, 0);
      g.add(cable);
      root.add(g);
    }
  }

  // 11. Animated distant battlefield smoke plumes anchored at Fort Saint-Denis, Ste-Claire, & Hautmont.
  const smokePuffs: AnimatedSmokePuff[] = [];
  const smokeSites: [number, number, number, number][] = [
    [-60, -680, 340, 42], // Fort Saint-Denis crest
    [-210, 190, 275, 34], // Ste-Claire Abbey ruins
    [1140, -160, 255, 30], // Hautmont
    [240, -1100, 235, 28], // Ridge Road front scar
    [-190, 1020, 245, 30], // Southern shell belt
  ];
  const smokeMat = new MeshBasicMaterial({
    color: 0x262320,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const puffGeo = new OctahedronGeometry(1, 0);
  for (const [sx, sz, plumeH, baseR] of smokeSites) {
    const sy = heightAt(sx, sz);
    const count = 7;
    for (let k = 0; k < count; k++) {
      const mesh = new Mesh(puffGeo, smokeMat);
      const phase = k / count;
      mesh.position.set(sx, sy + phase * plumeH, sz);
      root.add(mesh);
      smokePuffs.push({ mesh, baseX: sx, baseY: sy, baseZ: sz, phase, height: plumeH, radius: baseR });
    }
  }

  const update = (dt: number) => {
    if (dt <= 0) return;
    const clampedDt = Math.min(dt, 0.1);
    for (const s of smokePuffs) {
      s.phase = (s.phase + clampedDt * 0.085) % 1;
      const t = s.phase;
      // Gently drift eastward with prevailing Flanders west-to-east wind.
      s.mesh.position.set(
        s.baseX + t * 140 + Math.sin(t * Math.PI * 2) * 14,
        s.baseY + 8 + t * s.height,
        s.baseZ + t * 32,
      );
      const sc = s.radius * (0.45 + t * 1.45);
      s.mesh.scale.set(sc, sc * 0.72, sc);
      s.mesh.rotation.y += clampedDt * 0.18;
    }
  };
  // Initialize positions cleanly before first render.
  update(0.001);

  return { group: root, update };
}
