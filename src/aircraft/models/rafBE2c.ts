import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildGunnerRing, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Royal Aircraft Factory B.E.2c (1914), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 11.28 m (±5.64 m), length 8.31 m.
 * Iconic early-war British reconnaissance biplane ("Quirk"):
 *   - Equal-span two-bay biplane wings with positive stagger and 3.5° dihedral.
 *   - Exposed RAF 1a air-cooled V8 engine with sculpted aluminium sump cowl,
 *     4-blade wooden tractor propeller, and twin tall vertical exhaust pipes
 *     rising straight up past the upper wing.
 *   - Infamous inverted crew layout: observer sits in FRONT under the upper wing
 *     centre section with a pillar-mounted .303 Lewis (`gunner_1`, `gun_ring_1`,
 *     `gun_pivot_1`); pilot sits AFT behind the trailing edge.
 *   - Semi-circular RAF horizontal tailplane, curved triangular fin, and tall
 *     rounded red-white-blue striped rudder.
 *   - Plain V-strut undercarriage and 4×25 kg under-wing bomb racks.
 */

const PC10 = 0x766e4c; // early RFC khaki-tan doped linen (lighter than late-war RE.8)
const LINEN = 0xd8ccb0; // clear-doped cream linen underside
const METAL = 0x909490; // sculpted aluminium nose sump cowling
const WOOD = 0x7f5832;
const STEEL = 0x2b2b2b;
const EXHAUST = 0x3b322b;
const RFC_BLUE = 0x1b3a7a;
const RFC_RED = 0xa82424;
const WHITE = 0xf1efe8;

const HINGE_Z = 4.96;
/** Pilot eye position sits in the REAR cockpit behind the upper wing trailing edge. */
const EYE = new Vector3(0, 0.78, 0.64);
/** Observer sits forward under the upper wing centre section. */
const OBSERVER_Z = -0.34;

const UPPER_Y = 1.12;
const LOWER_Y = -0.40;
const WING_T = 0.068;
const UNDER_Y = -WING_T / 2 - 0.008;
const DIHEDRAL = (3.5 * Math.PI) / 180;
const CENTRE_HALF = 0.44;
const NOSE_Y = 0.10;
const HALF_SPAN = 5.64; // 11.28 m equal-span wings

export function createRAFBE2c(): Group {
  const root = new Group();
  root.name = 'raf-be2c';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x363226 });
  const metal = mat(METAL, { metalness: 0.46, roughness: 0.44 });
  const wood = mat(WOOD, { roughness: 0.62 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const exhaustMat = mat(EXHAUST, { metalness: 0.55, roughness: 0.45 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Fuselage: long, narrow slab-sided RAF body with aluminium nose sump cowl ---
  const fuselage: LoftStation[] = [
    station(-2.64, 0.31, -0.26, 0.36),
    station(-1.45, 0.39, -0.38, 0.44),
    station(1.20, 0.39, -0.38, 0.44),
    station(3.20, 0.25, -0.22, 0.34),
    station(HINGE_Z, 0.04, -0.04, 0.16),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? METAL : undersideEdge(edge) ? LINEN : PC10));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Curved rear turtle-decking behind the pilot's cockpit.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.64 * fuselageHalfWidth(z) + 0.006;
    const y0 = fuselageTop(z) - 0.01;
    return {
      z,
      points: [
        [w, y0],
        [0.86 * w, y0 + 0.62 * h],
        [0.36 * w, y0 + h],
        [-0.36 * w, y0 + h],
        [-0.86 * w, y0 + 0.62 * h],
        [-w, y0],
      ],
    };
  };
  exterior.add(new Mesh(loft([deck(1.00, 0), deck(1.20, 0.12), deck(2.60, 0.09), deck(3.80, 0)], () => PC10), mat(0xffffff, { vertexColors: true })));

  // --- Rear pilot cockpit, leather coaming & windscreen ---
  const pilotZ = EYE.z + 0.08;
  const pilotHole = new Mesh(new CircleGeometry(0.28, 14), mat(0x151310));
  pilotHole.rotation.x = -Math.PI / 2;
  add(exterior, pilotHole, 0, 0.444, pilotZ);
  const pilotRim = new Mesh(new RingGeometry(0.28, 0.33, 14), leather);
  pilotRim.rotation.x = -Math.PI / 2;
  add(exterior, pilotRim, 0, 0.448, pilotZ);

  const screen = new Mesh(
    new BoxGeometry(0.32, 0.13, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.35;
  add(exterior, screen, 0, 0.52, pilotZ - 0.30);

  // --- Forward observer cockpit under upper wing + flexible .303 Lewis mount (`gunner_1`) ---
  const obsHole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  obsHole.rotation.x = -Math.PI / 2;
  add(exterior, obsHole, 0, 0.444, OBSERVER_Z);
  const obsTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, 0.46, OBSERVER_Z),
    facing: 'rear',
    label: 'Observer Gun',
    yawHalfArc: 145,
    pitchMin: -12,
    pitchMax: 80,
    ringRadius: 0.31,
    twin: false,
    jacket: 0x453524,
    steel,
  });
  exterior.add(obsTurret.visual);
  root.add(obsTurret.anchor);

  // --- Exposed RAF 1a air-cooled V8 engine, sump scoop & 4-blade tractor propeller ---
  add(exterior, new Mesh(new BoxGeometry(0.46, 0.36, 0.22), metal), 0, -0.06, -2.66);
  add(exterior, new Mesh(new BoxGeometry(0.38, 0.26, 0.04), mat(0x1c1c1c, { roughness: 0.85 })), 0, -0.07, -2.76);
  // Exposed air-cooled V8 cylinder banks angled outward on either side of the nose.
  for (const s of [-1, 1]) {
    const bank = new Mesh(new BoxGeometry(0.16, 0.28, 0.92), steel);
    bank.position.set(s * 0.24, 0.40, -1.96);
    bank.rotation.z = -s * 0.48;
    exterior.add(bank);
    // Individual finned cylinder heads poking up.
    for (let c = 0; c < 4; c++) {
      const cyl = new Mesh(new CylinderGeometry(0.055, 0.058, 0.18, 7), steel);
      cyl.position.set(s * 0.29, 0.50, -2.28 + c * 0.21);
      cyl.rotation.z = -s * 0.48;
      exterior.add(cyl);
    }
  }
  // Upper streamlined crank/intake duct fairing between cylinder banks.
  add(exterior, new Mesh(new BoxGeometry(0.24, 0.14, 1.02), metal), 0, 0.46, -1.96);

  // --- Signature tall vertical twin exhaust pipes discharging straight above the upper wing ---
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    // Collector manifold along V8 outer bank.
    exterior.add(bar(new Vector3(s * 0.38, 0.46, -2.38), new Vector3(s * 0.38, 0.48, -1.56), 0.030, exhaustMat, 6));
    // Straight vertical exhaust chimney rising cleanly above upper wing!
    const topPos = new Vector3(s * 0.42, 1.56, -1.48);
    exterior.add(bar(new Vector3(s * 0.38, 0.48, -1.56), new Vector3(s * 0.41, 0.92, -1.52), 0.036, exhaustMat, 6));
    exterior.add(bar(new Vector3(s * 0.41, 0.92, -1.52), topPos, 0.036, exhaustMat, 6));
    const tip = new Vector3(s * 0.42, 1.62, -1.30);
    exterior.add(bar(topPos, tip, 0.038, exhaustMat, 6));
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.copy(tip).add(new Vector3(0, 0.02, 0.04));
    exterior.add(exhaust);
  }

  // 4-blade fixed-pitch wooden tractor propeller.
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.75);
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.088, 0.105, 0.14, 8).rotateX(Math.PI / 2), steel), 0, 0, 0);
  for (let i = 0; i < 4; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const blade = new Mesh(new BoxGeometry(0.14, 1.12, 0.042), wood);
    blade.position.y = 0.62;
    blade.rotation.y = -0.25;
    arm.add(blade);
    propeller.add(arm);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.20, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Equal-span two-bay biplane wings (11.28 m -> ±5.64 m, positive stagger, 3.5° dihedral) ---
  const upperCentre = new Group();
  upperCentre.position.y = UPPER_Y;
  const centreOutline: [number, number][] = [
    [-CENTRE_HALF - 0.01, 1.12], [CENTRE_HALF + 0.01, 1.12],
    [CENTRE_HALF + 0.01, -0.44], [0.34, -0.44],
    [0.24, -0.10], [-0.24, -0.10],
    [-0.34, -0.44], [-CENTRE_HALF - 0.01, -0.44],
  ];
  wingPanel(upperCentre, centreOutline, WING_T, pc10, linen);
  exterior.add(upperCentre);

  const outerSpan = (HALF_SPAN - CENTRE_HALF) / Math.cos(DIHEDRAL);
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * CENTRE_HALF, UPPER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = outerSpan;
    const outline: [number, number][] = [
      [0, 1.12], [s * (L - 0.34), 1.12], [s * L, 0.80], [s * L, -0.02],
      [s * (L - 2.08), -0.02], [s * (L - 2.08), -0.44], [0, -0.44],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 2.02, 0.42, s * (L - 1.04), 0, 0.02, pc10, linen, 0.044));
    const r = rfcRoundel(0.62);
    r.rotation.x = -Math.PI / 2;
    add(panel, r, s * (L - 1.18), WING_T / 2 + 0.004, -0.34);
    exterior.add(panel);
  }

  // Lower wing (equal 11.28 m span, positive stagger ~0.58 m aft).
  const lowerRootX = 0.39;
  const lowerOuterSpan = (HALF_SPAN - lowerRootX) / Math.cos(DIHEDRAL);
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * lowerRootX, LOWER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = lowerOuterSpan;
    const outline: [number, number][] = [
      [0, 0.54], [s * (L - 0.34), 0.54], [s * L, 0.22], [s * L, -0.58],
      [s * (L - 2.08), -0.58], [s * (L - 2.08), -0.98], [0, -0.98],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 2.02, 0.40, s * (L - 1.04), 0, 0.58, pc10, linen, 0.044));
    const u = rfcRoundel(0.58);
    u.rotation.x = Math.PI / 2;
    add(panel, u, s * (L - 1.18), UNDER_Y, 0.16);
    exterior.add(panel);
  }

  // --- Cabane struts, two-bay interplane struts & rigging wires ---
  const upperYAt = (x: number) => UPPER_Y + Math.max(0, Math.abs(x) - CENTRE_HALF) * Math.tan(DIHEDRAL) - WING_T / 2;
  const lowerYAt = (x: number) => LOWER_Y + Math.max(0, Math.abs(x) - lowerRootX) * Math.tan(DIHEDRAL) + WING_T / 2;
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.38, 0.43, -0.94), new Vector3(s * 0.44, upperYAt(0.44), -0.88), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.38, 0.43, -0.10), new Vector3(s * 0.44, upperYAt(0.44), -0.06), 0.024, steel));

    for (const bx of [2.15, 4.10]) {
      const sx = s * bx;
      const ly = lowerYAt(bx);
      const uy = upperYAt(bx);
      exterior.add(bar(new Vector3(sx, ly, -0.34), new Vector3(sx, uy, -0.88), 0.028, wood));
      exterior.add(bar(new Vector3(sx, ly, 0.50), new Vector3(sx, uy, -0.06), 0.028, wood));
    }

    for (const [x0, x1] of [[0.44, 2.15], [2.15, 4.10]]) {
      for (const [zl, zu] of [[-0.34, -0.88], [0.50, -0.06]]) {
        exterior.add(bar(new Vector3(s * x0, lowerYAt(x0), zl), new Vector3(s * x1, upperYAt(x1), zu), 0.007, wire, 3));
        exterior.add(bar(new Vector3(s * x0, upperYAt(x0), zu), new Vector3(s * x1, lowerYAt(x1), zl), 0.007, wire, 3));
      }
    }
  }

  // --- Under-wing bomb racks carrying 4×25 kg light bombs ---
  const bombMat = mat(0x3a3d34, { metalness: 0.35, roughness: 0.55 });
  for (const s of [-1, 1]) {
    for (const bx of [0.82, 1.16]) {
      const by = lowerYAt(bx) - WING_T - 0.10;
      exterior.add(bar(new Vector3(s * bx, by + 0.08, 0.06), new Vector3(s * bx, by, 0.06), 0.011, steel, 4));
      add(exterior, new Mesh(new CylinderGeometry(0.030, 0.042, 0.42, 7).rotateX(Math.PI / 2), bombMat), s * bx, by, 0.08);
      add(exterior, new Mesh(new BoxGeometry(0.08, 0.08, 0.07), bombMat), s * bx, by, 0.28);
    }
  }

  // --- Tail: classic semi-circular B.E.2c tailplane, curved dorsal fin & rounded tricolour rudder ---
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.30, -3.86], [0.30, -3.86], [1.18, -4.14], [1.56, -4.56], [1.62, -4.92],
    [-1.62, -4.92], [-1.56, -4.56], [-1.18, -4.14],
  ];
  tail.add(new Mesh(slab(tailplane, 0.046), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.027, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.48, 0.48, s * 0.80, 0, 4.92, pc10, linen, 0.038));
  exterior.add(tail);

  // Curved triangular dorsal fin.
  const fin: [number, number][] = [[-HINGE_Z, 0.16], [-3.86, 0.18], [-4.38, 0.62], [-4.84, 0.94], [-HINGE_Z, 0.98]];
  exterior.add(new Mesh(sideSlab(fin, 0.046), pc10));

  // Rounded RFC rudder (HINGE_Z 4.96 + 0.60 = 5.56 -> length 8.31 m from nose tip -2.75).
  const RUDDER_DEPTH = 0.60;
  const rudderOutline: [number, number][] = [
    [0, -0.26], [0.30, -0.26], [0.54, 0.0], [0.60, 0.40], [0.50, 0.86], [0.24, 1.06], [0, 1.00],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RFC_RED, WHITE, RFC_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.042), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage roundels on the tapering rear sides.
  for (const s of [-1, 1]) {
    const r = rfcRoundel(0.29);
    r.rotation.y = Math.atan2(s, 0.070);
    add(exterior, r, s * 0.302, 0.08, 2.55);
  }

  // --- Undercarriage: plain V-strut gear matching spec gear.mainWheel [0.80, -1.52, -0.78] ---
  const AXLE = new Vector3(0, -1.18, -0.78);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.36, -0.37, -1.28), new Vector3(s * 0.66, AXLE.y, AXLE.z), 0.028, wood));
    exterior.add(bar(new Vector3(s * 0.36, -0.37, -0.28), new Vector3(s * 0.66, AXLE.y, AXLE.z), 0.028, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.80, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.11, 14).rotateZ(Math.PI / 2), pc10), s * 0.80, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.84, AXLE.y, AXLE.z), new Vector3(0.84, AXLE.y, AXLE.z), 0.028, steel));
  // Tail skid matching spec gear.tail [0, -0.58, 4.86].
  exterior.add(bar(new Vector3(0, -0.14, 4.38), new Vector3(0, -0.56, 4.86), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.20, 4.86), new Vector3(0, -0.40, 4.70), 0.014, steel));

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.38, 0.32);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (7 core zones + hit_gunner) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.86, 0.94, 1.32, 0, NOSE_Y, -2.00);
  hit('pilot', 0.52, 0.84, 0.62, 0, 0.48, pilotZ);
  hit('gunner', 0.56, 0.88, 0.68, 0, 0.48, OBSERVER_Z);
  hit('fuel', 0.68, 0.52, 0.62, 0, 0.04, -0.92);
  add(root, stackedWingHit('hit_wing_L', 2, 5.2, 1.80, 1.85, hitMat), -3.02, 0.40, -0.12);
  add(root, stackedWingHit('hit_wing_R', 2, 5.2, 1.80, 1.85, hitMat), 3.02, 0.40, -0.12);
  hit('tail', 3.25, 1.40, 1.40, 0, 0.35, 4.92);
  hit('fuselage', 0.82, 0.86, 5.8, 0, 0.06, 1.50);

  root.add(exterior, cockpit, eye);
  return root;
}

function fuselageTop(z: number): number {
  if (z < 1.20) return 0.44;
  if (z < 3.20) return 0.44 - (0.10 * (z - 1.20)) / 2.00;
  return 0.34 - (0.18 * (z - 3.20)) / (HINGE_Z - 3.20);
}

function fuselageHalfWidth(z: number): number {
  if (z < 1.20) return 0.39;
  if (z < 3.20) return 0.39 - (0.14 * (z - 1.20)) / 2.00;
  return 0.25 - (0.21 * (z - 3.20)) / (HINGE_Z - 3.20);
}

function rfcRoundel(radius: number): Group {
  return roundel([
    [radius, RFC_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RFC_RED],
  ]);
}
