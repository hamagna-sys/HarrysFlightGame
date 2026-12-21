import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  Vector2,
  Vector3,
} from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab } from './parts';
import { buildCockpit, buildPilot, flap, wingPanel } from './biplaneParts';

/**
 * Low-poly Morane-Saulnier Type N "Bullet" (1915), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.15 m (±4.075 m), length 5.83 m.
 * Iconic 1915 French monoplane silhouette:
 *   - Streamlined circular-to-oval stringered cream-linen fuselage.
 *   - HUGE oversized conical-hemispherical spun-aluminium "Bullet" spinner covering almost
 *     the entire rotary cowling opening.
 *   - Visible armoured steel wedge deflector plates clamped to the wooden propeller blades
 *     near the spinner so the unsynchronised 8 mm Hotchkiss MG can fire straight through.
 *   - Tall triangular steel pylon cabane mast above the cockpit + inverted-V under-belly
 *     mast/M-strut undercarriage with full radiating landing & flying rigging wires.
 *   - Mid-mounted monoplane wing with classic Morane raked tips.
 *   - NO fixed vertical fin: classic Morane all-moving finless tricolour rudder & balanced
 *     all-moving tailplane.
 *
 * Paint: warm clear-doped cream linen, shaded linen underside, spun-aluminium giant bullet
 * spinner & cowling, French red-white-blue cocardes and tricolour rudder stripes.
 */

const LINEN = 0xe0d2ae; // warm clear-doped cream linen
const LINEN_UNDER = 0xc9b994; // shaded underside linen
const SPINNER = 0xbac0c4; // spun-aluminium giant bullet spinner & nose cowling
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const DEFLECTOR = 0x7d8690; // hardened machined steel propeller deflector wedges
const BRASS = 0xb59142; // Hotchkiss brass ammunition strip
const FR_BLUE = 0x1f3a8a;
const FR_RED = 0xb42a2a;
const WHITE = 0xf1efe8;

/** All-moving rudder hinge line (aft sternpost of the streamlined fuselage). */
const HINGE_Z = 3.22;
/** Pilot eye position: sits cleanly inside the open cockpit behind the cabane mast. */
const EYE = new Vector3(0, 0.79, 0.34);
const COCKPIT_Z = EYE.z + 0.10; // 0.44

const HALF_SPAN = 4.075; // 8.15 m wingspan
const WING_Y = 0.08;
const WING_ROOT_X = 0.36;
const DIHEDRAL = (1.5 * Math.PI) / 180;
const WING_T = 0.068;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

export function createMoraneSaulnierN(): Group {
  const root = new Group();
  root.name = 'morane-saulnier-n';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const linen = mat(LINEN);
  const linenUnder = mat(LINEN_UNDER, { emissive: 0x353024 });
  const spinnerMat = mat(SPINNER, { metalness: 0.62, roughness: 0.26 });
  const cowlMat = mat(SPINNER, { metalness: 0.54, roughness: 0.34 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.48, roughness: 0.45 });
  const deflectorMat = mat(DEFLECTOR, { metalness: 0.72, roughness: 0.30 });
  const brass = mat(BRASS, { metalness: 0.62, roughness: 0.32 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Streamlined circular-to-oval fuselage (12-sided loft tapering cleanly to sternpost) ---
  const fuselage: LoftStation[] = [
    roundStation(-1.50, 0.435, 0.435, NOSE_Y),
    roundStation(-0.95, 0.445, 0.455, 0.04),
    roundStation(0.45, 0.420, 0.435, 0.04),
    roundStation(1.85, 0.275, 0.295, 0.05),
    roundStation(HINGE_Z, 0.032, 0.090, 0.08),
  ];
  // In roundStation (12 edges starting at -75°), edges 0, 10, 11 form the underside arc.
  const fuselageGeo = loft(fuselage, (segment, edge) =>
    segment === 0 ? SPINNER : edge === 0 || edge === 10 || edge === 11 ? LINEN_UNDER : LINEN,
  );
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // --- Cockpit opening, leather coaming, and small slanted windscreen ---
  const top = fuselageTop(COCKPIT_Z);
  const hole = new Mesh(new CircleGeometry(0.28, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, COCKPIT_Z);
  const rim = new Mesh(new RingGeometry(0.28, 0.33, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, COCKPIT_Z);

  const screen = new Mesh(
    new BoxGeometry(0.26, 0.11, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.36, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.44;
  add(exterior, screen, 0, top + 0.06, COCKPIT_Z - 0.32);

  // --- Single unsynchronised 8 mm Hotchkiss MG mounted on upper centerline nose decking ---
  const gunY = 0.545;
  add(exterior, new Mesh(new CylinderGeometry(0.026, 0.030, 1.02, 8).rotateX(Math.PI / 2), steel), 0, gunY, -0.82);
  add(exterior, new Mesh(new BoxGeometry(0.075, 0.095, 0.30), steel), 0, gunY + 0.005, -0.22);
  // Characteristic Hotchkiss cooling rings along the barrel & horizontal brass feed strip.
  for (let i = 0; i < 5; i++) {
    add(exterior, new Mesh(new CylinderGeometry(0.042, 0.042, 0.024, 8).rotateX(Math.PI / 2), steel), 0, gunY, -0.44 - i * 0.065);
  }
  add(exterior, new Mesh(new BoxGeometry(0.20, 0.018, 0.065), brass), 0.11, gunY, -0.24);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(0, gunY, -1.36);
  exterior.add(muzzle);

  // --- Circular rotary cowling, narrow cooling slot, HUGE bullet spinner & deflector blades ---
  const cowlRing = new CylinderGeometry(0.445, 0.442, 0.22, 20, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowlRing, mat(SPINNER, { metalness: 0.54, roughness: 0.34, side: DoubleSide })), 0, NOSE_Y, -1.48);
  // Dark rotary engine recess behind the giant bullet spinner.
  add(exterior, new Mesh(new CircleGeometry(0.425, 18), mat(0x161616)), 0, NOSE_Y, -1.585).rotation.y = Math.PI;
  // Subtle Le Rhône cylinder tips peeking inside the narrow annular cooling gap.
  const cylMat = mat(0x323232, { metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9;
    const cyl = new Mesh(new CylinderGeometry(0.038, 0.038, 0.24, 6), cylMat);
    cyl.position.set(Math.cos(a) * 0.26, NOSE_Y + Math.sin(a) * 0.26, -1.53);
    cyl.rotation.z = a - Math.PI / 2;
    exterior.add(cyl);
  }
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.40, -1.50);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.59);
  propeller.userData.spin = 1;

  // HUGE oversized conical-hemispherical spun-aluminium "Bullet" spinner (r = 0.405 m, tip at z = -2.02).
  // Ascending Y profile keeps LatheGeometry normals pointing outward; rotateX(-PI/2) points tip along -Z.
  const spinnerPts = [
    new Vector2(0.405, 0.0),
    new Vector2(0.382, 0.10),
    new Vector2(0.320, 0.22),
    new Vector2(0.225, 0.33),
    new Vector2(0.115, 0.40),
    new Vector2(0.001, 0.43), // bullet nose tip -> world z = -1.59 - 0.43 = -2.02
  ];
  const spinnerGeo = new LatheGeometry(spinnerPts, 18);
  spinnerGeo.rotateX(-Math.PI / 2);
  propeller.add(new Mesh(spinnerGeo, spinnerMat));
  // Rear spinner backing plate closing the giant "casserole" dome.
  add(propeller, new Mesh(new CircleGeometry(0.405, 18), cowlMat), 0, 0, 0.003);

  // Two-blade wooden propeller emerging through the giant spinner + ARMOURED STEEL WEDGE DEFLECTORS!
  for (const sign of [1, -1]) {
    // Tapered wooden propeller blade (tip radius 1.12 m).
    const blade = new Mesh(new BoxGeometry(0.155, 0.82, 0.042), wood);
    blade.position.set(0, sign * 0.71, -0.05);
    blade.rotation.y = 0.25 * sign;
    propeller.add(blade);

    // Iconic Roland Garros steel wedge deflector plate clamped to the blade root along the gun line (r = 0.40..0.66)!
    const wedgeGroup = new Group();
    wedgeGroup.position.set(0, sign * 0.53, -0.05);
    wedgeGroup.rotation.y = 0.25 * sign;
    // Main armoured steel sleeve wrapping the wooden blade.
    wedgeGroup.add(new Mesh(new BoxGeometry(0.19, 0.26, 0.072), deflectorMat));
    // Sharp V-ridge steel deflector wedge facing aft (+Z, toward the Hotchkiss muzzle) to ricochet bullets safely!
    const ridge = new Mesh(new CylinderGeometry(0.064, 0.064, 0.26, 3), deflectorMat);
    ridge.position.set(0, 0, 0.048);
    wedgeGroup.add(ridge);
    // Clamping steel straps top & bottom of the deflector plate.
    for (const dy of [-0.108, 0.108]) {
      add(wedgeGroup, new Mesh(new BoxGeometry(0.20, 0.024, 0.082), steel), 0, dy, 0.005);
    }
    propeller.add(wedgeGroup);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.12, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Mid-mounted wire-braced monoplane wing: 8.15 m span (±4.075 m) with Morane raked wingtips ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * WING_ROOT_X, WING_Y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = (HALF_SPAN - WING_ROOT_X) / Math.cos(DIHEDRAL);
    // Leading edge z = -0.68 (f = +0.68), trailing edge z = +0.78 (f = -0.78).
    // Signature Morane-Saulnier raked wingtip: shorter leading edge raking outward to the rear tip.
    const outline: [number, number][] = [
      [0, 0.68],
      [s * (L - 0.30), 0.68],
      [s * (L - 0.10), 0.38],
      [s * L, -0.44],
      [s * (L - 0.04), -0.44],
      [s * (L - 1.66), -0.44],
      [s * (L - 1.66), -0.78],
      [s * 0.44, -0.78],
      [s * 0.26, -0.48],
      [0, -0.44],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, linen, linenUnder);

    // Outer control surfaces (representing wing-warping trailing edges).
    half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.60, 0.34, s * (L - 0.86), 0, 0.44, linen, linenUnder, 0.046));

    // French red-white-blue cocardes on upper and lower wings.
    const rTop = cocarde(0.50);
    rTop.rotation.x = -Math.PI / 2;
    add(half, rTop, s * (L - 1.02), WING_T / 2 + 0.004, -0.14);
    const rBot = cocarde(0.46);
    rBot.rotation.x = Math.PI / 2;
    add(half, rBot, s * (L - 1.02), UNDER_Y, -0.14);

    exterior.add(half);
  }

  // --- Tall triangular steel pylon cabane mast ABOVE cockpit + inverted-V belly mast & full rigging wires ---
  const wingTopY = (x: number) => WING_Y + (Math.abs(x) - WING_ROOT_X) * Math.tan(DIHEDRAL) + WING_T / 2;
  const wingBotY = (x: number) => WING_Y + (Math.abs(x) - WING_ROOT_X) * Math.tan(DIHEDRAL) - WING_T / 2;
  const PYLON_Y = 1.30;
  const PYLON_Z = -0.34;
  const apexL = new Vector3(-0.05, PYLON_Y, PYLON_Z);
  const apexR = new Vector3(0.05, PYLON_Y, PYLON_Z);
  exterior.add(bar(apexL, apexR, 0.022, steel, 6));

  // Undercarriage axle & iconic Morane inverted-V under-belly mast apex.
  const AXLE = new Vector3(0, -1.04, -0.62);
  const bellyApex = new Vector3(0, AXLE.y, AXLE.z);

  for (const s of [-1, 1]) {
    const apex = s < 0 ? apexL : apexR;
    // Tall triangular/pyramid tubular-steel cabane pylon rising above forward cockpit.
    exterior.add(bar(new Vector3(s * 0.35, 0.40, -0.72), apex, 0.023, steel, 6));
    exterior.add(bar(new Vector3(s * 0.35, 0.40, 0.04), apex, 0.023, steel, 6));
    // Horizontal side tie bar mid-way up the pylon frame.
    exterior.add(bar(new Vector3(s * 0.19, 0.86, -0.53), new Vector3(s * 0.19, 0.86, -0.15), 0.014, steel, 5));

    // Upper landing wires (pylon apex -> upper wing front & rear spars).
    for (const bx of [1.75, 3.05]) {
      const wy = wingTopY(bx);
      exterior.add(bar(apex, new Vector3(s * bx, wy, -0.44), 0.007, wire, 3));
      exterior.add(bar(apex, new Vector3(s * bx, wy, 0.26), 0.007, wire, 3));
    }

    // Lower flying wires (inverted-V under-belly mast apex -> lower wing front & rear spars).
    const lowerAnchor = new Vector3(s * 0.08, AXLE.y + 0.03, AXLE.z);
    for (const bx of [1.75, 3.05]) {
      const wy = wingBotY(bx);
      exterior.add(bar(lowerAnchor, new Vector3(s * bx, wy, -0.44), 0.007, wire, 3));
      exterior.add(bar(lowerAnchor, new Vector3(s * bx, wy, 0.26), 0.007, wire, 3));
    }
  }

  // --- Tail: NO fixed fin! Classic Morane all-moving balanced tailplane & finless tricolour rudder ---
  const tail = new Group();
  tail.position.set(0, 0.08, 0);
  // Narrow central spar fairing joining the fuselage sternpost to the all-moving elevator halves.
  const tailStub: [number, number][] = [
    [-0.12, -2.92], [0.12, -2.92], [0.14, -3.16], [-0.14, -3.16],
  ];
  tail.add(new Mesh(slab(tailStub, 0.038), linen));
  // All-moving balanced horizontal elevator halves (span 2.44 m, extending to z = 3.70).
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.12, 0.54, s * 0.66, 0, 3.16, linen, linenUnder, 0.04));
  }
  exterior.add(tail);

  // Classic Morane-Saulnier finless all-moving tricolour rudder (NO fixed fin, extending to z = 3.81 -> length 5.83 m!).
  const RUDDER_DEPTH = 0.59;
  const rudderOutline: [number, number][] = [
    [0, -0.20], [0.30, -0.20], [0.52, -0.02], [0.59, 0.28], [0.55, 0.62], [0.38, 0.82], [0.14, 0.84], [0, 0.72],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [FR_BLUE, WHITE, FR_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.040), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage cocardes seated flush on the tapering circular rear fuselage sides (rx at z=1.95 ≈ 0.257).
  for (const s of [-1, 1]) {
    const r = cocarde(0.22);
    r.rotation.y = Math.atan2(s, 0.165);
    add(exterior, r, s * 0.264, 0.05, 1.95);
  }

  // --- Morane-Saulnier M-strut undercarriage & inverted-V under-belly mast ---
  // Wheel bottom y = -1.04 - 0.32 = -1.36 m -> exact match to spec.gear.mainWheel [0.76, -1.36, -0.62].
  for (const s of [-1, 1]) {
    // Outer V-struts from fuselage sides to axle.
    exterior.add(bar(new Vector3(s * 0.31, -0.36, -1.04), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.023, steel, 6));
    exterior.add(bar(new Vector3(s * 0.31, -0.36, -0.20), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.023, steel, 6));
    // Signature Morane center inverted-V under-belly mast converging at the axle center (M-frame).
    exterior.add(bar(new Vector3(s * 0.29, -0.36, -0.96), bellyApex, 0.021, steel, 6));
    exterior.add(bar(new Vector3(s * 0.29, -0.36, -0.24), bellyApex, 0.021, steel, 6));
    // Main spoked/fabric-covered wheels.
    add(exterior, new Mesh(new CylinderGeometry(0.32, 0.32, 0.09, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.76, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.24, 0.24, 0.10, 14).rotateZ(Math.PI / 2), linen), s * 0.76, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.79, AXLE.y, AXLE.z), new Vector3(0.79, AXLE.y, AXLE.z), 0.026, steel, 6));

  // Tail skid: tip at (0, -0.50, 3.18) matches spec.gear.tail [0, -0.50, 3.18].
  exterior.add(bar(new Vector3(0, -0.04, 2.74), new Vector3(0, -0.49, 3.18), 0.020, wood));
  exterior.add(bar(new Vector3(0, -0.01, 3.12), new Vector3(0, -0.34, 3.00), 0.013, steel));

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x463626));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.38, 0.32);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (monoplane: thin single boxes for hit_wing_L / hit_wing_R + all 7 core zones) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.90, 0.90, 0.80, 0, NOSE_Y, -1.45);
  hit('pilot', 0.50, 0.80, 0.60, 0, 0.48, COCKPIT_Z);
  hit('fuel', 0.65, 0.50, 0.55, 0, 0.04, -0.45);
  hit('wing_L', 3.72, 0.40, 1.48, -2.22, 0.14, 0.05);
  hit('wing_R', 3.72, 0.40, 1.48, 2.22, 0.14, 0.05);
  hit('tail', 2.50, 1.05, 1.00, 0, 0.25, 3.40);
  hit('fuselage', 0.86, 0.90, 4.40, 0, 0.04, 1.00);

  root.add(exterior, cockpit, eye);
  return root;
}

/** 12-sided circular/oval fuselage cross-section, anticlockwise seen from behind (+Z). */
function roundStation(z: number, rx: number, ry: number, cy: number): LoftStation {
  const n = 12;
  const points: [number, number][] = [];
  for (let j = 0; j < n; j++) {
    const a = -Math.PI / 2 + ((j + 0.5) * Math.PI * 2) / n;
    points.push([Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return { z, points };
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < -0.95) return 0.475 + (0.020 * (z + 1.50)) / 0.55;
  if (z < 0.45) return 0.495 - (0.020 * (z + 0.95)) / 1.40;
  if (z < 1.85) return 0.475 - (0.130 * (z - 0.45)) / 1.40;
  return 0.345 - (0.175 * (z - 1.85)) / (HINGE_Z - 1.85);
}

/** French cocarde: red outside, white, blue centre. Faces +Z. */
function cocarde(radius: number): Group {
  return roundel([
    [radius, FR_RED],
    [radius * 0.66, WHITE],
    [radius * 0.33, FR_BLUE],
  ]);
}
