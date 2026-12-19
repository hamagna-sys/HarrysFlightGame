import { BoxGeometry, CircleGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import { add, bar, mat, named, roundel } from './parts';
import {
  addNavLights,
  addRadioMastAndWire,
  type AirfoilStation,
  airfoilSurfaceY,
  buildAirfoilWing,
  buildControlSurface,
  buildLoftMesh,
  buildProp3Blade,
  buildRadialCowling,
  buildRetractableGear,
  buildTurtledeck,
  buildVerticalAirfoil,
  buildWingRootFillet,
  buildWW2Canopy,
  buildWW2Cockpit,
  buildWW2Pilot,
  ww2Station,
  ww2UndersideEdge,
} from './ww2Parts';

/**
 * Mitsubishi A6M2 Zero (Model 21, 1940), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: wingspan 12.00 m (±6.00 m), length 9.06 m.
 * Matte-black rounded NACA radial cowling with twin-row Sakae cylinders, pale IJN
 * Ame-iro monocoque fuselage with painted crimson ID band, long framed greenhouse
 * canopy, tapered NACA airfoil low wing with rounded tips & 5° dihedral, flush
 * swept flaps/ailerons, stubby 20 mm wing cannons, carrier tailhook, and Hinomaru discs.
 */

const AME_IRO = 0xb8beb2; // IJN pale grey-green upper & fuselage
const UNDERSIDE = 0x9ea69a; // slightly darker belly & control surface tone
const COWL = 0x242628; // matte black radial cowling
const HINOMARU = 0xb31b1b; // crimson national disc & tail band
const STEEL = 0x2d3033;
const SPINNER = 0xa8b0a8;

const EYE = new Vector3(0, 0.86, 0.04);
const WING_Y = -0.32;
const DIHEDRAL = (5 * Math.PI) / 180;
const NOSE_Y = 0.04;
const CAMBER = 0.024;

export function createA6M2Zero(): Group {
  const root = new Group();
  root.name = 'a6m2-zero';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const steel = mat(STEEL, { roughness: 0.48, metalness: 0.52 });
  const interior = 0x4b5848; // Mitsubishi bamboo-green interior

  // --- Smooth circular-to-oval monocoque fuselage with baked crimson tail band ---
  const fuselage = [
    ww2Station(-2.45, 0.53, -0.49, 0.57), // cowl rear join
    ww2Station(-1.75, 0.54, -0.50, 0.58), // forward cowl / gun deck
    ww2Station(-0.95, 0.53, -0.50, 0.56), // windscreen front
    ww2Station(-0.54, 0.51, -0.49, 0.48), // dipped slightly for cockpit opening
    ww2Station(0.45, 0.48, -0.46, 0.48), // cockpit rear sill
    ww2Station(1.05, 0.44, -0.41, 0.49), // aft greenhouse
    ww2Station(2.15, 0.34, -0.30, 0.42), // red ID band forward edge
    ww2Station(2.50, 0.30, -0.25, 0.39), // red ID band aft edge
    ww2Station(3.45, 0.20, -0.15, 0.31),
    ww2Station(4.25, 0.11, -0.07, 0.22),
    ww2Station(4.62, 0.05, -0.02, 0.15),
  ];
  exterior.add(
    buildLoftMesh(
      fuselage,
      (seg, edge) => {
        if (seg === 6) return HINOMARU; // clean crimson band baked directly in loft
        if (ww2UndersideEdge(edge)) return UNDERSIDE;
        return AME_IRO;
      },
      { roughness: 0.72, metalness: 0.14 },
    ),
  );

  // Short, rounded matte-black NACA radial cowling: a thick rounded lip that swells slightly
  // before easing into the pale fuselage (the black stops at the cowl, not the gun deck).
  const nacaCowl = buildRadialCowling(
    [
      [-3.25, 0.36],
      [-3.28, 0.43],
      [-3.25, 0.5],
      [-3.16, 0.55],
      [-3.0, 0.578],
      [-2.76, 0.586],
      [-2.54, 0.568],
      [-2.38, 0.545],
    ],
    COWL,
    0.58,
    0.28,
  );
  nacaCowl.position.y = NOSE_Y;
  exterior.add(nacaCowl);

  // Subtle dark engine bay baffle + twin-row 14-cylinder Sakae radial detail.
  const engineFace = new CircleGeometry(0.45, 16);
  engineFace.rotateY(Math.PI);
  add(exterior, new Mesh(engineFace, mat(0x141517, { roughness: 0.9 })), 0, NOSE_Y, -2.96);
  const crank = new CylinderGeometry(0.16, 0.18, 0.22, 10).rotateX(Math.PI / 2);
  add(exterior, new Mesh(crank, mat(0x464b50, { roughness: 0.5, metalness: 0.45 })), 0, NOSE_Y, -3.02);
  for (let row = 0; row < 2; row++) {
    const rz = row === 0 ? -3.02 : -2.86;
    const phase = row === 0 ? 0 : Math.PI / 7;
    for (let i = 0; i < 7; i++) {
      const a = phase + (i * Math.PI * 2) / 7;
      const cyl = new Mesh(new CylinderGeometry(0.068, 0.068, 0.24, 6), steel);
      cyl.rotation.z = a - Math.PI / 2;
      add(exterior, cyl, Math.cos(a) * 0.29, NOSE_Y + Math.sin(a) * 0.29, rz);
    }
  }

  // Sculpted chin carburettor scoop under radial cowling.
  const scoop = buildLoftMesh(
    [
      ww2Station(-3.04, 0.10, -0.56, -0.45, { topFullness: 1.2, bottomFullness: 1.2 }),
      ww2Station(-2.78, 0.12, -0.59, -0.44, { topFullness: 1.2, bottomFullness: 1.2 }),
      ww2Station(-2.34, 0.10, -0.54, -0.44, { topFullness: 1.2, bottomFullness: 1.2 }),
    ],
    () => COWL,
    { roughness: 0.65, metalness: 0.24 },
  );
  exterior.add(scoop);
  add(exterior, new Mesh(new BoxGeometry(0.15, 0.09, 0.04), mat(0x141517)), 0, -0.51, -3.04);

  // Twin curved lower exhaust collector pipes.
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    exterior.add(
      bar(new Vector3(s * 0.44, -0.22, -2.52), new Vector3(s * 0.56, -0.24, -2.26), 0.042, steel, 7),
    );
    const ex = named(new Object3D(), `exhaust_${i}`);
    ex.position.set(s * 0.60, -0.24, -2.24);
    exterior.add(ex);
  }

  // Twin 7.7 mm cowling machine guns inside subtle recessed blast troughs.
  for (const [i, x] of [[1, -0.15], [2, 0.15]] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.065, 0.032, 0.68), mat(0x1b1d1f)), x, 0.56, -2.18);
    add(exterior, new Mesh(new CylinderGeometry(0.018, 0.018, 0.52, 6).rotateX(Math.PI / 2), steel), x, 0.56, -2.30);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.56, -2.58);
    exterior.add(muzzle);
  }

  // --- 3-blade silver-grey propeller with smooth ogive spinner (hub z = -3.32) ---
  exterior.add(
    buildProp3Blade({
      position: [0, NOSE_Y, -3.32],
      radius: 1.45,
      spinnerRadius: 0.24,
      spinnerLength: 0.62,
      spinnerColor: SPINNER,
      spinnerBandColor: 0x3b4044,
      bladeColor: 0x3a3f43,
      tipColor: HINOMARU,
      bladeWidth: 0.19,
    }),
  );

  // --- Tapered NACA airfoil low wing: 12.00 m span (±6.00 m), 5° dihedral ---
  // Outer centre section spans inside the fuselage cleanly.
  const centreStations: AirfoilStation[] = [
    { span: 0.0, leZ: -1.24, teZ: 0.72, thickness: 0.28, teThickness: 0.09 },
    { span: 0.56, leZ: -1.24, teZ: 0.72, thickness: 0.27, teThickness: 0.09 },
  ];
  const centre = new Group();
  centre.position.y = WING_Y;
  for (const s of [-1, 1] as const) {
    centre.add(
      buildAirfoilWing({
        stations: centreStations,
        side: s,
        camber: CAMBER,
        color: ({ isUpper }) => (isUpper ? AME_IRO : UNDERSIDE),
      }),
    );
  }
  exterior.add(centre);

  const L = 5.46; // 0.56 + 5.46 * cos(5°) = 6.00 m
  const outerStations: AirfoilStation[] = [
    { span: 0.0, leZ: -1.24, teZ: 0.72, thickness: 0.26, teThickness: 0.09 },
    { span: 2.05, leZ: -0.96, teZ: 0.56, thickness: 0.20, teThickness: 0.072 },
    { span: 4.55, leZ: -0.60, teZ: 0.37, thickness: 0.12, teThickness: 0.048 },
    { span: 5.08, leZ: -0.45, teZ: 0.34, thickness: 0.095, teThickness: 0.016 },
    { span: 5.32, leZ: -0.32, teZ: 0.24, thickness: 0.068, teThickness: 0.014 },
    { span: L, leZ: -0.14, teZ: 0.08, thickness: 0.036, teThickness: 0.012 },
  ];

  const discSt: AirfoilStation = { span: 3.15, leZ: -0.80, teZ: 0.47, thickness: 0.165 };

  for (const s of [-1, 1] as const) {
    const panel = new Group();
    panel.position.set(s * 0.56, WING_Y, 0);
    panel.rotation.z = s * DIHEDRAL;

    panel.add(
      buildAirfoilWing({
        stations: outerStations,
        side: s,
        camber: CAMBER,
        color: ({ isUpper }) => (isUpper ? AME_IRO : UNDERSIDE),
      }),
    );

    // Smooth wing-root fairing fillet.
    exterior.add(buildWingRootFillet(s, 0.46, 0.76, WING_Y + 0.04, -1.16, 0.96, AME_IRO));

    // Flush swept inboard flaps & outboard ailerons (zero gaps, exact airfoil taper!).
    panel.add(
      buildControlSurface({
        name: `flap_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 0.04, 0.72],
        outboard: [s * 2.04, 0.56],
        depthIn: 0.34,
        depthOut: 0.30,
        thickIn: 0.09,
        thickOut: 0.072,
        y: 0.0,
        topColor: AME_IRO,
        underColor: UNDERSIDE,
      }),
    );
    panel.add(
      buildControlSurface({
        name: `aileron_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 2.12, 0.55],
        outboard: [s * 4.52, 0.37],
        depthIn: 0.29,
        depthOut: 0.22,
        thickIn: 0.070,
        thickOut: 0.048,
        y: 0.0,
        topColor: AME_IRO,
        underColor: UNDERSIDE,
      }),
    );

    // Authentic stubby 20 mm Type 99 wing cannons (~0.26 m protrusion + streamlined fairing collar).
    const cx = s * 1.62;
    add(panel, new Mesh(new CylinderGeometry(0.052, 0.068, 0.28, 7).rotateX(Math.PI / 2), mat(AME_IRO)), cx, 0.0, -1.04);
    add(panel, new Mesh(new CylinderGeometry(0.025, 0.028, 0.34, 6).rotateX(Math.PI / 2), steel), cx, 0.0, -1.26);
    const cannonMuzzle = named(new Object3D(), `muzzle_cannon_${s < 0 ? 1 : 2}`);
    cannonMuzzle.position.set(cx, 0.0, -1.44);
    panel.add(cannonMuzzle);

    // Upper & lower crimson Hinomaru discs conforming cleanly ahead of the hinge line.
    const topY = airfoilSurfaceY(discSt, 0.40, true, CAMBER) + 0.008;
    const botY = airfoilSurfaceY(discSt, 0.40, false, CAMBER) - 0.008;
    const topDisc = roundel([[0.48, HINOMARU]]);
    topDisc.rotation.x = -Math.PI / 2;
    add(panel, topDisc, s * 3.18, topY, -0.28);
    const botDisc = roundel([[0.48, HINOMARU]]);
    botDisc.rotation.x = Math.PI / 2;
    add(panel, botDisc, s * 3.18, botY, -0.28);

    exterior.add(panel);
  }

  // Wingtip navigation lights & port pitot boom.
  const tipY = WING_Y + Math.sin(DIHEDRAL) * L;
  addNavLights(exterior, [-5.98, tipY, -0.05], [5.98, tipY, -0.05], {
    start: [-3.95, WING_Y + Math.sin(DIHEDRAL) * 3.4 - 0.10, -0.45],
    end: [-3.95, WING_Y + Math.sin(DIHEDRAL) * 3.4 - 0.10, -0.92],
  });

  // --- Graceful rounded-tip airfoil tailplane & swept fin/rudder (TE z = 5.21 -> 9.06 m) ---
  const tail = new Group();
  tail.position.set(0, 0.10, 0);
  const hTailStations: AirfoilStation[] = [
    { span: 0.0, leZ: 3.74, teZ: 4.50, thickness: 0.11, teThickness: 0.052 },
    { span: 1.55, leZ: 4.02, teZ: 4.50, thickness: 0.075, teThickness: 0.038 },
    { span: 1.92, leZ: 4.14, teZ: 4.62, thickness: 0.052, teThickness: 0.014 },
    { span: 2.08, leZ: 4.28, teZ: 4.52, thickness: 0.028, teThickness: 0.01 },
  ];
  for (const s of [-1, 1] as const) {
    tail.add(
      buildAirfoilWing({
        stations: hTailStations,
        side: s,
        camber: 0,
        color: ({ isUpper }) => (isUpper ? AME_IRO : UNDERSIDE),
      }),
    );
    tail.add(
      buildControlSurface({
        name: `elevator_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 0.08, 4.50],
        outboard: [s * 1.82, 4.50],
        depthIn: 0.42,
        depthOut: 0.30,
        thickIn: 0.052,
        thickOut: 0.034,
        y: 0.0,
        topColor: AME_IRO,
        underColor: UNDERSIDE,
      }),
    );
  }
  exterior.add(tail);

  // Tall swept airfoil fin with graceful rounded tip.
  exterior.add(
    buildVerticalAirfoil(
      [
        { y: 0.04, leZ: 3.38, teZ: 4.62, thickness: 0.12, teThickness: 0.056 },
        { y: 0.85, leZ: 3.88, teZ: 4.62, thickness: 0.09, teThickness: 0.046 },
        { y: 1.38, leZ: 4.26, teZ: 4.62, thickness: 0.06, teThickness: 0.034 },
        { y: 1.54, leZ: 4.42, teZ: 4.68, thickness: 0.036, teThickness: 0.018 },
      ],
      AME_IRO,
    ),
  );
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.02, 4.62);
  rudder.add(
    buildVerticalAirfoil(
      [
        { y: 0.0, leZ: -0.02, teZ: 0.59, thickness: 0.058, teThickness: 0.012 },
        { y: 0.72, leZ: -0.02, teZ: 0.56, thickness: 0.050, teThickness: 0.012 },
        { y: 1.24, leZ: -0.02, teZ: 0.42, thickness: 0.038, teThickness: 0.01 },
        { y: 1.48, leZ: -0.02, teZ: 0.18, thickness: 0.022, teThickness: 0.01 },
      ],
      UNDERSIDE,
    ),
  );
  exterior.add(rudder);

  // Retracted carrier arrestor hook beneath aft fuselage.
  exterior.add(bar(new Vector3(0, -0.14, 3.35), new Vector3(0, -0.16, 4.18), 0.016, steel, 5));
  add(exterior, new Mesh(new BoxGeometry(0.03, 0.08, 0.09), steel), 0, -0.19, 4.18);

  // Fuselage Hinomaru discs flush on curved flanks ahead of red ID band.
  for (const s of [-1, 1] as const) {
    const disc = roundel([[0.25, HINOMARU]]);
    disc.rotation.y = s * (Math.PI / 2 - 0.09);
    add(exterior, disc, s * 0.39, 0.06, 1.66);
  }

  // --- Wide-track retractable landing gear (matches spec gear exactly) ---
  exterior.add(
    buildRetractableGear({
      mainWheel: [1.75, -1.68, -0.82],
      mainRoot: [1.75, -0.22, -0.78],
      wheelRadius: 0.32,
      wheelWidth: 0.16,
      tail: [0, -0.58, 4.75],
      tailRoot: [0, -0.02, 4.35],
      tailWheelRadius: 0.11,
      doorColor: UNDERSIDE,
      strutColor: 0x303336,
      hubColor: AME_IRO,
    }),
  );

  // --- Long framed greenhouse canopy (exact vertex framing) + aft turtledeck ---
  exterior.add(
    buildWW2Canopy({
      stations: [
        { z: -0.66, hw: 0.38, yBase: 0.45, yTop: 0.56, arch: 'round' },
        { z: -0.34, hw: 0.40, yBase: 0.46, yTop: 0.98, arch: 'round' },
        { z: 0.06, hw: 0.41, yBase: 0.46, yTop: 1.02, arch: 'round' },
        { z: 0.52, hw: 0.38, yBase: 0.46, yTop: 0.96, arch: 'round' },
        { z: 1.02, hw: 0.31, yBase: 0.45, yTop: 0.78, arch: 'round' },
      ],
      frameColor: AME_IRO,
      glassColor: 0x9ec6d8,
      opacity: 0.36,
      frameRadius: 0.015,
    }),
  );
  exterior.add(
    buildTurtledeck(
      [
        { z: 1.00, hw: 0.30, yBase: 0.44, yTop: 0.76, arch: 'round' },
        { z: 2.15, hw: 0.19, yBase: 0.36, yTop: 0.50, arch: 'round' },
        { z: 2.50, hw: 0.15, yBase: 0.34, yTop: 0.43, arch: 'round' },
        { z: 2.95, hw: 0.10, yBase: 0.30, yTop: 0.35, arch: 'round' },
      ],
      (seg) => (seg === 1 ? HINOMARU : AME_IRO),
    ),
  );

  // Dorsal radio antenna mast + taut wire back to fin tip.
  addRadioMastAndWire(exterior, [0, 0.72, 1.08], [0, 1.16, 1.20], [0, 1.50, 4.44], AME_IRO);

  // --- Low-profile WW2 pilot, variant-specific bamboo-green cockpit, eye ---
  exterior.add(buildWW2Pilot(EYE, 0x5c4b32));
  buildWW2Cockpit(cockpit, EYE, interior, AME_IRO, 0.41, 'zero');
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 1.18, 1.18, 1.75, 0, 0.04, -2.55);
  hit('pilot', 0.65, 0.85, 0.95, 0, 0.56, 0.05);
  hit('fuel', 0.95, 0.68, 1.15, 0, -0.06, -1.05);
  hit('wing_L', 5.5, 0.55, 2.1, -3.2, -0.18, -0.15);
  hit('wing_R', 5.5, 0.55, 2.1, 3.2, -0.18, -0.15);
  hit('tail', 4.1, 1.7, 1.6, 0, 0.55, 4.45);
  hit('fuselage', 0.95, 1.0, 5.2, 0, 0.04, 1.65);

  root.add(exterior, cockpit, eye);
  return root;
}
