import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildGunnerRing, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Royal Aircraft Factory FE.2b (1916), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 14.55 m (±7.275 m), length 9.83 m.
 * Iconic British two-seat pusher fighter/reconnaissance biplane:
 *   - Long forward nacelle with the observer/gunner sitting right in the nose on a flexible
 *     front ring mount (`gunner_1`, `gun_ring_1`, `gun_pivot_1`) and a second elevated pillar
 *     firing backwards over the top wing (`gunner_2`, `facing: 'rear'`).
 *   - Pilot sits behind the observer, ahead of the 160 hp Beardmore inline pusher engine
 *     and radiator driving a 4-blade pusher propeller (`userData.pusher = true`).
 *   - Huge three-bay biplane wings and open four-boom wooden tail outrigger frame.
 *   - No fixed forward guns (observer-only armament) plus light bomb load.
 */

const PC10 = 0x57523a;
const LINEN = 0xd9cda8;
const METAL = 0x8a8f8a;
const WOOD = 0x7e5832;
const STEEL = 0x2b2b2b;
const RAF_BLUE = 0x1b3a7a;
const RAF_RED = 0xa82424;
const WHITE = 0xf1efe8;

const HINGE_Z = 5.85;
/** Pilot eye position: sits behind the nose observer, ahead of the Beardmore pusher engine. */
const EYE = new Vector3(0, 0.88, -0.52);

const UPPER_Y = 1.18;
const LOWER_Y = -0.52;
const WING_T = 0.074;
const UNDER_Y = -WING_T / 2 - 0.008;
const PROP_Y = 0.24;
const PROP_Z = 1.62;

export function createRAFFE2b(): Group {
  const root = new Group();
  root.name = 'raf-fe2b';
  root.userData.pusher = true;
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x363226 });
  const metal = mat(METAL, { metalness: 0.45, roughness: 0.45 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Long two-seat pusher nacelle (z = -2.55 to +1.30) ---
  const nacelle: LoftStation[] = [
    station(-2.55, 0.24, -0.14, 0.36),
    station(-2.15, 0.44, -0.44, 0.56),
    station(-1.10, 0.48, -0.50, 0.60),
    station(0.25, 0.48, -0.50, 0.60),
    station(1.05, 0.44, -0.44, 0.54),
    station(1.30, 0.32, -0.30, 0.42),
  ];
  const nacelleGeo = loft(nacelle, (segment, edge) => (segment === 0 ? METAL : undersideEdge(edge) ? LINEN : PC10));
  exterior.add(new Mesh(nacelleGeo, mat(0xffffff, { vertexColors: true })));

  // Pilot's open cockpit behind the observer.
  const hole = new Mesh(new CircleGeometry(0.35, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, 0.604, EYE.z + 0.08);
  const rim = new Mesh(new RingGeometry(0.35, 0.40, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, 0.608, EYE.z + 0.08);

  const screen = new Mesh(
    new BoxGeometry(0.38, 0.14, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.34, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.35;
  add(exterior, screen, 0, 0.68, EYE.z - 0.34);

  // Observer's nose cockpit opening & animated front ring mount (`gunner_1`, `gun_ring_1`, `gun_pivot_1`).
  const obsHole = new Mesh(new CircleGeometry(0.36, 14), mat(0x151310));
  obsHole.rotation.x = -Math.PI / 2;
  add(exterior, obsHole, 0, 0.584, -1.72);
  const frontTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, 0.59, -1.72),
    facing: 'front',
    label: 'Nose Observer',
    yawHalfArc: 115,
    pitchMin: -32,
    pitchMax: 75,
    ringRadius: 0.37,
    jacket: 0x473826,
    steel,
  });
  exterior.add(frontTurret.visual);
  root.add(frontTurret.anchor);

  // Elevated rear-firing over-wing Lewis pillar behind the observer (`gunner_2`, `gun_ring_2`, `gun_pivot_2`).
  // Historically the FE.2b observer stood on the cockpit rail to engage German scouts astern over the top wing!
  exterior.add(bar(new Vector3(0, 0.56, -1.16), new Vector3(0, 1.24, -1.06), 0.022, steel, 6));
  const rearRing = named(new Group(), 'gun_ring_2');
  rearRing.position.set(0, 1.24, -1.06);
  const rearPivot = named(new Group(), 'gun_pivot_2');
  const brass = mat(0x9a7b42, { metalness: 0.6, roughness: 0.35 });
  add(rearPivot, new Mesh(new BoxGeometry(0.06, 0.07, 0.32), steel), 0, 0, 0.02);
  add(rearPivot, new Mesh(new BoxGeometry(0.05, 0.05, 0.58), steel), 0, 0.01, 0.38);
  add(rearPivot, new Mesh(new CircleGeometry(0.10, 12).rotateX(-Math.PI / 2), brass), 0, 0.075, 0.08);
  rearRing.add(rearPivot);
  exterior.add(rearRing);
  const rearAnchor = named(new Object3D(), 'gunner_2');
  rearAnchor.position.set(0, 1.38, -1.02);
  rearAnchor.userData = { label: 'Over-Wing Gun', facing: 'rear', yawHalfArc: 110, pitchMin: -10, pitchMax: 75 };
  root.add(rearAnchor);

  // --- 160 hp Beardmore inline engine block, boxy radiator & 4-blade pusher propeller ---
  add(exterior, new Mesh(new BoxGeometry(0.46, 0.44, 0.92), steel), 0, 0.52, 0.62);
  add(exterior, new Mesh(new BoxGeometry(0.62, 0.58, 0.14), metal), 0, 0.44, 0.08);
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    exterior.add(bar(new Vector3(s * 0.30, 0.58, 0.30), new Vector3(s * 0.38, 0.72, 1.12), 0.036, mat(0x3a332d, { metalness: 0.5 }), 6));
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.set(s * 0.38, 0.72, 1.15);
    exterior.add(exhaust);
  }

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, PROP_Y, PROP_Z);
  propeller.userData.pusher = true;
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.11, 0.12, 0.16, 8).rotateX(Math.PI / 2), steel), 0, 0, -0.04);
  for (let i = 0; i < 4; i++) {
    const holder = new Group();
    holder.rotation.z = (i * Math.PI) / 2;
    const blade = new Mesh(new BoxGeometry(0.16, 1.24, 0.045), wood);
    blade.position.y = 0.70;
    blade.rotation.y = -0.25;
    holder.add(blade);
    propeller.add(holder);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.36, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Wide three-bay biplane wings (span 14.55 m -> ±7.275 m) ---
  const HALF_SPAN = 7.275;
  const upperOutline: [number, number][] = [
    [-HALF_SPAN + 0.22, 0.78], [HALF_SPAN - 0.22, 0.78],
    [HALF_SPAN, 0.54], [HALF_SPAN, -0.58],
    [HALF_SPAN - 2.35, -0.58], [HALF_SPAN - 2.35, -1.04],
    [0.85, -1.04], [0.62, -0.58], [-0.62, -0.58], [-0.85, -1.04],
    [-HALF_SPAN + 2.35, -1.04], [-HALF_SPAN + 2.35, -0.58],
    [-HALF_SPAN, -0.58], [-HALF_SPAN, 0.54],
  ];
  const upper = new Group();
  upper.position.set(0, UPPER_Y, 0);
  wingPanel(upper, upperOutline, WING_T, pc10, linen);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 2.28, 0.44, s * (HALF_SPAN - 1.18), 0, 0.58, pc10, linen));
    const r = rfcRoundel(0.72);
    r.rotation.x = -Math.PI / 2;
    add(upper, r, s * (HALF_SPAN - 1.25), WING_T / 2 + 0.004, 0.14);
  }
  exterior.add(upper);

  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * 0.46, LOWER_Y, 0);
    const L = HALF_SPAN - 0.46;
    const outline: [number, number][] = [
      [0, 0.72], [s * (L - 0.22), 0.72], [s * L, 0.48], [s * L, -0.60],
      [s * (L - 2.35), -0.60], [s * (L - 2.35), -1.04], [0, -1.04],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, pc10, linen);
    half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 2.28, 0.42, s * (L - 1.18), 0, 0.60, pc10, linen));
    const u = rfcRoundel(0.68);
    u.rotation.x = Math.PI / 2;
    add(half, u, s * (L - 1.25), UNDER_Y, 0.16);
    exterior.add(half);
  }

  // --- Three-bay interplane struts & bracing wires ---
  const ly = LOWER_Y + WING_T / 2;
  const uy = UPPER_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.44, 0.55, -0.45), new Vector3(s * 0.56, uy, -0.45), 0.028, wood));
    exterior.add(bar(new Vector3(s * 0.44, 0.55, 0.58), new Vector3(s * 0.56, uy, 0.58), 0.028, wood));
    for (const bx of [1.95, 4.15, 6.20]) {
      const sx = s * bx;
      exterior.add(bar(new Vector3(sx, ly, -0.44), new Vector3(sx, uy, -0.46), 0.032, wood));
      exterior.add(bar(new Vector3(sx, ly, 0.58), new Vector3(sx, uy, 0.56), 0.032, wood));
    }
    for (const [x0, x1] of [[0.56, 1.95], [1.95, 4.15], [4.15, 6.20]]) {
      exterior.add(bar(new Vector3(s * x0, ly, -0.44), new Vector3(s * x1, uy, -0.46), 0.008, wire, 3));
      exterior.add(bar(new Vector3(s * x0, uy, -0.46), new Vector3(s * x1, ly, -0.44), 0.008, wire, 3));
    }
  }

  // --- Open four-boom wooden tail lattice converging on a tall sternpost ---
  const BOOM_X = 1.95;
  const TAIL_Y = 0.52;
  for (const s of [-1, 1]) {
    const topStart = new Vector3(s * BOOM_X, uy - 0.02, 0.58);
    const botStart = new Vector3(s * BOOM_X, ly + 0.02, 0.60);
    const topEnd = new Vector3(s * 0.07, TAIL_Y + 0.14, HINGE_Z);
    const botEnd = new Vector3(s * 0.07, TAIL_Y - 0.64, HINGE_Z);
    exterior.add(bar(topStart, topEnd, 0.032, wood, 6));
    exterior.add(bar(botStart, botEnd, 0.032, wood, 6));

    const ptsTop: Vector3[] = [topStart];
    const ptsBot: Vector3[] = [botStart];
    for (const t of [0.34, 0.67]) {
      const ptT = topStart.clone().lerp(topEnd, t);
      const ptB = botStart.clone().lerp(botEnd, t);
      ptsTop.push(ptT);
      ptsBot.push(ptB);
      exterior.add(bar(ptT, ptB, 0.022, wood, 5));
    }
    ptsTop.push(topEnd);
    ptsBot.push(botEnd);
    for (let i = 0; i < ptsTop.length - 1; i++) {
      exterior.add(bar(ptsTop[i], ptsBot[i + 1], 0.007, wire, 3));
      exterior.add(bar(ptsBot[i], ptsTop[i + 1], 0.007, wire, 3));
    }
  }
  for (const t of [0.34, 0.67]) {
    const x = BOOM_X * (1 - t) + 0.07 * t;
    const yt = (uy - 0.02) * (1 - t) + (TAIL_Y + 0.14) * t;
    const yb = (ly + 0.02) * (1 - t) + (TAIL_Y - 0.64) * t;
    const z = 0.59 * (1 - t) + HINGE_Z * t;
    exterior.add(bar(new Vector3(-x, yt, z), new Vector3(x, yt, z), 0.02, wood, 5));
    exterior.add(bar(new Vector3(-x, yb, z), new Vector3(x, yb, z), 0.02, wood, 5));
  }
  exterior.add(bar(new Vector3(0, TAIL_Y - 0.68, HINGE_Z), new Vector3(0, TAIL_Y + 1.05, HINGE_Z), 0.028, wood, 6));

  // --- Tailplane, split elevators, fin and tricolour rudder ---
  const tail = new Group();
  tail.position.set(0, TAIL_Y + 0.12, 0);
  const tailplane: [number, number][] = [
    [-0.36, -4.82], [0.36, -4.82], [1.72, -5.18], [1.85, -5.54],
    [1.85, -HINGE_Z], [-1.85, -HINGE_Z], [-1.85, -5.54], [-1.72, -5.18],
  ];
  tail.add(new Mesh(slab(tailplane, 0.052), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.030, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.76, 0.58, s * 0.92, 0, HINGE_Z, pc10, linen, 0.044));
  exterior.add(tail);

  const fin: [number, number][] = [[-HINGE_Z, TAIL_Y + 0.12], [-4.85, TAIL_Y + 0.15], [-5.32, TAIL_Y + 0.72], [-HINGE_Z, TAIL_Y + 1.02]];
  exterior.add(new Mesh(sideSlab(fin, 0.048), pc10));

  const RUDDER_DEPTH = 0.76;
  const rudderOutline: [number, number][] = [
    [0, -0.34], [0.42, -0.32], [0.68, -0.02], [0.76, 0.44], [0.64, 0.92], [0.34, 1.12], [0, 1.06],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, TAIL_Y + 0.06, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RAF_RED, WHITE, RAF_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.045), mat(color)));
  });
  exterior.add(rudder);

  // Nacelle side roundels.
  for (const s of [-1, 1]) {
    const r = rfcRoundel(0.28);
    r.rotation.y = (s * Math.PI) / 2;
    add(exterior, r, s * 0.485, 0.06, -0.42);
  }

  // --- Undercarriage (classic FE.2b wide main wheels + small anti-nose-over front wheel!) ---
  const AXLE = new Vector3(0, -1.26, -0.52);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.44, -0.48, -1.16), new Vector3(s * 0.84, AXLE.y, AXLE.z), 0.032, wood));
    exterior.add(bar(new Vector3(s * 0.44, -0.48, 0.16), new Vector3(s * 0.84, AXLE.y, AXLE.z), 0.032, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.38, 0.38, 0.11, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.96, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.28, 0.28, 0.12, 14).rotateZ(Math.PI / 2), linen), s * 0.96, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-1.00, AXLE.y, AXLE.z), new Vector3(1.00, AXLE.y, AXLE.z), 0.032, steel));
  // Small anti-nose-over nose wheel under the forward nacelle.
  exterior.add(bar(new Vector3(0, -0.42, -2.02), new Vector3(0, -1.04, -2.26), 0.024, steel));
  add(exterior, new Mesh(new CylinderGeometry(0.18, 0.18, 0.07, 12).rotateZ(Math.PI / 2), mat(0x232323)), 0, -1.04, -2.26);
  // Tail skid under the sternpost: matches spec gear.tail [0, -0.58, 5.75].
  exterior.add(bar(new Vector3(0, TAIL_Y - 0.62, 5.32), new Vector3(0, -0.56, 5.75), 0.026, wood));
  exterior.add(bar(new Vector3(0, TAIL_Y - 0.64, HINGE_Z), new Vector3(0, -0.40, 5.60), 0.018, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.45, 0.34);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (shared unsuffixed hit_gunner covers the single observer manning both stations) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.95, 0.95, 1.15, 0, 0.42, 0.85);
  hit('pilot', 0.60, 0.85, 0.68, 0, 0.56, EYE.z + 0.08);
  hit('gunner', 0.64, 0.88, 0.78, 0, 0.56, -1.72);
  hit('fuel', 0.78, 0.58, 0.68, 0, 0.08, 0.12);
  add(root, stackedWingHit('hit_wing_L', 2, 6.8, 1.8, 2.0, hitMat), -3.85, 0.32, 0.05);
  add(root, stackedWingHit('hit_wing_R', 2, 6.8, 1.8, 2.0, hitMat), 3.85, 0.32, 0.05);
  hit('tail', 3.8, 1.7, 1.4, 0, 0.55, 5.85);
  hit('fuselage', 1.05, 1.15, 4.0, 0, 0.08, -0.60);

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
