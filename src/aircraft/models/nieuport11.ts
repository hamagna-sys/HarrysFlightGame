import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, camoStrips, flap, paintStrips, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Nieuport 11 "Bébé" (1916), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 7.55 m (upper) / 7.20 m (very narrow-chord lower wing:
 * sesquiplane), length 5.80 m, open-bottom horseshoe spun-aluminium rotary cowling
 * exposing the lower cylinders of the 80 hp Le Rhône 9C, boxy slab-sided warm
 * cream-linen fuselage, tan-green camouflaged upper & lower wings with V-struts,
 * single over-wing Lewis .303 MG on a Foster/tripod mount above the centre cutout,
 * upper ailerons only, and no fixed vertical fin (signature comma-shaped French
 * tricolour all-moving rudder).
 */

const CREAM = 0xe0d2ae; // warm cream-doped linen fuselage & wheel discs
const CREAM_UNDER = 0xd2c39d; // shaded cream-linen undersides
const CAMO_TAN = 0x9b8252; // 1916 French sandy-tan wing/tailplane camo base
const CAMO_GREEN = 0x52613b; // 1916 French olive-green wing camo patches
const COWL = 0xb0b5b9; // spun aluminium horseshoe cowling & nose metal
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const BRASS = 0x9a7d44;
const FR_BLUE = 0x1f3a8a;
const FR_RED = 0xb42a2a;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.50;
/** Pilot eye position: seated cleanly inside the cockpit just behind the upper wing cutout. */
const EYE = new Vector3(0, 0.72, 0.70);

const UPPER_Y = 0.82;
const WING_T = 0.060;
const LOWER_ROOT = new Vector3(0.36, -0.34, 0);
const DIHEDRAL = (2.5 * Math.PI) / 180;
const LOWER_SPAN = 3.24; // 0.36 + 3.24 = 3.60 m -> 7.20 m lower span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

export function createNieuport11(): Group {
  const root = new Group();
  root.name = 'nieuport-11';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const cream = mat(CREAM);
  const creamUnder = mat(CREAM_UNDER, { emissive: 0x342f24 });
  const camoTan = mat(CAMO_TAN);
  const camoGreen = mat(CAMO_GREEN);
  const cowlDouble = mat(COWL, { metalness: 0.55, roughness: 0.36, side: DoubleSide });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const brass = mat(BRASS, { metalness: 0.6, roughness: 0.35 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Fuselage: boxy slab-sided 1916 cream-linen hull with rounded nose metal fairing ---
  const fuselage: LoftStation[] = [
    boxStation(-1.46, 0.36, -0.32, 0.39, true),
    boxStation(-0.82, 0.38, -0.37, 0.41, false),
    boxStation(0.45, 0.36, -0.37, 0.40, false),
    boxStation(1.65, 0.25, -0.27, 0.32, false),
    boxStation(HINGE_Z, 0.035, -0.05, 0.13, false),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? COWL : undersideEdge(edge) ? CREAM_UNDER : CREAM));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Open cockpit: dark interior cutout, stitched leather coaming, and small angled windscreen.
  const cockpitZ = EYE.z + 0.10;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.27, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.27, 0.32, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, cockpitZ);

  const screen = new Mesh(
    new BoxGeometry(0.26, 0.12, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, top + 0.072, cockpitZ - 0.31);

  // --- Iconic open-bottom horseshoe aluminium cowling & exposed 80 hp Le Rhône 9C rotary ---
  // CylinderGeometry after rotateX(PI/2) places theta=0 at -Y (bottom); start=55° length=250° leaves bottom 110° clearly open.
  const horseshoeShell = new CylinderGeometry(0.41, 0.40, 0.34, 18, 1, true, Math.PI * 0.305, Math.PI * 1.39).rotateX(Math.PI / 2);
  add(exterior, new Mesh(horseshoeShell, cowlDouble), 0, NOSE_Y, -1.56);
  // Horseshoe front lip ring: bottom -Y is -PI/2; start=-35° length=250° leaves bottom 110° open.
  const horseshoeLip = new Mesh(new RingGeometry(0.24, 0.41, 18, 1, -Math.PI * 0.195, Math.PI * 1.39), cowlDouble);
  horseshoeLip.rotation.y = Math.PI;
  add(exterior, horseshoeLip, 0, NOSE_Y, -1.73);
  // Dark firewall disc behind the rotary engine (slightly recessed so bottom cylinders pop out cleanly).
  add(exterior, new Mesh(new CircleGeometry(0.35, 16), mat(0x161616)), 0, NOSE_Y, -1.41).rotation.y = Math.PI;

  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.38, -1.56);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.76);
  // 9-cylinder Le Rhône 9C rotary spins with the propeller; lower cylinders peek beneath the horseshoe!
  const engine = new Group();
  engine.position.z = 0.18;
  const cylMat = mat(0x4c5157, { metalness: 0.65, roughness: 0.34 });
  engine.add(new Mesh(new CylinderGeometry(0.11, 0.11, 0.13, 9).rotateX(Math.PI / 2), cylMat));
  for (let i = 0; i < 9; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 9;
    add(arm, new Mesh(new CylinderGeometry(0.046, 0.044, 0.27, 6), cylMat), 0, 0.23, 0);
    engine.add(arm);
  }
  propeller.add(engine);
  add(propeller, new Mesh(new CylinderGeometry(0.075, 0.095, 0.11, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.14, 1.00, 0.038), wood);
    blade.position.y = sign * 0.56;
    blade.rotation.y = 0.25 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.08, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Upper wing: 7.55 m span (±3.775 m), slight sweep, tan-green camo, upper ailerons only ---
  const upper = new Group();
  upper.position.y = UPPER_Y;
  const upperOutline: [number, number][] = [
    [-3.62, 0.44], [0, 0.54], [3.62, 0.44], [3.775, 0.26], [3.74, -0.40], [1.96, -0.40], [1.96, -0.68],
    [0.42, -0.68], [0.28, -0.34], [-0.28, -0.34], [-0.42, -0.68],
    [-1.96, -0.68], [-1.96, -0.40], [-3.74, -0.40], [-3.775, 0.26],
  ];
  wingPanel(upper, upperOutline, WING_T, camoTan, creamUnder);
  paintStrips(upper, camoStrips(-3.60, 3.60, 0.42, -0.38, 0.56, 1.42, -0.46), WING_T, camoGreen);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.74, 0.28, s * 2.86, 0, 0.40, camoTan, creamUnder, 0.042));
    const r = cocarde(0.43);
    r.rotation.x = -Math.PI / 2;
    add(upper, r, s * 2.82, WING_T / 2 + 0.004, 0.03);
  }
  exterior.add(upper);

  // --- Over-wing unsynchronised .303 Lewis MG on Foster/tripod mount above centre cutout ---
  const lewisY = UPPER_Y + WING_T / 2 + 0.14;
  // Barrel cooling jacket, receiver, rear grip, and distinctive top pan drum magazine.
  add(exterior, new Mesh(new CylinderGeometry(0.040, 0.040, 0.90, 8).rotateX(Math.PI / 2), steel), 0, lewisY, -0.22);
  add(exterior, new Mesh(new BoxGeometry(0.065, 0.075, 0.28), steel), 0, lewisY - 0.005, 0.18);
  add(exterior, new Mesh(new CylinderGeometry(0.098, 0.098, 0.055, 12), steel), 0, lewisY + 0.066, 0.06);
  add(exterior, new Mesh(new CylinderGeometry(0.078, 0.078, 0.060, 12), brass), 0, lewisY + 0.068, 0.06);
  // Foster/tripod mounting struts anchoring onto the upper wing centre section.
  exterior.add(bar(new Vector3(-0.12, UPPER_Y + WING_T / 2, -0.34), new Vector3(0, lewisY - 0.025, -0.30), 0.014, steel));
  exterior.add(bar(new Vector3(0.12, UPPER_Y + WING_T / 2, -0.34), new Vector3(0, lewisY - 0.025, -0.30), 0.014, steel));
  exterior.add(bar(new Vector3(0, UPPER_Y + WING_T / 2, 0.24), new Vector3(0, lewisY - 0.025, 0.16), 0.015, steel));
  const muzzle1 = named(new Object3D(), 'muzzle_mg_1');
  muzzle1.position.set(0, lewisY, -0.70);
  exterior.add(muzzle1);

  // --- Lower wing: very narrow-chord sesquiplane (0.64 m chord!), 7.20 m span (±3.60 m) ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    const outline: [number, number][] = [
      [0, -0.04], [s * (L - 0.14), -0.08], [s * L, -0.19], [s * (L - 0.05), -0.66], [0, -0.68],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T * 0.88, camoTan, creamUnder);
    paintStrips(half, camoStrips(Math.min(0, s * (L - 0.14)), Math.max(0, s * (L - 0.14)), -0.09, -0.64, 0.52, 1.40, -0.32, 0.35), WING_T * 0.88, camoGreen);
    const u = cocarde(0.29);
    u.rotation.x = Math.PI / 2;
    add(half, u, s * (L - 0.72), UNDER_Y, 0.36);
    exterior.add(half);
  }

  // --- Iconic Nieuport V-struts, splayed cabane struts, and cross-bracing wires ---
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T * 0.44;
  const upperBottom = UPPER_Y - WING_T / 2;
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  for (const s of [-1, 1]) {
    // Splayed cabane struts.
    exterior.add(bar(new Vector3(s * 0.34, 0.39, -0.68), new Vector3(s * 0.45, upperBottom, -0.34), 0.019, steel));
    exterior.add(bar(new Vector3(s * 0.34, 0.39, 0.10), new Vector3(s * 0.45, upperBottom, 0.36), 0.019, steel));
    // Signature Nieuport V-struts converging to a single point on the narrow lower wing.
    const sx = s * 2.36;
    const ly = lowerY(sx);
    const lowerApex = new Vector3(sx, ly, 0.35);
    exterior.add(bar(lowerApex, new Vector3(sx, upperBottom, -0.33), 0.028, wood));
    exterior.add(bar(lowerApex, new Vector3(sx, upperBottom, 0.42), 0.028, wood));
    // Cross-bracing flying & landing wires.
    exterior.add(bar(new Vector3(s * 0.38, -0.32, 0.35), new Vector3(sx, upperBottom, -0.33), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.38, -0.32, 0.35), new Vector3(sx, upperBottom, 0.42), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.45, upperBottom, -0.33), lowerApex, 0.007, wire, 3));
  }

  // --- Tail: wide semicircular tailplane and comma-shaped all-moving rudder (NO fixed fin!) ---
  const tail = new Group();
  tail.position.set(0, 0.11, 0);
  const tailplane: [number, number][] = [
    [-0.20, -2.74], [0.20, -2.74], [1.16, -3.10], [1.30, -3.35],
    [1.30, -3.47], [-1.30, -3.47], [-1.30, -3.35], [-1.16, -3.10],
  ];
  tail.add(new Mesh(slab(tailplane, 0.042), camoTan));
  add(tail, new Mesh(slab(tailplane, 0.004), creamUnder), 0, -0.024, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.24, 0.40, s * 0.68, 0, 3.47, camoTan, creamUnder, 0.036));
  exterior.add(tail);

  // Signature Nieuport comma-shaped French tricolour all-moving rudder (blue, white, red).
  // Total length: HINGE_Z (3.50) + RUDDER_DEPTH (0.48) - (-1.82) = 5.80 m.
  const RUDDER_DEPTH = 0.48;
  const rudderOutline: [number, number][] = [
    [0, -0.04], [0.24, -0.04], [0.42, 0.14], [0.48, 0.42], [0.42, 0.68], [0.25, 0.84], [0.06, 0.86], [0, 0.74],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [FR_BLUE, WHITE, FR_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.038), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage cocardes seated flush on the tapering rear sides (hw at z=1.80 ≈ 0.233).
  for (const s of [-1, 1]) {
    const r = cocarde(0.22);
    r.rotation.y = Math.atan2(s, 0.116);
    add(exterior, r, s * 0.236, 0.02, 1.80);
  }

  // --- Fixed undercarriage: matches spec gear.mainWheel [0.68, -1.34, -0.48] ---
  const AXLE = new Vector3(0, -1.04, -0.48);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.30, -0.36, -0.88), new Vector3(s * 0.56, AXLE.y, AXLE.z), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.30, -0.36, -0.10), new Vector3(s * 0.56, AXLE.y, AXLE.z), 0.022, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.30, 0.30, 0.085, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.68, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.225, 0.225, 0.095, 14).rotateZ(Math.PI / 2), cream), s * 0.68, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.71, AXLE.y, AXLE.z), new Vector3(0.71, AXLE.y, AXLE.z), 0.026, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.50, 3.45].
  exterior.add(bar(new Vector3(0, -0.09, 3.00), new Vector3(0, -0.48, 3.44), 0.020, wood));
  exterior.add(bar(new Vector3(0, -0.05, 3.40), new Vector3(0, -0.34, 3.29), 0.013, steel));

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.36, 0.28);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (7 core zones) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.85, 0.85, 0.72, 0, NOSE_Y, -1.42);
  hit('pilot', 0.48, 0.76, 0.56, 0, 0.48, cockpitZ);
  hit('fuel', 0.62, 0.48, 0.52, 0, 0.04, 0.05);
  add(root, stackedWingHit('hit_wing_L', 2, 3.45, 1.32, 1.35, hitMat), -2.05, 0.24, 0.14);
  add(root, stackedWingHit('hit_wing_R', 2, 3.45, 1.32, 1.35, hitMat), 2.05, 0.24, 0.14);
  hit('tail', 2.65, 1.05, 1.15, 0, 0.34, 3.50);
  hit('fuselage', 0.76, 0.80, 4.00, 0, 0.02, 1.12);

  root.add(exterior, cockpit, eye);
  return root;
}

/**
 * Boxier slab-sided 8-point cross-section for the 1916 Nieuport 11 fuselage
 * (preserves `undersideEdge` indices 0, 6, 7), rounding slightly at the nose station.
 */
function boxStation(z: number, hw: number, bottom: number, top: number, roundNose: boolean): LoftStation {
  const h = top - bottom;
  const botFrac = roundNose ? 0.68 : 0.88;
  const topFrac = roundNose ? 0.58 : 0.74;
  const botStep = roundNose ? 0.22 : 0.08;
  const topStep = roundNose ? 0.22 : 0.14;
  return {
    z,
    points: [
      [botFrac * hw, bottom],
      [hw, bottom + botStep * h],
      [hw, top - topStep * h],
      [topFrac * hw, top],
      [-topFrac * hw, top],
      [-hw, top - topStep * h],
      [-hw, bottom + botStep * h],
      [-botFrac * hw, bottom],
    ],
  };
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 0.45) return 0.41 - (0.01 * (z + 0.82)) / 1.27;
  if (z < 1.65) return 0.40 - (0.08 * (z - 0.45)) / 1.20;
  return 0.32 - (0.19 * (z - 1.65)) / (HINGE_Z - 1.65);
}

/** French cocarde: red outside, white, blue centre. Faces +Z. */
function cocarde(radius: number): Group {
  return roundel([
    [radius, FR_RED],
    [radius * 0.66, WHITE],
    [radius * 0.33, FR_BLUE],
  ]);
}
