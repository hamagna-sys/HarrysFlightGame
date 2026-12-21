import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildGunnerRing, buildPilot, camoStrips, flap, paintStrips, wingPanel } from './biplaneParts';

/**
 * Low-poly Salmson 2A2 (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 11.75 m (±5.875 m), length 8.50 m.
 * Iconic French armed reconnaissance biplane silhouette:
 *   - Unmistakable circular water-cooled Salmson 9Z nose radiator with radial shutter
 *     slats, metal cowling bezel, small spinner, and twin lower exhaust pipes.
 *   - Clean circular cowling fairing smoothly into an oval-decked, flat-sided fuselage
 *     finished in classic French 5-tone camouflage (olive, tan, chestnut brown, dark
 *     green over pale buff undersides) with crisp red-white-blue cocardes.
 *   - Crisp two-bay parallel-strut wings with four 25 kg light bombs slung beneath the
 *     inner lower bays.
 *   - Tandem cockpits with a forward synchronised .303 Vickers and an animated rear
 *     twin-Lewis Scarff ring (`gunner_1`, `gun_ring_1`, `gun_pivot_1`).
 *   - Graceful curved triangular vertical fin and rounded French tricolour rudder.
 */

const S_OLIVE = 0x4c5a35; // French 5-tone olive green
const S_TAN = 0xa1864e; // French 5-tone ochre tan
const S_BROWN = 0x6c4b32; // French 5-tone chestnut brown
const S_DGREEN = 0x35462b; // French 5-tone dark forest green
const S_BUFF = 0xd7cba4; // pale buff doped linen underside
const COWL = 0x9ea3a6; // brushed metal radial cowling
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const BOMB_PAINT = 0x3e4b34;
const FR_BLUE = 0x1f3a8a;
const FR_RED = 0xb42a2a;
const WHITE = 0xf1efe8;

/** Rudder hinge line (end of the fuselage). Total length: (5.20 + 0.62) - (-2.68) = 8.50 m. */
const HINGE_Z = 5.20;
/** Pilot eye position in the forward cockpit, directly behind the upper wing cutout. */
const EYE = new Vector3(0, 0.84, -0.02);

const UPPER_Y = 1.14;
const LOWER_Y = -0.38;
const WING_T = 0.072;
const LOWER_ROOT_X = 0.45;
const DIHEDRAL = (1.8 * Math.PI) / 180;
const HALF_SPAN = 5.875; // 11.75 m upper span
const LOWER_HALF_SPAN = 5.72; // 11.44 m lower span
const LOWER_OUTER_LEN = (LOWER_HALF_SPAN - LOWER_ROOT_X) / Math.cos(DIHEDRAL);
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.10;

export function createSalmson2A2(): Group {
  const root = new Group();
  root.name = 'salmson-2a2';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const olive = mat(S_OLIVE);
  const tan = mat(S_TAN);
  const brown = mat(S_BROWN);
  const dgreen = mat(S_DGREEN);
  const buff = mat(S_BUFF, { emissive: 0x363226 });
  const cowlMat = mat(COWL, { metalness: 0.52, roughness: 0.40 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const bombMat = mat(BOMB_PAINT, { roughness: 0.55 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Sleek circular-nose-to-oval-boxy fuselage in French 5-tone camouflage (12-sided loft) ---
  const fuselage: LoftStation[] = [
    salmsonStation(-2.35, 0.50, -0.40, 0.60, 1.0), // circular water-cooled radial nose
    salmsonStation(-1.62, 0.50, -0.42, 0.60, 0.82), // cylindrical engine cowling
    salmsonStation(-0.68, 0.47, -0.42, 0.58, 0.50), // forward fuselage fairing
    salmsonStation(1.30, 0.45, -0.40, 0.56, 0.44), // tandem cockpits
    salmsonStation(3.25, 0.28, -0.24, 0.40, 0.36), // tapering rear fuselage
    salmsonStation(HINGE_Z, 0.04, -0.02, 0.22, 0.20), // sternpost
  ];
  const camoPalette = [S_OLIVE, S_TAN, S_BROWN, S_DGREEN];
  const isUnderside = (edge: number) => edge === 0 || edge === 10 || edge === 11;
  const fuselageGeo = loft(fuselage, (segment, edge) => {
    if (segment === 0) return COWL;
    if (isUnderside(edge)) return S_BUFF;
    return camoPalette[(segment * 3 + Math.floor(edge / 2)) % camoPalette.length];
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // --- Tandem open cockpits: forward pilot + rear twin-Lewis Scarff turret ---
  const pilotZ = EYE.z + 0.08;
  const pilotTop = fuselageTopAt(pilotZ);
  const pilotHole = new Mesh(new CircleGeometry(0.31, 14), mat(0x151310));
  pilotHole.rotation.x = -Math.PI / 2;
  add(exterior, pilotHole, 0, pilotTop + 0.004, pilotZ);
  const pilotRim = new Mesh(new RingGeometry(0.31, 0.36, 14), leather);
  pilotRim.rotation.x = -Math.PI / 2;
  add(exterior, pilotRim, 0, pilotTop + 0.008, pilotZ);

  const screen = new Mesh(
    new BoxGeometry(0.34, 0.14, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.36;
  add(exterior, screen, 0, pilotTop + 0.085, pilotZ - 0.34);

  // Rear observer/gunner cockpit & animated twin-Lewis Scarff ring (`gunner_1`, `gun_ring_1`, `gun_pivot_1`).
  const gunnerZ = 0.96;
  const gunnerTop = fuselageTopAt(gunnerZ);
  const obsHole = new Mesh(new CircleGeometry(0.34, 14), mat(0x151310));
  obsHole.rotation.x = -Math.PI / 2;
  add(exterior, obsHole, 0, gunnerTop + 0.004, gunnerZ);
  const rearTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, gunnerTop + 0.014, gunnerZ),
    facing: 'rear',
    label: 'Rear Gunner',
    yawHalfArc: 135,
    pitchMin: -20,
    pitchMax: 80,
    ringRadius: 0.37,
    twin: true,
    jacket: 0x483828,
    steel,
  });
  exterior.add(rearTurret.visual);
  root.add(rearTurret.anchor);

  // --- Forward synchronised .303 Vickers MG on upper-port cowling ---
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 1.06, 7).rotateX(Math.PI / 2), steel), -0.18, 0.61, -1.46);
  add(exterior, new Mesh(new BoxGeometry(0.09, 0.11, 0.28), steel), -0.18, 0.62, -0.82);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(-0.18, 0.61, -2.02);
  exterior.add(muzzle);

  // --- Signature circular Salmson 9Z water-cooled nose radiator, radial shutter ring & spinner ---
  // Outer cylindrical radiator bezel & dark honeycomb core.
  add(exterior, new Mesh(new CylinderGeometry(0.50, 0.505, 0.12, 20).rotateX(Math.PI / 2), cowlMat), 0, NOSE_Y, -2.39);
  const radFace = new Mesh(new CircleGeometry(0.45, 20), mat(0x1f201e, { metalness: 0.35, roughness: 0.65 }));
  radFace.rotation.y = Math.PI;
  add(exterior, radFace, 0, NOSE_Y, -2.452);
  // Concentric circular shutter rings & 12 radial louver vanes across the radiator face.
  const shutterMat = mat(0x4a4d4c, { metalness: 0.48, roughness: 0.45 });
  for (const r of [0.22, 0.34, 0.44]) {
    const ring = new Mesh(new RingGeometry(r - 0.018, r, 20), shutterMat);
    ring.rotation.y = Math.PI;
    add(exterior, ring, 0, NOSE_Y, -2.456);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    const vane = new Mesh(new BoxGeometry(0.022, 0.34, 0.014), shutterMat);
    vane.position.set(Math.cos(a) * 0.28, NOSE_Y + Math.sin(a) * 0.28, -2.455);
    vane.rotation.z = a - Math.PI / 2;
    exterior.add(vane);
  }
  // Cowling cooling louvre ring bumps (9 cylinder fairings around the circular cowling).
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9 + Math.PI / 18;
    const bump = new Mesh(new BoxGeometry(0.08, 0.06, 0.34), cowlMat);
    bump.position.set(Math.cos(a) * 0.49, NOSE_Y + Math.sin(a) * 0.49, -2.02);
    bump.rotation.z = a - Math.PI / 2;
    exterior.add(bump);
  }
  // Twin lower-side curved collector exhaust pipes sweeping aft along fuselage flanks.
  const exhMat = mat(0x3a332d, { metalness: 0.5 });
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    exterior.add(bar(new Vector3(s * 0.46, -0.14, -2.08), new Vector3(s * 0.50, -0.18, 0.55), 0.036, exhMat, 6));
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.set(s * 0.50, -0.18, 0.58);
    exterior.add(exhaust);
  }

  // 2-blade tractor propeller with compact pointed metallic spinner (tip at z = -2.68).
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.52);
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.03, 0.145, 0.20, 12).rotateX(-Math.PI / 2), cowlMat), 0, 0, -0.06);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.18, 1.24, 0.048), wood);
    blade.position.y = sign * 0.68;
    blade.rotation.y = -0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.34, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Upper wing: 11.75 m span (±5.875 m), clean rounded tips, French 5-tone camo ---
  const upperOutline: [number, number][] = [
    [-HALF_SPAN + 0.30, 0.86], [HALF_SPAN - 0.30, 0.86],
    [HALF_SPAN, 0.56], [HALF_SPAN, -0.34],
    [HALF_SPAN - 2.35, -0.34], [HALF_SPAN - 2.35, -0.82],
    [0.54, -0.82], [0.36, -0.46], [-0.36, -0.46], [-0.54, -0.82],
    [-HALF_SPAN + 2.35, -0.82], [-HALF_SPAN + 2.35, -0.34],
    [-HALF_SPAN, -0.34], [-HALF_SPAN, 0.56],
  ];
  const upper = new Group();
  upper.position.set(0, UPPER_Y, 0);
  wingPanel(upper, upperOutline, WING_T, olive, buff);
  const paintZone = (parent: Object3D, x0: number, x1: number, fore: number, aft: number, period: number, slope: number, bands: [number, number, MeshStandardMaterial][]) => {
    const slant = slope * (fore - aft);
    for (const [width, offset, paint] of bands) {
      const phase = (((offset - (x0 - Math.abs(slant) - period)) % period) + period) % period;
      paintStrips(parent, camoStrips(x0, x1, fore, aft, width, period, slant, phase), WING_T, paint);
    }
  };
  const upperBands: [number, number, MeshStandardMaterial][] = [[0.72, 0.0, tan], [0.64, 0.82, brown], [0.52, 1.56, dgreen]];
  for (const [x0, x1, aft] of [
    [-HALF_SPAN + 0.35, -HALF_SPAN + 2.35, -0.32],
    [-HALF_SPAN + 2.35, -0.56, -0.78],
    [-0.56, 0.56, -0.44],
    [0.56, HALF_SPAN - 2.35, -0.78],
    [HALF_SPAN - 2.35, HALF_SPAN - 0.35, -0.32],
  ] as const) {
    paintZone(upper, x0, x1, 0.82, aft, 2.35, -0.28, upperBands);
  }
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 2.26, 0.44, s * (HALF_SPAN - 1.18), 0, 0.34, olive, buff));
    const r = cocarde(0.68);
    r.rotation.x = -Math.PI / 2;
    add(upper, r, s * (HALF_SPAN - 1.18), WING_T / 2 + 0.005, -0.06);
  }
  exterior.add(upper);

  // --- Lower wing: two halves with gentle dihedral, slightly shorter span, lower ailerons & 4×25 kg bombs ---
  const lowerBands: [number, number, MeshStandardMaterial][] = [[0.68, 0.25, tan], [0.58, 1.10, brown], [0.46, 1.78, dgreen]];
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT_X, LOWER_Y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_OUTER_LEN;
    const outline: [number, number][] = [
      [0, 0.54], [s * (L - 0.28), 0.54], [s * L, 0.26], [s * L, -0.58],
      [s * (L - 2.25), -0.58], [s * (L - 2.25), -1.04], [0, -1.04],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, olive, buff);
    const inA = Math.min(0, s * (L - 2.25));
    const inB = Math.max(0, s * (L - 2.25));
    const outA = Math.min(s * (L - 2.25), s * (L - 0.34));
    const outB = Math.max(s * (L - 2.25), s * (L - 0.34));
    paintZone(half, inA, inB, 0.50, -1.00, 2.30, -0.28, lowerBands);
    paintZone(half, outA, outB, 0.50, -0.56, 2.30, -0.28, lowerBands);
    half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 2.16, 0.42, s * (L - 1.14), 0, 0.58, olive, buff));
    const u = cocarde(0.64);
    u.rotation.x = Math.PI / 2;
    add(half, u, s * (L - 1.15), UNDER_Y, 0.20);

    // 2×25 kg light bombs slung on under-wing racks per side (4 bombs total).
    for (const bx of [1.05, 1.48]) {
      const rack = new Group();
      rack.position.set(s * bx, -0.14, 0.14);
      add(rack, new Mesh(new BoxGeometry(0.06, 0.10, 0.34), steel), 0, 0.06, 0);
      add(rack, new Mesh(new CylinderGeometry(0.065, 0.065, 0.58, 8).rotateX(Math.PI / 2), bombMat), 0, -0.02, 0);
      add(rack, new Mesh(new CylinderGeometry(0.015, 0.065, 0.16, 8).rotateX(-Math.PI / 2), bombMat), 0, -0.02, -0.37);
      add(rack, new Mesh(new CylinderGeometry(0.065, 0.022, 0.18, 8).rotateX(-Math.PI / 2), bombMat), 0, -0.02, 0.38);
      add(rack, new Mesh(new BoxGeometry(0.14, 0.012, 0.12), steel), 0, -0.02, 0.43);
      add(rack, new Mesh(new BoxGeometry(0.012, 0.14, 0.12), steel), 0, -0.02, 0.43);
      half.add(rack);
    }
    exterior.add(half);
  }

  // --- Crisp two-bay parallel interplane struts, splayed cabane struts & bracing wires ---
  const lowerYAt = (x: number) => LOWER_Y + (Math.abs(x) - LOWER_ROOT_X) * Math.tan(DIHEDRAL) + WING_T / 2;
  const uy = UPPER_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    // Splayed steel cabane struts.
    exterior.add(bar(new Vector3(s * 0.44, 0.52, -0.78), new Vector3(s * 0.56, uy, -0.60), 0.026, steel));
    exterior.add(bar(new Vector3(s * 0.44, 0.52, 0.24), new Vector3(s * 0.56, uy, 0.36), 0.026, steel));
    // Two-bay parallel wooden struts at x = ±2.42 and x = ±4.55.
    for (const bx of [2.42, 4.55]) {
      const sx = s * bx;
      const ly = lowerYAt(sx);
      exterior.add(bar(new Vector3(sx, ly, -0.28), new Vector3(sx, uy, -0.60), 0.032, wood));
      exterior.add(bar(new Vector3(sx, ly, 0.72), new Vector3(sx, uy, 0.40), 0.032, wood));
    }
    // Cross-bracing flying & landing wires in both bays.
    for (const [x0, x1] of [[0.56, 2.42], [2.42, 4.55]]) {
      const y0 = x0 < 1 ? LOWER_Y + WING_T / 2 : lowerYAt(x0);
      const y1 = lowerYAt(x1);
      exterior.add(bar(new Vector3(s * x0, y0, -0.28), new Vector3(s * x1, uy, -0.60), 0.008, wire, 3));
      exterior.add(bar(new Vector3(s * x0, uy, -0.60), new Vector3(s * x1, y1, -0.28), 0.008, wire, 3));
      exterior.add(bar(new Vector3(s * x0, y0, 0.72), new Vector3(s * x1, uy, 0.40), 0.008, wire, 3));
      exterior.add(bar(new Vector3(s * x0, uy, 0.40), new Vector3(s * x1, y1, 0.72), 0.008, wire, 3));
    }
  }

  // --- Tail: wide tailplane, graceful curved triangular Salmson fin & rounded French tricolour rudder ---
  const tail = new Group();
  tail.position.set(0, 0.18, 0);
  const tailplane: [number, number][] = [
    [-0.24, -4.18], [0.24, -4.18], [1.62, -4.58], [1.80, -4.90],
    [1.80, -HINGE_Z], [-1.80, -HINGE_Z], [-1.80, -4.90], [-1.62, -4.58],
  ];
  tail.add(new Mesh(slab(tailplane, 0.05), olive));
  add(tail, new Mesh(slab(tailplane, 0.004), buff), 0, -0.029, 0);
  paintStrips(tail, camoStrips(-1.45, 1.45, -4.60, -HINGE_Z + 0.04, 0.56, 1.55, -0.24, 0.15), 0.05, tan);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.72, 0.52, s * 0.90, 0, HINGE_Z, olive, buff, 0.042));
  exterior.add(tail);

  // Graceful curved triangular fixed vertical fin (signature Salmson profile!).
  const fin: [number, number][] = [
    [-HINGE_Z, 0.18], [-4.00, 0.24], [-4.38, 0.42], [-4.72, 0.66], [-5.02, 0.94], [-HINGE_Z, 1.08],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.048), dgreen));
  const ventralFin: [number, number][] = [[-HINGE_Z, 0.02], [-4.45, 0.00], [-HINGE_Z, -0.20]];
  exterior.add(new Mesh(sideSlab(ventralFin, 0.042), buff));

  // Rounded French tricolour rudder (blue at hinge, white middle, red trailing edge).
  const RUDDER_DEPTH = 0.62;
  const rudderOutline: [number, number][] = [
    [0, -0.22], [0.34, -0.20], [0.56, 0.02], [0.62, 0.42], [0.56, 0.84], [0.36, 1.12], [0.12, 1.18], [0, 1.08],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [FR_BLUE, WHITE, FR_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.044), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage cocardes placed 5 mm proud of the tapering rear flanks (between z = 1.30 and 3.25).
  for (const s of [-1, 1]) {
    const r = cocarde(0.32);
    r.rotation.y = Math.atan2(s, 0.087);
    add(exterior, r, s * 0.345, 0.09, 2.65);
  }

  // --- Fixed undercarriage: matches spec gear.mainWheel [0.92, -1.58, -0.82] ---
  const AXLE = new Vector3(0, -1.21, -0.82);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.42, -0.40, -1.32), new Vector3(s * 0.78, AXLE.y, AXLE.z), 0.032, wood));
    exterior.add(bar(new Vector3(s * 0.42, -0.40, -0.26), new Vector3(s * 0.78, AXLE.y, AXLE.z), 0.032, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.37, 0.37, 0.11, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.92, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.28, 0.28, 0.12, 14).rotateZ(Math.PI / 2), olive), s * 0.92, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.96, AXLE.y, AXLE.z), new Vector3(0.96, AXLE.y, AXLE.z), 0.032, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.58, 5.05].
  exterior.add(bar(new Vector3(0, -0.08, 4.55), new Vector3(0, -0.56, 5.05), 0.026, wood));
  exterior.add(bar(new Vector3(0, -0.16, 5.08), new Vector3(0, -0.40, 4.92), 0.018, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x483828));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.43, 0.33);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- All 8 hit zones (7 core zones + hit_gunner) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 1.04, 1.04, 1.15, 0, NOSE_Y, -1.92);
  hit('pilot', 0.56, 0.85, 0.66, 0, 0.50, pilotZ);
  hit('gunner', 0.62, 0.92, 0.76, 0, 0.54, gunnerZ);
  hit('fuel', 0.78, 0.58, 0.72, 0, 0.08, -0.88);
  add(root, stackedWingHit('hit_wing_L', 2, 5.45, 1.95, 1.85, hitMat), -3.15, 0.38, -0.04);
  add(root, stackedWingHit('hit_wing_R', 2, 5.45, 1.95, 1.85, hitMat), 3.15, 0.38, -0.04);
  hit('tail', 3.65, 1.50, 1.55, 0, 0.42, 5.15);
  hit('fuselage', 0.96, 1.02, 6.20, 0, 0.08, 1.65);

  root.add(exterior, cockpit, eye);
  return root;
}

/**
 * 12-sided cross-section blending smoothly from circular (`roundness = 1`, Salmson 9Z nose)
 * to flat-sided oval-decked (`roundness ~ 0.45`, aft fuselage), anticlockwise from behind (+Z).
 */
function salmsonStation(z: number, hw: number, bottom: number, top: number, roundness: number): LoftStation {
  const cy = (bottom + top) / 2;
  const ry = (top - bottom) / 2;
  const points: [number, number][] = [];
  for (let k = 0; k < 12; k++) {
    const a = -Math.PI / 2 + (k + 0.5) * ((Math.PI * 2) / 12);
    const cx = Math.cos(a);
    const sy = Math.sin(a);
    // Superellipse exponent smoothly transitions circle (p=2) to flat-sided oval-box (p>2).
    const px = Math.sign(cx) * Math.pow(Math.abs(cx), 0.5 + 0.5 * roundness);
    const py = Math.sign(sy) * Math.pow(Math.abs(sy), 0.72 + 0.28 * roundness);
    points.push([px * hw, cy + py * ry]);
  }
  return { z, points };
}

/** Approximate fuselage upper decking height at z (matching the loft stations above). */
function fuselageTopAt(z: number): number {
  const topScale = Math.pow(Math.sin((5.5 * Math.PI) / 12), 0.85);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  if (z <= -0.68) return lerp(0.60, 0.58, (z + 1.62) / 0.94) * topScale;
  if (z <= 1.30) {
    const t = (z + 0.68) / 1.98;
    const bottom = lerp(-0.42, -0.40, t);
    const top = lerp(0.58, 0.56, t);
    return (bottom + top) / 2 + ((top - bottom) / 2) * topScale;
  }
  const t = (z - 1.30) / 1.95;
  const bottom = lerp(-0.40, -0.24, t);
  const top = lerp(0.56, 0.40, t);
  return (bottom + top) / 2 + ((top - bottom) / 2) * topScale;
}

/** French cocarde: red outside, white, blue centre. Faces +Z. */
function cocarde(radius: number): Group {
  return roundel([
    [radius, FR_RED],
    [radius * 0.66, WHITE],
    [radius * 0.33, FR_BLUE],
  ]);
}
