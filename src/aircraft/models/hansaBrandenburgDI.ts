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
  SphereGeometry,
  Vector3,
} from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, sideSlab, slab, stackedWingHit } from './parts';
import { balkenkreuz, buildCockpit, buildPilot, flap, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Hansa-Brandenburg D.I ("Star-Strutter" / Spinne, 1916), following the model
 * contract (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.50 m (±4.25 m equal-span biplane), length 6.35 m,
 * chord ~1.48 m upper / 1.36 m lower.
 *
 * Iconic silhouette:
 *   - Famous wire-free "Star-Strutter" (Spinne) interplane truss: on each side, four
 *     diagonal V-struts converge to a single central X/star junction halfway between
 *     the upper and lower wings, with ZERO rigging wires.
 *   - Deep, slab-sided warm varnished plywood fuselage with blunt car-style nose radiator
 *     and exposed upright 160 hp Austro-Daimler inline-6 cylinders + swept exhaust.
 *   - Streamlined metal "coffin-pod" gun fairing mounted on TOP of the upper wing centre
 *     section housing the unsynchronised 8 mm Schwarzlose MG (`muzzle_mg_1` at its nose).
 *   - Small rounded teardrop rudder painted in Austro-Hungarian red-white-red horizontal
 *     stripes, plus KuK black crosses on clear-doped cream linen wings & fuselage sides.
 */

const PLYWOOD = 0xc69352; // warm varnished birch plywood fuselage
const PLYWOOD_UNDER = 0xa9783e; // shaded plywood underside
const LINEN = 0xe2d5b2; // clear-doped cream linen upper wing & tailplane
const LINEN_UNDER = 0xd2c49f; // shaded cream linen underside
const METAL = 0x8f9499; // nose panels, gun coffin-pod fairing, radiator trim
const BRASS = 0x9b7a3c; // nose radiator frame & filler cap
const WOOD = 0x764e2a; // propeller, struts, cockpit interior
const STEEL = 0x2b2b2b; // engine cylinders, gun barrel, star-strut tubes
const AH_RED = 0xb52424; // Austro-Hungarian red rudder stripes
const WHITE = 0xf1efe8; // Austro-Hungarian white rudder stripe (matches balkenkreuz border)

/** Rudder hinge line (vertical sternpost at end of fuselage). */
const HINGE_Z = 3.66;
/** Pilot eye position: seated cleanly inside the deep slab-sided cockpit under the cutout. */
const EYE = new Vector3(0, 0.81, 0.78);

const UPPER_Y = 0.94;
const LOWER_Y = -0.44;
const WING_T = 0.068;
const UNDER_Y = -WING_T / 2 - 0.008;
const LOWER_ROOT_X = 0.39;
const DIHEDRAL = (1.5 * Math.PI) / 180;
const NOSE_Y = 0.04;

/**
 * Deep slab-sided Austro-Hungarian plywood cross-section (8-gon, anticlockwise seen from +Z):
 * flat vertical sides, flat bottom, and gently arched upper decking.
 */
function slabStation(z: number, hw: number, bottom: number, top: number): LoftStation {
  const h = top - bottom;
  return {
    z,
    points: [
      [0.82 * hw, bottom],
      [hw, bottom + 0.12 * h],
      [hw, top - 0.22 * h],
      [0.56 * hw, top],
      [-0.56 * hw, top],
      [-hw, top - 0.22 * h],
      [-hw, bottom + 0.12 * h],
      [-0.82 * hw, bottom],
    ],
  };
}

export function createHansaBrandenburgDI(): Group {
  const root = new Group();
  root.name = 'hansa-brandenburg-di';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const linen = mat(LINEN);
  const linenUnder = mat(LINEN_UNDER, { emissive: 0x353127 });
  const metal = mat(METAL, { metalness: 0.48, roughness: 0.40 });
  const brass = mat(BRASS, { metalness: 0.55, roughness: 0.36 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.46 });
  const exhaustMat = mat(0x3d332c, { metalness: 0.5, roughness: 0.5 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Fuselage: deep slab-sided warm varnished plywood with metal nose engine bay ---
  const fuselage: LoftStation[] = [
    slabStation(-1.82, 0.33, -0.34, 0.38),
    slabStation(-1.18, 0.40, -0.44, 0.48),
    slabStation(0.00, 0.41, -0.46, 0.50),
    slabStation(1.05, 0.39, -0.44, 0.49),
    slabStation(2.25, 0.27, -0.30, 0.38),
    slabStation(HINGE_Z, 0.04, -0.06, 0.17),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) =>
    segment === 0 ? METAL : undersideEdge(edge) ? PLYWOOD_UNDER : PLYWOOD,
  );
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Raised sheet-metal engine louvre side panels behind the nose radiator.
  for (const s of [-1, 1]) {
    add(exterior, new Mesh(new BoxGeometry(0.018, 0.36, 0.62), metal), s * 0.405, 0.06, -0.82);
  }

  // --- Blunt car-style nose radiator (1916 Austro-Daimler hallmark) ---
  add(exterior, new Mesh(new BoxGeometry(0.64, 0.72, 0.10), brass), 0, NOSE_Y, -1.85);
  add(exterior, new Mesh(new BoxGeometry(0.56, 0.64, 0.115), mat(0x232323, { roughness: 0.85 })), 0, NOSE_Y, -1.855);
  // Crisp vertical shutter grille bars across the radiator core.
  for (let i = -3; i <= 3; i++) {
    add(exterior, new Mesh(new BoxGeometry(0.018, 0.62, 0.02), brass), i * 0.08, NOSE_Y, -1.915);
  }
  // Radiator filler neck & cap atop the nose radiator.
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.042, 0.09, 8), brass), 0, 0.44, -1.85);

  // --- Exposed upright 160 hp Austro-Daimler inline-6 cylinders & swept starboard exhaust ---
  add(exterior, new Mesh(new BoxGeometry(0.18, 0.20, 0.96), steel), 0, 0.53, -1.16);
  for (let i = 0; i < 6; i++) {
    const cz = -1.56 + i * 0.155;
    add(exterior, new Mesh(new CylinderGeometry(0.056, 0.060, 0.18, 8), steel), 0, 0.63, cz);
    // Copper-jacketed water-cooling collars & exhaust stubs on starboard side.
    exterior.add(bar(new Vector3(0.06, 0.65, cz), new Vector3(0.24, 0.63, cz + 0.04), 0.020, exhaustMat, 5));
  }
  // Overhead valve rocker bar along the inline-6 tops.
  add(exterior, new Mesh(new CylinderGeometry(0.032, 0.032, 0.94, 8).rotateX(Math.PI / 2), metal), 0, 0.73, -1.16);
  // Swept starboard collector exhaust pipe running down past the cockpit side.
  exterior.add(bar(new Vector3(0.24, 0.63, -1.52), new Vector3(0.32, 0.60, -0.72), 0.038, exhaustMat, 6));
  exterior.add(bar(new Vector3(0.32, 0.60, -0.72), new Vector3(0.45, 0.46, -0.10), 0.042, exhaustMat, 6));
  exterior.add(bar(new Vector3(0.45, 0.46, -0.10), new Vector3(0.45, 0.34, 0.44), 0.042, exhaustMat, 6));
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0.45, 0.34, 0.48);
  exterior.add(exhaust);

  // --- Two-blade wooden propeller (front tip at z = -2.01 -> total length = 6.35 m) ---
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.94);
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.075, 0.105, 0.14, 10).rotateX(Math.PI / 2), steel), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.165, 1.12, 0.044), wood);
    blade.position.y = sign * 0.62;
    blade.rotation.y = 0.25 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.18, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Cockpit opening, stitched leather coaming, headrest & angled windscreen ---
  const cockpitZ = EYE.z + 0.10;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.29, 0.345, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, cockpitZ);

  // Tapered varnished-plywood dorsal headrest behind the pilot.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.13 + 0.06 * Math.min(h / 0.12, 1);
    const y0 = fuselageTop(z) - 0.01;
    return {
      z,
      points: [
        [w, y0],
        [0.82 * w, y0 + 0.65 * h],
        [0.35 * w, y0 + h],
        [-0.35 * w, y0 + h],
        [-0.82 * w, y0 + 0.65 * h],
        [-w, y0],
      ],
    };
  };
  exterior.add(
    new Mesh(
      loft([deck(1.22, 0), deck(1.32, 0.13), deck(1.76, 0.09), deck(2.30, 0)], () => PLYWOOD),
      mat(0xffffff, { vertexColors: true }),
    ),
  );

  const screen = new Mesh(
    new BoxGeometry(0.30, 0.13, 0.012),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, top + 0.075, EYE.z - 0.28);

  // --- Upper wing: 8.50 m span (±4.25 m), cream linen, centre cutout, upper ailerons ---
  const upper = new Group();
  upper.position.y = UPPER_Y;
  const upperOutline: [number, number][] = [
    [-4.04, 0.62], [4.04, 0.62], [4.25, 0.42], [4.25, -0.46],
    [2.32, -0.46], [2.32, -0.86], [0.54, -0.86], [0.34, -0.42],
    [-0.34, -0.42], [-0.54, -0.86], [-2.32, -0.86], [-2.32, -0.46],
    [-4.25, -0.46], [-4.25, 0.42],
  ];
  wingPanel(upper, upperOutline, WING_T, linen, linenUnder);

  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.88, 0.40, s * 3.28, 0, 0.46, linen, linenUnder, 0.048));
    const topCross = balkenkreuz(0.92);
    topCross.rotation.x = -Math.PI / 2;
    add(upper, topCross, s * 3.24, WING_T / 2 + 0.005, -0.02);
  }

  // --- Distinctive streamlined "coffin-pod" fairing for unsynchronised 8 mm Schwarzlose MG ---
  // Mounted right on TOP of the upper wing centre section, firing cleanly over the propeller arc!
  const pod = new Group();
  pod.position.set(0, WING_T / 2, 0);
  const podProfile = (z: number, hw: number, bottom: number, topY: number): LoftStation => ({
    z,
    points: [
      [hw * 0.85, bottom],
      [hw, bottom + (topY - bottom) * 0.25],
      [hw * 0.92, topY - (topY - bottom) * 0.20],
      [hw * 0.55, topY],
      [-hw * 0.55, topY],
      [-hw * 0.92, topY - (topY - bottom) * 0.20],
      [-hw, bottom + (topY - bottom) * 0.25],
      [-hw * 0.85, bottom],
    ],
  });
  const podStations: LoftStation[] = [
    podProfile(-0.94, 0.055, 0.05, 0.14),
    podProfile(-0.66, 0.105, 0.00, 0.22),
    podProfile(-0.02, 0.115, 0.00, 0.23),
    podProfile(0.24, 0.085, 0.01, 0.18),
    podProfile(0.41, 0.025, 0.02, 0.09),
  ];
  pod.add(new Mesh(loft(podStations, () => METAL), mat(0xffffff, { vertexColors: true, metalness: 0.45, roughness: 0.42 })));
  // Side cooling slots & mounting brackets securing the coffin pod to the wing centre section.
  for (const s of [-1, 1]) {
    add(pod, new Mesh(new BoxGeometry(0.012, 0.06, 0.50), steel), s * 0.112, 0.11, -0.32);
  }
  // Protruding Schwarzlose barrel jacket + flash cone at nose of coffin pod.
  add(pod, new Mesh(new CylinderGeometry(0.032, 0.036, 0.28, 8).rotateX(Math.PI / 2), steel), 0, 0.10, -0.98);
  add(pod, new Mesh(new CylinderGeometry(0.018, 0.022, 0.14, 7).rotateX(Math.PI / 2), steel), 0, 0.10, -1.12);
  // Muzzle anchor right at the coffin-pod gun tip!
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(0, 0.10, -1.20);
  pod.add(muzzle);
  upper.add(pod);

  exterior.add(upper);

  // --- Lower wing: equal 8.50 m span (±4.25 m), 0.28 m positive stagger, 1.5° dihedral ---
  const lowerHalfSpan = (4.25 - LOWER_ROOT_X) / Math.cos(DIHEDRAL);
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT_X, LOWER_Y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = lowerHalfSpan;
    const outline: [number, number][] = [
      [0, 0.34], [s * (L - 0.20), 0.34], [s * L, 0.14],
      [s * L, -0.84], [s * (L - 0.18), -1.02], [0, -1.02],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, linen, linenUnder);
    const botCross = balkenkreuz(0.84);
    botCross.rotation.x = Math.PI / 2;
    add(half, botCross, s * (L - 0.92), UNDER_Y, 0.30);
    exterior.add(half);
  }

  // --- ICONIC "STAR-STRUTTER" (SPINNE) INTERPLANE TRUSS — ZERO RIGGING WIRES! ---
  // On each side, 4 diagonal V-struts converge to a central X/star junction halfway between
  // the upper and lower wings, linking inboard & outboard front/rear spars cleanly in 3D.
  const upperBottom = UPPER_Y - WING_T / 2;
  const lowerTopAt = (x: number) => LOWER_Y + Math.max(0, Math.abs(x) - LOWER_ROOT_X) * Math.tan(DIHEDRAL) + WING_T / 2;
  const strutMat = mat(0x3a3228, { metalness: 0.35, roughness: 0.55 });
  for (const s of [-1, 1]) {
    // Short steel centre-section cabane struts bracing the upper wing root & gun pod.
    exterior.add(bar(new Vector3(s * 0.36, 0.45, -0.58), new Vector3(s * 0.42, upperBottom, -0.44), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.36, 0.46, 0.14), new Vector3(s * 0.42, upperBottom, 0.28), 0.022, steel));

    // Central Star-Strutter X-junction node halfway between upper & lower wings!
    const xIn = s * 0.46;
    const xOut = s * 3.04;
    const starHub = new Vector3(s * 1.76, (upperBottom + lowerTopAt(1.76)) * 0.5, 0.11);

    // 4 upper V-strut legs converging down from upper wing spars (inboard & outboard, front & rear) to starHub.
    const upperNodes = [
      new Vector3(xIn, upperBottom, -0.44),
      new Vector3(xIn, upperBottom, 0.40),
      new Vector3(xOut, upperBottom, -0.44),
      new Vector3(xOut, upperBottom, 0.40),
    ];
    // 4 lower V-strut legs diverging from starHub down to lower wing spars (inboard & outboard, front & rear).
    const lowerNodes = [
      new Vector3(xIn, lowerTopAt(xIn), -0.18),
      new Vector3(xIn, lowerTopAt(xIn), 0.68),
      new Vector3(xOut, lowerTopAt(xOut), -0.18),
      new Vector3(xOut, lowerTopAt(xOut), 0.68),
    ];
    for (const pt of upperNodes) exterior.add(bar(pt, starHub, 0.028, strutMat, 6));
    for (const pt of lowerNodes) exterior.add(bar(starHub, pt, 0.028, strutMat, 6));

    // Prominent forged steel star-junction collar / gusset at the X convergence point.
    const hubCollar = new Mesh(new SphereGeometry(0.068, 8, 6), steel);
    hubCollar.scale.set(1.15, 0.85, 1.4);
    add(exterior, hubCollar, starHub.x, starHub.y, starHub.z);
  }

  // --- Tail: swept horizontal tailplane + small teardrop rudder with A-H red-white-red stripes ---
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.18, -2.66], [0.18, -2.66], [1.26, -3.28], [1.36, -3.50],
    [1.36, -3.64], [-1.36, -3.64], [-1.36, -3.50], [-1.26, -3.28],
  ];
  tail.add(new Mesh(slab(tailplane, 0.045), linen));
  add(tail, new Mesh(slab(tailplane, 0.004), linenUnder), 0, -0.026, 0);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.28, 0.44, s * 0.70, 0, 3.64, linen, linenUnder, 0.038));
  }
  exterior.add(tail);

  // Small low triangular dorsal fin fairing ahead of the teardrop balanced rudder.
  const fin: [number, number][] = [
    [-HINGE_Z, 0.15],
    [-3.12, 0.17],
    [-HINGE_Z, 0.42],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.042), mat(PLYWOOD)));

  // Teardrop rudder (HINGE_Z 3.66 + 0.68 = 4.34 -> total length = 4.34 - (-2.01) = 6.35 m).
  // Painted in bold horizontal Austro-Hungarian red-white-red bands!
  const rudderOutline: [number, number][] = [
    [0.0, -0.10],
    [0.24, -0.12],
    [0.54, 0.04],
    [0.68, 0.30],
    [0.62, 0.62],
    [0.40, 0.84],
    [0.14, 0.92],
    [-0.12, 0.80], // small upper aerodynamic horn balance ahead of hinge
    [-0.08, 0.46],
    [0.0, 0.42],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  // Slice horizontally in Y (-0.12 .. 0.92) into 3 equal Austro-Hungarian bands: Red / White / Red.
  const yBands: [number, number, number][] = [
    [-0.14, 0.22, AH_RED],
    [0.22, 0.57, WHITE],
    [0.57, 0.94, AH_RED],
  ];
  const swapped: [number, number][] = rudderOutline.map(([a, u]) => [u, a]);
  for (const [y0, y1, col] of yBands) {
    const slice = clipX(swapped, y0, y1);
    if (slice.length >= 3) {
      rudder.add(new Mesh(sideSlab(slice.map(([u, a]) => [-a, u]), 0.042), mat(col)));
    }
  }
  exterior.add(rudder);

  // KuK black crosses seated flush on the slab-sided varnished plywood rear fuselage.
  for (const s of [-1, 1]) {
    const c = balkenkreuz(0.46);
    c.rotation.y = Math.atan2(s, 0.10);
    add(exterior, c, s * 0.285, 0.04, 2.15);
  }

  // --- Undercarriage: matches spec.gear.mainWheel [0.76, -1.50, -0.58] ---
  const AXLE = new Vector3(0, -1.16, -0.58);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.34, -0.44, -1.04), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.025, steel));
    exterior.add(bar(new Vector3(s * 0.34, -0.44, -0.14), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.025, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.095, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.76, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.26, 0.26, 0.105, 14).rotateZ(Math.PI / 2), linen), s * 0.76, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.79, AXLE.y, AXLE.z), new Vector3(0.79, AXLE.y, AXLE.z), 0.028, steel));
  // Tail skid: tip bottom at y = -0.56 m, matches spec.gear.tail [0, -0.56, 3.55].
  exterior.add(bar(new Vector3(0, -0.14, 3.04), new Vector3(0, -0.54, 3.54), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.08, 3.46), new Vector3(0, -0.39, 3.36), 0.014, steel));

  // --- Pilot, cockpit interior & eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.37, 0.38);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- All 7 core hit zones (stackedWingHit for biplane wings) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.86, 0.94, 1.08, 0, 0.08, -1.32);
  hit('pilot', 0.50, 0.80, 0.60, 0, 0.54, cockpitZ);
  hit('fuel', 0.66, 0.54, 0.58, 0, 0.04, 0.05);
  add(root, stackedWingHit('hit_wing_L', 2, 3.85, 1.54, 1.68, hitMat), -2.32, 0.26, 0.14);
  add(root, stackedWingHit('hit_wing_R', 2, 3.85, 1.54, 1.68, hitMat), 2.32, 0.26, 0.14);
  hit('tail', 2.75, 1.15, 1.35, 0, 0.34, 3.66);
  hit('fuselage', 0.86, 0.96, 4.30, 0, 0.04, 1.20);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 0.0) return 0.50;
  if (z < 1.05) return 0.50 - (0.01 * z) / 1.05;
  if (z < 2.25) return 0.49 - (0.11 * (z - 1.05)) / 1.20;
  return 0.38 - (0.21 * (z - 2.25)) / (HINGE_Z - 2.25);
}
