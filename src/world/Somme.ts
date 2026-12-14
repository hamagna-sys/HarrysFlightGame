import {
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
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
import { fbm } from './noise';

/**
 * Somme Sector — Spring 1916 (Picardy, France).
 *
 * Geography (32 km × 32 km, north = -Z, east = +X):
 * - West (-X): Allied (British RFC / French) side — Bertangles/Albert grass strip, Albert Basilica.
 * - Centre (x ≈ 0..+1200): The Front Line & No Man's Land curving east around the Fricourt/Mametz salient.
 * - East (+X): German side — Thiepval & Pozières chalk ridges, Delville/High Woods, Bapaume grass strip.
 * - South (z ≈ +3200): The winding Somme River valley flowing east-to-west, joined by the Ancre tributary.
 */

export const SOMME_ALLIED_FIELD: Airfield = {
  name: 'Bertangles (RFC)',
  x: -5400,
  z: 600,
  heading: Math.PI / 2, // east, towards the front line
  length: 900,
  width: 120,
};

export const SOMME_GERMAN_FIELD: Airfield = {
  name: 'Bapaume (German)',
  x: 5600,
  z: -1400,
  heading: -Math.PI / 2, // west, towards the front line
  length: 900,
  width: 120,
};

/** Z-coordinate of the meandering Somme River across the southern sector (flows east -> west). */
export function sommeRiverZ(x: number): number {
  return 3400 + 680 * Math.sin(x / 2300 + 0.4) + 290 * Math.cos(x / 1050 - 0.6);
}

/** X-coordinate of the Ancre stream flowing NE -> SW through Albert to join the Somme. */
export function ancreStreamX(z: number): number {
  return -2100 - (z + 800) * 0.42 + 260 * Math.sin(z / 1300);
}

/**
 * X-coordinate of the Spring 1916 Front Line (No Man's Land centre).
 * Curves east around the Fricourt / Mametz salient (z ≈ 1200) and west near Thiepval (z ≈ -2400).
 */
export function frontLineX(z: number): number {
  const fricourtSalient = 1050 * Math.exp(-(((z - 1200) / 1450) ** 2));
  const thiepvalBend = -480 * Math.exp(-(((z + 2400) / 1700) ** 2));
  const meander = 220 * Math.sin(z / 1600) + 110 * Math.cos(z / 680);
  return 150 + fricourtSalient + thiepvalBend + meander;
}

/** Signed east-west offset from the Front Line (< 0 = Allied West, > 0 = German East). */
export function frontLineOffset(x: number, z: number): number {
  return x - frontLineX(z);
}

/** Rolling Picardy chalk downs with the Somme River valley and Ancre stream carved in. */
export function sommeNaturalHeight(x: number, z: number, half: number): number {
  // Gentle rolling Picardy chalk hills (roughly 65-145 m).
  const hills = fbm(x / 4800 + 3.1, z / 4800 - 1.7, 4, 1916);
  const detail = fbm(x / 1600 - 4.2, z / 1600 + 2.5, 3, 1917);
  // Subtle Pozières / Thiepval high ground on the German side of the line.
  const ridgeBoost = 28 * smoothstep(-400, 2600, frontLineOffset(x, z)) * smoothstep(2800, -4000, z);
  let h = 58 + hills * 78 + (detail - 0.5) * 20 + ridgeBoost;

  // Carve the winding Somme River valley (wide marshy valley with water at y = 0).
  const dSomme = Math.abs(z - sommeRiverZ(x));
  const sommeValley = 1 - smoothstep(140, 1100, dSomme);
  const sommeChannel = 1 - smoothstep(75, 195, dSomme);
  h = h * (1 - sommeValley * 0.82) + 14 * (sommeValley * 0.82);
  h = h * (1 - sommeChannel) + -9 * sommeChannel;

  // Carve the Ancre tributary north of the Somme.
  if (z < sommeRiverZ(x) + 120) {
    const dAncre = Math.abs(x - ancreStreamX(z));
    const ancreValley = 1 - smoothstep(70, 520, dAncre);
    const ancreChannel = 1 - smoothstep(38, 105, dAncre);
    h = h * (1 - ancreValley * 0.65) + 18 * (ancreValley * 0.65);
    h = h * (1 - ancreChannel) + -5 * ancreChannel;
  }

  // Soft drop to sea only at the very edge of the 32 km world.
  const r = Math.max(Math.abs(x), Math.abs(z)) / half;
  const edgeMask = 1 - smoothstep(0.93, 0.99, r);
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

/**
 * Build Spring 1916 Somme landmarks draped onto the terrain:
 * - Zig-zag Allied & German front-line and support trenches with white Picardy chalk parapets
 * - Shell craters across No Man's Land
 * - Instanced Picardy woods (Thiepval, Mametz, Delville, High Wood, and rear copses)
 * - Observation balloons (Allied & German) on tether cables
 * - Albert village & red-brick Basilica with the leaning Golden Virgin
 * - Wooden/stone bridges across the Somme River
 */
export function createSommeLandmarks(heightAt: (x: number, z: number) => number): Group {
  const root = new Group();
  root.name = 'somme-landmarks';
  const rand = mulberry32(191604);

  // 1. Zig-zag trench lines (front + support on both Allied and German sides).
  const trenchDark = mat(0x2a241b, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  const chalkLip = mat(0xd8d1be, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 });
  const offsets = [-460, -170, 170, 460]; // Allied support, Allied front, German front, German support
  const trenchSegs: { x: number; y: number; z: number; len: number; yaw: number; pitch: number }[] = [];

  for (const off of offsets) {
    const step = 150;
    let prevX = 0;
    let prevZ = 0;
    let hasPrev = false;
    for (let z = -10500; z <= 10500; z += step) {
      const zig = ((Math.round(z / step) % 2 === 0 ? 1 : -1) * 34);
      const x = frontLineX(z) + off + zig;
      const y = heightAt(x, z);
      // Skip where the line crosses the Somme River channel.
      if (y <= 2) {
        hasPrev = false;
        continue;
      }
      if (hasPrev) {
        const py = heightAt(prevX, prevZ);
        const dx = x - prevX;
        const dy = y - py;
        const dz = z - prevZ;
        const horiz = Math.hypot(dx, dz);
        const len = Math.hypot(horiz, dy);
        trenchSegs.push({
          x: (x + prevX) / 2,
          y: (y + py) / 2 + 0.35,
          z: (z + prevZ) / 2,
          len: len + 6,
          yaw: Math.atan2(dx, dz),
          pitch: -Math.atan2(dy, horiz),
        });
      }
      prevX = x;
      prevZ = z;
      hasPrev = true;
    }
  }

  const m4 = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const s = new Vector3();
  const qYaw = new Quaternion();
  const qPitch = new Quaternion();
  const yAxis = new Vector3(0, 1, 0);
  const xAxis = new Vector3(1, 0, 0);

  const chalkMesh = new InstancedMesh(new BoxGeometry(18, 0.7, 1), chalkLip, trenchSegs.length);
  const darkMesh = new InstancedMesh(new BoxGeometry(7.5, 0.9, 1), trenchDark, trenchSegs.length);
  trenchSegs.forEach((seg, i) => {
    qYaw.setFromAxisAngle(yAxis, seg.yaw);
    qPitch.setFromAxisAngle(xAxis, seg.pitch);
    q.copy(qYaw).multiply(qPitch);
    p.set(seg.x, seg.y, seg.z);
    s.set(1, 1, seg.len);
    m4.compose(p, q, s);
    chalkMesh.setMatrixAt(i, m4);
    p.y += 0.2;
    m4.compose(p, q, s);
    darkMesh.setMatrixAt(i, m4);
  });
  chalkMesh.instanceMatrix.needsUpdate = true;
  darkMesh.instanceMatrix.needsUpdate = true;
  root.add(chalkMesh, darkMesh);

  // 2. Shell craters scattered through No Man's Land.
  const craterCount = 220;
  const craterRimMesh = new InstancedMesh(new CircleGeometry(1, 7).rotateX(-Math.PI / 2), chalkLip, craterCount);
  const craterPitMesh = new InstancedMesh(new CircleGeometry(1, 7).rotateX(-Math.PI / 2), trenchDark, craterCount);
  let placedCraters = 0;
  for (let i = 0; i < craterCount * 2 && placedCraters < craterCount; i++) {
    const z = (rand() - 0.5) * 19000;
    const x = frontLineX(z) + (rand() - 0.5) * 820;
    const y = heightAt(x, z);
    if (y <= 3) continue;
    const r = 7 + rand() * 14;
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    p.set(x, y + 0.35, z);
    s.set(r, 1, r);
    m4.compose(p, q, s);
    craterRimMesh.setMatrixAt(placedCraters, m4);
    p.y += 0.12;
    s.set(r * 0.62, 1, r * 0.62);
    m4.compose(p, q, s);
    craterPitMesh.setMatrixAt(placedCraters, m4);
    placedCraters++;
  }
  craterRimMesh.count = craterPitMesh.count = placedCraters;
  craterRimMesh.instanceMatrix.needsUpdate = true;
  craterPitMesh.instanceMatrix.needsUpdate = true;
  root.add(craterRimMesh, craterPitMesh);

  // 3. Instanced Picardy woods (Thiepval Wood, Mametz Wood, Delville Wood, High Wood, & rear copses).
  const woodCentres: [number, number, number, number][] = [
    [-600, -2400, 420, 48], // Thiepval Wood
    [1350, 900, 520, 60], // Mametz Wood
    [2550, 200, 460, 52], // Delville Wood
    [2900, -1150, 440, 48], // High Wood
    [2200, 1750, 380, 40], // Trônes Wood
    [-3400, -2600, 460, 42], // Allied rear copse NW
    [-4200, 2200, 420, 36], // Allied river wood
    [4300, 1400, 460, 42], // German rear wood SE
    [3800, -3400, 480, 44], // German rear wood NE
  ];
  const treePositions: { x: number; y: number; z: number; h: number }[] = [];
  for (const [wx, wz, rad, count] of woodCentres) {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * rad;
      const x = wx + Math.cos(a) * d;
      const z = wz + Math.sin(a) * d;
      const y = heightAt(x, z);
      if (y <= 4) continue;
      treePositions.push({ x, y, z, h: 11 + rand() * 9 });
    }
  }
  const trunks = new InstancedMesh(new CylinderGeometry(0.9, 1.3, 1, 5), mat(0x5a432d), treePositions.length);
  const crowns = new InstancedMesh(new ConeGeometry(5.5, 1, 6), mat(0x3a612d), treePositions.length);
  treePositions.forEach((t, i) => {
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    p.set(t.x, t.y + t.h * 0.25, t.z);
    s.set(1, t.h * 0.5, 1);
    m4.compose(p, q, s);
    trunks.setMatrixAt(i, m4);
    p.set(t.x, t.y + t.h * 0.72, t.z);
    s.set(0.8 + (t.h - 11) * 0.05, t.h * 0.72, 0.8 + (t.h - 11) * 0.05);
    m4.compose(p, q, s);
    crowns.setMatrixAt(i, m4);
  });
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  root.add(trunks, crowns);

  // 4. Observation balloons (Caquot / Drachen) floating behind both lines on tether cables.
  const balloons: [number, number, number, number][] = [
    [-2200, -2800, 390, 0xc8ccd0], // Allied silver-grey
    [-2100, 400, 420, 0xc8ccd0],
    [-2500, 2600, 380, 0xc8ccd0],
    [2600, -2600, 410, 0xc4a86b], // German ochre-buff
    [2900, 600, 430, 0xc4a86b],
    [2400, 2900, 390, 0xc4a86b],
  ];
  const cableMat = mat(0x282828);
  for (const [bx, bz, agl, hex] of balloons) {
    const gy = heightAt(bx, bz);
    if (gy <= 2) continue;
    const bMat = mat(hex);
    const g = new Group();
    g.position.set(bx, gy + agl, bz);
    const body = new Mesh(new SphereGeometry(11, 10, 8), bMat);
    body.scale.set(0.95, 0.95, 2.35);
    g.add(body);
    // Stabilising tail fins.
    for (let k = 0; k < 3; k++) {
      const fin = new Mesh(new BoxGeometry(1.5, 9, 11), bMat);
      const a = (k * Math.PI * 2) / 3;
      fin.position.set(Math.sin(a) * 8, Math.cos(a) * 8, 17);
      fin.rotation.z = -a;
      g.add(fin);
    }
    // Tether cable down to the ground.
    const cable = new Mesh(new CylinderGeometry(0.18, 0.18, agl, 4), cableMat);
    cable.position.set(0, -agl / 2, 0);
    g.add(cable);
    root.add(g);
  }

  // 5. Albert town & the famous red-brick Albert Basilica with its leaning Golden Virgin statue!
  const albertX = -2550;
  const albertZ = -700;
  const albertY = heightAt(albertX, albertZ);
  if (albertY > 4) {
    const town = new Group();
    town.position.set(albertX, albertY, albertZ);
    const brick = mat(0x9b5442);
    const roofMat = mat(0x4b4a4e);
    const stone = mat(0xc7bda9);
    // Basilica nave + tall 70 m bell tower.
    town.add(new Mesh(new BoxGeometry(22, 18, 48), brick).translateY(9));
    town.add(new Mesh(new BoxGeometry(12, 62, 12), brick).translateY(31).translateZ(-24));
    town.add(new Mesh(new ConeGeometry(9.5, 16, 4).rotateY(Math.PI / 4), roofMat).translateY(68).translateZ(-24));
    // Leaning Golden Virgin statue atop the damaged spire!
    const virgin = new Mesh(new CylinderGeometry(0.9, 1.3, 8, 6), mat(0xe8bd3c, { metalness: 0.65, roughness: 0.3 }));
    virgin.position.set(2.5, 76, -24);
    virgin.rotation.z = -1.1; // famous near-horizontal lean!
    town.add(virgin);

    // Surrounding Picardy brick houses.
    for (let i = 0; i < 22; i++) {
      const a = rand() * Math.PI * 2;
      const d = 45 + rand() * 170;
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

  // 6. Bridges spanning the Somme River valley at 3 crossings.
  const bridgeMat = mat(0x7c6a56);
  for (const bx of [-3600, -600, 3200]) {
    const bz = sommeRiverZ(bx);
    const bridge = new Mesh(new BoxGeometry(14, 3.5, 290), bridgeMat);
    bridge.position.set(bx, 3.5, bz);
    root.add(bridge);
  }

  return root;
}
