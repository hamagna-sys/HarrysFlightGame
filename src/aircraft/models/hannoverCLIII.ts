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
  Vector3,
} from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab, stackedWingHit } from './parts';
import {
  balkenkreuz,
  buildCockpit,
  buildGunnerRing,
  buildPilot,
  camoStrips,
  flap,
  paintStrips,
  station,
  undersideEdge,
  wingPanel,
} from './biplaneParts';

/**
 * Low-poly Hannover CL.IIIa (1918), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 11.70 m (±5.85 m upper, ±5.10 m lower), length 7.58 m
 * (-2.52 m spinner tip to +5.06 m rudder trailing edge).
 *
 * Iconic silhouette:
 *   - Signature BIPLANE TAIL (Doppeldecker-Leitwerk): stacked lower and upper horizontal
 *     tailplanes joined by twin vertical tail interplane struts and X-rigging around a tall
 *     central fin & rudder — giving the rear Parabellum gunner an unobstructed field of fire.
 *   - Deep streamlined plywood fuselage with close-coupled shared pilot/gunner cockpit and
 *     raised rear pulpit ring (`gunner_1`, `gun_ring_1`, `gun_pivot_1`).
 *   - Pointed red spinner, exposed upright 180 hp Argus As.III inline-6 cylinders, tall swept
 *     starboard chimney exhaust, forward synchronised Spandau MG, and 4×25 kg belly bombs.
 *   - Compact single-bay wings with slight upper overhang, upper-wing radiator, German
 *     olive/mauve/ochre lozenge-inspired camouflage over pale sky-blue undersides, and crisp
 *     Balkenkreuz markings.
 */

const OLIVE_GREEN = 0x475a38;
const MAUVE = 0x6c5164;
const OCHRE_LOZ = 0x8d7b48;
const FUSE_OLIVE = 0x565e40;
const SKY_BLUE = 0x9cb6c5;
const METAL = 0x7d8488;
const SPINNER_RED = 0x9c2622;
const RUDDER_WHITE = 0xe6e2d6; // distinct from Balkenkreuz white 0xf1efe8
const WOOD = 0x6f4a28;
const PROP_WOOD = 0x5b361a;
const STEEL = 0x2b2c2e;
const ALUMINIUM = 0x9aa2a8;
const EXHAUST = 0x3e342d;

const HINGE_Z = 4.46;
/** Pilot eye position in the forward half of the close-coupled shared pulpit cockpit, clear of the upper wing cutout. */
const EYE = new Vector3(0, 0.85, 0.04);

const UPPER_Y = 1.04;
const LOWER_Y = -0.44;
const WING_T = 0.068;
const DIHEDRAL = (1.5 * Math.PI) / 180;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.06;

export function createHannoverCLIII(): Group {
  const root = new Group();
  root.name = 'hannover-cliii';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const green = mat(OLIVE_GREEN);
  const mauve = mat(MAUVE);
  const ochreLoz = mat(OCHRE_LOZ);
  const fuseOlive = mat(FUSE_OLIVE);
  const skyBlue = mat(SKY_BLUE, { emissive: 0x20282e });
  const spinnerMat = mat(SPINNER_RED, { roughness: 0.48 });
  const rudderWhite = mat(RUDDER_WHITE, { roughness: 0.72 });
  const wood = mat(WOOD, { roughness: 0.62 });
  const propWood = mat(PROP_WOOD, { roughness: 0.48 });
  const steel = mat(STEEL, { metalness: 0.48, roughness: 0.46 });
  const aluminium = mat(ALUMINIUM, { metalness: 0.62, roughness: 0.38 });
  const exhaustMat = mat(EXHAUST, { metalness: 0.5, roughness: 0.62 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.52 });

  // -------------------------------------------------------------------------
  // 1. DEEP STREAMLINED PLYWOOD FUSELAGE (tapers to vertical knife-edge at tail)
  // -------------------------------------------------------------------------
  const fuselage: LoftStation[] = [
    station(-2.18, 0.23, -0.17, 0.29),
    station(-1.42, 0.43, -0.42, 0.50),
    station(-0.45, 0.44, -0.46, 0.56),
    station(1.18, 0.43, -0.44, 0.55),
    station(2.55, 0.29, -0.27, 0.39),
    station(3.62, 0.16, -0.14, 0.28),
    station(HINGE_Z, 0.04, -0.04, 0.22),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) =>
    segment === 0 ? METAL : undersideEdge(edge) ? SKY_BLUE : FUSE_OLIVE,
  );
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Shared close-coupled pulpit cockpit opening (pilot ahead, raised gunner ring directly behind).
  const pulpit = new Mesh(new BoxGeometry(0.66, 0.02, 1.56), mat(0x151310));
  add(exterior, pulpit, 0, 0.552, 0.44);
  for (const s of [-1, 1]) {
    add(exterior, new Mesh(new BoxGeometry(0.055, 0.05, 1.60), leather), s * 0.35, 0.565, 0.44);
  }
  add(exterior, new Mesh(new BoxGeometry(0.72, 0.05, 0.06), leather), 0, 0.565, -0.34);

  // Small angled windscreen ahead of pilot.
  const screen = new Mesh(
    new BoxGeometry(0.36, 0.14, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.36, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, 0.64, EYE.z - 0.30);

  // Raised rear Parabellum MG 14 pulpit turret (`gunner_1`, `gun_ring_1`, `gun_pivot_1`).
  const gunnerZ = 0.88;
  add(exterior, new Mesh(new CylinderGeometry(0.385, 0.42, 0.15, 14), fuseOlive), 0, 0.60, gunnerZ);
  // Dark interior cockpit well inside the gunner ring so the gunner stands inside an open turret.
  const turretWell = new Mesh(new CircleGeometry(0.355, 14), mat(0x151310));
  turretWell.rotation.x = -Math.PI / 2;
  add(exterior, turretWell, 0, 0.676, gunnerZ);
  const rearTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, 0.678, gunnerZ),
    facing: 'rear',
    label: 'Rear Gunner',
    yawHalfArc: 145,
    pitchMin: -28,
    pitchMax: 84,
    ringRadius: 0.385,
    jacket: 0x3b3e36,
    steel,
  });
  exterior.add(rearTurret.visual);
  root.add(rearTurret.anchor);

  // -------------------------------------------------------------------------
  // 2. FORWARD SYNCHRONISED SPANDAU MG, EXPOSED ARGUS AS.III & CHIMNEY EXHAUST
  // -------------------------------------------------------------------------
  add(exterior, new Mesh(new CylinderGeometry(0.033, 0.033, 0.96, 8).rotateX(Math.PI / 2), steel), 0.20, 0.55, -1.24);
  add(exterior, new Mesh(new BoxGeometry(0.078, 0.10, 0.28), steel), 0.20, 0.56, -0.66);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(0.20, 0.55, -1.76);
  exterior.add(muzzle);

  // Exposed upright 180 hp Argus As.III inline-6 cylinders + overhead valve cover.
  add(exterior, new Mesh(new BoxGeometry(0.18, 0.18, 1.02), steel), 0, 0.56, -1.52);
  add(exterior, new Mesh(new CylinderGeometry(0.044, 0.044, 0.98, 8).rotateX(Math.PI / 2), aluminium), 0, 0.66, -1.52);
  for (let c = 0; c < 6; c++) {
    const cz = -1.94 + c * 0.17;
    add(exterior, new Mesh(new CylinderGeometry(0.058, 0.062, 0.15, 8), steel), 0, 0.50, cz);
    exterior.add(bar(new Vector3(0.08, 0.52, cz), new Vector3(0.27, 0.54, cz + 0.05), 0.018, exhaustMat, 5));
  }
  // Tall swept starboard chimney exhaust pipe rising clear over the upper wing.
  exterior.add(bar(new Vector3(0.27, 0.54, -1.90), new Vector3(0.30, 0.56, -1.04), 0.038, exhaustMat, 7));
  exterior.add(bar(new Vector3(0.30, 0.56, -1.04), new Vector3(0.42, 1.18, -0.84), 0.042, exhaustMat, 7));
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0.42, 1.20, -0.82);
  exterior.add(exhaust);

  // Pointed red spinner & 2-blade tractor propeller (tip at z = -2.52 exact).
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.26);
  propeller.userData.spin = -1;
  // Cone length 0.36 centred at local z = -0.08 -> front tip at -2.26 - 0.08 - 0.18 = -2.52.
  add(propeller, new Mesh(new CylinderGeometry(0.025, 0.23, 0.36, 14).rotateX(-Math.PI / 2), spinnerMat), 0, 0, -0.08);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.18, 1.20, 0.046), propWood);
    blade.position.y = sign * 0.67;
    blade.rotation.y = 0.25 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.27, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // Four 25 kg light PuW ground-attack bombs racked beneath the fuselage belly.
  for (const bx of [-0.24, -0.08, 0.08, 0.24]) {
    const bomb = new Mesh(new CylinderGeometry(0.048, 0.022, 0.44, 8).rotateX(Math.PI / 2), steel);
    add(exterior, bomb, bx, -0.52, -0.08);
  }
  add(exterior, new Mesh(new BoxGeometry(0.56, 0.03, 0.06), steel), 0, -0.47, -0.08);

  // -------------------------------------------------------------------------
  // 3. COMPACT SINGLE-BAY WINGS WITH OVERHANG (11.70 m upper span -> ±5.85 m)
  // -------------------------------------------------------------------------
  const HALF_SPAN = 5.85;
  // Upper wing shifted slightly forward (LE z = -0.94, TE z = +0.62) with deep central cutout so pilot sits clear!
  const upperOutline: [number, number][] = [
    [-HALF_SPAN + 0.30, 0.94],
    [HALF_SPAN - 0.30, 0.94],
    [HALF_SPAN, 0.58],
    [HALF_SPAN - 0.08, -0.20],
    [HALF_SPAN - 2.15, -0.20],
    [HALF_SPAN - 2.15, -0.62],
    [0.54, -0.62],
    [0.42, 0.06],
    [-0.42, 0.06],
    [-0.54, -0.62],
    [-HALF_SPAN + 2.15, -0.62],
    [-HALF_SPAN + 2.15, -0.20],
    [-HALF_SPAN + 0.08, -0.20],
    [-HALF_SPAN, 0.58],
  ];
  const upper = new Group();
  upper.position.set(0, UPPER_Y, 0);
  wingPanel(upper, upperOutline, WING_T, green, skyBlue);
  // German lozenge-inspired multi-band olive/mauve/ochre camo clipped cleanly inside each wing zone (zero overhang!).
  paintStrips(upper, camoStrips(-HALF_SPAN + 0.28, -HALF_SPAN + 2.12, 0.90, -0.18, 1.05, 2.50, 0.36), WING_T, mauve);
  paintStrips(upper, camoStrips(HALF_SPAN - 2.12, HALF_SPAN - 0.28, 0.90, -0.18, 1.05, 2.50, 0.36), WING_T, mauve);
  paintStrips(upper, camoStrips(-HALF_SPAN + 2.16, -0.58, 0.90, -0.58, 1.15, 2.50, 0.38), WING_T, mauve);
  paintStrips(upper, camoStrips(0.58, HALF_SPAN - 2.16, 0.90, -0.58, 1.15, 2.50, 0.38), WING_T, mauve);
  paintStrips(upper, camoStrips(-HALF_SPAN + 0.28, -HALF_SPAN + 2.12, 0.90, -0.18, 0.58, 2.50, -0.30, 1.25), WING_T + 0.003, ochreLoz);
  paintStrips(upper, camoStrips(HALF_SPAN - 2.12, HALF_SPAN - 0.28, 0.90, -0.18, 0.58, 2.50, -0.30, 1.25), WING_T + 0.003, ochreLoz);
  paintStrips(upper, camoStrips(-HALF_SPAN + 2.16, -0.58, 0.90, -0.58, 0.62, 2.50, -0.32, 1.25), WING_T + 0.003, ochreLoz);
  paintStrips(upper, camoStrips(0.58, HALF_SPAN - 2.16, 0.90, -0.58, 0.62, 2.50, -0.32, 1.25), WING_T + 0.003, ochreLoz);
  // Inset radiator block in upper wing centre section.
  add(upper, new Mesh(new BoxGeometry(0.62, 0.09, 0.34), mat(0x9a7b42, { metalness: 0.5, roughness: 0.42 })), 0, -0.01, -0.60);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.02, 0.42, s * (HALF_SPAN - 1.12), 0, 0.20, green, skyBlue, 0.05));
    const cross = balkenkreuz(0.98);
    cross.rotation.x = -Math.PI / 2;
    add(upper, cross, s * (HALF_SPAN - 1.32), WING_T / 2 + 0.005, -0.24);
  }
  exterior.add(upper);

  // Lower wings (~10.20 m span -> ±5.10 m, slight dihedral & positive stagger).
  const LOWER_ROOT_X = 0.43;
  const LOWER_HALF_L = 4.67; // 0.43 + 4.67 = 5.10 m
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT_X, LOWER_Y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_HALF_L;
    const outline: [number, number][] = [
      [0, 0.48],
      [s * (L - 0.24), 0.48],
      [s * L, 0.18],
      [s * (L - 0.08), -0.86],
      [0, -0.88],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, green, skyBlue);
    paintStrips(half, camoStrips(s < 0 ? -L + 0.24 : 0.12, s < 0 ? -0.12 : L - 0.24, 0.44, -0.82, 1.05, 2.55, 0.36), WING_T, mauve);
    paintStrips(half, camoStrips(s < 0 ? -L + 0.24 : 0.12, s < 0 ? -0.12 : L - 0.24, 0.44, -0.82, 0.56, 2.55, -0.30, 1.25), WING_T + 0.003, ochreLoz);
    const cross = balkenkreuz(0.86);
    cross.rotation.x = Math.PI / 2;
    add(half, cross, s * (L - 1.08), UNDER_Y, 0.18);
    exterior.add(half);
  }

  // --- Compact single-bay interplane struts, cabane struts & bracing wires ---
  const lowerYAt = (x: number) => LOWER_Y + (Math.abs(x) - LOWER_ROOT_X) * Math.tan(DIHEDRAL) + WING_T / 2;
  const uy = UPPER_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    // Cabane struts from upper fuselage decking to upper wing centre section.
    exterior.add(bar(new Vector3(s * 0.42, 0.50, -0.78), new Vector3(s * 0.58, uy, -0.70), 0.025, steel));
    exterior.add(bar(new Vector3(s * 0.42, 0.50, 0.08), new Vector3(s * 0.58, uy, 0.16), 0.025, steel));
    exterior.add(bar(new Vector3(s * 0.42, 0.50, -0.78), new Vector3(s * 0.58, uy, 0.16), 0.018, steel));
    // Single-bay outer interplane struts at x = ±3.38 (leaving compact upper overhang).
    const sx = s * 3.38;
    const ly = lowerYAt(sx);
    const rootLy = lowerYAt(0.56);
    exterior.add(bar(new Vector3(sx, ly, -0.26), new Vector3(sx, uy, -0.66), 0.032, steel));
    exterior.add(bar(new Vector3(sx, ly, 0.58), new Vector3(sx, uy, 0.18), 0.032, steel));
    // Flying & landing wires + strut incidence X-wires.
    exterior.add(bar(new Vector3(s * 0.56, rootLy, -0.26), new Vector3(sx, uy, -0.66), 0.008, wire, 3));
    exterior.add(bar(new Vector3(s * 0.58, uy, -0.66), new Vector3(sx, ly, -0.26), 0.008, wire, 3));
    exterior.add(bar(new Vector3(s * 0.56, rootLy, 0.58), new Vector3(sx, uy, 0.18), 0.008, wire, 3));
    exterior.add(bar(new Vector3(s * 0.58, uy, 0.18), new Vector3(sx, ly, 0.58), 0.008, wire, 3));
    exterior.add(bar(new Vector3(sx, ly, -0.26), new Vector3(sx, uy, 0.18), 0.006, wire, 3));
    exterior.add(bar(new Vector3(sx, ly, 0.58), new Vector3(sx, uy, -0.66), 0.006, wire, 3));
  }

  // -------------------------------------------------------------------------
  // 4. ICONIC BIPLANE TAIL (Doppeldecker-Leitwerk!)
  // -------------------------------------------------------------------------
  const LOWER_TAIL_Y = 0.24;
  const UPPER_TAIL_Y = 0.94;

  // Lower horizontal tailplane + split elevators (`elevator_L_1`, `elevator_R_1`).
  const lowerTail = new Group();
  lowerTail.position.set(0, LOWER_TAIL_Y, 0);
  const lowerTailOutline: [number, number][] = [
    [-0.18, -3.72],
    [0.18, -3.72],
    [1.14, -3.96],
    [1.24, -4.22],
    [1.24, -HINGE_Z],
    [-1.24, -HINGE_Z],
    [-1.24, -4.22],
    [-1.14, -3.96],
  ];
  lowerTail.add(new Mesh(slab(lowerTailOutline, 0.044), green));
  add(lowerTail, new Mesh(slab(lowerTailOutline, 0.004), skyBlue), 0, -0.025, 0);
  for (const s of [-1, 1]) {
    lowerTail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}_1`, 1.12, 0.42, s * 0.64, 0, HINGE_Z, green, skyBlue, 0.038));
  }
  exterior.add(lowerTail);

  // Upper horizontal tailplane + split elevators (`elevator_L_2`, `elevator_R_2`)!
  const upperTail = new Group();
  upperTail.position.set(0, UPPER_TAIL_Y, 0);
  const upperTailOutline: [number, number][] = [
    [-0.16, -3.82],
    [0.16, -3.82],
    [0.94, -4.02],
    [1.02, -4.24],
    [1.02, -HINGE_Z],
    [-1.02, -HINGE_Z],
    [-1.02, -4.24],
    [-0.94, -4.02],
  ];
  upperTail.add(new Mesh(slab(upperTailOutline, 0.042), green));
  add(upperTail, new Mesh(slab(upperTailOutline, 0.004), skyBlue), 0, -0.024, 0);
  paintStrips(upperTail, camoStrips(-0.90, 0.90, -4.04, -HINGE_Z + 0.04, 0.52, 1.15, 0.14), 0.042, mauve);
  for (const s of [-1, 1]) {
    upperTail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}_2`, 0.92, 0.36, s * 0.54, 0, HINGE_Z, green, skyBlue, 0.036));
  }
  exterior.add(upperTail);

  // Twin vertical tail interplane struts & diagonal bracing wires joining lower & upper tailplanes!
  for (const s of [-1, 1]) {
    const tx = s * 0.78;
    exterior.add(bar(new Vector3(tx, LOWER_TAIL_Y + 0.02, 4.02), new Vector3(tx, UPPER_TAIL_Y - 0.02, 4.06), 0.022, steel));
    exterior.add(bar(new Vector3(tx, LOWER_TAIL_Y + 0.02, 4.38), new Vector3(tx, UPPER_TAIL_Y - 0.02, 4.38), 0.022, steel));
    // Under-tailplane support strut from fuselage keel to lower tailplane.
    exterior.add(bar(new Vector3(s * 0.10, -0.06, 4.18), new Vector3(tx, LOWER_TAIL_Y - 0.02, 4.18), 0.018, steel));
    // Biplane tail X-bracing wires between central fin & outer tail struts.
    exterior.add(bar(new Vector3(0, LOWER_TAIL_Y + 0.04, 4.18), new Vector3(tx, UPPER_TAIL_Y - 0.04, 4.18), 0.006, wire, 3));
    exterior.add(bar(new Vector3(0, UPPER_TAIL_Y - 0.04, 4.18), new Vector3(tx, LOWER_TAIL_Y + 0.04, 4.18), 0.006, wire, 3));
  }

  // Central vertical fin connecting fuselage spine right through to the upper tailplane.
  const fin: [number, number][] = [
    [-HINGE_Z, 0.18],
    [-3.48, 0.22],
    [-3.82, 0.62],
    [-4.06, 0.96],
    [-HINGE_Z, 1.04],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.048), fuseOlive));

  // Central Hannover rudder rising slightly proud of the upper tailplane (aft tip at z = 5.06 -> length 7.58 m).
  const rudderOutline: [number, number][] = [
    [0, -0.04],
    [0.34, -0.02],
    [0.56, 0.24],
    [0.60, 0.66],
    [0.48, 1.02],
    [0.24, 1.12],
    [0, 1.04],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.044), rudderWhite));
  for (const s of [-1, 1]) {
    const rc = balkenkreuz(0.42);
    rc.rotation.y = (s * Math.PI) / 2;
    add(rudder, rc, s * 0.025, 0.56, 0.29);
  }
  exterior.add(rudder);

  // Fuselage side Balkenkreuz markings (between z = 1.18 hw=0.43 and z = 2.55 hw=0.29 -> slope 0.1022).
  const fCrossZ = 2.24;
  const fCrossX = 0.43 - ((fCrossZ - 1.18) / (2.55 - 1.18)) * (0.43 - 0.29);
  for (const s of [-1, 1]) {
    const fc = balkenkreuz(0.50);
    fc.rotation.y = Math.atan2(s, 0.1022);
    add(exterior, fc, s * (fCrossX + 0.012), 0.08, fCrossZ);
  }

  // -------------------------------------------------------------------------
  // 5. UNDERCARRIAGE: matches spec gear.mainWheel [0.86, -1.50, -0.74]
  // -------------------------------------------------------------------------
  const AXLE = new Vector3(0, -1.16, -0.74);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.40, -0.43, -1.24), new Vector3(s * 0.72, AXLE.y, AXLE.z), 0.030, steel));
    exterior.add(bar(new Vector3(s * 0.40, -0.43, -0.22), new Vector3(s * 0.72, AXLE.y, AXLE.z), 0.030, steel));
    // Wheel radius 0.34 -> bottom at -1.16 - 0.34 = -1.50 exact.
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.86, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.11, 14).rotateZ(Math.PI / 2), green), s * 0.86, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.90, AXLE.y, AXLE.z), new Vector3(0.90, AXLE.y, AXLE.z), 0.030, steel));
  exterior.add(bar(new Vector3(-0.40, -0.43, -1.24), new Vector3(0.72, AXLE.y, AXLE.z), 0.007, wire, 3));
  exterior.add(bar(new Vector3(0.40, -0.43, -1.24), new Vector3(-0.72, AXLE.y, AXLE.z), 0.007, wire, 3));

  // Tail skid: matches spec gear.tail [0, -0.56, 4.30].
  exterior.add(bar(new Vector3(0, -0.10, 3.84), new Vector3(0, -0.54, 4.30), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.05, 4.34), new Vector3(0, -0.38, 4.16), 0.016, steel));

  // -------------------------------------------------------------------------
  // 6. PILOT, COCKPIT INTERIOR & EYE
  // -------------------------------------------------------------------------
  exterior.add(buildPilot(EYE, 0x3b3e36));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.42, 0.31);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // -------------------------------------------------------------------------
  // 7. ALL 8 HIT ZONES (7 core zones with stackedWingHit + hit_gunner)
  // -------------------------------------------------------------------------
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.90, 0.98, 1.28, 0, 0.14, -1.60);
  hit('pilot', 0.54, 0.86, 0.64, 0, 0.50, EYE.z + 0.06);
  hit('gunner', 0.64, 0.96, 0.78, 0, 0.60, gunnerZ);
  hit('fuel', 0.74, 0.54, 0.64, 0, 0.04, -0.82);
  add(root, stackedWingHit('hit_wing_L', 2, 5.40, 1.60, 1.75, hitMat), -3.15, 0.30, 0.04);
  add(root, stackedWingHit('hit_wing_R', 2, 5.40, 1.60, 1.75, hitMat), 3.15, 0.30, 0.04);
  hit('tail', 2.60, 1.38, 1.40, 0, 0.54, 4.44);
  hit('fuselage', 0.92, 1.02, 5.40, 0, 0.08, 1.32);

  root.add(exterior, cockpit, eye);
  return root;
}
