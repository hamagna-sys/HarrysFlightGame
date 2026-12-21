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
  Vector3,
} from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab } from './parts';
import { buildCockpit, buildPilot, flap, wingPanel } from './biplaneParts';

/**
 * Low-poly Morane-Saulnier Type AI (MoS.27 / MoS.29 C.1, 1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.51 m (±4.255 m), length 5.65 m.
 * Iconic 1917 French swept-wing parasol monoplane silhouette:
 *   - Smooth circular-section stringered fuselage tapering cleanly to a vertical sternpost.
 *   - Full circular spun-aluminium cowling housing the 160 hp Gnome Monosoupape 9N rotary.
 *   - Distinctly swept-back parasol wing mounted high above the fuselage with a central
 *     cockpit cutout and swept outer ailerons.
 *   - Splayed steel cabane struts + twin pairs of angled rigid wing bracing struts running
 *     from the lower fuselage flanks up to the mid-span parasol spars.
 *   - Twin synchronised .303 Vickers machine guns atop the forward decking.
 *   - Classic swept triangular vertical fin + tall curved balanced French tricolour rudder.
 *
 * Paint: late-war French 3-tone camouflage (ochre-tan, olive-green, chestnut-brown) over
 * pale buff undersides, brushed aluminium circular cowling, French red-white-blue cocardes
 * and tricolour rudder stripes.
 */

const CAMO_TAN = 0x8e794a; // French ochre-tan camouflage base
const CAMO_GREEN = 0x4b5834; // French olive-green camouflage
const CAMO_BROWN = 0x6b4d35; // French chestnut-brown camouflage
const BUFF_UNDER = 0xd5c9a4; // clear-doped pale buff underside
const COWL = 0xb0b5ba; // brushed spun-aluminium rotary cowling
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const FR_BLUE = 0x1f3a8a;
const FR_RED = 0xb42a2a;
const WHITE = 0xf1efe8;

/** Rudder hinge line (vertical sternpost at rear of circular stringered fuselage). */
const HINGE_Z = 3.27;
/** Pilot eye position: seated cleanly inside the cockpit beneath the parasol wing cutout. */
const EYE = new Vector3(0, 0.80, 0.42);
const COCKPIT_Z = EYE.z + 0.10; // 0.52

const WING_Y = 0.98;
const WING_T = 0.082;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

export function createMoraneSaulnierAI(): Group {
  const root = new Group();
  root.name = 'morane-saulnier-ai';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const camoTan = mat(CAMO_TAN);
  const camoGreen = mat(CAMO_GREEN);
  const camoBrown = mat(CAMO_BROWN);
  const buffUnder = mat(BUFF_UNDER, { emissive: 0x383428 });
  const cowlMat = mat(COWL, { metalness: 0.56, roughness: 0.34 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.48, roughness: 0.46 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Smooth circular-section stringered fuselage (12-sided loft tapering to vertical sternpost) ---
  const fuselage: LoftStation[] = [
    roundStation(-1.48, 0.465, 0.465, NOSE_Y),
    roundStation(-0.82, 0.475, 0.485, 0.04),
    roundStation(0.52, 0.440, 0.455, 0.04),
    roundStation(1.82, 0.290, 0.315, 0.06),
    roundStation(HINGE_Z, 0.035, 0.140, 0.11),
  ];
  // 3-tone French camouflage bands on upper/side fuselage, pale buff underside (edges 0, 10, 11), aluminium nose.
  const fuseCamo = (segment: number, edge: number): number => {
    if (segment === 0) return COWL;
    if (edge === 0 || edge === 10 || edge === 11) return BUFF_UNDER;
    const band = (segment * 2 + Math.floor(edge / 3)) % 3;
    return band === 0 ? CAMO_TAN : band === 1 ? CAMO_GREEN : CAMO_BROWN;
  };
  exterior.add(new Mesh(loft(fuselage, fuseCamo), mat(0xffffff, { vertexColors: true })));

  // --- Cockpit opening, leather coaming, and small slanted windscreen ---
  const top = fuselageTop(COCKPIT_Z);
  const hole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, COCKPIT_Z);
  const rim = new Mesh(new RingGeometry(0.29, 0.34, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, COCKPIT_Z);

  const screen = new Mesh(
    new BoxGeometry(0.30, 0.11, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.36, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.40;
  add(exterior, screen, 0, top + 0.06, COCKPIT_Z - 0.34);

  // --- Twin synchronised .303 Vickers machine guns on upper forward decking ---
  for (const [i, gx] of [[1, -0.125], [2, 0.125]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.035, 0.035, 0.94, 7).rotateX(Math.PI / 2), steel), gx, 0.56, -0.96);
    add(exterior, new Mesh(new BoxGeometry(0.088, 0.105, 0.28), steel), gx, 0.565, -0.34);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(gx, 0.56, -1.46);
    exterior.add(muzzle);
  }

  // --- Full circular aluminium rotary cowling, 9 Gnome Monosoupape 9N cylinders & propeller ---
  add(exterior, new Mesh(new CylinderGeometry(0.478, 0.474, 0.24, 20).rotateX(Math.PI / 2), cowlMat), 0, NOSE_Y, -1.55);
  // Tapered front cowling lip.
  add(exterior, new Mesh(new CylinderGeometry(0.415, 0.478, 0.06, 20).rotateX(Math.PI / 2), cowlMat), 0, NOSE_Y, -1.695);
  // Dark cowling interior opening.
  add(exterior, new Mesh(new CircleGeometry(0.395, 18), mat(0x161616)), 0, NOSE_Y, -1.70).rotation.y = Math.PI;
  // 9 radial Gnome Monosoupape 9N cylinders visible inside the circular cowling.
  const cylMat = mat(0x303030, { metalness: 0.62, roughness: 0.38 });
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9;
    const cyl = new Mesh(new CylinderGeometry(0.044, 0.044, 0.32, 6), cylMat);
    cyl.position.set(Math.cos(a) * 0.19, NOSE_Y + Math.sin(a) * 0.19, -1.65);
    cyl.rotation.z = a - Math.PI / 2;
    exterior.add(cyl);
  }
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.43, -1.55);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  // Two-blade wooden propeller (hub front tip at z = -1.78 -> total length 3.87 - (-1.78) = 5.65 m).
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.71);
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.06, 0.11, 0.14, 10).rotateX(Math.PI / 2), cowlMat), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.165, 1.06, 0.046), wood);
    blade.position.y = sign * 0.63;
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.16, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Distinctly swept-back parasol monoplane wing: 8.51 m span (±4.255 m) ---
  const wing = new Group();
  wing.position.y = WING_Y;
  // Leading edge sweeps back distinctly (~8.5°): center f = +0.82 -> outer f = +0.28 -> rounded tip at ±4.255.
  // Trailing edge sweeps back cleanly with central semi-circular cockpit cutout and outer swept aileron notches.
  const wingOutline: [number, number][] = [
    [-4.255, -0.84],
    [-4.255, 0.08],
    [-4.06, 0.28],
    [-0.58, 0.82],
    [0.58, 0.82],
    [4.06, 0.28],
    [4.255, 0.08],
    [4.255, -0.84],
    [4.12, -0.96],
    [2.32, -0.72],
    [2.32, -1.06],
    [0.54, -0.82],
    [0.32, -0.44],
    [-0.32, -0.44],
    [-0.54, -0.82],
    [-2.32, -1.06],
    [-2.32, -0.72],
    [-4.12, -0.96],
  ];
  wingPanel(wing, wingOutline, WING_T, camoTan, buffUnder);

  // Swept 3-tone French camouflage patches cleanly contoured inside the parasol wing planform.
  const camoOverlay = (pts: [number, number][], paint: MeshStandardMaterial) => {
    add(wing, new Mesh(slab(pts, 0.002), paint), 0, WING_T / 2 + 0.002, 0);
  };
  // Center-left olive green patch
  camoOverlay([[-2.15, 0.56], [-0.58, 0.80], [-0.30, 0.80], [-0.85, -0.84], [-2.15, -1.00]], camoGreen);
  // Center-right chestnut brown patch
  camoOverlay([[0.45, 0.80], [2.10, 0.57], [2.10, -0.99], [0.68, -0.82]], camoBrown);
  // Outer-left chestnut brown patch (ahead of aileron hinge)
  camoOverlay([[-3.92, 0.27], [-2.40, 0.52], [-2.40, -0.70], [-3.92, -0.90]], camoBrown);
  // Outer-right olive green patch (ahead of aileron hinge)
  camoOverlay([[2.40, 0.52], [3.92, 0.27], [3.92, -0.90], [2.40, -0.70]], camoGreen);

  // Swept outer ailerons aligned with the swept hinge line (x = ±2.32..±4.12, z = 0.72..0.96).
  const AILERON_SWEEP = Math.atan2(0.96 - 0.72, 4.12 - 2.32); // 0.1326 rad (7.6°)
  const AILERON_LEN = Math.hypot(4.12 - 2.32, 0.96 - 0.72) - 0.04;
  for (const s of [-1, 1]) {
    const ailMat = s < 0 ? camoBrown : camoGreen;
    const ail = flap(`aileron_${s < 0 ? 'L' : 'R'}`, AILERON_LEN, 0.34, s * 3.22, 0, 0.84, ailMat, buffUnder, 0.052);
    ail.rotation.y = -s * AILERON_SWEEP;
    wing.add(ail);

    // French red-white-blue cocardes seated cleanly on the swept outer wing panels.
    const rTop = cocarde(0.50);
    rTop.rotation.x = -Math.PI / 2;
    add(wing, rTop, s * 3.16, WING_T / 2 + 0.005, 0.14);
    const rBot = cocarde(0.46);
    rBot.rotation.x = Math.PI / 2;
    add(wing, rBot, s * 3.16, UNDER_Y, 0.14);
  }
  exterior.add(wing);

  // --- Splayed steel cabane struts + iconic angled rigid wing bracing struts ---
  const wingBottom = WING_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    // Splayed forward & rear cabane struts (upper fuselage decking -> parasol center spars).
    exterior.add(bar(new Vector3(s * 0.34, 0.45, -0.76), new Vector3(s * 0.62, wingBottom, -0.44), 0.022, steel, 6));
    exterior.add(bar(new Vector3(s * 0.34, 0.44, 0.06), new Vector3(s * 0.62, wingBottom, 0.34), 0.022, steel, 6));
    // Side diagonal cabane N-strut & center inverted-V brace.
    exterior.add(bar(new Vector3(s * 0.34, 0.45, -0.76), new Vector3(s * 0.62, wingBottom, 0.34), 0.017, steel, 5));
    exterior.add(bar(new Vector3(s * 0.34, 0.45, -0.76), new Vector3(s * 0.12, wingBottom, -0.44), 0.018, steel, 5));

    // Signature Morane-Saulnier AI angled rigid wing bracing struts (lower fuselage flanks -> mid-span spars)!
    const footFore = new Vector3(s * 0.38, -0.34, -0.78);
    const footAft = new Vector3(s * 0.38, -0.34, -0.08);
    const sparFore = new Vector3(s * 2.22, wingBottom, -0.22);
    const sparAft = new Vector3(s * 2.22, wingBottom, 0.56);
    exterior.add(bar(footFore, sparFore, 0.028, steel, 6));
    exterior.add(bar(footAft, sparAft, 0.028, steel, 6));
    // Streamlined mid-bay chordwise strut tie-bar connecting the pair of bracing struts.
    const midFore = footFore.clone().lerp(sparFore, 0.52);
    const midAft = footAft.clone().lerp(sparAft, 0.52);
    exterior.add(bar(midFore, midAft, 0.015, steel, 5));

    // Fine cabane cross-bracing wires.
    exterior.add(bar(new Vector3(s * 0.34, 0.44, 0.06), new Vector3(s * 0.62, wingBottom, -0.44), 0.006, wire, 3));
  }

  // --- Tail: broad tailplane, classic swept triangular fin & balanced tricolour rudder ---
  const tail = new Group();
  tail.position.set(0, 0.18, 0);
  const tailplane: [number, number][] = [
    [-0.18, -2.48], [0.18, -2.48], [1.14, -2.92], [1.32, -3.14],
    [1.32, -3.25], [-1.32, -3.25], [-1.32, -3.14], [-1.14, -2.92],
  ];
  tail.add(new Mesh(slab(tailplane, 0.044), camoTan));
  add(tail, new Mesh(slab(tailplane, 0.004), buffUnder), 0, -0.026, 0);
  // Subtle camo split on tailplane upper surface.
  add(tail, new Mesh(slab([[-1.18, -2.98], [-0.10, -2.52], [-0.10, -3.23], [-1.26, -3.23]], 0.002), camoGreen), 0, 0.024, 0);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.24, 0.42, s * 0.68, 0, 3.25, s < 0 ? camoGreen : camoBrown, buffUnder, 0.038));
  }
  exterior.add(tail);

  // Classic Morane-Saulnier AI swept triangular vertical fin.
  const fin: [number, number][] = [
    [-HINGE_Z, 0.18], [-2.35, 0.22], [-2.78, 0.54], [-3.12, 0.86], [-HINGE_Z, 0.98],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.044), camoBrown));

  // Tall curved balanced French tricolour rudder extending aft to z = 3.87 -> total length 5.65 m!
  const RUDDER_DEPTH = 0.60;
  const rudderOutline: [number, number][] = [
    [0, -0.06], [0.30, -0.06], [0.52, 0.14], [0.60, 0.46], [0.52, 0.78], [0.32, 1.02], [0.10, 1.06], [0, 0.98],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [FR_BLUE, WHITE, FR_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.040), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage cocardes seated flush on the tapering circular rear flanks (rx at z=1.92 ≈ 0.273).
  for (const s of [-1, 1]) {
    const r = cocarde(0.23);
    r.rotation.y = Math.atan2(s, 0.175);
    add(exterior, r, s * 0.282, 0.07, 1.92);
  }

  // --- Undercarriage: wheel bottom y = -1.07 - 0.33 = -1.40 m -> exact match to spec.gear.mainWheel ---
  const AXLE = new Vector3(0, -1.07, -0.60);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.34, -0.36, -1.04), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.025, steel, 6));
    exterior.add(bar(new Vector3(s * 0.34, -0.36, -0.16), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.025, steel, 6));
    add(exterior, new Mesh(new CylinderGeometry(0.33, 0.33, 0.095, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.76, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.105, 14).rotateZ(Math.PI / 2), buffUnder), s * 0.76, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.79, AXLE.y, AXLE.z), new Vector3(0.79, AXLE.y, AXLE.z), 0.028, steel, 6));
  exterior.add(bar(new Vector3(-0.34, -0.36, -1.04), new Vector3(0.62, AXLE.y, AXLE.z), 0.006, wire, 3));
  exterior.add(bar(new Vector3(0.34, -0.36, -1.04), new Vector3(-0.62, AXLE.y, AXLE.z), 0.006, wire, 3));

  // Tail skid: tip at (0, -0.50, 3.22) matches spec.gear.tail [0, -0.50, 3.22].
  exterior.add(bar(new Vector3(0, -0.05, 2.76), new Vector3(0, -0.49, 3.22), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.01, 3.16), new Vector3(0, -0.34, 3.04), 0.014, steel));

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x463626));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.41, 0.34);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (monoplane: thin single boxes for hit_wing_L / hit_wing_R + all 7 core zones) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.96, 0.96, 0.82, 0, NOSE_Y, -1.35);
  hit('pilot', 0.52, 0.82, 0.60, 0, 0.50, COCKPIT_Z);
  hit('fuel', 0.70, 0.52, 0.58, 0, 0.04, -0.45);
  hit('wing_L', 4.20, 0.45, 1.85, -2.15, WING_Y, 0.15);
  hit('wing_R', 4.20, 0.45, 1.85, 2.15, WING_Y, 0.15);
  hit('tail', 2.70, 1.15, 1.25, 0, 0.40, 3.30);
  hit('fuselage', 0.92, 0.96, 4.45, 0, 0.05, 0.95);

  root.add(exterior, cockpit, eye);
  return root;
}

/** 12-sided circular/oval fuselage cross-section, anticlockwise seen from behind (+Z). */
function roundStation(z: number, rx: number, ry: number, cy: number): LoftStation {
  const n = 12;
  const points: [number, number][] = [];
  for (let j = 0; j < n; j++) {
    const a = -Math.PI / 2 + ((j + 0.5) * Math.PI * 2) / n;
    points.push([Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return { z, points };
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < -0.82) return 0.505 + (0.020 * (z + 1.48)) / 0.66;
  if (z < 0.52) return 0.525 - (0.030 * (z + 0.82)) / 1.34;
  if (z < 1.82) return 0.495 - (0.120 * (z - 0.52)) / 1.30;
  return 0.375 - (0.125 * (z - 1.82)) / (HINGE_Z - 1.82);
}

/** French cocarde: red outside, white, blue centre. Faces +Z. */
function cocarde(radius: number): Group {
  return roundel([
    [radius, FR_RED],
    [radius * 0.66, WHITE],
    [radius * 0.33, FR_BLUE],
  ]);
}
