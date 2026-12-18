import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab } from './parts';
import { balkenkreuz, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';
import { buildCanopy, buildProp3Blade, buildRetractableGear, buildWW2Cockpit } from './ww2Parts';

/**
 * Low-poly Messerschmitt Bf 109 E-3 "Emil" (1939), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: wingspan 9.87 m (±4.935 m), length 8.64 m.
 * Compact slender inverted-V nose with chin oil cooler scoop, Battle of Britain
 * yellow nose & rudder, RLM 71 / RLM 02 splinter upper over RLM 65 light blue,
 * squared-off wingtips with twin under-wing radiators, angular flat-pane canopy,
 * and signature diagonal tailplane bracing struts.
 */

const RLM_71 = 0x444e3a; // dark green upper
const RLM_02 = 0x6b7064; // grey-green splinter upper
const RLM_65 = 0x8eb0c2; // light blue underside & fuselage sides
const YELLOW = 0xd4a428; // Battle of Britain nose cowling & rudder
const STEEL = 0x26282a;

const EYE = new Vector3(0, 0.84, 0.08);
const WING_Y = -0.32;
const WING_T = 0.20;
const DIHEDRAL = (6 * Math.PI) / 180;
const NOSE_Y = 0.04;

export function createBf109E(): Group {
  const root = new Group();
  root.name = 'bf109-e';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const rlm71 = mat(RLM_71, { roughness: 0.76, metalness: 0.1 });
  const rlm02 = mat(RLM_02, { roughness: 0.76, metalness: 0.1 });
  const rlm65 = mat(RLM_65, { roughness: 0.74, metalness: 0.1 });
  const yellow = mat(YELLOW, { roughness: 0.65, metalness: 0.1 });
  const steel = mat(STEEL, { roughness: 0.5, metalness: 0.48 });
  const interior = 0x464b4e; // RLM 02/66 dark cockpit slate

  // --- Slender DB 601 inverted-V nose & slab-sided fuselage ---
  const fuselage: LoftStation[] = [
    station(-2.95, 0.30, -0.26, 0.32),
    station(-1.95, 0.40, -0.40, 0.46),
    station(-0.95, 0.43, -0.44, 0.50),
    station(0.55, 0.42, -0.44, 0.50),
    station(2.15, 0.29, -0.26, 0.38),
    station(3.85, 0.14, -0.09, 0.24),
    station(4.36, 0.05, -0.02, 0.16),
  ];
  const fuselageGeo = loft(fuselage, (seg, edge) => {
    if (seg === 0) return YELLOW;
    if (undersideEdge(edge)) return RLM_65;
    if (edge === 1 || edge === 5) return RLM_65;
    return seg % 2 === 0 ? RLM_71 : RLM_02;
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true, roughness: 0.76, metalness: 0.1 })));

  // Iconic square lower chin oil-cooler scoop under the yellow nose.
  add(exterior, new Mesh(new BoxGeometry(0.32, 0.22, 0.72), yellow), 0, -0.45, -2.28);
  add(exterior, new Mesh(new BoxGeometry(0.24, 0.15, 0.06), steel), 0, -0.45, -2.65);

  // Small radio mast behind angular canopy.
  exterior.add(bar(new Vector3(0, 0.48, 0.90), new Vector3(0, 1.02, 0.96), 0.015, rlm71, 5));

  // --- 3-blade prop with yellow/black spinner (hub z = -3.12, tip z = -3.75) ---
  exterior.add(
    buildProp3Blade({
      position: [0, NOSE_Y, -3.12],
      radius: 1.46,
      spinnerRadius: 0.26,
      spinnerLength: 0.68,
      spinnerColor: YELLOW,
      spinnerBandColor: 0x1c1e20,
      bladeColor: 0x1e2022,
      tipColor: 0xf0e4d0,
      bladeWidth: 0.21,
    }),
  );

  // Low-mounted DB 601 exhaust stubs.
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.10, 0.09, 1.04), steel), s * 0.41, -0.05, -2.02);
    const ex = named(new Object3D(), `exhaust_${i}`);
    ex.position.set(s * 0.47, -0.05, -1.96);
    exterior.add(ex);
  }

  // Twin synchronised 7.92 mm MG 17 cowl guns.
  for (const [i, x] of [[1, -0.14], [2, 0.14]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.024, 0.024, 0.60, 6).rotateX(Math.PI / 2), steel), x, 0.50, -2.25);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.50, -2.56);
    exterior.add(muzzle);
  }

  // --- Straight-tapered low wing with squared-off wingtips: 9.87 m span (±4.935 m) ---
  const centre = new Group();
  centre.position.y = WING_Y;
  wingPanel(centre, [[-0.42, 0.96], [0.42, 0.96], [0.42, -1.04], [-0.42, -1.04]], WING_T, rlm71, rlm65);
  exterior.add(centre);

  const L = 4.54; // 0.42 + 4.54 * cos(6°) = 4.935 m
  for (const s of [-1, 1] as const) {
    const panel = new Group();
    panel.position.set(s * 0.42, WING_Y, 0);
    panel.rotation.z = s * DIHEDRAL;

    const outline: [number, number][] = [
      [0, 0.96],
      [s * L, 0.42],
      [s * L, -0.58],
      [0, -1.04],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T * 0.85, rlm71, rlm65);

    // Sharp Luftwaffe splinter camouflage panel in RLM 02.
    const splinter: [number, number][] = [
      [s * 0.55, 0.88],
      [s * 2.85, 0.60],
      [s * 2.35, -0.70],
      [s * 0.25, -0.94],
    ];
    if (s < 0) splinter.reverse();
    add(panel, new Mesh(slab(splinter, 0.004), rlm02), 0, WING_T * 0.425 + 0.002, 0);

    // Under-wing twin rectangular coolant radiators (iconic Bf 109 E feature).
    add(panel, new Mesh(new BoxGeometry(0.72, 0.20, 0.86), rlm65), s * 1.48, -0.18, 0.14);
    add(panel, new Mesh(new BoxGeometry(0.66, 0.14, 0.05), steel), s * 1.48, -0.18, -0.30);

    // Flaps and ailerons (strictly behind hinge lines).
    panel.add(flap(`flap_${s < 0 ? 'L' : 'R'}`, 1.72, 0.28, s * 1.05, 0.0, 0.72, rlm02, rlm65, 0.05));
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.02, 0.26, s * 3.15, 0.0, 0.56, rlm71, rlm65, 0.048));

    // Protruding wing-mounted 20 mm MG FF cannon barrels.
    const cannonX = s * 1.53; // world x ≈ ±1.95
    add(panel, new Mesh(new CylinderGeometry(0.032, 0.036, 0.92, 6).rotateX(Math.PI / 2), steel), cannonX, 0.0, -1.32);
    const cannonMuzzle = named(new Object3D(), `muzzle_cannon_${s < 0 ? 1 : 2}`);
    cannonMuzzle.position.set(cannonX, 0.0, -1.80);
    panel.add(cannonMuzzle);

    // Upper & lower Balkenkreuz crosses.
    const topC = balkenkreuz(0.95);
    topC.rotation.x = -Math.PI / 2;
    add(panel, topC, s * 3.05, WING_T * 0.425 + 0.008, -0.02);
    const botC = balkenkreuz(0.92);
    botC.rotation.x = Math.PI / 2;
    add(panel, botC, s * 3.05, -WING_T * 0.425 - 0.008, -0.02);

    exterior.add(panel);
  }

  // --- High-mounted braced tailplane (signature Emil struts!) & yellow rudder ---
  const tailY = 0.42;
  const tail = new Group();
  tail.position.set(0, tailY, 0);
  const tailOutline: [number, number][] = [
    [-1.50, -3.98],
    [1.50, -3.98],
    [1.50, -4.34],
    [-1.50, -4.34],
  ];
  wingPanel(tail, tailOutline, 0.07, rlm71, rlm65);
  for (const s of [-1, 1] as const) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.40, 0.34, s * 0.76, 0, 4.34, rlm02, rlm65, 0.045));
  }
  exterior.add(tail);

  // Signature diagonal Bf 109 E tailplane bracing struts.
  for (const s of [-1, 1] as const) {
    exterior.add(bar(new Vector3(s * 0.12, -0.02, 3.92), new Vector3(s * 0.88, tailY - 0.02, 4.06), 0.020, rlm65, 5));
  }

  const finPts: [number, number][] = [
    [-3.48, 0.12],
    [-3.95, 1.38],
    [-4.36, 1.38],
    [-4.36, 0.02],
  ];
  exterior.add(new Mesh(sideSlab(finPts, 0.08), rlm71));
  // Yellow balanced rudder (TE z = 4.89 -> length 8.64 m).
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.02, 4.36);
  const rudderPts: [number, number][] = [
    [0, -0.02],
    [-0.53, 0.04],
    [-0.52, 1.15],
    [-0.22, 1.38],
    [0, 1.36],
  ];
  rudder.add(new Mesh(sideSlab(rudderPts, 0.06), yellow));
  exterior.add(rudder);

  // Fuselage Balkenkreuz crosses.
  for (const s of [-1, 1] as const) {
    const c = balkenkreuz(0.56);
    c.rotation.y = (s * Math.PI) / 2;
    add(exterior, c, s * 0.32, 0.07, 1.85);
  }

  // --- Narrow-track outward-splaying retractable landing gear (matches spec gear) ---
  exterior.add(
    buildRetractableGear({
      mainWheel: [1.02, -1.66, -0.88],
      mainRoot: [0.46, -0.28, -0.84],
      wheelRadius: 0.30,
      wheelWidth: 0.15,
      tail: [0, -0.55, 4.48],
      tailRoot: [0, -0.02, 4.10],
      tailWheelRadius: 0.10,
      doorColor: RLM_65,
      strutColor: 0x3b3e42,
      hubColor: 0x222426,
    }),
  );

  // --- Angular flat-pane framed greenhouse canopy ---
  exterior.add(
    buildCanopy({
      position: [0, 0.48, 0.05],
      size: [0.35, 0.45, 0.96],
      frameColor: RLM_71,
      glassColor: 0xa2c8da,
      opacity: 0.42,
      style: 'angular',
      hoops: 3,
    }),
  );

  // --- Pilot, enclosed cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x3c4044));
  buildWW2Cockpit(cockpit, EYE, interior, RLM_71, 0.37);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.96, 1.08, 2.05, 0, 0.02, -2.10);
  hit('pilot', 0.62, 0.85, 0.90, 0, 0.55, 0.08);
  hit('fuel', 0.85, 0.65, 1.00, 0, 0.0, -0.75);
  hit('wing_L', 4.6, 0.55, 1.9, -2.7, -0.18, -0.1);
  hit('wing_R', 4.6, 0.55, 1.9, 2.7, -0.18, -0.1);
  hit('tail', 3.1, 1.65, 1.4, 0, 0.55, 4.30);
  hit('fuselage', 0.88, 0.96, 4.8, 0, 0.04, 1.65);

  root.add(exterior, cockpit, eye);
  return root;
}
