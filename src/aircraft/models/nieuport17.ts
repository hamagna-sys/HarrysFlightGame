import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Nieuport 17 (1916), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.16 m (upper) / 7.70 m (narrow-chord lower wing:
 * sesquiplane), length 5.80 m, round rotary engine cowling for the 110 hp
 * Le Rhône 9J, V-shaped interplane struts, upper ailerons only, no fixed fin
 * (signature comma-shaped all-moving rudder), Vickers on the nose plus a Lewis
 * gun on the upper wing.
 *
 * Paint: classic silver-doped French finish with red-white-blue cocardes and
 * tricolour rudder stripes.
 */

const SILVER = 0xcfd3d6; // classic aluminium-doped Nieuport finish
const SILVER_UNDER = 0xbfc5ca; // slightly shaded underside
const COWL = 0xa9afb4; // spun aluminium rotary cowling
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const FR_BLUE = 0x1f3a8a;
const FR_RED = 0xb42a2a;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.55;
/** Pilot eye position: close behind the upper wing cutout. */
const EYE = new Vector3(0, 0.86, 0.78);

const UPPER_Y = 0.84;
const WING_T = 0.065;
const LOWER_ROOT = new Vector3(0.38, -0.36, 0);
const DIHEDRAL = (2.5 * Math.PI) / 180;
const LOWER_SPAN = 3.47; // 0.38 + 3.47 = 3.85 m -> 7.70 m lower span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

export function createNieuport17(): Group {
  const root = new Group();
  root.name = 'nieuport-17';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const silver = mat(SILVER, { metalness: 0.2, roughness: 0.55 });
  const silverUnder = mat(SILVER_UNDER, { emissive: 0x2b2e30, roughness: 0.65 });
  const cowlMat = mat(COWL, { metalness: 0.55, roughness: 0.38 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Fuselage: slim, box-section aft, rounded aluminium cowling forward ---
  const fuselage: LoftStation[] = [
    station(-1.58, 0.38, -0.34, 0.42),
    station(-0.85, 0.40, -0.40, 0.44),
    station(0.45, 0.38, -0.40, 0.42),
    station(1.65, 0.27, -0.30, 0.34),
    station(HINGE_Z, 0.04, -0.05, 0.14),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? COWL : undersideEdge(edge) ? SILVER_UNDER : SILVER));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Cockpit opening, leather rim and small windscreen.
  const top = fuselageTop(EYE.z + 0.04);
  const hole = new Mesh(new CircleGeometry(0.28, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, EYE.z + 0.08);
  const rim = new Mesh(new RingGeometry(0.28, 0.33, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, EYE.z + 0.08);

  const screen = new Mesh(new BoxGeometry(0.30, 0.12, 0.01), mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }));
  screen.rotation.x = -0.4;
  add(exterior, screen, 0, top + 0.07, EYE.z - 0.28);

  // --- Armament: synchronised Vickers on nose + Lewis gun on upper wing ---
  // 1) Vickers on centreline nose decking.
  add(exterior, new Mesh(new CylinderGeometry(0.038, 0.038, 0.85, 7).rotateX(Math.PI / 2), steel), 0, 0.48, -0.95);
  add(exterior, new Mesh(new BoxGeometry(0.10, 0.11, 0.28), steel), 0, 0.50, -0.40);
  const muzzle1 = named(new Object3D(), 'muzzle_mg_1');
  muzzle1.position.set(0, 0.48, -1.40);
  exterior.add(muzzle1);

  // 2) Lewis gun with pan magazine on top of the upper wing.
  const lewisY = UPPER_Y + WING_T / 2 + 0.12;
  add(exterior, new Mesh(new CylinderGeometry(0.042, 0.042, 0.90, 8).rotateX(Math.PI / 2), steel), 0, lewisY, -0.22);
  add(exterior, new Mesh(new CylinderGeometry(0.10, 0.10, 0.065, 12), steel), 0, lewisY + 0.07, 0.06);
  exterior.add(bar(new Vector3(0, UPPER_Y + WING_T / 2, -0.32), new Vector3(0, lewisY - 0.03, -0.32), 0.015, steel));
  exterior.add(bar(new Vector3(0, UPPER_Y + WING_T / 2, 0.18), new Vector3(0, lewisY - 0.03, 0.10), 0.015, steel));
  const muzzle2 = named(new Object3D(), 'muzzle_mg_2');
  muzzle2.position.set(0, lewisY, -0.70);
  exterior.add(muzzle2);

  // --- Round rotary cowling, Le Rhône cylinders and two-blade propeller ---
  add(exterior, new Mesh(new CylinderGeometry(0.45, 0.44, 0.26, 18).rotateX(Math.PI / 2), cowlMat), 0, NOSE_Y, -1.58);
  // Dark front opening with 9 radial cylinders peeking out.
  add(exterior, new Mesh(new CircleGeometry(0.36, 16), mat(0x161616)), 0, NOSE_Y, -1.712).rotation.y = Math.PI;
  const cylMat = mat(0x303030, { metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9;
    const cyl = new Mesh(new CylinderGeometry(0.045, 0.045, 0.30, 6), cylMat);
    cyl.position.set(Math.cos(a) * 0.17, NOSE_Y + Math.sin(a) * 0.17, -1.66);
    cyl.rotation.z = a - Math.PI / 2;
    exterior.add(cyl);
  }
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.38, -1.58);
  exterior.add(exhaust);

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.78);
  add(propeller, new Mesh(new CylinderGeometry(0.08, 0.10, 0.12, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.02);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.15, 1.08, 0.04), wood);
    blade.position.y = sign * 0.62;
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

  // --- Upper wing: 8.16 m span, subtle sweepback, upper ailerons only ---
  const upper = new Group();
  upper.position.y = UPPER_Y;
  const upperOutline: [number, number][] = [
    [-3.90, 0.46], [0, 0.56], [3.90, 0.46], [4.08, 0.28], [4.04, -0.44], [2.14, -0.44], [2.14, -0.74],
    [0.45, -0.74], [0.30, -0.40], [-0.30, -0.40], [-0.45, -0.74],
    [-2.14, -0.74], [-2.14, -0.44], [-4.04, -0.44], [-4.08, 0.28],
  ];
  wingPanel(upper, upperOutline, WING_T, silver, silverUnder);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.88, 0.30, s * 3.09, 0, 0.44, silver, silverUnder, 0.045));
    const r = cocarde(0.46);
    r.rotation.x = -Math.PI / 2;
    add(upper, r, s * 3.05, WING_T / 2 + 0.004, 0.04);
  }
  exterior.add(upper);

  // --- Lower wing: classic narrow-chord sesquiplane (0.72 m chord!), 7.70 m span ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    const outline: [number, number][] = [
      [0, -0.02], [s * (L - 0.16), -0.06], [s * L, -0.18], [s * (L - 0.06), -0.72], [0, -0.74],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T * 0.9, silver, silverUnder);
    const u = cocarde(0.32);
    u.rotation.x = Math.PI / 2;
    add(half, u, s * (L - 0.78), UNDER_Y, 0.38);
    exterior.add(half);
  }

  // --- Iconic Nieuport V-struts, cabane struts, and rigging wires ---
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T / 2;
  const upperBottom = UPPER_Y - WING_T / 2;
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  for (const s of [-1, 1]) {
    // Splayed cabane struts.
    exterior.add(bar(new Vector3(s * 0.36, 0.41, -0.72), new Vector3(s * 0.48, upperBottom, -0.38), 0.02, steel));
    exterior.add(bar(new Vector3(s * 0.36, 0.41, 0.12), new Vector3(s * 0.48, upperBottom, 0.40), 0.02, steel));
    // Signature Nieuport V-struts converging to the narrow single-spar lower wing!
    const sx = s * 2.55;
    const ly = lowerY(sx);
    const lowerApex = new Vector3(sx, ly, 0.36);
    exterior.add(bar(lowerApex, new Vector3(sx, upperBottom, -0.35), 0.030, wood));
    exterior.add(bar(lowerApex, new Vector3(sx, upperBottom, 0.46), 0.030, wood));
    // Cross-bracing wires.
    exterior.add(bar(new Vector3(s * 0.40, -0.34, 0.36), new Vector3(sx, upperBottom, -0.35), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.40, -0.34, 0.36), new Vector3(sx, upperBottom, 0.46), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.48, upperBottom, -0.35), lowerApex, 0.007, wire, 3));
  }

  // --- Tail: wide semicircular tailplane and comma-shaped all-moving rudder (no fixed fin!) ---
  const tail = new Group();
  tail.position.set(0, 0.12, 0);
  const tailplane: [number, number][] = [
    [-0.22, -2.78], [0.22, -2.78], [1.22, -3.15], [1.38, -3.40],
    [1.38, -3.52], [-1.38, -3.52], [-1.38, -3.40], [-1.22, -3.15],
  ];
  tail.add(new Mesh(slab(tailplane, 0.045), silver));
  add(tail, new Mesh(slab(tailplane, 0.004), silverUnder), 0, -0.026, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.32, 0.42, s * 0.72, 0, 3.52, silver, silverUnder, 0.038));
  exterior.add(tail);

  // Iconic Nieuport comma-shaped tricolour rudder (blue, white, red).
  const RUDDER_DEPTH = 0.47;
  const rudderOutline: [number, number][] = [
    [0, -0.04], [0.25, -0.04], [0.42, 0.14], [0.47, 0.42], [0.42, 0.70], [0.26, 0.88], [0.06, 0.90], [0, 0.78],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [FR_BLUE, WHITE, FR_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.04), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage cocardes.
  for (const s of [-1, 1]) {
    const r = cocarde(0.24);
    r.rotation.y = Math.atan2(s, 0.12);
    add(exterior, r, s * 0.25, 0.02, 1.85);
  }

  // --- Fixed undercarriage: matches spec gear.mainWheel [0.72, -1.40, -0.50] ---
  const AXLE = new Vector3(0, -1.08, -0.50);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.30, -0.39, -0.92), new Vector3(s * 0.58, AXLE.y, AXLE.z), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.30, -0.39, -0.10), new Vector3(s * 0.58, AXLE.y, AXLE.z), 0.024, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.32, 0.32, 0.09, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.72, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.24, 0.24, 0.10, 14).rotateZ(Math.PI / 2), silver), s * 0.72, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.75, AXLE.y, AXLE.z), new Vector3(0.75, AXLE.y, AXLE.z), 0.028, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.52, 3.50].
  exterior.add(bar(new Vector3(0, -0.10, 3.05), new Vector3(0, -0.50, 3.48), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.05, 3.45), new Vector3(0, -0.36, 3.34), 0.014, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4a3b2a));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.38);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.9, 0.9, 0.85, 0, 0.04, -1.35);
  hit('pilot', 0.5, 0.78, 0.58, 0, 0.42, EYE.z + 0.08);
  hit('fuel', 0.65, 0.5, 0.55, 0, 0.04, 0.15);
  add(root, stackedWingHit('hit_wing_L', 2, 3.7, 1.4, 1.4, hitMat), -2.2, 0.25, 0.15);
  add(root, stackedWingHit('hit_wing_R', 2, 3.7, 1.4, 1.4, hitMat), 2.2, 0.25, 0.15);
  hit('tail', 2.8, 1.1, 1.1, 0, 0.35, 3.55);
  hit('fuselage', 0.8, 0.85, 4.1, 0, 0.02, 1.15);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 0.45) return 0.44 - (0.02 * (z + 0.85)) / 1.3;
  if (z < 1.65) return 0.42 - (0.08 * (z - 0.45)) / 1.2;
  return 0.34 - (0.20 * (z - 1.65)) / (HINGE_Z - 1.65);
}

/** French cocarde: red outside, white, blue centre. Faces +Z. */
function cocarde(radius: number): Group {
  return roundel([
    [radius, FR_RED],
    [radius * 0.66, WHITE],
    [radius * 0.33, FR_BLUE],
  ]);
}
