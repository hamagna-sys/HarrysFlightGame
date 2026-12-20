import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Royal Aircraft Factory S.E.5a (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.11 m (equal-span upper & lower wings with 5° dihedral),
 * length 6.38 m, chord ~1.52 m, one-bay struts, boxy car-style nose radiator,
 * four-blade propeller (geared Hispano-Suiza), long side exhaust pipes,
 * one synchronised .303 Vickers on the port nose plus one .303 Lewis on a Foster
 * mount above the upper wing centre section.
 *
 * Paint: RFC PC10 olive-brown upper surfaces, clear-doped linen undersides,
 * metal nose cowling, British roundels and red-white-blue rudder stripes.
 */

const PC10 = 0x534c34; // RFC olive-brown
const LINEN = 0xd8cca8; // clear-doped linen underside
const METAL = 0x8e918a; // nose cowling
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const RAF_BLUE = 0x1b3a7a;
const RAF_RED = 0xa82424;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.72;
/** Pilot eye position: sits well back behind the upper wing's trailing edge. */
const EYE = new Vector3(0, 0.92, 0.96);

const UPPER_Y = 0.88;
const LOWER_Y = -0.44;
const WING_T = 0.07;
const DIHEDRAL = (5 * Math.PI) / 180;
const CENTRE_HALF = 0.45;
const OUTER_SPAN = 3.62; // 0.45 + 3.62 * cos(5°) ≈ 4.056 m -> 8.11 m span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

export function createSE5a(): Group {
  const root = new Group();
  root.name = 'se5a';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x3a3629 });
  const metal = mat(METAL, { metalness: 0.45, roughness: 0.45 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.4, roughness: 0.5 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Fuselage: boxy, flat-sided, slab-nosed radiator cowling ---
  const fuselage: LoftStation[] = [
    station(-1.98, 0.37, -0.35, 0.42),
    station(-1.15, 0.42, -0.46, 0.46),
    station(0.55, 0.41, -0.46, 0.45),
    station(1.85, 0.30, -0.34, 0.38),
    station(HINGE_Z, 0.04, -0.06, 0.18),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? METAL : undersideEdge(edge) ? LINEN : PC10));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Cockpit opening + leather coaming.
  const top = fuselageTop(EYE.z + 0.04);
  const hole = new Mesh(new CircleGeometry(0.31, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, EYE.z + 0.1);
  const rim = new Mesh(new RingGeometry(0.31, 0.36, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, EYE.z + 0.1);

  // Headrest fairing behind the cockpit.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.15 + 0.09 * Math.min(h / 0.14, 1);
    const y0 = fuselageTop(z) - 0.01;
    return { z, points: [[w, y0], [0.8 * w, y0 + 0.65 * h], [0.35 * w, y0 + h], [-0.35 * w, y0 + h], [-0.8 * w, y0 + 0.65 * h], [-w, y0]] };
  };
  exterior.add(new Mesh(loft([deck(1.42, 0), deck(1.52, 0.14), deck(1.95, 0.11), deck(2.65, 0)], () => PC10), mat(0xffffff, { vertexColors: true })));

  // Tall greenhouse windscreen (signature SE5a detail).
  const screen = new Mesh(new BoxGeometry(0.34, 0.17, 0.01), mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }));
  screen.rotation.x = -0.32;
  add(exterior, screen, 0, top + 0.1, EYE.z - 0.3);

  // --- Armament: port-side synchronised Vickers + over-wing Lewis on Foster mount ---
  // 1) Vickers recessed into the port upper decking.
  add(exterior, new Mesh(new CylinderGeometry(0.042, 0.042, 0.95, 7).rotateX(Math.PI / 2), steel), -0.18, 0.47, -1.25);
  add(exterior, new Mesh(new BoxGeometry(0.11, 0.12, 0.32), steel), -0.18, 0.49, -0.62);
  const muzzle1 = named(new Object3D(), 'muzzle_mg_1');
  muzzle1.position.set(-0.18, 0.47, -1.76);
  exterior.add(muzzle1);

  // 2) Lewis gun on top of the upper wing centre section with its pan magazine and Foster rail.
  const lewisY = UPPER_Y + WING_T / 2 + 0.13;
  add(exterior, new Mesh(new CylinderGeometry(0.046, 0.046, 0.95, 8).rotateX(Math.PI / 2), steel), 0, lewisY, -0.28);
  add(exterior, new Mesh(new CylinderGeometry(0.11, 0.11, 0.07, 12), steel), 0, lewisY + 0.075, 0.02); // pan magazine
  exterior.add(bar(new Vector3(0, UPPER_Y + WING_T / 2, -0.35), new Vector3(0, lewisY - 0.03, -0.35), 0.016, steel));
  exterior.add(bar(new Vector3(0, UPPER_Y + WING_T / 2, 0.25), new Vector3(0, lewisY - 0.03, 0.12), 0.016, steel));
  const muzzle2 = named(new Object3D(), 'muzzle_mg_2');
  muzzle2.position.set(0, lewisY, -0.78);
  exterior.add(muzzle2);

  // --- Boxy radiator nose and four-blade propeller ---
  add(exterior, new Mesh(new BoxGeometry(0.72, 0.74, 0.1), metal), 0, NOSE_Y, -2.0);
  const slat = mat(0x232323, { metalness: 0.3 });
  for (let i = -3; i <= 3; i++) {
    add(exterior, new Mesh(new BoxGeometry(0.62, 0.035, 0.02), slat), 0, NOSE_Y + i * 0.095, -2.055);
  }
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y + 0.02, -2.14);
  add(propeller, new Mesh(new CylinderGeometry(0.09, 0.11, 0.14, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.02);
  // Four-blade wooden propeller.
  for (let i = 0; i < 4; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const blade = new Mesh(new BoxGeometry(0.14, 1.06, 0.045), wood);
    blade.position.y = 0.62;
    blade.rotation.y = -0.26;
    arm.add(blade);
    propeller.add(arm);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.18, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // Long straight exhaust pipes running past the cockpit along both sides.
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    exterior.add(bar(new Vector3(s * 0.43, 0.16, -1.65), new Vector3(s * 0.43, 0.12, 1.35), 0.042, mat(0x3a332d, { metalness: 0.5 }), 6));
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.set(s * 0.43, 0.12, 1.38);
    exterior.add(exhaust);
  }

  // --- Upper wing: flat centre section + outer panels with 5° dihedral ---
  const upperCentre = new Group();
  upperCentre.position.y = UPPER_Y;
  const centreOutline: [number, number][] = [
    [-CENTRE_HALF, 0.58], [CENTRE_HALF, 0.58], [CENTRE_HALF, -0.82],
    [0.24, -0.82], [0.18, -0.52], [-0.18, -0.52], [-0.24, -0.82], [-CENTRE_HALF, -0.82],
  ];
  wingPanel(upperCentre, centreOutline, WING_T, pc10, linen);
  exterior.add(upperCentre);

  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * CENTRE_HALF, UPPER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = OUTER_SPAN;
    const outline: [number, number][] = [
      [0, 0.58], [s * (L - 0.16), 0.58], [s * L, 0.42], [s * L, -0.45],
      [s * (L - 1.65), -0.45], [s * (L - 1.65), -0.82], [0, -0.82],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 1.6, 0.37, s * (L - 0.83), 0, 0.45, pc10, linen));
    const r = rfcRoundel(0.48);
    r.rotation.x = -Math.PI / 2;
    add(panel, r, s * (L - 0.95), WING_T / 2 + 0.004, 0.02);
    exterior.add(panel);
  }

  // --- Lower wing: equal span, 5° dihedral, staggered aft, with lower ailerons ---
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * CENTRE_HALF, LOWER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = OUTER_SPAN;
    const outline: [number, number][] = [
      [0, 0.18], [s * (L - 0.16), 0.18], [s * L, 0.02], [s * L, -0.85],
      [s * (L - 1.65), -0.85], [s * (L - 1.65), -1.22], [0, -1.22],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 1.6, 0.37, s * (L - 0.83), 0, 0.85, pc10, linen));
    const u = rfcRoundel(0.45);
    u.rotation.x = Math.PI / 2;
    add(panel, u, s * (L - 0.95), UNDER_Y, 0.42);
    exterior.add(panel);
  }

  // --- One-bay struts and rigging wires ---
  const wingY = (baseY: number, x: number) => baseY + Math.max(0, Math.abs(x) - CENTRE_HALF) * Math.tan(DIHEDRAL);
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  for (const s of [-1, 1]) {
    // Cabane struts supporting the centre section.
    exterior.add(bar(new Vector3(s * 0.38, 0.45, -0.65), new Vector3(s * 0.44, UPPER_Y - WING_T / 2, -0.45), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.38, 0.45, 0.35), new Vector3(s * 0.44, UPPER_Y - WING_T / 2, 0.55), 0.024, steel));
    // Interplane struts (one bay, near x = ±2.55).
    const sx = s * 2.55;
    const ly = wingY(LOWER_Y, sx) + WING_T / 2;
    const uy = wingY(UPPER_Y, sx) - WING_T / 2;
    exterior.add(bar(new Vector3(sx, ly, 0.0), new Vector3(sx, uy, -0.35), 0.032, wood));
    exterior.add(bar(new Vector3(sx, ly, 0.92), new Vector3(sx, uy, 0.58), 0.032, wood));
    // Cross-bracing wires.
    for (const [zl, zu] of [[0.0, -0.35], [0.92, 0.58]]) {
      exterior.add(bar(new Vector3(s * 0.46, LOWER_Y + 0.02, zl), new Vector3(sx, uy, zu), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * 0.46, UPPER_Y - 0.02, zu), new Vector3(sx, ly, zl), 0.007, wire, 3));
    }
  }

  // --- Tail: angular SE5a fin and rudder ---
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.22, -2.92], [0.22, -2.92], [1.42, -3.28], [1.5, -3.45],
    [1.5, -3.68], [-1.5, -3.68], [-1.5, -3.45], [-1.42, -3.28],
  ];
  tail.add(new Mesh(slab(tailplane, 0.05), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.028, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.4, 0.44, s * 0.78, 0, 3.68, pc10, linen, 0.04));
  exterior.add(tail);

  // Triangular fin ahead of the rudder.
  const fin: [number, number][] = [[-3.72, 0.16], [-2.88, 0.16], [-3.15, 0.48], [-3.52, 0.85], [-3.72, 0.92]];
  exterior.add(new Mesh(sideSlab(fin, 0.05), pc10));

  // Rudder with British stripes: red at the hinge, white, blue aft.
  const RUDDER_DEPTH = 0.52;
  const rudderOutline: [number, number][] = [
    [0, -0.12], [0.28, -0.12], [0.46, 0.1], [0.52, 0.45], [0.48, 0.8], [0.3, 1.04], [0, 1.04],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RAF_RED, WHITE, RAF_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.045), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage roundels on the tapering rear sides.
  for (const s of [-1, 1]) {
    const r = rfcRoundel(0.28);
    r.rotation.y = Math.atan2(s, 0.13);
    add(exterior, r, s * 0.278, 0.02, 2.02);
  }

  // --- Fixed undercarriage: matches spec gear.mainWheel [0.76, -1.5, -0.58] ---
  const AXLE = new Vector3(0, -1.16, -0.58);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.32, -0.45, -1.02), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.028, wood));
    exterior.add(bar(new Vector3(s * 0.32, -0.45, -0.18), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.028, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.1, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.76, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.26, 0.26, 0.11, 14).rotateZ(Math.PI / 2), pc10), s * 0.76, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.79, AXLE.y, AXLE.z), new Vector3(0.79, AXLE.y, AXLE.z), 0.03, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.58, 3.72].
  exterior.add(bar(new Vector3(0, -0.12, 3.24), new Vector3(0, -0.56, 3.70), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.06, 3.68), new Vector3(0, -0.40, 3.52), 0.015, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.41);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.9, 0.9, 1.05, 0, 0.02, -1.5);
  hit('pilot', 0.5, 0.8, 0.6, 0, 0.45, EYE.z + 0.1);
  hit('fuel', 0.7, 0.55, 0.6, 0, 0.05, 0.25);
  add(root, stackedWingHit('hit_wing_L', 2, 3.7, 1.6, 1.7, hitMat), -2.25, 0.35, 0.2);
  add(root, stackedWingHit('hit_wing_R', 2, 3.7, 1.6, 1.7, hitMat), 2.25, 0.35, 0.2);
  hit('tail', 3.0, 1.2, 1.2, 0, 0.42, 3.75);
  hit('fuselage', 0.85, 0.9, 4.4, 0, 0, 1.3);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 0.55) return 0.46 - (0.01 * (z + 1.15)) / 1.7;
  if (z < 1.85) return 0.45 - (0.07 * (z - 0.55)) / 1.3;
  return 0.38 - (0.20 * (z - 1.85)) / (HINGE_Z - 1.85);
}

/** British RFC roundel: blue outside, white, red centre. Faces +Z. */
function rfcRoundel(radius: number): Group {
  return roundel([
    [radius, RAF_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RAF_RED],
  ]);
}
