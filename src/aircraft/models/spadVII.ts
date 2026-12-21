import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly SPAD S.VII C.1 (1916), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 7.82 m (upper ±3.91 m) / 7.48 m (lower), length 6.08 m,
 * chord ~1.36 m, round brass-rimmed circular radiator nose for the 180 hp Hispano-Suiza 8Ab V8,
 * slender horizontal exhaust pipes down both flanks, single centreline .303 Vickers gun,
 * classic SPAD mid-bay intermediate strut bracing, crisp squared-off wingtips, triangular fin,
 * and tricolour rudder.
 *
 * Paint: classic 1916 cream clear-doped linen (CDL) overall with brushed aluminium engine
 * panels, warm brass radiator bezel, French red-white-blue cocardes and rudder stripes.
 */

const LINEN = 0xe3d5b2; // 1916 cream clear-doped linen (CDL) upper/sides
const LINEN_UNDER = 0xd2c49e; // slightly shaded CDL underside
const METAL = 0xa9aba3; // brushed aluminium engine cowling panels
const BRASS = 0xb59142; // brass radiator rim & filler cap (distinct from pilot goggles 0x9c7d44)
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const FR_BLUE = 0x1f3a8a;
const FR_RED = 0xb42a2a;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.55;
/** Pilot eye position: seated cleanly in the open cockpit behind the upper wing cutout. */
const EYE = new Vector3(0, 0.74, 0.80);

const UPPER_Y = 0.85;
const WING_T = 0.066;
const LOWER_ROOT = new Vector3(0.38, -0.38, 0);
const DIHEDRAL = (1.5 * Math.PI) / 180;
const LOWER_SPAN = 3.36; // 0.38 + 3.36 = 3.74 m -> 7.48 m lower span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

export function createSpadVII(): Group {
  const root = new Group();
  root.name = 'spad-vii';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const linen = mat(LINEN);
  const linenUnder = mat(LINEN_UNDER, { emissive: 0x363124 });
  const metal = mat(METAL, { metalness: 0.5, roughness: 0.42 });
  const brass = mat(BRASS, { metalness: 0.65, roughness: 0.32 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const exhaustMat = mat(0x3c3530, { metalness: 0.5, roughness: 0.5 });

  // --- Fuselage: crisp box-section with rounded upper decking, metal around engine, CDL aft ---
  const fuselage: LoftStation[] = [
    station(-1.82, 0.37, -0.34, 0.43),
    station(-1.05, 0.39, -0.43, 0.45),
    station(0.45, 0.39, -0.44, 0.44),
    station(1.60, 0.29, -0.34, 0.37),
    station(HINGE_Z, 0.04, -0.06, 0.18),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) =>
    segment === 0 ? METAL : undersideEdge(edge) ? LINEN_UNDER : LINEN,
  );
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Brushed aluminium side access panels & sleek low-profile V8 cylinder-head fairings.
  for (const s of [-1, 1]) {
    add(exterior, new Mesh(new BoxGeometry(0.024, 0.11, 0.90), metal), s * 0.382, 0.25, -1.32);
    add(exterior, new Mesh(new BoxGeometry(0.06, 0.055, 0.84), metal), s * 0.24, 0.435, -1.30);
  }

  // Open cockpit: dark interior hole, stitched leather coaming rim, and small angled windscreen.
  const cockpitZ = EYE.z + 0.10;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.29, 0.34, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, cockpitZ);

  // Sleek tapered headrest fairing behind the cockpit.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.14 + 0.10 * Math.min(h / 0.12, 1);
    const y0 = fuselageTop(z) - 0.01;
    return {
      z,
      points: [
        [w, y0],
        [0.82 * w, y0 + 0.65 * h],
        [0.34 * w, y0 + h],
        [-0.34 * w, y0 + h],
        [-0.82 * w, y0 + 0.65 * h],
        [-w, y0],
      ],
    };
  };
  exterior.add(
    new Mesh(
      loft([deck(1.24, 0), deck(1.36, 0.12), deck(1.78, 0.09), deck(2.38, 0)], () => LINEN),
      mat(0xffffff, { vertexColors: true }),
    ),
  );

  // Small framed windscreen ahead of the cockpit rim.
  const screen = new Mesh(
    new BoxGeometry(0.32, 0.13, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.4;
  add(exterior, screen, 0, top + 0.075, cockpitZ - 0.34);

  // --- Single synchronised .303 Vickers machine gun right on the centreline ---
  add(exterior, new Mesh(new BoxGeometry(0.26, 0.05, 1.15), metal), 0, 0.46, -1.16);
  add(exterior, new Mesh(new CylinderGeometry(0.04, 0.04, 0.96, 8).rotateX(Math.PI / 2), steel), 0, 0.51, -1.20);
  add(exterior, new Mesh(new BoxGeometry(0.10, 0.12, 0.30), steel), 0, 0.52, -0.56);
  // Small offset Aldis optical tube sight beside the Vickers.
  add(exterior, new Mesh(new CylinderGeometry(0.016, 0.016, 0.42, 6).rotateX(Math.PI / 2), brass), 0.09, 0.55, -0.48);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(0, 0.51, -1.70);
  exterior.add(muzzle);

  // --- Iconic round circular radiator nose with brass rim, shutter grille & two-blade propeller ---
  // Outer metal cowling ring + brass front bezel.
  add(exterior, new Mesh(new CylinderGeometry(0.41, 0.41, 0.12, 20).rotateX(Math.PI / 2), metal), 0, NOSE_Y, -1.84);
  const bezel = new Mesh(new RingGeometry(0.355, 0.415, 20), brass);
  bezel.rotation.y = Math.PI;
  add(exterior, bezel, 0, NOSE_Y, -1.902);
  // Dark recessed radiator honeycomb backing.
  const radFace = new Mesh(new CircleGeometry(0.36, 18), mat(0x1b1a18));
  radFace.rotation.y = Math.PI;
  add(exterior, radFace, 0, NOSE_Y, -1.898);
  // Brass vertical shutter slats across the circular radiator face.
  const slatMat = mat(0x282622, { metalness: 0.35, roughness: 0.45 });
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.078;
    const h = 2 * Math.sqrt(Math.max(0.345 * 0.345 - x * x, 0.01));
    add(exterior, new Mesh(new BoxGeometry(0.024, h, 0.016), i % 2 === 0 ? brass : slatMat), x, NOSE_Y, -1.904);
  }
  // Small brass radiator filler cap on top of the nose ring.
  add(exterior, new Mesh(new CylinderGeometry(0.032, 0.036, 0.05, 8), brass), 0, NOSE_Y + 0.42, -1.84);

  // Two-blade wooden propeller (direct-drive Hispano-Suiza 8Ab, nose tip z = -2.00).
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.96);
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.075, 0.11, 0.12, 10).rotateX(-Math.PI / 2), steel), 0, 0, 0.01);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.16, 1.12, 0.044), wood);
    blade.position.y = sign * 0.64; // tip at 0.64 + 0.56 = 1.20 m
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.20, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // Slender horizontal exhaust pipes running cleanly along both flanks.
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    exterior.add(bar(new Vector3(s * 0.41, 0.14, -1.56), new Vector3(s * 0.42, 0.10, 0.18), 0.036, exhaustMat, 6));
    // Short stub headers into the cowling.
    for (const hz of [-1.46, -1.24, -1.02, -0.80]) {
      exterior.add(bar(new Vector3(s * 0.36, 0.22, hz), new Vector3(s * 0.415, 0.13, hz), 0.018, exhaustMat, 5));
    }
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.set(s * 0.42, 0.10, 0.22);
    exterior.add(exhaust);
  }

  // --- Upper wing: 7.82 m span (±3.91 m), crisp squared-off wingtips, cockpit cutout, upper ailerons ---
  const upper = new Group();
  upper.position.y = UPPER_Y;
  const upperOutline: [number, number][] = [
    [-3.84, 0.56], [3.84, 0.56], [3.91, 0.48], [3.91, -0.44], [1.96, -0.44], [1.96, -0.78],
    [0.44, -0.78], [0.30, -0.42], [-0.30, -0.42], [-0.44, -0.78],
    [-1.96, -0.78], [-1.96, -0.44], [-3.91, -0.44], [-3.91, 0.48],
  ];
  wingPanel(upper, upperOutline, WING_T, linen, linenUnder);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.92, 0.34, s * 2.93, 0, 0.44, linen, linenUnder, 0.044));
    const r = cocarde(0.46);
    r.rotation.x = -Math.PI / 2;
    add(upper, r, s * 2.86, WING_T / 2 + 0.004, -0.02);
    const u = cocarde(0.42);
    u.rotation.x = Math.PI / 2;
    add(upper, u, s * 3.32, UNDER_Y, -0.02);
  }
  exterior.add(upper);

  // --- Lower wing: 7.48 m span (±3.74 m), slight positive stagger & 1.5° dihedral, squared tips ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    const outline: [number, number][] = [
      [0, 0.24], [s * (L - 0.08), 0.24], [s * L, 0.16], [s * L, -0.82], [s * (L - 0.08), -0.88], [0, -0.92],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, linen, linenUnder);
    const u = cocarde(0.40);
    u.rotation.x = Math.PI / 2;
    add(half, u, s * 2.30, UNDER_Y, 0.34);
    exterior.add(half);
  }

  // --- Iconic SPAD strut & rigging layout: cabane struts, mid-bay intermediate struts, outer interplane struts ---
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T / 2;
  const upperBottom = UPPER_Y - WING_T / 2;
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  for (const s of [-1, 1]) {
    // Splayed steel cabane struts from engine bearers up to upper wing.
    exterior.add(bar(new Vector3(s * 0.35, 0.44, -0.84), new Vector3(s * 0.48, upperBottom, -0.36), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.35, 0.44, -0.14), new Vector3(s * 0.48, upperBottom, 0.42), 0.022, steel));
    // Outer wooden interplane struts.
    const sx = s * 2.52;
    const ly = lowerY(sx);
    exterior.add(bar(new Vector3(sx, ly, -0.10), new Vector3(sx, upperBottom, -0.38), 0.028, wood));
    exterior.add(bar(new Vector3(sx, ly, 0.70), new Vector3(sx, upperBottom, 0.48), 0.028, wood));
    // Signature SPAD intermediate mid-bay vertical struts (giving the classic two-bay SPAD look!).
    const mx = s * 1.44;
    const mly = lowerY(mx);
    exterior.add(bar(new Vector3(mx, mly, -0.10), new Vector3(mx, upperBottom, -0.38), 0.017, wood));
    exterior.add(bar(new Vector3(mx, mly, 0.70), new Vector3(mx, upperBottom, 0.48), 0.017, wood));
    // Cross-bracing flying & landing wires crossing neatly at the mid-bay struts.
    for (const [zl, zu] of [[-0.10, -0.38], [0.70, 0.48]]) {
      exterior.add(bar(new Vector3(s * 0.42, -0.36, zl), new Vector3(sx, upperBottom, zu), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * 0.46, upperBottom, zu), new Vector3(sx, ly, zl), 0.007, wire, 3));
    }
  }

  // --- Tail: crisp tapered tailplane, triangular SPAD VII fin, and tricolour rudder ---
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.20, -2.84], [0.20, -2.84], [1.26, -3.12], [1.40, -3.30],
    [1.40, -3.52], [-1.40, -3.52], [-1.40, -3.30], [-1.26, -3.12],
  ];
  tail.add(new Mesh(slab(tailplane, 0.045), linen));
  add(tail, new Mesh(slab(tailplane, 0.004), linenUnder), 0, -0.026, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.32, 0.40, s * 0.74, 0, 3.52, linen, linenUnder, 0.038));
  exterior.add(tail);

  // Triangular SPAD VII fixed fin (crisper straight leading edge than SPAD XIII).
  const fin: [number, number][] = [
    [-3.55, 0.16], [-2.76, 0.16], [-3.42, 0.84], [-3.55, 0.88],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.045), linen));

  // Tricolour rudder (blue at hinge, white middle, red trailing edge; aft tip at z = 4.08 -> total length 6.08 m).
  const RUDDER_DEPTH = 0.53;
  const rudderOutline: [number, number][] = [
    [0, -0.04], [0.28, -0.04], [0.46, 0.14], [0.53, 0.42], [0.48, 0.72], [0.34, 0.94], [0.12, 1.02], [0, 1.02],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [FR_BLUE, WHITE, FR_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.042), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage cocardes on the tapering rear flanks.
  for (const s of [-1, 1]) {
    const r = cocarde(0.26);
    r.rotation.y = Math.atan2(s, 0.13);
    add(exterior, r, s * 0.27, 0.01, 1.82);
  }

  // --- Fixed undercarriage: matches spec gear.mainWheel [0.74, -1.46, -0.52] ---
  const AXLE = new Vector3(0, -1.12, -0.52);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.29, -0.43, -0.96), new Vector3(s * 0.59, AXLE.y, AXLE.z), 0.025, steel));
    exterior.add(bar(new Vector3(s * 0.29, -0.44, -0.14), new Vector3(s * 0.59, AXLE.y, AXLE.z), 0.025, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.095, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.74, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.26, 0.26, 0.105, 14).rotateZ(Math.PI / 2), linenUnder), s * 0.74, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.77, AXLE.y, AXLE.z), new Vector3(0.77, AXLE.y, AXLE.z), 0.028, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.56, 3.55].
  exterior.add(bar(new Vector3(0, -0.11, 3.08), new Vector3(0, -0.54, 3.53), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.05, 3.50), new Vector3(0, -0.39, 3.36), 0.014, steel));

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x4a3b2a));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.38, 0.28);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (all 7 core zones, stackedWingHit for biplane wings) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.90, 0.90, 0.96, 0, 0.03, -1.38);
  hit('pilot', 0.50, 0.76, 0.58, 0, 0.45, cockpitZ);
  hit('fuel', 0.68, 0.52, 0.58, 0, 0.04, 0.20);
  add(root, stackedWingHit('hit_wing_L', 2, 3.46, 1.35, 1.42, hitMat), -2.14, 0.24, 0.14);
  add(root, stackedWingHit('hit_wing_R', 2, 3.46, 1.35, 1.42, hitMat), 2.14, 0.24, 0.14);
  hit('tail', 2.85, 1.15, 1.20, 0, 0.40, 3.55);
  hit('fuselage', 0.80, 0.86, 4.25, 0, 0.02, 1.22);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < -1.05) return 0.43 + (0.02 * (z + 1.82)) / 0.77;
  if (z < 0.45) return 0.45 - (0.01 * (z + 1.05)) / 1.5;
  if (z < 1.60) return 0.44 - (0.07 * (z - 0.45)) / 1.15;
  return 0.37 - (0.19 * (z - 1.60)) / (HINGE_Z - 1.60);
}

/** French cocarde: red outside, white, blue centre. Faces +Z. */
function cocarde(radius: number): Group {
  return roundel([
    [radius, FR_RED],
    [radius * 0.66, WHITE],
    [radius * 0.33, FR_BLUE],
  ]);
}
