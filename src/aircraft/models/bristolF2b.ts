import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildGunnerRing, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Bristol F.2b Fighter ("Brisfit", 1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 11.96 m (±5.98 m), length 7.87 m.
 * Unmistakable two-seat fighter profile:
 *   - Deep, clean fuselage suspended *above* the lower wing on short belly struts (the famous
 *     Brisfit gap between fuselage and lower wing).
 *   - Rounded Rolls-Royce Falcon V12 radiator nose with 4-blade tractor propeller and long
 *     side exhaust pipes.
 *   - Back-to-back pilot & observer cockpits: pilot fires a synchronised .303 Vickers forward;
 *     observer mans an animated twin-.303 Lewis Scarff ring (`gunner_1`, `gun_ring_1`, `gun_pivot_1`).
 *   - Two-bay biplane wings and classic Brisfit under-fin + balanced rudder.
 */

const PC10 = 0x4f4b34;
const LINEN = 0xd8cca8;
const METAL = 0x878c86;
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const RAF_BLUE = 0x1b3a7a;
const RAF_RED = 0xa82424;
const WHITE = 0xf1efe8;

const HINGE_Z = 4.68;
/** Pilot eye position sits directly ahead of the rear gunner's Scarff ring. */
const EYE = new Vector3(0, 0.84, -0.08);

const UPPER_Y = 1.04;
const LOWER_Y = -0.58;
const WING_T = 0.072;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.16;

export function createBristolF2b(): Group {
  const root = new Group();
  root.name = 'bristol-f2b';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x363226 });
  const metal = mat(METAL, { metalness: 0.45, roughness: 0.45 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Fuselage: sits ABOVE the lower wing (bottom y = -0.32 while lower wing is at -0.58!) ---
  const fuselage: LoftStation[] = [
    station(-2.38, 0.36, -0.22, 0.48),
    station(-1.30, 0.45, -0.32, 0.56),
    station(1.25, 0.44, -0.32, 0.56),
    station(2.90, 0.28, -0.18, 0.42),
    station(HINGE_Z, 0.04, 0.02, 0.24),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? METAL : undersideEdge(edge) ? LINEN : PC10));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Pilot's open cockpit, leather rim & windscreen.
  const pilotHole = new Mesh(new CircleGeometry(0.32, 14), mat(0x151310));
  pilotHole.rotation.x = -Math.PI / 2;
  add(exterior, pilotHole, 0, 0.564, EYE.z + 0.06);
  const pilotRim = new Mesh(new RingGeometry(0.32, 0.37, 14), leather);
  pilotRim.rotation.x = -Math.PI / 2;
  add(exterior, pilotRim, 0, 0.568, EYE.z + 0.06);

  const screen = new Mesh(
    new BoxGeometry(0.36, 0.15, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.35;
  add(exterior, screen, 0, 0.65, EYE.z - 0.32);

  // Rear observer/gunner cockpit & animated twin-Lewis Scarff ring (`gunner_1`, `gun_ring_1`, `gun_pivot_1`).
  const gunnerZ = 0.88;
  const obsHole = new Mesh(new CircleGeometry(0.35, 14), mat(0x151310));
  obsHole.rotation.x = -Math.PI / 2;
  add(exterior, obsHole, 0, 0.564, gunnerZ);
  const rearTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, 0.58, gunnerZ),
    facing: 'rear',
    label: 'Rear Gunner',
    yawHalfArc: 130,
    pitchMin: -20,
    pitchMax: 80,
    ringRadius: 0.38,
    twin: true,
    jacket: 0x453524,
    steel,
  });
  exterior.add(rearTurret.visual);
  root.add(rearTurret.anchor);

  // --- Forward synchronised .303 Vickers machine gun on upper cowling ---
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 1.02, 7).rotateX(Math.PI / 2), steel), 0, 0.58, -1.45);
  add(exterior, new Mesh(new BoxGeometry(0.09, 0.11, 0.28), steel), 0, 0.59, -0.82);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(0, 0.58, -2.02);
  exterior.add(muzzle);

  // --- Rounded Rolls-Royce Falcon V12 radiator nose & 4-blade tractor propeller ---
  add(exterior, new Mesh(new CylinderGeometry(0.36, 0.39, 0.14, 10).rotateX(Math.PI / 2), metal), 0, NOSE_Y, -2.42);
  const slat = mat(0x232323, { metalness: 0.3 });
  for (let i = -3; i <= 3; i++) {
    add(exterior, new Mesh(new BoxGeometry(0.54, 0.032, 0.02), slat), 0, NOSE_Y + i * 0.082, -2.495);
  }
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.58);
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.10, 0.12, 0.16, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.02);
  for (let i = 0; i < 4; i++) {
    const holder = new Group();
    holder.rotation.z = (i * Math.PI) / 2;
    const blade = new Mesh(new BoxGeometry(0.15, 1.22, 0.045), wood);
    blade.position.y = 0.68;
    blade.rotation.y = -0.26;
    holder.add(blade);
    propeller.add(holder);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.34, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // Long twin side exhaust pipes running aft along the fuselage sides.
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    exterior.add(bar(new Vector3(s * 0.47, 0.32, -1.95), new Vector3(s * 0.47, 0.24, 1.45), 0.038, mat(0x3a332d, { metalness: 0.5 }), 6));
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.set(s * 0.47, 0.24, 1.48);
    exterior.add(exhaust);
  }

  // --- Equal-span two-bay biplane wings (span 11.96 m -> ±5.98 m) ---
  const HALF_SPAN = 5.98;
  const upperOutline: [number, number][] = [
    [-HALF_SPAN + 0.22, 0.92], [HALF_SPAN - 0.22, 0.92],
    [HALF_SPAN, 0.70], [HALF_SPAN, -0.34],
    [HALF_SPAN - 2.15, -0.34], [HALF_SPAN - 2.15, -0.76],
    [0.52, -0.76], [0.36, -0.46], [-0.36, -0.46], [-0.52, -0.76],
    [-HALF_SPAN + 2.15, -0.76], [-HALF_SPAN + 2.15, -0.34],
    [-HALF_SPAN, -0.34], [-HALF_SPAN, 0.70],
  ];
  const upper = new Group();
  upper.position.set(0, UPPER_Y, 0);
  wingPanel(upper, upperOutline, WING_T, pc10, linen);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 2.08, 0.42, s * (HALF_SPAN - 1.08), 0, 0.34, pc10, linen));
    const r = rfcRoundel(0.66);
    r.rotation.x = -Math.PI / 2;
    add(upper, r, s * (HALF_SPAN - 1.15), WING_T / 2 + 0.004, -0.14);
  }
  exterior.add(upper);

  // Continuous lower wing passing *beneath* the suspended fuselage!
  const lowerOutline: [number, number][] = [
    [-HALF_SPAN + 0.22, 0.56], [HALF_SPAN - 0.22, 0.56],
    [HALF_SPAN, 0.34], [HALF_SPAN, -0.68],
    [HALF_SPAN - 2.15, -0.68], [HALF_SPAN - 2.15, -1.08],
    [-HALF_SPAN + 2.15, -1.08], [-HALF_SPAN + 2.15, -0.68],
    [-HALF_SPAN, -0.68], [-HALF_SPAN, 0.34],
  ];
  const lower = new Group();
  lower.position.set(0, LOWER_Y, 0);
  wingPanel(lower, lowerOutline, WING_T, pc10, linen);
  for (const s of [-1, 1]) {
    lower.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 2.08, 0.40, s * (HALF_SPAN - 1.08), 0, 0.68, pc10, linen));
    const u = rfcRoundel(0.62);
    u.rotation.x = Math.PI / 2;
    add(lower, u, s * (HALF_SPAN - 1.15), UNDER_Y, 0.20);
  }
  exterior.add(lower);

  // --- Belly struts (supporting fuselage above lower wing), cabane struts & two-bay interplane struts ---
  const ly = LOWER_Y + WING_T / 2;
  const uy = UPPER_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    // Belly struts suspending the fuselage above the lower wing (signature Brisfit detail!).
    exterior.add(bar(new Vector3(s * 0.40, ly, -0.32), new Vector3(s * 0.40, -0.28, -0.32), 0.026, steel));
    exterior.add(bar(new Vector3(s * 0.40, ly, 0.72), new Vector3(s * 0.40, -0.28, 0.72), 0.026, steel));
    // Cabane struts from upper fuselage to upper wing.
    exterior.add(bar(new Vector3(s * 0.42, 0.52, -0.68), new Vector3(s * 0.48, uy, -0.64), 0.026, steel));
    exterior.add(bar(new Vector3(s * 0.42, 0.52, 0.25), new Vector3(s * 0.48, uy, 0.34), 0.026, steel));
    // Two-bay interplane struts at x = ±2.45 and x = ±4.60.
    for (const bx of [2.45, 4.60]) {
      const sx = s * bx;
      exterior.add(bar(new Vector3(sx, ly, -0.32), new Vector3(sx, uy, -0.64), 0.032, wood));
      exterior.add(bar(new Vector3(sx, ly, 0.72), new Vector3(sx, uy, 0.40), 0.032, wood));
    }
    for (const [x0, x1] of [[0.48, 2.45], [2.45, 4.60]]) {
      exterior.add(bar(new Vector3(s * x0, ly, -0.32), new Vector3(s * x1, uy, -0.64), 0.008, wire, 3));
      exterior.add(bar(new Vector3(s * x0, uy, -0.64), new Vector3(s * x1, ly, -0.32), 0.008, wire, 3));
    }
  }

  // --- Tail: classic Brisfit tailplane, upper + ventral fin, and balanced rudder ---
  const tail = new Group();
  tail.position.set(0, 0.22, 0);
  const tailplane: [number, number][] = [
    [-0.24, -3.72], [0.24, -3.72], [1.62, -4.10], [1.74, -4.40],
    [1.74, -HINGE_Z], [-1.74, -HINGE_Z], [-1.74, -4.40], [-1.62, -4.10],
  ];
  tail.add(new Mesh(slab(tailplane, 0.05), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.029, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.66, 0.52, s * 0.88, 0, HINGE_Z, pc10, linen, 0.042));
  exterior.add(tail);

  // Upper fin + small ventral under-fin (Bristol Fighter hallmark!).
  const fin: [number, number][] = [[-HINGE_Z, 0.22], [-3.75, 0.24], [-4.15, 0.68], [-HINGE_Z, 0.96]];
  exterior.add(new Mesh(sideSlab(fin, 0.048), pc10));
  const ventralFin: [number, number][] = [[-HINGE_Z, 0.06], [-3.95, 0.02], [-HINGE_Z, -0.26]];
  exterior.add(new Mesh(sideSlab(ventralFin, 0.044), linen));

  const RUDDER_DEPTH = 0.62;
  const rudderOutline: [number, number][] = [
    [0, -0.34], [0.34, -0.32], [0.56, -0.06], [0.62, 0.36], [0.54, 0.82], [0.30, 1.04], [0, 0.98],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.04, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RAF_RED, WHITE, RAF_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.044), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage roundels on the tapering rear sides.
  for (const s of [-1, 1]) {
    const r = rfcRoundel(0.32);
    r.rotation.y = Math.atan2(s, 0.11);
    add(exterior, r, s * 0.315, 0.14, 2.55);
  }

  // --- Undercarriage: matches spec gear.mainWheel [0.88, -1.62, -0.78] ---
  const AXLE = new Vector3(0, -1.26, -0.78);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.42, -0.56, -1.26), new Vector3(s * 0.74, AXLE.y, AXLE.z), 0.032, wood));
    exterior.add(bar(new Vector3(s * 0.42, -0.56, -0.24), new Vector3(s * 0.74, AXLE.y, AXLE.z), 0.032, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.36, 0.36, 0.11, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.88, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.27, 0.27, 0.12, 14).rotateZ(Math.PI / 2), pc10), s * 0.88, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.92, AXLE.y, AXLE.z), new Vector3(0.92, AXLE.y, AXLE.z), 0.032, steel));
  // Tail skid under ventral fin: matches spec gear.tail [0, -0.62, 4.55].
  exterior.add(bar(new Vector3(0, -0.10, 4.10), new Vector3(0, -0.60, 4.55), 0.026, wood));
  exterior.add(bar(new Vector3(0, -0.20, 4.58), new Vector3(0, -0.44, 4.42), 0.018, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.42, 0.32);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (includes hit_gunner for the rear observer!) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.95, 0.95, 1.35, 0, NOSE_Y, -1.72);
  hit('pilot', 0.56, 0.85, 0.66, 0, 0.48, EYE.z + 0.06);
  hit('gunner', 0.62, 0.92, 0.76, 0, 0.52, gunnerZ);
  hit('fuel', 0.76, 0.56, 0.68, 0, 0.05, -0.78);
  add(root, stackedWingHit('hit_wing_L', 2, 5.6, 1.8, 2.0, hitMat), -3.25, 0.22, -0.05);
  add(root, stackedWingHit('hit_wing_R', 2, 5.6, 1.8, 2.0, hitMat), 3.25, 0.22, -0.05);
  hit('tail', 3.5, 1.5, 1.4, 0, 0.35, 4.65);
  hit('fuselage', 0.94, 0.98, 5.5, 0, 0.14, 1.45);

  root.add(exterior, cockpit, eye);
  return root;
}

function rfcRoundel(radius: number): Group {
  return roundel([
    [radius, RAF_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RAF_RED],
  ]);
}
