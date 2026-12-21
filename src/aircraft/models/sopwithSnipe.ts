import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Sopwith 7F.1 Snipe (1918), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.47 m (±4.735 m, two-bay biplane with distinct positive stagger),
 * length 6.02 m, chord 1.48 m, chunky rounded fuselage with high turtle-deck fairing behind
 * the cockpit, massive 230 hp Bentley BR2 rotary cowling, twin synchronised .303 Vickers guns,
 * iconic horn-balanced rounded Sopwith rudder, and RAF roundels + fin flash.
 */

const PC10 = 0x4c4a33; // late-war darker RAF PC10 olive-brown
const LINEN = 0xd6caa8; // clear-doped linen underside
const COWL = 0x909599; // brushed aluminium BR2 rotary cowling & forward panels
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const RAF_BLUE = 0x1a3578;
const RAF_RED = 0xa82226;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.38;
/** Pilot eye position: seated cleanly inside the high-decked cockpit under the upper wing cutout. */
const EYE = new Vector3(0, 0.83, 0.34);

const UPPER_Y = 1.14;
const LOWER_Y = -0.44;
const WING_T = 0.068;
const UNDER_Y = -WING_T / 2 - 0.008;
const DIHEDRAL = (2.5 * Math.PI) / 180;
const CENTRE_HALF = 0.48;
const NOSE_Y = 0.04;

export function createSopwithSnipe(): Group {
  const root = new Group();
  root.name = 'sopwith-snipe';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x363226 });
  const cowlMat = mat(COWL, { metalness: 0.52, roughness: 0.38 });
  const cowlDouble = mat(COWL, { metalness: 0.52, roughness: 0.38, side: DoubleSide });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Fuselage: chunky, full-bodied late-war Sopwith fuselage with stringered rounded profile ---
  const fuselage: LoftStation[] = [
    station(-1.50, 0.44, -0.44, 0.49),
    station(-0.40, 0.46, -0.46, 0.51),
    station(0.85, 0.44, -0.45, 0.50),
    station(2.05, 0.34, -0.34, 0.40),
    station(HINGE_Z, 0.04, -0.06, 0.20),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? COWL : undersideEdge(edge) ? LINEN : PC10));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Signature high rounded turtle-deck fairing rising behind the cockpit and flowing cleanly to the fin.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.70 * fuselageHalfWidth(z) + 0.01;
    const y0 = fuselageTop(z) - 0.015;
    return {
      z,
      points: [
        [w, y0],
        [0.88 * w, y0 + 0.58 * h],
        [0.42 * w, y0 + h],
        [-0.42 * w, y0 + h],
        [-0.88 * w, y0 + 0.58 * h],
        [-w, y0],
      ],
    };
  };
  const decking = loft(
    [deck(0.77, 0), deck(0.94, 0.21), deck(1.40, 0.19), deck(2.08, 0.12), deck(2.85, 0)],
    () => PC10,
  );
  exterior.add(new Mesh(decking, mat(0xffffff, { vertexColors: true })));

  // Open cockpit: dark interior opening, leather coaming rim, and small angled windscreen.
  const cockpitZ = EYE.z + 0.10;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.30, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.30, 0.35, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, cockpitZ);

  const screen = new Mesh(
    new BoxGeometry(0.32, 0.13, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, top + 0.075, cockpitZ - 0.35);

  // --- Twin synchronised .303 Vickers machine guns tucked into the upper forward decking ---
  for (const [i, x] of [[1, -0.13], [2, 0.13]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.042, 0.042, 1.32, 7).rotateX(Math.PI / 2), steel), x, 0.56, -0.86);
    add(exterior, new Mesh(new BoxGeometry(0.10, 0.12, 0.30), steel), x, 0.57, -0.06);
    add(exterior, new Mesh(new BoxGeometry(0.028, 0.045, 0.11), steel), x + Math.sign(x) * 0.06, 0.60, 0.01);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.56, -1.54);
    exterior.add(muzzle);
  }

  // --- Massive 230 hp Bentley BR2 rotary cowling, spinning 9-cylinder engine, and propeller ---
  const cowlShell = new CylinderGeometry(0.53, 0.51, 0.46, 20, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowlShell, cowlDouble), 0, NOSE_Y, -1.71);
  const cowlLip = new Mesh(new RingGeometry(0.31, 0.53, 20), cowlMat);
  cowlLip.rotation.y = Math.PI;
  add(exterior, cowlLip, 0, NOSE_Y, -1.94);
  add(exterior, new Mesh(new CircleGeometry(0.50, 20), mat(0x161616)), 0, NOSE_Y, -1.50).rotation.y = Math.PI;

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.00);
  // Bentley BR2 9-cylinder rotary engine spins with the propeller.
  const engine = new Group();
  engine.position.z = 0.27;
  engine.add(new Mesh(new CylinderGeometry(0.14, 0.14, 0.17, 9).rotateX(Math.PI / 2), steel));
  for (let i = 0; i < 9; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 9;
    add(arm, new Mesh(new CylinderGeometry(0.062, 0.062, 0.30, 6), steel), 0, 0.29, 0);
    engine.add(arm);
  }
  propeller.add(engine);
  add(propeller, new Mesh(new CylinderGeometry(0.09, 0.11, 0.12, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.18, 1.18, 0.048), wood);
    blade.position.y = sign * 0.69;
    blade.rotation.y = 0.27 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.28, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // Rotary exhaust vent under bottom of cowling.
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.49, -1.66);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  // --- Upper wing: 9.47 m span (±4.735 m), flat centre section with cutout + 2.5° dihedral outer panels ---
  const upperCentre = new Group();
  upperCentre.position.y = UPPER_Y;
  const centreOutline: [number, number][] = [
    [-CENTRE_HALF - 0.01, 0.92], [CENTRE_HALF + 0.01, 0.92],
    [CENTRE_HALF + 0.01, -0.56], [0.34, -0.56],
    [0.24, -0.18], [-0.24, -0.18],
    [-0.34, -0.56], [-CENTRE_HALF - 0.01, -0.56],
  ];
  wingPanel(upperCentre, centreOutline, WING_T, pc10, linen);
  exterior.add(upperCentre);

  const upperOuterSpan = (4.735 - CENTRE_HALF) / Math.cos(DIHEDRAL);
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * CENTRE_HALF, UPPER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = upperOuterSpan;
    const outline: [number, number][] = [
      [0, 0.92], [s * (L - 0.16), 0.92], [s * L, 0.74], [s * L, -0.18],
      [s * (L - 1.98), -0.18], [s * (L - 1.98), -0.56], [0, -0.56],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 1.94, 0.38, s * (L - 0.99), 0, 0.18, pc10, linen, 0.048));
    const r = rafRoundel(0.56);
    r.rotation.x = -Math.PI / 2;
    add(panel, r, s * (L - 1.05), WING_T / 2 + 0.004, -0.20);
    exterior.add(panel);
  }

  // --- Lower wing: equal 9.47 m span, distinct 0.44 m positive stagger aft, 2.5° dihedral ---
  const lowerRootX = 0.44;
  const lowerOuterSpan = (4.735 - lowerRootX) / Math.cos(DIHEDRAL);
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * lowerRootX, LOWER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = lowerOuterSpan;
    const outline: [number, number][] = [
      [0, 0.48], [s * (L - 0.16), 0.48], [s * L, 0.30], [s * L, -0.62],
      [s * (L - 1.98), -0.62], [s * (L - 1.98), -1.00], [0, -1.00],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 1.94, 0.38, s * (L - 0.99), 0, 0.62, pc10, linen, 0.048));
    const u = rafRoundel(0.54);
    u.rotation.x = Math.PI / 2;
    add(panel, u, s * (L - 1.05), UNDER_Y, 0.24);
    exterior.add(panel);
  }

  // --- Two-bay interplane struts (slanted forward with positive stagger), cabane struts & wire bracing ---
  const upperYAt = (x: number) => UPPER_Y + Math.max(0, Math.abs(x) - CENTRE_HALF) * Math.tan(DIHEDRAL) - WING_T / 2;
  const lowerYAt = (x: number) => LOWER_Y + Math.max(0, Math.abs(x) - lowerRootX) * Math.tan(DIHEDRAL) + WING_T / 2;
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  for (const s of [-1, 1]) {
    // Cabane struts from upper longerons to centre-section spars.
    exterior.add(bar(new Vector3(s * 0.40, 0.49, -0.74), new Vector3(s * 0.46, UPPER_Y - WING_T / 2, -0.64), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.41, 0.49, 0.02), new Vector3(s * 0.46, UPPER_Y - WING_T / 2, 0.12), 0.024, steel));
    // Two bays of wooden interplane struts per side at x = ±1.88 m and x = ±3.62 m.
    for (const bx of [1.88, 3.62]) {
      const sx = s * bx;
      const ly = lowerYAt(sx);
      const uy = upperYAt(sx);
      exterior.add(bar(new Vector3(sx, ly, -0.22), new Vector3(sx, uy, -0.66), 0.030, wood));
      exterior.add(bar(new Vector3(sx, ly, 0.52), new Vector3(sx, uy, 0.08), 0.030, wood));
    }
    // Cross-bracing flying & landing wires in both inner and outer bays.
    for (const [x0, x1] of [[0.46, 1.88], [1.88, 3.62]]) {
      const l0 = x0 < 0.5 ? LOWER_Y + 0.02 : lowerYAt(x0);
      const u0 = x0 < 0.5 ? UPPER_Y - 0.02 : upperYAt(x0);
      const l1 = lowerYAt(x1);
      const u1 = upperYAt(x1);
      exterior.add(bar(new Vector3(s * x0, l0, -0.22), new Vector3(s * x1, u1, -0.66), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * x0, u0, -0.66), new Vector3(s * x1, l1, -0.22), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * x0, l0, 0.52), new Vector3(s * x1, u1, 0.08), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * x0, u0, 0.08), new Vector3(s * x1, l1, 0.52), 0.007, wire, 3));
    }
  }

  // --- Tail: broad Sopwith tailplane, compact fin, and iconic horn-balanced rounded Snipe rudder ---
  const tail = new Group();
  tail.position.set(0, 0.18, 0);
  const tailplane: [number, number][] = [
    [-0.22, -2.66], [0.22, -2.66], [1.38, -3.02], [1.50, -3.20],
    [1.50, -3.34], [-1.50, -3.34], [-1.50, -3.20], [-1.38, -3.02],
  ];
  tail.add(new Mesh(slab(tailplane, 0.048), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.028, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.42, 0.44, s * 0.77, 0, 3.34, pc10, linen, 0.040));
  exterior.add(tail);

  // Compact vertical fin stopping cleanly below the rudder's aerodynamic horn balance.
  const fin: [number, number][] = [[-HINGE_Z, 0.18], [-2.72, 0.19], [-2.96, 0.46], [-3.22, 0.70], [-HINGE_Z, 0.74]];
  exterior.add(new Mesh(sideSlab(fin, 0.048), pc10));

  // Horn-balanced rounded Sopwith rudder: convex main body sliced into RAF red-white-blue stripes,
  // plus forward aerodynamic horn balance lobe continuing the red leading stripe above the fin.
  const RUDDER_DEPTH = 0.58; // HINGE_Z (3.38) + 0.58 = 3.96 -> total length 3.96 - (-2.06) = 6.02 m
  const rudderBody: [number, number][] = [
    [0, -0.06], [0.34, -0.04], [0.53, 0.16], [0.58, 0.48],
    [0.52, 0.80], [0.34, 0.99], [0.10, 1.04], [0, 1.04],
  ];
  const rudderHorn: [number, number][] = [
    [-0.18, 0.82], [-0.12, 0.76], [0.005, 0.76], [0.005, 1.04], [-0.08, 1.03], [-0.16, 0.94],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RAF_RED, WHITE, RAF_BLUE].forEach((color, i) => {
    const band = clipX(rudderBody, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.044), mat(color)));
  });
  rudder.add(new Mesh(sideSlab(rudderHorn.map(([a, u]) => [-a, u]), 0.044), mat(RAF_RED)));
  exterior.add(rudder);

  // Fuselage roundels seated flush on the tapering rear sides (hw at z=1.90 ≈ 0.3525).
  for (const s of [-1, 1]) {
    const r = rafRoundel(0.28);
    r.rotation.y = Math.atan2(s, 0.083);
    add(exterior, r, s * 0.357, 0.02, 1.90);
  }

  // --- Undercarriage: matches spec gear.mainWheel [0.82, -1.52, -0.64] ---
  const AXLE = new Vector3(0, -1.16, -0.64);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.36, -0.45, -1.04), new Vector3(s * 0.66, AXLE.y, AXLE.z), 0.028, wood));
    exterior.add(bar(new Vector3(s * 0.36, -0.45, -0.18), new Vector3(s * 0.66, AXLE.y, AXLE.z), 0.028, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.36, 0.36, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.82, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.27, 0.27, 0.11, 14).rotateZ(Math.PI / 2), pc10), s * 0.82, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.85, AXLE.y, AXLE.z), new Vector3(0.85, AXLE.y, AXLE.z), 0.032, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.56, 3.32].
  exterior.add(bar(new Vector3(0, -0.11, 2.86), new Vector3(0, -0.54, 3.30), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.06, 3.26), new Vector3(0, -0.39, 3.16), 0.015, steel));

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x463626));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.44, 0.39);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (7 core zones) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 1.06, 1.06, 0.70, 0, NOSE_Y, -1.68);
  hit('pilot', 0.54, 0.82, 0.62, 0, 0.60, cockpitZ);
  hit('fuel', 0.70, 0.55, 0.56, 0, 0.05, -0.45);
  add(root, stackedWingHit('hit_wing_L', 2, 4.30, 1.70, 1.85, hitMat), -2.58, 0.38, 0.04);
  add(root, stackedWingHit('hit_wing_R', 2, 4.30, 1.70, 1.85, hitMat), 2.58, 0.38, 0.04);
  hit('tail', 3.05, 1.25, 1.35, 0, 0.40, 3.40);
  hit('fuselage', 0.92, 0.98, 4.20, 0, 0.03, 1.15);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < -0.40) return 0.49 + (0.02 * (z + 1.50)) / 1.10;
  if (z < 0.85) return 0.51 - (0.01 * (z + 0.40)) / 1.25;
  if (z < 2.05) return 0.50 - (0.10 * (z - 0.85)) / 1.20;
  return 0.40 - (0.20 * (z - 2.05)) / (HINGE_Z - 2.05);
}

/** Half-width of the fuselage at z, following the loft stations above. */
function fuselageHalfWidth(z: number): number {
  if (z < -0.40) return 0.44 + (0.02 * (z + 1.50)) / 1.10;
  if (z < 0.85) return 0.46 - (0.02 * (z + 0.40)) / 1.25;
  if (z < 2.05) return 0.44 - (0.10 * (z - 0.85)) / 1.20;
  return 0.34 - (0.30 * (z - 2.05)) / (HINGE_Z - 2.05);
}

/** Royal Air Force roundel: blue outside, white, red centre. Faces +Z. */
function rafRoundel(radius: number): Group {
  return roundel([
    [radius, RAF_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RAF_RED],
  ]);
}
