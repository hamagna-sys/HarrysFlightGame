import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildGunnerRing, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Sopwith 1½ Strutter (1916), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 10.21 m (±5.105 m), length 7.70 m.
 * Iconic two-seat Sopwith profile:
 *   - Signature "1½" W-shaped centre-section cabane struts: paired long outer struts and short
 *     inner diagonal struts forming a crisp W between the upper longerons and the upper wing.
 *   - Rounded spun-aluminium Clerget 9B rotary cowling with spinning 9-cylinder engine and
 *     two-blade wooden propeller.
 *   - Single-bay squared-off Sopwith biplane wings with 4 ailerons, positive stagger, and
 *     subtle 2.5° dihedral.
 *   - Widely spaced tandem cockpits: pilot forward under the upper wing cutout with a centred
 *     synchronised .303 Vickers; rear observer manning an animated .303 Lewis on a Scarff ring
 *     (`gunner_1`, `gun_ring_1`, `gun_pivot_1`), plus 4×25 kg light bombs under the lower roots.
 *   - Classic rounded Sopwith dorsal fin & RFC red-white-blue striped rudder.
 */

const PC10 = 0x565138; // RFC PC10 khaki-olive dope
const LINEN = 0xd9cda9; // clear-doped linen underside
const COWL = 0x9ca0a4; // spun aluminium cowling & forward metal panels
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const RFC_BLUE = 0x1d387c;
const RFC_RED = 0xab2426;
const WHITE = 0xf1efe8;

const HINGE_Z = 4.62;
/** Pilot eye position sits directly beneath the upper wing trailing-edge cutout. */
const EYE = new Vector3(0, 0.76, 0.14);

const UPPER_Y = 1.16;
const LOWER_Y = -0.42;
const WING_T = 0.068;
const UNDER_Y = -WING_T / 2 - 0.008;
const DIHEDRAL = (2.5 * Math.PI) / 180;
const CENTRE_HALF = 0.44;
const NOSE_Y = 0.04;

export function createSopwithStrutter(): Group {
  const root = new Group();
  root.name = 'sopwith-strutter';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x363226 });
  const cowlMat = mat(COWL, { metalness: 0.5, roughness: 0.4 });
  const cowlDouble = mat(COWL, { metalness: 0.5, roughness: 0.4, side: DoubleSide });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Fuselage: classic Sopwith rectangular section, metal forward panels, PC10 & linen aft ---
  const fuselage: LoftStation[] = [
    station(-1.96, 0.40, -0.39, 0.44),
    station(-0.62, 0.43, -0.43, 0.47),
    station(1.52, 0.42, -0.43, 0.47),
    station(2.98, 0.30, -0.30, 0.37),
    station(HINGE_Z, 0.04, -0.05, 0.18),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? COWL : undersideEdge(edge) ? LINEN : PC10));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Low turtle-deck fairing tapering aft behind the observer's Scarff ring.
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
  exterior.add(new Mesh(loft([deck(1.50, 0), deck(1.64, 0.09), deck(2.22, 0.06), deck(2.92, 0)], () => PC10), mat(0xffffff, { vertexColors: true })));

  // --- Forward pilot cockpit (under upper wing cutout), leather coaming & windscreen ---
  const pilotZ = EYE.z + 0.08;
  const pilotHole = new Mesh(new CircleGeometry(0.30, 14), mat(0x151310));
  pilotHole.rotation.x = -Math.PI / 2;
  add(exterior, pilotHole, 0, 0.474, pilotZ);
  const pilotRim = new Mesh(new RingGeometry(0.30, 0.35, 14), leather);
  pilotRim.rotation.x = -Math.PI / 2;
  add(exterior, pilotRim, 0, 0.478, pilotZ);

  const screen = new Mesh(
    new BoxGeometry(0.32, 0.14, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, 0.55, pilotZ - 0.34);

  // --- Rear observer cockpit & animated single-Lewis Scarff ring (`gunner_1`, `gun_ring_1`, `gun_pivot_1`) ---
  const gunnerZ = 1.12;
  const obsHole = new Mesh(new CircleGeometry(0.34, 14), mat(0x151310));
  obsHole.rotation.x = -Math.PI / 2;
  add(exterior, obsHole, 0, 0.474, gunnerZ);
  const rearTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, 0.49, gunnerZ),
    facing: 'rear',
    label: 'Rear Gunner',
    yawHalfArc: 135,
    pitchMin: -20,
    pitchMax: 80,
    ringRadius: 0.36,
    twin: false,
    jacket: 0x463626,
    steel,
  });
  exterior.add(rearTurret.visual);
  root.add(rearTurret.anchor);

  // --- Forward synchronised .303 Vickers machine gun centred on top of the forward cowling ---
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 1.32, 7).rotateX(Math.PI / 2), steel), 0, 0.51, -1.24);
  add(exterior, new Mesh(new BoxGeometry(0.10, 0.11, 0.28), steel), 0, 0.51, -0.44);
  add(exterior, new Mesh(new BoxGeometry(0.025, 0.04, 0.10), steel), 0.065, 0.54, -0.38);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(0, 0.51, -1.94);
  exterior.add(muzzle);

  // --- Rounded Clerget 9B rotary cowling, spinning 9-cylinder engine & two-blade propeller ---
  const cowlShell = new CylinderGeometry(0.47, 0.46, 0.44, 18, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowlShell, cowlDouble), 0, NOSE_Y, -2.16);
  // Smooth metal collar blending the circular rotary cowling into the forward fuselage decking.
  add(exterior, new Mesh(new CylinderGeometry(0.46, 0.42, 0.10, 16).rotateX(Math.PI / 2), cowlMat), 0, NOSE_Y, -1.92);
  const cowlLip = new Mesh(new RingGeometry(0.28, 0.47, 18), cowlMat);
  cowlLip.rotation.y = Math.PI;
  add(exterior, cowlLip, 0, NOSE_Y, -2.38);
  add(exterior, new Mesh(new CircleGeometry(0.45, 18), mat(0x181818)), 0, NOSE_Y, -1.96).rotation.y = Math.PI;

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.42);
  propeller.userData.spin = 1;
  // Clerget 9B 9-cylinder rotary engine spins inside the cowling with the propeller.
  const engine = new Group();
  engine.position.z = 0.24;
  engine.add(new Mesh(new CylinderGeometry(0.12, 0.12, 0.15, 9).rotateX(Math.PI / 2), steel));
  for (let i = 0; i < 9; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 9;
    add(arm, new Mesh(new CylinderGeometry(0.050, 0.050, 0.27, 6), steel), 0, 0.24, 0);
    engine.add(arm);
  }
  propeller.add(engine);
  add(propeller, new Mesh(new CylinderGeometry(0.085, 0.10, 0.14, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.17, 1.16, 0.044), wood);
    blade.position.y = sign * 0.66;
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.24, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // Rotary exhaust vents out the lower cowling cutaway.
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.43, -2.10);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  // --- Equal-span single-bay Sopwith wings (span 10.21 m -> ±5.105 m, 4 ailerons) ---
  const HALF_SPAN = 5.105;
  const upperCentre = new Group();
  upperCentre.position.y = UPPER_Y;
  const centreOutline: [number, number][] = [
    [-CENTRE_HALF - 0.01, 1.16], [CENTRE_HALF + 0.01, 1.16],
    [CENTRE_HALF + 0.01, -0.52], [0.36, -0.52],
    [0.28, -0.10], [-0.28, -0.10],
    [-0.36, -0.52], [-CENTRE_HALF - 0.01, -0.52],
  ];
  wingPanel(upperCentre, centreOutline, WING_T, pc10, linen);
  exterior.add(upperCentre);

  const upperOuterSpan = (HALF_SPAN - CENTRE_HALF) / Math.cos(DIHEDRAL);
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * CENTRE_HALF, UPPER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = upperOuterSpan;
    const outline: [number, number][] = [
      [0, 1.16], [s * (L - 0.16), 1.16], [s * L, 0.98], [s * L, -0.10],
      [s * (L - 1.96), -0.10], [s * (L - 1.96), -0.52], [0, -0.52],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 1.92, 0.42, s * (L - 0.98), 0, 0.10, pc10, linen, 0.048));
    const r = rfcRoundel(0.62);
    r.rotation.x = -Math.PI / 2;
    add(panel, r, s * (L - 1.05), WING_T / 2 + 0.004, -0.36);
    exterior.add(panel);
  }

  // Lower wing: equal 10.21 m span, 0.56 m positive stagger aft, 2.5° dihedral, lower ailerons.
  const lowerRootX = 0.42;
  const lowerOuterSpan = (HALF_SPAN - lowerRootX) / Math.cos(DIHEDRAL);
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * lowerRootX, LOWER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = lowerOuterSpan;
    const outline: [number, number][] = [
      [0, 0.60], [s * (L - 0.16), 0.60], [s * L, 0.42], [s * L, -0.66],
      [s * (L - 1.96), -0.66], [s * (L - 1.96), -1.08], [0, -1.08],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 1.92, 0.42, s * (L - 0.98), 0, 0.66, pc10, linen, 0.048));
    const u = rfcRoundel(0.58);
    u.rotation.x = Math.PI / 2;
    add(panel, u, s * (L - 1.05), UNDER_Y, 0.22);
    exterior.add(panel);
  }

  // --- Signature "1½" W-shaped centre-section cabane struts + single-bay outer struts & rigging ---
  const upperYAt = (x: number) => UPPER_Y + Math.max(0, Math.abs(x) - CENTRE_HALF) * Math.tan(DIHEDRAL) - WING_T / 2;
  const lowerYAt = (x: number) => LOWER_Y + Math.max(0, Math.abs(x) - lowerRootX) * Math.tan(DIHEDRAL) + WING_T / 2;
  for (const s of [-1, 1]) {
    // Iconic W-cabane ("1½ Strutter"): long outer strut splaying outward-upward to upper wing
    // paired with short inner half-strut angling inward-upward to the centre spars (front & rear).
    for (const [zFus, zWing] of [[-0.96, -0.92], [-0.08, -0.06]] as const) {
      const fusPt = new Vector3(s * 0.41, 0.46, zFus);
      const outerTop = new Vector3(s * 1.24, upperYAt(1.24), zWing);
      const innerTop = new Vector3(s * 0.14, upperYAt(0.14), zWing);
      exterior.add(bar(fusPt, outerTop, 0.028, wood)); // long outer leg of the W
      exterior.add(bar(fusPt, innerTop, 0.026, wood)); // short inner ("half") leg of the W
    }
    // Fore-aft cross-brace between the W-strut longeron roots and outer tops.
    exterior.add(bar(new Vector3(s * 0.41, 0.46, -0.96), new Vector3(s * 1.24, upperYAt(1.24), -0.06), 0.008, wire, 3));
    exterior.add(bar(new Vector3(s * 0.41, 0.46, -0.08), new Vector3(s * 1.24, upperYAt(1.24), -0.92), 0.008, wire, 3));

    // Single-bay parallel wooden interplane struts at x = ±3.35 m (slanted forward with stagger).
    const sx = s * 3.35;
    const ly = lowerYAt(sx);
    const uy = upperYAt(sx);
    exterior.add(bar(new Vector3(sx, ly, -0.36), new Vector3(sx, uy, -0.92), 0.032, wood));
    exterior.add(bar(new Vector3(sx, ly, 0.50), new Vector3(sx, uy, -0.06), 0.032, wood));
    // Flying and landing wires between lower root / W-outer top and outer bay struts.
    for (const [zl, zu] of [[-0.36, -0.92], [0.50, -0.06]]) {
      exterior.add(bar(new Vector3(s * 0.44, LOWER_Y + 0.02, zl), new Vector3(sx, uy, zu), 0.008, wire, 3));
      exterior.add(bar(new Vector3(s * 1.24, upperYAt(1.24), zu), new Vector3(sx, ly, zl), 0.008, wire, 3));
    }
  }

  // --- Under-wing bomb racks carrying 4×25 kg Cooper light bombs ---
  const bombMat = mat(0x3a3d34, { metalness: 0.35, roughness: 0.55 });
  for (const s of [-1, 1]) {
    for (const bx of [0.82, 1.14]) {
      const by = lowerYAt(bx) - WING_T - 0.10;
      exterior.add(bar(new Vector3(s * bx, by + 0.08, 0.05), new Vector3(s * bx, by, 0.05), 0.012, steel, 4));
      add(exterior, new Mesh(new CylinderGeometry(0.032, 0.045, 0.46, 7).rotateX(Math.PI / 2), bombMat), s * bx, by, 0.06);
      add(exterior, new Mesh(new BoxGeometry(0.09, 0.09, 0.08), bombMat), s * bx, by, 0.28);
    }
  }

  // --- Tail: classic swept Sopwith tailplane, rounded fin, and RFC striped rudder ---
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.24, -3.72], [0.24, -3.72], [1.46, -4.16], [1.56, -4.38],
    [1.56, -4.58], [-1.56, -4.58], [-1.56, -4.38], [-1.46, -4.16],
  ];
  tail.add(new Mesh(slab(tailplane, 0.048), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.028, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.48, 0.48, s * 0.78, 0, 4.58, pc10, linen, 0.040));
  exterior.add(tail);

  // Classic rounded Sopwith dorsal fin.
  const fin: [number, number][] = [[-HINGE_Z, 0.16], [-3.78, 0.17], [-4.02, 0.46], [-4.32, 0.76], [-HINGE_Z, 0.84]];
  exterior.add(new Mesh(sideSlab(fin, 0.048), pc10));

  // Classic rounded Sopwith rudder with red-white-blue RFC stripes (hinge at 4.62 + depth 0.58 = 5.20 -> 7.69 m total length).
  const RUDDER_DEPTH = 0.58;
  const rudderOutline: [number, number][] = [
    [0, -0.08], [0.30, -0.07], [0.52, 0.12], [0.58, 0.46], [0.52, 0.78], [0.32, 0.96], [0, 0.94],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RFC_RED, WHITE, RFC_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.042), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage roundels on the tapering rear sides (between z=1.52 hw=0.42 and z=2.98 hw=0.30).
  for (const s of [-1, 1]) {
    const r = rfcRoundel(0.30);
    r.rotation.y = Math.atan2(s, 0.082);
    add(exterior, r, s * 0.348, 0.06, 2.48);
  }

  // --- Undercarriage: classic Sopwith V-strut gear matching spec gear.mainWheel [0.84, -1.52, -0.82] ---
  const AXLE = new Vector3(0, -1.17, -0.82);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.38, -0.42, -1.26), new Vector3(s * 0.70, AXLE.y, AXLE.z), 0.028, wood));
    exterior.add(bar(new Vector3(s * 0.38, -0.42, -0.34), new Vector3(s * 0.70, AXLE.y, AXLE.z), 0.028, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.35, 0.35, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.84, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.26, 0.26, 0.11, 14).rotateZ(Math.PI / 2), linen), s * 0.84, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.88, AXLE.y, AXLE.z), new Vector3(0.88, AXLE.y, AXLE.z), 0.030, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.58, 4.55].
  exterior.add(bar(new Vector3(0, -0.10, 4.05), new Vector3(0, -0.56, 4.55), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.05, 4.52), new Vector3(0, -0.40, 4.38), 0.015, steel));

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.41, 0.33);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (7 core zones + hit_gunner) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.96, 0.96, 0.72, 0, NOSE_Y, -2.14);
  hit('pilot', 0.54, 0.84, 0.64, 0, 0.44, pilotZ);
  hit('gunner', 0.62, 0.92, 0.76, 0, 0.48, gunnerZ);
  hit('fuel', 0.74, 0.54, 0.64, 0, 0.04, -0.95);
  add(root, stackedWingHit('hit_wing_L', 2, 4.7, 1.75, 1.9, hitMat), -2.75, 0.40, -0.15);
  add(root, stackedWingHit('hit_wing_R', 2, 4.7, 1.75, 1.9, hitMat), 2.75, 0.40, -0.15);
  hit('tail', 3.2, 1.25, 1.35, 0, 0.36, 4.62);
  hit('fuselage', 0.88, 0.94, 5.4, 0, 0.05, 1.35);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 1.52) return 0.47;
  if (z < 2.98) return 0.47 - (0.10 * (z - 1.52)) / 1.46;
  return 0.37 - (0.19 * (z - 2.98)) / (HINGE_Z - 2.98);
}

/** Half-width of the fuselage at z, following the loft stations above. */
function fuselageHalfWidth(z: number): number {
  if (z < 1.52) return 0.43 - (0.01 * (z + 0.62)) / 2.14;
  if (z < 2.98) return 0.42 - (0.12 * (z - 1.52)) / 1.46;
  return 0.30 - (0.26 * (z - 2.98)) / (HINGE_Z - 2.98);
}

/** Royal Flying Corps roundel: blue outside, white, red centre. Faces +Z. */
function rfcRoundel(radius: number): Group {
  return roundel([
    [radius, RFC_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RFC_RED],
  ]);
}
