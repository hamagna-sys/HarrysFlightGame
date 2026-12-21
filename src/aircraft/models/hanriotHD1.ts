import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Hanriot HD.1 (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.70 m (upper ±4.35 m with noticeable 3.8° dihedral) /
 * 7.40 m (flat lower wing ±3.70 m), length 5.85 m, round spun-aluminium Le Rhône 9J
 * rotary cowling, sleek metal forward fuselage panels, signature outward-splayed W-shaped
 * steel cabane struts, single offset synchronised .303 Vickers gun on port decking,
 * and compact rounded balanced rudder.
 *
 * Paint: classic Belgian Aviation Militaire silver-grey doped fabric with brushed aluminium
 * nose cowling, sleek dark-blue fuselage trim stripe, Belgian black-yellow-red roundels and
 * rudder stripes.
 */

const SILVER = 0xcfd4d9; // classic Hanriot aluminium-doped silver-grey fabric
const SILVER_UNDER = 0xbbc2c9; // shaded silver-grey underside
const COWL = 0xa6acb2; // brushed aluminium nose cowling & forward side panels
const TRIM = 0x263b5e; // subtle squadron nose/fuselage trim band
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const BE_BLACK = 0x1a1a1d; // Belgian roundel centre & rudder leading stripe
const BE_YELLOW = 0xe5b822; // Belgian heraldic yellow ring & middle stripe
const BE_RED = 0xbc2525; // Belgian red outer ring & trailing stripe

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.44;
/** Pilot eye position: seated cleanly in the open cockpit behind the upper wing cutout. */
const EYE = new Vector3(0, 0.76, 0.62);

const UPPER_Y = 0.94;
const LOWER_Y = -0.38;
const WING_T = 0.062;
const UPPER_DIHEDRAL = (3.8 * Math.PI) / 180; // iconic pronounced upper-wing dihedral
const LOWER_ROOT_X = 0.37;
const LOWER_SPAN = 3.33; // 0.37 + 3.33 = 3.70 m -> 7.40 m flat lower wing
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

export function createHanriotHD1(): Group {
  const root = new Group();
  root.name = 'hanriot-hd1';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const silver = mat(SILVER, { metalness: 0.18, roughness: 0.52 });
  const silverUnder = mat(SILVER_UNDER, { emissive: 0x292d32, roughness: 0.62 });
  const cowlMat = mat(COWL, { metalness: 0.58, roughness: 0.34 });
  const cowlDouble = mat(COWL, { metalness: 0.58, roughness: 0.34, side: DoubleSide });
  const trimMat = mat(TRIM, { roughness: 0.55 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.48, roughness: 0.45 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Fuselage: sleek metal forward panels blending cleanly into silver-grey doped fabric ---
  const fuselage: LoftStation[] = [
    station(-1.46, 0.37, -0.35, 0.42),
    station(-0.45, 0.40, -0.40, 0.44),
    station(0.65, 0.39, -0.40, 0.43),
    station(1.75, 0.28, -0.30, 0.35),
    station(HINGE_Z, 0.035, -0.05, 0.14),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) =>
    segment === 0 ? COWL : undersideEdge(edge) ? SILVER_UNDER : SILVER,
  );
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Sleek metal forward cheek panels & bold squadron trim stripe just behind the cowling.
  for (const s of [-1, 1]) {
    add(exterior, new Mesh(new BoxGeometry(0.025, 0.34, 0.88), cowlMat), s * 0.392, 0.04, -0.92);
    // Thin crisp squadron stripe running aft from the cowling join.
    add(exterior, new Mesh(new BoxGeometry(0.016, 0.10, 0.95), trimMat), s * 0.398, 0.04, 0.08);
  }

  // Low streamlined decking fairing behind the cockpit, smoothly tapering into the rear spine.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.15 + 0.09 * Math.min(h / 0.10, 1);
    const y0 = fuselageTop(z) - 0.01;
    return {
      z,
      points: [
        [w, y0],
        [0.84 * w, y0 + 0.62 * h],
        [0.36 * w, y0 + h],
        [-0.36 * w, y0 + h],
        [-0.84 * w, y0 + 0.62 * h],
        [-w, y0],
      ],
    };
  };
  exterior.add(
    new Mesh(
      loft([deck(1.04, 0), deck(1.16, 0.10), deck(1.62, 0.07), deck(2.24, 0)], () => SILVER),
      mat(0xffffff, { vertexColors: true }),
    ),
  );

  // Open cockpit: dark interior hole, stitched leather coaming rim, and small curved windscreen.
  const cockpitZ = EYE.z + 0.10;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.28, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.28, 0.33, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, cockpitZ);

  const screen = new Mesh(
    new BoxGeometry(0.28, 0.12, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, top + 0.072, cockpitZ - 0.32);

  // --- Single offset synchronised .303 Vickers machine gun on port decking (classic Hanriot layout) ---
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 1.12, 7).rotateX(Math.PI / 2), steel), -0.14, 0.49, -0.94);
  add(exterior, new Mesh(new BoxGeometry(0.095, 0.11, 0.28), steel), -0.14, 0.50, -0.26);
  add(exterior, new Mesh(new BoxGeometry(0.024, 0.04, 0.10), steel), -0.08, 0.52, -0.20); // cocking handle
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(-0.14, 0.49, -1.52);
  exterior.add(muzzle);

  // --- Spun aluminium Le Rhône 9J rotary cowling, spinning 9-cylinder engine, and two-blade propeller ---
  const cowlShell = new CylinderGeometry(0.44, 0.43, 0.36, 20, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowlShell, cowlDouble), 0, NOSE_Y, -1.60);
  // Crisp dark-blue painted nose band right around the front cowling rim!
  const noseBand = new CylinderGeometry(0.444, 0.442, 0.09, 20, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(noseBand, trimMat), 0, NOSE_Y, -1.72);
  const cowlLip = new Mesh(new RingGeometry(0.27, 0.444, 20), cowlMat);
  cowlLip.rotation.y = Math.PI;
  add(exterior, cowlLip, 0, NOSE_Y, -1.782);
  add(exterior, new Mesh(new CircleGeometry(0.42, 18), mat(0x161616)), 0, NOSE_Y, -1.44).rotation.y = Math.PI;

  // Spinning Le Rhône 9J 9-cylinder rotary engine & two-blade wooden propeller (front tip at z = -1.89).
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.84);
  propeller.userData.spin = 1;
  const engine = new Group();
  engine.position.z = 0.22;
  engine.add(new Mesh(new CylinderGeometry(0.105, 0.105, 0.13, 9).rotateX(Math.PI / 2), steel));
  for (let i = 0; i < 9; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 9;
    add(arm, new Mesh(new CylinderGeometry(0.044, 0.044, 0.24, 6), steel), 0, 0.22, 0);
    engine.add(arm);
  }
  propeller.add(engine);
  add(propeller, new Mesh(new CylinderGeometry(0.06, 0.09, 0.10, 10).rotateX(-Math.PI / 2), cowlMat), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.15, 1.06, 0.042), wood);
    blade.position.y = sign * 0.61; // tip at 0.61 + 0.53 = 1.14 m
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.14, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // Rotary castor-oil exhaust exits beneath the lower cowling.
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.40, -1.58);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  // --- Upper wing: 8.70 m span (±4.35 m), noticeable 3.8° dihedral from centreline, raked tips, upper ailerons ---
  const upperHalfLen = 4.35 / Math.cos(UPPER_DIHEDRAL);
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(0, UPPER_Y, 0);
    panel.rotation.z = s * UPPER_DIHEDRAL;
    const L = upperHalfLen;
    // Slight cutout near the centre trailing edge over the cockpit; clean gently raked Hanriot tips.
    const outline: [number, number][] = [
      [0, 0.66], [s * (L - 0.18), 0.66], [s * L, 0.44], [s * (L - 0.06), -0.34],
      [s * (L - 2.02), -0.34], [s * (L - 2.02), -0.68], [s * 0.42, -0.68], [s * 0.28, -0.34], [0, -0.34],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, silver, silverUnder);
    // Aileron aligned naturally along the upper wing's dihedral plane.
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.94, 0.34, s * (L - 1.03), 0, 0.34, silver, silverUnder, 0.042));
    // Belgian roundel on top of upper wing.
    const r = belgianRoundel(0.50);
    r.rotation.x = -Math.PI / 2;
    add(panel, r, s * (L - 1.06), WING_T / 2 + 0.004, -0.08);
    exterior.add(panel);
  }
  // Small fairing strip along the centre dihedral ridge joint.
  add(exterior, new Mesh(new BoxGeometry(0.10, WING_T + 0.012, 1.00), cowlMat), 0, UPPER_Y + 0.004, -0.16);

  // --- Lower wing: 7.40 m span (±3.70 m), COMPLETELY FLAT (0° dihedral), clean positive stagger ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT_X, LOWER_Y, 0);
    const L = LOWER_SPAN;
    const outline: [number, number][] = [
      [0, 0.22], [s * (L - 0.16), 0.22], [s * L, 0.04], [s * (L - 0.06), -0.82], [0, -0.86],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T * 0.94, silver, silverUnder);
    const u = belgianRoundel(0.42);
    u.rotation.x = Math.PI / 2;
    add(half, u, s * (L - 0.90), UNDER_Y, 0.32);
    exterior.add(half);
  }

  // --- Signature Hanriot HD.1 outward-splayed W-shaped steel cabane struts + single-bay interplane struts ---
  const upperBottomAt = (x: number) => UPPER_Y + Math.abs(x) * Math.tan(UPPER_DIHEDRAL) - WING_T / 2;
  const lowerTop = LOWER_Y + WING_T * 0.47;
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  for (const s of [-1, 1]) {
    // Signature outward-splayed W-shaped cabane struts!
    // Front plane (z: fuselage -0.62 -> upper spar -0.44) and rear plane (z: fuselage 0.06 -> upper spar 0.22):
    // Outer leg splays sharply OUTWARD from fuselage longeron (s*0.36) up to upper wing (s*0.86),
    // while inner leg angles INWARD to the upper centreline apex (0, UPPER_Y), forming an unmistakable W!
    for (const [zf, zu] of [[-0.64, -0.44], [0.06, 0.22]]) {
      const fusePt = new Vector3(s * 0.36, 0.42, zf);
      const outTop = new Vector3(s * 0.86, upperBottomAt(0.86), zu);
      const midTop = new Vector3(s * 0.04, upperBottomAt(0.04), zu);
      exterior.add(bar(fusePt, outTop, 0.022, steel));
      exterior.add(bar(fusePt, midTop, 0.020, steel));
    }
    // Fore-aft diagonal brace tying the outward cabane legs together.
    exterior.add(bar(new Vector3(s * 0.36, 0.42, -0.64), new Vector3(s * 0.86, upperBottomAt(0.86), 0.22), 0.015, steel));

    // Single-bay parallel wooden interplane struts (angled slightly outward with upper span overhang).
    const sxLow = s * 2.52;
    const sxUp = s * 2.66;
    const uy = upperBottomAt(sxUp);
    exterior.add(bar(new Vector3(sxLow, lowerTop, -0.10), new Vector3(sxUp, uy, -0.44), 0.026, wood));
    exterior.add(bar(new Vector3(sxLow, lowerTop, 0.62), new Vector3(sxUp, uy, 0.28), 0.026, wood));

    // Flying and landing bracing wires in front & rear planes.
    for (const [zl, zu] of [[-0.10, -0.44], [0.62, 0.28]]) {
      exterior.add(bar(new Vector3(s * 0.40, lowerTop, zl), new Vector3(sxUp, uy, zu), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * 0.84, upperBottomAt(0.84), zu), new Vector3(sxLow, lowerTop, zl), 0.007, wire, 3));
    }
  }

  // --- Tail: graceful swept tailplane, compact triangular fin, and rounded Belgian-striped rudder ---
  const tail = new Group();
  tail.position.set(0, 0.13, 0);
  const tailplane: [number, number][] = [
    [-0.20, -2.72], [0.20, -2.72], [1.20, -3.06], [1.34, -3.26],
    [1.34, -3.42], [-1.34, -3.42], [-1.34, -3.26], [-1.20, -3.06],
  ];
  tail.add(new Mesh(slab(tailplane, 0.044), silver));
  add(tail, new Mesh(slab(tailplane, 0.004), silverUnder), 0, -0.025, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.28, 0.40, s * 0.70, 0, 3.42, silver, silverUnder, 0.036));
  exterior.add(tail);

  // Compact triangular fixed fin ahead of the rudder hinge.
  const fin: [number, number][] = [
    [-3.44, 0.13], [-2.76, 0.13], [-3.30, 0.74], [-3.44, 0.78],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.042), silver));

  // Rounded Belgian tricolour rudder (black at hinge, yellow middle, red trailing edge; aft at z = 3.96 -> length 5.85 m).
  const RUDDER_DEPTH = 0.52;
  const rudderOutline: [number, number][] = [
    [0, -0.10], [0.26, -0.10], [0.46, 0.08], [0.52, 0.36], [0.48, 0.66], [0.34, 0.88], [0.12, 0.94], [0, 0.92],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [BE_BLACK, BE_YELLOW, BE_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.04), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage Belgian roundels flush on the tapering rear sides (hw = 0.261 at z = 1.88, flat side y in [-0.19, 0.24]).
  for (const s of [-1, 1]) {
    const r = belgianRoundel(0.21);
    r.rotation.y = Math.atan2(s, 0.145);
    add(exterior, r, s * 0.268, 0.03, 1.88);
  }

  // --- Fixed undercarriage: matches spec gear.mainWheel [0.72, -1.40, -0.48] ---
  const AXLE = new Vector3(0, -1.08, -0.48);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.30, -0.39, -0.90), new Vector3(s * 0.58, AXLE.y, AXLE.z), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.30, -0.39, -0.08), new Vector3(s * 0.58, AXLE.y, AXLE.z), 0.024, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.32, 0.32, 0.09, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.72, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.24, 0.24, 0.10, 14).rotateZ(Math.PI / 2), silver), s * 0.72, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.75, AXLE.y, AXLE.z), new Vector3(0.75, AXLE.y, AXLE.z), 0.028, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.52, 3.44].
  exterior.add(bar(new Vector3(0, -0.10, 2.98), new Vector3(0, -0.50, 3.42), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.04, 3.40), new Vector3(0, -0.36, 3.28), 0.014, steel));

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x4a3b2a));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.38, 0.28);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (all 7 core zones, stackedWingHit for biplane wings) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.88, 0.88, 0.82, 0, 0.04, -1.36);
  hit('pilot', 0.50, 0.76, 0.58, 0, 0.46, cockpitZ);
  hit('fuel', 0.66, 0.50, 0.56, 0, 0.04, 0.08);
  add(root, stackedWingHit('hit_wing_L', 2, 3.9, 1.55, 1.45, hitMat), -2.35, 0.34, 0.12);
  add(root, stackedWingHit('hit_wing_R', 2, 3.9, 1.55, 1.45, hitMat), 2.35, 0.34, 0.12);
  hit('tail', 2.75, 1.10, 1.15, 0, 0.36, 3.44);
  hit('fuselage', 0.80, 0.84, 4.10, 0, 0.02, 1.10);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < -0.45) return 0.42 + (0.02 * (z + 1.46)) / 1.01;
  if (z < 0.65) return 0.44 - (0.01 * (z + 0.45)) / 1.10;
  if (z < 1.75) return 0.43 - (0.08 * (z - 0.65)) / 1.10;
  return 0.35 - (0.21 * (z - 1.75)) / (HINGE_Z - 1.75);
}

/** Belgian Aviation Militaire roundel: red outside, yellow middle, black centre. Faces +Z. */
function belgianRoundel(radius: number): Group {
  return roundel([
    [radius, BE_RED],
    [radius * 0.66, BE_YELLOW],
    [radius * 0.33, BE_BLACK],
  ]);
}
