import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Airco DH.2 (1916), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.61 m (±4.305 m), length 7.69 m.
 * Unmistakable single-seat pusher silhouette: short stubby central nacelle with an
 * unobstructed forward cockpit and a single unsynchronised .303 Lewis gun on the nose,
 * a 100 hp Gnome Monosoupape rotary engine + 4-blade pusher propeller bolted behind the
 * nacelle, and an open four-boom wooden lattice tail frame carrying the rounded tailplane
 * and tall fin/rudder.
 *
 * Paint: RFC PC10 olive-brown upper wings and nacelle decking, clear-doped linen undersides
 * and tail booms, British roundels and red-white-blue rudder stripes.
 */

const PC10 = 0x5c553b;
const LINEN = 0xdccfa9;
const METAL = 0x868b86;
const WOOD = 0x855e36;
const STEEL = 0x2b2b2b;
const RAF_BLUE = 0x1b3a7a;
const RAF_RED = 0xa82424;
const WHITE = 0xf1efe8;

/** Tailplane & rudder hinge line at the rear of the open tail booms. */
const HINGE_Z = 4.55;
/** Pilot eye position: sits right up in the front nacelle with zero obstruction ahead. */
const EYE = new Vector3(0, 0.72, -0.78);

const UPPER_Y = 0.92;
const LOWER_Y = -0.46;
const WING_T = 0.062;
const UNDER_Y = -WING_T / 2 - 0.008;
const PROP_Y = 0.14;
const PROP_Z = 1.24;

export function createAircoDH2(): Group {
  const root = new Group();
  root.name = 'airco-dh2';
  root.userData.pusher = true;
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  const linen = mat(LINEN, { emissive: 0x383428 });
  const metal = mat(METAL, { metalness: 0.45, roughness: 0.45 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Central pusher nacelle (z = -1.78 to +0.88): sleek bullet nose, open cockpit, engine mount aft ---
  const nacelle: LoftStation[] = [
    station(-1.78, 0.16, -0.04, 0.24),
    station(-1.42, 0.34, -0.34, 0.44),
    station(-0.55, 0.42, -0.44, 0.48),
    station(0.45, 0.40, -0.42, 0.46),
    station(0.88, 0.32, -0.30, 0.40),
  ];
  const nacelleGeo = loft(nacelle, (segment, edge) => (segment === 0 ? METAL : undersideEdge(edge) ? LINEN : PC10));
  exterior.add(new Mesh(nacelleGeo, mat(0xffffff, { vertexColors: true })));

  // Open cockpit coaming & low curved windscreen (completely unobstructed forward view!).
  const hole = new Mesh(new CircleGeometry(0.32, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, 0.484, EYE.z + 0.08);
  const rim = new Mesh(new RingGeometry(0.32, 0.37, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, 0.488, EYE.z + 0.08);

  const screen = new Mesh(
    new BoxGeometry(0.32, 0.12, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.32, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.42;
  add(exterior, screen, 0, 0.54, EYE.z - 0.34);

  // --- Single unsynchronised .303 Lewis gun mounted right on the nose ---
  const brass = mat(0x9a7b42, { metalness: 0.6, roughness: 0.35 });
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 0.88, 7).rotateX(Math.PI / 2), steel), 0, 0.48, -1.52);
  add(exterior, new Mesh(new BoxGeometry(0.075, 0.085, 0.28), steel), 0, 0.48, -1.10);
  add(exterior, new Mesh(new CircleGeometry(0.11, 12).rotateX(-Math.PI / 2), brass), 0, 0.555, -1.16);
  // Pivot bracket on nose coaming.
  exterior.add(bar(new Vector3(0, 0.38, -1.28), new Vector3(0, 0.47, -1.28), 0.018, steel));
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(0, 0.48, -1.98);
  exterior.add(muzzle);

  // --- Aft 100 hp Gnome Monosoupape 9-cylinder rotary engine & 4-blade pusher propeller ---
  const engine = new Group();
  engine.position.set(0, PROP_Y, 1.02);
  engine.add(new Mesh(new CylinderGeometry(0.24, 0.24, 0.22, 12).rotateX(Math.PI / 2), metal));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const cyl = new Mesh(new CylinderGeometry(0.048, 0.052, 0.26, 6), steel);
    cyl.position.set(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0);
    cyl.rotation.z = a - Math.PI / 2;
    engine.add(cyl);
  }
  exterior.add(engine);
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, PROP_Y - 0.15, 1.08);
  exterior.add(exhaust);

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, PROP_Y, PROP_Z);
  propeller.userData.pusher = true;
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.09, 0.10, 0.14, 8).rotateX(Math.PI / 2), steel), 0, 0, -0.02);
  // Iconic DH.2 4-blade wooden pusher propeller!
  for (let i = 0; i < 4; i++) {
    const holder = new Group();
    holder.rotation.z = (i * Math.PI) / 2;
    const blade = new Mesh(new BoxGeometry(0.14, 1.02, 0.038), wood);
    blade.position.y = 0.58;
    blade.rotation.y = -0.24;
    holder.add(blade);
    propeller.add(holder);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.14, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Equal-span two-bay biplane wings (span 8.61 m -> ±4.305 m) ---
  // Note: cut-out in upper & lower centre trailing edge for the pusher propeller arc!
  const HALF_SPAN = 4.305;
  const upperOutline: [number, number][] = [
    [-HALF_SPAN + 0.18, 0.62], [HALF_SPAN - 0.18, 0.62],
    [HALF_SPAN, 0.44], [HALF_SPAN, -0.46],
    [HALF_SPAN - 1.75, -0.46], [HALF_SPAN - 1.75, -0.82],
    [0.62, -0.82], [0.46, -0.48], [-0.46, -0.48], [-0.62, -0.82],
    [-HALF_SPAN + 1.75, -0.82], [-HALF_SPAN + 1.75, -0.46],
    [-HALF_SPAN, -0.46], [-HALF_SPAN, 0.44],
  ];
  const upper = new Group();
  upper.position.set(0, UPPER_Y, 0);
  wingPanel(upper, upperOutline, WING_T, pc10, linen);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 1.70, 0.36, s * (HALF_SPAN - 0.88), 0, 0.46, pc10, linen));
    const r = rfcRoundel(0.52);
    r.rotation.x = -Math.PI / 2;
    add(upper, r, s * (HALF_SPAN - 0.92), WING_T / 2 + 0.004, 0.08);
  }
  exterior.add(upper);

  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * 0.40, LOWER_Y, 0);
    const L = HALF_SPAN - 0.40;
    const outline: [number, number][] = [
      [0, 0.56], [s * (L - 0.18), 0.56], [s * L, 0.38], [s * L, -0.50],
      [s * (L - 1.75), -0.50], [s * (L - 1.75), -0.84], [0, -0.84],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, pc10, linen);
    half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 1.70, 0.34, s * (L - 0.88), 0, 0.50, pc10, linen));
    const u = rfcRoundel(0.48);
    u.rotation.x = Math.PI / 2;
    add(half, u, s * (L - 0.92), UNDER_Y, 0.10);
    exterior.add(half);
  }

  // --- Interplane struts (two-bay) & wing bracing wires ---
  const ly = LOWER_Y + WING_T / 2;
  const uy = UPPER_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    // Cabane struts connecting nacelle to upper wing.
    exterior.add(bar(new Vector3(s * 0.38, 0.44, -0.35), new Vector3(s * 0.48, uy, -0.35), 0.024, wood));
    exterior.add(bar(new Vector3(s * 0.38, 0.44, 0.42), new Vector3(s * 0.48, uy, 0.42), 0.024, wood));
    // Inner bay (at x = ±1.45, where the tail booms attach!) and outer bay (x = ±3.25).
    for (const bx of [1.45, 3.25]) {
      const sx = s * bx;
      exterior.add(bar(new Vector3(sx, ly, -0.36), new Vector3(sx, uy, -0.40), 0.028, wood));
      exterior.add(bar(new Vector3(sx, ly, 0.46), new Vector3(sx, uy, 0.42), 0.028, wood));
    }
    for (const [x0, x1] of [[0.48, 1.45], [1.45, 3.25]]) {
      exterior.add(bar(new Vector3(s * x0, ly, -0.36), new Vector3(s * x1, uy, -0.40), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * x0, uy, -0.40), new Vector3(s * x1, ly, -0.36), 0.007, wire, 3));
    }
  }

  // --- Iconic DH.2 open four-boom tail outrigger lattice ---
  const BOOM_X = 1.45;
  const TAIL_Y = 0.24;
  for (const s of [-1, 1]) {
    const topStart = new Vector3(s * BOOM_X, uy - 0.02, 0.44);
    const botStart = new Vector3(s * BOOM_X, ly + 0.02, 0.48);
    const topEnd = new Vector3(s * 0.06, TAIL_Y + 0.14, HINGE_Z);
    const botEnd = new Vector3(s * 0.06, TAIL_Y - 0.38, HINGE_Z);
    exterior.add(bar(topStart, topEnd, 0.026, wood, 6));
    exterior.add(bar(botStart, botEnd, 0.026, wood, 6));

    // Intermediate vertical boom struts & diagonal wire cross-bracing along the open lattice.
    const ptsTop: Vector3[] = [topStart];
    const ptsBot: Vector3[] = [botStart];
    for (const t of [0.36, 0.68]) {
      const ptT = topStart.clone().lerp(topEnd, t);
      const ptB = botStart.clone().lerp(botEnd, t);
      ptsTop.push(ptT);
      ptsBot.push(ptB);
      exterior.add(bar(ptT, ptB, 0.018, wood, 5));
    }
    ptsTop.push(topEnd);
    ptsBot.push(botEnd);
    for (let i = 0; i < ptsTop.length - 1; i++) {
      exterior.add(bar(ptsTop[i], ptsBot[i + 1], 0.006, wire, 3));
      exterior.add(bar(ptsBot[i], ptsTop[i + 1], 0.006, wire, 3));
    }
  }
  // Horizontal cross-bars linking left & right booms at the two intermediate stations.
  for (const t of [0.36, 0.68]) {
    const x = BOOM_X * (1 - t) + 0.06 * t;
    const yt = (uy - 0.02) * (1 - t) + (TAIL_Y + 0.14) * t;
    const yb = (ly + 0.02) * (1 - t) + (TAIL_Y - 0.38) * t;
    const z = 0.46 * (1 - t) + HINGE_Z * t;
    exterior.add(bar(new Vector3(-x, yt, z), new Vector3(x, yt, z), 0.016, wood, 5));
    exterior.add(bar(new Vector3(-x, yb, z), new Vector3(x, yb, z), 0.016, wood, 5));
  }
  // Vertical sternpost at the rear apex of the booms.
  exterior.add(bar(new Vector3(0, TAIL_Y - 0.40, HINGE_Z), new Vector3(0, TAIL_Y + 0.84, HINGE_Z), 0.024, wood, 6));

  // --- Tailplane, split elevators, tall DH.2 fin and big rounded rudder ---
  const tail = new Group();
  tail.position.set(0, TAIL_Y + 0.12, 0);
  const tailplane: [number, number][] = [
    [-0.28, -3.72], [0.28, -3.72], [1.28, -4.02], [1.38, -4.32],
    [1.38, -HINGE_Z], [-1.38, -HINGE_Z], [-1.38, -4.32], [-1.28, -4.02],
  ];
  tail.add(new Mesh(slab(tailplane, 0.044), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.026, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.32, 0.48, s * 0.70, 0, HINGE_Z, pc10, linen, 0.038));
  exterior.add(tail);

  const fin: [number, number][] = [[-HINGE_Z, TAIL_Y + 0.12], [-3.78, TAIL_Y + 0.14], [-4.15, TAIL_Y + 0.62], [-HINGE_Z, TAIL_Y + 0.82]];
  exterior.add(new Mesh(sideSlab(fin, 0.042), pc10));

  const RUDDER_DEPTH = 0.62;
  const rudderOutline: [number, number][] = [
    [0, -0.18], [0.34, -0.16], [0.56, 0.06], [0.62, 0.42], [0.54, 0.78], [0.30, 0.96], [0, 0.90],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, TAIL_Y + 0.10, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RAF_RED, WHITE, RAF_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.04), mat(color)));
  });
  exterior.add(rudder);

  // Nacelle side roundels.
  for (const s of [-1, 1]) {
    const r = rfcRoundel(0.24);
    r.rotation.y = (s * Math.PI) / 2;
    add(exterior, r, s * 0.425, 0.05, -0.15);
  }

  // --- Undercarriage: matches spec gear.mainWheel [0.76, -1.42, -0.58] ---
  const AXLE = new Vector3(0, -1.10, -0.58);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.36, -0.40, -1.06), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.026, wood));
    exterior.add(bar(new Vector3(s * 0.36, -0.40, -0.10), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.026, wood));
    add(exterior, new Mesh(new CylinderGeometry(0.32, 0.32, 0.09, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.76, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.24, 0.24, 0.10, 14).rotateZ(Math.PI / 2), linen), s * 0.76, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.79, AXLE.y, AXLE.z), new Vector3(0.79, AXLE.y, AXLE.z), 0.026, steel));
  // Tail skid mounted under the sternpost: tip matches spec gear.tail [0, -0.48, 4.50].
  exterior.add(bar(new Vector3(0, TAIL_Y - 0.34, 4.18), new Vector3(0, -0.46, 4.50), 0.022, wood));
  exterior.add(bar(new Vector3(0, TAIL_Y - 0.36, HINGE_Z), new Vector3(0, -0.34, 4.38), 0.015, steel));

  // --- Pilot, open unobstructed cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.40, 0.22);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (note: engine is AFT of pilot on a pusher!) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.85, 0.85, 0.75, 0, PROP_Y, 1.00);
  hit('pilot', 0.52, 0.80, 0.62, 0, 0.42, EYE.z + 0.06);
  hit('fuel', 0.68, 0.52, 0.60, 0, 0.04, 0.12);
  add(root, stackedWingHit('hit_wing_L', 2, 4.1, 1.5, 1.6, hitMat), -2.35, 0.24, 0.05);
  add(root, stackedWingHit('hit_wing_R', 2, 4.1, 1.5, 1.6, hitMat), 2.35, 0.24, 0.05);
  hit('tail', 2.8, 1.3, 1.2, 0, 0.45, 4.55);
  hit('fuselage', 0.90, 0.95, 2.85, 0, 0.04, -0.40);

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
