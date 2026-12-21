import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, camoStrips, flap, paintStrips, wingPanel } from './biplaneParts';

/**
 * Low-poly Nieuport 28 C.1 (1918), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.16 m (equal-span upper & lower two-spar wings with
 * rounded tips), length 6.40 m, sleek circular/cylindrical fuselage tapering
 * gracefully to the tail, tight full-ring aluminium rotary cowling for the
 * 160 hp Gnome Monosoupape 9N, twin Vickers mounted staggered on the port (-X)
 * nose, parallel vertical interplane struts (no V-struts), triangular fixed fin
 * with rounded French tricolour rudder, and classic French 5-tone camouflage
 * (olive/tan/brown over pale buff undersides) with AEF 94th Aero Squadron
 * cowling trim and red-white-blue cocardes.
 */

const CAMO_OLIVE = 0x4b5835; // French 5-tone dark olive-green
const CAMO_TAN = 0x9c824c; // French 5-tone ochre-tan
const CAMO_BROWN = 0x6c4c34; // French 5-tone chestnut brown
const BUFF = 0xd6caa4; // pale buff doped linen underside
const COWL = 0xb4b9be; // tight spun-aluminium rotary cowling
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const FR_BLUE = 0x1f3a8a;
const FR_RED = 0xb42a2a;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.84;
/** Pilot eye position: seated cleanly inside the circular fuselage just aft of the upper wing cutout. */
const EYE = new Vector3(0, 0.75, 0.68);

const UPPER_Y = 0.90;
const LOWER_Y = -0.36;
const WING_T = 0.062;
const LOWER_ROOT_X = 0.37;
const DIHEDRAL = (2.0 * Math.PI) / 180;
const LOWER_OUTER_SPAN = (4.08 - LOWER_ROOT_X) / Math.cos(DIHEDRAL); // 8.16 m equal span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

export function createNieuport28(): Group {
  const root = new Group();
  root.name = 'nieuport-28';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const olive = mat(CAMO_OLIVE);
  const tan = mat(CAMO_TAN);
  const brown = mat(CAMO_BROWN);
  const buff = mat(BUFF, { emissive: 0x353126 });
  const cowlMat = mat(COWL, { metalness: 0.56, roughness: 0.36 });
  const cowlDouble = mat(COWL, { metalness: 0.56, roughness: 0.36, side: DoubleSide });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Sleek circular/cylindrical fuselage tapering gracefully to the tail (12-sided loft) ---
  const fuselage: LoftStation[] = [
    roundStation(-1.58, 0.41, 0.41, NOSE_Y),
    roundStation(-0.88, 0.42, 0.42, 0.03),
    roundStation(0.45, 0.40, 0.40, 0.02),
    roundStation(1.65, 0.31, 0.32, 0.03),
    roundStation(2.85, 0.17, 0.22, 0.04),
    roundStation(HINGE_Z, 0.04, 0.14, 0.05),
  ];
  const camoPalette = [CAMO_OLIVE, CAMO_TAN, CAMO_BROWN];
  const isRoundUnderside = (edge: number) => edge === 0 || edge === 10 || edge === 11;
  const fuselageGeo = loft(fuselage, (segment, edge) => {
    if (segment === 0) return COWL;
    if (isRoundUnderside(edge)) return BUFF;
    return camoPalette[(segment * 2 + Math.floor(edge / 2)) % 3];
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Sleek tapered headrest fairing along the circular upper spine behind the cockpit.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.12 + 0.08 * Math.min(h / 0.12, 1);
    const y0 = fuselageTop(z) - 0.012;
    return {
      z,
      points: [
        [w, y0],
        [0.82 * w, y0 + 0.62 * h],
        [0.34 * w, y0 + h],
        [-0.34 * w, y0 + h],
        [-0.82 * w, y0 + 0.62 * h],
        [-w, y0],
      ],
    };
  };
  exterior.add(new Mesh(loft([deck(1.06, 0), deck(1.18, 0.12), deck(1.68, 0.09), deck(2.35, 0)], () => CAMO_BROWN), mat(0xffffff, { vertexColors: true })));

  // Open cockpit: dark interior opening, stitched leather rim, and small windscreen.
  const cockpitZ = EYE.z + 0.10;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.28, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.28, 0.33, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, cockpitZ);

  const screen = new Mesh(
    new BoxGeometry(0.28, 0.12, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.40;
  add(exterior, screen, 0, top + 0.072, cockpitZ - 0.33);

  // --- Signature staggered twin port-side (-X) synchronised .303 Vickers machine guns ---
  // Gun 1 (upper-port) & Gun 2 (lower-port, staggered slightly forward/outboard on left flank).
  const gunConfigs = [
    { idx: 1, x: -0.14, y: 0.45, zCenter: -1.16, muzzleZ: -1.68, breechZ: -0.58 },
    { idx: 2, x: -0.28, y: 0.34, zCenter: -1.26, muzzleZ: -1.78, breechZ: -0.68 },
  ] as const;
  for (const g of gunConfigs) {
    add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 1.00, 7).rotateX(Math.PI / 2), steel), g.x, g.y, g.zCenter);
    add(exterior, new Mesh(new BoxGeometry(0.088, 0.105, 0.28), steel), g.x, g.y + 0.005, g.breechZ);
    const muzzle = named(new Object3D(), `muzzle_mg_${g.idx}`);
    muzzle.position.set(g.x, g.y, g.muzzleZ);
    exterior.add(muzzle);
  }

  // --- Tight full-ring spun aluminium rotary cowling with bold 94th Aero Squadron white/blue trim ---
  const cowlShell = new CylinderGeometry(0.435, 0.425, 0.36, 20, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowlShell, cowlDouble), 0, NOSE_Y, -1.73);
  // Crisp white + French/AEF blue racing band around the front cowling ring.
  const whiteBand = new CylinderGeometry(0.438, 0.436, 0.085, 20, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(whiteBand, mat(WHITE)), 0, NOSE_Y, -1.83);
  const blueBand = new CylinderGeometry(0.438, 0.436, 0.060, 20, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(blueBand, mat(FR_BLUE)), 0, NOSE_Y, -1.755);
  // Rounded full-ring cowling lip & dark inner bulkhead.
  const cowlLip = new Mesh(new RingGeometry(0.25, 0.436, 20), cowlMat);
  cowlLip.rotation.y = Math.PI;
  add(exterior, cowlLip, 0, NOSE_Y, -1.91);
  add(exterior, new Mesh(new CircleGeometry(0.41, 18), mat(0x161616)), 0, NOSE_Y, -1.56).rotation.y = Math.PI;

  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.40, -1.68);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.98);
  // 160 hp Gnome Monosoupape 9N nine-cylinder rotary spins with the propeller.
  const engine = new Group();
  engine.position.z = 0.24;
  const cylMat = mat(0x323232, { metalness: 0.62, roughness: 0.38 });
  engine.add(new Mesh(new CylinderGeometry(0.11, 0.11, 0.14, 9).rotateX(Math.PI / 2), cylMat));
  for (let i = 0; i < 9; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 9;
    add(arm, new Mesh(new CylinderGeometry(0.048, 0.046, 0.25, 6), cylMat), 0, 0.23, 0);
    engine.add(arm);
  }
  propeller.add(engine);
  add(propeller, new Mesh(new CylinderGeometry(0.085, 0.105, 0.12, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.155, 1.10, 0.042), wood);
    blade.position.y = sign * 0.61;
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.18, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Upper wing: 8.16 m equal span (±4.08 m), graceful rounded tips, French 5-tone camo ---
  const upper = new Group();
  upper.position.y = UPPER_Y;
  const upperOutline: [number, number][] = [
    [-3.68, 0.56], [3.68, 0.56], [3.94, 0.44], [4.08, 0.18], [4.08, -0.22], [3.92, -0.50], [3.62, -0.62],
    [0.44, -0.62], [0.28, -0.32], [-0.28, -0.32], [-0.44, -0.62],
    [-3.62, -0.62], [-3.92, -0.50], [-4.08, -0.22], [-4.08, 0.18], [-3.94, 0.44],
  ];
  wingPanel(upper, upperOutline, WING_T, olive, buff);
  paintStrips(upper, camoStrips(-3.56, 3.56, 0.52, -0.56, 0.52, 1.65, -0.40, 0.0), WING_T, tan);
  paintStrips(upper, camoStrips(-3.56, 3.56, 0.52, -0.56, 0.46, 1.65, -0.40, 0.85), WING_T, brown);
  for (const s of [-1, 1]) {
    const r = cocarde(0.46);
    r.rotation.x = -Math.PI / 2;
    add(upper, r, s * 3.12, WING_T / 2 + 0.004, 0.04);
  }
  exterior.add(upper);

  // --- Lower wing: equal 8.16 m span (±4.08 m), two-spar, rounded tips, lower-wing ailerons ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT_X, LOWER_Y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_OUTER_SPAN;
    const outline: [number, number][] = [
      [0, 0.24], [s * (L - 0.40), 0.24], [s * (L - 0.14), 0.12], [s * L, -0.10],
      [s * L, -0.44], [s * (L - 0.12), -0.66], [s * (L - 0.26), -0.74],
      [s * (L - 0.26), -0.44], [s * (L - 1.98), -0.44], [s * (L - 1.98), -0.74], [0, -0.74],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T * 0.94, olive, buff);
    const xMin = Math.min(0, s * (L - 0.46));
    const xMax = Math.max(0, s * (L - 0.46));
    paintStrips(half, camoStrips(xMin, xMax, 0.21, -0.42, 0.48, 1.60, -0.34, 0.25), WING_T * 0.94, tan);
    paintStrips(half, camoStrips(xMin, xMax, 0.21, -0.42, 0.42, 1.60, -0.34, 1.05), WING_T * 0.94, brown);
    // Nieuport 28 mounted its long narrow ailerons on the lower wing, inset neatly inside the rounded tips.
    half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.70, 0.30, s * (L - 1.12), 0, 0.44, olive, buff, 0.042));
    const u = cocarde(0.42);
    u.rotation.x = Math.PI / 2;
    add(half, u, s * (L - 0.96), UNDER_Y, 0.26);
    exterior.add(half);
  }

  // --- Single-bay PARALLEL vertical interplane struts (NOT V-struts!), cabanes, and bracing wires ---
  const lowerYAt = (x: number) => LOWER_Y + (Math.abs(x) - LOWER_ROOT_X) * Math.tan(DIHEDRAL) + WING_T * 0.47;
  const upperBottom = UPPER_Y - WING_T / 2;
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  for (const s of [-1, 1]) {
    // Splayed steel cabane struts.
    exterior.add(bar(new Vector3(s * 0.34, 0.36, -0.68), new Vector3(s * 0.48, upperBottom, -0.36), 0.020, steel));
    exterior.add(bar(new Vector3(s * 0.34, 0.36, 0.06), new Vector3(s * 0.48, upperBottom, 0.34), 0.020, steel));
    // Parallel wooden interplane struts at x = ±2.62 m (two-spar front + rear struts).
    const sx = s * 2.62;
    const ly = lowerYAt(sx);
    exterior.add(bar(new Vector3(sx, ly, -0.06), new Vector3(sx, upperBottom, -0.36), 0.028, wood));
    exterior.add(bar(new Vector3(sx, ly, 0.56), new Vector3(sx, upperBottom, 0.34), 0.028, wood));
    // Cross-bracing flying & landing wires in front and rear planes.
    for (const [zl, zu] of [[-0.06, -0.36], [0.56, 0.34]]) {
      exterior.add(bar(new Vector3(s * 0.40, LOWER_Y + 0.02, zl), new Vector3(sx, upperBottom, zu), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * 0.48, upperBottom, zu), new Vector3(sx, ly, zl), 0.007, wire, 3));
    }
  }

  // --- Tail: swept rounded tailplane, triangular fixed fin, and rounded French tricolour rudder ---
  const tail = new Group();
  tail.position.set(0, 0.14, 0);
  const tailplane: [number, number][] = [
    [-0.18, -3.02], [0.18, -3.02], [1.22, -3.38], [1.38, -3.62],
    [1.38, -3.80], [-1.38, -3.80], [-1.38, -3.62], [-1.22, -3.38],
  ];
  tail.add(new Mesh(slab(tailplane, 0.044), olive));
  add(tail, new Mesh(slab(tailplane, 0.004), buff), 0, -0.025, 0);
  paintStrips(tail, camoStrips(-1.05, 1.05, -3.40, -3.77, 0.42, 1.10, -0.18, 0.15), 0.044, tan);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.32, 0.42, s * 0.72, 0, 3.80, olive, buff, 0.036));
  exterior.add(tail);

  // Clean triangular fixed vertical fin ahead of the rudder.
  const fin: [number, number][] = [[-HINGE_Z, 0.14], [-3.02, 0.14], [-3.42, 0.50], [-HINGE_Z, 0.86]];
  exterior.add(new Mesh(sideSlab(fin, 0.044), olive));

  // Rounded French tricolour rudder (blue, white, red).
  // Total length: HINGE_Z (3.84) + RUDDER_DEPTH (0.52) - (-2.04) = 6.40 m.
  const RUDDER_DEPTH = 0.52;
  const rudderOutline: [number, number][] = [
    [0, -0.04], [0.28, -0.03], [0.46, 0.14], [0.52, 0.44], [0.47, 0.76], [0.30, 0.98], [0.08, 1.04], [0, 0.96],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [FR_BLUE, WHITE, FR_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.040), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage cocardes + iconic 94th Aero Squadron "Hat in the Ring" circular red-on-white badge.
  for (const s of [-1, 1]) {
    // 94th Aero Squadron circular ring badge on mid fuselage (z = 1.45, rx ≈ 0.325).
    const badge = hatInTheRing(0.18);
    badge.rotation.y = Math.atan2(s, 0.085);
    add(exterior, badge, s * 0.332, 0.03, 1.45);
    // French/AEF cocarde further aft (z = 2.35, rx ≈ 0.228).
    const r = cocarde(0.21);
    r.rotation.y = Math.atan2(s, 0.116);
    add(exterior, r, s * 0.234, 0.035, 2.35);
  }

  // --- Fixed undercarriage: matches spec gear.mainWheel [0.74, -1.44, -0.58] ---
  const AXLE = new Vector3(0, -1.11, -0.58);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.28, -0.37, -1.00), new Vector3(s * 0.58, AXLE.y, AXLE.z), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.28, -0.37, -0.14), new Vector3(s * 0.58, AXLE.y, AXLE.z), 0.024, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.33, 0.33, 0.09, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.74, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.10, 14).rotateZ(Math.PI / 2), buff), s * 0.74, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.77, AXLE.y, AXLE.z), new Vector3(0.77, AXLE.y, AXLE.z), 0.028, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.52, 3.74].
  exterior.add(bar(new Vector3(0, -0.09, 3.24), new Vector3(0, -0.50, 3.72), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.05, 3.68), new Vector3(0, -0.36, 3.55), 0.014, steel));

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.38, 0.31);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (7 core zones) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.92, 0.92, 0.76, 0, NOSE_Y, -1.62);
  hit('pilot', 0.50, 0.78, 0.58, 0, 0.50, cockpitZ);
  hit('fuel', 0.68, 0.52, 0.56, 0, 0.04, -0.15);
  add(root, stackedWingHit('hit_wing_L', 2, 3.70, 1.46, 1.55, hitMat), -2.22, 0.27, 0.12);
  add(root, stackedWingHit('hit_wing_R', 2, 3.70, 1.46, 1.55, hitMat), 2.22, 0.27, 0.12);
  hit('tail', 2.85, 1.18, 1.25, 0, 0.42, 3.84);
  hit('fuselage', 0.84, 0.86, 4.45, 0, 0.03, 1.25);

  root.add(exterior, cockpit, eye);
  return root;
}

/** 12-sided circular/elliptical fuselage cross-section, anticlockwise seen from behind (+Z). */
function roundStation(z: number, rx: number, ry: number, cy: number): LoftStation {
  const points: [number, number][] = [];
  for (let k = 0; k < 12; k++) {
    const a = -Math.PI / 2 + (k + 0.5) * ((Math.PI * 2) / 12);
    points.push([Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return { z, points };
}

/** Height of the circular fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  const topY = (cy: number, ry: number) => cy + ry * Math.sin((5.5 * Math.PI) / 12); // top flat of 12-gon
  if (z < 0.45) {
    const t = (z + 0.88) / 1.33;
    return topY(0.03 - 0.01 * t, 0.42 - 0.02 * t);
  }
  if (z < 1.65) {
    const t = (z - 0.45) / 1.20;
    return topY(0.02 + 0.01 * t, 0.40 - 0.08 * t);
  }
  const t = (z - 1.65) / 1.20;
  return topY(0.03 + 0.01 * t, 0.32 - 0.10 * t);
}

/** French/AEF cocarde: red outside, white, blue centre. Faces +Z. */
function cocarde(radius: number): Group {
  return roundel([
    [radius, FR_RED],
    [radius * 0.66, WHITE],
    [radius * 0.33, FR_BLUE],
  ]);
}

/** Crisp low-poly 94th Aero Squadron "Hat in the Ring" insignia, facing +Z. */
function hatInTheRing(radius: number): Group {
  const g = roundel([
    [radius, FR_RED],
    [radius * 0.78, WHITE],
  ]);
  const hatMat = mat(FR_BLUE, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -16 });
  const bandMat = mat(FR_RED, { polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -20 });
  const crown = new Mesh(new BoxGeometry(radius * 0.58, radius * 0.62, 0.002), hatMat);
  crown.position.set(0, radius * 0.08, 0.006);
  crown.rotation.z = -0.18;
  g.add(crown);
  const brim = new Mesh(new BoxGeometry(radius * 0.92, radius * 0.14, 0.002), hatMat);
  brim.position.set(0.01, -radius * 0.24, 0.006);
  brim.rotation.z = -0.18;
  g.add(brim);
  const ribbon = new Mesh(new BoxGeometry(radius * 0.60, radius * 0.15, 0.002), bandMat);
  ribbon.position.set(0.005, -radius * 0.11, 0.008);
  ribbon.rotation.z = -0.18;
  g.add(ribbon);
  return g;
}
