import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, stackedWingHit } from './parts';
import { buildCockpit, buildGunnerRing, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Maurice Farman MF.7 "Longhorn" (1913), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 15.40 m (±7.70 m), length 11.35 m (from forward elevator tip
 * z = -5.10 m to aft rudder trailing edge z = +6.25 m).
 * Unmistakable pioneer pusher silhouette:
 *   - Twin long curved laminated-ash landing skids sweeping far forward and upward
 *     like bull horns ("Longhorns") to support the forward canard elevator!
 *   - Short cream-linen two-seat pusher nacelle perched between the wings: observer
 *     in the nose with a flexible front gun (`gunner_1`, `facing: 'front'`), pilot aft,
 *     70 hp Renault air-cooled V8 pusher engine & 2-blade wooden propeller (`userData.pusher`).
 *   - Huge 3-bay biplane wings with generous 2.0 m vertical gap and full wire bracing.
 *   - Open four-boom wooden tail lattice carrying a BIPLANE box-tail empennage with
 *     TWIN vertical French tricolour rudders (`rudder_1`, `rudder_2`).
 *   - Twin pairs of shock-corded wheels strapped along the long skids + 4×10 kg light bombs.
 */

const LINEN = 0xe3d8b8; // classic unbleached French pioneer doped linen
const LINEN_UNDER = 0xd0c39f;
const WOOD = 0x9c6e3b; // warm varnished ash/spruce struts & longhorn skids
const STEEL = 0x2c2c2c;
const BRASS = 0xa98944;
const FR_BLUE = 0x1f3a8a;
const FR_RED = 0xb42a2a;
const WHITE = 0xf1efe8;

const HALF_SPAN = 7.70; // 15.40 m wingspan
const UPPER_Y = 1.48;
const LOWER_Y = -0.46;
const WING_T = 0.068;
const UNDER_Y = -WING_T / 2 - 0.008;
const EYE = new Vector3(0, 0.72, -0.56);
const PROP_Y = 0.24;
const PROP_Z = 1.48;
const TAIL_HINGE_Z = 5.45;
const TAIL_UPPER_Y = 0.88;
const TAIL_LOWER_Y = -0.22;

export function createFarmanMF7Longhorn(): Group {
  const root = new Group();
  root.name = 'farman-mf7-longhorn';
  root.userData.pusher = true;
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const linen = mat(LINEN);
  const linenUnder = mat(LINEN_UNDER, { emissive: 0x353024 });
  const wood = mat(WOOD, { roughness: 0.65 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const brass = mat(BRASS, { metalness: 0.55, roughness: 0.35 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Short two-seat pusher nacelle (z = -2.28 to +1.18) ---
  const nacelle: LoftStation[] = [
    station(-2.28, 0.26, -0.14, 0.26),
    station(-1.90, 0.42, -0.38, 0.44),
    station(-0.40, 0.45, -0.40, 0.46),
    station(0.75, 0.44, -0.38, 0.44),
    station(1.18, 0.32, -0.24, 0.34),
  ];
  const nacelleGeo = loft(nacelle, (_seg, edge) => (undersideEdge(edge) ? LINEN_UNDER : LINEN));
  exterior.add(new Mesh(nacelleGeo, mat(0xffffff, { vertexColors: true })));

  // Pilot cockpit (behind observer).
  const hole = new Mesh(new CircleGeometry(0.32, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, 0.464, EYE.z + 0.08);
  const rim = new Mesh(new RingGeometry(0.32, 0.37, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, 0.468, EYE.z + 0.08);

  // Observer nose cockpit & flexible front Lewis/Hotchkiss mount (`gunner_1`, `facing: 'front'`).
  const obsHole = new Mesh(new CircleGeometry(0.31, 14), mat(0x151310));
  obsHole.rotation.x = -Math.PI / 2;
  add(exterior, obsHole, 0, 0.448, -1.52);
  const frontTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, 0.46, -1.52),
    facing: 'front',
    label: 'Nose Observer',
    yawHalfArc: 115,
    pitchMin: -25,
    pitchMax: 75,
    ringRadius: 0.33,
    jacket: 0x473826,
    steel,
  });
  exterior.add(frontTurret.visual);
  root.add(frontTurret.anchor);

  // --- Exposed 70 hp Renault air-cooled V8 pusher engine & 2-blade wooden propeller ---
  add(exterior, new Mesh(new BoxGeometry(0.46, 0.34, 0.78), steel), 0, 0.34, 0.62);
  for (const s of [-1, 1]) {
    const bank = new Mesh(new BoxGeometry(0.14, 0.24, 0.68), steel);
    bank.position.set(s * 0.24, 0.48, 0.62);
    bank.rotation.z = -s * 0.50;
    exterior.add(bank);
    const exhaust = named(new Object3D(), `exhaust_${s < 0 ? 1 : 2}`);
    exhaust.position.set(s * 0.36, 0.62, 0.96);
    exterior.add(exhaust);
    exterior.add(bar(new Vector3(s * 0.30, 0.52, 0.34), exhaust.position, 0.028, mat(0x3a322b, { metalness: 0.5 }), 6));
  }
  // Brass fuel tank perched forward of the engine behind the pilot's shoulders.
  add(exterior, new Mesh(new CylinderGeometry(0.16, 0.16, 0.56, 12).rotateZ(Math.PI / 2), brass), 0, 0.64, 0.18);

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, PROP_Y, PROP_Z);
  propeller.userData.pusher = true;
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.09, 0.11, 0.14, 8).rotateX(Math.PI / 2), steel), 0, 0, -0.02);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.17, 1.32, 0.044), wood);
    blade.position.y = sign * 0.72;
    blade.rotation.y = -0.24 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.42, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Iconic upturned LONGHORN skids & forward canard elevator! ---
  const SKID_X = 1.06;
  const SKID_Y = -1.36;
  for (const s of [-1, 1]) {
    const sx = s * SKID_X;
    // Long ash skid runner curving gracefully up at the nose into the "longhorn" outrigger!
    const skidPts = [
      new Vector3(sx, SKID_Y, 1.05),
      new Vector3(sx, SKID_Y, -1.65),
      new Vector3(sx, SKID_Y + 0.14, -2.55),
      new Vector3(sx, SKID_Y + 0.48, -3.35),
      new Vector3(sx, SKID_Y + 0.96, -4.05),
      new Vector3(sx, SKID_Y + 1.44, -4.60),
    ];
    for (let i = 0; i < skidPts.length - 1; i++) {
      exterior.add(bar(skidPts[i], skidPts[i + 1], 0.036, wood, 6));
    }
    // Upper diagonal outrigger strut from upper wing leading edge down to the front horn tip.
    const hornTip = new Vector3(sx, SKID_Y + 1.44, -4.60);
    exterior.add(bar(new Vector3(sx, UPPER_Y - 0.02, -0.58), hornTip, 0.028, wood, 5));
    // Lower bracing strut from nacelle nose & lower wing to the mid-horn.
    exterior.add(bar(new Vector3(s * 0.42, -0.32, -1.96), new Vector3(sx, SKID_Y + 0.88, -3.88), 0.022, wood, 5));
    // Vertical undercarriage struts supporting lower wing from skids.
    exterior.add(bar(new Vector3(sx, SKID_Y, -0.70), new Vector3(sx, LOWER_Y, -0.58), 0.030, wood, 6));
    exterior.add(bar(new Vector3(sx, SKID_Y, 0.56), new Vector3(sx, LOWER_Y, 0.62), 0.030, wood, 6));
    // Diagonal bracing from nacelle down to skids.
    exterior.add(bar(new Vector3(s * 0.44, -0.36, -0.70), new Vector3(sx, SKID_Y + 0.04, -0.70), 0.020, steel, 5));
    exterior.add(bar(new Vector3(s * 0.44, -0.36, 0.56), new Vector3(sx, SKID_Y + 0.04, 0.56), 0.020, steel, 5));

    // Twin pairs of small rubber-tyred wheels strapped along each skid (classic MF.7 detail).
    for (const wz of [-0.62, 0.36]) {
      for (const wxOff of [-0.14, 0.14]) {
        const wx = sx + wxOff;
        add(exterior, new Mesh(new CylinderGeometry(0.24, 0.24, 0.075, 12).rotateZ(Math.PI / 2), mat(0x232323)), wx, SKID_Y - 0.02, wz);
        add(exterior, new Mesh(new CylinderGeometry(0.17, 0.17, 0.085, 12).rotateZ(Math.PI / 2), linen), wx, SKID_Y - 0.02, wz);
      }
      exterior.add(bar(new Vector3(sx - 0.18, SKID_Y - 0.02, wz), new Vector3(sx + 0.18, SKID_Y - 0.02, wz), 0.022, steel, 5));
    }
  }
  // Forward crossbars and iconic **canard biplane front elevator** (z = -4.60, extending forward to -5.10 m!).
  exterior.add(bar(new Vector3(-SKID_X, SKID_Y + 1.44, -4.60), new Vector3(SKID_X, SKID_Y + 1.44, -4.60), 0.026, wood, 5));
  exterior.add(bar(new Vector3(-SKID_X, SKID_Y + 1.00, -4.12), new Vector3(SKID_X, SKID_Y + 1.00, -4.12), 0.020, wood, 5));
  const canardOutline: [number, number][] = [
    [-2.05, 0.36], [2.05, 0.36], [1.96, -0.26], [-1.96, -0.26],
  ];
  const canard = new Group();
  canard.position.set(0, SKID_Y + 1.48, -4.66);
  wingPanel(canard, canardOutline, 0.042, linen, linenUnder);
  exterior.add(canard);
  // Subtle bracing wire X under the canard outriggers.
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * SKID_X, SKID_Y + 0.48, -3.35), new Vector3(s * 0.42, -0.32, -1.96), 0.008, wire, 3));
  }

  // --- Wide three-bay equal-span biplane wings (15.40 m -> ±7.70 m, generous 1.94 m gap!) ---
  const upperOutline: [number, number][] = [
    [-HALF_SPAN + 0.18, 0.72], [HALF_SPAN - 0.18, 0.72],
    [HALF_SPAN, 0.50], [HALF_SPAN, -0.58],
    [HALF_SPAN - 2.60, -0.58], [HALF_SPAN - 2.60, -1.06],
    [-HALF_SPAN + 2.60, -1.06], [-HALF_SPAN + 2.60, -0.58],
    [-HALF_SPAN, -0.58], [-HALF_SPAN, 0.50],
  ];
  const upper = new Group();
  upper.position.set(0, UPPER_Y, 0);
  wingPanel(upper, upperOutline, WING_T, linen, linenUnder);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 2.52, 0.44, s * (HALF_SPAN - 1.30), 0, 0.58, linen, linenUnder));
    const r = frRoundel(0.74);
    r.rotation.x = -Math.PI / 2;
    add(upper, r, s * (HALF_SPAN - 1.40), WING_T / 2 + 0.004, 0.12);
  }
  exterior.add(upper);

  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * 0.45, LOWER_Y, 0);
    const L = HALF_SPAN - 0.45;
    const outline: [number, number][] = [
      [0, 0.72], [s * (L - 0.18), 0.72], [s * L, 0.50], [s * L, -0.58],
      [s * (L - 2.60), -0.58], [s * (L - 2.60), -1.06], [0, -1.06],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, linen, linenUnder);
    half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 2.52, 0.44, s * (L - 1.30), 0, 0.58, linen, linenUnder));
    const u = frRoundel(0.70);
    u.rotation.x = Math.PI / 2;
    add(half, u, s * (L - 1.40), UNDER_Y, 0.12);
    exterior.add(half);
  }

  // --- Three-bay interplane struts & rigging wires ---
  const ly = LOWER_Y + WING_T / 2;
  const uy = UPPER_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.44, 0.44, -0.52), new Vector3(s * 0.56, uy, -0.54), 0.026, wood));
    exterior.add(bar(new Vector3(s * 0.44, 0.44, 0.58), new Vector3(s * 0.56, uy, 0.58), 0.026, wood));
    for (const bx of [1.85, 4.10, 6.45]) {
      const sx = s * bx;
      exterior.add(bar(new Vector3(sx, ly, -0.54), new Vector3(sx, uy, -0.54), 0.032, wood));
      exterior.add(bar(new Vector3(sx, ly, 0.58), new Vector3(sx, uy, 0.58), 0.032, wood));
    }
    for (const [x0, x1] of [[0.56, 1.85], [1.85, 4.10], [4.10, 6.45]]) {
      exterior.add(bar(new Vector3(s * x0, ly, -0.54), new Vector3(s * x1, uy, -0.54), 0.008, wire, 3));
      exterior.add(bar(new Vector3(s * x0, uy, -0.54), new Vector3(s * x1, ly, -0.54), 0.008, wire, 3));
    }
  }

  // --- Open four-boom wooden tail lattice carrying the BIPLANE box tail ---
  const BOOM_X = 1.85;
  const TAIL_BOOM_X = 1.65;
  for (const s of [-1, 1]) {
    const topStart = new Vector3(s * BOOM_X, uy - 0.02, 0.58);
    const botStart = new Vector3(s * BOOM_X, ly + 0.02, 0.58);
    const topEnd = new Vector3(s * TAIL_BOOM_X, TAIL_UPPER_Y, TAIL_HINGE_Z - 0.16);
    const botEnd = new Vector3(s * TAIL_BOOM_X, TAIL_LOWER_Y, TAIL_HINGE_Z - 0.16);
    exterior.add(bar(topStart, topEnd, 0.032, wood, 6));
    exterior.add(bar(botStart, botEnd, 0.032, wood, 6));

    const ptsT: Vector3[] = [topStart];
    const ptsB: Vector3[] = [botStart];
    for (const t of [0.34, 0.67]) {
      const ptT = topStart.clone().lerp(topEnd, t);
      const ptB = botStart.clone().lerp(botEnd, t);
      ptsT.push(ptT);
      ptsB.push(ptB);
      exterior.add(bar(ptT, ptB, 0.022, wood, 5));
    }
    ptsT.push(topEnd);
    ptsB.push(botEnd);
    for (let i = 0; i < ptsT.length - 1; i++) {
      exterior.add(bar(ptsT[i], ptsB[i + 1], 0.007, wire, 3));
      exterior.add(bar(ptsB[i], ptsT[i + 1], 0.007, wire, 3));
    }
  }
  for (const t of [0.34, 0.67]) {
    const x = BOOM_X * (1 - t) + TAIL_BOOM_X * t;
    const yt = (uy - 0.02) * (1 - t) + TAIL_UPPER_Y * t;
    const yb = (ly + 0.02) * (1 - t) + TAIL_LOWER_Y * t;
    const z = 0.58 * (1 - t) + (TAIL_HINGE_Z - 0.16) * t;
    exterior.add(bar(new Vector3(-x, yt, z), new Vector3(x, yt, z), 0.018, wood, 5));
    exterior.add(bar(new Vector3(-x, yb, z), new Vector3(x, yb, z), 0.018, wood, 5));
  }

  // Biplane horizontal tailplanes + upper rear elevator.
  const upperTail = new Group();
  upperTail.position.set(0, TAIL_UPPER_Y, 0);
  const tailOutline: [number, number][] = [
    [-2.05, -4.38], [2.05, -4.38], [2.05, -TAIL_HINGE_Z], [-2.05, -TAIL_HINGE_Z],
  ];
  wingPanel(upperTail, tailOutline, 0.044, linen, linenUnder);
  upperTail.add(flap('elevator', 3.95, 0.54, 0, 0, TAIL_HINGE_Z, linen, linenUnder, 0.036));
  exterior.add(upperTail);

  const lowerTail = new Group();
  lowerTail.position.set(0, TAIL_LOWER_Y, 0);
  wingPanel(lowerTail, tailOutline, 0.044, linen, linenUnder);
  exterior.add(lowerTail);

  // Twin vertical rudders (`rudder_1`, `rudder_2`) in French tricolour stripes (hinge at z = 5.45, aft to 6.25 m!).
  const RUDDER_DEPTH = 0.78;
  const rudderOutline: [number, number][] = [
    [0, TAIL_LOWER_Y - 0.06], [0.76, TAIL_LOWER_Y - 0.06],
    [0.78, TAIL_UPPER_Y + 0.06], [0, TAIL_UPPER_Y + 0.06],
  ];
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  for (const [idx, s] of [[1, -1], [2, 1]] as const) {
    const rx = s * TAIL_BOOM_X;
    // Vertical sternpost strut between lower & upper tailplanes.
    exterior.add(bar(new Vector3(rx, TAIL_LOWER_Y - 0.14, TAIL_HINGE_Z), new Vector3(rx, TAIL_UPPER_Y + 0.10, TAIL_HINGE_Z), 0.026, wood, 5));
    const rudder = named(new Group(), `rudder_${idx}`);
    rudder.position.set(rx, 0, TAIL_HINGE_Z);
    [FR_BLUE, WHITE, FR_RED].forEach((color, i) => {
      const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
      rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.038), mat(color)));
    });
    exterior.add(rudder);
    // Tail bumper skid under each sternpost.
    exterior.add(bar(new Vector3(rx, TAIL_LOWER_Y, TAIL_HINGE_Z - 0.55), new Vector3(rx, TAIL_LOWER_Y - 0.42, TAIL_HINGE_Z - 0.02), 0.022, wood, 5));
  }

  // --- Light early-war bomb rack carrying 4×10 kg bombs beneath the nacelle ---
  const bombMat = mat(0x3a3d34, { metalness: 0.35, roughness: 0.55 });
  for (const s of [-1, 1]) {
    for (const bx of [0.22, 0.46]) {
      const by = LOWER_Y - 0.18;
      exterior.add(bar(new Vector3(s * bx, LOWER_Y, 0.04), new Vector3(s * bx, by, 0.04), 0.01, steel, 4));
      add(exterior, new Mesh(new CylinderGeometry(0.025, 0.036, 0.32, 7).rotateX(Math.PI / 2), bombMat), s * bx, by, 0.04);
      add(exterior, new Mesh(new BoxGeometry(0.07, 0.07, 0.06), bombMat), s * bx, by, 0.20);
    }
  }

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.48;
  buildCockpit(cockpit, wood, steel, 0.40, 0.30);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (7 core zones + hit_gunner) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.86, 0.86, 1.05, 0, PROP_Y + 0.10, 0.72);
  hit('pilot', 0.54, 0.84, 0.62, 0, 0.48, EYE.z + 0.08);
  hit('gunner', 0.56, 0.88, 0.68, 0, 0.46, -1.52);
  hit('fuel', 0.64, 0.46, 0.52, 0, 0.56, 0.18);
  add(root, stackedWingHit('hit_wing_L', 2, 7.2, 2.10, 1.85, hitMat), -4.1, 0.52, 0.05);
  add(root, stackedWingHit('hit_wing_R', 2, 7.2, 2.10, 1.85, hitMat), 4.1, 0.52, 0.05);
  hit('tail', 4.3, 1.45, 1.95, 0, 0.32, 5.25);
  hit('fuselage', 1.10, 1.15, 3.6, 0, 0.04, -0.52);

  root.add(exterior, cockpit, eye);
  return root;
}

function frRoundel(radius: number): Group {
  return roundel([
    [radius, FR_RED],
    [radius * 0.66, WHITE],
    [radius * 0.33, FR_BLUE],
  ]);
}
