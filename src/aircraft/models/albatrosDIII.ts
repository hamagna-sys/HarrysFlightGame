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
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab, stackedWingHit } from './parts';
import { balkenkreuz, buildCockpit, buildPilot, camoStrips, flap, paintStrips, wingPanel } from './biplaneParts';

/**
 * Low-poly Albatros D.III (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.05 m (upper) / 8.75 m (lower narrow-chord sesquiplane),
 * length 7.33 m.
 *
 * Iconic "Bloody April" 1917 silhouette — visually distinct from the rounder Albatros D.V:
 *   - Flat-sided semi-monocoque varnished birch plywood fuselage (slab-sided octagonal
 *     profile with arched upper turtle-deck, NOT circular like D.V).
 *   - Pointed blunt-tip Jasta 11 crimson spinner and two-blade mahogany propeller.
 *   - Exposed upright 160 hp Mercedes D.III inline-6 cylinders with overhead camshaft and
 *     tall swept starboard exhaust pipe.
 *   - Offset starboard wing-mounted Teeves & Braun radiator with coolant pipes.
 *   - Signature V-shaped interplane struts converging onto the narrow-chord lower wing.
 *   - Angular squared-off dorsal fin, rounded rudder, and ventral fin.
 *   - 3-tone 1917 German wing camouflage (dark green / rust-brown / light green) over
 *     pale blue undersides, Jasta 11 crimson nose/tail/wheel trim, and crisp crosses.
 */

const PLYWOOD = 0xc89958; // varnished birch plywood flat-sided fuselage
const JASTA_RED = 0xa61d1d; // Jasta 11 crimson nose, spinner, headrest, tail & wheel covers
const DARK_GREEN = 0x3e5232; // 1917 German wing camo: dark green
const RUST_BROWN = 0x6f432b; // 1917 German wing camo: rust-brown
const LIGHT_GREEN = 0x6b7f48; // 1917 German wing camo: light green
const SKY_BLUE = 0x9ac0d6; // pale blue underside
const WOOD = 0x764e2a;
const STEEL = 0x2b2b2b;
const METAL = 0x929699;
const BRASS = 0x9d7a3c;

/** Rudder hinge line (vertical sternpost at end of fuselage). */
const HINGE_Z = 4.28;
/** Pilot eye position: snugly behind the upper-wing cutout, 0.32 m above cockpit decking. */
const EYE = new Vector3(0, 0.81, 1.00);

const UPPER_Y = 0.89;
const WING_T = 0.07;
const LOWER_ROOT = new Vector3(0.40, -0.40, 0);
const DIHEDRAL = (1.8 * Math.PI) / 180;
const LOWER_SPAN = 3.975; // 0.40 + 3.975 * cos(1.8°) ≈ 4.373 m -> 8.75 m lower span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

/**
 * Flat-sided semi-monocoque cross-section (8-gon, anticlockwise seen from +Z):
 * straight vertical plywood side panels, gently beveled belly, and arched upper decking.
 */
function flatSidedStation(z: number, hw: number, bottom: number, top: number): LoftStation {
  const h = top - bottom;
  return {
    z,
    points: [
      [0.64 * hw, bottom],
      [hw, bottom + 0.16 * h],
      [hw, top - 0.24 * h],
      [0.52 * hw, top],
      [-0.52 * hw, top],
      [-hw, top - 0.24 * h],
      [-hw, bottom + 0.16 * h],
      [-0.64 * hw, bottom],
    ],
  };
}

export function createAlbatrosDIII(): Group {
  const root = new Group();
  root.name = 'albatros-diii';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const jastaRed = mat(JASTA_RED);
  const darkGreen = mat(DARK_GREEN);
  const rustBrown = mat(RUST_BROWN);
  const lightGreen = mat(LIGHT_GREEN);
  const skyBlue = mat(SKY_BLUE, { emissive: 0x243038 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.45 });
  const metal = mat(METAL, { metalness: 0.52, roughness: 0.38 });
  const brass = mat(BRASS, { metalness: 0.55, roughness: 0.35 });
  const exhaustMat = mat(0x3c332c, { metalness: 0.5, roughness: 0.5 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Flat-sided varnished plywood fuselage (distinctly slab-sided vs oval D.V) ---
  const fuselage: LoftStation[] = [
    flatSidedStation(-2.08, 0.24, -0.20, 0.28),
    flatSidedStation(-1.42, 0.40, -0.40, 0.46),
    flatSidedStation(-0.20, 0.43, -0.44, 0.50),
    flatSidedStation(1.00, 0.40, -0.42, 0.49),
    flatSidedStation(2.50, 0.26, -0.28, 0.36),
    flatSidedStation(3.52, 0.14, -0.15, 0.22),
    flatSidedStation(HINGE_Z, 0.04, -0.06, 0.14),
  ];
  // Segment 0 = Jasta 11 crimson nose, segments 1-4 = varnished plywood, segment 5 = crimson tail.
  const fuselageGeo = loft(fuselage, (segment) => (segment === 0 || segment === 5 ? JASTA_RED : PLYWOOD));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Sheet-metal side engine inspection panels just aft of the red nose band.
  for (const s of [-1, 1]) {
    add(exterior, new Mesh(new BoxGeometry(0.018, 0.34, 0.72), metal), s * 0.415, 0.08, -1.04);
  }

  // --- Exposed upright 160 hp Mercedes D.III inline-6 cylinders & tall side exhaust ---
  add(exterior, new Mesh(new BoxGeometry(0.18, 0.22, 0.94), steel), 0, 0.55, -1.08);
  for (let i = 0; i < 6; i++) {
    const cz = -1.46 + i * 0.15;
    add(exterior, new Mesh(new CylinderGeometry(0.056, 0.06, 0.17, 8), steel), 0, 0.65, cz);
  }
  // Overhead camshaft housing running along the 6 cylinder tops.
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 0.92, 8).rotateX(Math.PI / 2), metal), 0, 0.75, -1.08);
  // Signature Albatros D.III tall swept starboard exhaust collector & side pipe.
  for (let i = 0; i < 6; i++) {
    const cz = -1.46 + i * 0.15;
    exterior.add(bar(new Vector3(0.06, 0.66, cz), new Vector3(0.24, 0.64, cz + 0.05), 0.02, exhaustMat, 5));
  }
  exterior.add(bar(new Vector3(0.24, 0.64, -1.42), new Vector3(0.32, 0.63, -0.60), 0.038, exhaustMat, 6));
  exterior.add(bar(new Vector3(0.32, 0.63, -0.60), new Vector3(0.46, 0.48, -0.05), 0.042, exhaustMat, 6));
  exterior.add(bar(new Vector3(0.46, 0.48, -0.05), new Vector3(0.46, 0.36, 0.58), 0.042, exhaustMat, 6));
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0.46, 0.36, 0.61);
  exterior.add(exhaust);

  // --- Twin synchronised 7.92 mm Spandau LMG 08/15 machine guns ---
  for (const [i, x] of [[1, -0.165], [2, 0.165]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 0.94, 7).rotateX(Math.PI / 2), steel), x, 0.56, -0.96);
    add(exterior, new Mesh(new BoxGeometry(0.085, 0.11, 0.28), steel), x, 0.56, -0.36);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.56, -1.46);
    exterior.add(muzzle);
  }

  // --- Cockpit opening, leather coaming, headrest & windscreen ---
  const top = 0.49;
  const hole = new Mesh(new CircleGeometry(0.30, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, EYE.z + 0.10);
  const rim = new Mesh(new RingGeometry(0.30, 0.355, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, EYE.z + 0.10);

  // Jasta 11 crimson streamlined dorsal headrest behind the cockpit.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.13 + 0.07 * Math.min(h / 0.14, 1);
    const y0 = 0.46 - Math.max(0, z - 1.42) * 0.085;
    return {
      z,
      points: [
        [w, y0],
        [0.8 * w, y0 + 0.65 * h],
        [0.35 * w, y0 + h],
        [-0.35 * w, y0 + h],
        [-0.8 * w, y0 + 0.65 * h],
        [-w, y0],
      ],
    };
  };
  exterior.add(
    new Mesh(
      loft([deck(1.42, 0), deck(1.50, 0.15), deck(1.92, 0.11), deck(2.50, 0)], () => JASTA_RED),
      mat(0xffffff, { vertexColors: true }),
    ),
  );

  // Small slanted glass windscreen ahead of pilot's eyes.
  const screen = new Mesh(
    new BoxGeometry(0.30, 0.13, 0.012),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, top + 0.075, EYE.z - 0.28);

  // --- Pointed blunt-tip Jasta 11 spinner (nose tip at z = -2.43) & 2-blade propeller ---
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.12);
  propeller.userData.spin = 1;
  // Blunt-tip tapered spinner cone extending from z = -2.09 to z = -2.43.
  add(propeller, new Mesh(new CylinderGeometry(0.055, 0.245, 0.34, 14).rotateX(-Math.PI / 2), jastaRed), 0, 0, -0.14);
  const bluntCap = new Mesh(new SphereGeometry(0.055, 10, 6), jastaRed);
  bluntCap.scale.set(1, 1, 0.18);
  add(propeller, bluntCap, 0, 0, -0.30);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.165, 1.15, 0.044), wood);
    blade.position.y = sign * 0.66;
    blade.rotation.y = 0.25 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.24, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Upper wing: 9.05 m span (±4.525 m), 3-tone 1917 camo, upper ailerons only ---
  const upper = new Group();
  upper.position.y = UPPER_Y;
  const upperOutline: [number, number][] = [
    [-4.26, 0.58], [4.26, 0.58], [4.525, 0.34], [4.45, -0.54], [2.44, -0.54], [2.44, -0.92],
    [0.56, -0.92], [0.34, -0.46], [-0.34, -0.46], [-0.56, -0.92],
    [-2.44, -0.92], [-2.44, -0.54], [-4.45, -0.54], [-4.525, 0.34],
  ];
  wingPanel(upper, upperOutline, WING_T, darkGreen, skyBlue);
  // Crisp non-overlapping 3-tone 1917 camo (dark green base + rust-brown + light green).
  paintStrips(upper, camoStrips(-4.28, 4.28, 0.54, -0.50, 0.85, 2.70, -0.60, 0.0), WING_T, rustBrown);
  paintStrips(upper, camoStrips(-4.28, 4.28, 0.54, -0.50, 0.80, 2.70, -0.60, 1.12), WING_T, lightGreen);

  // Offset starboard wing-mounted Teeves & Braun radiator (classic mid-1917 Albatros D.III hallmark).
  add(upper, new Mesh(new BoxGeometry(0.42, WING_T + 0.022, 0.44), brass), 0.34, 0.002, -0.14);
  add(upper, new Mesh(new BoxGeometry(0.48, WING_T + 0.012, 0.50), metal), 0.34, 0.0, -0.14);

  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.00, 0.38, s * 3.44, 0, 0.54, darkGreen, skyBlue));
    const topCross = balkenkreuz(0.95);
    topCross.rotation.x = -Math.PI / 2;
    add(upper, topCross, s * 3.48, WING_T / 2 + 0.005, 0.02);
  }
  exterior.add(upper);

  // Coolant header pipes connecting offset wing radiator down to the Mercedes inline-6.
  exterior.add(bar(new Vector3(0.26, UPPER_Y - 0.03, -0.34), new Vector3(0.08, 0.72, -0.68), 0.016, brass, 5));
  exterior.add(bar(new Vector3(0.42, UPPER_Y - 0.03, -0.34), new Vector3(0.14, 0.68, -0.82), 0.016, brass, 5));

  // --- Narrow-chord sesquiplane lower wing: 8.75 m span (±4.375 m) ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    const outline: [number, number][] = [
      [0, 0.16], [s * (L - 0.22), 0.16], [s * L, -0.04], [s * (L - 0.10), -0.84], [0, -0.84],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, darkGreen, skyBlue);
    const xMin = Math.min(0, s * L);
    const xMax = Math.max(0, s * L);
    paintStrips(half, camoStrips(xMin + 0.12, xMax - 0.12, 0.13, -0.81, 0.75, 2.50, -0.50, 0.2), WING_T, rustBrown);
    paintStrips(half, camoStrips(xMin + 0.12, xMax - 0.12, 0.13, -0.81, 0.72, 2.50, -0.50, 1.25), WING_T, lightGreen);
    const botCross = balkenkreuz(0.76);
    botCross.rotation.x = Math.PI / 2;
    add(half, botCross, s * (L - 0.90), UNDER_Y, 0.34);
    exterior.add(half);
  }

  // --- Signature V-struts, splayed cabane struts & rigging wires ---
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T / 2;
  const upperBottom = UPPER_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    // Splayed steel cabane struts supporting the upper wing above the nose decking.
    exterior.add(bar(new Vector3(s * 0.36, 0.44, -0.78), new Vector3(s * 0.54, upperBottom, -0.38), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.36, 0.44, 0.06), new Vector3(s * 0.54, upperBottom, 0.48), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.36, 0.44, -0.78), new Vector3(s * 0.54, upperBottom, 0.48), 0.015, steel));
    // Signature Albatros D.III V-struts converging to a single spar point on the narrow lower wing.
    const sx = s * 2.86;
    const ly = lowerY(sx);
    const lowerApex = new Vector3(sx, ly, 0.32);
    exterior.add(bar(lowerApex, new Vector3(sx, upperBottom, -0.38), 0.030, steel));
    exterior.add(bar(lowerApex, new Vector3(sx, upperBottom, 0.56), 0.030, steel));
    // Flying & landing rigging wires.
    exterior.add(bar(new Vector3(s * 0.44, -0.38, 0.32), new Vector3(sx, upperBottom, -0.38), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.44, -0.38, 0.32), new Vector3(sx, upperBottom, 0.56), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.54, upperBottom, -0.38), lowerApex, 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.54, upperBottom, 0.48), lowerApex, 0.007, wire, 3));
  }

  // --- Tail: angular/squared-off D.III vertical fin, rounded rudder & ventral fin ---
  const tail = new Group();
  tail.position.set(0, 0.14, 0);
  const tailplane: [number, number][] = [
    [-0.22, -3.14], [0.22, -3.14], [1.26, -3.66], [1.46, -3.96],
    [1.46, -4.24], [-1.46, -4.24], [-1.46, -3.96], [-1.26, -3.66],
  ];
  tail.add(new Mesh(slab(tailplane, 0.05), jastaRed));
  add(tail, new Mesh(slab(tailplane, 0.004), skyBlue), 0, -0.028, 0);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.38, 0.45, s * 0.76, 0, 4.24, jastaRed, skyBlue, 0.04));
  }
  exterior.add(tail);

  // Angular, straight-edged D.III dorsal fin (distinct from D.V's softer curve) + ventral fin.
  const fin: [number, number][] = [
    [-HINGE_Z, 0.14],
    [-3.18, 0.16],
    [-3.82, 0.84],
    [-HINGE_Z, 0.90],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.05), jastaRed));
  const ventralFin: [number, number][] = [
    [-HINGE_Z, -0.02],
    [-3.44, -0.04],
    [-3.96, -0.30],
    [-HINGE_Z, -0.31],
  ];
  exterior.add(new Mesh(sideSlab(ventralFin, 0.04), jastaRed));

  // Rounded rudder extending aft to z = 4.28 + 0.62 = 4.90 m (total length = 7.33 m).
  const rudderOutline: [number, number][] = [
    [0, -0.31], [0.26, -0.26], [0.52, -0.04], [0.62, 0.30], [0.57, 0.68], [0.38, 0.96], [0.16, 1.05], [0, 0.90],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.045), jastaRed));
  exterior.add(rudder);

  // Crisp German crosses on the flat varnished plywood fuselage sides.
  for (const s of [-1, 1]) {
    const c = balkenkreuz(0.46);
    c.rotation.y = Math.atan2(s, 0.092);
    add(exterior, c, s * 0.295, 0.055, 2.22);
  }

  // --- Fixed undercarriage: matches spec.gear.mainWheel [0.78, -1.51, -0.60] ---
  const AXLE = new Vector3(0, -1.16, -0.60);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.34, -0.42, -1.06), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.026, steel));
    exterior.add(bar(new Vector3(s * 0.34, -0.43, -0.20), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.026, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.35, 0.35, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.78, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.27, 0.27, 0.11, 14).rotateZ(Math.PI / 2), jastaRed), s * 0.78, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.81, AXLE.y, AXLE.z), new Vector3(0.81, AXLE.y, AXLE.z), 0.03, steel));
  // Tail skid: tip bottom at y = -0.55 m, matches spec.gear.tail [0, -0.55, 4.18].
  exterior.add(bar(new Vector3(0, -0.14, 3.60), new Vector3(0, -0.53, 4.18), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.24, 4.04), new Vector3(0, -0.42, 3.98), 0.015, steel));

  // --- Pilot, cockpit interior & eye ---
  exterior.add(buildPilot(EYE, 0x3b2d22));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.38, 0.38);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- All 7 core hit zones (stackedWingHit for biplane wings) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.88, 0.94, 1.15, 0, 0.08, -1.34);
  hit('pilot', 0.50, 0.78, 0.60, 0, 0.52, EYE.z + 0.10);
  hit('fuel', 0.68, 0.55, 0.60, 0, 0.04, 0.22);
  add(root, stackedWingHit('hit_wing_L', 2, 4.05, 1.48, 1.65, hitMat), -2.48, 0.26, 0.14);
  add(root, stackedWingHit('hit_wing_R', 2, 4.05, 1.48, 1.65, hitMat), 2.48, 0.26, 0.14);
  hit('tail', 2.95, 1.35, 1.45, 0, 0.35, 4.25);
  hit('fuselage', 0.88, 0.94, 4.90, 0, 0.04, 1.48);

  root.add(exterior, cockpit, eye);
  return root;
}
