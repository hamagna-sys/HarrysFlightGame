import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildGunnerRing, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Royal Aircraft Factory RE.8 ("Harry Tate", 1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 12.98 m upper (±6.49 m) / 9.93 m lower (±4.965 m), length 8.50 m.
 * Unmistakable "Harry Tate" reconnaissance profile:
 *   - Towering curved "cow-horn" over-wing exhaust stacks sweeping up from the RAF 4a
 *     air-cooled V12 cylinder banks and arching back over the upper wing.
 *   - Blunt sculpted aluminium air-scoop V12 nose cowling with 4-blade wooden tractor propeller.
 *   - Dramatic unequal-span two-bay biplane wings with 3.5° dihedral and outward overhang
 *     bracing struts supporting the wide upper wingtips.
 *   - Tandem open cockpits: pilot forward with an external port-flank synchronised .303 Vickers;
 *     observer aft on an animated .303 Lewis Scarff ring (`gunner_1`, `gun_ring_1`, `gun_pivot_1`).
 *   - Classic RAF angular dorsal fin, ventral under-tail fin, and red-white-blue striped rudder.
 */

const PC10 = 0x514d36; // RFC PC10 olive-brown dope
const LINEN = 0xd7cba6; // clear-doped linen underside
const METAL = 0x898d88; // sculpted aluminium V12 nose cowling
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const EXHAUST = 0x3b322b; // heat-darkened iron cow-horn exhaust stacks
const RFC_BLUE = 0x1b3a7a;
const RFC_RED = 0xa82424;
const WHITE = 0xf1efe8;

const HINGE_Z = 5.02;
/** Pilot eye position sits directly at the upper wing trailing-edge cutout. */
const EYE = new Vector3(0, 0.79, 0.22);

const UPPER_Y = 1.12;
const LOWER_Y = -0.41;
const WING_T = 0.070;
const UNDER_Y = -WING_T / 2 - 0.008;
const DIHEDRAL = (3.5 * Math.PI) / 180;
const CENTRE_HALF = 0.48;
const NOSE_Y = 0.14;

export function createRAFRE8(): Group {
  const root = new Group();
  root.name = 'raf-re8';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x363226 });
  const metal = mat(METAL, { metalness: 0.45, roughness: 0.45 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const exhaustMat = mat(EXHAUST, { metalness: 0.55, roughness: 0.45 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Fuselage: deep boxy RAF fuselage with sculpted metal V12 nose cowling ---
  const fuselage: LoftStation[] = [
    station(-2.72, 0.36, -0.28, 0.40),
    station(-1.60, 0.44, -0.42, 0.50),
    station(1.56, 0.44, -0.42, 0.50),
    station(3.30, 0.30, -0.26, 0.38),
    station(HINGE_Z, 0.04, -0.02, 0.18),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? METAL : undersideEdge(edge) ? LINEN : PC10));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Low rounded aft decking fairing tapering behind the rear gunner cockpit.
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
  exterior.add(new Mesh(loft([deck(1.54, 0), deck(1.72, 0.09), deck(2.42, 0.06), deck(3.22, 0)], () => PC10), mat(0xffffff, { vertexColors: true })));

  // --- Forward pilot cockpit, leather rim & windscreen ---
  const pilotZ = EYE.z + 0.08;
  const pilotHole = new Mesh(new CircleGeometry(0.31, 14), mat(0x151310));
  pilotHole.rotation.x = -Math.PI / 2;
  add(exterior, pilotHole, 0, 0.504, pilotZ);
  const pilotRim = new Mesh(new RingGeometry(0.31, 0.36, 14), leather);
  pilotRim.rotation.x = -Math.PI / 2;
  add(exterior, pilotRim, 0, 0.508, pilotZ);

  const screen = new Mesh(
    new BoxGeometry(0.34, 0.15, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.35;
  add(exterior, screen, 0, 0.58, pilotZ - 0.34);

  // --- Rear observer cockpit & animated single-Lewis Scarff ring (`gunner_1`, `gun_ring_1`, `gun_pivot_1`) ---
  const gunnerZ = 1.16;
  const obsHole = new Mesh(new CircleGeometry(0.35, 14), mat(0x151310));
  obsHole.rotation.x = -Math.PI / 2;
  add(exterior, obsHole, 0, 0.504, gunnerZ);
  const rearTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, 0.52, gunnerZ),
    facing: 'rear',
    label: 'Rear Gunner',
    yawHalfArc: 135,
    pitchMin: -20,
    pitchMax: 80,
    ringRadius: 0.37,
    twin: false,
    jacket: 0x453524,
    steel,
  });
  exterior.add(rearTurret.visual);
  root.add(rearTurret.anchor);

  // --- Forward synchronised .303 Vickers mounted externally on the PORT flank (classic RE.8 detail!) ---
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 1.46, 7).rotateX(Math.PI / 2), steel), -0.45, 0.44, -1.42);
  add(exterior, new Mesh(new BoxGeometry(0.10, 0.11, 0.30), steel), -0.45, 0.45, -0.54);
  add(exterior, new Mesh(new BoxGeometry(0.06, 0.06, 0.44), metal), -0.43, 0.37, -1.00); // external mounting bracket
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(-0.45, 0.44, -2.20);
  exterior.add(muzzle);

  // --- Blunt sculpted RAF 4a air-cooled V12 nose cowling, big air scoop & 4-blade propeller ---
  // Prominent forward air-cooling scoop beneath the prop shaft feeding the V12 cylinders.
  add(exterior, new Mesh(new BoxGeometry(0.56, 0.44, 0.24), metal), 0, -0.06, -2.74);
  add(exterior, new Mesh(new BoxGeometry(0.46, 0.32, 0.04), mat(0x1c1c1c, { roughness: 0.85 })), 0, -0.08, -2.85);
  // Sculpted sloped upper engine cowling hump covering the RAF 4a V12 banks.
  const v12Cowl: LoftStation[] = [
    { z: -2.72, points: [[0.20, 0.34], [0.16, 0.44], [-0.16, 0.44], [-0.20, 0.34]] },
    { z: -2.25, points: [[0.29, 0.40], [0.22, 0.56], [-0.22, 0.56], [-0.29, 0.40]] },
    { z: -1.60, points: [[0.30, 0.44], [0.22, 0.57], [-0.22, 0.57], [-0.30, 0.44]] },
    { z: -1.25, points: [[0.26, 0.48], [0.18, 0.52], [-0.18, 0.52], [-0.26, 0.48]] },
  ];
  exterior.add(new Mesh(loft(v12Cowl, () => METAL), mat(0xffffff, { vertexColors: true, metalness: 0.45, roughness: 0.45 })));
  for (const s of [-1, 1]) {
    // Exposed air-cooled V12 cylinder fin banks peeking through the side cowling slots.
    add(exterior, new Mesh(new BoxGeometry(0.10, 0.18, 0.96), steel), s * 0.33, 0.38, -2.10);
  }

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.84);
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.095, 0.115, 0.16, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.0);
  for (let i = 0; i < 4; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const blade = new Mesh(new BoxGeometry(0.15, 1.16, 0.044), wood);
    blade.position.y = 0.66;
    blade.rotation.y = -0.26;
    arm.add(blade);
    propeller.add(arm);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.24, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Signature tall curved "cow-horn" over-wing exhaust stacks (unmistakable RE.8 hallmark!) ---
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    // Horizontal exhaust collector rail along the V12 cylinder bank.
    exterior.add(bar(new Vector3(s * 0.40, 0.42, -2.54), new Vector3(s * 0.41, 0.44, -1.78), 0.036, exhaustMat, 7));
    // Sweeping curved cow-horn riser climbing ahead of and cleanly over the upper wing!
    const hornPts = [
      new Vector3(s * 0.41, 0.44, -1.80),
      new Vector3(s * 0.50, 0.78, -1.58),
      new Vector3(s * 0.56, 1.18, -1.38),
      new Vector3(s * 0.58, 1.44, -1.04),
      new Vector3(s * 0.60, 1.50, -0.58),
      new Vector3(s * 0.63, 1.46, -0.06),
      new Vector3(s * 0.65, 1.38, 0.30),
    ];
    for (let k = 0; k < hornPts.length - 1; k++) {
      exterior.add(bar(hornPts[k], hornPts[k + 1], 0.044, exhaustMat, 7));
    }
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.copy(hornPts[hornPts.length - 1]).add(new Vector3(0, 0, 0.04));
    exterior.add(exhaust);
  }

  // --- Unequal-span two-bay biplane wings (upper 12.98 m -> ±6.49 m, lower 9.93 m -> ±4.965 m) ---
  const UPPER_HALF_SPAN = 6.49;
  const LOWER_HALF_SPAN = 4.965;
  const upperCentre = new Group();
  upperCentre.position.y = UPPER_Y;
  const centreOutline: [number, number][] = [
    [-CENTRE_HALF - 0.01, 1.22], [CENTRE_HALF + 0.01, 1.22],
    [CENTRE_HALF + 0.01, -0.46], [0.36, -0.46],
    [0.26, -0.06], [-0.26, -0.06],
    [-0.36, -0.46], [-CENTRE_HALF - 0.01, -0.46],
  ];
  wingPanel(upperCentre, centreOutline, WING_T, pc10, linen);
  exterior.add(upperCentre);

  const upperOuterSpan = (UPPER_HALF_SPAN - CENTRE_HALF) / Math.cos(DIHEDRAL);
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * CENTRE_HALF, UPPER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = upperOuterSpan;
    const outline: [number, number][] = [
      [0, 1.22], [s * (L - 0.28), 1.22], [s * L, 0.94], [s * L, -0.02],
      [s * (L - 2.35), -0.02], [s * (L - 2.35), -0.46], [0, -0.46],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 2.28, 0.44, s * (L - 1.16), 0, 0.02, pc10, linen, 0.048));
    const r = rfcRoundel(0.66);
    r.rotation.x = -Math.PI / 2;
    add(panel, r, s * (L - 1.25), WING_T / 2 + 0.004, -0.44);
    exterior.add(panel);
  }

  // Shorter lower wing (9.93 m span -> ±4.965 m), 0.56 m positive stagger aft, 3.5° dihedral.
  const lowerRootX = 0.44;
  const lowerOuterSpan = (LOWER_HALF_SPAN - lowerRootX) / Math.cos(DIHEDRAL);
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * lowerRootX, LOWER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = lowerOuterSpan;
    const outline: [number, number][] = [
      [0, 0.66], [s * (L - 0.24), 0.66], [s * L, 0.42], [s * L, -0.54],
      [s * (L - 1.78), -0.54], [s * (L - 1.78), -0.96], [0, -0.96],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, pc10, linen);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 1.72, 0.42, s * (L - 0.88), 0, 0.54, pc10, linen, 0.048));
    const u = rfcRoundel(0.60);
    u.rotation.x = Math.PI / 2;
    add(panel, u, s * (L - 0.98), UNDER_Y, 0.12);
    exterior.add(panel);
  }

  // --- Cabane struts, two-bay interplane struts, outward overhang struts & wire bracing ---
  const upperYAt = (x: number) => UPPER_Y + Math.max(0, Math.abs(x) - CENTRE_HALF) * Math.tan(DIHEDRAL) - WING_T / 2;
  const lowerYAt = (x: number) => LOWER_Y + Math.max(0, Math.abs(x) - lowerRootX) * Math.tan(DIHEDRAL) + WING_T / 2;
  for (const s of [-1, 1]) {
    // Forward & aft cabane struts supporting the upper centre section.
    exterior.add(bar(new Vector3(s * 0.43, 0.49, -1.04), new Vector3(s * 0.48, UPPER_Y - WING_T / 2, -0.98), 0.026, steel));
    exterior.add(bar(new Vector3(s * 0.43, 0.49, -0.14), new Vector3(s * 0.48, UPPER_Y - WING_T / 2, -0.08), 0.026, steel));

    // Two-bay wooden interplane struts at x = ±2.45 m and x = ±4.55 m.
    for (const bx of [2.45, 4.55]) {
      const sx = s * bx;
      const ly = lowerYAt(bx);
      const uy = upperYAt(bx);
      exterior.add(bar(new Vector3(sx, ly, -0.42), new Vector3(sx, uy, -0.98), 0.032, wood));
      exterior.add(bar(new Vector3(sx, ly, 0.46), new Vector3(sx, uy, -0.10), 0.032, wood));
    }

    // Outward diagonal overhang bracing struts supporting the wide upper wingtips!
    const lyOut = lowerYAt(4.55);
    const uyTip = upperYAt(5.82);
    exterior.add(bar(new Vector3(s * 4.55, lyOut, -0.42), new Vector3(s * 5.82, uyTip, -0.96), 0.026, wood));
    exterior.add(bar(new Vector3(s * 4.55, lyOut, 0.46), new Vector3(s * 5.82, uyTip, -0.10), 0.026, wood));

    // Two-bay flying and landing wires.
    for (const [x0, x1] of [[0.48, 2.45], [2.45, 4.55]]) {
      for (const [zl, zu] of [[-0.42, -0.98], [0.46, -0.10]]) {
        exterior.add(bar(new Vector3(s * x0, lowerYAt(x0), zl), new Vector3(s * x1, upperYAt(x1), zu), 0.008, wire, 3));
        exterior.add(bar(new Vector3(s * x0, upperYAt(x0), zu), new Vector3(s * x1, lowerYAt(x1), zl), 0.008, wire, 3));
      }
    }
  }

  // --- Under-wing bomb racks carrying 4×25 kg light bombs ---
  const bombMat = mat(0x3a3d34, { metalness: 0.35, roughness: 0.55 });
  for (const s of [-1, 1]) {
    for (const bx of [0.84, 1.18]) {
      const by = lowerYAt(bx) - WING_T - 0.10;
      exterior.add(bar(new Vector3(s * bx, by + 0.08, 0.02), new Vector3(s * bx, by, 0.02), 0.012, steel, 4));
      add(exterior, new Mesh(new CylinderGeometry(0.032, 0.045, 0.46, 7).rotateX(Math.PI / 2), bombMat), s * bx, by, 0.04);
      add(exterior, new Mesh(new BoxGeometry(0.09, 0.09, 0.08), bombMat), s * bx, by, 0.26);
    }
  }

  // --- Tail: classic RAF tailplane, angular dorsal fin, ventral under-fin & striped rudder ---
  const tail = new Group();
  tail.position.set(0, 0.18, 0);
  const tailplane: [number, number][] = [
    [-0.24, -4.02], [0.24, -4.02], [1.62, -4.46], [1.74, -4.74],
    [1.74, -4.98], [-1.74, -4.98], [-1.74, -4.74], [-1.62, -4.46],
  ];
  tail.add(new Mesh(slab(tailplane, 0.050), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.029, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.64, 0.52, s * 0.88, 0, 4.98, pc10, linen, 0.042));
  exterior.add(tail);

  // Classic RAF angular dorsal fin + ventral under-tail fin.
  const fin: [number, number][] = [[-HINGE_Z, 0.18], [-4.02, 0.20], [-4.45, 0.72], [-4.86, 1.04], [-HINGE_Z, 1.06]];
  exterior.add(new Mesh(sideSlab(fin, 0.050), pc10));
  const ventralFin: [number, number][] = [[-HINGE_Z, 0.02], [-4.22, -0.02], [-HINGE_Z, -0.30]];
  exterior.add(new Mesh(sideSlab(ventralFin, 0.046), linen));

  // Tall RAF rudder with red-white-blue stripes (HINGE_Z 5.02 + depth 0.56 = 5.58 -> total length 8.50 m).
  const RUDDER_DEPTH = 0.56;
  const rudderOutline: [number, number][] = [
    [0, -0.32], [0.34, -0.30], [0.54, -0.02], [0.56, 0.44], [0.50, 0.92], [0.26, 1.12], [0, 1.08],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RFC_RED, WHITE, RFC_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.044), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage roundels on the tapering rear sides (between z=1.56 hw=0.44 and z=3.30 hw=0.30).
  for (const s of [-1, 1]) {
    const r = rfcRoundel(0.32);
    r.rotation.y = Math.atan2(s, 0.080);
    add(exterior, r, s * 0.354, 0.08, 2.70);
  }

  // --- Undercarriage: matches spec gear.mainWheel [0.88, -1.56, -0.88] ---
  const AXLE = new Vector3(0, -1.20, -0.88);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.40, -0.41, -1.38), new Vector3(s * 0.74, AXLE.y, AXLE.z), 0.032, wood));
    exterior.add(bar(new Vector3(s * 0.40, -0.41, -0.34), new Vector3(s * 0.74, AXLE.y, AXLE.z), 0.032, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.36, 0.36, 0.11, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.88, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.27, 0.27, 0.12, 14).rotateZ(Math.PI / 2), pc10), s * 0.88, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.92, AXLE.y, AXLE.z), new Vector3(0.92, AXLE.y, AXLE.z), 0.032, steel));
  // Tail skid under ventral fin: matches spec gear.tail [0, -0.60, 4.94].
  exterior.add(bar(new Vector3(0, -0.14, 4.44), new Vector3(0, -0.58, 4.94), 0.025, wood));
  exterior.add(bar(new Vector3(0, -0.22, 4.94), new Vector3(0, -0.44, 4.78), 0.016, steel));

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.42, 0.34);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (7 core zones + hit_gunner) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.96, 0.96, 1.38, 0, NOSE_Y, -2.08);
  hit('pilot', 0.56, 0.86, 0.66, 0, 0.48, pilotZ);
  hit('gunner', 0.62, 0.94, 0.78, 0, 0.52, gunnerZ);
  hit('fuel', 0.76, 0.56, 0.68, 0, 0.06, -0.82);
  add(root, stackedWingHit('hit_wing_L', 2, 6.0, 1.85, 1.95, hitMat), -3.45, 0.42, -0.22);
  add(root, stackedWingHit('hit_wing_R', 2, 6.0, 1.85, 1.95, hitMat), 3.45, 0.42, -0.22);
  hit('tail', 3.5, 1.48, 1.4, 0, 0.38, 5.02);
  hit('fuselage', 0.92, 0.96, 5.9, 0, 0.08, 1.55);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 1.56) return 0.50;
  if (z < 3.30) return 0.50 - (0.12 * (z - 1.56)) / 1.74;
  return 0.38 - (0.20 * (z - 3.30)) / (HINGE_Z - 3.30);
}

/** Half-width of the fuselage at z, following the loft stations above. */
function fuselageHalfWidth(z: number): number {
  if (z < 1.56) return 0.44;
  if (z < 3.30) return 0.44 - (0.14 * (z - 1.56)) / 1.74;
  return 0.30 - (0.26 * (z - 3.30)) / (HINGE_Z - 3.30);
}

/** Royal Flying Corps roundel: blue outside, white, red centre. Faces +Z. */
function rfcRoundel(radius: number): Group {
  return roundel([
    [radius, RFC_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RFC_RED],
  ]);
}
