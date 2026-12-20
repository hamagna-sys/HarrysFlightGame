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
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { add, bar, loft, type LoftStation, mat, named } from './parts';
import { buildCanopyShell, buildWW2Pilot, catmullRom2 } from './ww2Parts';

/**
 * Curtiss P-40E Warhawk (AVG Flying Tigers, 1941), built 100% from unique
 * Curtiss-specific geometry (nose -Z, top +Y, right wing +X, metres).
 *
 * Distinct Warhawk anatomy:
 * - Deep-chested muscular fuselage with huge forward "guppy mouth" Allison chin
 *   radiator scoop, dorsal carburetor intake scoop, AVG shark mouth, and integrated
 *   tall razorback spine with scalloped rear quarter-windows.
 * - Big crimson Curtiss Electric ogive spinner + broad 3-blade prop.
 * - Straight-leading-edge, forward-swept-trailing-edge wing with twin underwing
 *   teardrop main-wheel blisters and six protruding .50 cal M2 Browning barrels.
 * - Wide-track DEAD-VERTICAL main landing gear hinged under the wheel blisters.
 * - Tall broad Curtiss vertical fin & full-height rounded rudder.
 */

// Exact enemy-livery keys in src/aircraft/livery.ts:
// 0x4b5338 (Olive Drab), 0x8e969c (Neutral Grey), 0x1b3466 (Star Blue), 0xb82226 (Crimson)
const OLIVE_DRAB = 0x4b5338;
const NEUTRAL_GREY = 0x8e969c;
const STAR_BLUE = 0x1b3466;
const CRIMSON = 0xb82226;
const WHITE = 0xf2f0e8;
const YELLOW = 0xdcb428;
const ZINC_CHROMATE = 0x5c6f3e;

const EYE = new Vector3(0, 0.88, 0.28);
const WING_Y = -0.24;
const DIHEDRAL = (6.0 * Math.PI) / 180;

// ---------------------------------------------------------------------------
// P-40E-only procedural geometry builders
// ---------------------------------------------------------------------------

/**
 * 14-point deep-chested P-40E fuselage cross-section (anticlockwise seen from +Z).
 * Supports deep boxy chin radiator keel (`chinDepth`) forward and tall razorback aft.
 */
function warhawkSection(
  z: number,
  hw: number,
  yBot: number,
  yTop: number,
  chinDepth = 0,
  crownPinch = 0.86,
): LoftStation {
  const yc = (yBot + yTop) * 0.5;
  const hh = (yTop - yBot) * 0.5;
  const n = 14;
  const points: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + ((i + 0.5) * Math.PI * 2) / n;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    let x = ca * hw;
    let y = yc + sa * hh;
    if (sa > 0) {
      x *= 1 - (1 - crownPinch) * Math.pow(sa, 1.3);
    }
    if (chinDepth > 0 && sa < -0.25) {
      // Sculpt the iconic deep broad Curtiss "guppy" chin radiator fairing!
      const chinFactor = Math.pow((-sa - 0.25) / 0.75, 0.85);
      y -= chinDepth * chinFactor;
      x *= 1 + 0.14 * chinFactor;
    }
    points.push([x, y]);
  }
  return { z, points };
}

/** Rugged Curtiss P-40E wing/tail loft (straight LE, swept TE, thick root). */
function buildWarhawkWing(
  stations: { span: number; leZ: number; teZ: number; thick: number; yOff: number; teThick?: number }[],
  side: 1 | -1,
  camber: number,
  topColor: number,
  botColor: number,
): Mesh {
  const T = [0.0, 0.08, 0.24, 0.48, 0.76, 1.0];
  const naca = (t: number, th: number) => {
    const ct = Math.max(0.0001, t);
    return 5 * th * (0.2969 * Math.sqrt(ct) - 0.126 * ct - 0.3516 * ct * ct + 0.2843 * ct ** 3 - 0.1015 * ct ** 4);
  };
  const ringOf = (st: typeof stations[0], x: number): [number, number, number][] => {
    const ch = Math.max(0.05, st.teZ - st.leZ);
    const teH = Math.max(0.005, (st.teThick ?? 0.014) * 0.5);
    const pts: [number, number, number][] = [[x, st.yOff, st.leZ]];
    for (let i = 1; i < T.length - 1; i++) {
      const t = T[i];
      const yc = camber * ch * 4 * t * (1 - t);
      pts.push([x, st.yOff + yc + naca(t, st.thick), st.leZ + t * ch]);
    }
    pts.push([x, st.yOff + teH, st.teZ], [x, st.yOff - teH, st.teZ]);
    for (let i = T.length - 2; i >= 1; i--) {
      const t = T[i];
      const yc = camber * ch * 4 * t * (1 - t);
      pts.push([x, st.yOff + yc - naca(t, st.thick) * 0.74, st.leZ + t * ch]);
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
    const r0 = rings[i], r1 = rings[i + 1];
    for (let j = 0; j < rl; j++) {
      const jn = (j + 1) % rl;
      const hex = j <= 4 ? topColor : botColor;
      tri(r0[j], r0[jn], r1[jn], hex);
      tri(r0[j], r1[jn], r1[j], hex);
    }
  }
  for (const [ring, flip] of [
    [rings[0], true],
    [rings[rings.length - 1], false],
  ] as const) {
    const cx = ring.reduce((acc, p) => acc + p[0], 0) / rl;
    const cy = ring.reduce((acc, p) => acc + p[1], 0) / rl;
    const cz = ring.reduce((acc, p) => acc + p[2], 0) / rl;
    for (let j = 0; j < rl; j++) {
      const jn = (j + 1) % rl;
      if (flip) tri([cx, cy, cz], ring[jn], ring[j], topColor);
      else tri([cx, cy, cz], ring[j], ring[jn], topColor);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return new Mesh(geo, mat(0xffffff, { vertexColors: true, roughness: 0.76, metalness: 0.1 }));
}

function buildWarhawkControl(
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
  const mkRing = (x: number, y: number, z: number, d: number, th: number): [number, number, number][] => [
    [x, y, z - th * 0.28],
    [x, y + th * 0.48, z + d * 0.10],
    [x, y + 0.005, z + d],
    [x, y - 0.005, z + d],
    [x, y - th * 0.45, z + d * 0.10],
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
    const hex = j <= 1 ? topColor : botColor;
    tri(r0[j], r0[jn], r1[jn], hex);
    tri(r0[j], r1[jn], r1[j], hex);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  pivot.add(new Mesh(geo, mat(0xffffff, { vertexColors: true, roughness: 0.76, metalness: 0.1 })));
  return pivot;
}

function buildCurtissFin(
  stations: { y: number; leZ: number; teZ: number; thick: number; teThick?: number }[],
  color: number,
): Mesh {
  const T = [0, 0.16, 0.46, 1.0];
  const half = (t: number, th: number) =>
    5 * th * (0.2969 * Math.sqrt(Math.max(0.0001, t)) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1015 * t ** 4);
  const rings = stations.map((st) => {
    const ch = Math.max(0.04, st.teZ - st.leZ);
    const teH = Math.max(0.005, (st.teThick ?? 0.012) * 0.5);
    const pts: [number, number, number][] = [[0, st.y, st.leZ]];
    for (let i = 1; i < T.length - 1; i++) pts.push([half(T[i], st.thick), st.y, st.leZ + T[i] * ch]);
    pts.push([teH, st.y, st.teZ], [-teH, st.y, st.teZ]);
    for (let i = T.length - 2; i >= 1; i--) pts.push([-half(T[i], st.thick), st.y, st.leZ + T[i] * ch]);
    return pts;
  });
  const rl = rings[0].length;
  const pos: number[] = [];
  const tri = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => pos.push(...a, ...b, ...c);
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i], r1 = rings[i + 1];
    for (let j = 0; j < rl; j++) {
      const jn = (j + 1) % rl;
      tri(r0[j], r0[jn], r1[jn]);
      tri(r0[j], r1[jn], r1[j]);
    }
  }
  const top = rings[rings.length - 1];
  const cz = top.reduce((s, p) => s + p[2], 0) / rl;
  for (let j = 0; j < rl; j++) tri([0, top[0][1], cz], top[j], top[(j + 1) % rl]);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return new Mesh(geo, mat(color, { roughness: 0.76, metalness: 0.1 }));
}

/** 1941 USAAF white 5-point star inside blue disc (facing +Z). */
function warhawkStar(radius: number): Group {
  const g = new Group();
  const disc = new Mesh(
    new CircleGeometry(radius, 20),
    mat(STAR_BLUE, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }),
  );
  disc.position.z = 0.002;
  g.add(disc);

  const shape = new Shape();
  const outer = radius * 0.92;
  const inner = radius * 0.36;
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const star = new Mesh(
    new ShapeGeometry(shape),
    mat(WHITE, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }),
  );
  star.position.z = 0.004;
  g.add(star);
  return g;
}

/** Bold AVG Flying Tigers shark mouth & eye curving along the deep P-40E chin cowl. */
function buildAvgSharkMouth(side: 1 | -1): Group {
  const g = new Group();
  const jawMat = mat(CRIMSON, { side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  const toothMat = mat(WHITE, { side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -10 });
  const blackMat = mat(0x141414, { side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 });

  const jaw = new Shape();
  jaw.moveTo(-0.78, -0.02);
  jaw.quadraticCurveTo(-0.34, 0.24, 0.56, 0.06);
  jaw.quadraticCurveTo(0.18, -0.34, -0.78, -0.02);
  const jawMesh = new Mesh(new ShapeGeometry(jaw), jawMat);
  if (side === -1) jawMesh.scale.x = -1;
  g.add(jawMesh);

  for (let i = 0; i < 6; i++) {
    const tx = -0.58 + i * 0.19;
    const tooth = new Shape();
    tooth.moveTo(tx - 0.075, 0.12 - i * 0.014);
    tooth.lineTo(tx, -0.05);
    tooth.lineTo(tx + 0.075, 0.11 - i * 0.014);
    tooth.closePath();
    const tm = new Mesh(new ShapeGeometry(tooth), toothMat);
    if (side === -1) tm.scale.x = -1;
    tm.position.z = 0.003;
    g.add(tm);
  }
  const eyeWhite = new Mesh(new CircleGeometry(0.11, 14), toothMat);
  eyeWhite.scale.set(1.45, 0.75, 1);
  eyeWhite.position.set(side * -0.08, 0.27, 0.004);
  g.add(eyeWhite);
  const pupil = new Mesh(new CircleGeometry(0.055, 12), blackMat);
  pupil.position.set(side * -0.10, 0.27, 0.006);
  g.add(pupil);

  g.rotation.y = (side * Math.PI) / 2;
  return g;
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

export function createP40Warhawk(): Group {
  const root = new Group();
  root.name = 'p40-warhawk';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const oliveMat = mat(OLIVE_DRAB, { roughness: 0.76, metalness: 0.1 });
  const greyMat = mat(NEUTRAL_GREY, { roughness: 0.76, metalness: 0.08 });
  const crimsonMat = mat(CRIMSON, { roughness: 0.45, metalness: 0.18 });
  const darkMetal = mat(0x232528, { roughness: 0.45, metalness: 0.55 });
  const chromeMat = mat(0xb8bec2, { roughness: 0.28, metalness: 0.68 });

  // -------------------------------------------------------------------------
  // 1. Deep-chested muscular P-40E fuselage + integrated tall razorback
  // -------------------------------------------------------------------------
  const fuseStations: LoftStation[] = [
    warhawkSection(-3.36, 0.34, -0.22, 0.39, 0.60, 0.90), // huge chin radiator nose lip!
    warhawkSection(-2.82, 0.42, -0.34, 0.46, 0.56, 0.88), // deep guppy chin cheek
    warhawkSection(-2.18, 0.47, -0.44, 0.52, 0.40, 0.86), // radiator housing under the Allison
    warhawkSection(-1.46, 0.49, -0.48, 0.54, 0.16, 0.86), // fairs back into the wing root
    warhawkSection(-0.56, 0.48, -0.48, 0.54, 0.03, 0.84), // windscreen base
    warhawkSection(-0.20, 0.46, -0.48, 0.48, 0.00, 0.84), // dipped cockpit sill
    warhawkSection(0.68, 0.44, -0.45, 0.50, 0.00, 0.82),  // aft cockpit sill
    warhawkSection(0.88, 0.43, -0.44, 0.85, 0.00, 0.58),  // integrated TALL RAZORBACK!
    warhawkSection(1.75, 0.37, -0.36, 0.70, 0.00, 0.54),  // quarter-window + star bay
    warhawkSection(2.78, 0.28, -0.26, 0.51, 0.00, 0.52),  // broad aft fuselage
    warhawkSection(3.84, 0.18, -0.15, 0.34, 0.00, 0.54),  // empennage taper
    warhawkSection(4.54, 0.10, -0.07, 0.22, 0.00, 0.60),  // tailplane root
    warhawkSection(4.86, 0.05, -0.02, 0.16, 0.00, 0.70),  // rudder post
  ];
  const fuseGeo = loft(fuseStations, (_seg, edge) => {
    const isBelly = edge === 0 || edge === 1 || edge === 12 || edge === 13;
    return isBelly ? NEUTRAL_GREY : OLIVE_DRAB;
  });
  exterior.add(new Mesh(fuseGeo, mat(0xffffff, { vertexColors: true, roughness: 0.76, metalness: 0.1 })));

  // Big shuttered Allison chin radiator intake mouth, right under the spinner
  // (a flat oval on the chin's front face, so nothing sticks out past the rounded chin).
  const mouth = new Mesh(new CircleGeometry(0.21, 24), mat(0x141618, { side: DoubleSide }));
  mouth.scale.set(1.08, 1.0, 1);
  add(exterior, mouth, 0, -0.53, -3.367);
  add(exterior, new Mesh(new BoxGeometry(0.02, 0.38, 0.012), darkMetal), 0, -0.53, -3.372);
  for (let i = -2; i <= 2; i++) {
    const w = 0.44 * Math.sqrt(1 - (i * 0.065 / 0.21) ** 2);
    add(exterior, new Mesh(new BoxGeometry(w, 0.014, 0.012), darkMetal), 0, -0.53 + i * 0.065, -3.372);
  }

  // Prominent dorsal carburetor air intake scoop on top of Allison cowling
  const carbScoop = new Mesh(new CylinderGeometry(0.085, 0.11, 1.08, 8), oliveMat);
  carbScoop.rotation.x = Math.PI / 2;
  carbScoop.scale.set(1.1, 1.0, 0.65);
  add(exterior, carbScoop, 0, 0.52, -2.32);
  const carbMouth = new Mesh(new CylinderGeometry(0.07, 0.07, 0.04, 8), mat(0x141618));
  carbMouth.rotation.x = Math.PI / 2;
  add(exterior, carbMouth, 0, 0.52, -2.86);

  // AVG Flying Tigers shark mouth on both deep chin cheeks
  for (const s of [-1, 1] as const) {
    const sm = buildAvgSharkMouth(s);
    add(exterior, sm, s * 0.435, -0.34, -2.72);
  }

  // 6 Allison V-1710 swept fishtail exhaust stacks per side in recessed trough
  for (const s of [-1, 1] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.04, 0.10, 1.10), mat(0x1a1c1e)), s * 0.44, 0.14, -2.30);
    for (let i = 0; i < 6; i++) {
      const stack = new Mesh(new BoxGeometry(0.09, 0.036, 0.11), darkMetal);
      stack.rotation.y = s * -0.42;
      add(exterior, stack, s * 0.47, 0.14, -2.78 + i * 0.19);
    }
  }

  // -------------------------------------------------------------------------
  // 2. Large crimson Curtiss Electric ogive spinner + broad 3-blade prop
  // -------------------------------------------------------------------------
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, 0.08, -3.36);
  const spinPts: Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const r = 0.355 * Math.pow(1 - t, 0.58);
    spinPts.push(new Vector2(Math.max(0.002, r), t * 0.78));
  }
  const spinGeo = new LatheGeometry(spinPts, 16);
  spinGeo.rotateX(-Math.PI / 2);
  propeller.add(new Mesh(spinGeo, crimsonMat));
  const collar = new Mesh(new CylinderGeometry(0.358, 0.358, 0.045, 16), chromeMat);
  collar.rotation.x = Math.PI / 2;
  add(propeller, collar, 0, 0, -0.02);

  const bladeMat = mat(0x1e2022, { roughness: 0.4, metalness: 0.25 });
  const tipMat = mat(YELLOW, { roughness: 0.5 });
  for (let i = 0; i < 3; i++) {
    const arm = new Group();
    arm.rotation.z = Math.PI / 3 + (i * Math.PI * 2) / 3;
    const blade = new Mesh(new BoxGeometry(0.145, 1.24, 0.025), bladeMat);
    blade.rotation.y = 0.25;
    add(arm, blade, 0, 0.86, -0.10);
    const tip = new Mesh(new BoxGeometry(0.115, 0.14, 0.022), tipMat);
    tip.rotation.y = 0.25;
    add(arm, tip, 0, 1.50, -0.10);
    propeller.add(arm);
  }
  const blurDisc = new Mesh(
    new CircleGeometry(1.58, 24),
    new MeshBasicMaterial({ color: 0x1e2022, transparent: true, opacity: 0.07, side: DoubleSide, depthWrite: false }),
  );
  blurDisc.position.z = -0.10;
  propeller.add(blurDisc);
  exterior.add(propeller);

  // -------------------------------------------------------------------------
  // 3. Rugged straight-LE, swept-TE P-40E wing (11.38 m) + wheel blisters
  // -------------------------------------------------------------------------
  const HALF_SPAN = 5.69;
  const wing = named(new Group(), 'wing');
  // Iconic Curtiss P-40 wing: nearly dead-straight leading edge, forward-swept trailing edge!
  const wLe = (sp: number) => -1.16 + (sp / HALF_SPAN) * 0.14;
  const wTe = (sp: number) => 1.04 - (sp / HALF_SPAN) * 0.94;

  // Rounded Curtiss wingtips: from TIP0 outwards the leading edge curves back and the
  // trailing edge curves forward (an elliptical quarter), so the tip isn't cut off square.
  const TIP0 = 4.86;
  const tipLe = (sp: number) => {
    if (sp <= TIP0) return wLe(sp);
    const u = Math.min(1, (sp - TIP0) / (HALF_SPAN - TIP0));
    return wLe(sp) + (1 - Math.max(0.12, Math.sqrt(1 - u * u))) * (wTe(sp) - wLe(sp)) * 0.3;
  };
  const tipTe = (sp: number) => {
    if (sp <= TIP0) return wTe(sp);
    const u = Math.min(1, (sp - TIP0) / (HALF_SPAN - TIP0));
    return wTe(sp) - (1 - Math.max(0.12, Math.sqrt(1 - u * u))) * (wTe(sp) - wLe(sp)) * 0.7;
  };
  const wingSpans = [0.34, 0.72, 1.70, 2.95, 4.0, 4.6, 4.8, TIP0, 5.12, 5.33, 5.49, 5.6, 5.66, HALF_SPAN];
  const wingStations = wingSpans.map((sp) => {
    const leZ = tipLe(sp);
    const fullTe = tipTe(sp);
    const inCut = sp >= 0.68 && sp <= 4.82;
    const ch = fullTe - leZ;
    const thick = ch * (0.145 - 0.05 * (sp / HALF_SPAN));
    const yOff = WING_Y + Math.max(0, sp - 0.42) * Math.tan(DIHEDRAL);
    return { span: sp, leZ, teZ: inCut ? fullTe - ch * 0.22 : fullTe, thick, yOff, teThick: inCut ? thick * 0.44 : 0.014 };
  });

  for (const s of [-1, 1] as const) {
    wing.add(buildWarhawkWing(wingStations, s, 0.022, OLIVE_DRAB, NEUTRAL_GREY));

    // Prominent twin teardrop main-wheel fairing blisters under leading edge!
    const blisterY = WING_Y + (1.28 - 0.42) * Math.tan(DIHEDRAL) - 0.12;
    const blister = new Mesh(new SphereGeometry(0.24, 12, 8), greyMat);
    blister.scale.set(0.85, 0.68, 2.45);
    add(wing, blister, s * 1.28, blisterY, -0.78);

    // Flush inner split flap + outer aileron
    const fInY = WING_Y + (0.74 - 0.42) * Math.tan(DIHEDRAL);
    const fOutY = WING_Y + (2.78 - 0.42) * Math.tan(DIHEDRAL);
    wing.add(
      buildWarhawkControl(
        `flap_${s < 0 ? 'L' : 'R'}`,
        [s * 0.74, wTe(0.74) - (wTe(0.74) - wLe(0.74)) * 0.22],
        [s * 2.78, wTe(2.78) - (wTe(2.78) - wLe(2.78)) * 0.22],
        (wTe(0.74) - wLe(0.74)) * 0.22,
        (wTe(2.78) - wLe(2.78)) * 0.22,
        0.10,
        0.075,
        fInY,
        fOutY,
        OLIVE_DRAB,
        NEUTRAL_GREY,
      ),
    );
    const aInY = WING_Y + (2.86 - 0.42) * Math.tan(DIHEDRAL);
    const aOutY = WING_Y + (4.8 - 0.42) * Math.tan(DIHEDRAL);
    wing.add(
      buildWarhawkControl(
        `aileron_${s < 0 ? 'L' : 'R'}`,
        [s * 2.86, wTe(2.86) - (wTe(2.86) - wLe(2.86)) * 0.22],
        [s * 4.8, wTe(4.8) - (wTe(4.8) - wLe(4.8)) * 0.22],
        (wTe(2.86) - wLe(2.86)) * 0.22,
        (wTe(4.8) - wLe(4.8)) * 0.22,
        0.072,
        0.044,
        aInY,
        aOutY,
        OLIVE_DRAB,
        NEUTRAL_GREY,
      ),
    );

    // Six protruding .50 cal M2 Browning barrels (staggered triplets per wing)
    const gunSpans = [2.22, 2.54, 2.86];
    gunSpans.forEach((gx, idx) => {
      const gy = WING_Y + (gx - 0.42) * Math.tan(DIHEDRAL);
      const gz = wLe(gx);
      const barrel = new Mesh(new CylinderGeometry(0.018, 0.022, 0.34, 6), darkMetal);
      barrel.rotation.x = Math.PI / 2;
      add(wing, barrel, s * gx, gy, gz - 0.14);
      add(exterior, named(new Object3D(), `muzzle_mg_${s < 0 ? idx + 1 : idx + 4}`), s * gx, gy, gz - 0.32);
    });

    // USAAF white stars in blue discs
    const stY = WING_Y + (3.80 - 0.42) * Math.tan(DIHEDRAL);
    const topS = warhawkStar(0.56);
    topS.rotation.x = -Math.PI / 2;
    topS.rotation.y = -s * DIHEDRAL;
    add(wing, topS, s * 3.80, stY + 0.109, -0.34);

    const botS = warhawkStar(0.52);
    botS.rotation.x = Math.PI / 2;
    botS.rotation.y = s * DIHEDRAL;
    add(wing, botS, s * 3.80, stY - 0.042, -0.34);
  }

  const tipY = WING_Y + (HALF_SPAN - 0.42) * Math.tan(DIHEDRAL);
  const tipZ = (tipLe(HALF_SPAN - 0.04) + tipTe(HALF_SPAN - 0.04)) * 0.5;
  add(exterior, new Mesh(new SphereGeometry(0.04, 8, 6), mat(0xd83028, { emissive: 0x500a08 })), -HALF_SPAN + 0.04, tipY, tipZ);
  add(exterior, new Mesh(new SphereGeometry(0.04, 8, 6), mat(0x28b852, { emissive: 0x08481a })), HALF_SPAN - 0.04, tipY, tipZ);
  exterior.add(wing);

  // -------------------------------------------------------------------------
  // 4. Broad Curtiss horizontal tailplane + tall rounded Curtiss fin & rudder
  // -------------------------------------------------------------------------
  const tail = named(new Group(), 'tail');
  const hStations = [
    { span: 0.08, leZ: 4.18, teZ: 4.74, thick: 0.095, yOff: 0.04, teThick: 0.048 },
    { span: 0.95, leZ: 4.30, teZ: 4.74, thick: 0.072, yOff: 0.04, teThick: 0.036 },
    { span: 1.62, leZ: 4.44, teZ: 4.74, thick: 0.048, yOff: 0.04, teThick: 0.024 },
    { span: 1.84, leZ: 4.54, teZ: 4.82, thick: 0.028, yOff: 0.04, teThick: 0.010 },
  ];
  for (const s of [-1, 1] as const) {
    tail.add(buildWarhawkWing(hStations, s, 0, OLIVE_DRAB, NEUTRAL_GREY));
    tail.add(
      buildWarhawkControl(
        `elevator_${s < 0 ? 'L' : 'R'}`,
        [s * 0.08, 4.74],
        [s * 1.62, 4.74],
        0.38,
        0.26,
        0.048,
        0.030,
        0.04,
        0.04,
        OLIVE_DRAB,
        NEUTRAL_GREY,
      ),
    );
  }
  exterior.add(tail);

  // Tall broad forward-swept Curtiss fin & rounded rudder
  // Fin leading edge and rudder trailing edge follow smooth curves through the profile's key
  // points, giving the P-40's rounded fin-and-rudder top instead of straight facets.
  const finEdge = catmullRom2(
    [[0.04, 3.66], [0.5, 3.92], [1.0, 4.17], [1.36, 4.38], [1.53, 4.6], [1.58, 4.82]],
    3,
  );
  exterior.add(
    buildCurtissFin(
      finEdge.map(([y, leZ]) => {
        const u = (y - 0.04) / 1.54;
        return { y, leZ, teZ: 4.86, thick: 0.13 - 0.1 * u, teThick: 0.06 - 0.042 * u };
      }),
      OLIVE_DRAB,
    ),
  );
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.02, 4.86);
  const rudderEdge = catmullRom2(
    [[0.0, 0.5], [0.4, 0.58], [0.8, 0.6], [1.18, 0.52], [1.42, 0.36], [1.54, 0.16], [1.57, 0.0]],
    3,
  );
  rudder.add(
    buildCurtissFin(
      rudderEdge.map(([y, teZ]) => {
        const u = y / 1.57;
        return { y, leZ: -0.02, teZ: Math.max(0.03, teZ), thick: 0.062 - 0.042 * u, teThick: 0.012 - 0.002 * u };
      }),
      OLIVE_DRAB,
    ),
  );
  exterior.add(rudder);

  // Fuselage USAAF stars flush on broad Olive Drab flanks
  for (const s of [-1, 1] as const) {
    const st = warhawkStar(0.38);
    st.rotation.y = (s * Math.PI) / 2;
    add(exterior, st, s * 0.365, 0.08, 2.04);
  }

  // -------------------------------------------------------------------------
  // 5. Unique wide-track DEAD-VERTICAL P-40E undercarriage (`gear`)
  // -------------------------------------------------------------------------
  const gear = named(new Group(), 'gear');
  const tireMat = mat(0x1b1d1f, { roughness: 0.92 });
  const strutMat = mat(0x5c6268, { roughness: 0.38, metalness: 0.62 });
  for (const s of [-1, 1] as const) {
    const rootPt = new Vector3(s * 1.28, -0.26, -0.95); // directly under wheel blisters!
    const wheelPt = new Vector3(s * 1.28, -1.40, -0.95); // DEAD VERTICAL, 0.34 tire touches -1.74!
    gear.add(bar(rootPt, wheelPt, 0.052, strutMat, 8));
    // Rear oleo scissor link
    const mid = rootPt.clone().lerp(wheelPt, 0.68);
    gear.add(bar(mid, mid.clone().add(new Vector3(0, -0.10, 0.13)), 0.015, darkMetal, 5));
    gear.add(bar(mid.clone().add(new Vector3(0, -0.10, 0.13)), wheelPt, 0.015, darkMetal, 5));
    // Forward-facing flat P-40 leg fairing panel
    add(gear, new Mesh(new BoxGeometry(0.16, 0.84, 0.04), greyMat), s * 1.28, -0.78, -0.99);
    // Stout wide-tread main wheel
    const wheel = new Mesh(new CylinderGeometry(0.34, 0.34, 0.18, 16), tireMat);
    wheel.rotation.z = Math.PI / 2;
    add(gear, wheel, wheelPt.x, wheelPt.y, wheelPt.z);
    const hub = new Mesh(new CylinderGeometry(0.15, 0.15, 0.19, 12), mat(0x42474c));
    hub.rotation.z = Math.PI / 2;
    add(gear, hub, wheelPt.x, wheelPt.y, wheelPt.z);
  }
  // Retractable tailwheel + twin open bay doors (tire bottom at -0.56, z = 5.15)
  gear.add(bar(new Vector3(0, -0.02, 4.74), new Vector3(0, -0.44, 5.15), 0.024, strutMat, 6));
  const tailWheel = new Mesh(new CylinderGeometry(0.12, 0.12, 0.07, 12), tireMat);
  tailWheel.rotation.z = Math.PI / 2;
  add(gear, tailWheel, 0, -0.44, 5.15);
  for (const s of [-1, 1] as const) {
    add(gear, new Mesh(new BoxGeometry(0.02, 0.14, 0.32), greyMat), s * 0.09, -0.16, 4.92);
  }
  exterior.add(gear);

  // -------------------------------------------------------------------------
  // 6. Unique P-40E raked 3-pane windscreen + squared hood + scalloped quarter-windows
  // -------------------------------------------------------------------------
  const p40Canopy = named(new Group(), 'canopy');
  const glassMat = new MeshStandardMaterial({
    color: 0x9ec6d8,
    roughness: 0.08,
    metalness: 0.45,
    transparent: true,
    opacity: 0.30,
    flatShading: true,
    side: DoubleSide,
    depthWrite: false,
  });
  const fr = (a: [number, number, number], b: [number, number, number], r = 0.011) =>
    p40Canopy.add(bar(new Vector3(...a), new Vector3(...b), r, oliveMat, 5));

  const wTopL: [number, number, number] = [-0.15, 0.89, -0.22];
  const wTopR: [number, number, number] = [0.15, 0.89, -0.22];
  const wBotL: [number, number, number] = [-0.18, 0.55, -0.56];
  const wBotR: [number, number, number] = [0.18, 0.55, -0.56];
  const wSideL: [number, number, number] = [-0.36, 0.49, -0.22];
  const wSideR: [number, number, number] = [0.36, 0.49, -0.22];
  const hMidR: [number, number, number] = [0.36, 0.49, 0.30];
  const hBackR: [number, number, number] = [0.33, 0.48, 0.88];

  quadPane(p40Canopy, wBotL, wBotR, wTopR, wTopL, glassMat);
  triPane(p40Canopy, wBotL, wTopL, wSideL, glassMat);
  triPane(p40Canopy, wBotR, wSideR, wTopR, glassMat);

  // Sliding hood with a rounded top: arched cross-sections lofted from the windscreen's
  // straight back edge (where the arch is flattened to match it) to the hood's rear.
  const hoodArch = (z: number, hw: number, yb: number, yt: number, round: number): [number, number, number][] => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI - (i * Math.PI) / 8;
      // `round` blends a straight-sided trapezoid (0) into a full rounded arch (1).
      const ca = Math.cos(a), sa = Math.sin(a);
      const trapX = ca * (hw * (1 - sa) + 0.16 * sa * Math.sign(ca || 1));
      const trapY = yb + (yt - yb) * sa;
      const arcX = ca * hw * (1 - 0.1 * sa);
      const arcY = yb + (yt - yb) * Math.pow(sa, 0.7);
      pts.push([trapX + (arcX - trapX) * round, trapY + (arcY - trapY) * round, z]);
    }
    return pts;
  };
  const hoodRings = [
    hoodArch(-0.22, wSideR[0], wSideR[1], wTopR[1] + 0.005, 0),
    hoodArch(0.04, 0.36, 0.49, 0.915, 0.75),
    hoodArch(0.3, hMidR[0], hMidR[1], 0.925, 1),
    hoodArch(0.88, hBackR[0], hBackR[1], 0.87, 1),
  ];
  p40Canopy.add(buildCanopyShell(hoodRings, glassMat));
  for (const ring of [hoodRings[0], hoodRings[2], hoodRings[3]]) {
    for (let j = 0; j < ring.length - 1; j++) fr(ring[j], ring[j + 1], 0.011);
  }
  for (let i = 0; i < hoodRings.length - 1; i++) {
    for (const j of [0, 3, 5, 8]) fr(hoodRings[i][j], hoodRings[i + 1][j], j === 0 || j === 8 ? 0.012 : 0.009);
  }
  for (const [a, b] of [
    [wBotL, wTopL], [wBotR, wTopR], [wTopL, wTopR], [wBotL, wBotR],
    [wBotL, wSideL], [wBotR, wSideR], [wSideL, wTopL], [wSideR, wTopR],
  ] as [[number, number, number], [number, number, number]][]) {
    fr(a, b, 0.011);
  }
  exterior.add(p40Canopy);

  // Scalloped rear quarter-windows flush on the integrated tall P-40 razorback flanks
  const qWinMat = mat(0x98bdd0, {
    roughness: 0.12,
    metalness: 0.55,
    transparent: true,
    opacity: 0.68,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  for (const s of [-1, 1] as const) {
    const qWin = new Mesh(new PlaneGeometry(0.68, 0.22), qWinMat);
    qWin.rotation.y = (s * Math.PI) / 2;
    qWin.rotation.z = s * 0.14;
    add(exterior, qWin, s * 0.345, 0.62, 1.26);
    add(exterior, new Mesh(new BoxGeometry(0.016, 0.23, 0.024), oliveMat), s * 0.352, 0.62, 1.26);
  }

  // Aft-raked Curtiss radio mast + antenna wire
  exterior.add(bar(new Vector3(0, 0.72, 1.44), new Vector3(0, 1.18, 1.52), 0.014, oliveMat, 5));
  exterior.add(bar(new Vector3(0, 1.16, 1.52), new Vector3(0, 1.56, 4.7), 0.004, darkMetal, 4));

  // -------------------------------------------------------------------------
  // 7. Unique USAAF seated pilot + zinc-chromate Curtiss P-40E cockpit
  // -------------------------------------------------------------------------
  // A-2 leather jacket, white scarf, khaki leather helmet.
  exterior.add(buildWW2Pilot(EYE, 0x583c26, { helmet: 0x4a3e2c, goggles: 0xc2c8cc }));

  // First-person zinc-chromate green Curtiss cockpit
  const intMat = mat(ZINC_CHROMATE, { roughness: 0.82 });
  add(cockpit, new Mesh(new BoxGeometry(0.72, 0.30, 0.04), mat(0x1c1e20)), 0, EYE.y - 0.24, EYE.z - 0.50);
  for (const s of [-1, 1] as const) {
    add(cockpit, new Mesh(new BoxGeometry(0.04, 0.38, 0.86), intMat), s * 0.37, EYE.y - 0.28, EYE.z - 0.14);
  }
  for (let row = 0; row < 2; row++) {
    for (let col = -2; col <= 2; col++) {
      const dial = new Mesh(new CircleGeometry(0.032, 10), mat(0x0f1113));
      add(cockpit, dial, col * 0.085, EYE.y - 0.16 - row * 0.085, EYE.z - 0.478);
      const bezel = new Mesh(new RingGeometry(0.028, 0.035, 10), chromeMat);
      add(cockpit, bezel, col * 0.085, EYE.y - 0.16 - row * 0.085, EYE.z - 0.476);
    }
  }
  cockpit.add(bar(new Vector3(0, EYE.y - 0.56, EYE.z - 0.34), new Vector3(0, EYE.y - 0.31, EYE.z - 0.32), 0.016, darkMetal, 6));
  const sightGlass = new Mesh(
    new PlaneGeometry(0.085, 0.07),
    new MeshStandardMaterial({ color: 0xffd98a, transparent: true, opacity: 0.26, side: DoubleSide, depthWrite: false }),
  );
  sightGlass.rotation.x = -0.56;
  add(cockpit, sightGlass, 0, EYE.y - 0.03, EYE.z - 0.45);

  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 1.04, 1.24, 2.35, 0, -0.02, -2.35);
  hit('pilot', 0.68, 0.88, 0.96, 0, 0.58, 0.24);
  hit('fuel', 0.94, 0.72, 1.15, 0, 0.0, -0.82);
  hit('wing_L', 5.3, 0.58, 2.2, -3.1, -0.18, -0.1);
  hit('wing_R', 5.3, 0.58, 2.2, 3.1, -0.18, -0.1);
  hit('tail', 3.7, 1.85, 1.6, 0, 0.62, 4.70);
  hit('fuselage', 0.96, 1.08, 5.2, 0, 0.04, 1.95);

  root.add(exterior, cockpit, eye);
  return root;
}
