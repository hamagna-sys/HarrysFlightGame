import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Martinsyde F.4 Buzzard (1918), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.98 m (±4.99 m upper / ±4.75 m lower), length 7.77 m.
 * Sleek late-war British 300 hp Hispano-Suiza 8Fb V8 interceptor:
 *   - Long streamlined metal-cowled nose with flat slatted honeycomb radiator and header cap
 *   - Dual horizontal exhaust manifolds running along both fuselage flanks
 *   - Single-bay slightly unequal-span tapered wings with splayed outward cabane struts
 *   - Refined triangular vertical fin and balanced teardrop rudder with RAF fin flash
 *   - PC10 dark olive-brown upper surfaces over clear-doped cream linen undersides,
 *     crisp RAF roundels on upper wingtips, lower wing undersides, and rear fuselage
 */

const PC10 = 0x4f4830; // late-war dark olive-brown dope
const LINEN = 0xdad0ae; // clear-doped cream linen underside
const METAL = 0x8d928c; // brushed aluminium nose cowling & radiator frame
const WOOD = 0x7a542f; // varnished mahogany prop & spruce struts
const STEEL = 0x2b2b2b;
const RAF_BLUE = 0x1b3a7a;
const RAF_RED = 0xa82424;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 4.55;
/** Pilot eye position: seated cleanly behind the upper wing trailing edge cutout. */
const EYE = new Vector3(0, 0.85, 1.06);

const UPPER_Y = 0.94;
const LOWER_Y = -0.44;
const WING_T = 0.068;
const UPPER_DIHEDRAL = (2.5 * Math.PI) / 180;
const LOWER_DIHEDRAL = (3.0 * Math.PI) / 180;
const CENTRE_HALF = 0.55;
/** 0.55 + 4.444 * cos(2.5°) ≈ 4.990 m -> 9.98 m upper span. */
const UPPER_OUTER = 4.444;
/** 0.43 + 4.326 * cos(3.0°) ≈ 4.750 m -> 9.50 m lower span (unequal-span). */
const LOWER_ROOT_X = 0.43;
const LOWER_OUTER = 4.326;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

export function createMartinsydeBuzzard(): Group {
  const root = new Group();
  root.name = 'martinsyde-buzzard';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x383428 });
  const metal = mat(METAL, { metalness: 0.48, roughness: 0.42 });
  const wood = mat(WOOD, { roughness: 0.58 });
  const steel = mat(STEEL, { metalness: 0.42, roughness: 0.48 });
  const exhaustMat = mat(0x3a322c, { metalness: 0.52, roughness: 0.5 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Sleek long streamlined fuselage: metal engine bay tapering smoothly to sternpost ---
  const fuselage: LoftStation[] = [
    station(-2.40, 0.36, -0.34, 0.42),
    station(-1.35, 0.43, -0.46, 0.50),
    station(0.55, 0.43, -0.46, 0.52),
    station(1.55, 0.38, -0.40, 0.49),
    station(2.85, 0.26, -0.26, 0.36),
    station(HINGE_Z, 0.04, -0.05, 0.18),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? METAL : undersideEdge(edge) ? LINEN : PC10));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Subtle side cooling louvre panels seated flush along the tapered Hispano V8 nose cowling.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const lz = -2.02 + i * 0.16;
      const hw = 0.36 + (0.07 * (lz + 2.40)) / 1.05;
      const louvre = new Mesh(new BoxGeometry(0.016, 0.18, 0.055), steel);
      louvre.rotation.y = Math.atan2(s, -1.05 / 0.07);
      add(exterior, louvre, s * (hw + 0.002), 0.02, lz);
    }
  }

  // --- Cockpit opening, leather coaming, streamlined headrest fairing, and windscreen ---
  const cockpitZ = EYE.z + 0.12;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.30, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.30, 0.35, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, cockpitZ);

  // Streamlined dorsal headrest fairing tapering cleanly along the upper rear turtledeck.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.14 + 0.10 * Math.min(h / 0.16, 1);
    const y0 = fuselageTop(z) - 0.012;
    return {
      z,
      points: [
        [w, y0], [0.82 * w, y0 + 0.62 * h], [0.34 * w, y0 + h],
        [-0.34 * w, y0 + h], [-0.82 * w, y0 + 0.62 * h], [-w, y0],
      ],
    };
  };
  exterior.add(
    new Mesh(
      loft([deck(1.48, 0), deck(1.60, 0.16), deck(2.10, 0.12), deck(2.90, 0)], () => PC10),
      mat(0xffffff, { vertexColors: true }),
    ),
  );

  // Angled framed windscreen seated flush on the coaming ahead of the pilot.
  const screenTop = fuselageTop(EYE.z - 0.24);
  const screen = new Mesh(
    new BoxGeometry(0.34, 0.15, 0.012),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, screenTop + 0.075, EYE.z - 0.24);

  // --- Twin synchronised .303 Vickers machine guns recessed cleanly in the upper decking ---
  for (const [i, x] of [[1, -0.12], [2, 0.12]] as const) {
    // Full-length cooling jackets running continuously from breeches to forward muzzles.
    add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 2.24, 7).rotateX(Math.PI / 2), steel), x, 0.54, -0.68);
    add(exterior, new Mesh(new BoxGeometry(0.095, 0.11, 0.30), steel), x, 0.56, 0.50);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.54, -1.84);
    exterior.add(muzzle);
  }
  // Low sleek fairing hump blending the Vickers barrels along the upper nose decking.
  add(exterior, new Mesh(new BoxGeometry(0.36, 0.06, 1.95), metal), 0, 0.51, -0.78);

  // --- Flat slatted honeycomb nose radiator & 2-blade wooden propeller ---
  add(exterior, new Mesh(new BoxGeometry(0.68, 0.72, 0.10), metal), 0, NOSE_Y, -2.42);
  // Radiator header cap protruding subtly at top centre.
  add(exterior, new Mesh(new CylinderGeometry(0.045, 0.05, 0.07, 8), mat(0x9a7d42, { metalness: 0.65, roughness: 0.32 })), 0, NOSE_Y + 0.39, -2.41);
  // Dark honeycomb recessed core + horizontal and vertical shutter slats.
  const slat = mat(0x222222, { metalness: 0.32, roughness: 0.6 });
  add(exterior, new Mesh(new BoxGeometry(0.58, 0.62, 0.015), mat(0x181818, { roughness: 0.85 })), 0, NOSE_Y, -2.468);
  for (let i = -3; i <= 3; i++) {
    add(exterior, new Mesh(new BoxGeometry(0.60, 0.026, 0.018), slat), 0, NOSE_Y + i * 0.088, -2.478);
  }
  for (const x of [-0.18, 0, 0.18]) {
    add(exterior, new Mesh(new BoxGeometry(0.022, 0.62, 0.018), slat), x, NOSE_Y, -2.478);
  }

  // Two-blade direct-drive mahogany propeller (front hub reaches z = -2.60).
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y + 0.01, -2.54);
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.08, 0.12, 0.12, 10).rotateX(Math.PI / 2), steel), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.18, 1.14, 0.045), wood);
    blade.position.y = sign * 0.65;
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.22, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Dual horizontal exhaust manifolds running along both fuselage sides ---
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    // Main horizontal collector pipe running from forward V8 bank past the cockpit.
    exterior.add(bar(new Vector3(s * 0.45, 0.18, -2.14), new Vector3(s * 0.44, 0.15, 1.48), 0.036, exhaustMat, 7));
    // Short stub headers connecting the V8 cylinder banks to the manifold.
    for (const stubZ of [-2.02, -1.78, -1.54, -1.30]) {
      exterior.add(bar(new Vector3(s * 0.36, 0.24, stubZ), new Vector3(s * 0.45, 0.18, stubZ + 0.04), 0.022, exhaustMat, 5));
    }
    // Rear mounting standoffs anchoring the long exhaust pipe to the fuselage side.
    for (const bz of [0.25, 1.25]) {
      exterior.add(bar(new Vector3(s * 0.36, 0.16, bz), new Vector3(s * 0.44, 0.16, bz), 0.012, steel, 4));
    }
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.set(s * 0.44, 0.15, 1.50);
    exterior.add(exhaust);
  }

  // --- Upper wing: flat centre section + single-bay tapered outer panels (9.98 m span) ---
  const upperCentre = new Group();
  upperCentre.position.y = UPPER_Y;
  const centreOutline: [number, number][] = [
    [-CENTRE_HALF, 0.80], [CENTRE_HALF, 0.80], [CENTRE_HALF, -0.82],
    [0.30, -0.82], [0.22, -0.48], [-0.22, -0.48], [-0.30, -0.82], [-CENTRE_HALF, -0.82],
  ];
  wingPanel(upperCentre, centreOutline, WING_T, pc10, linen);
  exterior.add(upperCentre);

  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * CENTRE_HALF, UPPER_Y, 0);
    panel.rotation.z = s * UPPER_DIHEDRAL;
    const L = UPPER_OUTER;
    // Slightly tapered graceful Buzzard planform with rounded-raked tips and flush aileron hinge.
    const outline: [number, number][] = [
      [0, 0.80], [s * (L - 0.38), 0.70], [s * L, 0.48], [s * (L - 0.06), -0.40],
      [s * (L - 1.98), -0.40], [s * (L - 1.98), -0.80], [0, -0.82],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 1.90, 0.38, s * (L - 1.02), 0, 0.40, pc10, linen));
    const r = rafRoundel(0.50);
    r.rotation.x = -Math.PI / 2;
    add(panel, r, s * (L - 1.05), WING_T / 2 + 0.004, -0.08);
    exterior.add(panel);
  }

  // --- Lower wing: slightly unequal shorter span (9.50 m), staggered aft, tapered tips ---
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * LOWER_ROOT_X, LOWER_Y, 0);
    panel.rotation.z = s * LOWER_DIHEDRAL;
    const L = LOWER_OUTER;
    const outline: [number, number][] = [
      [0, 0.34], [s * (L - 0.36), 0.24], [s * L, 0.06], [s * (L - 0.06), -0.80],
      [s * (L - 1.90), -0.80], [s * (L - 1.90), -1.16], [0, -1.20],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 1.82, 0.36, s * (L - 0.98), 0, 0.80, pc10, linen));
    const u = rafRoundel(0.46);
    u.rotation.x = Math.PI / 2;
    add(panel, u, s * (L - 1.05), UNDER_Y, 0.38);
    exterior.add(panel);
  }

  // --- Splayed outward cabane struts, single-bay interplane struts & rigging wires ---
  const upperY = (x: number) => UPPER_Y + Math.max(0, Math.abs(x) - CENTRE_HALF) * Math.tan(UPPER_DIHEDRAL);
  const lowerY = (x: number) => LOWER_Y + Math.max(0, Math.abs(x) - LOWER_ROOT_X) * Math.tan(LOWER_DIHEDRAL);
  for (const s of [-1, 1]) {
    // Signature Martinsyde splayed-outward cabane struts from upper fuselage to upper wing.
    const cabTopX = s * 0.74;
    const cabTopY = upperY(cabTopX) - WING_T / 2;
    exterior.add(bar(new Vector3(s * 0.39, 0.48, -0.74), new Vector3(cabTopX, cabTopY, -0.56), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.39, 0.50, 0.26), new Vector3(cabTopX, cabTopY, 0.46), 0.024, steel));
    // Diagonal cabane bracing strut (N-brace).
    exterior.add(bar(new Vector3(s * 0.39, 0.48, -0.74), new Vector3(cabTopX, cabTopY, 0.46), 0.015, steel, 4));

    // Single-bay interplane struts at x = ±3.05 m (leaning forward for positive wing stagger).
    const sx = s * 3.05;
    const ly = lowerY(sx) + WING_T / 2;
    const uy = upperY(sx) - WING_T / 2;
    exterior.add(bar(new Vector3(sx, ly, -0.14), new Vector3(sx, uy, -0.54), 0.032, wood));
    exterior.add(bar(new Vector3(sx, ly, 0.74), new Vector3(sx, uy, 0.36), 0.032, wood));

    // Single-bay flying and landing cross-bracing wires.
    for (const [zl, zu] of [[-0.14, -0.54], [0.74, 0.36]]) {
      exterior.add(bar(new Vector3(s * 0.45, LOWER_Y + 0.03, zl), new Vector3(sx, uy, zu), 0.007, wire, 3));
      exterior.add(bar(new Vector3(cabTopX, cabTopY, zu), new Vector3(sx, ly, zl), 0.007, wire, 3));
    }
  }

  // --- Tail: swept tailplane, refined triangular fin & balanced teardrop rudder ---
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.22, -3.55], [0.22, -3.55], [1.44, -4.05], [1.56, -4.32],
    [1.56, -4.52], [-1.56, -4.52], [-1.56, -4.32], [-1.44, -4.05],
  ];
  tail.add(new Mesh(slab(tailplane, 0.048), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.028, 0);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.46, 0.48, s * 0.78, 0, 4.52, pc10, linen, 0.04));
  }
  exterior.add(tail);

  // Refined triangular Martinsyde vertical fin ahead of the rudder hinge.
  const fin: [number, number][] = [[-HINGE_Z, 0.16], [-3.55, 0.18], [-4.02, 0.56], [-HINGE_Z, 0.88]];
  exterior.add(new Mesh(sideSlab(fin, 0.046), pc10));

  // Balanced teardrop rudder with RAF red-white-blue stripes (rear edge at z = 4.55 + 0.62 = 5.17 m -> 7.77 m length).
  const RUDDER_DEPTH = 0.62;
  const rudderOutline: [number, number][] = [
    [0, -0.10], [0.26, -0.08], [0.50, 0.08], [0.62, 0.42], [0.56, 0.78], [0.34, 1.04], [0.08, 1.08], [0, 1.04],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  // Subtle forward horn balance tab above the triangular fin top (convex red piece).
  const hornTab: [number, number][] = [[0.01, 0.88], [0.01, 1.04], [-0.10, 1.02], [-0.12, 0.90]];
  rudder.add(new Mesh(sideSlab(hornTab.map(([a, u]) => [-a, u]), 0.042), mat(RAF_RED)));
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RAF_RED, WHITE, RAF_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.042), mat(color)));
  });
  exterior.add(rudder);

  // Crisp RAF roundels seated flush on the tapering rear fuselage flanks (hw at z=2.35 ≈ 0.306, slope 0.0923).
  for (const s of [-1, 1]) {
    const r = rafRoundel(0.27);
    r.rotation.y = Math.atan2(s, 0.0923);
    add(exterior, r, s * 0.310, 0.04, 2.35);
  }

  // --- Undercarriage: wheel bottoms match spec gear.mainWheel [0.84, -1.55, -0.78] ---
  const AXLE = new Vector3(0, -1.20, -0.78);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.36, -0.45, -1.26), new Vector3(s * 0.68, AXLE.y, AXLE.z), 0.028, wood));
    exterior.add(bar(new Vector3(s * 0.36, -0.45, -0.28), new Vector3(s * 0.68, AXLE.y, AXLE.z), 0.028, wood));
    // Cross-bracing wires between V-struts.
    exterior.add(bar(new Vector3(s * 0.36, -0.45, -1.26), new Vector3(-s * 0.68, AXLE.y, AXLE.z), 0.007, wire, 3));
    add(exterior, new Mesh(new CylinderGeometry(0.35, 0.35, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.84, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.26, 0.26, 0.11, 14).rotateZ(Math.PI / 2), pc10), s * 0.84, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.88, AXLE.y, AXLE.z), new Vector3(0.88, AXLE.y, AXLE.z), 0.03, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.58, 4.52].
  exterior.add(bar(new Vector3(0, -0.10, 4.00), new Vector3(0, -0.56, 4.50), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.06, 4.46), new Vector3(0, -0.38, 4.30), 0.015, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.41, 0.36);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (all 7 core zones with stacked biplane wings) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.90, 0.95, 1.35, 0, 0.04, -1.78);
  hit('pilot', 0.52, 0.82, 0.62, 0, EYE.y - 0.18, cockpitZ);
  hit('fuel', 0.72, 0.56, 0.70, 0, 0.04, 0.18);
  add(root, stackedWingHit('hit_wing_L', 2, 4.55, 1.55, 1.85, hitMat), -2.72, 0.28, 0.18);
  add(root, stackedWingHit('hit_wing_R', 2, 4.55, 1.55, 1.85, hitMat), 2.72, 0.28, 0.18);
  hit('tail', 3.15, 1.25, 1.45, 0, 0.42, 4.55);
  hit('fuselage', 0.88, 0.96, 5.4, 0, 0.02, 1.75);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < -1.35) return 0.42 + (0.08 * (z + 2.40)) / 1.05;
  if (z < 0.55) return 0.50 + (0.02 * (z + 1.35)) / 1.90;
  if (z < 1.55) return 0.52 - (0.03 * (z - 0.55)) / 1.00;
  if (z < 2.85) return 0.49 - (0.13 * (z - 1.55)) / 1.30;
  return 0.36 - (0.18 * (z - 2.85)) / (HINGE_Z - 2.85);
}

/** British RAF roundel: blue outside, white, red centre. Faces +Z. */
function rafRoundel(radius: number): Group {
  return roundel([
    [radius, RAF_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RAF_RED],
  ]);
}
