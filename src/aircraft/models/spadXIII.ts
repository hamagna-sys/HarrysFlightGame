import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, camoStrips, flap, paintStrips, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly SPAD S.XIII, following the model contract (nose -Z, top +Y, right wing +X, metres).
 * Real dimensions: span 8.25 m (upper) / 7.82 m (lower), length 6.25 m, chord ~1.35 m,
 * wing gap ~1.2 m, ailerons on the upper wing only, a round radiator nose for the Hispano V8.
 * Origin is the centre of gravity, a little behind the upper wing's leading edge.
 *
 * Paint: French five-colour camouflage simplified to brown and green on top, buff underneath,
 * with red-white-blue cocardes and rudder stripes. The enemy livery recolours these exact hexes.
 */

const BROWN = 0x6f6440;
const GREEN = 0x4f5733;
const BUFF = 0xcfc4a2; // underside
const METAL = 0xa7a69c; // engine panels
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const FR_BLUE = 0x1f3a8a;
const FR_RED = 0xb42a2a;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.7;
/** Pilot eye position: just behind the upper wing's trailing edge, head level with the wing. */
const EYE = new Vector3(0, 0.95, 0.92);

const UPPER_Y = 0.87;
const WING_T = 0.07;
const LOWER_ROOT = new Vector3(0.42, -0.4, 0);
const DIHEDRAL = (2 * Math.PI) / 180;
const LOWER_SPAN = 3.5; // each lower half, measured along the wing
const UNDER_Y = -WING_T / 2 - 0.008;
/** Nose: centre height of the round radiator. */
const NOSE_Y = 0.05;

export function createSpadXIII(): Group {
  const root = new Group();
  root.name = 'spad-xiii';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const brown = mat(BROWN);
  const green = mat(GREEN);
  const buff = mat(BUFF, { emissive: 0x3a352a });
  const metal = mat(METAL, { metalness: 0.5, roughness: 0.45 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.4, roughness: 0.5 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Fuselage: round-shouldered box, metal around the engine, camouflaged fabric behind ---
  const fuselage: LoftStation[] = [
    station(-1.88, 0.4, -0.36, 0.46),
    station(-1.1, 0.42, -0.46, 0.48),
    station(0.4, 0.41, -0.47, 0.46),
    station(1.7, 0.31, -0.36, 0.39),
    station(HINGE_Z, 0.04, -0.06, 0.2),
  ];
  const camoEdge = (segment: number, edge: number) => ((segment + (edge >> 1)) % 2 === 0 ? BROWN : GREEN);
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? METAL : undersideEdge(edge) ? BUFF : camoEdge(segment, edge)));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Cockpit opening with a leather rim.
  const top = fuselageTop(EYE.z + 0.05);
  const hole = new Mesh(new CircleGeometry(0.31, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, EYE.z + 0.12);
  const rim = new Mesh(new RingGeometry(0.31, 0.36, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, EYE.z + 0.12);

  // Headrest fairing behind the cockpit.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.16 + 0.1 * Math.min(h / 0.12, 1);
    const y0 = fuselageTop(z) - 0.01;
    return { z, points: [[w, y0], [0.8 * w, y0 + 0.65 * h], [0.35 * w, y0 + h], [-0.35 * w, y0 + h], [-0.8 * w, y0 + 0.65 * h], [-w, y0]] };
  };
  exterior.add(new Mesh(loft([deck(1.4, 0), deck(1.5, 0.13), deck(1.9, 0.11), deck(2.6, 0)], () => BROWN), mat(0xffffff, { vertexColors: true })));

  // Gun hump: the twin Vickers sit in a fairing on top of the engine, breeches at the windscreen.
  for (const [i, x] of [[1, -0.11], [2, 0.11]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.045, 0.045, 0.9, 7).rotateX(Math.PI / 2), steel), x, 0.53, -1.25);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.53, -1.72);
    exterior.add(muzzle);
    add(exterior, new Mesh(new BoxGeometry(0.1, 0.13, 0.32), steel), x, 0.56, -0.62);
  }
  add(exterior, new Mesh(new BoxGeometry(0.42, 0.06, 1.25), metal), 0, 0.5, -1.2);
  // Small windscreen.
  const screen = new Mesh(new BoxGeometry(0.38, 0.14, 0.01), mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }));
  screen.rotation.x = -0.4;
  add(exterior, screen, 0, top + 0.08, EYE.z - 0.32);

  // --- Radiator nose and propeller ---
  const radiator = new CylinderGeometry(0.43, 0.43, 0.12, 18).rotateX(Math.PI / 2);
  add(exterior, new Mesh(radiator, metal), 0, NOSE_Y, -1.9);
  // Vertical shutter slats across the radiator face.
  const slat = mat(0x262626, { metalness: 0.3 });
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.085;
    const h = 2 * Math.sqrt(Math.max(0.36 * 0.36 - x * x, 0.01));
    add(exterior, new Mesh(new BoxGeometry(0.03, h, 0.02), slat), x, NOSE_Y, -1.965);
  }
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.05);
  add(propeller, new Mesh(new CylinderGeometry(0.1, 0.12, 0.16, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.03);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.17, 1.12, 0.05), wood);
    blade.position.y = sign * 0.68;
    blade.rotation.y = -0.28 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.25, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // Long exhaust pipes down both sides of the engine.
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    exterior.add(bar(new Vector3(s * 0.44, 0.12, -1.55), new Vector3(s * 0.45, 0.08, 0.15), 0.045, mat(0x3c3530, { metalness: 0.5 }), 6));
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.set(s * 0.45, 0.08, 0.2);
    exterior.add(exhaust);
  }

  // --- Upper wing: one piece, cut out over the cockpit, ailerons outboard ---
  const upper = new Group();
  upper.position.y = UPPER_Y;
  const upperOutline: [number, number][] = [
    [-3.95, 0.55], [3.95, 0.55], [4.125, 0.4], [4.125, -0.45], [2.06, -0.45], [2.06, -0.8],
    [0.5, -0.8], [0.35, -0.45], [-0.35, -0.45], [-0.5, -0.8],
    [-2.06, -0.8], [-2.06, -0.45], [-4.125, -0.45], [-4.125, 0.4],
  ];
  wingPanel(upper, upperOutline, WING_T, brown, buff);
  paintStrips(upper, camoStrips(-4.0, 4.0, 0.5, -0.4, 0.55, 1.45, -0.5), WING_T, green);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.0, 0.35, s * 3.06, 0, 0.45, brown, buff));
    const r = cocarde(0.45);
    r.rotation.x = -Math.PI / 2;
    add(upper, r, s * 3.0, WING_T / 2 + 0.004, 0.0);
    const u = cocarde(0.42);
    u.rotation.x = Math.PI / 2;
    add(upper, u, s * 3.55, UNDER_Y, 0.0);
  }
  exterior.add(upper);

  // --- Lower wing: two halves with slight dihedral, set back a little ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    const outline: [number, number][] = [[0, 0.25], [s * (L - 0.15), 0.25], [s * L, 0.1], [s * L, -0.85], [0, -0.95]];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, brown, buff);
    paintStrips(half, camoStrips(Math.min(0, s * L), Math.max(0, s * L), 0.22, -0.85, 0.5, 1.45, -0.45, 0.4), WING_T, green);
    const r = cocarde(0.42);
    r.rotation.x = Math.PI / 2;
    add(half, r, s * 2.4, UNDER_Y, 0.35);
    exterior.add(half);
  }

  // --- Struts and wires ---
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T / 2;
  const upperBottom = UPPER_Y - WING_T / 2;
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  for (const s of [-1, 1]) {
    // Cabane struts: from the engine bearers up to the wing, splayed out a little.
    exterior.add(bar(new Vector3(s * 0.36, 0.47, -0.9), new Vector3(s * 0.5, upperBottom, -0.35), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.36, 0.47, -0.2), new Vector3(s * 0.5, upperBottom, 0.45), 0.024, steel));
    // Interplane struts (one bay)...
    const sx = s * 2.6;
    const ly = lowerY(sx);
    exterior.add(bar(new Vector3(sx, ly, -0.12), new Vector3(sx, upperBottom, -0.4), 0.032, wood));
    exterior.add(bar(new Vector3(sx, ly, 0.75), new Vector3(sx, upperBottom, 0.55), 0.032, wood));
    // ...and the SPAD's trademark mid-bay supports, where the wires cross, which made it look two-bay.
    const mx = s * 1.45;
    const my = (lowerY(mx) + upperBottom) / 2;
    exterior.add(bar(new Vector3(mx, my - 0.1, -0.15), new Vector3(mx, my + 0.1, -0.15), 0.012, steel, 4));
    for (const [zl, zu] of [[-0.12, -0.4], [0.75, 0.55]]) {
      exterior.add(bar(new Vector3(s * 0.44, -0.38, zl), new Vector3(sx, upperBottom, zu), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * 0.45, upperBottom, zu), new Vector3(sx, ly, zl), 0.007, wire, 3));
    }
  }

  // --- Tail ---
  // Tailplane on top of the rear fuselage, brown on top, buff below.
  const tail = new Group();
  tail.position.set(0, 0.17, 0);
  const tailplane: [number, number][] = [[-0.2, -2.95], [0.2, -2.95], [1.35, -3.2], [1.5, -3.4], [1.5, -3.65], [-1.5, -3.65], [-1.5, -3.4], [-1.35, -3.2]];
  tail.add(new Mesh(slab(tailplane, 0.05), brown));
  add(tail, new Mesh(slab(tailplane, 0.004), buff), 0, -0.028, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.4, 0.42, s * 0.8, 0, 3.65, brown, buff, 0.04));
  exterior.add(tail);

  // Fin: rounded, in front of the rudder. Points are [forward, up] (forward = -Z).
  const fin: [number, number][] = [[-3.7, 0.18], [-2.95, 0.18], [-3.05, 0.4], [-3.2, 0.6], [-3.4, 0.78], [-3.6, 0.88], [-3.7, 0.9]];
  exterior.add(new Mesh(sideSlab(fin, 0.05), green));

  // Rudder with French stripes: blue at the hinge, then white, then red.
  // Outline is [aft, up] from the hinge.
  const RUDDER_DEPTH = 0.55;
  const rudderOutline: [number, number][] = [
    [0, -0.05], [0.3, -0.05], [0.48, 0.15], [0.55, 0.45], [0.5, 0.75], [0.35, 0.98], [0.12, 1.08], [0, 1.08],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [FR_BLUE, WHITE, FR_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.045), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage cocardes, on the tapering rear sides.
  for (const s of [-1, 1]) {
    const r = cocarde(0.27);
    r.rotation.y = Math.atan2(s, 0.135); // follows the sides tapering in towards the tail
    add(exterior, r, s * 0.282, 0.0, 1.95);
  }

  // --- Fixed undercarriage. Wheel contact must match the spec's gear.mainWheel (0.75, -1.5, -0.55). ---
  const AXLE = new Vector3(0, -1.15, -0.55);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.3, -0.46, -1.0), new Vector3(s * 0.6, AXLE.y, AXLE.z), 0.026, steel));
    exterior.add(bar(new Vector3(s * 0.3, -0.47, -0.15), new Vector3(s * 0.6, AXLE.y, AXLE.z), 0.026, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.35, 0.35, 0.1, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.75, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.27, 0.27, 0.11, 14).rotateZ(Math.PI / 2), buff), s * 0.75, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.78, AXLE.y, AXLE.z), new Vector3(0.78, AXLE.y, AXLE.z), 0.03, steel));
  // Tail skid: its tip must match the spec's gear.tail (0, -0.6, 3.7).
  exterior.add(bar(new Vector3(0, -0.12, 3.2), new Vector3(0, -0.58, 3.68), 0.025, wood));
  exterior.add(bar(new Vector3(0, -0.06, 3.65), new Vector3(0, -0.42, 3.5), 0.015, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4a3b2a));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.41);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.95, 0.95, 1.0, 0, 0.03, -1.45);
  hit('pilot', 0.5, 0.8, 0.6, 0, 0.45, EYE.z + 0.1);
  hit('fuel', 0.7, 0.55, 0.6, 0, 0.05, 0.25);
  add(root, stackedWingHit('hit_wing_L', 2, 3.8, 1.5, 1.7, hitMat), -2.3, 0.25, 0.15);
  add(root, stackedWingHit('hit_wing_R', 2, 3.8, 1.5, 1.7, hitMat), 2.3, 0.25, 0.15);
  hit('tail', 3.0, 1.2, 1.2, 0, 0.45, 3.7);
  hit('fuselage', 0.85, 0.9, 4.4, 0, 0, 1.3);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 0.4) return 0.48 - (0.02 * (z + 1.1)) / 1.5;
  if (z < 1.7) return 0.46 - (0.07 * (z - 0.4)) / 1.3;
  return 0.39 - (0.19 * (z - 1.7)) / (HINGE_Z - 1.7);
}

/** French cocarde: red outside, white, blue centre. Faces +Z. */
function cocarde(radius: number): Group {
  return roundel([
    [radius, FR_RED],
    [radius * 0.66, WHITE],
    [radius * 0.33, FR_BLUE],
  ]);
}
