import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Airco DH.5 (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 7.82 m (±3.91 m), length 6.71 m, chord 1.37 m,
 * dramatic 0.69 m NEGATIVE (backward) wing stagger — upper wing sits far AFT
 * of the lower wing — single-bay struts raked steeply backward, and the pilot
 * seated far forward right ahead of the upper wing leading edge for an
 * unobstructed upward and forward view.
 *
 * Paint: RFC PC10 olive-brown upper surfaces and fuselage sides, clear-doped
 * linen undersides, dull grey/aluminium nose cowling, RFC wing & fuselage
 * roundels and red-white-blue rudder stripes.
 */

const PC10 = 0x554f37; // RFC olive-brown dope
const LINEN = 0xdcceaa; // clear-doped linen underside
const COWL = 0x8d928c; // painted aluminium nose cowling & panels
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const RAF_BLUE = 0x1b3a7a;
const RAF_RED = 0xa82424;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the vertical sternpost at the rear of the fuselage). */
const HINGE_Z = 4.02;
/**
 * Pilot eye position: seated FAR FORWARD ahead of the upper wing leading edge (z = -0.26)
 * so the torso sits cleanly inside the cockpit decking (top = 0.48) with clear upward view.
 */
const EYE = new Vector3(0, 0.78, -0.52);
const COCKPIT_Z = EYE.z + 0.12; // -0.40

const HALF_SPAN = 3.91; // 7.82 m wingspan
const UPPER_Y = 0.96;
const LOWER_Y = -0.40;
const DIHEDRAL = (3.5 * Math.PI) / 180;
const WING_T = 0.066;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

export function createAircoDH5(): Group {
  const root = new Group();
  root.name = 'airco-dh5';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x383428 });
  const cowlMat = mat(COWL, { metalness: 0.4, roughness: 0.45 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Fuselage: octagonal nose tapering cleanly to a box-section rear and vertical sternpost ---
  const fuselage: LoftStation[] = [
    station(-1.68, 0.40, -0.38, 0.44),
    station(-0.85, 0.42, -0.44, 0.48),
    station(0.35, 0.40, -0.44, 0.48),
    station(2.10, 0.27, -0.30, 0.36),
    station(HINGE_Z, 0.035, -0.04, 0.22),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? COWL : undersideEdge(edge) ? LINEN : PC10));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Gently rounded dorsal decking / headrest fairing behind the forward cockpit.
  const deckStation = (z: number, h: number): LoftStation => {
    const w = 0.62 * fuselageHalfWidth(z) + 0.01;
    const y0 = fuselageTop(z) - 0.01;
    return {
      z,
      points: [
        [w, y0],
        [0.85 * w, y0 + 0.62 * h],
        [0.35 * w, y0 + h],
        [-0.35 * w, y0 + h],
        [-0.85 * w, y0 + 0.62 * h],
        [-w, y0],
      ],
    };
  };
  const decking = loft(
    [deckStation(-0.04, 0), deckStation(0.14, 0.14), deckStation(0.85, 0.11), deckStation(1.65, 0.05), deckStation(2.25, 0)],
    () => PC10,
  );
  exterior.add(new Mesh(decking, mat(0xffffff, { vertexColors: true })));

  // --- Forward cockpit opening, leather coaming, and small Triplex windscreen ---
  const top = fuselageTop(COCKPIT_Z);
  const hole = new Mesh(new CircleGeometry(0.31, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, COCKPIT_Z);
  const rim = new Mesh(new RingGeometry(0.31, 0.36, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, COCKPIT_Z);

  const screen = new Mesh(
    new BoxGeometry(0.30, 0.13, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, top + 0.075, COCKPIT_Z - 0.35);

  // --- Single synchronised .303 Vickers machine gun (mounted slightly to port on nose decking) ---
  const gunX = -0.10;
  add(exterior, new Mesh(new CylinderGeometry(0.038, 0.038, 0.86, 7).rotateX(Math.PI / 2), steel), gunX, 0.54, -1.18);
  add(exterior, new Mesh(new BoxGeometry(0.095, 0.115, 0.28), steel), gunX, 0.55, -0.72);
  add(exterior, new Mesh(new BoxGeometry(0.025, 0.045, 0.10), steel), gunX - 0.055, 0.58, -0.66);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(gunX, 0.54, -1.64);
  exterior.add(muzzle);

  // --- Circular rotary cowling, spinning 9-cylinder Le Rhône 9J, and two-blade propeller ---
  const cowlShell = new CylinderGeometry(0.47, 0.45, 0.30, 18, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowlShell, mat(COWL, { metalness: 0.4, roughness: 0.45, side: DoubleSide })), 0, NOSE_Y, -1.80);
  const cowlLip = new Mesh(new RingGeometry(0.28, 0.47, 18), cowlMat);
  cowlLip.rotation.y = Math.PI;
  add(exterior, cowlLip, 0, NOSE_Y, -1.95);
  add(exterior, new Mesh(new CircleGeometry(0.44, 16), mat(0x181818)), 0, NOSE_Y, -1.66).rotation.y = Math.PI;

  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.41, -1.78);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.02);
  propeller.userData.spin = 1;
  // Rotary cylinders spin with the propeller.
  const engine = new Group();
  engine.position.z = 0.20;
  engine.add(new Mesh(new CylinderGeometry(0.12, 0.12, 0.14, 9).rotateX(Math.PI / 2), steel));
  for (let i = 0; i < 9; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 9;
    add(arm, new Mesh(new CylinderGeometry(0.048, 0.048, 0.26, 6), steel), 0, 0.24, 0);
    engine.add(arm);
  }
  propeller.add(engine);
  add(propeller, new Mesh(new CylinderGeometry(0.085, 0.10, 0.14, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.03);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.16, 1.12, 0.044), wood);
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

  // --- Upper wing: DRAMATIC NEGATIVE STAGGER (leading edge at z = -0.26, trailing edge at z = +1.11) ---
  // Flat centre section (x = -0.45..+0.45) with a small forward scallop above the cockpit, plus dihedral outer halves.
  const CENTER_HW = 0.45;
  const upperCentreOutline: [number, number][] = [
    [-CENTER_HW, 0.26], [-0.24, 0.26], [-0.14, 0.16], [0.14, 0.16], [0.24, 0.26], [CENTER_HW, 0.26],
    [CENTER_HW, -1.11], [-CENTER_HW, -1.11],
  ];
  const upperCentre = new Group();
  upperCentre.position.set(0, UPPER_Y, 0);
  wingPanel(upperCentre, upperCentreOutline, WING_T, pc10, linen);
  exterior.add(upperCentre);

  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * CENTER_HW, UPPER_Y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = (HALF_SPAN - CENTER_HW) / Math.cos(DIHEDRAL);
    const outline: [number, number][] = [
      [0, 0.26], [s * (L - 0.16), 0.26], [s * L, 0.08], [s * L, -0.73],
      [s * (L - 1.56), -0.73], [s * (L - 1.56), -1.11], [0, -1.11],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, pc10, linen);
    half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 1.55, 0.38, s * (L - 0.78), 0, 0.73, pc10, linen));
    // Roundel sits cleanly on fixed upper panel ahead of aileron hinge (z = -0.26..+0.73).
    const r = rfcRoundel(0.45);
    r.rotation.x = -Math.PI / 2;
    add(half, r, s * (L - 0.90), WING_T / 2 + 0.004, 0.24);
    exterior.add(half);
  }

  // --- Lower wing: set FAR FORWARD (leading edge at z = -0.95, trailing edge at z = +0.42 -> -0.69 m stagger!) ---
  const LOWER_ROOT_X = 0.34;
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT_X, LOWER_Y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = (HALF_SPAN - LOWER_ROOT_X) / Math.cos(DIHEDRAL);
    const outline: [number, number][] = [
      [0, 0.95], [s * (L - 0.16), 0.95], [s * L, 0.77], [s * L, -0.04],
      [s * (L - 1.56), -0.04], [s * (L - 1.56), -0.42], [0, -0.42],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, pc10, linen);
    half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 1.55, 0.38, s * (L - 0.78), 0, 0.04, pc10, linen));
    // Underside roundel sits cleanly ahead of lower aileron hinge (z = -0.95..+0.04).
    const u = rfcRoundel(0.45);
    u.rotation.x = Math.PI / 2;
    add(half, u, s * (L - 0.90), UNDER_Y, -0.45);
    exterior.add(half);
  }

  // --- Single-bay struts RAKED BACKWARD to match the dramatic negative stagger + bracing wires ---
  const lowerTopY = (x: number) => LOWER_Y + (Math.abs(x) - LOWER_ROOT_X) * Math.tan(DIHEDRAL) + WING_T / 2;
  const upperBotY = (x: number) => UPPER_Y + Math.max(0, Math.abs(x) - CENTER_HW) * Math.tan(DIHEDRAL) - WING_T / 2;
  const STRUT_X = 2.45;
  for (const s of [-1, 1]) {
    const sx = s * STRUT_X;
    const ly = lowerTopY(STRUT_X);
    const uy = upperBotY(STRUT_X);
    const uCentreY = UPPER_Y - WING_T / 2;

    // Cabane struts: steeply raked backward from upper fuselage longerons to upper wing centre section.
    exterior.add(bar(new Vector3(s * 0.32, 0.42, -0.68), new Vector3(s * CENTER_HW, uCentreY, -0.04), 0.023, steel));
    exterior.add(bar(new Vector3(s * 0.31, 0.42, 0.25), new Vector3(s * CENTER_HW, uCentreY, 0.84), 0.023, steel));
    // Diagonal cabane bracing strut (distinctive DH.5 N-brace silhouette).
    exterior.add(bar(new Vector3(s * 0.32, 0.42, -0.68), new Vector3(s * CENTER_HW, uCentreY, 0.84), 0.015, steel));

    // Single-bay interplane struts raked backward (-0.69 m stagger from lower to upper!).
    exterior.add(bar(new Vector3(sx, ly, -0.68), new Vector3(sx, uy, 0.01), 0.030, wood));
    exterior.add(bar(new Vector3(sx, ly, 0.14), new Vector3(sx, uy, 0.83), 0.030, wood));

    // Flying wires (lower root -> upper strut top) and landing wires (upper centre -> lower strut foot).
    for (const [zl, zu] of [[-0.68, 0.01], [0.14, 0.83]] as const) {
      exterior.add(bar(new Vector3(s * 0.40, lowerTopY(0.40), zl), new Vector3(sx, uy, zu), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * CENTER_HW, uCentreY, zu), new Vector3(sx, ly, zl), 0.007, wire, 3));
    }
    // Incidence X-wires between front and rear interplane struts.
    exterior.add(bar(new Vector3(sx, ly, -0.68), new Vector3(sx, uy, 0.83), 0.006, wire, 3));
    exterior.add(bar(new Vector3(sx, ly, 0.14), new Vector3(sx, uy, 0.01), 0.006, wire, 3));
  }

  // --- Under-wing 4 × 11 kg Cooper bombs on light ground-attack racks ---
  const bombBodyMat = mat(0x3a3e32, { metalness: 0.3, roughness: 0.55 });
  const brass = mat(0x9a7b42, { metalness: 0.6, roughness: 0.35 });
  for (const s of [-1, 1]) {
    for (const bx of [0.68, 0.96]) {
      const yWing = LOWER_Y + (bx - LOWER_ROOT_X) * Math.tan(DIHEDRAL) - WING_T / 2;
      const by = yWing - 0.11;
      const bz = -0.34;
      exterior.add(bar(new Vector3(s * bx, yWing, bz - 0.06), new Vector3(s * bx, by + 0.04, bz - 0.06), 0.01, steel, 4));
      exterior.add(bar(new Vector3(s * bx, yWing, bz + 0.06), new Vector3(s * bx, by + 0.04, bz + 0.06), 0.01, steel, 4));
      const bomb = new Mesh(new SphereGeometry(0.055, 8, 6), bombBodyMat);
      bomb.scale.set(1, 1, 2.8);
      add(exterior, bomb, s * bx, by, bz);
      add(exterior, new Mesh(new BoxGeometry(0.09, 0.09, 0.06), brass), s * bx, by, bz + 0.15);
    }
  }

  // --- Tail: classic Airco swept tailplane, curved fin & broad rounded RFC tricolour rudder ---
  const tail = new Group();
  tail.position.set(0, 0.20, 0);
  const tailplane: [number, number][] = [
    [-0.22, -3.22], [0.22, -3.22], [1.28, -3.55], [1.38, -3.82],
    [1.38, -4.00], [-1.38, -4.00], [-1.38, -3.82], [-1.28, -3.55],
  ];
  tail.add(new Mesh(slab(tailplane, 0.046), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.027, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.32, 0.44, s * 0.72, 0, 4.00, pc10, linen, 0.04));
  exterior.add(tail);

  // Classic Airco curved triangular fin.
  const fin: [number, number][] = [
    [-HINGE_Z, 0.20], [-3.24, 0.22], [-3.46, 0.48], [-3.74, 0.74], [-HINGE_Z, 0.86],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.046), pc10));

  // Rounded Airco rudder extending aft by 0.63 m to z = 4.65 -> total length 6.71 m!
  const RUDDER_DEPTH = 0.63;
  const rudderOutline: [number, number][] = [
    [0, -0.04], [0.32, -0.04], [0.55, 0.14], [0.63, 0.46], [0.57, 0.78], [0.36, 0.98], [0.12, 1.02], [0, 0.96],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RAF_RED, WHITE, RAF_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.042), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage side roundels seated flush on the flat tapering rear side panels (hw at z=2.25 ≈ 0.251).
  for (const s of [-1, 1]) {
    const r = rfcRoundel(0.21);
    r.rotation.y = Math.atan2(s, 0.122);
    add(exterior, r, s * 0.255, 0.035, 2.25);
  }

  // --- Undercarriage: wheel bottom y = -1.14 - 0.34 = -1.48 (exact match to spec.gear.mainWheel) ---
  const AXLE = new Vector3(0, -1.14, -0.78);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.30, -0.39, -1.24), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.028, wood));
    exterior.add(bar(new Vector3(s * 0.30, -0.42, -0.32), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.028, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.76, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.11, 14).rotateZ(Math.PI / 2), linen), s * 0.76, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.79, AXLE.y, AXLE.z), new Vector3(0.79, AXLE.y, AXLE.z), 0.028, steel));
  // Cross-bracing wires between front undercarriage legs.
  exterior.add(bar(new Vector3(-0.30, -0.39, -1.24), new Vector3(0.62, AXLE.y, AXLE.z), 0.006, wire, 3));
  exterior.add(bar(new Vector3(0.30, -0.39, -1.24), new Vector3(-0.62, AXLE.y, AXLE.z), 0.006, wire, 3));

  // Tail skid: tip at (0, -0.53, 3.98) matches spec.gear.tail [0, -0.54, 3.98].
  exterior.add(bar(new Vector3(0, -0.10, 3.55), new Vector3(0, -0.53, 3.98), 0.023, wood));
  exterior.add(bar(new Vector3(0, -0.05, 3.94), new Vector3(0, -0.36, 3.80), 0.015, steel));

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.40, 0.32);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (all 7 core zones; stackedWingHit for biplane wings) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.94, 0.94, 0.78, 0, NOSE_Y, -1.62);
  hit('pilot', 0.52, 0.84, 0.62, 0, 0.48, COCKPIT_Z);
  hit('fuel', 0.68, 0.54, 0.58, 0, 0.05, 0.25);
  add(root, stackedWingHit('hit_wing_L', 2, 3.46, 1.56, 1.85, hitMat), -2.16, 0.34, 0.08);
  add(root, stackedWingHit('hit_wing_R', 2, 3.46, 1.56, 1.85, hitMat), 2.16, 0.34, 0.08);
  hit('tail', 2.8, 1.25, 1.35, 0, 0.42, 4.08);
  hit('fuselage', 0.86, 0.94, 4.7, 0, 0.04, 1.30);

  root.add(exterior, cockpit, eye);
  return root;
}

function fuselageTop(z: number): number {
  if (z < -0.85) return 0.44 + (0.04 * (z + 1.68)) / 0.83;
  if (z < 0.35) return 0.48;
  if (z < 2.10) return 0.48 - (0.12 * (z - 0.35)) / 1.75;
  return 0.36 - (0.14 * (z - 2.10)) / (HINGE_Z - 2.10);
}

function fuselageHalfWidth(z: number): number {
  if (z < -0.85) return 0.40 + (0.02 * (z + 1.68)) / 0.83;
  if (z < 0.35) return 0.42 - (0.02 * (z + 0.85)) / 1.20;
  if (z < 2.10) return 0.40 - (0.13 * (z - 0.35)) / 1.75;
  return 0.27 - (0.235 * (z - 2.10)) / (HINGE_Z - 2.10);
}

/** British RFC roundel: blue outside, white, red centre. Faces +Z. */
function rfcRoundel(radius: number): Group {
  return roundel([
    [radius, RAF_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RAF_RED],
  ]);
}
