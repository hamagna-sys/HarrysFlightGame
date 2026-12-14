import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab } from './parts';
import { balkenkreuz, buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Fokker E.III Eindecker (1915), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.52 m (mid-wing monoplane), length 7.20 m, chord ~1.80 m,
 * open-bottom horseshoe aluminium cowling for the 100 hp Oberursel U.I rotary,
 * tall inverted-V kingpost pylon with wing-bracing wires, single synchronised
 * 7.92 mm lMG 08 "Spandau" machine gun, and Fokker's trademark comma-shaped rudder.
 *
 * Paint: clear-doped cream linen with natural metal nose cowling and Balkenkreuz.
 */

const LINEN = 0xdfd3b4; // clear-doped cream linen
const LINEN_UNDER = 0xcfc2a2; // shaded underside
const COWL = 0xa4a7aa; // spun aluminium cowling & nose panels
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 4.35;
/** Pilot eye position: sits right between the mid-mounted wings. */
const EYE = new Vector3(0, 0.78, 0.72);

const WING_Y = 0.08;
const WING_T = 0.075;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

export function createFokkerEIII(): Group {
  const root = new Group();
  root.name = 'fokker-eiii';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const linen = mat(LINEN);
  const linenUnder = mat(LINEN_UNDER, { emissive: 0x353127 });
  const cowlMat = mat(COWL, { metalness: 0.5, roughness: 0.4 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Fuselage: slab-sided box tapering to a horizontal knife-edge at the tail ---
  const fuselage: LoftStation[] = [
    station(-1.90, 0.37, -0.34, 0.40),
    station(-1.10, 0.40, -0.40, 0.44),
    station(0.60, 0.38, -0.39, 0.42),
    station(2.20, 0.25, -0.26, 0.29),
    station(HINGE_Z, 0.03, -0.04, 0.09),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? COWL : undersideEdge(edge) ? LINEN_UNDER : LINEN));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Cockpit opening, leather rim, and tiny windscreen.
  const top = fuselageTop(EYE.z + 0.06);
  const hole = new Mesh(new CircleGeometry(0.30, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, EYE.z + 0.08);
  const rim = new Mesh(new RingGeometry(0.30, 0.35, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, EYE.z + 0.08);

  const screen = new Mesh(new BoxGeometry(0.28, 0.11, 0.01), mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }));
  screen.rotation.x = -0.42;
  add(exterior, screen, 0, top + 0.06, EYE.z - 0.28);

  // --- Single synchronised 7.92 mm Spandau machine gun (the original "Fokker Scourge" gun) ---
  add(exterior, new Mesh(new CylinderGeometry(0.040, 0.040, 0.95, 7).rotateX(Math.PI / 2), steel), 0.10, 0.48, -1.05);
  add(exterior, new Mesh(new BoxGeometry(0.10, 0.12, 0.30), steel), 0.10, 0.49, -0.42);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(0.10, 0.48, -1.56);
  exterior.add(muzzle);

  // --- Open-bottom horseshoe rotary cowling, 9 Oberursel cylinders, and propeller ---
  add(exterior, new Mesh(new CylinderGeometry(0.45, 0.44, 0.28, 18).rotateX(Math.PI / 2), cowlMat), 0, NOSE_Y, -1.94);
  add(exterior, new Mesh(new CircleGeometry(0.36, 16), mat(0x161616)), 0, NOSE_Y, -2.082).rotation.y = Math.PI;
  const cylMat = mat(0x303030, { metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9;
    const cyl = new Mesh(new CylinderGeometry(0.042, 0.042, 0.29, 6), cylMat);
    cyl.position.set(Math.cos(a) * 0.17, NOSE_Y + Math.sin(a) * 0.17, -2.03);
    cyl.rotation.z = a - Math.PI / 2;
    exterior.add(cyl);
  }
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.38, -1.94);
  exterior.add(exhaust);

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.18);
  add(propeller, new Mesh(new CylinderGeometry(0.08, 0.10, 0.12, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.02);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.16, 1.12, 0.045), wood);
    blade.position.y = sign * 0.65;
    blade.rotation.y = 0.25 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.22, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Mid-mounted monoplane wing: 9.52 m span (±4.76 m) ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * 0.38, WING_Y, 0);
    const L = 4.38; // 0.38 + 4.38 = 4.76 m -> 9.52 m span
    const outline: [number, number][] = [
      [0, 0.62], [s * (L - 0.15), 0.62], [s * L, 0.48], [s * L, -0.78],
      [s * (L - 1.95), -0.78], [s * (L - 1.95), -1.16], [0, -1.16],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, linen, linenUnder);
    half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.92, 0.38, s * (L - 0.97), 0, 0.78, linen, linenUnder));
    const topCross = balkenkreuz(1.05);
    topCross.rotation.x = -Math.PI / 2;
    add(half, topCross, s * (L - 1.1), WING_T / 2 + 0.004, 0.12);
    const botCross = balkenkreuz(0.95);
    botCross.rotation.x = Math.PI / 2;
    add(half, botCross, s * (L - 1.1), UNDER_Y, 0.12);
    exterior.add(half);
  }

  // --- Iconic Eindecker kingpost pylon & wing-bracing wires ---
  const pylonTop = new Vector3(0, 1.32, -0.22);
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  for (const s of [-1, 1]) {
    // Inverted-V tubular steel pylon above the nose.
    exterior.add(bar(new Vector3(s * 0.36, 0.42, -0.62), pylonTop, 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.36, 0.42, 0.18), pylonTop, 0.024, steel));
    // Landing wires (pylon top -> upper wing spars).
    exterior.add(bar(pylonTop, new Vector3(s * 2.1, WING_Y + 0.04, -0.22), 0.007, wire, 3));
    exterior.add(bar(pylonTop, new Vector3(s * 3.7, WING_Y + 0.04, -0.22), 0.007, wire, 3));
    exterior.add(bar(pylonTop, new Vector3(s * 3.4, WING_Y + 0.04, 0.65), 0.007, wire, 3));
    // Flying wires (undercarriage base -> lower wing spars).
    exterior.add(bar(new Vector3(s * 0.42, -0.95, -0.50), new Vector3(s * 2.1, WING_Y - 0.04, -0.22), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.42, -0.95, -0.50), new Vector3(s * 3.7, WING_Y - 0.04, -0.22), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.42, -0.95, -0.50), new Vector3(s * 3.4, WING_Y - 0.04, 0.65), 0.007, wire, 3));
  }

  // --- Tail: wide triangular horizontal elevator & Fokker comma rudder (no fixed fin!) ---
  const tail = new Group();
  tail.position.set(0, 0.06, 0);
  const tailplane: [number, number][] = [
    [-0.18, -3.55], [0.18, -3.55], [1.42, -4.10], [1.45, -4.32],
    [-1.45, -4.32], [-1.42, -4.10],
  ];
  tail.add(new Mesh(slab(tailplane, 0.04), linen));
  add(tail, new Mesh(slab(tailplane, 0.004), linenUnder), 0, -0.024, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.38, 0.55, s * 0.74, 0, 4.32, linen, linenUnder, 0.038));
  exterior.add(tail);

  // Fokker comma rudder extending aft to z ≈ 5.02.
  const rudderOutline: [number, number][] = [
    [0, -0.28], [0.22, -0.28], [0.54, -0.05], [0.66, 0.25], [0.62, 0.62], [0.40, 0.92], [0.12, 0.96], [0, 0.78],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.04), linen));
  exterior.add(rudder);

  // Fuselage crosses seated flush on the tapering rear sides (hw at z=2.55 ≈ 0.214).
  for (const s of [-1, 1]) {
    const c = balkenkreuz(0.38);
    c.rotation.y = Math.atan2(s, 0.10);
    add(exterior, c, s * 0.218, 0.02, 2.55);
  }

  // --- Tall steel-tube undercarriage: matches spec gear.mainWheel [0.80, -1.48, -0.58] ---
  const AXLE = new Vector3(0, -1.14, -0.58);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.34, -0.38, -1.08), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.34, -0.39, -0.10), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.024, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.09, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.80, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.26, 0.26, 0.10, 14).rotateZ(Math.PI / 2), linen), s * 0.80, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.83, AXLE.y, AXLE.z), new Vector3(0.83, AXLE.y, AXLE.z), 0.028, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.52, 4.18].
  exterior.add(bar(new Vector3(0, -0.06, 3.68), new Vector3(0, -0.50, 4.16), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.04, 4.12), new Vector3(0, -0.36, 3.98), 0.014, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x3b2d22));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.38);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.9, 0.9, 0.9, 0, 0.04, -1.65);
  hit('pilot', 0.5, 0.8, 0.6, 0, 0.42, EYE.z + 0.08);
  hit('fuel', 0.65, 0.5, 0.55, 0, 0.04, 0.05);
  hit('wing_L', 4.4, 0.8, 1.8, -2.55, 0.08, 0.25);
  hit('wing_R', 4.4, 0.8, 1.8, 2.55, 0.08, 0.25);
  hit('tail', 2.9, 1.2, 1.4, 0, 0.25, 4.4);
  hit('fuselage', 0.8, 0.85, 4.8, 0, 0.02, 1.5);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 0.6) return 0.44 - (0.02 * (z + 1.1)) / 1.7;
  if (z < 2.2) return 0.42 - (0.13 * (z - 0.6)) / 1.6;
  return 0.29 - (0.20 * (z - 2.2)) / (HINGE_Z - 2.2);
}
