import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  Vector3,
} from 'three';
import { add, mat, named } from './parts';
import { buildPilot } from './biplaneParts';
import {
  addNavLights,
  addRadioMastAndWire,
  type AirfoilStation,
  airfoilSurfaceY,
  buildAirfoilWing,
  buildControlSurface,
  buildExhaustRow,
  buildLoftMesh,
  buildProp3Blade,
  buildRetractableGear,
  buildTurtledeck,
  buildVerticalAirfoil,
  buildWingRootFillet,
  buildWW2Canopy,
  buildWW2Cockpit,
  usaafStar,
  ww2Station,
  ww2UndersideEdge,
} from './ww2Parts';

/**
 * Curtiss P-40E Warhawk (1941), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: wingspan 11.38 m (±5.69 m), length 9.66 m.
 * Deep sculpted chin radiator beard integral to the monocoque nose loft behind a bold
 * red ogive spinner, contoured Flying Tigers shark mouth with white teeth & fierce eye,
 * upper Allison carburettor scoop, 6-stub ejector exhausts, tapered NACA airfoil wing
 * with teardrop landing-gear blisters & short staggered 6× .50 cal barrels, visible
 * scalloped rear quarter-windows, tall curved airfoil fin & rudder, and zinc-chromate cockpit.
 */

const OLIVE_DRAB = 0x4b5338;
const NEUTRAL_GREY = 0x8e969c;
const RED = 0xb82226; // spinner, shark mouth, star centre dot
const STAR_BLUE = 0x1b3466;
const TOOTH_WHITE = 0xf2f0ea;
const STEEL = 0x26282a;

const EYE = new Vector3(0, 0.88, 0.28);
const WING_Y = -0.34;
const DIHEDRAL = (6 * Math.PI) / 180;
const NOSE_Y = 0.08;
const CAMBER = 0.023;

/** Build one contoured Flying Tigers shark-mouth decal group facing +Z (caller rotates to flanks). */
function buildSharkMouth(side: 1 | -1): Group {
  const g = new Group();
  const redMat = mat(RED, { roughness: 0.58, metalness: 0.06, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const whiteMat = mat(TOOTH_WHITE, { roughness: 0.65, metalness: 0.04, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 });
  const darkMat = mat(0x141517, { roughness: 0.72, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 });
  const irisMat = mat(0xd8a820, { roughness: 0.5, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 });

  // Local +X points forward on starboard (rotated +PI/2); flip X for port (rotated -PI/2).
  const sx = side === 1 ? 1 : -1;

  // Curved open mouth shape sweeping back and tapering toward the wing root.
  const mouth = new Shape();
  mouth.moveTo(sx * 0.62, 0.14); // upper lip front near radiator lip
  mouth.quadraticCurveTo(sx * 0.12, 0.08, sx * -0.58, 0.13); // upper jaw arching aft
  mouth.quadraticCurveTo(sx * -0.15, -0.18, sx * 0.58, -0.18); // lower jaw curving forward
  mouth.closePath();
  g.add(new Mesh(new ShapeGeometry(mouth), redMat));

  // Upper & lower tooth rows inside the curved mouth.
  const upperTooth = (cx: number, topY: number, w: number, h: number) => {
    const s = new Shape();
    s.moveTo(cx - w * 0.5, topY);
    s.lineTo(cx + w * 0.5, topY);
    s.lineTo(cx, topY - h);
    s.closePath();
    return new Mesh(new ShapeGeometry(s), whiteMat);
  };
  const lowerTooth = (cx: number, botY: number, w: number, h: number) => {
    const s = new Shape();
    s.moveTo(cx - w * 0.5, botY);
    s.lineTo(cx + w * 0.5, botY);
    s.lineTo(cx, botY + h);
    s.closePath();
    return new Mesh(new ShapeGeometry(s), whiteMat);
  };
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const x = sx * (0.48 - t * 0.88);
    const scale = 1 - t * 0.35;
    g.add(upperTooth(x, 0.115, 0.12 * scale, 0.11 * scale));
    if (i < 5) g.add(lowerTooth(x - sx * 0.06, -0.155 + t * 0.03, 0.105 * scale, 0.085 * scale));
  }

  // Fierce shark eye sitting above and slightly aft of the mouth front corner.
  const eyeX = sx * 0.30;
  const eyeY = 0.32;
  const sclera = new Mesh(new CircleGeometry(0.085, 14), whiteMat);
  sclera.scale.set(1.25, 0.72, 1);
  add(g, sclera, eyeX, eyeY, 0.002);
  add(g, new Mesh(new CircleGeometry(0.044, 12), irisMat), eyeX + sx * 0.02, eyeY, 0.003);
  add(g, new Mesh(new CircleGeometry(0.024, 10), darkMat), eyeX + sx * 0.025, eyeY, 0.004);

  return g;
}

export function createP40Warhawk(): Group {
  const root = new Group();
  root.name = 'p40-warhawk';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const olive = mat(OLIVE_DRAB, { roughness: 0.78, metalness: 0.1 });
  const steel = mat(STEEL, { roughness: 0.48, metalness: 0.52 });
  const interior = 0x4f5a3f; // Curtiss zinc-chromate cockpit green

  // --- Deep sculpted P-40E monocoque fuselage (integral chin radiator beard!) ---
  const fuselage = [
    ww2Station(-3.40, 0.31, -0.22, 0.37, { chinDrop: 0.42, chinWidth: 1.32, topFullness: 0.96, bottomFullness: 1.15 }),
    ww2Station(-2.90, 0.40, -0.34, 0.45, { chinDrop: 0.40, chinWidth: 1.24, topFullness: 0.98, bottomFullness: 1.12 }),
    ww2Station(-2.25, 0.46, -0.44, 0.51, { chinDrop: 0.24, chinWidth: 1.12, topFullness: 1.0, bottomFullness: 1.08 }),
    ww2Station(-1.55, 0.49, -0.48, 0.54, { chinDrop: 0.08, chinWidth: 1.05 }),
    ww2Station(-0.90, 0.49, -0.49, 0.55),
    ww2Station(-0.38, 0.48, -0.48, 0.48), // dipped for unobstructed cockpit opening
    ww2Station(0.68, 0.46, -0.45, 0.50),
    ww2Station(1.65, 0.39, -0.37, 0.48),
    ww2Station(2.65, 0.31, -0.26, 0.41),
    ww2Station(3.75, 0.20, -0.15, 0.31),
    ww2Station(4.50, 0.11, -0.07, 0.22),
    ww2Station(4.86, 0.05, -0.02, 0.16),
  ];
  exterior.add(
    buildLoftMesh(
      fuselage,
      (_seg, edge) => (ww2UndersideEdge(edge) ? NEUTRAL_GREY : OLIVE_DRAB),
      { roughness: 0.78, metalness: 0.1 },
    ),
  );

  // Dark recessed chin radiator core & splitter louver nested cleanly in the beard nose.
  add(exterior, new Mesh(new BoxGeometry(0.42, 0.34, 0.06), mat(0x141618, { roughness: 0.9 })), 0, -0.40, -3.40);
  add(exterior, new Mesh(new BoxGeometry(0.45, 0.026, 0.08), olive), 0, -0.38, -3.41);
  // Subtle lower cooling exit lip flap under chin radiator.
  const exitFlap = new Mesh(new BoxGeometry(0.36, 0.08, 0.20), mat(NEUTRAL_GREY));
  exitFlap.rotation.x = 0.26;
  add(exterior, exitFlap, 0, -0.57, -1.96);

  // Contoured Flying Tigers shark mouth & eye mounted cleanly on the chin cheeks.
  for (const s of [-1, 1] as const) {
    const sm = buildSharkMouth(s);
    sm.rotation.y = (s * Math.PI) / 2;
    sm.rotation.z = 0.02;
    add(exterior, sm, s * 0.41, -0.25, -2.76);
  }

  // Sculpted tapered carburettor intake scoop atop the Allison nose.
  const carbScoop = buildLoftMesh(
    [
      ww2Station(-2.90, 0.10, 0.40, 0.56, { topFullness: 1.15, bottomFullness: 1.2 }),
      ww2Station(-2.40, 0.12, 0.43, 0.60, { topFullness: 1.1, bottomFullness: 1.2 }),
      ww2Station(-1.72, 0.10, 0.48, 0.56, { topFullness: 1.15, bottomFullness: 1.2 }),
    ],
    () => OLIVE_DRAB,
    { roughness: 0.76, metalness: 0.1 },
  );
  exterior.add(carbScoop);
  add(exterior, new Mesh(new BoxGeometry(0.16, 0.09, 0.04), mat(0x141618)), 0, 0.50, -2.91);

  // Six individual angled Allison V-1710 ejector exhaust stacks per nose flank.
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    buildExhaustRow(exterior, i, s, s * 0.46, 0.14, -2.82, -1.78, 6, 0x26282a);
  }

  // --- 3-blade prop with bold full ogive red spinner (hub z = -3.48) ---
  exterior.add(
    buildProp3Blade({
      position: [0, NOSE_Y, -3.48],
      radius: 1.54,
      spinnerRadius: 0.35,
      spinnerLength: 0.80,
      spinnerColor: RED,
      bladeColor: 0x1e2022,
      tipColor: 0xd8a820,
      bladeWidth: 0.21,
    }),
  );

  // --- Rugged tapered NACA airfoil low wing: 11.38 m span (±5.69 m), 6° dihedral ---
  const centre = new Group();
  centre.position.y = WING_Y;
  for (const s of [-1, 1] as const) {
    centre.add(
      buildAirfoilWing({
        stations: [
          { span: 0.0, leZ: -1.22, teZ: 0.80, thickness: 0.28, teThickness: 0.095 },
          { span: 0.48, leZ: -1.22, teZ: 0.80, thickness: 0.27, teThickness: 0.095 },
        ],
        side: s,
        camber: CAMBER,
        color: ({ isUpper }) => (isUpper ? OLIVE_DRAB : NEUTRAL_GREY),
      }),
    );
  }
  exterior.add(centre);

  const L = 5.24; // 0.48 + 5.24 * cos(6°) = 5.691 m
  const outerStations: AirfoilStation[] = [
    { span: 0.0, leZ: -1.22, teZ: 0.80, thickness: 0.26, teThickness: 0.095 },
    { span: 2.08, leZ: -0.94, teZ: 0.62, thickness: 0.195, teThickness: 0.072 },
    { span: 4.38, leZ: -0.60, teZ: 0.42, thickness: 0.115, teThickness: 0.048 },
    { span: 4.86, leZ: -0.44, teZ: 0.42, thickness: 0.088, teThickness: 0.016 },
    { span: 5.10, leZ: -0.32, teZ: 0.30, thickness: 0.062, teThickness: 0.014 },
    { span: L, leZ: -0.16, teZ: 0.12, thickness: 0.036, teThickness: 0.012 },
  ];

  const markSt: AirfoilStation = { span: 3.35, leZ: -0.76, teZ: 0.51, thickness: 0.155 };

  for (const s of [-1, 1] as const) {
    const panel = new Group();
    panel.position.set(s * 0.48, WING_Y, 0);
    panel.rotation.z = s * DIHEDRAL;

    panel.add(
      buildAirfoilWing({
        stations: outerStations,
        side: s,
        camber: CAMBER,
        color: ({ isUpper }) => (isUpper ? OLIVE_DRAB : NEUTRAL_GREY),
        roughness: 0.78,
        metalness: 0.1,
      }),
    );

    exterior.add(buildWingRootFillet(s, 0.40, 0.72, WING_Y + 0.04, -1.14, 0.98, OLIVE_DRAB));

    // Streamlined teardrop under-wing Curtiss landing-gear fairing pod.
    const blisterStations = [
      ww2Station(-0.34, 0.18, -0.14, 0.04, { topFullness: 1.2, bottomFullness: 1.0 }),
      ww2Station(-0.04, 0.33, -0.22, 0.06, { topFullness: 1.15, bottomFullness: 0.95 }),
      ww2Station(0.32, 0.28, -0.18, 0.06, { topFullness: 1.15, bottomFullness: 1.0 }),
      ww2Station(0.68, 0.12, -0.06, 0.04, { topFullness: 1.2, bottomFullness: 1.1 }),
    ];
    const pod = buildLoftMesh(blisterStations, () => NEUTRAL_GREY, { roughness: 0.76, metalness: 0.1 });
    add(panel, pod, s * 0.80, -0.02, 0.06);

    // Flush swept inboard flaps & outboard ailerons.
    panel.add(
      buildControlSurface({
        name: `flap_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 0.04, 0.80],
        outboard: [s * 2.06, 0.62],
        depthIn: 0.32,
        depthOut: 0.28,
        thickIn: 0.092,
        thickOut: 0.072,
        y: 0.0,
        topColor: OLIVE_DRAB,
        underColor: NEUTRAL_GREY,
      }),
    );
    panel.add(
      buildControlSurface({
        name: `aileron_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 2.14, 0.61],
        outboard: [s * 4.35, 0.42],
        depthIn: 0.28,
        depthOut: 0.21,
        thickIn: 0.070,
        thickOut: 0.048,
        y: 0.0,
        topColor: OLIVE_DRAB,
        underColor: NEUTRAL_GREY,
      }),
    );

    // Upper & lower early-war USAAF star roundels hugging airfoil slope.
    const topY = airfoilSurfaceY(markSt, 0.42, true, CAMBER) + 0.008;
    const botY = airfoilSurfaceY(markSt, 0.42, false, CAMBER) - 0.008;
    const topS = usaafStar(0.54);
    topS.rotation.x = -Math.PI / 2;
    add(panel, topS, s * 3.22, topY, -0.22);
    const botS = usaafStar(0.52);
    botS.rotation.x = Math.PI / 2;
    add(panel, botS, s * 3.22, botY, -0.22);

    exterior.add(panel);
  }

  // Six short staggered .50 cal M2 Browning wing barrels + collars (world muzzles preserved).
  let gunIdx = 1;
  for (const s of [-1, 1] as const) {
    for (const wx of [1.82, 2.22, 2.62]) {
      const gx = s * wx;
      const gy = WING_Y + Math.sin(DIHEDRAL) * (wx - 0.48);
      const gz = -1.04 + (wx - 1.82) * 0.14;
      add(exterior, new Mesh(new CylinderGeometry(0.032, 0.038, 0.14, 6).rotateX(Math.PI / 2), mat(OLIVE_DRAB)), gx, gy, gz + 0.06);
      add(exterior, new Mesh(new CylinderGeometry(0.017, 0.019, 0.26, 5).rotateX(Math.PI / 2), steel), gx, gy, gz - 0.10);
      const muzzle = named(new Object3D(), `muzzle_mg_${gunIdx++}`);
      muzzle.position.set(gx, gy, gz - 0.24);
      exterior.add(muzzle);
    }
  }

  // Wingtip navigation lights & port pitot boom.
  const tipY = WING_Y + Math.sin(DIHEDRAL) * L;
  addNavLights(exterior, [-5.66, tipY, -0.02], [5.66, tipY, -0.02], {
    start: [-3.85, WING_Y + Math.sin(DIHEDRAL) * 3.37 - 0.10, -0.45],
    end: [-3.85, WING_Y + Math.sin(DIHEDRAL) * 3.37 - 0.10, -0.92],
  });

  // --- Rounded-tip airfoil tailplane & tall curved airfoil fin/rudder (TE z = 5.46 -> 9.66 m) ---
  const tail = new Group();
  tail.position.set(0, 0.12, 0);
  const hTailStations: AirfoilStation[] = [
    { span: 0.0, leZ: 4.08, teZ: 4.74, thickness: 0.11, teThickness: 0.05 },
    { span: 1.32, leZ: 4.24, teZ: 4.74, thickness: 0.078, teThickness: 0.036 },
    { span: 1.70, leZ: 4.38, teZ: 4.82, thickness: 0.050, teThickness: 0.014 },
    { span: 1.84, leZ: 4.52, teZ: 4.76, thickness: 0.028, teThickness: 0.01 },
  ];
  for (const s of [-1, 1] as const) {
    tail.add(
      buildAirfoilWing({
        stations: hTailStations,
        side: s,
        camber: 0,
        color: ({ isUpper }) => (isUpper ? OLIVE_DRAB : NEUTRAL_GREY),
      }),
    );
    tail.add(
      buildControlSurface({
        name: `elevator_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 0.08, 4.74],
        outboard: [s * 1.62, 4.74],
        depthIn: 0.38,
        depthOut: 0.28,
        thickIn: 0.05,
        thickOut: 0.032,
        y: 0.0,
        topColor: OLIVE_DRAB,
        underColor: NEUTRAL_GREY,
      }),
    );
  }
  exterior.add(tail);

  exterior.add(
    buildVerticalAirfoil(
      [
        { y: 0.04, leZ: 3.68, teZ: 4.86, thickness: 0.13, teThickness: 0.06 },
        { y: 0.85, leZ: 4.10, teZ: 4.86, thickness: 0.096, teThickness: 0.048 },
        { y: 1.44, leZ: 4.40, teZ: 4.86, thickness: 0.064, teThickness: 0.036 },
        { y: 1.66, leZ: 4.58, teZ: 4.86, thickness: 0.036, teThickness: 0.02 },
      ],
      OLIVE_DRAB,
    ),
  );
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.02, 4.86);
  rudder.add(
    buildVerticalAirfoil(
      [
        { y: 0.0, leZ: -0.02, teZ: 0.50, thickness: 0.062, teThickness: 0.012 },
        { y: 0.72, leZ: -0.02, teZ: 0.60, thickness: 0.054, teThickness: 0.012 },
        { y: 1.34, leZ: -0.02, teZ: 0.48, thickness: 0.040, teThickness: 0.01 },
        { y: 1.62, leZ: -0.02, teZ: 0.22, thickness: 0.022, teThickness: 0.01 },
      ],
      OLIVE_DRAB,
    ),
  );
  exterior.add(rudder);

  // Fuselage USAAF stars flush on curved flanks.
  for (const s of [-1, 1] as const) {
    const st = usaafStar(0.38);
    st.rotation.y = (s * Math.PI) / 2;
    add(exterior, st, s * 0.37, 0.09, 2.04);
  }
  // Keep reference to STAR_BLUE active via usaafStar (matching livery key).
  void STAR_BLUE;

  // --- Rugged retractable landing gear (matches spec gear exactly) ---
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

  // --- Sleek P-40E canopy flowing continuously into tall razorback turtledeck + quarter-windows ---
  exterior.add(
    buildWW2Canopy({
      stations: [
        { z: -0.58, hw: 0.33, yBase: 0.49, yTop: 0.58, arch: 'round' },
        { z: -0.22, hw: 0.36, yBase: 0.48, yTop: 0.90, arch: 'round' },
        { z: 0.28, hw: 0.36, yBase: 0.48, yTop: 0.92, arch: 'round' },
        { z: 0.86, hw: 0.33, yBase: 0.48, yTop: 0.86, arch: 'round' },
      ],
      frameColor: OLIVE_DRAB,
      glassColor: 0x9ec6d8,
      opacity: 0.34,
      frameRadius: 0.011,
      hoopIndices: [0, 1, 3],
      railIndices: [0, 6],
    }),
  );
  exterior.add(
    buildTurtledeck(
      [
        { z: 0.84, hw: 0.33, yBase: 0.47, yTop: 0.85, arch: 'round' },
        { z: 1.56, hw: 0.28, yBase: 0.43, yTop: 0.72, arch: 'round' },
        { z: 2.48, hw: 0.20, yBase: 0.36, yTop: 0.54, arch: 'round' },
        { z: 3.35, hw: 0.12, yBase: 0.29, yTop: 0.36, arch: 'round' },
      ],
      OLIVE_DRAB,
    ),
  );

  // Clearly visible flush glazed scalloped rear quarter-windows on both turtledeck flanks.
  const qWinMat = mat(0x98bdd0, {
    roughness: 0.12,
    metalness: 0.55,
    transparent: true,
    opacity: 0.68,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  for (const s of [-1, 1] as const) {
    const qWin = new Mesh(new PlaneGeometry(0.68, 0.22), qWinMat);
    qWin.rotation.y = (s * Math.PI) / 2;
    qWin.rotation.x = 0.04;
    qWin.rotation.z = s * 0.14;
    add(exterior, qWin, s * 0.305, 0.62, 1.24);
    // Crisp painted window divider strip.
    add(exterior, new Mesh(new BoxGeometry(0.016, 0.23, 0.024), olive), s * 0.312, 0.62, 1.24);
  }

  // Dorsal radio antenna mast + taut wire back to fin tip.
  addRadioMastAndWire(exterior, [0, 0.72, 1.38], [0, 1.16, 1.44], [0, 1.62, 4.64], OLIVE_DRAB);

  // --- Pilot, zinc-chromate P-40 cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4c3a28));
  buildWW2Cockpit(cockpit, EYE, interior, OLIVE_DRAB, 0.41, 'p40');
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
