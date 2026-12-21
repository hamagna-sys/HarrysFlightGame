import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildGunnerRing, buildPilot, flap, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Breguet 14 B.2 (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 14.36 m (±7.18 m), length 8.87 m.
 * Legendary rugged French light day bomber silhouette:
 *   - Tall, flat-sided rectangular brushed-duralumin nose cowling housing the 300 hp
 *     Renault 12Fe V12, with a big squared slatted honeycomb nose radiator and twin
 *     long side exhaust manifolds.
 *   - Massive 14.36 m two-bay swept-tip biplane wings in classic clear-doped cream-linen
 *     bomber finish with visible under-wing Michelin bomb racks carrying 8×25 kg bombs.
 *   - Tandem open cockpits with a forward synchronised .303 Vickers and an animated
 *     twin-Lewis rear Scarff turret (`gunner_1`, `gun_ring_1`, `gun_pivot_1`).
 *   - Unmistakable tall squared-off Breguet vertical fin and tall rectangular French
 *     tricolour rudder, paired with crisp red-white-blue French cocardes.
 */

const CDL_CREAM = 0xdfd1a7; // clear-doped cream-linen bomber finish
const CDL_UNDER = 0xcfc093; // shaded linen underside
const DURAL = 0xb4bcc2; // brushed duralumin aluminium boxy V12 nose
const RAD_METAL = 0x848b90; // darker metal radiator bezel & cowling trim
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const BOMB_OLIVE = 0x3e4b34;
const FR_BLUE = 0x1f3a8a;
const FR_RED = 0xb42a2a;
const WHITE = 0xf1efe8;

/** Rudder hinge line (end of fuselage). Total length: (5.31 + 0.72) - (-2.84) = 8.87 m. */
const HINGE_Z = 5.31;
/** Pilot eye position in the forward cockpit, directly behind the upper wing cutout. */
const EYE = new Vector3(0, 0.90, 0.04);

const UPPER_Y = 1.24;
const LOWER_Y = -0.44;
const WING_T = 0.078;
const LOWER_ROOT_X = 0.47;
const DIHEDRAL = (1.8 * Math.PI) / 180;
const HALF_SPAN = 7.18; // 14.36 m upper span
const LOWER_HALF_SPAN = 6.90; // 13.80 m lower span
const LOWER_OUTER_LEN = (LOWER_HALF_SPAN - LOWER_ROOT_X) / Math.cos(DIHEDRAL);
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.14;

export function createBreguet14(): Group {
  const root = new Group();
  root.name = 'breguet-14';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const cream = mat(CDL_CREAM);
  const under = mat(CDL_UNDER, { emissive: 0x353124 });
  const dural = mat(DURAL, { metalness: 0.56, roughness: 0.36 });
  const radMetal = mat(RAD_METAL, { metalness: 0.52, roughness: 0.42 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const bombMat = mat(BOMB_OLIVE, { roughness: 0.55 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Tall, flat-sided boxy fuselage: brushed duralumin V12 nose + clear-doped linen aft ---
  const fuselage: LoftStation[] = [
    boxStation(-2.62, 0.44, -0.42, 0.62), // tall boxy rectangular V12 radiator face
    boxStation(-1.58, 0.48, -0.48, 0.64), // flat-sided metal engine bay
    boxStation(-0.48, 0.48, -0.48, 0.62), // forward cockpit bulkhead
    boxStation(1.48, 0.46, -0.44, 0.58), // tandem pilot & gunner cockpits
    boxStation(3.45, 0.28, -0.26, 0.40), // deep flat-sided rear fuselage
    boxStation(HINGE_Z, 0.04, -0.04, 0.24), // vertical sternpost
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => {
    if (segment === 0) return DURAL;
    if (undersideEdge(edge)) return CDL_UNDER;
    return CDL_CREAM;
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // --- Tandem open cockpits: pilot ahead, rear twin-Lewis Scarff turret behind ---
  const pilotZ = EYE.z + 0.08;
  const pilotTop = fuselageTopAt(pilotZ);
  const pilotHole = new Mesh(new CircleGeometry(0.32, 14), mat(0x151310));
  pilotHole.rotation.x = -Math.PI / 2;
  add(exterior, pilotHole, 0, pilotTop + 0.004, pilotZ);
  const pilotRim = new Mesh(new RingGeometry(0.32, 0.37, 14), leather);
  pilotRim.rotation.x = -Math.PI / 2;
  add(exterior, pilotRim, 0, pilotTop + 0.008, pilotZ);

  const screen = new Mesh(
    new BoxGeometry(0.38, 0.15, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.35;
  add(exterior, screen, 0, pilotTop + 0.085, pilotZ - 0.34);

  // Rear observer/gunner cockpit & animated twin-Lewis Scarff ring (`gunner_1`, `gun_ring_1`, `gun_pivot_1`).
  const gunnerZ = 1.06;
  const gunnerTop = fuselageTopAt(gunnerZ);
  const obsHole = new Mesh(new CircleGeometry(0.35, 14), mat(0x151310));
  obsHole.rotation.x = -Math.PI / 2;
  add(exterior, obsHole, 0, gunnerTop + 0.004, gunnerZ);
  const rearTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, gunnerTop + 0.014, gunnerZ),
    facing: 'rear',
    label: 'Rear Gunner',
    yawHalfArc: 135,
    pitchMin: -20,
    pitchMax: 80,
    ringRadius: 0.38,
    twin: true,
    jacket: 0x463626,
    steel,
  });
  exterior.add(rearTurret.visual);
  root.add(rearTurret.anchor);

  // --- Forward synchronised .303 Vickers MG mounted on the port-upper engine flank ---
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 1.12, 7).rotateX(Math.PI / 2), steel), -0.28, 0.66, -1.68);
  add(exterior, new Mesh(new BoxGeometry(0.09, 0.11, 0.28), steel), -0.28, 0.67, -1.02);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(-0.28, 0.66, -2.28);
  exterior.add(muzzle);

  // --- Iconic tall rectangular slatted honeycomb nose radiator, Renault V12 exhausts & 2-blade prop ---
  // Rectangular radiator frame protruding slightly at nose front (z = -2.62 .. -2.70).
  add(exterior, new Mesh(new BoxGeometry(0.84, 1.02, 0.10), radMetal), 0, 0.10, -2.64);
  // Dark honeycomb radiator core recessed on front face.
  add(exterior, new Mesh(new BoxGeometry(0.72, 0.88, 0.02), mat(0x1e201e, { metalness: 0.32, roughness: 0.68 })), 0, 0.10, -2.692);
  // Horizontal shutter slats & vertical centre divider bar across the big square radiator.
  const slatMat = mat(0x3a3d3c, { metalness: 0.42, roughness: 0.48 });
  for (let i = -4; i <= 4; i++) {
    add(exterior, new Mesh(new BoxGeometry(0.72, 0.032, 0.022), slatMat), 0, 0.10 + i * 0.095, -2.70);
  }
  add(exterior, new Mesh(new BoxGeometry(0.04, 0.90, 0.026), radMetal), 0, 0.10, -2.702);
  // Top radiator header tank & brass cap.
  add(exterior, new Mesh(new BoxGeometry(0.66, 0.07, 0.16), dural), 0, 0.64, -2.60);
  add(exterior, new Mesh(new CylinderGeometry(0.035, 0.035, 0.06, 8), mat(0x9a7b42, { metalness: 0.6, roughness: 0.35 })), 0, 0.695, -2.60);

  // Dual side exhaust manifolds + long collector pipes along both flat metal flanks of the V12 nose.
  const exhMat = mat(0x3a332d, { metalness: 0.5 });
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    // 6-branch V12 exhaust manifold bank + collector pipe running past the cockpits.
    exterior.add(bar(new Vector3(s * 0.51, 0.36, -2.42), new Vector3(s * 0.51, 0.28, 0.85), 0.042, exhMat, 6));
    for (let k = 0; k < 5; k++) {
      const sz = -2.35 + k * 0.22;
      exterior.add(bar(new Vector3(s * 0.45, 0.44, sz), new Vector3(s * 0.51, 0.35, sz + 0.06), 0.022, exhMat, 5));
    }
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.set(s * 0.51, 0.28, 0.88);
    exterior.add(exhaust);
  }

  // Heavy 2-blade tractor propeller (Renault 12Fe spins anticlockwise, hub front at z = -2.84).
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.76);
  propeller.userData.spin = -1;
  add(propeller, new Mesh(new CylinderGeometry(0.095, 0.125, 0.16, 10).rotateX(Math.PI / 2), steel), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.20, 1.32, 0.052), wood);
    blade.position.y = sign * 0.72;
    blade.rotation.y = 0.25 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.42, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Massive 14.36 m two-bay swept-tip upper wing (±7.18 m) with big horn-balanced ailerons ---
  const upperOutline: [number, number][] = [
    [-HALF_SPAN + 0.48, 0.96], [HALF_SPAN - 0.48, 0.96],
    [HALF_SPAN, 0.48], [HALF_SPAN - 0.12, -0.36],
    [HALF_SPAN - 2.85, -0.36], [HALF_SPAN - 2.85, -0.94],
    [0.58, -0.94], [0.38, -0.52], [-0.38, -0.52], [-0.58, -0.94],
    [-HALF_SPAN + 2.85, -0.94], [-HALF_SPAN + 2.85, -0.36],
    [-HALF_SPAN + 0.12, -0.36], [-HALF_SPAN, 0.48],
  ];
  const upper = new Group();
  upper.position.set(0, UPPER_Y, 0);
  wingPanel(upper, upperOutline, WING_T, cream, under);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.66, 0.54, s * (HALF_SPAN - 1.48), 0, 0.36, cream, under, 0.056));
    const r = cocarde(0.76);
    r.rotation.x = -Math.PI / 2;
    add(upper, r, s * (HALF_SPAN - 1.40), WING_T / 2 + 0.005, -0.06);
  }
  exterior.add(upper);

  // --- Lower wing: two halves with gentle dihedral + iconic under-wing Michelin racks (8×25 kg bombs) ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT_X, LOWER_Y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_OUTER_LEN;
    const outline: [number, number][] = [
      [0, 0.62], [s * (L - 0.44), 0.62], [s * L, 0.18], [s * (L - 0.10), -1.16], [0, -1.16],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, cream, under);
    const u = cocarde(0.72);
    u.rotation.x = Math.PI / 2;
    add(half, u, s * (L - 1.35), UNDER_Y, 0.24);

    // Prominent Michelin under-wing bomb rack beam + 4×25 kg bombs per side (8×25 kg total!).
    const rackStart = 0.85;
    const rackEnd = 2.08;
    const rackMid = (rackStart + rackEnd) / 2;
    add(half, new Mesh(new BoxGeometry(rackEnd - rackStart + 0.20, 0.055, 0.26), radMetal), s * rackMid, -0.07, 0.16);
    for (let k = 0; k < 4; k++) {
      const bx = rackStart + k * 0.41;
      const bomb = new Group();
      bomb.position.set(s * bx, -0.17, 0.16);
      add(bomb, new Mesh(new BoxGeometry(0.05, 0.08, 0.22), steel), 0, 0.06, 0);
      add(bomb, new Mesh(new CylinderGeometry(0.068, 0.068, 0.56, 8).rotateX(Math.PI / 2), bombMat), 0, -0.02, 0);
      add(bomb, new Mesh(new CylinderGeometry(0.015, 0.068, 0.16, 8).rotateX(-Math.PI / 2), bombMat), 0, -0.02, -0.36);
      add(bomb, new Mesh(new CylinderGeometry(0.068, 0.022, 0.18, 8).rotateX(-Math.PI / 2), bombMat), 0, -0.02, 0.37);
      add(bomb, new Mesh(new BoxGeometry(0.14, 0.012, 0.12), steel), 0, -0.02, 0.42);
      add(bomb, new Mesh(new BoxGeometry(0.012, 0.14, 0.12), steel), 0, -0.02, 0.42);
      half.add(bomb);
    }
    exterior.add(half);
  }

  // --- Two-bay duralumin interplane struts, stout cabane struts & full bracing wires ---
  const lowerYAt = (x: number) => LOWER_Y + (Math.abs(x) - LOWER_ROOT_X) * Math.tan(DIHEDRAL) + WING_T / 2;
  const uy = UPPER_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    // Stout splayed cabane struts from upper fuselage to upper wing centre section.
    exterior.add(bar(new Vector3(s * 0.46, 0.58, -0.86), new Vector3(s * 0.58, uy, -0.68), 0.030, radMetal));
    exterior.add(bar(new Vector3(s * 0.46, 0.58, 0.30), new Vector3(s * 0.58, uy, 0.44), 0.030, radMetal));
    // Two-bay streamlined duralumin interplane struts at x = ±2.85 and x = ±5.40.
    for (const bx of [2.85, 5.40]) {
      const sx = s * bx;
      const ly = lowerYAt(sx);
      exterior.add(bar(new Vector3(sx, ly, -0.32), new Vector3(sx, uy, -0.68), 0.036, radMetal));
      exterior.add(bar(new Vector3(sx, ly, 0.80), new Vector3(sx, uy, 0.44), 0.036, radMetal));
    }
    for (const [x0, x1] of [[0.58, 2.85], [2.85, 5.40]]) {
      const y0 = x0 < 1 ? LOWER_Y + WING_T / 2 : lowerYAt(x0);
      const y1 = lowerYAt(x1);
      exterior.add(bar(new Vector3(s * x0, y0, -0.32), new Vector3(s * x1, uy, -0.68), 0.008, wire, 3));
      exterior.add(bar(new Vector3(s * x0, uy, -0.68), new Vector3(s * x1, y1, -0.32), 0.008, wire, 3));
      exterior.add(bar(new Vector3(s * x0, y0, 0.80), new Vector3(s * x1, uy, 0.44), 0.008, wire, 3));
      exterior.add(bar(new Vector3(s * x0, uy, 0.44), new Vector3(s * x1, y1, 0.80), 0.008, wire, 3));
    }
  }

  // --- Tail: wide squared Breguet tailplane, tall squared-off fin & tall rectangular tricolour rudder ---
  const tail = new Group();
  tail.position.set(0, 0.20, 0);
  const tailplane: [number, number][] = [
    [-0.28, -4.22], [0.28, -4.22], [1.96, -4.54], [2.04, -4.74],
    [2.04, -HINGE_Z], [-2.04, -HINGE_Z], [-2.04, -4.74], [-1.96, -4.54],
  ];
  tail.add(new Mesh(slab(tailplane, 0.054), cream));
  add(tail, new Mesh(slab(tailplane, 0.004), under), 0, -0.031, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.94, 0.58, s * 1.02, 0, HINGE_Z, cream, under, 0.044));
  exterior.add(tail);

  // Unmistakable tall squared-off Breguet 14 angular vertical fin + squared ventral fin!
  const fin: [number, number][] = [
    [-HINGE_Z, 0.20], [-4.10, 0.24], [-4.68, 1.24], [-HINGE_Z, 1.28],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.052), cream));
  const ventralFin: [number, number][] = [[-HINGE_Z, 0.02], [-4.48, -0.02], [-4.86, -0.22], [-HINGE_Z, -0.22]];
  exterior.add(new Mesh(sideSlab(ventralFin, 0.046), under));

  // Tall, squared-off rectangular French tricolour rudder (blue, white, red).
  const RUDDER_DEPTH = 0.72;
  const rudderOutline: [number, number][] = [
    [0, -0.20], [0.64, -0.18], [0.72, -0.04], [0.72, 1.24], [0.62, 1.38], [0, 1.36],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [FR_BLUE, WHITE, FR_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.046), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage cocardes on the deep flat-sided rear fuselage flanks (between z = 1.48 and 3.45).
  for (const s of [-1, 1]) {
    const r = cocarde(0.35);
    r.rotation.y = Math.atan2(s, 0.091);
    add(exterior, r, s * 0.342, 0.08, 2.85);
  }

  // --- Fixed undercarriage: matches spec gear.mainWheel [1.02, -1.72, -0.88] ---
  const AXLE = new Vector3(0, -1.32, -0.88);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.44, -0.46, -1.44), new Vector3(s * 0.86, AXLE.y, AXLE.z), 0.036, radMetal));
    exterior.add(bar(new Vector3(s * 0.44, -0.46, -0.26), new Vector3(s * 0.86, AXLE.y, AXLE.z), 0.036, radMetal));
    add(exterior, new Mesh(new CylinderGeometry(0.40, 0.40, 0.12, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 1.02, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.30, 0.30, 0.13, 14).rotateZ(Math.PI / 2), cream), s * 1.02, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-1.06, AXLE.y, AXLE.z), new Vector3(1.06, AXLE.y, AXLE.z), 0.036, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.62, 5.15].
  exterior.add(bar(new Vector3(0, -0.10, 4.62), new Vector3(0, -0.60, 5.15), 0.028, wood));
  exterior.add(bar(new Vector3(0, -0.18, 5.18), new Vector3(0, -0.42, 5.00), 0.018, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x463626));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.45, 0.34);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- All 8 hit zones (7 core zones + hit_gunner) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 1.02, 1.14, 1.38, 0, 0.10, -2.02);
  hit('pilot', 0.58, 0.88, 0.68, 0, 0.54, pilotZ);
  hit('gunner', 0.64, 0.94, 0.78, 0, 0.58, gunnerZ);
  hit('fuel', 0.84, 0.64, 0.78, 0, 0.06, -0.82);
  add(root, stackedWingHit('hit_wing_L', 2, 6.72, 2.15, 2.05, hitMat), -3.82, 0.40, -0.06);
  add(root, stackedWingHit('hit_wing_R', 2, 6.72, 2.15, 2.05, hitMat), 3.82, 0.40, -0.06);
  hit('tail', 4.10, 1.72, 1.70, 0, 0.52, 5.25);
  hit('fuselage', 1.00, 1.14, 6.50, 0, 0.08, 1.60);

  root.add(exterior, cockpit, eye);
  return root;
}

/**
 * Flat-sided rectangular Breguet 14 cross-section (8 points, anticlockwise seen from +Z),
 * matching `undersideEdge` (edges 0, 6, 7 face down).
 */
function boxStation(z: number, hw: number, bottom: number, top: number): LoftStation {
  const h = top - bottom;
  return {
    z,
    points: [
      [0.90 * hw, bottom],
      [hw, bottom + 0.08 * h],
      [hw, top - 0.10 * h],
      [0.80 * hw, top],
      [-0.80 * hw, top],
      [-hw, top - 0.10 * h],
      [-hw, bottom + 0.08 * h],
      [-0.90 * hw, bottom],
    ],
  };
}

/** Upper decking height at z along the boxy Breguet fuselage. */
function fuselageTopAt(z: number): number {
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  if (z <= -0.48) return lerp(0.64, 0.62, (z + 1.58) / 1.10);
  if (z <= 1.48) return lerp(0.62, 0.58, (z + 0.48) / 1.96);
  return lerp(0.58, 0.40, (z - 1.48) / 1.97);
}

/** French cocarde: red outside, white, blue centre. Faces +Z. */
function cocarde(radius: number): Group {
  return roundel([
    [radius, FR_RED],
    [radius * 0.66, WHITE],
    [radius * 0.33, FR_BLUE],
  ]);
}
