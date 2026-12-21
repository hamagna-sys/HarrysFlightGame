import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Sopwith Pup (1916), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.08 m (±4.04 m, equal-span single-bay biplane), length 5.89 m,
 * chord 1.56 m, positive wing stagger 0.44 m, 3° dihedral on outer wing panels,
 * rounded spun-aluminium Le Rhône rotary cowling, single centred .303 Vickers gun,
 * squared-off Sopwith wings with centre-section cutout, and RFC roundels + fin flash.
 */

const PC10 = 0x585339; // classic RFC PC10 khaki-olive dope
const LINEN = 0xdcceaa; // clear-doped linen underside
const COWL = 0x9fa3a6; // spun aluminium / metal nose panels & cowling
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const RFC_BLUE = 0x1e3880;
const RFC_RED = 0xae2428;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.36;
/** Pilot eye position: seated cleanly inside the open cockpit under the upper wing cutout. */
const EYE = new Vector3(0, 0.78, 0.42);

const UPPER_Y = 1.14;
const LOWER_Y = -0.40;
const WING_T = 0.064;
const UNDER_Y = -WING_T / 2 - 0.008;
const DIHEDRAL = (3 * Math.PI) / 180;
const CENTRE_HALF = 0.44;
const NOSE_Y = 0.04;

export function createSopwithPup(): Group {
  const root = new Group();
  root.name = 'sopwith-pup';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x383428 });
  const cowlMat = mat(COWL, { metalness: 0.5, roughness: 0.4 });
  const cowlDouble = mat(COWL, { metalness: 0.5, roughness: 0.4, side: DoubleSide });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Fuselage: sleek Sopwith box section, metal panels forward, PC10 & linen aft ---
  const fuselage: LoftStation[] = [
    station(-1.48, 0.37, -0.37, 0.43),
    station(-0.35, 0.40, -0.42, 0.45),
    station(0.85, 0.39, -0.42, 0.45),
    station(1.95, 0.30, -0.32, 0.38),
    station(HINGE_Z, 0.035, -0.05, 0.18),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? COWL : undersideEdge(edge) ? LINEN : PC10));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Low rounded aft decking fairing behind the cockpit, fading into the rear fuselage.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.62 * fuselageHalfWidth(z) + 0.008;
    const y0 = fuselageTop(z) - 0.01;
    return {
      z,
      points: [
        [w, y0],
        [0.86 * w, y0 + 0.6 * h],
        [0.36 * w, y0 + h],
        [-0.36 * w, y0 + h],
        [-0.86 * w, y0 + 0.6 * h],
        [-w, y0],
      ],
    };
  };
  const decking = loft([deck(0.76, 0), deck(0.90, 0.11), deck(1.45, 0.07), deck(2.05, 0)], () => PC10);
  exterior.add(new Mesh(decking, mat(0xffffff, { vertexColors: true })));

  // Open cockpit: dark interior hole, stitched leather coaming rim, and small windscreen.
  const cockpitZ = EYE.z + 0.10;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.29, 0.34, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, cockpitZ);

  const screen = new Mesh(
    new BoxGeometry(0.28, 0.13, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, top + 0.075, cockpitZ - 0.34);

  // --- Single synchronised .303 Vickers machine gun centred on top of the forward cowling ---
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 1.36, 7).rotateX(Math.PI / 2), steel), 0, 0.50, -0.82);
  add(exterior, new Mesh(new BoxGeometry(0.10, 0.11, 0.28), steel), 0, 0.50, 0.02);
  add(exterior, new Mesh(new BoxGeometry(0.025, 0.04, 0.10), steel), 0.065, 0.53, 0.08); // cocking handle
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(0, 0.50, -1.52);
  exterior.add(muzzle);

  // --- Rounded metal Le Rhône rotary cowling, spinning 9-cylinder engine, and two-blade propeller ---
  const cowlShell = new CylinderGeometry(0.45, 0.44, 0.44, 18, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowlShell, cowlDouble), 0, NOSE_Y, -1.68);
  const cowlLip = new Mesh(new RingGeometry(0.26, 0.45, 18), cowlMat);
  cowlLip.rotation.y = Math.PI;
  add(exterior, cowlLip, 0, NOSE_Y, -1.90);
  add(exterior, new Mesh(new CircleGeometry(0.43, 18), mat(0x181818)), 0, NOSE_Y, -1.48).rotation.y = Math.PI;

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.96);
  // Le Rhône 9C rotary cylinders spin with the propeller.
  const engine = new Group();
  engine.position.z = 0.25;
  engine.add(new Mesh(new CylinderGeometry(0.11, 0.11, 0.14, 9).rotateX(Math.PI / 2), steel));
  for (let i = 0; i < 9; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 9;
    add(arm, new Mesh(new CylinderGeometry(0.048, 0.048, 0.25, 6), steel), 0, 0.23, 0);
    engine.add(arm);
  }
  propeller.add(engine);
  add(propeller, new Mesh(new CylinderGeometry(0.08, 0.095, 0.12, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.16, 1.12, 0.042), wood);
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

  // Rotary castor-oil exhaust exits under the lower cowling cutaway.
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.41, -1.62);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  // --- Upper wing: 8.08 m span (±4.04 m), flat centre section with cutout + 3° dihedral outer panels ---
  const upperCentre = new Group();
  upperCentre.position.y = UPPER_Y;
  const centreOutline: [number, number][] = [
    [-CENTRE_HALF - 0.01, 0.90], [CENTRE_HALF + 0.01, 0.90],
    [CENTRE_HALF + 0.01, -0.66], [0.32, -0.66],
    [0.24, -0.26], [-0.24, -0.26],
    [-0.32, -0.66], [-CENTRE_HALF - 0.01, -0.66],
  ];
  wingPanel(upperCentre, centreOutline, WING_T, pc10, linen);
  exterior.add(upperCentre);

  const upperOuterSpan = (4.04 - CENTRE_HALF) / Math.cos(DIHEDRAL);
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * CENTRE_HALF, UPPER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = upperOuterSpan;
    const outline: [number, number][] = [
      [0, 0.90], [s * (L - 0.14), 0.90], [s * L, 0.72], [s * L, -0.26],
      [s * (L - 1.78), -0.26], [s * (L - 1.78), -0.66], [0, -0.66],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 1.74, 0.40, s * (L - 0.90), 0, 0.26, pc10, linen, 0.045));
    const r = rfcRoundel(0.56);
    r.rotation.x = -Math.PI / 2;
    add(panel, r, s * (L - 0.95), WING_T / 2 + 0.004, -0.14);
    exterior.add(panel);
  }

  // --- Lower wing: equal 8.08 m span, 0.44 m positive stagger aft, 3° dihedral ---
  const lowerRootX = 0.40;
  const lowerOuterSpan = (4.04 - lowerRootX) / Math.cos(DIHEDRAL);
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * lowerRootX, LOWER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = lowerOuterSpan;
    const outline: [number, number][] = [
      [0, 0.46], [s * (L - 0.14), 0.46], [s * L, 0.28], [s * L, -0.70],
      [s * (L - 1.78), -0.70], [s * (L - 1.78), -1.10], [0, -1.10],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 1.74, 0.40, s * (L - 0.90), 0, 0.70, pc10, linen, 0.045));
    const u = rfcRoundel(0.54);
    u.rotation.x = Math.PI / 2;
    add(panel, u, s * (L - 0.95), UNDER_Y, 0.30);
    exterior.add(panel);
  }

  // --- Single-bay parallel wooden interplane struts, splayed cabane struts & wire bracing ---
  const upperYAt = (x: number) => UPPER_Y + Math.max(0, Math.abs(x) - CENTRE_HALF) * Math.tan(DIHEDRAL) - WING_T / 2;
  const lowerYAt = (x: number) => LOWER_Y + Math.max(0, Math.abs(x) - lowerRootX) * Math.tan(DIHEDRAL) + WING_T / 2;
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  for (const s of [-1, 1]) {
    // Cabane struts from upper longerons to upper centre-section spars.
    exterior.add(bar(new Vector3(s * 0.36, 0.44, -0.70), new Vector3(s * 0.42, UPPER_Y - WING_T / 2, -0.60), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.37, 0.44, 0.06), new Vector3(s * 0.42, UPPER_Y - WING_T / 2, 0.16), 0.022, steel));
    // Single-bay parallel interplane struts at x = ±2.58 m (slanted forward with positive stagger).
    const sx = s * 2.58;
    const ly = lowerYAt(sx);
    const uy = upperYAt(sx);
    exterior.add(bar(new Vector3(sx, ly, -0.18), new Vector3(sx, uy, -0.62), 0.028, wood));
    exterior.add(bar(new Vector3(sx, ly, 0.58), new Vector3(sx, uy, 0.14), 0.028, wood));
    // Flying and landing wires in front & rear planes.
    for (const [zl, zu] of [[-0.18, -0.62], [0.58, 0.14]]) {
      exterior.add(bar(new Vector3(s * 0.42, LOWER_Y + 0.02, zl), new Vector3(sx, uy, zu), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * 0.42, UPPER_Y - 0.02, zu), new Vector3(sx, ly, zl), 0.007, wire, 3));
    }
  }

  // --- Tail: classic swept Sopwith tailplane, rounded fin, and RFC striped rudder ---
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.20, -2.66], [0.20, -2.66], [1.28, -3.02], [1.38, -3.18],
    [1.38, -3.32], [-1.38, -3.32], [-1.38, -3.18], [-1.28, -3.02],
  ];
  tail.add(new Mesh(slab(tailplane, 0.045), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.026, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.30, 0.44, s * 0.71, 0, 3.32, pc10, linen, 0.038));
  exterior.add(tail);

  const fin: [number, number][] = [[-HINGE_Z, 0.16], [-2.68, 0.17], [-2.88, 0.42], [-3.12, 0.68], [-HINGE_Z, 0.76]];
  exterior.add(new Mesh(sideSlab(fin, 0.045), pc10));

  const RUDDER_DEPTH = 0.51; // HINGE_Z (3.36) + 0.51 = 3.87 -> total length 3.87 - (-2.02) = 5.89 m
  const rudderOutline: [number, number][] = [
    [0, -0.06], [0.28, -0.05], [0.46, 0.12], [0.51, 0.42], [0.46, 0.70], [0.28, 0.88], [0, 0.87],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RFC_RED, WHITE, RFC_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.040), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage roundels seated flush on the tapering rear sides (hw at z=1.80 ≈ 0.312).
  for (const s of [-1, 1]) {
    const r = rfcRoundel(0.25);
    r.rotation.y = Math.atan2(s, 0.082);
    add(exterior, r, s * 0.316, 0.02, 1.80);
  }

  // --- Undercarriage: matches spec gear.mainWheel [0.74, -1.44, -0.58] ---
  const AXLE = new Vector3(0, -1.11, -0.58);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.32, -0.41, -0.96), new Vector3(s * 0.60, AXLE.y, AXLE.z), 0.024, wood));
    exterior.add(bar(new Vector3(s * 0.32, -0.41, -0.14), new Vector3(s * 0.60, AXLE.y, AXLE.z), 0.024, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.33, 0.33, 0.09, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.74, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.10, 14).rotateZ(Math.PI / 2), linen), s * 0.74, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.77, AXLE.y, AXLE.z), new Vector3(0.77, AXLE.y, AXLE.z), 0.028, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.54, 3.30].
  exterior.add(bar(new Vector3(0, -0.10, 2.86), new Vector3(0, -0.52, 3.28), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.05, 3.24), new Vector3(0, -0.37, 3.14), 0.014, steel));

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.39, 0.35);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (7 core zones) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.92, 0.92, 0.65, 0, NOSE_Y, -1.65);
  hit('pilot', 0.50, 0.80, 0.60, 0, 0.56, cockpitZ);
  hit('fuel', 0.64, 0.50, 0.52, 0, 0.05, -0.45);
  add(root, stackedWingHit('hit_wing_L', 2, 3.65, 1.65, 1.80, hitMat), -2.22, 0.42, 0.05);
  add(root, stackedWingHit('hit_wing_R', 2, 3.65, 1.65, 1.80, hitMat), 2.22, 0.42, 0.05);
  hit('tail', 2.80, 1.15, 1.25, 0, 0.36, 3.36);
  hit('fuselage', 0.80, 0.88, 4.10, 0, 0.02, 1.15);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 0.85) return 0.45;
  if (z < 1.95) return 0.45 - (0.07 * (z - 0.85)) / 1.10;
  return 0.38 - (0.20 * (z - 1.95)) / (HINGE_Z - 1.95);
}

/** Half-width of the fuselage at z, following the loft stations above. */
function fuselageHalfWidth(z: number): number {
  if (z < 0.85) return 0.40 - (0.01 * (z + 0.35)) / 1.20;
  if (z < 1.95) return 0.39 - (0.09 * (z - 0.85)) / 1.10;
  return 0.30 - (0.265 * (z - 1.95)) / (HINGE_Z - 1.95);
}

/** Royal Flying Corps roundel: blue outside, white, red centre. Faces +Z. */
function rfcRoundel(radius: number): Group {
  return roundel([
    [radius, RFC_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RFC_RED],
  ]);
}
