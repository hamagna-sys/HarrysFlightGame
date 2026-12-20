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
import { add, bar, loft, type LoftStation, mat, named } from './parts';
import { buildWW2Pilot, catmullRom2, refineCamo, splinterCamo } from './ww2Parts';

/**
 * Messerschmitt Bf 109 E-3 "Emil" (Battle of Britain, 1940), built 100% from unique
 * Messerschmitt-specific geometry (nose -Z, top +Y, right wing +X, metres).
 *
 * Distinct Emil anatomy:
 * - Narrow slab-sided trapezoidal fuselage with flat vertical flanks, boxy DB 601A
 *   inverted-V cowling with twin MG 17 troughs, yellow nose, and integrated razor-slim spine.
 * - Low-mounted DB 601A exhaust stubs with glare shields + port supercharger intake elbow.
 * - Tapered straight-edge wing with BLUNT SQUARED wingtips, leading-edge slats, twin
 *   underwing bath radiators, and protruding 20 mm MG FF wing cannons.
 * - Iconic strut-braced horizontal tailplane (diagonal V-struts!) + tall yellow rudder.
 * - Low, flat-roofed boxy Emil canopy (matched to a side-profile reference): short raked
 *   windscreen rising off the high gun deck, two square side panes in the hinged hood, and
 *   a fixed rear section whose diagonal frame slopes into a high, nearly level spine.
 * - Fuselage-corner outward-splaying narrow-track undercarriage.
 */

// Exact enemy-livery keys in src/aircraft/livery.ts:
// 0xd4a428 (Yellow), 0x444e3a (RLM 71), 0x6b7064 (RLM 02), 0x8eb0c2 (RLM 65)
const YELLOW = 0xd4a428;
const RLM_71 = 0x444e3a;
const RLM_02 = 0x6b7064;
const RLM_65 = 0x8eb0c2;
const RLM_70 = 0x262c22;
const RLM_66 = 0x30363c;

const EYE = new Vector3(0, 0.84, 0.08);
const WING_Y = -0.26;
const DIHEDRAL = (6.5 * Math.PI) / 180;

// ---------------------------------------------------------------------------
// Bf 109 E-only procedural geometry builders
// ---------------------------------------------------------------------------

/**
 * 10-point slab-sided trapezoidal Bf 109 cross-section (anticlockwise seen from +Z).
 * Distinctly flat vertical sides, flat belly, and angular crowned upper deck.
 */
function emilSection(
  z: number,
  hw: number,
  yBot: number,
  yTop: number,
  crownRatio = 0.60,
): LoftStation {
  const yMidBot = yBot + (yTop - yBot) * 0.14;
  const yMidTop = yBot + (yTop - yBot) * 0.72;
  const yShoulder = yBot + (yTop - yBot) * 0.92;
  const cHw = hw * crownRatio;
  const bHw = hw * 0.74;
  return {
    z,
    points: [
      [bHw, yBot],        // 0: starboard keel corner
      [hw, yMidBot],      // 1: starboard lower slab edge
      [hw, yMidTop],      // 2: starboard upper slab edge (dead-flat vertical flank!)
      [cHw, yShoulder],   // 3: starboard crown shoulder
      [cHw * 0.35, yTop], // 4: starboard spine crest
      [-cHw * 0.35, yTop],// 5: port spine crest
      [-cHw, yShoulder],  // 6: port crown shoulder
      [-hw, yMidTop],     // 7: port upper slab edge
      [-hw, yMidBot],     // 8: port lower slab edge
      [-bHw, yBot],       // 9: port keel corner
    ],
  };
}

/**
 * Luftwaffe RLM 71 / RLM 02 splinter camouflage: straight cuts at a few angles give the
 * sharp-cornered, irregular polygons of the real factory pattern (mirrored left/right).
 * Each line is [nx, nz, d]: points with |x|*nx + z*nz > d are on its far side.
 */
const EMIL_SPLINTER_LINES: [number, number, number][] = [
  [0.94, 0.34, 1.3],
  [0.55, -0.83, 0.9],
  [0.3, 0.95, 0.2],
  [0.97, -0.24, 3.1],
  [-0.6, 0.8, -1.6],
  [0.8, 0.6, 4.0],
];
const emilSurfaceCamo = splinterCamo(RLM_71, RLM_02, EMIL_SPLINTER_LINES);
function emilSplinter(x: number, z: number): number {
  return emilSurfaceCamo.colorOf(emilSurfaceCamo.fields.map((f) => f(x, 0, z) >= 0));
}

const EMIL_CAMO = [RLM_71, RLM_02];

/** Repaint a vertex-coloured upper surface with crisp splinter camouflage. */
function splinter<T extends Mesh | Group>(o: T): T {
  const mesh = (o instanceof Mesh ? o : o.children[0]) as Mesh;
  const offset = o instanceof Mesh ? undefined : o.position.clone();
  mesh.geometry = refineCamo(mesh.geometry, EMIL_CAMO, emilSurfaceCamo, { offset });
  return o;
}

/** Tapered straight-edge Bf 109 E wing/tail loft with squared-off tips. */
function buildEmilWing(
  stations: { span: number; leZ: number; teZ: number; thick: number; yOff: number; teThick?: number }[],
  side: 1 | -1,
  camber: number,
  colorFn: (x: number, z: number, isUpper: boolean) => number,
): Mesh {
  const T = [0.0, 0.10, 0.28, 0.52, 0.78, 1.0];
  const naca = (t: number, th: number) => {
    const ct = Math.max(0.0001, t);
    return 5 * th * (0.2969 * Math.sqrt(ct) - 0.126 * ct - 0.3516 * ct * ct + 0.2843 * ct ** 3 - 0.1015 * ct ** 4);
  };
  const ringOf = (st: typeof stations[0], x: number): [number, number, number][] => {
    const chord = Math.max(0.05, st.teZ - st.leZ);
    const teH = Math.max(0.005, (st.teThick ?? 0.014) * 0.5);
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
      pts.push([x, st.yOff + yc - naca(t, st.thick) * 0.72, st.leZ + t * chord]);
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
    const midX = (ordered[i].x + ordered[i + 1].x) * 0.5;
    for (let j = 0; j < rl; j++) {
      const jn = (j + 1) % rl;
      const a = r0[j], b = r0[jn], c = r1[jn], d = r1[j];
      const midZ = (a[2] + b[2] + c[2] + d[2]) * 0.25;
      const hex = colorFn(midX, midZ, j <= 4);
      tri(a, b, c, hex);
      tri(a, c, d, hex);
    }
  }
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
  return new Mesh(geo, mat(0xffffff, { vertexColors: true, roughness: 0.74, metalness: 0.1 }));
}

function buildEmilControl(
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
    [x, y, z - th * 0.25],
    [x, y + th * 0.48, z + d * 0.10],
    [x, y + 0.005, z + d],
    [x, y - 0.005, z + d],
    [x, y - th * 0.44, z + d * 0.10],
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
  pivot.add(new Mesh(geo, mat(0xffffff, { vertexColors: true, roughness: 0.74, metalness: 0.1 })));
  return pivot;
}

function buildEmilFin(
  stations: { y: number; leZ: number; teZ: number; thick: number; teThick?: number }[],
  color: number,
): Mesh {
  const T = [0, 0.18, 0.50, 1.0];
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
  return new Mesh(geo, mat(color, { roughness: 0.74, metalness: 0.1 }));
}

/** Crisp Luftwaffe Balkenkreuz (white border + black cross, facing +Z). */
function emilBalkenkreuz(size: number): Group {
  const g = new Group();
  const layers: [number, number, number][] = [
    [size, size * 0.34, 0xf2f0e8],
    [size * 0.84, size * 0.18, 0x141414],
  ];
  layers.forEach(([l, w, hex], i) => {
    const m = mat(hex, { polygonOffset: true, polygonOffsetFactor: -1 - i, polygonOffsetUnits: -4 - i * 4 });
    for (const [a, b] of [[l, w], [w, l]]) {
      const arm = new Mesh(new PlaneGeometry(a, b), m);
      arm.position.z = 0.002 * (i + 1);
      g.add(arm);
    }
  });
  return g;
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

export function createBf109E(): Group {
  const root = new Group();
  root.name = 'bf109-e';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const yellowMat = mat(YELLOW, { roughness: 0.68, metalness: 0.1 });
  const rlm71Mat = mat(RLM_71, { roughness: 0.74, metalness: 0.1 });
  const rlm02Mat = mat(RLM_02, { roughness: 0.74, metalness: 0.1 });
  const rlm65Mat = mat(RLM_65, { roughness: 0.74, metalness: 0.08 });
  const rlm70Mat = mat(RLM_70, { roughness: 0.55, metalness: 0.18 });
  const darkMetal = mat(0x232528, { roughness: 0.45, metalness: 0.55 });

  // -------------------------------------------------------------------------
  // 1. Slab-sided trapezoidal Bf 109 E fuselage (integrated slim dorsal spine)
  // -------------------------------------------------------------------------
  const fuseStations: LoftStation[] = [
    // Proportions follow the side-profile reference: the cowling ends right at the wing
    // root's leading edge, with only a short gun deck between it and the windscreen.
    emilSection(-2.34, 0.28, -0.22, 0.34, 0.68), // spinner backplate
    emilSection(-1.84, 0.37, -0.34, 0.47, 0.64), // boxy yellow nose
    emilSection(-1.20, 0.40, -0.40, 0.58, 0.60), // gun deck rising over the DB 601A
    emilSection(-0.86, 0.40, -0.42, 0.64, 0.58), // MG 17 cowling breech deck
    emilSection(-0.54, 0.39, -0.42, 0.655, 0.58), // windscreen base, high on the gun deck
    // Cockpit: flat slab sides run straight up to the canopy sill (crown ~1 = square top).
    emilSection(-0.235, 0.355, -0.42, 0.52, 0.92), // canopy sill, front
    emilSection(0.474, 0.34, -0.40, 0.52, 0.95),   // canopy sill, rear (hood's back frame)
    // High, nearly level spine: the fuselage tapers mostly from below, as on the real Emil.
    emilSection(0.815, 0.32, -0.38, 0.89, 0.68),  // spine meets the canopy roof
    emilSection(1.57, 0.29, -0.32, 0.87, 0.6),
    emilSection(2.7, 0.25, -0.21, 0.825, 0.55),   // Balkenkreuz flank bay
    emilSection(3.43, 0.2, -0.07, 0.77, 0.52),
    emilSection(4.01, 0.16, 0.06, 0.715, 0.5),    // fin root
    emilSection(4.6, 0.11, 0.18, 0.72, 0.52),     // tailplane attachment
    emilSection(5.02, 0.05, 0.3, 0.7, 0.6),       // rudder post
  ];
  const fuseGeo = loft(fuseStations, (seg, edge) => {
    const midZ = (fuseStations[seg].z + fuseStations[seg + 1].z) * 0.5;
    if (midZ < -1.16) return YELLOW; // classic Battle of Britain yellow nose
    // Top spine & upper shoulders (edges 3..6) get RLM 71 / RLM 02 splinter;
    // tall flat slab flanks & belly get high RLM 65 light blue!
    if (edge >= 3 && edge <= 6) return seg % 2 === 0 ? RLM_71 : RLM_02;
    return RLM_65;
  });
  exterior.add(new Mesh(refineCamo(fuseGeo, EMIL_CAMO, emilSurfaceCamo), mat(0xffffff, { vertexColors: true, roughness: 0.74, metalness: 0.1 })));

  // Boxy yellow chin oil cooler under nose
  add(exterior, new Mesh(new BoxGeometry(0.32, 0.20, 0.74), yellowMat), 0, -0.45, -1.56);
  add(exterior, new Mesh(new BoxGeometry(0.26, 0.14, 0.04), mat(0x141618)), 0, -0.45, -1.94);

  // Twin MG 17 cowling troughs on top of nose
  for (const s of [-1, 1] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.055, 0.04, 0.6), darkMetal), s * 0.11, 0.6, -0.88);
  }

  // Asymmetric port-side DB 601A supercharger intake elbow
  const scElbow = new Mesh(new CylinderGeometry(0.065, 0.055, 0.62, 8), yellowMat);
  scElbow.rotation.x = Math.PI / 2;
  add(exterior, scElbow, -0.43, 0.06, -1.36);
  const scMouth = new Mesh(new CylinderGeometry(0.052, 0.052, 0.04, 8), mat(0x141618));
  scMouth.rotation.x = Math.PI / 2;
  add(exterior, scMouth, -0.43, 0.06, -1.68);

  // LOW-mounted inverted-V DB 601A exhaust stubs (6 per side) + raised glare shield!
  for (const s of [-1, 1] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.05, 0.02, 0.9), darkMetal), s * 0.40, 0.02, -1.68);
    for (let i = 0; i < 6; i++) {
      const stub = new Mesh(new CylinderGeometry(0.020, 0.025, 0.11, 5), darkMetal);
      stub.rotation.z = s * 1.1;
      stub.rotation.y = s * -0.35;
      add(exterior, stub, s * 0.40, -0.04, -2.06 + i * 0.15);
    }
  }

  // -------------------------------------------------------------------------
  // 2. Pointed two-tone VDM spinner + broad paddle 3-blade propeller
  // -------------------------------------------------------------------------
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, 0.06, -2.34);
  // Rear RLM 70 base + forward YELLOW pointed nose cap
  const spinBasePts: Vector2[] = [
    new Vector2(0.285, 0),
    new Vector2(0.255, 0.18),
    new Vector2(0.205, 0.34),
  ];
  const spinBaseGeo = new LatheGeometry(spinBasePts, 14);
  spinBaseGeo.rotateX(-Math.PI / 2);
  propeller.add(new Mesh(spinBaseGeo, rlm70Mat));

  const spinTipPts: Vector2[] = [
    new Vector2(0.205, 0.34),
    new Vector2(0.135, 0.52),
    new Vector2(0.055, 0.65),
    new Vector2(0.002, 0.72),
  ];
  const spinTipGeo = new LatheGeometry(spinTipPts, 14);
  spinTipGeo.rotateX(-Math.PI / 2);
  propeller.add(new Mesh(spinTipGeo, yellowMat));

  for (let i = 0; i < 3; i++) {
    const arm = new Group();
    arm.rotation.z = Math.PI / 3 + (i * Math.PI * 2) / 3;
    const blade = new Mesh(new BoxGeometry(0.15, 1.24, 0.024), rlm70Mat);
    blade.rotation.y = 0.28;
    add(arm, blade, 0, 0.80, -0.10);
    propeller.add(arm);
  }
  const blurDisc = new Mesh(
    new CircleGeometry(1.44, 24),
    new MeshBasicMaterial({ color: RLM_70, transparent: true, opacity: 0.07, side: DoubleSide, depthWrite: false }),
  );
  blurDisc.position.z = -0.10;
  propeller.add(blurDisc);
  exterior.add(propeller);

  // -------------------------------------------------------------------------
  // 3. Tapered straight-edge Bf 109 E wing with BLUNT SQUARED wingtips (9.87 m)
  // -------------------------------------------------------------------------
  const HALF_SPAN = 4.935;
  const wing = named(new Group(), 'wing');
  const wingLe = (sp: number) => -1.04 + (sp / HALF_SPAN) * 0.44;
  const wingTe = (sp: number) => 0.94 - (sp / HALF_SPAN) * 0.50;

  const wingStations = [0.28, 0.60, 1.60, 2.75, 3.95, 4.78, HALF_SPAN].map((sp) => {
    const leZ = wingLe(sp);
    const fullTe = wingTe(sp);
    const inCut = sp >= 0.56 && sp <= 4.68;
    const ch = fullTe - leZ;
    const thick = ch * (0.14 - 0.04 * (sp / HALF_SPAN));
    const yOff = WING_Y + Math.max(0, sp - 0.34) * Math.tan(DIHEDRAL);
    return { span: sp, leZ, teZ: inCut ? fullTe - ch * 0.24 : fullTe, thick, yOff, teThick: inCut ? thick * 0.44 : 0.014 };
  });

  for (const s of [-1, 1] as const) {
    wing.add(
      splinter(buildEmilWing(wingStations, s, 0.020, (x, z, isUpper) => (isUpper ? emilSplinter(x, z) : RLM_65))),
    );
    // Crisp RLM 02 hinge fairing brackets under ailerons
    for (const bx of [1.20, 2.35, 3.60]) {
      const by = WING_Y + (bx - 0.34) * Math.tan(DIHEDRAL);
      add(wing, new Mesh(new BoxGeometry(0.04, 0.06, 0.16), rlm02Mat), s * bx, by - 0.08, wingTe(bx) - 0.32);
    }

    // Twin underwing rectangular bath radiators tucked beneath inner wing
    const radY = WING_Y + (1.36 - 0.34) * Math.tan(DIHEDRAL);
    add(wing, new Mesh(new BoxGeometry(0.68, 0.18, 0.86), rlm65Mat), s * 1.36, radY - 0.11, 0.28);
    add(wing, new Mesh(new BoxGeometry(0.60, 0.12, 0.04), mat(0x141618)), s * 1.36, radY - 0.11, -0.16);

    // Flush inner flap + outer aileron
    const fInY = WING_Y + (0.62 - 0.34) * Math.tan(DIHEDRAL);
    const fOutY = WING_Y + (2.56 - 0.34) * Math.tan(DIHEDRAL);
    wing.add(
      splinter(buildEmilControl(
        `flap_${s < 0 ? 'L' : 'R'}`,
        [s * 0.62, wingTe(0.62) - (wingTe(0.62) - wingLe(0.62)) * 0.24],
        [s * 2.56, wingTe(2.56) - (wingTe(2.56) - wingLe(2.56)) * 0.24],
        (wingTe(0.62) - wingLe(0.62)) * 0.24,
        (wingTe(2.56) - wingLe(2.56)) * 0.24,
        0.095,
        0.072,
        fInY,
        fOutY,
        RLM_71,
        RLM_65,
      )),
    );
    const aInY = WING_Y + (2.64 - 0.34) * Math.tan(DIHEDRAL);
    const aOutY = WING_Y + (4.64 - 0.34) * Math.tan(DIHEDRAL);
    wing.add(
      splinter(buildEmilControl(
        `aileron_${s < 0 ? 'L' : 'R'}`,
        [s * 2.64, wingTe(2.64) - (wingTe(2.64) - wingLe(2.64)) * 0.24],
        [s * 4.64, wingTe(4.64) - (wingTe(4.64) - wingLe(4.64)) * 0.24],
        (wingTe(2.64) - wingLe(2.64)) * 0.24,
        (wingTe(4.64) - wingLe(4.64)) * 0.24,
        0.070,
        0.044,
        aInY,
        aOutY,
        RLM_02,
        RLM_65,
      )),
    );

    // Protruding 20 mm MG FF wing cannon barrel + cowling MG 17 muzzle
    const canY = WING_Y + (2.15 - 0.34) * Math.tan(DIHEDRAL);
    const canZ = wingLe(2.15);
    const barrel = new Mesh(new CylinderGeometry(0.022, 0.028, 0.42, 6), darkMetal);
    barrel.rotation.x = Math.PI / 2;
    add(wing, barrel, s * 2.15, canY, canZ - 0.16);
    add(exterior, named(new Object3D(), `muzzle_cannon_${s < 0 ? 1 : 2}`), s * 2.15, canY, canZ - 0.38);
    add(exterior, named(new Object3D(), `muzzle_mg_${s < 0 ? 1 : 2}`), s * 0.11, 0.54, -1.36);

    // Upper & lower wing Balkenkreuz
    const bxY = WING_Y + (3.25 - 0.34) * Math.tan(DIHEDRAL);
    const topCross = emilBalkenkreuz(0.84);
    topCross.rotation.x = -Math.PI / 2;
    topCross.rotation.y = -s * DIHEDRAL;
    add(wing, topCross, s * 3.25, bxY + 0.098, -0.14);

    const botCross = emilBalkenkreuz(0.76);
    botCross.rotation.x = Math.PI / 2;
    botCross.rotation.y = s * DIHEDRAL;
    add(wing, botCross, s * 3.25, bxY - 0.040, -0.14);
  }

  // Wingtip nav lights
  const tipY = WING_Y + (HALF_SPAN - 0.34) * Math.tan(DIHEDRAL);
  add(exterior, new Mesh(new SphereGeometry(0.038, 8, 6), mat(0xd83028, { emissive: 0x500a08 })), -HALF_SPAN + 0.02, tipY, -0.50);
  add(exterior, new Mesh(new SphereGeometry(0.038, 8, 6), mat(0x28b852, { emissive: 0x08481a })), HALF_SPAN - 0.02, tipY, -0.50);
  exterior.add(wing);

  // -------------------------------------------------------------------------
  // 4. Iconic STRUT-BRACED horizontal tailplane + tall yellow Emil rudder
  // -------------------------------------------------------------------------
  const tail = named(new Group(), 'tail');
  const hY = 0.83; // high-mounted Emil tailplane, on the fin above the spine
  const hStations = [
    { span: 0.06, leZ: 4.38, teZ: 4.80, thick: 0.085, yOff: hY, teThick: 0.042 },
    { span: 0.85, leZ: 4.44, teZ: 4.80, thick: 0.068, yOff: hY, teThick: 0.034 },
    { span: 1.44, leZ: 4.50, teZ: 4.80, thick: 0.050, yOff: hY, teThick: 0.024 },
    { span: 1.54, leZ: 4.54, teZ: 4.94, thick: 0.036, yOff: hY, teThick: 0.012 },
  ];
  for (const s of [-1, 1] as const) {
    tail.add(splinter(buildEmilWing(hStations, s, 0, (x, z, isUpper) => (isUpper ? emilSplinter(x, z) : RLM_65))));
    tail.add(
      splinter(buildEmilControl(
        `elevator_${s < 0 ? 'L' : 'R'}`,
        [s * 0.08, 4.80],
        [s * 1.44, 4.80],
        0.34,
        0.24,
        0.044,
        0.026,
        hY,
        hY,
        RLM_71,
        RLM_65,
      )),
    );
    // Signature Bf 109 E diagonal tailplane brace strut!
    tail.add(bar(new Vector3(s * 0.12, 0.36, 4.56), new Vector3(s * 0.92, hY - 0.02, 4.62), 0.020, rlm65Mat, 5));
  }
  exterior.add(tail);

  // Tall narrow vertical fin + full-height YELLOW Emil rudder
  // Fin and rudder sit on top of the high rear fuselage; their outlines follow smooth curves
  // through the reference profile's key points.
  const finEdge = catmullRom2(
    [[0.66, 4.04], [0.95, 4.3], [1.25, 4.52], [1.45, 4.68], [1.55, 4.82], [1.575, 4.92]],
    3,
  );
  exterior.add(
    buildEmilFin(
      finEdge.map(([y, leZ]) => {
        const u = (y - 0.66) / 0.92;
        return { y, leZ, teZ: 4.96, thick: 0.115 - 0.085 * u, teThick: 0.054 - 0.036 * u };
      }),
      RLM_71,
    ),
  );
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.3, 4.96);
  const rudderEdge = catmullRom2(
    [[0, 0.3], [0.35, 0.46], [0.75, 0.52], [1.0, 0.46], [1.15, 0.32], [1.25, 0.14], [1.275, 0.04]],
    3,
  );
  rudder.add(
    buildEmilFin(
      rudderEdge.map(([y, teZ]) => {
        const u = y / 1.275;
        return { y, leZ: -0.02, teZ, thick: 0.054 - 0.034 * u, teThick: 0.012 - 0.002 * u };
      }),
      YELLOW,
    ),
  );
  exterior.add(rudder);

  // Fuselage Balkenkreuz crosses flush on flat RLM 65 slab flanks
  for (const s of [-1, 1] as const) {
    const cross = emilBalkenkreuz(0.54);
    cross.rotation.y = (s * Math.PI) / 2;
    add(exterior, cross, s * 0.268, 0.22, 2.38);
  }

  // -------------------------------------------------------------------------
  // 5. Unique fuselage-corner outward-splaying Bf 109 undercarriage (`gear`)
  // -------------------------------------------------------------------------
  const gear = named(new Group(), 'gear');
  const tireMat = mat(0x1b1d1f, { roughness: 0.92 });
  const strutMat = mat(0x3a3e42, { roughness: 0.4, metalness: 0.6 });
  for (const s of [-1, 1] as const) {
    const rootPt = new Vector3(s * 0.42, -0.32, -0.84); // mounted right at fuselage corner!
    const wheelPt = new Vector3(s * 1.02, -1.36, -0.88); // bottom of 0.30 tire at -1.66!
    gear.add(bar(rootPt, wheelPt, 0.042, strutMat, 6));
    const door = new Mesh(new BoxGeometry(0.15, 0.96, 0.036), rlm65Mat);
    door.position.copy(rootPt).lerp(wheelPt, 0.46);
    door.position.x += s * 0.04;
    door.rotation.z = s * 0.52;
    gear.add(door);
    const wheel = new Mesh(new CylinderGeometry(0.30, 0.30, 0.14, 16), tireMat);
    wheel.rotation.z = Math.PI / 2;
    add(gear, wheel, wheelPt.x, wheelPt.y, wheelPt.z);
    const hub = new Mesh(new CylinderGeometry(0.12, 0.12, 0.15, 10), darkMetal);
    hub.rotation.z = Math.PI / 2;
    add(gear, hub, wheelPt.x, wheelPt.y, wheelPt.z);
  }
  gear.add(bar(new Vector3(0, 0.24, 4.8), new Vector3(0, -0.305, 5.18), 0.022, strutMat, 5));
  const tailWheel = new Mesh(new CylinderGeometry(0.10, 0.10, 0.06, 10), tireMat);
  tailWheel.rotation.z = Math.PI / 2;
  add(gear, tailWheel, 0, -0.305, 5.18);
  exterior.add(gear);

  // -------------------------------------------------------------------------
  // 6. Unique boxy flat-slab trapezoidal Bf 109 E greenhouse canopy
  // -------------------------------------------------------------------------
  const emilCanopy = named(new Group(), 'canopy');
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
  const fr = (a: [number, number, number], b: [number, number, number], r = 0.015) =>
    emilCanopy.add(bar(new Vector3(...a), new Vector3(...b), r, rlm71Mat, 4));

  // Matched to a side-profile reference. All points are [x, y, z]; right side shown, the
  // left is mirrored. The sill sits on the fuselage's flat-side shoulders, the roof is flat.
  type P = [number, number, number];
  const mir = (p: P): P => [-p[0], p[1], p[2]];
  const ROOF_Y = 0.89;
  const SILL: [number, number] = [0.325, 0.445]; // x, y of the canopy's lower edge
  // Windscreen: flat armoured front panel rising off the gun deck, side panels down to the sill.
  const wsBot: P = [0.17, 0.6, -0.54];   // front panel, bottom (on the gun deck)
  const wsTop: P = [0.2, ROOF_Y, -0.365]; // front panel, top
  const wsDeck: P = [0.226, 0.569, -0.54]; // side panel's front-bottom corner on the deck shoulder
  const wsPostTop: P = [0.21, ROOF_Y, -0.235]; // windscreen rear post
  const wsPostBot: P = [SILL[0], SILL[1], -0.235];
  // Hinged hood: two square side panes split by a vertical post.
  const hoodMidTop: P = [0.21, ROOF_Y, 0.1];
  const hoodMidBot: P = [SILL[0], SILL[1], 0.1];
  const hoodRearTop: P = [0.21, ROOF_Y, 0.474];
  const hoodRearBot: P = [SILL[0], SILL[1], 0.474];
  // Fixed rear section: roof continues while a diagonal frame follows the rising spine.
  const rearTop: P = [0.16, ROOF_Y, 0.815];
  const rearSpine: P = [0.218, 0.79, 0.815]; // the spine's shoulder where the canopy ends

  const pane = (pts: P[]) => {
    for (let k = 1; k < pts.length - 1; k++) triPane(emilCanopy, pts[0], pts[k], pts[k + 1], glassMat);
  };
  pane([mir(wsBot), wsBot, wsTop, mir(wsTop)]); // front panel
  // Flat roof, following the roof edge from the windscreen back to the spine.
  pane([mir(wsTop), wsTop, wsPostTop, hoodRearTop, rearTop, mir(rearTop), mir(hoodRearTop), mir(wsPostTop)]);
  for (const m of [(p: P) => p, mir]) {
    pane([wsBot, wsDeck, wsPostBot, wsPostTop, wsTop].map(m)); // windscreen side panel
    pane([wsPostBot, hoodRearBot, hoodRearTop, wsPostTop].map(m)); // hood side
    pane([hoodRearBot, rearSpine, rearTop, hoodRearTop].map(m)); // fixed rear side panel
  }
  // Painted end plate where the roof overhangs the spine's rounded shoulders.
  const endPlate = new BufferGeometry().setFromPoints(
    [mir(rearTop), rearTop, rearSpine, mir(rearTop), rearSpine, mir(rearSpine)].map((p) => new Vector3(...p)),
  );
  endPlate.computeVertexNormals();
  emilCanopy.add(new Mesh(endPlate, mat(RLM_71, { side: DoubleSide, roughness: 0.74 })));

  // Heavy RLM 71 framing.
  const frames: [P, P][] = [
    [mir(wsBot), wsBot], [mir(wsTop), wsTop], [mir(wsPostTop), wsPostTop],
    [mir(hoodMidTop), hoodMidTop], [mir(hoodRearTop), hoodRearTop], [mir(rearTop), rearTop],
  ];
  for (const m of [(p: P) => p, mir]) {
    const side: [P, P][] = [
      [wsBot, wsTop], [wsBot, wsDeck], [wsDeck, wsPostBot], [wsTop, wsPostTop], [wsPostTop, wsPostBot],
      [wsPostBot, hoodRearBot], [wsPostTop, hoodRearTop], [hoodMidTop, hoodMidBot], [hoodRearTop, hoodRearBot],
      [hoodRearTop, rearTop], [hoodRearBot, rearSpine], [rearSpine, rearTop],
    ];
    for (const [a, b] of side) frames.push([m(a), m(b)]);
  }
  for (const [a, b] of frames) fr(a, b, 0.016);
  exterior.add(emilCanopy);

  // Short angled Luftwaffe mast + antenna wire
  exterior.add(bar(new Vector3(0, 0.88, 0.84), new Vector3(0, 1.32, 0.88), 0.013, rlm71Mat, 4));
  exterior.add(bar(new Vector3(0, 1.3, 0.88), new Vector3(0, 1.5, 4.82), 0.004, darkMetal, 4));

  // -------------------------------------------------------------------------
  // 7. Unique Luftwaffe pilot (with yellow Mae West!) + RLM 66 Emil cockpit
  // -------------------------------------------------------------------------
  // Grey-blue flying suit with the signature yellow Schwimmweste (life vest).
  exterior.add(buildWW2Pilot(EYE, 0x3a424c, { collar: 0xd8b428, lifeVest: true, helmet: 0x282624 }));

  // First-person RLM 66 dark slate cockpit + Revi C/12D reflector sight
  const intMat = mat(RLM_66, { roughness: 0.82 });
  // Sized to stay inside the narrow canopy: the panel fits between the
  // windscreen side panes and the side walls stop at the sill (y 0.445).
  add(cockpit, new Mesh(new BoxGeometry(0.46, 0.24, 0.04), intMat), 0, EYE.y - 0.25, EYE.z - 0.48);
  for (const s of [-1, 1] as const) {
    add(cockpit, new Mesh(new BoxGeometry(0.04, 0.34, 0.82), intMat), s * 0.3, EYE.y - 0.57, EYE.z - 0.12);
  }
  for (let i = -2; i <= 2; i++) {
    const dial = new Mesh(new CircleGeometry(0.032, 10), mat(0x101214));
    add(cockpit, dial, i * 0.088, EYE.y - 0.2, EYE.z - 0.458);
    const ring = new Mesh(new RingGeometry(0.028, 0.035, 10), mat(0x9ca4a8));
    add(cockpit, ring, i * 0.088, EYE.y - 0.2, EYE.z - 0.456);
  }
  // German KG 13 straight stick
  cockpit.add(bar(new Vector3(0, EYE.y - 0.54, EYE.z - 0.32), new Vector3(0, EYE.y - 0.30, EYE.z - 0.30), 0.016, darkMetal, 6));
  const revi = new Mesh(
    new PlaneGeometry(0.08, 0.065),
    new MeshStandardMaterial({ color: 0xffd27a, transparent: true, opacity: 0.26, side: DoubleSide, depthWrite: false }),
  );
  revi.rotation.x = -0.55;
  add(cockpit, revi, 0.03, EYE.y - 0.03, EYE.z - 0.43);

  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.96, 1.08, 1.81, 0, 0.02, -2.155);
  hit('pilot', 0.62, 0.85, 0.90, 0, 0.55, 0.08);
  hit('fuel', 0.85, 0.65, 1.00, 0, 0.0, -0.75);
  hit('wing_L', 4.6, 0.55, 1.9, -2.7, -0.18, -0.1);
  hit('wing_R', 4.6, 0.55, 1.9, 2.7, -0.18, -0.1);
  hit('tail', 3.1, 1.4, 1.4, 0, 0.95, 5.0);
  hit('fuselage', 0.88, 1.2, 5.5, 0, 0.18, 2.0);

  root.add(exterior, cockpit, eye);
  return root;
}
