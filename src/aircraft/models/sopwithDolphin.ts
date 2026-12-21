import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Sopwith 5F.1 Dolphin (1918), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.91 m (two-bay biplane, ±4.955 m), length 6.78 m,
 * unmistakable negative (backward) wing stagger — lower wing sits AHEAD of the
 * upper wing — and an open steel-framed upper-wing centre section so the pilot's
 * head pokes right up through the top wing for a 360° upward view!
 *
 * Paint: RFC PC10 olive-brown, clear-doped linen undersides, metal nose cowling,
 * British roundels and red-white-blue rudder stripes.
 */

const PC10 = 0x514c36; // RFC olive-brown
const LINEN = 0xd9ceb0; // clear-doped linen underside
const METAL = 0x8f938d; // Hispano-Suiza nose cowling
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const RAF_BLUE = 0x1b3a7a;
const RAF_RED = 0xa82424;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 4.05;
/** Pilot eye position: sits cleanly above the open top-wing frame (UPPER_Y = 0.86) while torso stays seated in the cockpit. */
const EYE = new Vector3(0, 0.93, 0.22);

const UPPER_Y = 0.86;
const LOWER_Y = -0.44;
const WING_T = 0.068;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.06;

export function createSopwithDolphin(): Group {
  const root = new Group();
  root.name = 'sopwith-dolphin';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x383428 });
  const metal = mat(METAL, { metalness: 0.45, roughness: 0.45 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Fuselage: deep high-decked forward box (characteristic of the Dolphin) tapering cleanly aft ---
  const fuselage: LoftStation[] = [
    station(-2.05, 0.37, -0.35, 0.48),
    station(-1.15, 0.44, -0.45, 0.56),
    station(0.65, 0.43, -0.45, 0.56),
    station(2.15, 0.30, -0.32, 0.39),
    station(HINGE_Z, 0.04, -0.06, 0.18),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? METAL : undersideEdge(edge) ? LINEN : PC10));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Cockpit opening, leather rim, and small windscreen ahead of the open top-wing frame.
  const cockpitZ = EYE.z + 0.12;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.32, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.32, 0.37, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, cockpitZ);

  const screen = new Mesh(new BoxGeometry(0.34, 0.14, 0.01), mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }));
  screen.rotation.x = -0.35;
  add(exterior, screen, 0, UPPER_Y + 0.08, -0.22);

  // --- Twin synchronised .303 Vickers machine guns on the upper nose decking ---
  for (const [i, x] of [[1, -0.13], [2, 0.13]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.038, 0.038, 0.96, 7).rotateX(Math.PI / 2), steel), x, 0.61, -1.25);
    add(exterior, new Mesh(new BoxGeometry(0.10, 0.12, 0.28), steel), x, 0.62, -0.62);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.61, -1.76);
    exterior.add(muzzle);
  }

  // --- Boxy Hispano-Suiza nose radiator and two-blade propeller ---
  add(exterior, new Mesh(new BoxGeometry(0.72, 0.78, 0.10), metal), 0, NOSE_Y, -2.08);
  const slat = mat(0x232323, { metalness: 0.3 });
  for (let i = -3; i <= 3; i++) {
    add(exterior, new Mesh(new BoxGeometry(0.62, 0.035, 0.02), slat), 0, NOSE_Y + i * 0.095, -2.135);
  }
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y + 0.02, -2.22);
  add(propeller, new Mesh(new CylinderGeometry(0.09, 0.11, 0.14, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.02);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.17, 1.14, 0.045), wood);
    blade.position.y = sign * 0.66;
    blade.rotation.y = -0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.24, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // Side exhaust pipes along both sides of the V8.
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    exterior.add(bar(new Vector3(s * 0.45, 0.18, -1.68), new Vector3(s * 0.45, 0.14, 0.75), 0.04, mat(0x3a332d, { metalness: 0.5 }), 6));
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.set(s * 0.45, 0.14, 0.78);
    exterior.add(exhaust);
  }

  // --- Upper wing: NEGATIVE STAGGER (set AFT!), open steel frame in centre for pilot's head! ---
  // Open rectangular steel cabane frame around the pilot's head (x = ±0.46, z = -0.20..0.95).
  exterior.add(bar(new Vector3(-0.46, UPPER_Y, -0.20), new Vector3(0.46, UPPER_Y, -0.20), 0.028, steel));
  exterior.add(bar(new Vector3(-0.46, UPPER_Y, 0.95), new Vector3(0.46, UPPER_Y, 0.95), 0.028, steel));
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.46, UPPER_Y, -0.20), new Vector3(s * 0.46, UPPER_Y, 0.95), 0.028, steel));
    // Upper wing panels starting outside the open centre frame (span 9.91 m -> ±4.955 m).
    const half = new Group();
    half.position.set(s * 0.46, UPPER_Y, 0);
    const L = 4.495;
    const outline: [number, number][] = [
      [0, 0.22], [s * (L - 0.16), 0.22], [s * L, 0.06], [s * L, -0.78],
      [s * (L - 1.95), -0.78], [s * (L - 1.95), -1.14], [0, -1.14],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, pc10, linen);
    half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 1.90, 0.36, s * (L - 0.98), 0, 0.78, pc10, linen));
    const r = rfcRoundel(0.48);
    r.rotation.x = -Math.PI / 2;
    add(half, r, s * (L - 1.0), WING_T / 2 + 0.004, 0.42);
    exterior.add(half);
  }

  // --- Lower wing: set FORWARD of the upper wing (negative stagger!) ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * 0.44, LOWER_Y, 0);
    const L = 4.515; // 0.44 + 4.515 = 4.955 m -> 9.91 m span
    const outline: [number, number][] = [
      [0, 0.62], [s * (L - 0.16), 0.62], [s * L, 0.46], [s * L, -0.38],
      [s * (L - 1.95), -0.38], [s * (L - 1.95), -0.74], [0, -0.74],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, pc10, linen);
    half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 1.90, 0.36, s * (L - 0.98), 0, 0.38, pc10, linen));
    const u = rfcRoundel(0.46);
    u.rotation.x = Math.PI / 2;
    add(half, u, s * (L - 1.0), UNDER_Y, 0.04);
    exterior.add(half);
  }

  // --- Two-bay struts (slanted BACKWARD to match negative stagger!) & bracing wires ---
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  const ly = LOWER_Y + WING_T / 2;
  const uy = UPPER_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    // Cabane struts supporting the open centre frame.
    exterior.add(bar(new Vector3(s * 0.40, 0.55, -0.55), new Vector3(s * 0.46, uy, -0.18), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.40, 0.55, 0.65), new Vector3(s * 0.46, uy, 0.92), 0.024, steel));
    // Two-bay interplane struts at x = ±2.05 and x = ±3.75 (slanted aft from lower to upper!).
    for (const bx of [2.05, 3.75]) {
      const sx = s * bx;
      exterior.add(bar(new Vector3(sx, ly, -0.40), new Vector3(sx, uy, -0.02), 0.030, wood));
      exterior.add(bar(new Vector3(sx, ly, 0.48), new Vector3(sx, uy, 0.86), 0.030, wood));
    }
    // Cross-bracing wires in inner & outer bays.
    for (const [x0, x1] of [[0.46, 2.05], [2.05, 3.75]]) {
      exterior.add(bar(new Vector3(s * x0, ly, -0.40), new Vector3(s * x1, uy, -0.02), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * x0, uy, -0.02), new Vector3(s * x1, ly, -0.40), 0.007, wire, 3));
    }
  }

  // --- Tail: classic Sopwith fin & British tricolour rudder ---
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.22, -3.22], [0.22, -3.22], [1.38, -3.55], [1.48, -3.80],
    [1.48, -4.02], [-1.48, -4.02], [-1.48, -3.80], [-1.38, -3.55],
  ];
  tail.add(new Mesh(slab(tailplane, 0.048), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.028, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.40, 0.44, s * 0.76, 0, 4.02, pc10, linen, 0.04));
  exterior.add(tail);

  const fin: [number, number][] = [[-HINGE_Z, 0.16], [-3.25, 0.17], [-3.50, 0.50], [-3.82, 0.80], [-HINGE_Z, 0.88]];
  exterior.add(new Mesh(sideSlab(fin, 0.048), pc10));

  const RUDDER_DEPTH = 0.52;
  const rudderOutline: [number, number][] = [
    [0, -0.08], [0.28, -0.08], [0.46, 0.12], [0.52, 0.45], [0.46, 0.78], [0.28, 0.98], [0, 0.96],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RAF_RED, WHITE, RAF_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.042), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage roundels seated flush on the tapering rear sides (hw at z=2.30 ≈ 0.279).
  for (const s of [-1, 1]) {
    const r = rfcRoundel(0.28);
    r.rotation.y = Math.atan2(s, 0.13);
    add(exterior, r, s * 0.282, 0.02, 2.30);
  }

  // --- Undercarriage: matches spec gear.mainWheel [0.78, -1.50, -0.60] ---
  const AXLE = new Vector3(0, -1.16, -0.60);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.34, -0.44, -1.06), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.028, wood));
    exterior.add(bar(new Vector3(s * 0.34, -0.44, -0.18), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.028, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.78, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.26, 0.26, 0.11, 14).rotateZ(Math.PI / 2), pc10), s * 0.78, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.81, AXLE.y, AXLE.z), new Vector3(0.81, AXLE.y, AXLE.z), 0.03, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.56, 3.98].
  exterior.add(bar(new Vector3(0, -0.12, 3.50), new Vector3(0, -0.54, 3.96), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.06, 3.92), new Vector3(0, -0.38, 3.78), 0.015, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.42, 0.40);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.9, 0.95, 1.1, 0, 0.04, -1.5);
  hit('pilot', 0.5, 0.85, 0.6, 0, 0.72, cockpitZ);
  hit('fuel', 0.7, 0.55, 0.6, 0, 0.05, 0.65);
  add(root, stackedWingHit('hit_wing_L', 2, 4.5, 1.5, 1.8, hitMat), -2.7, 0.22, 0.22);
  add(root, stackedWingHit('hit_wing_R', 2, 4.5, 1.5, 1.8, hitMat), 2.7, 0.22, 0.22);
  hit('tail', 3.0, 1.2, 1.2, 0, 0.40, 4.08);
  hit('fuselage', 0.88, 0.98, 4.7, 0, 0.05, 1.4);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 0.65) return 0.56;
  if (z < 2.15) return 0.56 - (0.17 * (z - 0.65)) / 1.5;
  return 0.39 - (0.21 * (z - 2.15)) / (HINGE_Z - 2.15);
}

/** British RFC roundel: blue outside, white, red centre. Faces +Z. */
function rfcRoundel(radius: number): Group {
  return roundel([
    [radius, RAF_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RAF_RED],
  ]);
}
