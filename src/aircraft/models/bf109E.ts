import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import { add, bar, mat, named } from './parts';
import { balkenkreuz, buildPilot } from './biplaneParts';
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
  buildRadiatorPod,
  buildRetractableGear,
  buildTurtledeck,
  buildVerticalAirfoil,
  buildWingRootFillet,
  buildWW2Canopy,
  buildWW2Cockpit,
  ww2Station,
  ww2TopEdge,
} from './ww2Parts';

/**
 * Messerschmitt Bf 109 E-3 "Emil" (1939), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: wingspan 9.87 m (±4.935 m), length 8.64 m.
 * Slender inverted-V DB 601 nose tapering into a smooth yellow/black ogive spinner,
 * RLM 71 / RLM 02 Luftwaffe splinter upper over high-demarcation RLM 65 flanks with
 * side mottling, port supercharger scoop, 6-stub ejector exhausts, tapered NACA airfoil
 * wing with beveled squared tips, twin under-wing radiators, short 20 mm MG FF cannons,
 * diagonal tailplane bracing struts, angular flat-pane Emil canopy, and yellow rudder.
 */

const RLM_71 = 0x444e3a; // dark green upper
const RLM_02 = 0x6b7064; // grey-green splinter upper
const RLM_65 = 0x8eb0c2; // light blue underside & high fuselage sides
const YELLOW = 0xd4a428; // Battle of Britain nose cowling & rudder
const STEEL = 0x26282a;

const EYE = new Vector3(0, 0.84, 0.08);
const WING_Y = -0.32;
const DIHEDRAL = (6 * Math.PI) / 180;
const NOSE_Y = 0.04;
const CAMBER = 0.022;

/** Geometric Luftwaffe splinter pattern across upper wing surfaces. */
function splinterWing(x: number, z: number): number {
  const ax = Math.abs(x);
  const diag = ax * 0.42 + z * 0.95;
  if (diag > 0.12 && ax < 3.45 && ax > 0.65) return RLM_02;
  if (ax > 3.55 && z < -0.1) return RLM_02;
  return RLM_71;
}

export function createBf109E(): Group {
  const root = new Group();
  root.name = 'bf109-e';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const steel = mat(STEEL, { roughness: 0.48, metalness: 0.52 });
  const interior = 0x464b4e; // RLM 02/66 dark cockpit slate

  // --- Slender DB 601 inverted-V monocoque fuselage (seamless nose taper!) ---
  const fuselage = [
    ww2Station(-3.06, 0.27, -0.22, 0.30, { topTaper: 0.86, bottomFullness: 1.15 }),
    ww2Station(-2.55, 0.36, -0.32, 0.40, { topTaper: 0.88, bottomFullness: 1.12 }),
    ww2Station(-1.90, 0.41, -0.39, 0.46, { topTaper: 0.90, bottomFullness: 1.10 }), // yellow cowl end
    ww2Station(-1.05, 0.43, -0.44, 0.50, { topTaper: 0.92 }),
    ww2Station(-0.46, 0.42, -0.44, 0.44, { topTaper: 0.92 }), // dipped for cockpit opening
    ww2Station(0.55, 0.40, -0.43, 0.46, { topTaper: 0.92 }),
    ww2Station(1.45, 0.34, -0.36, 0.43, { topTaper: 0.90 }),
    ww2Station(2.25, 0.27, -0.26, 0.38, { topTaper: 0.88 }),
    ww2Station(3.30, 0.18, -0.15, 0.29, { topTaper: 0.88 }),
    ww2Station(4.02, 0.11, -0.07, 0.21, { topTaper: 0.9 }),
    ww2Station(4.36, 0.05, -0.02, 0.15),
  ];
  exterior.add(
    buildLoftMesh(
      fuselage,
      (seg, edge, midZ, _midY, isRight) => {
        if (seg <= 1) return YELLOW; // smooth tapered Battle of Britain yellow cowling
        if (ww2TopEdge(edge)) return seg % 2 === 0 ? RLM_71 : RLM_02;
        // Subtle Luftwaffe flank mottling along rear fuselage.
        if ((edge === 2 || edge === 8) && midZ > 0.7 && midZ < 3.6) {
          const m = Math.sin(midZ * 3.1 + (isRight ? 0.5 : 1.7));
          if (m > 0.55) return RLM_71;
          if (m < -0.58) return RLM_02;
        }
        return RLM_65;
      },
      { roughness: 0.76, metalness: 0.1 },
    ),
  );

  // Sculpted rounded-lip yellow chin oil-cooler scoop beneath nose.
  const chinCooler = buildRadiatorPod(0.32, 0.20, 0.76, YELLOW, 0x16181a);
  add(exterior, chinCooler, 0, -0.32, -2.38);

  // Signature port-side DB 601 supercharger intake scoop.
  const scScoop = buildLoftMesh(
    [
      ww2Station(-2.42, 0.06, -0.04, 0.09, { topFullness: 1.2, bottomFullness: 1.2 }),
      ww2Station(-2.12, 0.07, -0.05, 0.10, { topFullness: 1.2, bottomFullness: 1.2 }),
      ww2Station(-1.72, 0.05, -0.03, 0.07, { topFullness: 1.2, bottomFullness: 1.2 }),
    ],
    () => YELLOW,
    { roughness: 0.68, metalness: 0.12 },
  );
  add(exterior, scScoop, -0.43, 0.18, 0);
  add(exterior, new Mesh(new BoxGeometry(0.08, 0.09, 0.04), mat(0x141618)), -0.43, 0.20, -2.42);

  // Six low-mounted angled DB 601 ejector exhaust stubs + thin upper flame-shield flange.
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    buildExhaustRow(exterior, i, s, s * 0.40, -0.04, -2.52, -1.58, 6, 0x26282a);
    add(exterior, new Mesh(new BoxGeometry(0.035, 0.018, 1.02), steel), s * 0.42, 0.02, -2.05);
  }

  // Twin synchronised 7.92 mm MG 17 cowl guns inside recessed upper nose blast troughs.
  for (const [i, x] of [[1, -0.14], [2, 0.14]] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.058, 0.028, 0.64), mat(0x1b1d1f)), x, 0.45, -2.22);
    add(exterior, new Mesh(new CylinderGeometry(0.018, 0.018, 0.48, 6).rotateX(Math.PI / 2), steel), x, 0.46, -2.32);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.46, -2.58);
    exterior.add(muzzle);
  }

  // --- 3-blade prop with smooth ogive yellow/black spinner + cannon aperture (hub z = -3.12) ---
  exterior.add(
    buildProp3Blade({
      position: [0, NOSE_Y, -3.12],
      radius: 1.46,
      spinnerRadius: 0.27,
      spinnerLength: 0.68,
      spinnerColor: YELLOW,
      spinnerBandColor: 0x1c1e20,
      hollowTip: true,
      bladeColor: 0x1e2022,
      tipColor: 0xf0e4d0,
      bladeWidth: 0.21,
    }),
  );

  // --- Straight-tapered NACA airfoil low wing with beveled squared tips: 9.87 m span (±4.935 m) ---
  const centre = new Group();
  centre.position.y = WING_Y;
  for (const s of [-1, 1] as const) {
    centre.add(
      buildAirfoilWing({
        stations: [
          { span: 0.0, leZ: -1.04, teZ: 0.70, thickness: 0.24, teThickness: 0.08 },
          { span: 0.42, leZ: -1.04, teZ: 0.70, thickness: 0.23, teThickness: 0.08 },
        ],
        side: s,
        camber: CAMBER,
        color: ({ isUpper, x, z }) => (isUpper ? splinterWing(x, z) : RLM_65),
      }),
    );
  }
  exterior.add(centre);

  const L = 4.54; // 0.42 + 4.54 * cos(6°) = 4.935 m
  const outerStations: AirfoilStation[] = [
    { span: 0.0, leZ: -1.04, teZ: 0.70, thickness: 0.22, teThickness: 0.078 },
    { span: 1.85, leZ: -0.84, teZ: 0.56, thickness: 0.165, teThickness: 0.06 },
    { span: 4.18, leZ: -0.60, teZ: 0.39, thickness: 0.10, teThickness: 0.042 },
    { span: 4.40, leZ: -0.58, teZ: 0.42, thickness: 0.082, teThickness: 0.015 },
    { span: L, leZ: -0.52, teZ: 0.36, thickness: 0.046, teThickness: 0.012 }, // crisp beveled squared Emil tip
  ];

  const markSt: AirfoilStation = { span: 3.05, leZ: -0.71, teZ: 0.47, thickness: 0.132 };

  for (const s of [-1, 1] as const) {
    const panel = new Group();
    panel.position.set(s * 0.42, WING_Y, 0);
    panel.rotation.z = s * DIHEDRAL;

    panel.add(
      buildAirfoilWing({
        stations: outerStations,
        side: s,
        camber: CAMBER,
        color: ({ isUpper, x, z }) => (isUpper ? splinterWing(x + s * 0.42, z) : RLM_65),
        roughness: 0.76,
        metalness: 0.1,
      }),
    );

    exterior.add(buildWingRootFillet(s, 0.35, 0.65, WING_Y + 0.03, -0.96, 0.88, RLM_71));

    // Chamfered twin under-wing coolant radiators (iconic Bf 109 E feature).
    const rad = buildRadiatorPod(0.68, 0.19, 0.88, RLM_65, 0x16181a);
    add(panel, rad, s * 1.48, -0.05, 0.12);

    // Flush swept inboard flaps & outboard ailerons.
    panel.add(
      buildControlSurface({
        name: `flap_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 0.04, 0.70],
        outboard: [s * 1.84, 0.56],
        depthIn: 0.28,
        depthOut: 0.25,
        thickIn: 0.078,
        thickOut: 0.06,
        y: 0.0,
        topColor: RLM_02,
        underColor: RLM_65,
      }),
    );
    // Subtle RLM 02 upper flap/aileron hinge fairings & mass balances.
    add(panel, new Mesh(new BoxGeometry(0.06, 0.04, 0.16), mat(RLM_02)), s * 2.55, -0.055, 0.54);
    add(panel, new Mesh(new BoxGeometry(0.06, 0.04, 0.14), mat(RLM_02)), s * 3.65, -0.045, 0.44);
    panel.add(
      buildControlSurface({
        name: `aileron_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 1.92, 0.55],
        outboard: [s * 4.15, 0.39],
        depthIn: 0.24,
        depthOut: 0.19,
        thickIn: 0.058,
        thickOut: 0.042,
        y: 0.0,
        topColor: RLM_71,
        underColor: RLM_65,
      }),
    );

    // Short authentic 20 mm MG FF wing cannon barrels + small under-wing drum blisters.
    const cannonX = s * 1.53; // world x ≈ ±1.95
    add(panel, new Mesh(new CylinderGeometry(0.036, 0.046, 0.20, 6).rotateX(Math.PI / 2), mat(RLM_71)), cannonX, 0.0, -0.92);
    add(panel, new Mesh(new CylinderGeometry(0.022, 0.025, 0.34, 6).rotateX(Math.PI / 2), steel), cannonX, 0.0, -1.16);
    const drum = new Mesh(new BoxGeometry(0.24, 0.07, 0.38), mat(RLM_65));
    add(panel, drum, cannonX, -0.10, -0.35);
    const cannonMuzzle = named(new Object3D(), `muzzle_cannon_${s < 0 ? 1 : 2}`);
    cannonMuzzle.position.set(cannonX, 0.0, -1.35);
    panel.add(cannonMuzzle);

    // Upper & lower Balkenkreuz crosses hugging airfoil curvature.
    const topY = airfoilSurfaceY(markSt, 0.5, true, CAMBER) + 0.008;
    const botY = airfoilSurfaceY(markSt, 0.5, false, CAMBER) - 0.008;
    const topC = balkenkreuz(0.92);
    topC.rotation.x = -Math.PI / 2;
    add(panel, topC, s * 2.98, topY, -0.11);
    const botC = balkenkreuz(0.90);
    botC.rotation.x = Math.PI / 2;
    add(panel, botC, s * 2.98, botY, -0.11);

    exterior.add(panel);
  }

  // Wingtip navigation lights & port pitot boom.
  const tipY = WING_Y + Math.sin(DIHEDRAL) * L;
  addNavLights(exterior, [-4.92, tipY, -0.08], [4.92, tipY, -0.08], {
    start: [-3.45, WING_Y + Math.sin(DIHEDRAL) * 3.03 - 0.08, -0.45],
    end: [-3.45, WING_Y + Math.sin(DIHEDRAL) * 3.03 - 0.08, -0.88],
  });

  // --- High-mounted braced airfoil tailplane (signature Emil struts!) & yellow rudder ---
  const tailY = 0.42;
  const tail = new Group();
  tail.position.set(0, tailY, 0);
  const hTailStations: AirfoilStation[] = [
    { span: 0.0, leZ: 3.94, teZ: 4.34, thickness: 0.09, teThickness: 0.044 },
    { span: 1.32, leZ: 3.98, teZ: 4.34, thickness: 0.068, teThickness: 0.032 },
    { span: 1.54, leZ: 4.06, teZ: 4.36, thickness: 0.038, teThickness: 0.012 },
  ];
  for (const s of [-1, 1] as const) {
    tail.add(
      buildAirfoilWing({
        stations: hTailStations,
        side: s,
        camber: 0,
        color: ({ isUpper }) => (isUpper ? RLM_71 : RLM_65),
      }),
    );
    tail.add(
      buildControlSurface({
        name: `elevator_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 0.06, 4.34],
        outboard: [s * 1.44, 4.34],
        depthIn: 0.34,
        depthOut: 0.28,
        thickIn: 0.044,
        thickOut: 0.030,
        y: 0.0,
        topColor: RLM_02,
        underColor: RLM_65,
      }),
    );
  }
  exterior.add(tail);

  // Signature diagonal Bf 109 E tailplane bracing struts.
  for (const s of [-1, 1] as const) {
    exterior.add(bar(new Vector3(s * 0.12, -0.02, 3.92), new Vector3(s * 0.88, tailY - 0.02, 4.08), 0.018, mat(RLM_65), 5));
  }

  // Sculpted airfoil vertical fin + yellow balanced rudder (TE z = 4.89 -> 8.64 m).
  exterior.add(
    buildVerticalAirfoil(
      [
        { y: 0.04, leZ: 3.44, teZ: 4.36, thickness: 0.11, teThickness: 0.054 },
        { y: 0.78, leZ: 3.74, teZ: 4.36, thickness: 0.082, teThickness: 0.044 },
        { y: 1.24, leZ: 3.96, teZ: 4.36, thickness: 0.056, teThickness: 0.032 },
        { y: 1.40, leZ: 4.10, teZ: 4.36, thickness: 0.032, teThickness: 0.018 },
      ],
      RLM_71,
    ),
  );
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.02, 4.36);
  rudder.add(
    buildVerticalAirfoil(
      [
        { y: 0.0, leZ: -0.02, teZ: 0.53, thickness: 0.056, teThickness: 0.012 },
        { y: 0.65, leZ: -0.02, teZ: 0.52, thickness: 0.050, teThickness: 0.012 },
        { y: 1.15, leZ: -0.02, teZ: 0.44, thickness: 0.036, teThickness: 0.01 },
        { y: 1.38, leZ: -0.02, teZ: 0.22, thickness: 0.022, teThickness: 0.01 },
      ],
      YELLOW,
    ),
  );
  exterior.add(rudder);

  // Fuselage Balkenkreuz crosses flush on RLM 65 flanks.
  for (const s of [-1, 1] as const) {
    const c = balkenkreuz(0.54);
    c.rotation.y = (s * Math.PI) / 2;
    add(exterior, c, s * 0.31, 0.06, 1.85);
  }

  // --- Narrow-track outward-splaying retractable landing gear (matches spec gear exactly) ---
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

  // --- Angular flat-pane framed Emil canopy + painted dorsal spine ---
  exterior.add(
    buildWW2Canopy({
      stations: [
        { z: -0.54, hw: 0.33, yBase: 0.42, yTop: 0.53, arch: 'angular' },
        { z: -0.24, hw: 0.35, yBase: 0.44, yTop: 0.90, arch: 'angular' },
        { z: 0.16, hw: 0.35, yBase: 0.44, yTop: 0.91, arch: 'angular' },
        { z: 0.58, hw: 0.32, yBase: 0.44, yTop: 0.87, arch: 'angular' },
        { z: 0.88, hw: 0.28, yBase: 0.43, yTop: 0.74, arch: 'angular' },
      ],
      frameColor: RLM_71,
      glassColor: 0x9ec6d8,
      opacity: 0.36,
      frameRadius: 0.017,
      railIndices: [0, 1, 2, 4, 5, 6],
    }),
  );
  exterior.add(
    buildTurtledeck(
      [
        { z: 0.86, hw: 0.27, yBase: 0.42, yTop: 0.72, arch: 'angular' },
        { z: 1.50, hw: 0.21, yBase: 0.38, yTop: 0.58, arch: 'angular' },
        { z: 2.25, hw: 0.15, yBase: 0.33, yTop: 0.44, arch: 'angular' },
        { z: 2.85, hw: 0.09, yBase: 0.28, yTop: 0.32, arch: 'angular' },
      ],
      (seg) => (seg === 1 ? RLM_02 : RLM_71),
    ),
  );

  // Small radio mast + taut wire back to vertical fin tip.
  addRadioMastAndWire(exterior, [0, 0.66, 0.92], [0, 1.08, 0.98], [0, 1.38, 4.18], RLM_71);

  // --- Pilot, RLM 66 dark slate cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x3c4044));
  buildWW2Cockpit(cockpit, EYE, interior, RLM_71, 0.37, 'bf109');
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
