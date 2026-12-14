import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab } from './parts';
import { balkenkreuz, buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Fokker D.VIII "Flying Razor" (1918), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.34 m (thick tapered cantilever parasol monoplane wing,
 * zero external struts or wires), length 5.86 m, Oberursel Ur.II rotary engine,
 * twin synchronised Spandau machine guns, Fokker axle sub-wing, and triangular
 * balanced rudder.
 *
 * Paint: streaky Fokker olive parasol wing, dark olive fuselage, yellow cowling
 * and tail accents, pale blue undersides, and Balkenkreuz.
 */

const WING_OLIVE = 0x5b6438; // Fokker streaky olive wing
const FUSE_OLIVE = 0x4b5332; // darker olive fuselage
const YELLOW = 0xd4a428; // Jasta yellow nose cowling & rudder
const SKY_BLUE = 0x9cb8c7; // pale blue underside
const WOOD = 0x7a522d;
const STEEL = 0x2b2b2b;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.55;
/** Pilot eye position: sits beneath the parasol wing's trailing cutout. */
const EYE = new Vector3(0, 0.78, 0.72);

const WING_Y = 1.02;
const WING_T = 0.13; // thick cantilever plywood-skinned parasol wing
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

export function createFokkerDVIII(): Group {
  const root = new Group();
  root.name = 'fokker-dviii';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const wingOlive = mat(WING_OLIVE);
  const fuseOlive = mat(FUSE_OLIVE);
  const yellow = mat(YELLOW);
  const skyBlue = mat(SKY_BLUE, { emissive: 0x273138 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Fuselage: sleek welded steel-tube Fokker box ---
  const fuselage: LoftStation[] = [
    station(-1.60, 0.38, -0.35, 0.42),
    station(-0.85, 0.41, -0.42, 0.45),
    station(0.55, 0.39, -0.40, 0.43),
    station(1.75, 0.27, -0.28, 0.32),
    station(HINGE_Z, 0.04, -0.05, 0.14),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? YELLOW : undersideEdge(edge) ? SKY_BLUE : FUSE_OLIVE));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Cockpit opening, leather coaming, and small windscreen.
  const top = fuselageTop(EYE.z + 0.04);
  const hole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, EYE.z + 0.08);
  const rim = new Mesh(new RingGeometry(0.29, 0.34, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, EYE.z + 0.08);

  const screen = new Mesh(new BoxGeometry(0.28, 0.11, 0.01), mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }));
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, top + 0.06, EYE.z - 0.26);

  // --- Twin synchronised 7.92 mm LMG 08/15 "Spandau" machine guns ---
  for (const [i, x] of [[1, -0.13], [2, 0.13]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 0.88, 7).rotateX(Math.PI / 2), steel), x, 0.49, -0.96);
    add(exterior, new Mesh(new BoxGeometry(0.09, 0.11, 0.26), steel), x, 0.50, -0.40);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.49, -1.43);
    exterior.add(muzzle);
  }

  // --- Round rotary cowling, Oberursel cylinders, and propeller ---
  add(exterior, new Mesh(new CylinderGeometry(0.45, 0.44, 0.26, 18).rotateX(Math.PI / 2), yellow), 0, NOSE_Y, -1.62);
  add(exterior, new Mesh(new CircleGeometry(0.35, 16), mat(0x161616)), 0, NOSE_Y, -1.752).rotation.y = Math.PI;
  const cylMat = mat(0x303030, { metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9;
    const cyl = new Mesh(new CylinderGeometry(0.042, 0.042, 0.29, 6), cylMat);
    cyl.position.set(Math.cos(a) * 0.17, NOSE_Y + Math.sin(a) * 0.17, -1.70);
    cyl.rotation.z = a - Math.PI / 2;
    exterior.add(cyl);
  }
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.38, -1.62);
  exterior.add(exhaust);

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.84);
  add(propeller, new Mesh(new CylinderGeometry(0.08, 0.10, 0.12, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.02);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.16, 1.10, 0.045), wood);
    blade.position.y = sign * 0.64;
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.20, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Thick tapered cantilever parasol monoplane wing: 8.34 m span (±4.17 m) ---
  const wing = new Group();
  wing.position.y = WING_Y;
  const wingOutline: [number, number][] = [
    [-4.17, 0.44], [-1.6, 0.68], [1.6, 0.68], [4.17, 0.44],
    [4.17, -0.32], [2.45, -0.44], [2.45, -0.78],
    [0.42, -0.86], [0.28, -0.52], [-0.28, -0.52], [-0.42, -0.86],
    [-2.45, -0.78], [-2.45, -0.44], [-4.17, -0.32],
  ];
  wingPanel(wing, wingOutline, WING_T, wingOlive, skyBlue);
  for (const s of [-1, 1]) {
    wing.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.70, 0.34, s * 3.31, 0, 0.40, wingOlive, skyBlue, 0.055));
    const topCross = balkenkreuz(0.88);
    topCross.rotation.x = -Math.PI / 2;
    add(wing, topCross, s * 3.25, WING_T / 2 + 0.004, 0.02);
    const botCross = balkenkreuz(0.82);
    botCross.rotation.x = Math.PI / 2;
    add(wing, botCross, s * 3.25, UNDER_Y, 0.02);
  }
  exterior.add(wing);

  // Splayed N-style steel cabane struts supporting the parasol wing (zero outer struts/wires!).
  const wingBottom = WING_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.38, 0.43, -0.72), new Vector3(s * 0.56, wingBottom, -0.45), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.38, 0.43, 0.16), new Vector3(s * 0.56, wingBottom, 0.48), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.38, 0.43, -0.72), new Vector3(s * 0.56, wingBottom, 0.48), 0.018, steel));
  }

  // --- Tail: classic Fokker triangular tailplane & balanced rudder ---
  const tail = new Group();
  tail.position.set(0, 0.12, 0);
  const tailplane: [number, number][] = [
    [-0.22, -2.70], [0.22, -2.70], [1.28, -3.28], [1.34, -3.52],
    [-1.34, -3.52], [-1.28, -3.28],
  ];
  tail.add(new Mesh(slab(tailplane, 0.045), fuseOlive));
  add(tail, new Mesh(slab(tailplane, 0.004), skyBlue), 0, -0.026, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.26, 0.42, s * 0.70, 0, 3.52, fuseOlive, skyBlue, 0.038));
  exterior.add(tail);

  // Fokker balanced comma/teardrop rudder extending aft to z ≈ 4.02.
  const rudderOutline: [number, number][] = [
    [0, -0.06], [0.24, -0.06], [0.46, 0.14], [0.48, 0.52], [0.34, 0.86], [0.10, 0.94], [-0.14, 0.84], [-0.14, 0.66], [0, 0.64],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.042), yellow));
  exterior.add(rudder);

  // Fuselage crosses seated flush on the tapering rear sides (hw at z=2.05 ≈ 0.232).
  for (const s of [-1, 1]) {
    const c = balkenkreuz(0.42);
    c.rotation.y = Math.atan2(s, 0.12);
    add(exterior, c, s * 0.235, 0.02, 2.05);
  }

  // --- Undercarriage with Fokker axle sub-wing: matches spec gear.mainWheel [0.76, -1.44, -0.52] ---
  const AXLE = new Vector3(0, -1.11, -0.52);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.34, -0.40, -0.98), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.34, -0.40, -0.10), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.024, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.33, 0.33, 0.09, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.76, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.10, 14).rotateZ(Math.PI / 2), yellow), s * 0.76, AXLE.y, AXLE.z);
  }
  // Signature Fokker axle sub-wing between the wheels!
  add(exterior, new Mesh(new BoxGeometry(1.36, 0.06, 0.40), wingOlive), 0, AXLE.y, AXLE.z);
  // Tail skid: tip matches spec gear.tail [0, -0.52, 3.45].
  exterior.add(bar(new Vector3(0, -0.10, 3.00), new Vector3(0, -0.50, 3.43), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.05, 3.40), new Vector3(0, -0.36, 3.28), 0.014, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x3b2d22));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.39);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.9, 0.9, 0.85, 0, 0.04, -1.35);
  hit('pilot', 0.5, 0.8, 0.58, 0, 0.42, EYE.z + 0.08);
  hit('fuel', 0.65, 0.5, 0.55, 0, 0.04, 0.15);
  hit('wing_L', 4.0, 0.9, 1.5, -2.2, 0.95, 0.05);
  hit('wing_R', 4.0, 0.9, 1.5, 2.2, 0.95, 0.05);
  hit('tail', 2.7, 1.1, 1.1, 0, 0.35, 3.55);
  hit('fuselage', 0.8, 0.85, 4.1, 0, 0.02, 1.15);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 0.55) return 0.45 - (0.02 * (z + 0.85)) / 1.4;
  if (z < 1.75) return 0.43 - (0.11 * (z - 0.55)) / 1.2;
  return 0.32 - (0.18 * (z - 1.75)) / (HINGE_Z - 1.75);
}
