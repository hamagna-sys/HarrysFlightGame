import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab, stackedWingHit } from './parts';
import { balkenkreuz, buildCockpit, buildGunnerRing, buildPilot, camoStrips, flap, paintStrips, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Halberstadt CL.II (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 10.77 m (±5.385 m), length 7.30 m.
 * Compact, agile German two-seat Schlachtflieger (escort & ground-attack fighter):
 *   - Deep plywood slab-sided fuselage with a shared open pulpit cockpit so pilot and
 *     gunner sit right together; the rear gunner stands on a raised Parabellum MG 14 ring
 *     mount (`gunner_1`, `gun_ring_1`, `gun_pivot_1`) with commanding all-round visibility.
 *   - 160 hp Mercedes D.III inline engine with exposed upright cylinders, tall swept exhaust
 *     chimney, blunt wooden spinner and 2-blade tractor propeller.
 *   - Single-bay swept-tip biplane wings with German dark green & mauve camouflage over pale
 *     sky-blue undersides and crisp Balkenkreuz markings.
 *   - Forward synchronised 7.92 mm Spandau MG, rear Parabellum MG 14, and light bombs.
 */

const OLIVE_GREEN = 0x465836;
const MAUVE = 0x6b5263;
const SKY_BLUE = 0x9ab3c2;
const FUSE_WOOD = 0x7c5a34;
const METAL = 0x7f8588;
const WOOD = 0x6f4a28;
const STEEL = 0x2a2a2a;
const SPINNER_RED = 0x9b2420;

const HINGE_Z = 4.35;
/** Pilot eye position in the front half of the shared pulpit cockpit. */
const EYE = new Vector3(0, 0.84, -0.22);

const UPPER_Y = 0.96;
const LOWER_Y = -0.44;
const WING_T = 0.068;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.06;

export function createHalberstadtCLII(): Group {
  const root = new Group();
  root.name = 'halberstadt-clii';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const green = mat(OLIVE_GREEN);
  const mauve = mat(MAUVE);
  const skyBlue = mat(SKY_BLUE, { emissive: 0x20282e });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const spinnerMat = mat(SPINNER_RED, { roughness: 0.5 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Deep slab-sided plywood fuselage tapering sharply to a vertical tail knife-edge ---
  const fuselage: LoftStation[] = [
    station(-2.22, 0.24, -0.18, 0.30),
    station(-1.45, 0.44, -0.42, 0.48),
    station(0.95, 0.44, -0.44, 0.54),
    station(2.45, 0.30, -0.28, 0.38),
    station(HINGE_Z, 0.04, -0.04, 0.20),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? METAL : undersideEdge(edge) ? SKY_BLUE : FUSE_WOOD));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Shared pulpit cockpit opening (pilot ahead, raised Parabellum ring directly behind).
  const pulpit = new Mesh(new BoxGeometry(0.68, 0.02, 1.52), mat(0x151310));
  add(exterior, pulpit, 0, 0.535, 0.24);
  for (const s of [-1, 1]) {
    add(exterior, new Mesh(new BoxGeometry(0.05, 0.05, 1.56), leather), s * 0.36, 0.55, 0.24);
  }
  const screen = new Mesh(
    new BoxGeometry(0.36, 0.14, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, 0.62, EYE.z - 0.32);

  // Raised rear Parabellum MG 14 turret pulpit (`gunner_1`, `gun_ring_1`, `gun_pivot_1`).
  const gunnerZ = 0.68;
  add(exterior, new Mesh(new CylinderGeometry(0.39, 0.42, 0.14, 14), mat(FUSE_WOOD)), 0, 0.58, gunnerZ);
  const rearTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, 0.66, gunnerZ),
    facing: 'rear',
    label: 'Rear Gunner',
    yawHalfArc: 135,
    pitchMin: -25,
    pitchMax: 82,
    ringRadius: 0.39,
    jacket: 0x3b3e36,
    steel,
  });
  exterior.add(rearTurret.visual);
  root.add(rearTurret.anchor);

  // --- Forward synchronised 7.92 mm LMG 08/15 Spandau (offset right of the Mercedes cylinders) ---
  add(exterior, new Mesh(new CylinderGeometry(0.034, 0.034, 0.96, 7).rotateX(Math.PI / 2), steel), 0.19, 0.54, -1.32);
  add(exterior, new Mesh(new BoxGeometry(0.08, 0.10, 0.26), steel), 0.19, 0.55, -0.74);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(0.19, 0.54, -1.84);
  exterior.add(muzzle);

  // --- Exposed upright 160 hp Mercedes D.III inline engine block, exhaust chimney & spinner ---
  add(exterior, new Mesh(new BoxGeometry(0.24, 0.32, 0.96), steel), 0, 0.56, -1.56);
  exterior.add(bar(new Vector3(0.24, 0.52, -1.82), new Vector3(0.38, 0.88, -0.96), 0.042, mat(0x3a332d, { metalness: 0.5 }), 6));
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0.38, 0.88, -0.94);
  exterior.add(exhaust);

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.30);
  propeller.userData.spin = -1; // German inline engines typically spin anticlockwise seen from cockpit
  add(propeller, new Mesh(new CylinderGeometry(0.06, 0.24, 0.30, 12).rotateX(-Math.PI / 2), spinnerMat), 0, 0, -0.10);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.18, 1.18, 0.046), wood);
    blade.position.y = sign * 0.66;
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.26, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Single-bay swept-tip biplane wings (span 10.77 m -> ±5.385 m) ---
  const HALF_SPAN = 5.385;
  const upperOutline: [number, number][] = [
    [-HALF_SPAN + 0.32, 0.82], [HALF_SPAN - 0.32, 0.82],
    [HALF_SPAN, 0.42], [HALF_SPAN - 0.10, -0.34],
    [HALF_SPAN - 2.05, -0.34], [HALF_SPAN - 2.05, -0.78],
    [0.52, -0.78], [0.36, -0.46], [-0.36, -0.46], [-0.52, -0.78],
    [-HALF_SPAN + 2.05, -0.78], [-HALF_SPAN + 2.05, -0.34],
    [-HALF_SPAN + 0.10, -0.34], [-HALF_SPAN, 0.42],
  ];
  const upper = new Group();
  upper.position.set(0, UPPER_Y, 0);
  wingPanel(upper, upperOutline, WING_T, green, skyBlue);
  paintStrips(upper, camoStrips(-HALF_SPAN + 0.25, HALF_SPAN - 0.25, 0.78, -0.74, 1.35, 2.85, 0.42), WING_T, mauve);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 1.92, 0.40, s * (HALF_SPAN - 1.08), 0, 0.34, green, skyBlue));
    const cross = balkenkreuz(0.95);
    cross.rotation.x = -Math.PI / 2;
    add(upper, cross, s * (HALF_SPAN - 1.25), WING_T / 2 + 0.005, -0.10);
  }
  exterior.add(upper);

  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * 0.44, LOWER_Y, 0);
    const L = HALF_SPAN - 0.68; // lower wing slightly shorter span (~9.8 m)
    const outline: [number, number][] = [
      [0, 0.46], [s * (L - 0.24), 0.46], [s * L, 0.14], [s * (L - 0.08), -0.82], [0, -0.82],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, green, skyBlue);
    paintStrips(half, camoStrips(s < 0 ? -L + 0.2 : 0.1, s < 0 ? -0.1 : L - 0.2, 0.42, -0.78, 1.2, 2.6, 0.35), WING_T, mauve);
    const cross = balkenkreuz(0.84);
    cross.rotation.x = Math.PI / 2;
    add(half, cross, s * (L - 1.05), UNDER_Y, 0.18);
    exterior.add(half);
  }

  // --- Single-bay N/parallel interplane struts & cabane struts ---
  const ly = LOWER_Y + WING_T / 2;
  const uy = UPPER_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.42, 0.48, -0.68), new Vector3(s * 0.56, uy, -0.58), 0.026, steel));
    exterior.add(bar(new Vector3(s * 0.42, 0.48, 0.18), new Vector3(s * 0.56, uy, 0.28), 0.026, steel));
    // Single-bay outer struts at x = ±3.25.
    const sx = s * 3.25;
    exterior.add(bar(new Vector3(sx, ly, -0.26), new Vector3(sx, uy, -0.52), 0.032, steel));
    exterior.add(bar(new Vector3(sx, ly, 0.56), new Vector3(sx, uy, 0.30), 0.032, steel));
    exterior.add(bar(new Vector3(s * 0.56, ly, -0.26), new Vector3(sx, uy, -0.52), 0.008, wire, 3));
    exterior.add(bar(new Vector3(s * 0.56, uy, -0.52), new Vector3(sx, ly, -0.26), 0.008, wire, 3));
  }

  // --- Tail: classic Halberstadt comma-style rudder & wide elevator ---
  const tail = new Group();
  tail.position.set(0, 0.18, 0);
  const tailplane: [number, number][] = [
    [-0.22, -3.45], [0.22, -3.45], [1.46, -3.88], [1.56, -4.16],
    [1.56, -HINGE_Z], [-1.56, -HINGE_Z], [-1.56, -4.16], [-1.46, -3.88],
  ];
  tail.add(new Mesh(slab(tailplane, 0.048), green));
  add(tail, new Mesh(slab(tailplane, 0.004), skyBlue), 0, -0.028, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.48, 0.48, s * 0.78, 0, HINGE_Z, green, skyBlue, 0.04));
  exterior.add(tail);

  const fin: [number, number][] = [[-HINGE_Z, 0.18], [-3.55, 0.20], [-3.98, 0.58], [-HINGE_Z, 0.88]];
  exterior.add(new Mesh(sideSlab(fin, 0.046), green));

  const rudderOutline: [number, number][] = [
    [0, -0.06], [0.36, -0.04], [0.58, 0.24], [0.62, 0.64], [0.46, 0.98], [0.16, 1.04], [0, 0.92],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.02, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.044), mat(0xf1efe8)));
  for (const s of [-1, 1]) {
    const rc = balkenkreuz(0.42);
    rc.rotation.y = (s * Math.PI) / 2;
    add(rudder, rc, s * 0.025, 0.46, 0.30);
  }
  exterior.add(rudder);

  // Fuselage Balkenkreuz markings (placed 5 mm proud of the fuselage taper between z = 0.95 and 2.45).
  for (const s of [-1, 1]) {
    const fc = balkenkreuz(0.50);
    fc.rotation.y = Math.atan2(s, 0.0933);
    add(exterior, fc, s * 0.333, 0.08, 2.15);
  }

  // --- Undercarriage: matches spec gear.mainWheel [0.84, -1.48, -0.70] ---
  const AXLE = new Vector3(0, -1.14, -0.70);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.40, -0.42, -1.18), new Vector3(s * 0.70, AXLE.y, AXLE.z), 0.030, steel));
    exterior.add(bar(new Vector3(s * 0.40, -0.42, -0.20), new Vector3(s * 0.70, AXLE.y, AXLE.z), 0.030, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.84, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.11, 14).rotateZ(Math.PI / 2), green), s * 0.84, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.88, AXLE.y, AXLE.z), new Vector3(0.88, AXLE.y, AXLE.z), 0.030, steel));
  // Tail skid: matches spec gear.tail [0, -0.56, 4.22].
  exterior.add(bar(new Vector3(0, -0.10, 3.78), new Vector3(0, -0.54, 4.22), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.06, 4.25), new Vector3(0, -0.38, 4.08), 0.016, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x3b3e36));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.42, 0.30);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (includes hit_gunner for the rear observer!) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.90, 0.95, 1.25, 0, 0.12, -1.62);
  hit('pilot', 0.54, 0.85, 0.64, 0, 0.48, EYE.z + 0.06);
  hit('gunner', 0.64, 0.94, 0.78, 0, 0.58, gunnerZ);
  hit('fuel', 0.74, 0.54, 0.64, 0, 0.04, -0.82);
  add(root, stackedWingHit('hit_wing_L', 2, 5.0, 1.6, 1.8, hitMat), -2.95, 0.24, -0.05);
  add(root, stackedWingHit('hit_wing_R', 2, 5.0, 1.6, 1.8, hitMat), 2.95, 0.24, -0.05);
  hit('tail', 3.2, 1.4, 1.3, 0, 0.38, 4.35);
  hit('fuselage', 0.92, 0.98, 5.2, 0, 0.06, 1.30);

  root.add(exterior, cockpit, eye);
  return root;
}
