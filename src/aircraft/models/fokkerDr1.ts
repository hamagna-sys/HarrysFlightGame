import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab, stackedWingHit } from './parts';
import { balkenkreuz, buildCockpit, buildPilot, camoStrips, flap, paintStrips, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Fokker Dr.I triplane, following the model contract (nose -Z, top +Y, right wing +X, metres).
 * Real dimensions: spans 7.19 m (upper) / 6.23 m (middle) / 5.73 m (lower), length 5.77 m,
 * chord ~1.0 m on all three wings, ailerons on the upper wing only, single I-struts and no
 * bracing wires, a small aerofoil on the undercarriage axle, and a finless "comma" rudder.
 * Origin is the centre of gravity, under the middle of the upper wing.
 *
 * Paint: Fokker's streaky olive over a pale blue underside, with black crosses on white.
 * The enemy livery turns the olive and the blue red (Richthofen's Jasta 11).
 */

const OLIVE = 0x5e6236;
const DARK_OLIVE = 0x4b4f2b; // streaks
const PALE_BLUE = 0x9cb5c4; // underside
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.2;
/** Pilot eye position: behind the middle wing, well under the top one. */
const EYE = new Vector3(0, 0.86, 0.95);

const WING_T = 0.08; // thick, cantilever wings
const UPPER = { y: 1.45, le: -0.5, half: 3.595 };
const MIDDLE = { y: 0.42, le: -0.35, half: 3.115, root: 0.4 };
const LOWER = { y: -0.45, le: -0.2, half: 2.865 };
const CHORD = 1.0;
/** How fast the rear fuselage sides close in (half-width lost per metre aft). */
const TAPER = 0.22 / 1.4;
/** Nose: centre height of the round cowling. */
const NOSE_Y = 0.04;

export function createFokkerDr1(): Group {
  const root = new Group();
  root.name = 'fokker-dr1';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const olive = mat(OLIVE);
  const dark = mat(DARK_OLIVE);
  const blue = mat(PALE_BLUE, { emissive: 0x2a3238 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.4, roughness: 0.5 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const white = mat(WHITE);

  // --- Fuselage: a slab-sided box, short and deep, streaky olive with a pale blue belly ---
  const fuselage: LoftStation[] = [
    station(-1.35, 0.42, -0.42, 0.46),
    station(-0.6, 0.4, -0.46, 0.46),
    station(0.6, 0.37, -0.43, 0.44),
    station(1.8, 0.26, -0.3, 0.36),
    station(HINGE_Z, 0.04, -0.04, 0.2),
  ];
  const streak = (segment: number, edge: number) => ((segment * 3 + edge) % 4 === 1 ? DARK_OLIVE : OLIVE);
  const fuselageGeo = loft(fuselage, (segment, edge) => (undersideEdge(edge) ? PALE_BLUE : streak(segment, edge)));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  const top = fuselageTop(EYE.z + 0.1);
  const hole = new Mesh(new CircleGeometry(0.3, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, EYE.z + 0.15);
  const rim = new Mesh(new RingGeometry(0.3, 0.35, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, EYE.z + 0.15);

  // Twin Spandau guns on the decking ahead of the pilot.
  for (const [i, x] of [[1, -0.1], [2, 0.1]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.045, 0.045, 0.85, 7).rotateX(Math.PI / 2), steel), x, 0.54, -0.85);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.54, -1.3);
    exterior.add(muzzle);
    add(exterior, new Mesh(new BoxGeometry(0.1, 0.13, 0.32), steel), x, 0.56, -0.3);
  }
  // Raised metal decking under the guns.
  add(exterior, new Mesh(new BoxGeometry(0.36, 0.06, 1.0), mat(0x8a8a80, { metalness: 0.4 })), 0, 0.49, -0.8);

  // --- Round cowling over the rotary ---
  const cowl = new CylinderGeometry(0.5, 0.47, 0.5, 16, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowl, mat(OLIVE, { side: DoubleSide })), 0, NOSE_Y, -1.6);
  const lip = new Mesh(new RingGeometry(0.28, 0.5, 16), olive);
  lip.rotation.y = Math.PI;
  add(exterior, lip, 0, NOSE_Y, -1.85);
  add(exterior, new Mesh(new CircleGeometry(0.47, 16), mat(0x1a1a1a)), 0, NOSE_Y, -1.36).rotation.y = Math.PI;

  // The rotary engine spins with the propeller.
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.92);
  const engine = new Group();
  engine.position.z = 0.27;
  engine.add(new Mesh(new CylinderGeometry(0.12, 0.12, 0.15, 9).rotateX(Math.PI / 2), steel));
  for (let i = 0; i < 9; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 9;
    add(arm, new Mesh(new CylinderGeometry(0.055, 0.055, 0.26, 6), steel), 0, 0.25, 0);
    engine.add(arm);
  }
  propeller.add(engine);
  add(propeller, new Mesh(new CylinderGeometry(0.09, 0.09, 0.18, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.05);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.18, 1.18, 0.05), wood);
    blade.position.y = sign * 0.72;
    blade.rotation.y = 0.28 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.33, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.44, -1.5);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  // --- Three wings ---
  // Upper: one piece with ailerons outboard. Planform [x, forward], forward = -Z.
  const upper = new Group();
  upper.position.y = UPPER.y;
  const uf = -UPPER.le; // forward coordinate of the leading edge
  const ut = uf - CHORD;
  const hinge = ut + 0.36;
  const tipX = UPPER.half;
  const upperOutline: [number, number][] = [
    [-tipX + 0.12, uf], [tipX - 0.12, uf], [tipX, uf - 0.12], [tipX, hinge], [1.85, hinge], [1.85, ut],
    [-1.85, ut], [-1.85, hinge], [-tipX, hinge], [-tipX, uf - 0.12],
  ];
  wingPanel(upper, upperOutline, WING_T, olive, blue);
  paintStrips(upper, camoStrips(-tipX + 0.05, tipX - 0.05, uf - 0.02, hinge + 0.02, 0.09, 0.32, -0.35), WING_T, dark);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, tipX - 1.85, 0.36, s * (1.85 + tipX) / 2, 0, -hinge, olive, blue, 0.06));
    // Kept ahead of the aileron hinge so it never floats over a moving aileron.
    const c = balkenkreuz(0.68);
    c.rotation.x = -Math.PI / 2;
    add(upper, c, s * 2.7, WING_T / 2 + 0.004, -hinge - 0.33);
  }
  exterior.add(upper);

  // Middle: two halves on the top longerons, either side of the cockpit.
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * MIDDLE.root, MIDDLE.y, 0);
    const L = MIDDLE.half - MIDDLE.root;
    const f = -MIDDLE.le;
    const outline: [number, number][] = [[0, f], [s * (L - 0.1), f], [s * L, f - 0.1], [s * L, f - CHORD], [0, f - CHORD]];
    wingPanel(half, outline, WING_T, olive, blue);
    paintStrips(half, camoStrips(Math.min(0, s * L), Math.max(0, s * L), f - 0.02, f - CHORD + 0.02, 0.09, 0.32, -0.35, 0.1), WING_T, dark);
    exterior.add(half);
  }

  // Lower: one piece under the fuselage.
  const lower = new Group();
  lower.position.y = LOWER.y;
  const lf = -LOWER.le;
  const lowerOutline: [number, number][] = [
    [-LOWER.half + 0.1, lf], [LOWER.half - 0.1, lf], [LOWER.half, lf - 0.1], [LOWER.half, lf - CHORD], [-LOWER.half, lf - CHORD], [-LOWER.half, lf - 0.1],
  ];
  wingPanel(lower, lowerOutline, WING_T, olive, blue);
  paintStrips(lower, camoStrips(-LOWER.half + 0.05, LOWER.half - 0.05, lf - 0.02, lf - CHORD + 0.02, 0.09, 0.32, -0.35, 0.2), WING_T, dark);
  for (const s of [-1, 1]) {
    const c = balkenkreuz(0.8);
    c.rotation.x = Math.PI / 2; // facing down
    add(lower, c, s * 2.0, -WING_T / 2 - 0.008, -lf + 0.5);
  }
  exterior.add(lower);

  // --- Struts: one wooden I-strut each side through all three wings, plus the cabane ---
  for (const s of [-1, 1]) {
    const x = s * 2.05;
    const zLow = LOWER.le + 0.5;
    const zUp = UPPER.le + 0.5;
    const yLow = LOWER.y + WING_T / 2;
    const yUp = UPPER.y - WING_T / 2;
    const strut = new Mesh(new BoxGeometry(0.05, Math.hypot(yUp - yLow, zUp - zLow), 0.3), wood);
    strut.position.set(x, (yLow + yUp) / 2, (zLow + zUp) / 2);
    strut.rotation.x = Math.atan2(zUp - zLow, yUp - yLow); // top leans forward with the wing stagger
    exterior.add(strut);
    // Cabane: splayed steel struts from the fuselage top to the upper wing.
    exterior.add(bar(new Vector3(s * 0.32, 0.46, -0.85), new Vector3(s * 0.55, yUp, -0.35), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.32, 0.45, -0.1), new Vector3(s * 0.55, yUp, 0.2), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.32, 0.46, -0.85), new Vector3(s * 0.55, yUp, 0.2), 0.016, steel));
  }

  // --- Tail: triangular tailplane, finless comma rudder ---
  const tail = new Group();
  tail.position.set(0, 0.1, 0);
  const tailplane: [number, number][] = [[-0.12, -2.35], [0.12, -2.35], [1.2, -2.95], [1.2, -3.2], [-1.2, -3.2], [-1.2, -2.95]];
  tail.add(new Mesh(slab(tailplane, 0.045), olive));
  add(tail, new Mesh(slab(tailplane, 0.004), blue), 0, -0.026, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.15, 0.38, s * 0.66, 0, 3.2, olive, blue, 0.04));
  exterior.add(tail);

  // Rudder outline, [aft, up] from the hinge: a comma with a balance horn curling forward on top.
  const rudderOutline: [number, number][] = [
    [0, -0.04], [0.22, -0.04], [0.42, 0.1], [0.52, 0.38], [0.5, 0.68], [0.38, 0.92], [0.18, 1.08], [-0.05, 1.13],
    [-0.22, 1.07], [-0.28, 0.93], [-0.18, 0.86], [0, 0.82],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.15, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.045), white));
  for (const s of [-1, 1]) {
    const c = balkenkreuz(0.5);
    c.rotation.y = s * Math.PI / 2;
    add(rudder, c, s * 0.024, 0.5, 0.22);
  }
  exterior.add(rudder);
  // The rudder post: a white square field and cross on each side of the rear fuselage too.
  for (const s of [-1, 1]) {
    const field = new Mesh(new BoxGeometry(0.01, 0.42, 0.42), white);
    field.rotation.y = -s * Math.atan(TAPER); // follow the sides tapering in
    add(exterior, field, s * 0.245, 0.02, 1.95);
    const c = balkenkreuz(0.4);
    c.rotation.y = Math.atan2(s, TAPER);
    add(exterior, c, s * 0.252, 0.02, 1.95);
  }

  // --- Undercarriage with the little axle wing. Wheel contact must match the spec (0.72, -1.45, -0.45). ---
  const AXLE = new Vector3(0, -1.12, -0.45);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.3, -0.44, -0.95), new Vector3(s * 0.55, AXLE.y + 0.05, AXLE.z), 0.025, steel));
    exterior.add(bar(new Vector3(s * 0.3, -0.44, -0.1), new Vector3(s * 0.55, AXLE.y + 0.05, AXLE.z), 0.025, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.33, 0.33, 0.1, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.72, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.11, 14).rotateZ(Math.PI / 2), olive), s * 0.72, AXLE.y, AXLE.z);
  }
  const axleWing: [number, number][] = [[-0.66, 0.2], [0.66, 0.2], [0.66, -0.25], [-0.66, -0.25]];
  const aw = new Group();
  aw.position.set(0, AXLE.y + 0.02, AXLE.z);
  wingPanel(aw, axleWing, 0.1, olive, blue);
  exterior.add(aw);
  // Tail skid: its tip must match the spec's gear.tail (0, -0.55, 3.3).
  exterior.add(bar(new Vector3(0, -0.15, 2.75), new Vector3(0, -0.53, 3.28), 0.025, wood));
  exterior.add(bar(new Vector3(0, -0.05, 3.15), new Vector3(0, -0.4, 3.12), 0.015, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x3d3a2c));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.37);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 1.0, 1.0, 0.6, 0, NOSE_Y, -1.6);
  hit('pilot', 0.5, 0.8, 0.6, 0, 0.45, EYE.z + 0.1);
  hit('fuel', 0.6, 0.5, 0.5, 0, 0.1, -0.45);
  add(root, stackedWingHit('hit_wing_L', 3, 3.2, 2.1, 1.4, hitMat), -2.0, 0.5, 0.05);
  add(root, stackedWingHit('hit_wing_R', 3, 3.2, 2.1, 1.4, hitMat), 2.0, 0.5, 0.05);
  hit('tail', 2.5, 1.3, 1.0, 0, 0.5, 3.3);
  hit('fuselage', 0.8, 0.9, 4.0, 0, 0, 1.0);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 0.6) return 0.46 - (0.02 * (z + 0.6)) / 1.2;
  if (z < 1.8) return 0.44 - (0.08 * (z - 0.6)) / 1.2;
  return 0.36 - (0.16 * (z - 1.8)) / (HINGE_Z - 1.8);
}
