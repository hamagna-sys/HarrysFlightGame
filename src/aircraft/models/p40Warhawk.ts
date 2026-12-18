import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Shape, ShapeGeometry, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab } from './parts';
import { buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';
import { buildCanopy, buildProp3Blade, buildRetractableGear, buildWW2Cockpit, usaafStar } from './ww2Parts';

/**
 * Low-poly Curtiss P-40E Warhawk (1941), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: wingspan 11.38 m (±5.69 m), length 9.66 m.
 * Deep iconic chin radiator scoop with shark-mouth markings behind a red spinner,
 * carburettor scoop atop the nose, tapered low wing with wheel-well blisters and
 * 6° dihedral, scalloped rear quarter-windows, tall curved fin & rudder,
 * USAAF Olive Drab upper over Neutral Grey underside, and 6× .50 cal wing MGs.
 */

const OLIVE_DRAB = 0x4b5338;
const NEUTRAL_GREY = 0x8e969c;
const RED = 0xb82226; // spinner, shark mouth, star centre dot
const STAR_BLUE = 0x1b3466;
const TOOTH_WHITE = 0xf2f0ea;
const STEEL = 0x26282a;

const EYE = new Vector3(0, 0.88, 0.28);
const WING_Y = -0.34;
const WING_T = 0.23;
const DIHEDRAL = (6 * Math.PI) / 180;
const NOSE_Y = 0.08;

export function createP40Warhawk(): Group {
  const root = new Group();
  root.name = 'p40-warhawk';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const olive = mat(OLIVE_DRAB, { roughness: 0.78, metalness: 0.1 });
  const grey = mat(NEUTRAL_GREY, { roughness: 0.76, metalness: 0.1 });
  const red = mat(RED, { roughness: 0.62, metalness: 0.08 });
  const blue = mat(STAR_BLUE, { roughness: 0.68, metalness: 0.08 });
  const white = mat(TOOTH_WHITE, { roughness: 0.7, metalness: 0.05 });
  const steel = mat(STEEL, { roughness: 0.5, metalness: 0.45 });
  const interior = 0x4f5a3f; // Curtiss zinc-chromate cockpit green

  // --- Deep robust fuselage tapering to tall curved tail ---
  const fuselage: LoftStation[] = [
    station(-3.32, 0.36, -0.44, 0.42),
    station(-2.25, 0.46, -0.58, 0.52),
    station(-1.05, 0.49, -0.52, 0.56),
    station(0.65, 0.47, -0.46, 0.56),
    station(2.45, 0.33, -0.28, 0.44),
    station(4.25, 0.15, -0.10, 0.26),
    station(4.86, 0.05, -0.02, 0.18),
  ];
  const fuselageGeo = loft(fuselage, (_seg, edge) => (undersideEdge(edge) ? NEUTRAL_GREY : OLIVE_DRAB));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true, roughness: 0.78, metalness: 0.1 })));

  // Iconic deep chin radiator scoop directly behind the spinner.
  add(exterior, new Mesh(new BoxGeometry(0.62, 0.44, 1.38), olive), 0, -0.46, -2.62);
  add(exterior, new Mesh(new BoxGeometry(0.50, 0.30, 0.08), steel), 0, -0.46, -3.32);

  // Subtle shark-mouth jaw accent on both sides of the chin scoop.
  const toothShape = new Shape();
  toothShape.moveTo(0, 0);
  toothShape.lineTo(0.11, 0);
  toothShape.lineTo(0.055, -0.11);
  toothShape.closePath();
  const toothGeo = new ShapeGeometry(toothShape);
  for (const s of [-1, 1] as const) {
    const jaw = new Mesh(new PlaneGeometry(0.92, 0.22), red);
    jaw.rotation.y = (s * Math.PI) / 2;
    add(exterior, jaw, s * 0.315, -0.44, -2.84);
    for (let t = 0; t < 4; t++) {
      const tooth = new Mesh(toothGeo, white);
      tooth.rotation.y = (s * Math.PI) / 2;
      add(exterior, tooth, s * 0.319, -0.34, -3.22 + t * 0.20);
    }
  }

  // Distinct carburettor intake scoop atop the Allison nose.
  add(exterior, new Mesh(new BoxGeometry(0.24, 0.14, 0.85), olive), 0, 0.54, -2.35);
  add(exterior, new Mesh(new BoxGeometry(0.18, 0.09, 0.06), steel), 0, 0.54, -2.78);

  // Scalloped rear quarter-windows behind canopy (signature P-40 look).
  for (const s of [-1, 1] as const) {
    const win = new Mesh(new PlaneGeometry(0.68, 0.26), mat(0x98bdd0, { roughness: 0.15, metalness: 0.5, transparent: true, opacity: 0.55 }));
    win.rotation.y = (s * Math.PI) / 2;
    add(exterior, win, s * 0.43, 0.44, 1.12);
  }

  // Dorsal radio antenna mast.
  exterior.add(bar(new Vector3(0, 0.50, 1.25), new Vector3(0, 1.10, 1.32), 0.016, olive, 5));

  // --- 3-blade prop with bold red spinner (hub z = -3.48, tip z = -4.20) ---
  exterior.add(
    buildProp3Blade({
      position: [0, NOSE_Y, -3.48],
      radius: 1.54,
      spinnerRadius: 0.30,
      spinnerLength: 0.78,
      spinnerColor: RED,
      bladeColor: 0x1e2022,
      tipColor: 0xd8a820,
      bladeWidth: 0.21,
    }),
  );

  // Allison V-1710 exhaust stacks on both nose flanks.
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.11, 0.11, 1.18), steel), s * 0.47, 0.12, -2.28);
    const ex = named(new Object3D(), `exhaust_${i}`);
    ex.position.set(s * 0.54, 0.12, -2.22);
    exterior.add(ex);
  }

  // --- Rugged tapered low wing with wheel-well blisters: 11.38 m span (±5.69 m) ---
  const centre = new Group();
  centre.position.y = WING_Y;
  wingPanel(centre, [[-0.48, 1.10], [0.48, 1.10], [0.48, -1.22], [-0.48, -1.22]], WING_T, olive, grey);
  exterior.add(centre);

  const L = 5.24; // 0.48 + 5.24 * cos(6°) = 5.691 m
  for (const s of [-1, 1] as const) {
    const panel = new Group();
    panel.position.set(s * 0.48, WING_Y, 0);
    panel.rotation.z = s * DIHEDRAL;

    const outline: [number, number][] = [
      [0, 1.10],
      [s * (L - 0.35), 0.44],
      [s * L, 0.22],
      [s * L, -0.26],
      [s * (L - 0.35), -0.46],
      [0, -1.22],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T * 0.86, olive, grey);

    // Signature under-wing landing-gear wheel-well fairing blisters.
    const blister = new CylinderGeometry(0.32, 0.36, 0.18, 12);
    add(panel, new Mesh(blister, grey), s * 0.80, -0.14, 0.18);

    // Flaps and ailerons (strictly aft of hinge lines).
    panel.add(flap(`flap_${s < 0 ? 'L' : 'R'}`, 2.05, 0.30, s * 1.15, 0.0, 0.86, olive, grey, 0.055));
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.22, 0.28, s * 3.50, 0.0, 0.62, olive, grey, 0.05));

    // Upper & lower early-war USAAF star roundels.
    const topS = usaafStar(0.62);
    topS.rotation.x = -Math.PI / 2;
    add(panel, topS, s * 3.35, WING_T * 0.43 + 0.008, -0.08);
    const botS = usaafStar(0.60);
    botS.rotation.x = Math.PI / 2;
    add(panel, botS, s * 3.35, -WING_T * 0.43 - 0.008, -0.08);

    exterior.add(panel);
  }

  // Six .50 cal M2 Browning wing barrels (3 per wing, exact world muzzles).
  let gunIdx = 1;
  for (const s of [-1, 1] as const) {
    for (const wx of [1.82, 2.22, 2.62]) {
      const gx = s * wx;
      const gy = WING_Y + Math.sin(DIHEDRAL) * (wx - 0.48);
      const gz = -1.18 + (wx - 1.82) * 0.12;
      add(exterior, new Mesh(new CylinderGeometry(0.022, 0.022, 0.46, 5).rotateX(Math.PI / 2), steel), gx, gy, gz + 0.16);
      const muzzle = named(new Object3D(), `muzzle_mg_${gunIdx++}`);
      muzzle.position.set(gx, gy, gz - 0.08);
      exterior.add(muzzle);
    }
  }

  // --- Tailplane & tall curved fin/rudder (TE z = 5.46 -> length 9.66 m) ---
  const tail = new Group();
  tail.position.set(0, 0.12, 0);
  const tailOutline: [number, number][] = [
    [-1.82, -4.40],
    [-0.95, -4.08],
    [0.95, -4.08],
    [1.82, -4.40],
    [1.82, -4.74],
    [-1.82, -4.74],
  ];
  wingPanel(tail, tailOutline, 0.08, olive, grey);
  for (const s of [-1, 1] as const) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.65, 0.38, s * 0.88, 0, 4.74, olive, grey, 0.05));
  }
  exterior.add(tail);

  const finPts: [number, number][] = [
    [-3.72, 0.14],
    [-4.38, 1.56],
    [-4.72, 1.66],
    [-4.86, 1.58],
    [-4.86, 0.02],
  ];
  exterior.add(new Mesh(sideSlab(finPts, 0.09), olive));
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.02, 4.86);
  const rudderPts: [number, number][] = [
    [0, -0.02],
    [-0.50, 0.12],
    [-0.60, 0.72],
    [-0.50, 1.38],
    [-0.20, 1.64],
    [0, 1.56],
  ];
  rudder.add(new Mesh(sideSlab(rudderPts, 0.065), olive));
  exterior.add(rudder);

  // Fuselage USAAF stars.
  for (const s of [-1, 1] as const) {
    const st = usaafStar(0.38);
    st.rotation.y = (s * Math.PI) / 2;
    add(exterior, st, s * 0.36, 0.10, 2.02);
  }
  // Keep reference to blue material active on exterior so livery swaps apply consistently (already inside usaafStar).
  void blue;

  // --- Rugged retractable landing gear (matches spec gear) ---
  exterior.add(
    buildRetractableGear({
      mainWheel: [1.28, -1.74, -0.95],
      mainRoot: [1.28, -0.26, -0.90],
      wheelRadius: 0.34,
      wheelWidth: 0.18,
      tail: [0, -0.56, 5.15],
      tailRoot: [0, -0.02, 4.65],
      tailWheelRadius: 0.12,
      doorColor: NEUTRAL_GREY,
      strutColor: 0x5c6268,
      hubColor: 0x42474c,
    }),
  );

  // --- Framed canopy ---
  exterior.add(
    buildCanopy({
      position: [0, 0.50, 0.24],
      size: [0.40, 0.48, 1.06],
      frameColor: OLIVE_DRAB,
      glassColor: 0xa2c8da,
      opacity: 0.42,
      style: 'bubble',
      hoops: 3,
    }),
  );

  // --- Pilot, enclosed cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4c3a28));
  buildWW2Cockpit(cockpit, EYE, interior, OLIVE_DRAB, 0.41);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 1.04, 1.24, 2.35, 0, -0.02, -2.35);
  hit('pilot', 0.68, 0.88, 0.96, 0, 0.58, 0.24);
  hit('fuel', 0.94, 0.72, 1.15, 0, 0.0, -0.82);
  hit('wing_L', 5.3, 0.58, 2.2, -3.1, -0.18, -0.1);
  hit('wing_R', 5.3, 0.58, 2.2, 3.1, -0.18, -0.1);
  hit('tail', 3.7, 1.85, 1.6, 0, 0.62, 4.70);
  hit('fuselage', 0.96, 1.08, 5.2, 0, 0.04, 1.95);

  root.add(exterior, cockpit, eye);
  return root;
}
