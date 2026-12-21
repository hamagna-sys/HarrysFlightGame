import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, stackedWingHit } from './parts';
import { balkenkreuz, buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Halberstadt D.II (1916), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.80 m (upper) / 7.90 m (lower), length 7.30 m.
 * Iconic 1916 German early biplane fighter (replaced the Fokker Eindecker):
 *   - Long, slender rectangular-section doped-linen / pale grey-green fuselage
 *   - Angular brushed aluminium nose cowling with exposed upright 120 hp Mercedes D.II
 *     inline-6 cylinders and tall swept starboard exhaust chimney
 *   - Single synchronised 7.92 mm Spandau LMG 08 on the port decking
 *   - Two-bay biplane wings with distinct positive stagger and upper-wing-mounted radiator
 *   - NO fixed vertical fin and NO fixed horizontal tailplane — iconic Halberstadt
 *     comma-shaped all-moving rudder and balanced all-moving elevator
 *   - Early-war crisp German crosses on white fields
 */

const PALE_GREEN = 0x8f9c84; // 1916 Halberstadt pale grey-green factory finish
const LINEN = 0xd6cca8; // clear-doped cream linen undersides
const ALU_NOSE = 0xa8adb0; // angular brushed aluminium nose cowling panels
const RADIATOR = 0x9c7c42; // brass/copper upper-wing radiator core
const WOOD = 0x7a532e;
const STEEL = 0x2b2b2b;
const WHITE_FIELD = 0xe8e4d8; // early-war white cross background square

/** Rudder hinge line at the slender tail end. */
const HINGE_Z = 4.30;
/** Pilot eye position: seated cleanly behind the staggered upper wing cutout. */
const EYE = new Vector3(0, 0.75, 0.45);

const UPPER_Y = 1.04;
const WING_T = 0.068;
const LOWER_ROOT = new Vector3(0.37, -0.36, 0);
const DIHEDRAL = (1.5 * Math.PI) / 180;
const LOWER_SPAN = 3.58; // 0.37 + 3.58 = 3.95 m -> 7.90 m lower span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.02;

export function createHalberstadtDII(): Group {
  const root = new Group();
  root.name = 'halberstadt-dii';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const paleGreen = mat(PALE_GREEN);
  const linen = mat(LINEN, { emissive: 0x332f25 });
  const alu = mat(ALU_NOSE, { metalness: 0.55, roughness: 0.38 });
  const radiatorMat = mat(RADIATOR, { metalness: 0.5, roughness: 0.4 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const exhaustMat = mat(0x3a322b, { metalness: 0.5, roughness: 0.5 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  const whiteField = mat(WHITE_FIELD);

  // --- Long slender rectangular-section fuselage with angular aluminium nose ---
  const fuselage: LoftStation[] = [
    station(-2.14, 0.23, -0.22, 0.25),
    station(-1.45, 0.36, -0.36, 0.42),
    station(-0.35, 0.38, -0.39, 0.44),
    station(1.05, 0.36, -0.36, 0.42),
    station(2.60, 0.24, -0.22, 0.28),
    station(HINGE_Z, 0.04, -0.05, 0.10),
  ];
  // Segment 0 = angular aluminium nose cowling; aft segments = pale grey-green upper/sides, linen underside.
  const fuselageGeo = loft(fuselage, (segment, edge) =>
    segment === 0 ? ALU_NOSE : undersideEdge(edge) ? LINEN : PALE_GREEN,
  );
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Angular aluminium nose cowling side cheek fairings & front engine louver plate.
  add(exterior, new Mesh(new BoxGeometry(0.42, 0.44, 0.04), alu), 0, 0.015, -2.14);
  for (const s of [-1, 1]) {
    add(exterior, new Mesh(new BoxGeometry(0.03, 0.24, 0.85), alu), s * 0.355, 0.18, -1.25);
  }

  // --- Exposed upright 120 hp Mercedes D.II inline-6 cylinders & tall side exhaust chimney ---
  add(exterior, new Mesh(new BoxGeometry(0.18, 0.24, 0.98), steel), 0, 0.51, -1.42);
  // 6 individual upright cylinder tops + overhead camshaft rail.
  for (let i = 0; i < 6; i++) {
    const cz = -1.82 + i * 0.16;
    add(exterior, new Mesh(new CylinderGeometry(0.058, 0.062, 0.14, 8), steel), 0, 0.64, cz);
  }
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 0.94, 8).rotateX(Math.PI / 2), alu), 0, 0.72, -1.42);

  // Tall starboard exhaust collector & curved chimney stack rising cleanly beside the cabane.
  exterior.add(bar(new Vector3(0.13, 0.58, -1.84), new Vector3(0.24, 0.56, -1.12), 0.036, exhaustMat, 6));
  exterior.add(bar(new Vector3(0.24, 0.56, -1.12), new Vector3(0.36, 0.96, -0.82), 0.040, exhaustMat, 6));
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0.36, 0.98, -0.80);
  exterior.add(exhaust);

  // --- Single synchronised 7.92 mm Spandau LMG 08 on port decking ---
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 0.96, 7).rotateX(Math.PI / 2), steel), -0.18, 0.51, -1.16);
  add(exterior, new Mesh(new BoxGeometry(0.085, 0.11, 0.28), steel), -0.18, 0.52, -0.56);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(-0.18, 0.51, -1.68);
  exterior.add(muzzle);

  // --- Two-blade wooden propeller with small metal hub (nose tip at z = -2.26) ---
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.22);
  propeller.userData.spin = -1;
  add(propeller, new Mesh(new CylinderGeometry(0.04, 0.11, 0.10, 10).rotateX(-Math.PI / 2), alu), 0, 0, -0.02);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.16, 1.12, 0.044), wood);
    blade.position.y = sign * 0.66; // tip at 0.66 + 0.56 = 1.22 m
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

  // --- Cockpit opening, leather coaming & small early-war windscreen ---
  const cockpitZ = EYE.z + 0.14;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.29, 0.34, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.009, cockpitZ);

  const screen = new Mesh(
    new BoxGeometry(0.30, 0.12, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.40;
  add(exterior, screen, 0, fuselageTop(EYE.z - 0.24) + 0.06, EYE.z - 0.24);

  // --- Upper wing: 8.80 m span (±4.40 m), generous chord, positive stagger, upper-wing radiator ---
  const upper = new Group();
  upper.position.y = UPPER_Y;
  const HALF_U = 4.40;
  const upperOutline: [number, number][] = [
    [-HALF_U + 0.22, 0.82], [HALF_U - 0.22, 0.82], [HALF_U, 0.56], [HALF_U - 0.06, -0.28],
    [2.30, -0.28], [2.30, -0.68],
    [0.48, -0.68], [0.32, -0.32], [-0.32, -0.32], [-0.48, -0.68],
    [-2.30, -0.68], [-2.30, -0.28],
    [-HALF_U + 0.06, -0.28], [-HALF_U, 0.56],
  ];
  wingPanel(upper, upperOutline, WING_T, paleGreen, linen);
  // Iconic Halberstadt upper-wing-mounted rectangular radiator + coolant pipes down to the engine.
  add(upper, new Mesh(new BoxGeometry(0.56, 0.11, 0.42), radiatorMat), 0.12, 0.025, -0.26);
  add(upper, new Mesh(new BoxGeometry(0.60, 0.072, 0.46), steel), 0.12, 0.022, -0.26);
  for (const [rx, rz] of [[-0.08, -0.42], [0.22, -0.14]] as const) {
    exterior.add(bar(new Vector3(rx, UPPER_Y - 0.03, rz), new Vector3(0.04, 0.66, -1.15), 0.018, steel, 5));
  }

  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.04, 0.40, s * 3.32, 0, 0.28, paleGreen, linen, 0.05));
    // Early-war crisp German crosses on white square fields (ahead of the aileron hinge).
    add(upper, new Mesh(new BoxGeometry(0.98, 0.004, 0.98), whiteField), s * 3.32, WING_T / 2 + 0.002, -0.26);
    const topCross = balkenkreuz(0.92);
    topCross.rotation.x = -Math.PI / 2;
    add(upper, topCross, s * 3.32, WING_T / 2 + 0.006, -0.26);
  }
  exterior.add(upper);

  // --- Lower wing: 7.90 m span (±3.95 m), distinct positive stagger (+0.48 m aft of upper) ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    const outline: [number, number][] = [
      [0, 0.34], [s * (L - 0.20), 0.34], [s * L, 0.10], [s * (L - 0.08), -1.06], [0, -1.06],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, paleGreen, linen);
    const botCross = balkenkreuz(0.86);
    botCross.rotation.x = Math.PI / 2;
    add(half, botCross, s * (L - 1.02), UNDER_Y, 0.34);
    exterior.add(half);
  }

  // --- Two-bay interplane struts (inner + outer bays), cabane struts & full 2-bay rigging ---
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T / 2;
  const upperBottom = UPPER_Y - WING_T / 2;
  const bayXs = [1.72, 3.35] as const;
  for (const s of [-1, 1]) {
    // Cabane struts from upper longerons to upper wing center section.
    exterior.add(bar(new Vector3(s * 0.35, 0.43, -0.82), new Vector3(s * 0.44, upperBottom, -0.60), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.35, 0.43, -0.02), new Vector3(s * 0.44, upperBottom, 0.18), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.35, 0.43, -0.82), new Vector3(s * 0.44, upperBottom, 0.18), 0.015, steel));

    // Two-bay wooden interplane struts leaning forward with the strong positive stagger.
    for (const bx of bayXs) {
      const sx = s * bx;
      const ly = lowerY(sx);
      exterior.add(bar(new Vector3(sx, ly, -0.14), new Vector3(sx, upperBottom, -0.60), 0.028, wood));
      exterior.add(bar(new Vector3(sx, ly, 0.66), new Vector3(sx, upperBottom, 0.18), 0.028, wood));
    }

    // Inner bay cross-bracing wires (root <-> bay 1).
    const x0 = s * 0.42;
    const x1 = s * bayXs[0];
    const x2 = s * bayXs[1];
    const ly0 = LOWER_ROOT.y + WING_T / 2;
    const ly1 = lowerY(x1);
    const ly2 = lowerY(x2);
    for (const [lz, uz] of [[-0.14, -0.60], [0.66, 0.18]] as const) {
      exterior.add(bar(new Vector3(x0, ly0, lz), new Vector3(x1, upperBottom, uz), 0.007, wire, 3));
      exterior.add(bar(new Vector3(x0, upperBottom, uz), new Vector3(x1, ly1, lz), 0.007, wire, 3));
      // Outer bay cross-bracing wires (bay 1 <-> bay 2).
      exterior.add(bar(new Vector3(x1, ly1, lz), new Vector3(x2, upperBottom, uz), 0.007, wire, 3));
      exterior.add(bar(new Vector3(x1, upperBottom, uz), new Vector3(x2, ly2, lz), 0.007, wire, 3));
    }
  }

  // --- Tail: NO fixed vertical fin! Iconic Halberstadt all-moving balanced elevator & comma rudder ---
  // All-moving balanced horizontal elevator pivoted at z = 4.18 (extends forward to z = 3.90, aft to z = 4.86).
  const elevator = named(new Group(), 'elevator');
  elevator.position.set(0, 0.08, 4.18);
  const elevOutline: [number, number][] = [
    [-1.12, 0.28], [1.12, 0.28], [1.38, 0.04], [1.34, -0.64],
    [0.24, -0.68], [0.08, -0.26], [-0.08, -0.26], [-0.24, -0.68],
    [-1.34, -0.64], [-1.38, 0.04],
  ];
  wingPanel(elevator, elevOutline, 0.042, paleGreen, linen);
  exterior.add(elevator);

  // Iconic Halberstadt finless comma-shaped all-moving rudder (hinge at z = 4.30, aft tip at z = 5.04 -> length 7.30 m).
  const rudderOutline: [number, number][] = [
    [0, -0.24], [0.24, -0.24], [0.52, -0.04], [0.70, 0.24], [0.74, 0.58],
    [0.58, 0.90], [0.30, 1.06], [0.02, 1.08], [-0.18, 0.98], [-0.22, 0.82], [-0.08, 0.72], [0, 0.64],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.02, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.042), whiteField));
  for (const s of [-1, 1]) {
    const rc = balkenkreuz(0.48);
    rc.rotation.y = (s * Math.PI) / 2;
    add(rudder, rc, s * 0.024, 0.44, 0.28);
  }
  exterior.add(rudder);

  // Early-war fuselage German crosses on white squares (flush along rear taper z = 1.05..2.60, hw at z=2.05 = 0.283).
  for (const s of [-1, 1]) {
    const taperAngle = Math.atan2(0.12, 1.55);
    const field = new Mesh(new BoxGeometry(0.008, 0.44, 0.44), whiteField);
    field.rotation.y = -s * taperAngle;
    add(exterior, field, s * 0.286, 0.035, 2.05);
    const fc = balkenkreuz(0.42);
    fc.rotation.y = Math.atan2(s, 0.12 / 1.55);
    add(exterior, fc, s * 0.292, 0.035, 2.05);
  }

  // --- Undercarriage: matches spec gear.mainWheel [0.78, -1.44, -0.78] ---
  const AXLE = new Vector3(0, -1.10, -0.78);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.34, -0.37, -1.26), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.025, steel));
    exterior.add(bar(new Vector3(s * 0.34, -0.38, -0.30), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.025, steel));
    exterior.add(bar(new Vector3(s * 0.34, -0.37, -1.26), new Vector3(-s * 0.64, AXLE.y, AXLE.z), 0.007, wire, 3));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.095, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.78, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.26, 0.26, 0.105, 14).rotateZ(Math.PI / 2), linen), s * 0.78, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.82, AXLE.y, AXLE.z), new Vector3(0.82, AXLE.y, AXLE.z), 0.028, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.52, 4.18].
  exterior.add(bar(new Vector3(0, -0.06, 3.68), new Vector3(0, -0.50, 4.16), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.04, 4.12), new Vector3(0, -0.36, 3.98), 0.014, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x3f372a));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.35, 0.28);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (stackedWingHit for 2 wings + all 7 core hit zones) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.85, 0.92, 1.25, 0, 0.10, -1.48);
  hit('pilot', 0.50, 0.82, 0.62, 0, 0.46, EYE.z + 0.12);
  hit('fuel', 0.68, 0.52, 0.60, 0, 0.04, -0.45);
  add(root, stackedWingHit('hit_wing_L', 2, 3.95, 1.50, 1.85, hitMat), -2.38, 0.34, 0.12);
  add(root, stackedWingHit('hit_wing_R', 2, 3.95, 1.50, 1.85, hitMat), 2.38, 0.34, 0.12);
  hit('tail', 2.80, 1.35, 1.30, 0, 0.35, 4.42);
  hit('fuselage', 0.82, 0.88, 5.10, 0, 0.04, 1.35);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top decking at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < -1.45) return 0.25 + (0.17 * (z + 2.14)) / 0.69;
  if (z < -0.35) return 0.42 + (0.02 * (z + 1.45)) / 1.10;
  if (z < 1.05) return 0.44 - (0.02 * (z + 0.35)) / 1.40;
  if (z < 2.60) return 0.42 - (0.14 * (z - 1.05)) / 1.55;
  return 0.28 - (0.18 * (z - 2.60)) / (HINGE_Z - 2.60);
}
