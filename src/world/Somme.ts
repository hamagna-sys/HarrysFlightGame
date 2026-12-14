import {
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { smoothstep } from '../flight/math';
import type { Airfield } from './Airfield';
import { sampleSommeDem, SOMME_CENTER_LAT, SOMME_CENTER_LON } from './sommeDem';

/**
 * Somme Sector — Spring 1916 (Picardy, France), true 1:1 scale (32 km × 32 km).
 *
 * Projection: equirectangular centred at 50.015° N, 2.695° E (north = -Z, east = +X).
 * Elevation: baked 257×257 real-world DEM (AWS Terrarium SRTM / EU-DEM, 125 m spacing, 0.56 m step).
 */

const M_PER_DEG_LAT = 111230;
const M_PER_DEG_LON = 111320 * Math.cos((SOMME_CENTER_LAT * Math.PI) / 180);

/** Convert WGS84 (lat, lon) in degrees to world (x, z) in metres (+X east, -Z north). */
export function sommeLatLonToXZ(lat: number, lon: number): [number, number] {
  return [(lon - SOMME_CENTER_LON) * M_PER_DEG_LON, -(lat - SOMME_CENTER_LAT) * M_PER_DEG_LAT];
}

export type MapLabelKind = 'town' | 'wood' | 'ridge' | 'river' | 'airfield' | 'front';

export interface MapLabel {
  name: string;
  x: number;
  z: number;
  kind: MapLabelKind;
}

const pt = (lat: number, lon: number): [number, number] => sommeLatLonToXZ(lat, lon);

// Historical Spring 1916 airfields within the 32 km × 32 km sector.
const [lealX, lealZ] = pt(50.0686, 2.5214);
const [bapaumeFieldX, bapaumeFieldZ] = pt(50.106, 2.868);

export const SOMME_ALLIED_FIELD: Airfield = {
  name: 'Lealvillers (RFC)',
  x: Math.round(lealX),
  z: Math.round(lealZ),
  heading: Math.PI * 0.55, // east-southeast towards Albert / Thiepval
  length: 900,
  width: 120,
};

export const SOMME_GERMAN_FIELD: Airfield = {
  name: 'Bapaume (German)',
  x: Math.round(bapaumeFieldX),
  z: Math.round(bapaumeFieldZ),
  heading: -Math.PI * 0.65, // southwest towards Pozières / Albert
  length: 900,
  width: 120,
};

/**
 * Spring 1916 (pre-1 July) Front Line polyline from north to south:
 * Gommecourt -> Serre -> Beaumont-Hamel -> Thiepval -> Ovillers -> La Boisselle
 * -> Fricourt (German salient bulging west!) -> turns east along Mametz -> Montauban
 * -> Maricourt -> crosses the Somme near Curlu / Frise -> south past Dompierre / Fay.
 */
export const SOMME_FRONT_LINE: readonly [number, number][] = [
  pt(50.155, 2.642), // North of Gommecourt
  pt(50.141, 2.636), // Gommecourt (west salient)
  pt(50.123, 2.655), // Hébuterne / Serre
  pt(50.098, 2.659), // Serre / Hawthorn Ridge
  pt(50.082, 2.652), // Beaumont-Hamel
  pt(50.067, 2.662), // Ancre crossing (St-Pierre-Divion)
  pt(50.054, 2.677), // West of Thiepval
  pt(50.036, 2.688), // Ovillers
  pt(50.021, 2.691), // La Boisselle (Lochnagar)
  pt(50.004, 2.703), // West of Fricourt (German salient bulges west)
  pt(49.994, 2.708), // South of Fricourt — sharp turn east!
  pt(49.992, 2.736), // South of Mametz
  pt(49.991, 2.768), // Carnoy / south of Montauban
  pt(49.983, 2.790), // Maricourt (British-French junction)
  pt(49.963, 2.811), // Curlu / Somme River crossing
  pt(49.946, 2.818), // Frise / Dompierre
  pt(49.918, 2.814), // Fay / Estrées
  pt(49.878, 2.812), // South edge (towards Chaulnes)
];

/** Winding Somme River (east -> west across the southern sector: Feuillères -> Curlu -> Bray -> Corbie). */
export const SOMME_RIVER_PATH: readonly [number, number][] = [
  pt(49.941, 2.918), // East edge (west of Péronne)
  pt(49.949, 2.878), // Feuillères / Hem
  pt(49.956, 2.842), // Frise
  pt(49.961, 2.815), // Curlu
  pt(49.951, 2.778), // Suzanne / Cappy
  pt(49.939, 2.721), // Bray-sur-Somme
  pt(49.934, 2.681), // Étinehem
  pt(49.911, 2.646), // Chipilly bend
  pt(49.917, 2.608), // Cerisy / Sailly-Laurette
  pt(49.918, 2.573), // Sailly-le-Sec
  pt(49.922, 2.548), // Vaux-sur-Somme
  pt(49.908, 2.509), // Corbie (Ancre confluence)
  pt(49.898, 2.472), // West edge (towards Amiens)
];

/** Ancre stream flowing NE -> SW from Miraumont through Thiepval and Albert to join the Somme at Corbie. */
export const ANCRE_RIVER_PATH: readonly [number, number][] = [
  pt(50.106, 2.734), // Miraumont
  pt(50.085, 2.708), // Grandcourt
  pt(50.068, 2.671), // St-Pierre-Divion / Hamel
  pt(50.044, 2.657), // Aveluy marshes
  pt(50.004, 2.651), // Albert
  pt(49.974, 2.633), // Dernancourt
  pt(49.956, 2.602), // Buire-sur-l'Ancre
  pt(49.946, 2.578), // Ribemont-sur-Ancre
  pt(49.932, 2.555), // Méricourt-l'Abbé / Heilly
  pt(49.914, 2.517), // Bonnay / Corbie
  pt(49.908, 2.509), // Confluence with Somme
];

/** Dead-straight D929 Roman road: Albert -> La Boisselle -> Pozières -> Le Sars -> Bapaume. */
export const ALBERT_BAPAUME_ROAD: readonly [number, number][] = [
  pt(49.975, 2.575), // SW from Albert towards Amiens
  pt(50.0044, 2.6481), // Albert
  pt(50.0206, 2.6956), // La Boisselle
  pt(50.0400, 2.7244), // Pozières
  pt(50.0725, 2.7908), // Le Sars
  pt(50.1036, 2.8511), // Bapaume
  pt(50.125, 2.892), // NE towards Cambrai
];

/** Labeled historical locations for the Tactical Map overlay. */
export const SOMME_LABELS: readonly MapLabel[] = [
  { name: 'Lealvillers (RFC)', x: SOMME_ALLIED_FIELD.x, z: SOMME_ALLIED_FIELD.z, kind: 'airfield' },
  { name: 'Bapaume (German)', x: SOMME_GERMAN_FIELD.x, z: SOMME_GERMAN_FIELD.z, kind: 'airfield' },
  ...([
    ['Albert', 50.0044, 2.6481, 'town'],
    ['Bapaume', 50.1036, 2.8511, 'town'],
    ['Bray-sur-Somme', 49.9403, 2.7181, 'town'],
    ['Corbie', 49.9089, 2.5078, 'town'],
    ['Gommecourt', 50.1419, 2.6461, 'town'],
    ['Beaumont-Hamel', 50.0836, 2.6556, 'town'],
    ['Thiepval', 50.0542, 2.6889, 'ridge'],
    ['Pozières', 50.0400, 2.7244, 'ridge'],
    ['La Boisselle', 50.0206, 2.6956, 'town'],
    ['Fricourt', 49.9978, 2.7144, 'town'],
    ['Mametz', 49.9969, 2.7372, 'town'],
    ['Montauban', 50.0047, 2.7808, 'town'],
    ['Maricourt', 49.9806, 2.7850, 'town'],
    ['Combles', 50.0094, 2.8658, 'town'],
    ['Mametz Wood', 50.0156, 2.7525, 'wood'],
    ['High Wood', 50.0383, 2.7908, 'wood'],
    ['Delville Wood', 50.0267, 2.8125, 'wood'],
    ['Trônes Wood', 50.0086, 2.8178, 'wood'],
    ['Somme River', 49.935, 2.680, 'river'],
    ['Ancre', 49.965, 2.620, 'river'],
  ] as const).map(([name, lat, lon, kind]) => {
    const [x, z] = pt(lat, lon);
    return { name, x, z, kind };
  }),
];

/** Minimum distance from point (x, z) to a polyline. */
export function distanceToPolyline(x: number, z: number, poly: readonly [number, number][]): number {
  let best = Infinity;
  for (let i = 0; i < poly.length - 1; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    const d = Math.hypot(x - (ax + t * dx), z - (az + t * dz));
    if (d < best) best = d;
  }
  return best;
}

/**
 * Signed distance to the Spring 1916 Front Line (< 0 = Allied West/South, > 0 = German East/North).
 * Magnitude is the true shortest distance to the front-line polyline.
 */
export function frontLineOffset(x: number, z: number): number {
  let bestD = Infinity;
  let bestSign = 1;
  for (let i = 0; i < SOMME_FRONT_LINE.length - 1; i++) {
    const [ax, az] = SOMME_FRONT_LINE[i];
    const [bx, bz] = SOMME_FRONT_LINE[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    const px = ax + t * dx;
    const pz = az + t * dz;
    const d = Math.hypot(x - px, z - pz);
    if (d < bestD) {
      bestD = d;
      // Polyline runs north -> south (+Z); cross product > 0 is to the left (East / German side).
      const cross = (x - ax) * dz - (z - az) * dx;
      bestSign = cross >= 0 ? 1 : -1;
    }
  }
  return bestD * bestSign;
}

/** True if (x, z) lies inside the Somme River or Ancre channel. */
export function isSommeWater(x: number, z: number): boolean {
  return distanceToPolyline(x, z, SOMME_RIVER_PATH) < 72 || distanceToPolyline(x, z, ANCRE_RIVER_PATH) < 34;
}

/** Real-world Picardy DEM elevation (metres ASL) with soft drop at the outer edge of the 32 km world. */
export function sommeNaturalHeight(x: number, z: number, half: number): number {
  const h = sampleSommeDem(x, z, half);
  const r = Math.max(Math.abs(x), Math.abs(z)) / half;
  const edgeMask = 1 - smoothstep(0.95, 0.995, r);
  return h * edgeMask + -120 * (1 - edgeMask);
}

/** Deterministic PRNG so Somme landmarks are identical on every load. */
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
  new MeshStandardMaterial({ color, flatShading: true, roughness: 0.92, metalness: 0.04, ...extra });

/** Helper to lay an instanced ribbon along a polyline draped over terrain. */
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

/** Offset a polyline laterally by `offset` metres (positive = East/German side). */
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

/** The 3 German Drachen observation balloon sites behind the central Spring 1916 Somme front. */
export const SOMME_GERMAN_BALLOON_SITES = [
  { x: pt(50.056, 2.732)[0], z: pt(50.056, 2.732)[1], agl: 410, name: 'Thiepval Balloon' },
  { x: pt(50.030, 2.752)[0], z: pt(50.030, 2.752)[1], agl: 430, name: 'Pozières Balloon' },
  { x: pt(50.008, 2.775)[0], z: pt(50.008, 2.775)[1], agl: 395, name: 'Montauban Balloon' },
] as const;

/**
 * Build Spring 1916 Somme landmarks draped onto the real-world Picardy DEM:
 * - Real Somme River & Ancre River water ribbons + crossings
 * - Dead-straight D929 Roman road (Albert -> La Boisselle -> Pozières -> Bapaume)
 * - Historically placed Spring 1916 zig-zag trenches (with west-bulging Fricourt salient) & chalk parapets
 * - Modest Spring 1916 shell craters in No Man's Land
 * - Deciduous Picardy woods (Thiepval, Mametz, Delville, High Wood, Trônes Wood, & rear copses)
 * - Tethered Allied & German observation balloons
 * - Albert town & red-brick Basilica with the leaning Golden Virgin
 */
export function createSommeLandmarks(
  heightAt: (x: number, z: number) => number,
  includeGermanBalloons = true,
): Group {
  const root = new Group();
  root.name = 'somme-landmarks';
  const rand = mulberry32(191604);

  // 1. Somme River & Ancre tributary draped along their real valleys.
  const riverMat = new MeshStandardMaterial({
    color: 0x3b6f84,
    roughness: 0.35,
    metalness: 0.12,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  root.add(buildDrapedRibbon(SOMME_RIVER_PATH, heightAt, 110, 0.8, 0.5, 220, riverMat));
  root.add(buildDrapedRibbon(ANCRE_RIVER_PATH, heightAt, 46, 0.7, 0.45, 220, riverMat));

  // 2. D929 Albert -> Bapaume straight Roman road (classic RFC navigation landmark).
  const roadMat = mat(0x9a9280, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  root.add(buildDrapedRibbon(ALBERT_BAPAUME_ROAD, heightAt, 22, 0.5, 0.4, 240, roadMat));

  // 3. Zig-zag Allied & German front/support trenches with bright Picardy chalk parapets.
  const trenchDark = mat(0x2a241b, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 });
  const chalkLip = mat(0xdcd6c4, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -5 });
  const skipWater = (x: number, z: number) => isSommeWater(x, z);
  for (const off of [-420, -150, 150, 420]) {
    const line = offsetPolyline(SOMME_FRONT_LINE, off, 28, 160);
    root.add(buildDrapedRibbon(line, heightAt, 16, 0.6, 0.35, 160, chalkLip, skipWater));
    root.add(buildDrapedRibbon(line, heightAt, 6.5, 0.8, 0.55, 160, trenchDark, skipWater));
  }

  // 4. Shell craters along No Man's Land (Spring 1916 — lighter than July/August moonscape).
  const craterCount = 140;
  const craterRimMesh = new InstancedMesh(new CircleGeometry(1, 7).rotateX(-Math.PI / 2), chalkLip, craterCount);
  const craterPitMesh = new InstancedMesh(new CircleGeometry(1, 7).rotateX(-Math.PI / 2), trenchDark, craterCount);
  const m4 = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const s = new Vector3();
  const yAxis = new Vector3(0, 1, 0);

  let placedCraters = 0;
  for (let i = 0; i < craterCount * 2 && placedCraters < craterCount; i++) {
    const segIdx = Math.floor(rand() * (SOMME_FRONT_LINE.length - 1));
    const t = rand();
    const [ax, az] = SOMME_FRONT_LINE[segIdx];
    const [bx, bz] = SOMME_FRONT_LINE[segIdx + 1];
    const x = ax + (bx - ax) * t + (rand() - 0.5) * 560;
    const z = az + (bz - az) * t + (rand() - 0.5) * 560;
    if (isSommeWater(x, z)) continue;
    const y = heightAt(x, z);
    if (y <= 5) continue;
    const r = 6 + rand() * 11;
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    p.set(x, y + 0.35, z);
    s.set(r, 1, r);
    m4.compose(p, q, s);
    craterRimMesh.setMatrixAt(placedCraters, m4);
    p.y += 0.12;
    s.set(r * 0.6, 1, r * 0.6);
    m4.compose(p, q, s);
    craterPitMesh.setMatrixAt(placedCraters, m4);
    placedCraters++;
  }
  craterRimMesh.count = craterPitMesh.count = placedCraters;
  craterRimMesh.instanceMatrix.needsUpdate = true;
  craterPitMesh.instanceMatrix.needsUpdate = true;
  root.add(craterRimMesh, craterPitMesh);

  // 5. Deciduous Picardy woods at their real 1916 coordinates (rounded leafy crowns).
  const woodSpecs: [number, number, number, number][] = [
    [...pt(50.055, 2.671), 360, 42], // Thiepval Wood
    [...pt(50.0156, 2.7525), 540, 68], // Mametz Wood
    [...pt(50.0267, 2.8125), 480, 58], // Delville Wood
    [...pt(50.0383, 2.7908), 440, 52], // High Wood (Bois des Fourcaux)
    [...pt(50.0086, 2.8178), 380, 44], // Trônes Wood
    [...pt(50.017, 2.773), 340, 38], // Bernafay Wood
    [...pt(50.068, 2.585), 520, 48], // Allied rear wood (Bouzincourt / Senlis)
    [...pt(49.965, 2.555), 500, 46], // Allied Ancre valley wood
    [...pt(50.075, 2.885), 520, 48], // German rear wood (south of Bapaume)
  ];
  const treePositions: { x: number; y: number; z: number; h: number }[] = [];
  for (const [wx, wz, rad, count] of woodSpecs) {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * rad;
      const x = wx + Math.cos(a) * d;
      const z = wz + Math.sin(a) * d;
      if (isSommeWater(x, z)) continue;
      const y = heightAt(x, z);
      if (y <= 5) continue;
      treePositions.push({ x, y, z, h: 12 + rand() * 8 });
    }
  }
  const trunks = new InstancedMesh(new CylinderGeometry(0.9, 1.3, 1, 5), mat(0x5a432d), treePositions.length);
  const crowns = new InstancedMesh(new DodecahedronGeometry(6.2, 0), mat(0x3e6830), treePositions.length);
  treePositions.forEach((t, i) => {
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    p.set(t.x, t.y + t.h * 0.28, t.z);
    s.set(1, t.h * 0.56, 1);
    m4.compose(p, q, s);
    trunks.setMatrixAt(i, m4);
    p.set(t.x, t.y + t.h * 0.72, t.z);
    const sc = 0.85 + (t.h - 12) * 0.05;
    s.set(sc * 1.1, sc * 0.88, sc * 1.1);
    m4.compose(p, q, s);
    crowns.setMatrixAt(i, m4);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  root.add(trunks, crowns);

  // 6. Observation balloons (Allied Caquot / German Drachen) behind both lines.
  const balloons: [number, number, number, number][] = [
    [...pt(50.070, 2.615), 400, 0xc8ccd0], // Allied NW (behind Beaumont-Hamel)
    [...pt(50.015, 2.635), 420, 0xc8ccd0], // Allied centre (near Albert)
    [...pt(49.960, 2.740), 390, 0xc8ccd0], // Allied south (near Bray)
    ...(includeGermanBalloons
      ? SOMME_GERMAN_BALLOON_SITES.map((s): [number, number, number, number] => [s.x, s.z, s.agl, 0xc4a86b])
      : []),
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

  // 7. Albert town & red-brick Basilica Notre-Dame de Brebières with its leaning Golden Virgin!
  const [albertX, albertZ] = pt(50.0044, 2.6481);
  const albertY = heightAt(albertX, albertZ);
  if (albertY > 5) {
    const town = new Group();
    town.position.set(albertX, albertY, albertZ);
    const brick = mat(0x9b5442);
    const roofMat = mat(0x4b4a4e);
    const stone = mat(0xc7bda9);
    town.add(new Mesh(new BoxGeometry(22, 18, 48), brick).translateY(9));
    town.add(new Mesh(new BoxGeometry(12, 62, 12), brick).translateY(31).translateZ(-24));
    town.add(new Mesh(new ConeGeometry(9.5, 16, 4).rotateY(Math.PI / 4), roofMat).translateY(68).translateZ(-24));
    const virgin = new Mesh(new CylinderGeometry(0.9, 1.3, 8, 6), mat(0xe8bd3c, { metalness: 0.65, roughness: 0.3 }));
    virgin.position.set(2.5, 76, -24);
    virgin.rotation.z = -1.1; // famous near-horizontal lean since Jan 1915!
    town.add(virgin);

    for (let i = 0; i < 24; i++) {
      const a = rand() * Math.PI * 2;
      const d = 45 + rand() * 190;
      const hx = Math.cos(a) * d;
      const hz = Math.sin(a) * d;
      const hy = heightAt(albertX + hx, albertZ + hz) - albertY;
      const w = 10 + rand() * 8;
      const l = 14 + rand() * 10;
      const h = 6 + rand() * 5;
      const house = new Group();
      house.position.set(hx, hy, hz);
      house.rotation.y = rand() * Math.PI;
      house.add(new Mesh(new BoxGeometry(w, h, l), i % 2 ? stone : brick).translateY(h / 2));
      house.add(new Mesh(new ConeGeometry(w * 0.78, 4.5, 4).rotateY(Math.PI / 4), roofMat).translateY(h + 2.2));
      town.add(house);
    }
    root.add(town);
  }

  // 8. Bridges across the Somme River at Bray-sur-Somme, Curlu, and Corbie.
  const bridgeMat = mat(0x7c6a56);
  for (const [lat, lon] of [
    [49.939, 2.721], // Bray-sur-Somme
    [49.961, 2.815], // Curlu
    [49.908, 2.509], // Corbie
  ]) {
    const [bx, bz] = pt(lat, lon);
    const by = heightAt(bx, bz);
    const bridge = new Mesh(new BoxGeometry(14, 3.5, 145), bridgeMat);
    bridge.position.set(bx, by + 2.2, bz);
    root.add(bridge);
  }

  return root;
}
