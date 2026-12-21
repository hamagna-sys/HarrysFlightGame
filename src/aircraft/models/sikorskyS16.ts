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
  Vector3,
} from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Sikorsky S-16 (1916 Imperial Russian escort fighter), following the model
 * contract (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.40 m (±4.20 m equal-span single-bay biplane), length 6.20 m,
 * chord ~1.54 m, gentle 1.5° dihedral, 0.22 m positive stagger.
 *
 * Iconic silhouette:
 *   - Compact, slender varnished-wood & cream-linen fuselage topped with a dark Russian
 *     green nose cowling & aft turtle-deck fairing.
 *   - Open-bottom horseshoe spun-aluminium rotary cowling exposing the lower cylinders
 *     of the spinning 9-cylinder 100 hp Gnome Monosoupape rotary engine.
 *   - Single-bay equal-span square-tipped wings with clean parallel wooden struts and
 *     crisp wire cross-bracing.
 *   - Characteristic large Sikorsky triangular dorsal fin and tall rounded rudder painted
 *     with horizontal white-blue-red Imperial Russian tricolour stripes.
 *   - Crisp Imperial Russian roundels (RED outer, BLUE middle, WHITE centre) on upper &
 *     lower wings and fuselage sides.
 */

const LINEN = 0xe4d8b6; // clear-doped cream linen wings, tailplane & aft fuselage
const LINEN_UNDER = 0xd4c6a0; // shaded cream linen underside
const PLYWOOD = 0xb88446; // varnished wood forward fuselage cheeks
const RUS_GREEN = 0x3b4f34; // dark Russian green upper nose & turtle-deck
const COWL = 0xa2a7ac; // spun aluminium open-bottom horseshoe rotary cowling
const WOOD = 0x7a542f; // propeller, struts, cockpit interior
const STEEL = 0x2b2b2b; // engine cylinders, gun, struts & hardware
const RUS_RED = 0xb82228; // Imperial Russian red (outer roundel + bottom rudder stripe)
const RUS_BLUE = 0x1c4594; // Imperial Russian blue (middle roundel + middle rudder stripe)
const WHITE = 0xf2f0e9; // Imperial Russian white (inner roundel + top rudder stripe)

/** Rudder hinge line (vertical sternpost at end of fuselage). */
const HINGE_Z = 3.55;
/** Pilot eye position: seated cleanly inside the open cockpit beneath the upper wing cutout. */
const EYE = new Vector3(0, 0.78, 0.56);

const UPPER_Y = 1.06;
const LOWER_Y = -0.40;
const WING_T = 0.064;
const UNDER_Y = -WING_T / 2 - 0.008;
const DIHEDRAL = (1.5 * Math.PI) / 180;
const CENTRE_HALF = 0.42;
const LOWER_ROOT_X = 0.38;
const NOSE_Y = 0.04;

export function createSikorskyS16(): Group {
  const root = new Group();
  root.name = 'sikorsky-s16';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const linen = mat(LINEN);
  const linenUnder = mat(LINEN_UNDER, { emissive: 0x363228 });
  const rusGreen = mat(RUS_GREEN);
  const cowlMat = mat(COWL, { metalness: 0.52, roughness: 0.38 });
  const cowlDouble = mat(COWL, { metalness: 0.52, roughness: 0.38, side: DoubleSide });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Fuselage: slender varnished-wood forward + cream-linen aft + dark green upper deck ---
  const fuselage: LoftStation[] = [
    station(-1.48, 0.36, -0.36, 0.42),
    station(-0.42, 0.39, -0.41, 0.45),
    station(0.92, 0.38, -0.41, 0.45),
    station(2.10, 0.27, -0.30, 0.36),
    station(HINGE_Z, 0.035, -0.05, 0.16),
  ];
  const topEdge = (edge: number) => edge === 2 || edge === 3 || edge === 4;
  const fuselageGeo = loft(fuselage, (segment, edge) => {
    if (undersideEdge(edge)) return LINEN_UNDER;
    if (segment === 0) return topEdge(edge) ? RUS_GREEN : PLYWOOD;
    if (segment === 1) return topEdge(edge) ? RUS_GREEN : PLYWOOD;
    return LINEN;
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Dark Russian green rounded turtle-deck fairing behind the cockpit tapering aft.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.62 * fuselageHalfWidth(z) + 0.008;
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
  const turtleDeck = loft([deck(0.92, 0), deck(1.06, 0.13), deck(1.75, 0.08), deck(2.65, 0)], () => RUS_GREEN);
  exterior.add(new Mesh(turtleDeck, mat(0xffffff, { vertexColors: true })));

  // Open cockpit: dark interior hole, stitched leather coaming, and small windscreen.
  const cockpitZ = EYE.z + 0.10;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.29, 0.34, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, cockpitZ);

  const screen = new Mesh(
    new BoxGeometry(0.28, 0.13, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, top + 0.075, EYE.z - 0.30);

  // --- Single synchronised 7.7 mm Lavrov/Vickers MG on the forward upper decking ---
  add(exterior, new Mesh(new CylinderGeometry(0.035, 0.035, 1.32, 7).rotateX(Math.PI / 2), steel), 0.08, 0.50, -0.82);
  add(exterior, new Mesh(new BoxGeometry(0.095, 0.105, 0.28), steel), 0.08, 0.50, -0.02);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(0.08, 0.50, -1.50);
  exterior.add(muzzle);

  // --- Open-bottom horseshoe spun-aluminium cowling & 9-cyl Gnome Monosoupape rotary ---
  // Cylinder rotated +PI/2 about X maps theta=0 to -Y (bottom), so starting at 0.305*PI and
  // sweeping 1.39*PI leaves a crisp 110° open bottom horseshoe exposing the lower rotary cylinders!
  const cowlShell = new CylinderGeometry(0.45, 0.44, 0.42, 18, 1, true, Math.PI * 0.305, Math.PI * 1.39).rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowlShell, cowlDouble), 0, NOSE_Y, -1.68);
  // Matching open-bottom horseshoe front lip (after rotateY(PI), -Y stays at phi = 1.5*PI).
  const cowlLip = new Mesh(new RingGeometry(0.25, 0.45, 18, 1, -Math.PI * 0.195, Math.PI * 1.39), cowlMat);
  cowlLip.rotation.y = Math.PI;
  add(exterior, cowlLip, 0, NOSE_Y, -1.89);
  add(exterior, new Mesh(new CircleGeometry(0.36, 18), mat(0x181818)), 0, NOSE_Y, -1.48).rotation.y = Math.PI;

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.94);
  propeller.userData.spin = 1;
  // 9-cylinder Gnome Monosoupape rotary engine spinning with the propeller.
  const engine = new Group();
  engine.position.z = 0.24;
  engine.add(new Mesh(new CylinderGeometry(0.11, 0.11, 0.14, 9).rotateX(Math.PI / 2), steel));
  for (let i = 0; i < 9; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 9;
    add(arm, new Mesh(new CylinderGeometry(0.048, 0.048, 0.26, 6), steel), 0, 0.23, 0);
    engine.add(arm);
  }
  propeller.add(engine);
  add(propeller, new Mesh(new CylinderGeometry(0.075, 0.095, 0.14, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.16, 1.08, 0.042), wood);
    blade.position.y = sign * 0.62;
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.16, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // Rotary castor-oil exhaust exits beneath the open-bottom horseshoe cowling.
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.40, -1.64);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  // --- Upper wing: equal 8.40 m span (±4.20 m), square-tipped single-bay wings ---
  const upperCentre = new Group();
  upperCentre.position.y = UPPER_Y;
  const centreOutline: [number, number][] = [
    [-CENTRE_HALF - 0.01, 0.80], [CENTRE_HALF + 0.01, 0.80],
    [CENTRE_HALF + 0.01, -0.74], [0.30, -0.74],
    [0.24, -0.34], [-0.24, -0.34],
    [-0.30, -0.74], [-CENTRE_HALF - 0.01, -0.74],
  ];
  wingPanel(upperCentre, centreOutline, WING_T, linen, linenUnder);
  exterior.add(upperCentre);

  const upperOuterSpan = (4.20 - CENTRE_HALF) / Math.cos(DIHEDRAL);
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * CENTRE_HALF, UPPER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = upperOuterSpan;
    const outline: [number, number][] = [
      [0, 0.80], [s * (L - 0.08), 0.80], [s * L, 0.68], [s * L, -0.34],
      [s * (L - 1.76), -0.34], [s * (L - 1.76), -0.74], [0, -0.74],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, linen, linenUnder);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 1.72, 0.40, s * (L - 0.88), 0, 0.34, linen, linenUnder, 0.045));
    const r = russianRoundel(0.56);
    r.rotation.x = -Math.PI / 2;
    add(panel, r, s * (L - 0.92), WING_T / 2 + 0.004, -0.04);
    exterior.add(panel);
  }

  // --- Lower wing: equal 8.40 m span (±4.20 m), 0.22 m positive stagger, 1.5° dihedral ---
  const lowerOuterSpan = (4.20 - LOWER_ROOT_X) / Math.cos(DIHEDRAL);
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * LOWER_ROOT_X, LOWER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = lowerOuterSpan;
    const outline: [number, number][] = [
      [0, 0.58], [s * (L - 0.08), 0.58], [s * L, 0.46], [s * L, -0.56],
      [s * (L - 1.76), -0.56], [s * (L - 1.76), -0.96], [0, -0.96],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, linen, linenUnder);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 1.72, 0.40, s * (L - 0.88), 0, 0.56, linen, linenUnder, 0.045));
    const u = russianRoundel(0.54);
    u.rotation.x = Math.PI / 2;
    add(panel, u, s * (L - 0.92), UNDER_Y, 0.18);
    exterior.add(panel);
  }

  // --- Single-bay parallel wooden interplane struts, cabane struts & clean wire bracing ---
  const upperYAt = (x: number) => UPPER_Y + Math.max(0, Math.abs(x) - CENTRE_HALF) * Math.tan(DIHEDRAL) - WING_T / 2;
  const lowerYAt = (x: number) => LOWER_Y + Math.max(0, Math.abs(x) - LOWER_ROOT_X) * Math.tan(DIHEDRAL) + WING_T / 2;
  for (const s of [-1, 1]) {
    // Cabane struts supporting upper centre section above forward fuselage.
    exterior.add(bar(new Vector3(s * 0.35, 0.44, -0.66), new Vector3(s * 0.41, UPPER_Y - WING_T / 2, -0.54), 0.022, wood));
    exterior.add(bar(new Vector3(s * 0.36, 0.44, 0.12), new Vector3(s * 0.41, UPPER_Y - WING_T / 2, 0.24), 0.022, wood));
    exterior.add(bar(new Vector3(s * 0.35, 0.44, -0.66), new Vector3(s * 0.41, UPPER_Y - WING_T / 2, 0.24), 0.008, wire, 3));
    // Single-bay parallel interplane struts at x = ±2.58 m.
    const sx = s * 2.58;
    const ly = lowerYAt(sx);
    const uy = upperYAt(sx);
    exterior.add(bar(new Vector3(sx, ly, -0.32), new Vector3(sx, uy, -0.54), 0.028, wood));
    exterior.add(bar(new Vector3(sx, ly, 0.48), new Vector3(sx, uy, 0.26), 0.028, wood));
    // Flying & landing cross-bracing wires in front and rear planes.
    for (const [zl, zu] of [[-0.32, -0.54], [0.48, 0.26]]) {
      exterior.add(bar(new Vector3(s * 0.40, LOWER_Y + 0.02, zl), new Vector3(sx, uy, zu), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * 0.41, UPPER_Y - 0.02, zu), new Vector3(sx, ly, zl), 0.007, wire, 3));
    }
  }

  // --- Tail: broad tailplane, large Sikorsky triangular fin & white-blue-red rounded rudder ---
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.18, -2.68], [0.18, -2.68], [1.28, -3.14], [1.38, -3.34],
    [1.38, -3.52], [-1.38, -3.52], [-1.38, -3.34], [-1.28, -3.14],
  ];
  tail.add(new Mesh(slab(tailplane, 0.045), linen));
  add(tail, new Mesh(slab(tailplane, 0.004), linenUnder), 0, -0.026, 0);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.30, 0.46, s * 0.71, 0, 3.52, linen, linenUnder, 0.038));
  }
  exterior.add(tail);

  // Characteristic large Sikorsky triangular dorsal fin.
  const fin: [number, number][] = [
    [-HINGE_Z, 0.14],
    [-2.42, 0.18],
    [-3.18, 0.66],
    [-HINGE_Z, 0.88],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.044), rusGreen));

  // Tall rounded Sikorsky rudder (HINGE_Z 3.55 + 0.64 = 4.19 -> total length = 4.19 - (-2.01) = 6.20 m).
  // Painted in crisp horizontal Imperial Russian tricolour stripes: WHITE top, BLUE middle, RED bottom!
  const rudderOutline: [number, number][] = [
    [0.0, -0.06],
    [0.32, -0.06],
    [0.56, 0.12],
    [0.64, 0.44],
    [0.58, 0.74],
    [0.36, 0.94],
    [0.14, 0.96],
    [0.0, 0.88],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const yBands: [number, number, number][] = [
    [-0.08, 0.27, RUS_RED],   // bottom stripe: red
    [0.27, 0.62, RUS_BLUE],   // middle stripe: blue
    [0.62, 0.98, WHITE],      // top stripe: white
  ];
  const swapped: [number, number][] = rudderOutline.map(([a, u]) => [u, a]);
  for (const [y0, y1, col] of yBands) {
    const slice = clipX(swapped, y0, y1);
    if (slice.length >= 3) {
      rudder.add(new Mesh(sideSlab(slice.map(([u, a]) => [-a, u]), 0.040), mat(col)));
    }
  }
  exterior.add(rudder);

  // Imperial Russian roundels seated flush on the tapering cream-linen rear fuselage sides.
  for (const s of [-1, 1]) {
    const r = russianRoundel(0.25);
    r.rotation.y = Math.atan2(s, 0.092);
    add(exterior, r, s * 0.292, 0.02, 1.92);
  }

  // --- Undercarriage: matches spec.gear.mainWheel [0.74, -1.44, -0.52] ---
  const AXLE = new Vector3(0, -1.11, -0.52);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.31, -0.40, -0.96), new Vector3(s * 0.60, AXLE.y, AXLE.z), 0.024, wood));
    exterior.add(bar(new Vector3(s * 0.31, -0.40, -0.08), new Vector3(s * 0.60, AXLE.y, AXLE.z), 0.024, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.33, 0.33, 0.09, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.74, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.10, 14).rotateZ(Math.PI / 2), linen), s * 0.74, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.77, AXLE.y, AXLE.z), new Vector3(0.77, AXLE.y, AXLE.z), 0.028, steel));
  // Tail skid: tip matches spec.gear.tail [0, -0.54, 3.45].
  exterior.add(bar(new Vector3(0, -0.10, 2.98), new Vector3(0, -0.52, 3.44), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.06, 3.38), new Vector3(0, -0.37, 3.28), 0.014, steel));

  // --- Pilot, cockpit interior & eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.37, 0.35);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- All 7 core hit zones (stackedWingHit for biplane wings) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.92, 0.92, 0.66, 0, NOSE_Y, -1.66);
  hit('pilot', 0.50, 0.80, 0.60, 0, 0.56, cockpitZ);
  hit('fuel', 0.64, 0.50, 0.54, 0, 0.04, -0.38);
  add(root, stackedWingHit('hit_wing_L', 2, 3.80, 1.56, 1.72, hitMat), -2.30, 0.36, 0.04);
  add(root, stackedWingHit('hit_wing_R', 2, 3.80, 1.56, 1.72, hitMat), 2.30, 0.36, 0.04);
  hit('tail', 2.80, 1.15, 1.35, 0, 0.36, 3.55);
  hit('fuselage', 0.80, 0.88, 4.30, 0, 0.02, 1.15);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 0.92) return 0.45;
  if (z < 2.10) return 0.45 - (0.09 * (z - 0.92)) / 1.18;
  return 0.36 - (0.20 * (z - 2.10)) / (HINGE_Z - 2.10);
}

/** Half-width of the fuselage at z, following the loft stations above. */
function fuselageHalfWidth(z: number): number {
  if (z < 0.92) return 0.39 - (0.01 * (z + 0.42)) / 1.34;
  if (z < 2.10) return 0.38 - (0.11 * (z - 0.92)) / 1.18;
  return 0.27 - (0.235 * (z - 2.10)) / (HINGE_Z - 2.10);
}

/** Imperial Russian roundel: RED outer, BLUE middle, WHITE centre. Faces +Z. */
function russianRoundel(radius: number): Group {
  return roundel([
    [radius, RUS_RED],
    [radius * 0.66, RUS_BLUE],
    [radius * 0.33, WHITE],
  ]);
}
