import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { add, bar, loft, type LoftStation, mat, named, roundel } from './parts';
import { buildWW2Pilot, type CamoPattern, catmullRom2, refineCamo } from './ww2Parts';

/**
 * Supermarine Spitfire Mk Ia (Battle of Britain, 1940), built 100% from unique
 * Spitfire-specific geometry (nose -Z, top +Y, right wing +X, metres).
 *
 * Matched to classic X4009 / AZ-Q & P9386 / QV-K side profiles:
 * - Tall slender teardrop/egg fuselage with flat-topped Merlin cowling, deep rounded
 *   Sky chin cowl, and integrated flat dorsal spine tapering cleanly to the fin.
 * - Short matte-black bullet spinner + 3-blade De Havilland prop with yellow tips.
 * - Continuous Mitchell elliptical low wing (NACA 2213->2205) & elliptical tailplane.
 * - 3-piece Mk Ia canopy: flat armored windscreen, proud blown bubble sliding hood that
 *   overlaps the raised rear fairing, and small flush rear-quarter windows in that fairing.
 * - Broad semicircular D-shaped vertical fin & bulbous rounded rudder overhanging
 *   below the tailplane, tall forward-red RAF fin flash, and Type A1 fuselage roundel.
 */

// Exact enemy-livery keys in src/aircraft/livery.ts:
// 0x6b563c (Dark Earth), 0x435036 (Dark Green), 0xbecdb4 (Sky), 0x1b3466 (Blue), 0xa82424 (Red)
const DARK_EARTH = 0x6b563c;
const DARK_GREEN = 0x435036;
const SKY = 0xbecdb4;
const BLACK_SPINNER = 0x1f2123;
const ROUNDEL_BLUE = 0x1b3466;
const ROUNDEL_WHITE = 0xf2f0e6;
const ROUNDEL_RED = 0xa82424;
const ROUNDEL_YELLOW = 0xd8a820;
const COCKPIT_GREY_GREEN = 0x6f7f6d;

const EYE = new Vector3(0, 0.86, 0.08);
const WING_Y = -0.24;
const DIHEDRAL = (6.0 * Math.PI) / 180; // iconic Spitfire 6° dihedral

// ---------------------------------------------------------------------------
// Spitfire-only procedural geometry builders
// ---------------------------------------------------------------------------

/**
 * 14-point Spitfire egg/teardrop fuselage cross-section (anticlockwise seen from +Z).
 * Narrow upper crown (`crownScale`), fuller rounded mid-cheeks, and pinched lower keel.
 */
function spitSection(
  z: number,
  hw: number,
  yBot: number,
  yTop: number,
  crownScale = 0.78,
  chinFullness = 1.0,
): LoftStation {
  const yc = (yBot + yTop) * 0.5;
  const hh = (yTop - yBot) * 0.5;
  const n = 14;
  const points: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    // Start near bottom keel (-90° + step/2) going anticlockwise (+X -> +Y -> -X -> -Y)
    const a = -Math.PI / 2 + ((i + 0.5) * Math.PI * 2) / n;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    let x = ca * hw;
    let y = yc + sa * hh;
    if (sa > 0) {
      // Gently tapered slender upper deck (classic Spitfire upper teardrop).
      x *= 1 - (1 - crownScale) * Math.pow(sa, 1.45);
    } else {
      // Slightly fuller chin forward, pinched keel aft.
      x *= 1 + (chinFullness - 1) * Math.pow(-sa, 1.2);
    }
    points.push([x, y]);
  }
  return { z, points };
}

/**
 * RAF Battle of Britain A-scheme on upper surfaces: broad, softly curving Dark Green and
 * Dark Earth patches (a few per wing), sampled per point so the edges come out smooth.
 */
const spitWingWave = (x: number, z: number) =>
  Math.sin(x * 0.95 + z * 0.7 + 0.45) +
  0.6 * Math.sin(-x * 0.5 + z * 1.3 + 1.7) +
  0.35 * Math.sin(x * 1.9 - z * 0.4 + 0.3) -
  0.05;
function spitWingCamo(x: number, z: number): number {
  return spitWingWave(x, z) >= 0 ? DARK_GREEN : DARK_EARTH;
}

/** Flowing RAF A-scheme camouflage on fuselage flanks and spine (different on each side). */
const spitFuselageWave = (z: number, y: number, s: number) =>
  Math.sin(z * 1.25 + y * 1.6 + s * 0.9) + 0.5 * Math.sin(z * 0.6 - y * 2.2 + 1.3);
function spitFuselageCamo(z: number, y: number, isRight: boolean): number {
  return spitFuselageWave(z, y, isRight ? 1 : -1) >= 0 ? DARK_GREEN : DARK_EARTH;
}

const SPIT_CAMO = [DARK_GREEN, DARK_EARTH];
const spitSurfaceCamo: CamoPattern = {
  fields: [(x, _y, z) => spitWingWave(x, z)],
  colorOf: ([green]) => (green ? DARK_GREEN : DARK_EARTH),
};
const spitFuselagePattern: CamoPattern = {
  fields: [(x) => x, (_x, y, z) => spitFuselageWave(z, y, 1), (_x, y, z) => spitFuselageWave(z, y, -1)],
  colorOf: ([right, greenR, greenL]) => ((right ? greenR : greenL) ? DARK_GREEN : DARK_EARTH),
};

/** Repaint a vertex-coloured surface mesh with smooth-edged wing camouflage. */
function smoothCamo<T extends Mesh | Group>(o: T): T {
  const mesh = (o instanceof Mesh ? o : o.children[0]) as Mesh;
  const offset = o instanceof Mesh ? undefined : o.position.clone();
  mesh.geometry = refineCamo(mesh.geometry, SPIT_CAMO, spitSurfaceCamo, { offset });
  return o;
}

/** True elliptical Mitchell wing planform for half-span `halfSpan` at spanwise `s`. */
function spitEllipseChord(s: number, halfSpan: number): { leZ: number; teZ: number } {
  const u = Math.min(0.996, s / halfSpan);
  const f = Math.sqrt(Math.max(0.002, 1 - u * u));
  // Straight-ish leading edge sweep with fuller trailing-edge ellipse (true Spitfire planform).
  const leZ = -0.30 - 0.82 * Math.pow(f, 0.92);
  const teZ = -0.26 + 1.48 * Math.pow(f, 1.06);
  return { leZ, teZ };
}

/** Watertight cambered NACA 2213->2205 Spitfire wing mesh with per-face vertex colours. */
function buildSpitfireWing(
  stations: { span: number; leZ: number; teZ: number; thick: number; yOff: number; teThick?: number }[],
  side: 1 | -1,
  camber: number,
  colorFn: (x: number, z: number, isUpper: boolean) => number,
): Mesh {
  const T = [0.0, 0.07, 0.20, 0.40, 0.64, 0.84, 1.0];
  const naca = (t: number, th: number) => {
    const ct = Math.max(0.0001, t);
    return 5 * th * (0.2969 * Math.sqrt(ct) - 0.126 * ct - 0.3516 * ct * ct + 0.2843 * ct ** 3 - 0.1015 * ct ** 4);
  };
  const ringOf = (st: typeof stations[0], x: number): [number, number, number][] => {
    const chord = Math.max(0.05, st.teZ - st.leZ);
    const teH = Math.max(0.005, (st.teThick ?? 0.012) * 0.5);
    const pts: [number, number, number][] = [[x, st.yOff, st.leZ]];
    for (let i = 1; i < T.length - 1; i++) {
      const t = T[i];
      const yc = camber * chord * 4 * t * (1 - t);
      pts.push([x, st.yOff + yc + naca(t, st.thick), st.leZ + t * chord]);
    }
    pts.push([x, st.yOff + teH, st.teZ], [x, st.yOff - teH, st.teZ]);
    for (let i = T.length - 2; i >= 1; i--) {
      const t = T[i];
      const yc = camber * chord * 4 * t * (1 - t);
      pts.push([x, st.yOff + yc - naca(t, st.thick) * 0.7, st.leZ + t * chord]);
    }
    return pts;
  };

  const ordered =
    side === 1
      ? stations.map((st) => ({ st, x: st.span }))
      : [...stations].reverse().map((st) => ({ st, x: -st.span }));
  const rings = ordered.map(({ st, x }) => ringOf(st, x));
  const rl = rings[0].length;
  const pos: number[] = [];
  const col: number[] = [];
  const c3 = new Color();
  const tri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], hex: number) => {
    pos.push(...a, ...b, ...c);
    c3.setHex(hex);
    for (let k = 0; k < 3; k++) col.push(c3.r, c3.g, c3.b);
  };

  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    const midX = (ordered[i].x + ordered[i + 1].x) * 0.5;
    for (let j = 0; j < rl; j++) {
      const jn = (j + 1) % rl;
      const a = r0[j], b = r0[jn], c = r1[jn], d = r1[j];
      const midZ = (a[2] + b[2] + c[2] + d[2]) * 0.25;
      const hex = colorFn(midX, midZ, j <= 5);
      tri(a, b, c, hex);
      tri(a, c, d, hex);
    }
  }
  // End caps
  for (const [ring, flip, xEnd] of [
    [rings[0], true, ordered[0].x],
    [rings[rings.length - 1], false, ordered[ordered.length - 1].x],
  ] as const) {
    const cx = ring.reduce((acc, p) => acc + p[0], 0) / rl;
    const cy = ring.reduce((acc, p) => acc + p[1], 0) / rl;
    const cz = ring.reduce((acc, p) => acc + p[2], 0) / rl;
    const hex = colorFn(xEnd, cz, true);
    for (let j = 0; j < rl; j++) {
      const jn = (j + 1) % rl;
      if (flip) tri([cx, cy, cz], ring[jn], ring[j], hex);
      else tri([cx, cy, cz], ring[j], ring[jn], hex);
    }
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return new Mesh(geo, mat(0xffffff, { vertexColors: true, roughness: 0.72, metalness: 0.12 }));
}

/** Hinged Spitfire control surface (aileron, split flap, or elevator) pivoted at its hinge line. */
function buildSpitControl(
  name: string,
  inPt: [number, number],
  outPt: [number, number],
  depthIn: number,
  depthOut: number,
  thickIn: number,
  thickOut: number,
  yIn: number,
  yOut: number,
  topColor: number,
  botColor: number,
): Group {
  const pivot = named(new Group(), name);
  const hx = (inPt[0] + outPt[0]) * 0.5;
  const hz = (inPt[1] + outPt[1]) * 0.5;
  const hy = (yIn + yOut) * 0.5;
  pivot.position.set(hx, hy, hz);

  const mkRing = (x: number, y: number, z: number, depth: number, th: number): [number, number, number][] => [
    [x, y, z - th * 0.3],
    [x, y + th * 0.48, z + depth * 0.08],
    [x, y + th * 0.3, z + depth * 0.55],
    [x, y + 0.005, z + depth],
    [x, y - 0.005, z + depth],
    [x, y - th * 0.28, z + depth * 0.55],
    [x, y - th * 0.44, z + depth * 0.08],
  ];

  const rIn = mkRing(inPt[0] - hx, yIn - hy, inPt[1] - hz, depthIn, thickIn);
  const rOut = mkRing(outPt[0] - hx, yOut - hy, outPt[1] - hz, depthOut, thickOut);
  const [r0, r1] = inPt[0] < outPt[0] ? [rIn, rOut] : [rOut, rIn];
  const n = r0.length;
  const pos: number[] = [];
  const col: number[] = [];
  const c3 = new Color();
  const tri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], hex: number) => {
    pos.push(...a, ...b, ...c);
    c3.setHex(hex);
    for (let k = 0; k < 3; k++) col.push(c3.r, c3.g, c3.b);
  };
  for (let j = 0; j < n; j++) {
    const jn = (j + 1) % n;
    const hex = j <= 2 ? topColor : botColor;
    tri(r0[j], r0[jn], r1[jn], hex);
    tri(r0[j], r1[jn], r1[j], hex);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  pivot.add(new Mesh(geo, mat(0xffffff, { vertexColors: true, roughness: 0.72, metalness: 0.12 })));
  return pivot;
}

/** Symmetrical vertical airfoil loft for the iconic semicircular Spitfire fin and rounded rudder. */
function buildSpitVerticalFin(
  stations: { y: number; leZ: number; teZ: number; thick: number; teThick?: number }[],
  colorFn: (seg: number) => number,
): Mesh {
  const T = [0, 0.14, 0.36, 0.65, 1.0];
  const half = (t: number, th: number) =>
    5 * th * (0.2969 * Math.sqrt(Math.max(0.0001, t)) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1015 * t ** 4);
  const rings = stations.map((st) => {
    const ch = Math.max(0.05, st.teZ - st.leZ);
    const teH = Math.max(0.005, (st.teThick ?? 0.012) * 0.5);
    const pts: [number, number, number][] = [[0, st.y, st.leZ]];
    for (let i = 1; i < T.length - 1; i++) pts.push([half(T[i], st.thick), st.y, st.leZ + T[i] * ch]);
    pts.push([teH, st.y, st.teZ], [-teH, st.y, st.teZ]);
    for (let i = T.length - 2; i >= 1; i--) pts.push([-half(T[i], st.thick), st.y, st.leZ + T[i] * ch]);
    return pts;
  });
  const rl = rings[0].length;
  const pos: number[] = [];
  const col: number[] = [];
  const c3 = new Color();
  const tri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], hex: number) => {
    pos.push(...a, ...b, ...c);
    c3.setHex(hex);
    for (let k = 0; k < 3; k++) col.push(c3.r, c3.g, c3.b);
  };
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i], r1 = rings[i + 1];
    const hex = colorFn(i);
    for (let j = 0; j < rl; j++) {
      const jn = (j + 1) % rl;
      tri(r0[j], r0[jn], r1[jn], hex);
      tri(r0[j], r1[jn], r1[j], hex);
    }
  }
  // Top crown cap
  const top = rings[rings.length - 1];
  const cz = top.reduce((s, p) => s + p[2], 0) / rl;
  const topHex = colorFn(rings.length - 2);
  for (let j = 0; j < rl; j++) tri([0, top[0][1], cz], top[j], top[(j + 1) % rl], topHex);

  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return new Mesh(geo, mat(0xffffff, { vertexColors: true, roughness: 0.72, metalness: 0.12 }));
}

function quadPane(
  g: Group,
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  d: [number, number, number],
  m: MeshStandardMaterial,
) {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  geo.computeVertexNormals();
  g.add(new Mesh(geo, m));
}

function triPane(
  g: Group,
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  m: MeshStandardMaterial,
) {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...c], 3));
  geo.computeVertexNormals();
  g.add(new Mesh(geo, m));
}

/** RAF fin flash with RED ALWAYS FORWARD toward the nose. */
function spitFinFlash(w: number, h: number, side: 1 | -1): Group {
  const g = new Group();
  const stripes: [number, number][] = [
    [-w / 3, side === 1 ? ROUNDEL_RED : ROUNDEL_BLUE],
    [0, ROUNDEL_WHITE],
    [w / 3, side === 1 ? ROUNDEL_BLUE : ROUNDEL_RED],
  ];
  for (const [x, hex] of stripes) {
    const m = new Mesh(
      new PlaneGeometry(w / 3 + 0.003, h),
      mat(hex, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }),
    );
    m.position.set(x, 0, 0.002);
    g.add(m);
  }
  return g;
}

export function createSpitfireMkIa(): Group {
  const root = new Group();
  root.name = 'spitfire-mk1a';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const greenMat = mat(DARK_GREEN, { roughness: 0.72, metalness: 0.1 });
  const earthMat = mat(DARK_EARTH, { roughness: 0.74, metalness: 0.1 });
  const skyMat = mat(SKY, { roughness: 0.74, metalness: 0.08 });
  const darkMetal = mat(0x222426, { roughness: 0.45, metalness: 0.55 });
  const chromeMat = mat(0xc2c8cc, { roughness: 0.25, metalness: 0.72 });

  // -------------------------------------------------------------------------
  // 1. Slender teardrop Spitfire fuselage with integrated straight dorsal spine
  // -------------------------------------------------------------------------
  const fuseStations: LoftStation[] = [
    spitSection(-3.32, 0.30, -0.22, 0.36, 0.88, 1.06), // spinner backplate
    spitSection(-2.85, 0.37, -0.35, 0.46, 0.84, 1.12), // deep rounded Merlin chin cowl
    spitSection(-2.22, 0.42, -0.44, 0.51, 0.80, 1.10), // full chin cowl & exhaust flank
    spitSection(-1.42, 0.44, -0.46, 0.53, 0.78, 1.04), // forward fuel tank deck
    spitSection(-0.62, 0.44, -0.46, 0.53, 0.76, 1.00), // windscreen base
    spitSection(-0.28, 0.41, -0.46, 0.47, 0.78, 0.98), // dipped cockpit sill
    spitSection(0.22, 0.395, -0.445, 0.49, 0.76, 0.96), // aft cockpit sill (behind the pilot's back)
    // Rear fairing rises under the back of the hood, staying just below eye level so the
    // pilot can still look back over it.
    spitSection(0.36, 0.39, -0.44, 0.79, 0.66, 0.95),
    spitSection(0.78, 0.38, -0.42, 0.77, 0.62, 0.94),  // straight dorsal spine
    spitSection(1.66, 0.33, -0.34, 0.69, 0.56, 0.90),  // fuselage roundel bay
    spitSection(2.65, 0.24, -0.24, 0.56, 0.52, 0.88),  // slender aft taper
    spitSection(3.55, 0.15, -0.14, 0.42, 0.50, 0.88),  // approaching fin fillet
    spitSection(4.24, 0.08, -0.06, 0.28, 0.56, 0.90),  // tailplane root
    spitSection(4.56, 0.04, -0.02, 0.16, 0.70, 0.95),  // rudder post
  ];
  const fuseGeo = loft(fuseStations, (seg, edge) => {
    const s0 = fuseStations[seg];
    const s1 = fuseStations[seg + 1];
    const midZ = (s0.z + s1.z) * 0.5;
    const n = s0.points.length;
    const p0 = s0.points[edge % n];
    const p1 = s0.points[(edge + 1) % n];
    const midY = (p0[1] + p1[1]) * 0.5;
    const midX = (p0[0] + p1[0]) * 0.5;
    // Lower Sky demarcation rises higher under the chin cowl, low & crisp aft.
    const isBelly = midZ < -1.95
      ? (edge <= 2 || edge >= 11)
      : (edge === 0 || edge === 1 || edge === 12 || edge === 13);
    if (isBelly) return SKY;
    return spitFuselageCamo(midZ, midY, midX >= 0);
  });
  const fuseCamo = refineCamo(fuseGeo, SPIT_CAMO, spitFuselagePattern);
  exterior.add(new Mesh(fuseCamo, mat(0xffffff, { vertexColors: true, roughness: 0.72, metalness: 0.1 })));

  // Lower chin carburettor scoop under forward wing root (visible on X4009).
  add(exterior, new Mesh(new BoxGeometry(0.20, 0.13, 0.58), skyMat), 0, -0.49, -1.36);
  add(exterior, new Mesh(new BoxGeometry(0.16, 0.09, 0.04), mat(0x141618)), 0, -0.49, -1.65);

  // Recessed triple-stack Merlin ejector exhausts (3 compact horizontal stacks per side).
  const exhaustBronze = mat(0x3b3126, { roughness: 0.52, metalness: 0.42 });
  for (const s of [-1, 1] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.04, 0.09, 0.90), mat(0x1a1918)), s * 0.39, 0.16, -2.32);
    for (let i = 0; i < 3; i++) {
      const z = -2.62 + i * 0.29;
      const stack = new Mesh(new CylinderGeometry(0.032, 0.038, 0.22, 6), exhaustBronze);
      stack.rotation.x = Math.PI / 2;
      stack.rotation.z = s * 0.15;
      add(exterior, stack, s * 0.425, 0.16, z);
    }
  }

  // -------------------------------------------------------------------------
  // 2. Short matte-black bullet spinner + 3-blade De Havilland propeller
  // -------------------------------------------------------------------------
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, 0.07, -3.32);
  const spinPts: Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const r = 0.305 * Math.pow(1 - t, 0.60);
    spinPts.push(new Vector2(Math.max(0.002, r), t * 0.56));
  }
  const spinGeo = new LatheGeometry(spinPts, 14);
  spinGeo.rotateX(-Math.PI / 2);
  propeller.add(new Mesh(spinGeo, mat(BLACK_SPINNER, { roughness: 0.44, metalness: 0.22 })));
  const collar = new Mesh(new CylinderGeometry(0.306, 0.306, 0.04, 14), mat(0x151719, { roughness: 0.5 }));
  collar.rotation.x = Math.PI / 2;
  add(propeller, collar, 0, 0, -0.02);

  const bladeMat = mat(0x1a1c1e, { roughness: 0.4, metalness: 0.2 });
  const tipMat = mat(ROUNDEL_YELLOW, { roughness: 0.5 });
  for (let i = 0; i < 3; i++) {
    const arm = new Group();
    // Offset 60° so no blade stands vertically behind the cockpit sight when stopped.
    arm.rotation.z = Math.PI / 3 + (i * Math.PI * 2) / 3;
    const shank = new Mesh(new CylinderGeometry(0.032, 0.042, 0.24, 6), bladeMat);
    add(arm, shank, 0, 0.28, -0.08);
    const blade = new Mesh(new BoxGeometry(0.115, 1.12, 0.022), bladeMat);
    blade.rotation.y = 0.26;
    add(arm, blade, 0, 0.88, -0.08);
    const tip = new Mesh(new BoxGeometry(0.088, 0.14, 0.020), tipMat);
    tip.rotation.y = 0.26;
    add(arm, tip, 0, 1.45, -0.08);
    propeller.add(arm);
  }
  // Subtle motion blur disc
  const blurDisc = new Mesh(
    new CircleGeometry(1.52, 24),
    new MeshBasicMaterial({ color: 0x1a1c1e, transparent: true, opacity: 0.07, side: DoubleSide, depthWrite: false }),
  );
  blurDisc.position.z = -0.08;
  propeller.add(blurDisc);
  exterior.add(propeller);

  // -------------------------------------------------------------------------
  // 3. Continuous Mitchell elliptical wing (span 11.23 m) + underwing coolers
  // -------------------------------------------------------------------------
  const HALF_SPAN = 5.615;
  const wing = named(new Group(), 'wing');
  const spanGrid = [0.24, 0.56, 0.96, 1.48, 2.10, 2.75, 3.38, 3.98, 4.54, 4.98, 5.32, 5.52, HALF_SPAN];
  const fullWingStations = spanGrid.map((s) => {
    const { leZ, teZ } = spitEllipseChord(s, HALF_SPAN);
    const u = s / HALF_SPAN;
    const thick = (teZ - leZ) * (0.128 - 0.065 * u);
    const yOff = WING_Y + Math.max(0, s - 0.34) * Math.tan(DIHEDRAL);
    return { span: s, leZ, teZ, thick, yOff };
  });

  // Main wing with recessed cutout along trailing edge for flush flaps & ailerons
  const mainWingStations = fullWingStations.map((st) => {
    const inCut = st.span >= 0.48 && st.span <= 5.02;
    const chord = st.teZ - st.leZ;
    return {
      ...st,
      teZ: inCut ? st.teZ - chord * 0.22 : st.teZ,
      teThick: inCut ? st.thick * 0.42 : 0.012,
    };
  });

  for (const s of [-1, 1] as const) {
    wing.add(
      smoothCamo(
        buildSpitfireWing(mainWingStations, s, 0.022, (x, z, isUpper) => (isUpper ? spitWingCamo(x, z) : SKY)),
      ),
    );
    // Smooth wing-root fairing fillet
    const fillet = new Mesh(new BoxGeometry(0.28, 0.16, 1.85), greenMat);
    fillet.rotation.z = s * 0.32;
    add(exterior, fillet, s * 0.46, WING_Y + 0.06, -0.04);

    // Split inner flap + outer aileron flush inside the elliptical cutout
    const fIn = spitEllipseChord(0.52, HALF_SPAN);
    const fOut = spitEllipseChord(2.64, HALF_SPAN);
    const yFlapIn = WING_Y + (0.52 - 0.34) * Math.tan(DIHEDRAL);
    const yFlapOut = WING_Y + (2.64 - 0.34) * Math.tan(DIHEDRAL);
    wing.add(
      smoothCamo(buildSpitControl(
        `flap_${s < 0 ? 'L' : 'R'}`,
        [s * 0.52, fIn.teZ - (fIn.teZ - fIn.leZ) * 0.22],
        [s * 2.64, fOut.teZ - (fOut.teZ - fOut.leZ) * 0.22],
        (fIn.teZ - fIn.leZ) * 0.22,
        (fOut.teZ - fOut.leZ) * 0.22,
        0.09,
        0.072,
        yFlapIn,
        yFlapOut,
        DARK_EARTH,
        SKY,
      )),
    );

    const aIn = spitEllipseChord(2.72, HALF_SPAN);
    const aOut = spitEllipseChord(4.96, HALF_SPAN);
    const yAilIn = WING_Y + (2.72 - 0.34) * Math.tan(DIHEDRAL);
    const yAilOut = WING_Y + (4.96 - 0.34) * Math.tan(DIHEDRAL);
    wing.add(
      smoothCamo(buildSpitControl(
        `aileron_${s < 0 ? 'L' : 'R'}`,
        [s * 2.72, aIn.teZ - (aIn.teZ - aIn.leZ) * 0.22],
        [s * 4.96, aOut.teZ - (aOut.teZ - aOut.leZ) * 0.22],
        (aIn.teZ - aIn.leZ) * 0.22,
        (aOut.teZ - aOut.leZ) * 0.22,
        0.07,
        0.042,
        yAilIn,
        yAilOut,
        DARK_GREEN,
        SKY,
      )),
    );

    // RAF Type B upper wing roundels & Type A underside roundels
    const rY = WING_Y + (3.34 - 0.34) * Math.tan(DIHEDRAL);
    const topR = roundel([
      [0.64, ROUNDEL_BLUE],
      [0.24, ROUNDEL_RED],
    ]);
    topR.rotation.x = -Math.PI / 2;
    topR.rotation.y = -s * DIHEDRAL;
    add(wing, topR, s * 3.34, rY + 0.122, -0.24);

    const botR = roundel([
      [0.54, ROUNDEL_BLUE],
      [0.34, ROUNDEL_WHITE],
      [0.16, ROUNDEL_RED],
    ]);
    botR.rotation.x = Math.PI / 2;
    botR.rotation.y = s * DIHEDRAL;
    add(wing, botR, s * 3.34, rY - 0.036, -0.24);

    // 4 red-doped .303 Browning gun port patches per wing + muzzle nodes
    const gunSpans = [1.85, 2.30, 3.05, 3.55];
    gunSpans.forEach((gx, idx) => {
      const { leZ } = spitEllipseChord(gx, HALF_SPAN);
      const gy = WING_Y + (gx - 0.34) * Math.tan(DIHEDRAL);
      add(wing, new Mesh(new BoxGeometry(0.06, 0.075, 0.025), mat(ROUNDEL_RED)), s * gx, gy, leZ - 0.008);
      const muzzle = named(new Object3D(), `muzzle_mg_${s < 0 ? idx + 1 : idx + 5}`);
      add(exterior, muzzle, s * gx, gy, leZ - 0.05);
    });
  }

  // Asymmetric Spitfire underwing coolers: flat-bottomed Sky radiator bath (starboard) + compact oil cooler (port)
  const radBath = new Group();
  add(radBath, new Mesh(new BoxGeometry(0.50, 0.22, 0.96), skyMat), 0, 0, 0);
  add(radBath, new Mesh(new BoxGeometry(0.42, 0.15, 0.04), mat(0x16181a)), 0, 0, -0.49);
  add(radBath, new Mesh(new BoxGeometry(0.44, 0.03, 0.18), skyMat), 0, -0.09, 0.50);
  add(exterior, radBath, 1.30, WING_Y - 0.06, 0.34);

  const oilCooler = new Group();
  add(oilCooler, new Mesh(new BoxGeometry(0.28, 0.15, 0.54), skyMat), 0, 0, 0);
  add(oilCooler, new Mesh(new BoxGeometry(0.22, 0.10, 0.03), mat(0x16181a)), 0, 0, -0.28);
  add(exterior, oilCooler, -1.20, WING_Y - 0.04, 0.28);

  // Wingtip navigation lights (port red, starboard green)
  const tipY = WING_Y + (HALF_SPAN - 0.34) * Math.tan(DIHEDRAL);
  add(exterior, new Mesh(new SphereGeometry(0.04, 8, 6), mat(0xd83028, { emissive: 0x500a08 })), -HALF_SPAN + 0.04, tipY, -0.32);
  add(exterior, new Mesh(new SphereGeometry(0.04, 8, 6), mat(0x28b852, { emissive: 0x08481a })), HALF_SPAN - 0.04, tipY, -0.32);

  exterior.add(wing);

  // -------------------------------------------------------------------------
  // 4. Elliptical horizontal tailplane + semicircular D-fin & bulbous rudder
  // -------------------------------------------------------------------------
  const tail = named(new Group(), 'tail');
  const hSpan = [0.06, 0.45, 0.92, 1.32, 1.54, 1.66];
  const hStations = hSpan.map((sp) => {
    const u = Math.min(0.99, sp / 1.66);
    const f = Math.sqrt(Math.max(0.005, 1 - u * u));
    const leZ = 4.24 - 0.48 * f;
    const teZ = sp < 1.48 ? 4.30 : 4.24 + 0.36 * f;
    return { span: sp, leZ, teZ, thick: 0.08 * f + 0.022, yOff: 0.18, teThick: sp < 1.48 ? 0.038 : 0.01 };
  });
  for (const s of [-1, 1] as const) {
    tail.add(smoothCamo(buildSpitfireWing(hStations, s, 0, (x, z, isUpper) => (isUpper ? spitWingCamo(x, z) : SKY))));
    tail.add(
      smoothCamo(buildSpitControl(
        `elevator_${s < 0 ? 'L' : 'R'}`,
        [s * 0.08, 4.30],
        [s * 1.46, 4.30],
        0.38,
        0.22,
        0.045,
        0.028,
        0.18,
        0.18,
        DARK_EARTH,
        SKY,
      )),
    );
  }
  exterior.add(tail);

  // Broad semicircular D-shaped vertical fin: a smooth curve through the profile's key points
  // (y, leading-edge z), so the outline reads as one continuous curve rather than straight facets.
  const finEdge = catmullRom2(
    [[0.12, 3.56], [0.48, 3.80], [0.88, 3.98], [1.20, 4.16], [1.40, 4.34], [1.47, 4.50]],
    3,
  );
  exterior.add(
    buildSpitVerticalFin(
      finEdge.map(([y, leZ]) => {
        const u = (y - 0.12) / 1.35;
        return { y, leZ, teZ: 4.54, thick: 0.125 - 0.095 * u, teThick: 0.056 - 0.04 * u };
      }),
      () => DARK_GREEN,
    ),
  );
  // Bulbous rounded rudder overhanging slightly below tailplane (X4009 profile!)
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.02, 4.54);
  const rudderEdge = catmullRom2(
    [[-0.06, 0.36], [0.18, 0.55], [0.62, 0.60], [1.06, 0.50], [1.32, 0.33], [1.45, 0.12]],
    3,
  );
  rudder.add(
    buildSpitVerticalFin(
      rudderEdge.map(([y, teZ]) => {
        const u = (y + 0.06) / 1.51;
        return { y, leZ: -0.02, teZ, thick: 0.056 - 0.036 * u, teThick: 0.012 - 0.002 * u };
      }),
      (seg) => (rudderEdge[seg][0] < 0.3 ? DARK_EARTH : DARK_GREEN),
    ),
  );
  exterior.add(rudder);

  // Tall RAF fin flash (red forward) & prominent fuselage Type A1 roundel
  for (const s of [-1, 1] as const) {
    const flash = spitFinFlash(0.42, 0.90, s);
    flash.rotation.y = (s * Math.PI) / 2;
    add(exterior, flash, s * 0.060, 0.72, 4.30);

    const r = roundel([
      [0.44, ROUNDEL_YELLOW],
      [0.36, ROUNDEL_BLUE],
      [0.23, ROUNDEL_WHITE],
      [0.11, ROUNDEL_RED],
    ]);
    r.rotation.y = (s * Math.PI) / 2;
    add(exterior, r, s * 0.34, 0.12, 1.66);
  }

  // -------------------------------------------------------------------------
  // 5. Unique narrow-track outward-splaying Spitfire undercarriage (`gear`)
  // -------------------------------------------------------------------------
  const gear = named(new Group(), 'gear');
  const tireMat = mat(0x1e2022, { roughness: 0.92 });
  for (const s of [-1, 1] as const) {
    const rootPt = new Vector3(s * 0.56, -0.26, -0.92);
    const wheelPt = new Vector3(s * 0.88, -1.38, -0.95); // hub center -> tire bottom at -1.68!
    gear.add(bar(rootPt, wheelPt, 0.044, chromeMat, 8));
    // Curved Sky leg cover fairing
    const legCover = new Mesh(new BoxGeometry(0.14, 0.92, 0.04), skyMat);
    legCover.position.copy(rootPt).lerp(wheelPt, 0.48);
    legCover.position.x += s * 0.04;
    legCover.rotation.z = s * 0.27;
    gear.add(legCover);
    // Torque scissor link
    const mid = rootPt.clone().lerp(wheelPt, 0.72);
    gear.add(bar(mid, mid.clone().add(new Vector3(0, -0.10, 0.11)), 0.014, darkMetal, 5));
    gear.add(bar(mid.clone().add(new Vector3(0, -0.10, 0.11)), wheelPt, 0.014, darkMetal, 5));
    // Wheel + silver hub
    const wheel = new Mesh(new CylinderGeometry(0.30, 0.30, 0.14, 16), tireMat);
    wheel.rotation.z = Math.PI / 2;
    add(gear, wheel, wheelPt.x, wheelPt.y, wheelPt.z);
    const hub = new Mesh(new CylinderGeometry(0.14, 0.14, 0.15, 12), chromeMat);
    hub.rotation.z = Math.PI / 2;
    add(gear, hub, wheelPt.x, wheelPt.y, wheelPt.z);
  }
  // Fixed castoring Spitfire tailwheel on angled fork (bottom at y = -0.56, z = 4.78)
  gear.add(bar(new Vector3(0, -0.04, 4.44), new Vector3(0, -0.46, 4.78), 0.022, chromeMat, 6));
  const tailWheel = new Mesh(new CylinderGeometry(0.10, 0.10, 0.06, 12), tireMat);
  tailWheel.rotation.z = Math.PI / 2;
  add(gear, tailWheel, 0, -0.46, 4.78);
  exterior.add(gear);

  // -------------------------------------------------------------------------
  // 6. Unique 3-piece Spitfire Mk Ia canopy + straight vertical aerial mast
  // -------------------------------------------------------------------------
  const spitCanopy = named(new Group(), 'canopy');
  const glassMat = new MeshStandardMaterial({
    color: 0xb8dce8,
    roughness: 0.08,
    metalness: 0.45,
    transparent: true,
    opacity: 0.28,
    flatShading: true,
    side: DoubleSide,
    depthWrite: false,
  });
  const frameMat = mat(DARK_GREEN, { roughness: 0.62, metalness: 0.15 });
  const fr = (a: [number, number, number], b: [number, number, number], r = 0.011) =>
    spitCanopy.add(bar(new Vector3(...a), new Vector3(...b), r, frameMat, 5));

  // Piece 1: Flat armored windscreen (raked center bullet pane + triangular side panes)
  const wsTopL: [number, number, number] = [-0.14, 0.85, -0.25];
  const wsTopR: [number, number, number] = [0.14, 0.85, -0.25];
  const wsBotL: [number, number, number] = [-0.16, 0.54, -0.58];
  const wsBotR: [number, number, number] = [0.16, 0.54, -0.58];
  const wsSideL: [number, number, number] = [-0.32, 0.50, -0.26];
  const wsSideR: [number, number, number] = [0.32, 0.50, -0.26];
  quadPane(spitCanopy, wsBotL, wsBotR, wsTopR, wsTopL, glassMat);
  triPane(spitCanopy, wsBotL, wsTopL, wsSideL, glassMat);
  triPane(spitCanopy, wsBotR, wsSideR, wsTopR, glassMat);
  for (const [a, b] of [
    [wsBotL, wsTopL], [wsBotR, wsTopR], [wsTopL, wsTopR], [wsBotL, wsBotR],
    [wsBotL, wsSideL], [wsBotR, wsSideR], [wsSideL, wsTopL], [wsSideR, wsTopR],
  ] as [[number, number, number], [number, number, number]][]) {
    fr(a, b, 0.012);
  }

  // Piece 2: Proud blown rounded sliding hood (stands cleanly above windscreen & rear spine)
  const hoodStations = [
    { z: -0.25, hw: 0.32, yBase: 0.50, yTop: 0.89 },
    { z: -0.08, hw: 0.34, yBase: 0.49, yTop: 0.945 },
    { z: 0.12, hw: 0.34, yBase: 0.49, yTop: 0.945 },
    { z: 0.34, hw: 0.325, yBase: 0.49, yTop: 0.88 },
    { z: 0.46, hw: 0.31, yBase: 0.50, yTop: 0.84 }, // overlaps the raised rear fairing
  ];
  const hoodRings = hoodStations.map((st) => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI - (i * Math.PI) / 8;
      const x = Math.cos(a) * st.hw * (1 + 0.05 * Math.sin(a * 2));
      const y = st.yBase + Math.pow(Math.sin(a), 0.82) * (st.yTop - st.yBase);
      pts.push([x, y, st.z]);
    }
    return pts;
  });
  const hoodPos: number[] = [];
  for (let i = 0; i < hoodRings.length - 1; i++) {
    const a = hoodRings[i], b = hoodRings[i + 1];
    for (let j = 0; j < a.length - 1; j++) {
      hoodPos.push(...a[j], ...a[j + 1], ...b[j + 1], ...a[j], ...b[j + 1], ...b[j]);
    }
  }
  const hoodGeo = new BufferGeometry();
  hoodGeo.setAttribute('position', new Float32BufferAttribute(hoodPos, 3));
  hoodGeo.computeVertexNormals();
  spitCanopy.add(new Mesh(hoodGeo, glassMat));
  for (const idx of [0, hoodRings.length - 1]) {
    for (let j = 0; j < hoodRings[idx].length - 1; j++) fr(hoodRings[idx][j], hoodRings[idx][j + 1], 0.011);
  }
  for (let i = 0; i < hoodRings.length - 1; i++) {
    fr(hoodRings[i][0], hoodRings[i + 1][0], 0.013);
    fr(hoodRings[i][8], hoodRings[i + 1][8], 0.013);
  }
  exterior.add(spitCanopy);

  // Piece 3: small rear-quarter windows set flush into the raised fairing behind the hood.
  // Each pane lies on one facet of the fuselage loft (between two outline points), nudged out
  // along the facet normal, so it follows the fuselage instead of floating beside it.
  const rearGlass = mat(0x2c3a42, {
    side: DoubleSide,
    roughness: 0.1,
    metalness: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const loftPoint = (z: number, i: number, f: number): Vector3 => {
    const k = fuseStations.findIndex((_st, n) => n < fuseStations.length - 1 && z <= fuseStations[n + 1].z);
    const s0 = fuseStations[k], s1 = fuseStations[k + 1];
    const t = (z - s0.z) / (s1.z - s0.z);
    const n = s0.points.length;
    const at = (st: LoftStation, j: number) => new Vector2(...st.points[j % n]);
    const p0 = at(s0, i).lerp(at(s0, i + 1), f);
    const p1 = at(s1, i).lerp(at(s1, i + 1), f);
    const p = p0.lerp(p1, t);
    return new Vector3(p.x, p.y, z);
  };
  for (const edge of [4, 8]) {
    // edge 4 = right upper flank facet, edge 8 = its mirror on the left.
    const [lo, hi] = edge === 4 ? [0.3, 0.92] : [0.08, 0.7];
    const q = [loftPoint(0.50, edge, lo), loftPoint(0.74, edge, lo), loftPoint(0.72, edge, hi), loftPoint(0.52, edge, hi)];
    const normal = new Vector3().subVectors(q[1], q[0]).cross(new Vector3().subVectors(q[3], q[0])).normalize();
    if (normal.x * (edge === 4 ? 1 : -1) < 0) normal.negate();
    for (const v of q) v.addScaledVector(normal, 0.004);
    const geo = new BufferGeometry().setFromPoints([q[0], q[1], q[2], q[0], q[2], q[3]]);
    geo.computeVertexNormals();
    exterior.add(new Mesh(geo, rearGlass));
  }

  // Straight vertical Mk Ia aerial mast + taut wire back to fin tip
  exterior.add(bar(new Vector3(0, 0.75, 1.00), new Vector3(0, 1.24, 1.00), 0.014, earthMat, 5));
  exterior.add(bar(new Vector3(0, 1.22, 1.00), new Vector3(0, 1.46, 4.44), 0.004, darkMetal, 4));

  // -------------------------------------------------------------------------
  // 7. Unique RAF seated pilot + Spitfire spade-grip cockpit
  // -------------------------------------------------------------------------
  // Irvin sheepskin jacket with fleece collar.
  exterior.add(buildWW2Pilot(EYE, 0x4b3b2a, { collar: 0xd8ccb4 }));

  // First-person Spitfire cockpit (RAF Grey-Green sidewalls, 6-pack panel, spade-grip stick)
  const intMat = mat(COCKPIT_GREY_GREEN, { roughness: 0.85 });
  const panelMat = mat(0x1c1e20, { roughness: 0.75 });
  add(cockpit, new Mesh(new BoxGeometry(0.68, 0.30, 0.04), panelMat), 0, EYE.y - 0.24, EYE.z - 0.50);
  for (const s of [-1, 1] as const) {
    add(cockpit, new Mesh(new BoxGeometry(0.04, 0.38, 0.86), intMat), s * 0.35, EYE.y - 0.28, EYE.z - 0.14);
  }
  // 6-pack blind-flying dials
  for (let row = 0; row < 2; row++) {
    for (let col = -1; col <= 1; col++) {
      const dial = new Mesh(new CircleGeometry(0.036, 12), mat(0x0d0f10));
      add(cockpit, dial, col * 0.095, EYE.y - 0.16 - row * 0.09, EYE.z - 0.478);
      const bezel = new Mesh(new RingGeometry(0.032, 0.040, 12), chromeMat);
      add(cockpit, bezel, col * 0.095, EYE.y - 0.16 - row * 0.09, EYE.z - 0.476);
    }
  }
  // Iconic RAF circular spade-grip control column
  cockpit.add(bar(new Vector3(0, EYE.y - 0.56, EYE.z - 0.34), new Vector3(0, EYE.y - 0.35, EYE.z - 0.32), 0.014, darkMetal, 6));
  const spade = new Mesh(new RingGeometry(0.032, 0.046, 12), darkMetal);
  add(cockpit, spade, 0, EYE.y - 0.31, EYE.z - 0.32);
  // Barr & Stroud reflector gunsight glass
  const sightGlass = new Mesh(
    new PlaneGeometry(0.09, 0.075),
    new MeshStandardMaterial({ color: 0x9ef0b8, transparent: true, opacity: 0.26, side: DoubleSide, depthWrite: false }),
  );
  sightGlass.rotation.x = -0.58;
  add(cockpit, sightGlass, 0, EYE.y - 0.03, EYE.z - 0.45);

  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.96, 1.06, 2.25, 0, 0.06, -2.25);
  hit('pilot', 0.62, 0.85, 0.90, 0, 0.56, 0.22);
  hit('fuel', 0.86, 0.68, 1.05, 0, 0.02, -0.78);
  hit('wing_L', 5.2, 0.55, 2.1, -3.0, -0.18, -0.1);
  hit('wing_R', 5.2, 0.55, 2.1, 3.0, -0.18, -0.1);
  hit('tail', 3.4, 1.65, 1.5, 0, 0.55, 4.45);
  hit('fuselage', 0.90, 0.98, 4.9, 0, 0.04, 1.85);

  root.add(exterior, cockpit, eye);
  return root;
}
