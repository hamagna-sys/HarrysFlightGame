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
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab } from './parts';
import { buildCockpit, buildPilot, flap, wingPanel } from './biplaneParts';

/**
 * Low-poly Bristol M.1C (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.37 m (±4.685 m), length 6.24 m.
 * Unmistakable British shoulder-wing wire-braced monoplane silhouette:
 *   - Deeply streamlined circular-section cigar fuselage tapering to a vertical sternpost.
 *   - Huge hemispherical spun-aluminium propeller spinner almost matching the cowling diameter.
 *   - Pyramid tubular-steel cabane mast above the forward decking bracing the shoulder wings
 *     with radiating landing wires above and flying wires below.
 *   - Semi-circular wing-root cutouts beside the cockpit for downward visibility.
 *   - Single offset .303 Vickers machine gun, curved Bristol fin & rounded RFC tricolour rudder.
 *
 * Paint: RFC PC10 olive-brown upper surfaces and fuselage, clear-doped linen undersides,
 * bright spun-aluminium spinner & nose cowling, RFC roundels and rudder stripes.
 */

const PC10 = 0x524d34; // RFC olive-brown dope
const LINEN = 0xd9cda9; // clear-doped linen underside
const SPINNER = 0xb8bcc0; // spun-aluminium giant spinner & nose cowling
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const RAF_BLUE = 0x1b3a7a;
const RAF_RED = 0xa82424;
const WHITE = 0xf1efe8;

/** Rudder hinge line (vertical sternpost at rear of streamlined fuselage). */
const HINGE_Z = 3.52;
/** Pilot eye position: seated cleanly inside the cockpit between the wing-root cutouts. */
const EYE = new Vector3(0, 0.83, 0.16);
const COCKPIT_Z = EYE.z + 0.12; // 0.28

const HALF_SPAN = 4.685; // 9.37 m wingspan
const WING_Y = 0.36;
const WING_ROOT_X = 0.28; // tucked solidly inside the curved upper shoulder of the circular fuselage
const DIHEDRAL = (2.0 * Math.PI) / 180;
const WING_T = 0.072;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

export function createBristolM1C(): Group {
  const root = new Group();
  root.name = 'bristol-m1c';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x383428 });
  const spinnerMat = mat(SPINNER, { metalness: 0.62, roughness: 0.28 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Streamlined circular-section fuselage (12-sided loft tapering to vertical sternpost) ---
  const fuselage: LoftStation[] = [
    roundStation(-1.76, 0.47, 0.47, NOSE_Y),
    roundStation(-1.12, 0.49, 0.50, 0.05),
    roundStation(0.32, 0.46, 0.49, 0.04),
    roundStation(1.88, 0.30, 0.34, 0.06),
    roundStation(HINGE_Z, 0.032, 0.16, 0.10),
  ];
  // In roundStation (12 edges starting at -75°), edges 0, 10, 11 form the bottom arc.
  const fuselageGeo = loft(fuselage, (segment, edge) =>
    segment === 0 ? SPINNER : edge === 0 || edge === 10 || edge === 11 ? LINEN : PC10,
  );
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Streamlined faired headrest spine running aft from behind the pilot's helmet.
  const headrestStation = (z: number, w: number, h: number): LoftStation => {
    const y0 = fuselageTop(z) - 0.025;
    return {
      z,
      points: [
        [w, y0],
        [0.82 * w, y0 + 0.62 * h],
        [0.32 * w, y0 + h],
        [-0.32 * w, y0 + h],
        [-0.82 * w, y0 + 0.62 * h],
        [-w, y0],
      ],
    };
  };
  const headrest = loft(
    [
      headrestStation(0.58, 0.16, 0.02),
      headrestStation(0.70, 0.18, 0.20),
      headrestStation(1.22, 0.13, 0.14),
      headrestStation(1.90, 0.06, 0.04),
      headrestStation(2.25, 0.03, 0.0),
    ],
    () => PC10,
  );
  exterior.add(new Mesh(headrest, mat(0xffffff, { vertexColors: true })));

  // --- Cockpit opening, leather coaming, and slanted windscreen ---
  const top = fuselageTop(COCKPIT_Z);
  const hole = new Mesh(new CircleGeometry(0.30, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, COCKPIT_Z);
  const rim = new Mesh(new RingGeometry(0.30, 0.35, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, COCKPIT_Z);

  const screen = new Mesh(
    new BoxGeometry(0.30, 0.12, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.44;
  add(exterior, screen, 0, top + 0.065, COCKPIT_Z - 0.34);

  // --- Single synchronised .303 Vickers machine gun (offset slightly to port on upper decking) ---
  const gunX = -0.11;
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 1.06, 7).rotateX(Math.PI / 2), steel), gunX, 0.56, -0.92);
  add(exterior, new Mesh(new BoxGeometry(0.09, 0.11, 0.28), steel), gunX, 0.57, -0.34);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(gunX, 0.56, -1.48);
  exterior.add(muzzle);

  // --- Circular cowling recess, HUGE hemispherical spun-aluminium spinner, and two-blade propeller ---
  const cowlBand = new CylinderGeometry(0.478, 0.476, 0.18, 20, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowlBand, mat(SPINNER, { metalness: 0.55, roughness: 0.32, side: DoubleSide })), 0, NOSE_Y, -1.68);
  // Dark cooling recess right behind the giant spinner.
  add(exterior, new Mesh(new CircleGeometry(0.455, 18), mat(0x161616)), 0, NOSE_Y, -1.765).rotation.y = Math.PI;

  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.42, -1.70);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.82);
  propeller.userData.spin = 1;

  // Giant hemispherical Bristol M.1C spun-aluminium spinner (radius 0.445 m, nose tip at z = -2.14).
  const domeGeo = new SphereGeometry(0.445, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  domeGeo.rotateX(-Math.PI / 2); // pole points along -Z (nose forward)
  domeGeo.scale(1, 1, 0.72); // extends 0.32 m ahead of z = -1.82 -> nose tip at -2.14
  propeller.add(new Mesh(domeGeo, spinnerMat));
  // Subtle forward cooling aperture ring on the spinner nose tip.
  const tipCap = new Mesh(new CircleGeometry(0.11, 12), mat(0x1f2226, { metalness: 0.4, roughness: 0.5 }));
  tipCap.rotation.y = Math.PI;
  add(propeller, tipCap, 0, 0, -0.322);
  // Backing plate closing the rear of the spinner dome.
  add(propeller, new Mesh(new CircleGeometry(0.445, 18), mat(0x2a2c30)), 0, 0, 0.002);

  // Two-blade wooden propeller emerging cleanly through the spinner sides (tip radius 1.18 m).
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.16, 0.90, 0.044), wood);
    blade.position.set(0, sign * 0.73, -0.06);
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.18, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Shoulder-mounted wire-braced monoplane wings (9.37 m span = ±4.685 m) with semi-circular root cutouts ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * WING_ROOT_X, WING_Y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = (HALF_SPAN - WING_ROOT_X) / Math.cos(DIHEDRAL);
    // Leading edge at z = -0.82 (forward = +0.82), trailing edge at z = +0.76 (forward = -0.76).
    // Semi-circular root cutout beside the cockpit from x_local = 0.14..0.76 (x_world = 0.42..1.04).
    const outline: [number, number][] = [
      [0, 0.82],
      [s * (L - 0.24), 0.82],
      [s * (L - 0.05), 0.64],
      [s * L, 0.32],
      [s * L, -0.34],
      [s * (L - 0.12), -0.40],
      [s * (L - 1.72), -0.40],
      [s * (L - 1.72), -0.76],
      [s * 0.76, -0.76],
      [s * 0.58, -0.40],
      [s * 0.34, -0.22],
      [0, -0.18],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, pc10, linen);
    half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.58, 0.36, s * (L - 0.92), 0, 0.40, pc10, linen, 0.05));

    // Wing roundels sit cleanly on fixed panel ahead of aileron hinge (z = -0.82..+0.40).
    const rTop = rfcRoundel(0.56);
    rTop.rotation.x = -Math.PI / 2;
    add(half, rTop, s * (L - 1.10), WING_T / 2 + 0.004, -0.22);

    const rBot = rfcRoundel(0.54);
    rBot.rotation.x = Math.PI / 2;
    add(half, rBot, s * (L - 1.10), UNDER_Y, -0.22);

    exterior.add(half);
  }

  // --- Pyramid steel cabane mast above forward cockpit + radiating landing & flying wires ---
  const wingTopY = (x: number) => WING_Y + (Math.abs(x) - WING_ROOT_X) * Math.tan(DIHEDRAL) + WING_T / 2;
  const wingBotY = (x: number) => WING_Y + (Math.abs(x) - WING_ROOT_X) * Math.tan(DIHEDRAL) - WING_T / 2;
  const PYRAMID_Y = 1.18;
  const PYRAMID_Z = -0.45;
  const apexL = new Vector3(-0.06, PYRAMID_Y, PYRAMID_Z);
  const apexR = new Vector3(0.06, PYRAMID_Y, PYRAMID_Z);
  exterior.add(bar(apexL, apexR, 0.022, steel, 6));

  for (const s of [-1, 1]) {
    const apex = s < 0 ? apexL : apexR;
    // Four tubular-steel pyramid cabane struts anchored cleanly at the wing-fuselage shoulder.
    exterior.add(bar(new Vector3(s * 0.34, 0.38, -0.76), apex, 0.022, steel, 6));
    exterior.add(bar(new Vector3(s * 0.34, 0.38, 0.02), apex, 0.022, steel, 6));

    // Upper landing wires (cabane pyramid apex -> upper wing front & rear spars).
    for (const bx of [1.85, 3.05]) {
      const wy = wingTopY(bx);
      exterior.add(bar(apex, new Vector3(s * bx, wy, -0.52), 0.007, wire, 3));
      exterior.add(bar(apex, new Vector3(s * bx, wy, 0.18), 0.007, wire, 3));
    }

    // Lower flying wires (lower circular fuselage belly -> lower wing spars).
    const bellyFore = new Vector3(s * 0.24, -0.36, -0.82);
    const bellyAft = new Vector3(s * 0.24, -0.36, -0.10);
    for (const bx of [1.85, 3.05]) {
      const wy = wingBotY(bx);
      exterior.add(bar(bellyFore, new Vector3(s * bx, wy, -0.52), 0.007, wire, 3));
      exterior.add(bar(bellyAft, new Vector3(s * bx, wy, 0.18), 0.007, wire, 3));
    }
  }

  // --- Tail: classic curved Bristol tailplane, arched fin & rounded RFC tricolour rudder ---
  const tail = new Group();
  tail.position.set(0, 0.14, 0);
  const tailplane: [number, number][] = [
    [-0.18, -2.74], [0.18, -2.74], [1.18, -3.02], [1.38, -3.28],
    [1.38, -3.50], [-1.38, -3.50], [-1.38, -3.28], [-1.18, -3.02],
  ];
  tail.add(new Mesh(slab(tailplane, 0.044), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.026, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.30, 0.44, s * 0.71, 0, 3.50, pc10, linen, 0.038));
  exterior.add(tail);

  // Classic arched Bristol vertical fin.
  const fin: [number, number][] = [
    [-HINGE_Z, 0.14], [-2.68, 0.18], [-2.92, 0.44], [-3.20, 0.70], [-HINGE_Z, 0.86],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.044), pc10));

  // Classic curved Bristol rudder extending aft by 0.58 m to z = 4.10 -> total length 6.24 m!
  const RUDDER_DEPTH = 0.58;
  const rudderOutline: [number, number][] = [
    [0, -0.08], [0.28, -0.08], [0.50, 0.12], [0.58, 0.44], [0.50, 0.74], [0.30, 0.94], [0.08, 0.96], [0, 0.90],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RAF_RED, WHITE, RAF_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.040), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage roundels seated flush on the tapering circular rear fuselage sides (rx at z=1.95 ≈ 0.289).
  for (const s of [-1, 1]) {
    const r = rfcRoundel(0.22);
    r.rotation.y = Math.atan2(s, 0.155);
    add(exterior, r, s * 0.295, 0.06, 1.95);
  }

  // --- Undercarriage: wheel bottom y = -1.07 - 0.33 = -1.40 (exact match to spec.gear.mainWheel) ---
  const AXLE = new Vector3(0, -1.07, -0.78);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.24, -0.36, -1.24), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.026, wood));
    exterior.add(bar(new Vector3(s * 0.24, -0.36, -0.32), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.026, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.33, 0.33, 0.095, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.76, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.24, 0.24, 0.105, 14).rotateZ(Math.PI / 2), pc10), s * 0.76, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.79, AXLE.y, AXLE.z), new Vector3(0.79, AXLE.y, AXLE.z), 0.026, steel));
  exterior.add(bar(new Vector3(-0.24, -0.36, -1.24), new Vector3(0.62, AXLE.y, AXLE.z), 0.006, wire, 3));
  exterior.add(bar(new Vector3(0.24, -0.36, -1.24), new Vector3(-0.62, AXLE.y, AXLE.z), 0.006, wire, 3));

  // Tail skid: tip at (0, -0.51, 3.48) matches spec.gear.tail [0, -0.52, 3.48].
  exterior.add(bar(new Vector3(0, -0.09, 3.06), new Vector3(0, -0.51, 3.48), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.05, 3.44), new Vector3(0, -0.35, 3.30), 0.014, steel));

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.42, 0.36);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (monoplane: single thin boxes for hit_wing_L / hit_wing_R, all 7 core zones) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.96, 0.96, 0.85, 0, NOSE_Y, -1.62);
  hit('pilot', 0.52, 0.84, 0.62, 0, 0.52, COCKPIT_Z);
  hit('fuel', 0.70, 0.54, 0.62, 0, 0.06, -0.52);
  hit('wing_L', 4.30, 0.45, 1.62, -2.55, 0.43, -0.04);
  hit('wing_R', 4.30, 0.45, 1.62, 2.55, 0.43, -0.04);
  hit('tail', 2.80, 1.15, 1.35, 0, 0.36, 3.55);
  hit('fuselage', 0.92, 0.96, 4.50, 0, 0.05, 1.05);

  root.add(exterior, cockpit, eye);
  return root;
}

/** 12-sided circular/elliptical fuselage cross-section, anticlockwise seen from behind (+Z). */
function roundStation(z: number, rx: number, ry: number, cy: number): LoftStation {
  const n = 12;
  const points: [number, number][] = [];
  for (let j = 0; j < n; j++) {
    const a = -Math.PI / 2 + ((j + 0.5) * Math.PI * 2) / n;
    points.push([Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return { z, points };
}

function fuselageTop(z: number): number {
  if (z < -1.12) return 0.51 + (0.04 * (z + 1.76)) / 0.64;
  if (z < 0.32) return 0.55 - (0.02 * (z + 1.12)) / 1.44;
  if (z < 1.88) return 0.53 - (0.13 * (z - 0.32)) / 1.56;
  return 0.40 - (0.14 * (z - 1.88)) / (HINGE_Z - 1.88);
}

/** British RFC roundel: blue outside, white, red centre. Faces +Z. */
function rfcRoundel(radius: number): Group {
  return roundel([
    [radius, RAF_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RAF_RED],
  ]);
}
