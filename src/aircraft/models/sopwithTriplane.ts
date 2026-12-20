import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Sopwith Triplane (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.08 m (three equal-span narrow-chord wings), length 5.73 m,
 * chord ~0.99 m, signature single broad interplane strut per side piercing all three
 * wings, round aluminium Clerget rotary cowling, single synchronised .303 Vickers,
 * and British PC10 olive / linen paint with RFC roundels.
 */

const PC10 = 0x565038; // RNAS / RFC olive-brown
const LINEN = 0xdad0b0; // clear-doped linen underside
const COWL = 0xa8acaf; // spun aluminium rotary cowling
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const RAF_BLUE = 0x1b3a7a;
const RAF_RED = 0xa82424;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.45;
/** Pilot eye position: sits just aft of the middle wing cutout. */
const EYE = new Vector3(0, 0.85, 0.72);

const UPPER_Y = 1.26;
const MID_Y = 0.42;
const LOWER_Y = -0.40;
const WING_T = 0.058;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.05;

export function createSopwithTriplane(): Group {
  const root = new Group();
  root.name = 'sopwith-triplane';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x383428 });
  const cowlMat = mat(COWL, { metalness: 0.55, roughness: 0.38 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Fuselage: compact Sopwith box section ---
  const fuselage: LoftStation[] = [
    station(-1.55, 0.39, -0.35, 0.43),
    station(-0.82, 0.41, -0.42, 0.46),
    station(0.55, 0.39, -0.42, 0.44),
    station(1.65, 0.28, -0.30, 0.34),
    station(HINGE_Z, 0.04, -0.06, 0.16),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? COWL : undersideEdge(edge) ? LINEN : PC10));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Cockpit opening, leather coaming, and small windscreen.
  const top = fuselageTop(EYE.z + 0.04);
  const hole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, EYE.z + 0.08);
  const rim = new Mesh(new RingGeometry(0.29, 0.34, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, EYE.z + 0.08);

  const screen = new Mesh(new BoxGeometry(0.28, 0.12, 0.01), mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }));
  screen.rotation.x = -0.4;
  add(exterior, screen, 0, top + 0.07, EYE.z - 0.26);

  // --- Single synchronised .303 Vickers on top of the nose decking ---
  add(exterior, new Mesh(new CylinderGeometry(0.040, 0.040, 0.88, 7).rotateX(Math.PI / 2), steel), 0, 0.50, -0.95);
  add(exterior, new Mesh(new BoxGeometry(0.11, 0.12, 0.28), steel), 0, 0.51, -0.38);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(0, 0.50, -1.42);
  exterior.add(muzzle);

  // --- Round rotary cowling, Clerget cylinders, and two-blade propeller ---
  add(exterior, new Mesh(new CylinderGeometry(0.46, 0.45, 0.28, 18).rotateX(Math.PI / 2), cowlMat), 0, NOSE_Y, -1.58);
  add(exterior, new Mesh(new CircleGeometry(0.35, 16), mat(0x161616)), 0, NOSE_Y, -1.722).rotation.y = Math.PI;
  const cylMat = mat(0x303030, { metalness: 0.6, roughness: 0.4 });
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9;
    const cyl = new Mesh(new CylinderGeometry(0.045, 0.045, 0.30, 6), cylMat);
    cyl.position.set(Math.cos(a) * 0.17, NOSE_Y + Math.sin(a) * 0.17, -1.67);
    cyl.rotation.z = a - Math.PI / 2;
    exterior.add(cyl);
  }
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.39, -1.58);
  exterior.add(exhaust);

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.80);
  add(propeller, new Mesh(new CylinderGeometry(0.08, 0.10, 0.12, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.02);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.16, 1.12, 0.045), wood);
    blade.position.y = sign * 0.65;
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

  // --- Three equal-span narrow-chord wings (8.08 m span, ±4.04 m), staggered ---
  const buildTriWing = (y: number, zOff: number, idx: number, hasTopRoundel: boolean, hasBotRoundel: boolean, splitRoot: boolean) => {
    const g = new Group();
    g.position.set(0, y, zOff);
    const halfSpan = 4.04;
    if (!splitRoot) {
      const outline: [number, number][] = [
        [-3.90, 0.48], [3.90, 0.48], [halfSpan, 0.34], [halfSpan, -0.22],
        [2.25, -0.22], [2.25, -0.50], [0.42, -0.50], [0.28, -0.22],
        [-0.28, -0.22], [-0.42, -0.50], [-2.25, -0.50], [-2.25, -0.22],
        [-halfSpan, -0.22], [-halfSpan, 0.34],
      ];
      wingPanel(g, outline, WING_T, pc10, linen);
      for (const s of [-1, 1]) {
        g.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_${idx}`, 1.76, 0.28, s * 3.14, 0, 0.22, pc10, linen, 0.042));
        if (hasTopRoundel) {
          const r = rfcRoundel(0.42);
          r.rotation.x = -Math.PI / 2;
          add(g, r, s * 3.15, WING_T / 2 + 0.004, 0.0);
        }
      }
    } else {
      for (const s of [-1, 1]) {
        const half = new Group();
        half.position.set(s * 0.40, 0, 0);
        const L = halfSpan - 0.40;
        const outline: [number, number][] = [
          [0, 0.48], [s * (L - 0.14), 0.48], [s * L, 0.34], [s * L, -0.22],
          [s * (L - 1.78), -0.22], [s * (L - 1.78), -0.50], [0, -0.50],
        ];
        if (s < 0) outline.reverse();
        wingPanel(half, outline, WING_T, pc10, linen);
        half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_${idx}`, 1.76, 0.28, s * (L - 0.90), 0, 0.22, pc10, linen, 0.042));
        if (hasBotRoundel) {
          const u = rfcRoundel(0.40);
          u.rotation.x = Math.PI / 2;
          add(half, u, s * (L - 0.90), UNDER_Y, 0.0);
        }
        g.add(half);
      }
    }
    exterior.add(g);
  };

  buildTriWing(UPPER_Y, -0.28, 1, true, false, false);
  buildTriWing(MID_Y, 0.06, 2, false, false, true);
  buildTriWing(LOWER_Y, 0.38, 3, false, true, true);

  // --- Signature single wide interplane strut per side piercing all three wings + bracing wires ---
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  for (const s of [-1, 1]) {
    // Cabane struts.
    exterior.add(bar(new Vector3(s * 0.38, 0.44, -0.55), new Vector3(s * 0.44, UPPER_Y - 0.03, -0.45), 0.022, wood));
    exterior.add(bar(new Vector3(s * 0.38, 0.44, 0.15), new Vector3(s * 0.44, UPPER_Y - 0.03, 0.05), 0.022, wood));
    // Single broad interplane strut (slanted back slightly with wing stagger).
    const sx = s * 2.55;
    const strut = new Mesh(new BoxGeometry(0.045, UPPER_Y - LOWER_Y, 0.24), wood);
    strut.position.set(sx, (UPPER_Y + LOWER_Y) / 2, 0.05);
    strut.rotation.x = 0.35; // follows the forward-to-aft stagger across the three wings
    exterior.add(strut);
    // Rigging wires.
    exterior.add(bar(new Vector3(s * 0.42, LOWER_Y + 0.02, 0.38), new Vector3(sx, UPPER_Y - 0.03, -0.28), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.44, UPPER_Y - 0.03, -0.28), new Vector3(sx, LOWER_Y + 0.02, 0.38), 0.007, wire, 3));
  }

  // --- Tail: classic rounded Sopwith fin & British tricolour rudder ---
  const tail = new Group();
  tail.position.set(0, 0.14, 0);
  const tailplane: [number, number][] = [
    [-0.20, -2.75], [0.20, -2.75], [1.22, -3.05], [1.32, -3.28],
    [1.32, -3.42], [-1.32, -3.42], [-1.32, -3.28], [-1.22, -3.05],
  ];
  tail.add(new Mesh(slab(tailplane, 0.045), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.026, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.24, 0.40, s * 0.68, 0, 3.42, pc10, linen, 0.038));
  exterior.add(tail);

  const fin: [number, number][] = [[-HINGE_Z, 0.14], [-2.80, 0.15], [-2.98, 0.45], [-3.22, 0.72], [-HINGE_Z, 0.80]];
  exterior.add(new Mesh(sideSlab(fin, 0.045), pc10));

  const RUDDER_DEPTH = 0.48;
  const rudderOutline: [number, number][] = [
    [0, -0.06], [0.26, -0.06], [0.44, 0.12], [0.48, 0.42], [0.44, 0.72], [0.26, 0.90], [0, 0.88],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RAF_RED, WHITE, RAF_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.04), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage roundels seated flush on the tapering rear sides (hw at z=1.95 ≈ 0.240).
  for (const s of [-1, 1]) {
    const r = rfcRoundel(0.24);
    r.rotation.y = Math.atan2(s, 0.13);
    add(exterior, r, s * 0.243, 0.02, 1.95);
  }

  // --- Undercarriage: matches spec gear.mainWheel [0.74, -1.44, -0.50] ---
  const AXLE = new Vector3(0, -1.11, -0.50);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.32, -0.40, -0.92), new Vector3(s * 0.60, AXLE.y, AXLE.z), 0.025, wood));
    exterior.add(bar(new Vector3(s * 0.32, -0.40, -0.10), new Vector3(s * 0.60, AXLE.y, AXLE.z), 0.025, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.33, 0.33, 0.09, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.74, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.10, 14).rotateZ(Math.PI / 2), pc10), s * 0.74, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.77, AXLE.y, AXLE.z), new Vector3(0.77, AXLE.y, AXLE.z), 0.028, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.54, 3.40].
  exterior.add(bar(new Vector3(0, -0.10, 2.95), new Vector3(0, -0.52, 3.38), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.06, 3.35), new Vector3(0, -0.38, 3.24), 0.014, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.39);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.9, 0.9, 0.85, 0, 0.05, -1.35);
  hit('pilot', 0.5, 0.8, 0.58, 0, 0.42, EYE.z + 0.08);
  hit('fuel', 0.65, 0.5, 0.55, 0, 0.04, 0.12);
  add(root, stackedWingHit('hit_wing_L', 3, 3.7, 1.7, 1.4, hitMat), -2.2, 0.42, 0.06);
  add(root, stackedWingHit('hit_wing_R', 3, 3.7, 1.7, 1.4, hitMat), 2.2, 0.42, 0.06);
  hit('tail', 2.7, 1.1, 1.1, 0, 0.35, 3.5);
  hit('fuselage', 0.8, 0.85, 4.0, 0, 0.02, 1.15);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 0.55) return 0.46 - (0.02 * (z + 0.82)) / 1.37;
  if (z < 1.65) return 0.44 - (0.10 * (z - 0.55)) / 1.1;
  return 0.34 - (0.18 * (z - 1.65)) / (HINGE_Z - 1.65);
}

/** British RFC roundel: blue outside, white, red centre. Faces +Z. */
function rfcRoundel(radius: number): Group {
  return roundel([
    [radius, RAF_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RAF_RED],
  ]);
}
