import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import { add, mat, named, roundel } from './parts';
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
  buildRadiatorPod,
  buildRetractableGear,
  buildTurtledeck,
  buildVerticalAirfoil,
  buildWingRootFillet,
  buildWW2Canopy,
  buildWW2Cockpit,
  rafFinFlash,
  ww2HighUndersideEdge,
  ww2Station,
} from './ww2Parts';

/**
 * Supermarine Spitfire Mk Ia (1939), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: wingspan 11.23 m (±5.615 m), length 9.12 m.
 * Slender egg-section Merlin nose meeting a smooth ogive Sky spinner, curved organic
 * Battle of Britain Dark Earth / Dark Green camo over Sky Type S, true lofted NACA
 * elliptical airfoil wing with flush curved ailerons & flaps, streamlined starboard
 * radiator bath + port oil cooler, 6-stub Merlin ejectors, Type B/A1 roundels, and
 * forward-red RAF fin flash on both sides.
 */

const DARK_EARTH = 0x6b563c;
const DARK_GREEN = 0x435036;
const SKY = 0xbecdb4; // Sky Type S underside, rear band & spinner
const ROUNDEL_BLUE = 0x1b3466;
const ROUNDEL_RED = 0xa82424;
const ROUNDEL_YELLOW = 0xd8a820;
const ROUNDEL_WHITE = 0xf2f0ea;

const EYE = new Vector3(0, 0.85, 0.24);
const WING_Y = -0.34;
const DIHEDRAL = (5.5 * Math.PI) / 180;
const NOSE_Y = 0.06;
const CAMBER = 0.025;

/** Organic RAF "A-Scheme" wave pattern separating Dark Earth and Dark Green. */
function rafCamo(x: number, z: number): number {
  const wave = Math.sin(x * 0.72 + z * 0.65) + 0.55 * Math.cos(x * 1.15 - z * 0.9);
  return wave > 0.05 ? DARK_GREEN : DARK_EARTH;
}

export function createSpitfireMkIa(): Group {
  const root = new Group();
  root.name = 'spitfire-mk1a';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const interior = 0x5c6e58; // RAF cockpit grey-green

  // --- Slender egg-section Merlin fuselage with baked Sky rear band ---
  const fuselage = [
    ww2Station(-3.26, 0.29, -0.22, 0.34, { topTaper: 0.9 }),
    ww2Station(-2.75, 0.36, -0.32, 0.44, { topTaper: 0.92 }),
    ww2Station(-1.95, 0.42, -0.39, 0.50, { topTaper: 0.94 }),
    ww2Station(-1.05, 0.45, -0.44, 0.54),
    ww2Station(-0.42, 0.44, -0.44, 0.46), // dipped for unobstructed cockpit opening
    ww2Station(0.65, 0.42, -0.43, 0.48),
    ww2Station(1.45, 0.37, -0.36, 0.47),
    ww2Station(2.58, 0.28, -0.24, 0.38), // Sky band forward edge
    ww2Station(3.04, 0.23, -0.19, 0.33), // Sky band aft edge
    ww2Station(3.98, 0.13, -0.09, 0.23),
    ww2Station(4.56, 0.05, -0.02, 0.15),
  ];
  exterior.add(
    buildLoftMesh(
      fuselage,
      (seg, edge, midZ, midY, isRight) => {
        if (seg === 7) return SKY; // clean rear fuselage Sky band baked in loft
        if (ww2HighUndersideEdge(edge)) return SKY;
        return rafCamo(isRight ? 0.6 : -0.6, midZ + midY * 2.1);
      },
      { roughness: 0.78, metalness: 0.08 },
    ),
  );

  // Smooth sculpted lower Merlin nose chin carburettor scoop.
  const chinScoop = buildLoftMesh(
    [
      ww2Station(-2.55, 0.09, -0.46, -0.32, { topFullness: 1.2, bottomFullness: 1.2 }),
      ww2Station(-2.15, 0.12, -0.52, -0.34, { topFullness: 1.2, bottomFullness: 1.2 }),
      ww2Station(-1.60, 0.11, -0.46, -0.36, { topFullness: 1.2, bottomFullness: 1.2 }),
    ],
    () => SKY,
    { roughness: 0.76, metalness: 0.08 },
  );
  exterior.add(chinScoop);
  add(exterior, new Mesh(new BoxGeometry(0.14, 0.08, 0.04), mat(0x16181a)), 0, -0.44, -2.55);

  // Six individual angled Merlin ejector exhaust stubs per nose flank.
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    buildExhaustRow(exterior, i, s, s * 0.41, 0.11, -2.62, -1.62, 6, 0x2a2725);
  }

  // --- 3-blade black propeller with smooth ogive Sky spinner (hub z = -3.32) ---
  exterior.add(
    buildProp3Blade({
      position: [0, NOSE_Y, -3.32],
      radius: 1.52,
      spinnerRadius: 0.28,
      spinnerLength: 0.78,
      spinnerColor: SKY,
      bladeColor: 0x1e2022,
      tipColor: ROUNDEL_YELLOW,
      bladeWidth: 0.20,
    }),
  );

  // --- Unmistakable lofted NACA elliptical low wing: 11.23 m span (±5.615 m) ---
  const halfOuter = 5.22; // 0.42 + 5.22 * cos(5.5°) = 5.616 m
  const ellChord = (span: number) => {
    const t = Math.min(0.999, span / halfOuter);
    const mid = -0.06;
    const halfC = 1.08 * Math.sqrt(Math.max(0.01, 1 - t * t));
    // Slightly straighter leading edge & fuller trailing edge like the true Mitchell ellipse.
    return {
      leZ: mid - halfC * 0.92 - Math.sin(t * Math.PI) * 0.05,
      teZ: mid + halfC * 1.08 + Math.sin(t * Math.PI) * 0.04,
      thickness: 0.24 * Math.pow(1 - t * t, 0.42),
    };
  };

  // Centre wing box running through fuselage belly.
  const c0 = ellChord(0);
  const centre = new Group();
  centre.position.y = WING_Y;
  for (const s of [-1, 1] as const) {
    centre.add(
      buildAirfoilWing({
        stations: [
          { span: 0.0, leZ: c0.leZ, teZ: 0.78, thickness: c0.thickness, teThickness: 0.08 },
          { span: 0.42, leZ: c0.leZ, teZ: 0.78, thickness: c0.thickness, teThickness: 0.08 },
        ],
        side: s,
        camber: CAMBER,
        color: ({ isUpper, x, z }) => (isUpper ? rafCamo(x, z) : SKY),
      }),
    );
  }
  exterior.add(centre);

  // Elliptical outer wing stations stopping cleanly along hinge lines over flap/aileron span.
  const spanSamples = [0.0, 0.45, 0.95, 1.50, 2.08, 2.65, 3.25, 3.85, 4.35, 4.65, 4.92, 5.10, 5.22];
  const outerStations: AirfoilStation[] = spanSamples.map((sp) => {
    const e = ellChord(sp);
    const inHinge = sp <= 4.36;
    const flapFrac = sp <= 2.1 ? 0.78 : 0.76;
    const te = inHinge ? e.leZ + (e.teZ - e.leZ) * flapFrac : e.teZ;
    return {
      span: sp,
      leZ: e.leZ,
      teZ: te,
      thickness: Math.max(0.032, e.thickness),
      teThickness: inHinge ? Math.max(0.035, e.thickness * 0.34) : 0.012,
    };
  });

  // Reference station for flush roundel height.
  const discInfo = ellChord(3.25);
  const discSt: AirfoilStation = { span: 3.25, leZ: discInfo.leZ, teZ: discInfo.teZ, thickness: discInfo.thickness };

  for (const s of [-1, 1] as const) {
    const panel = new Group();
    panel.position.set(s * 0.42, WING_Y, 0);
    panel.rotation.z = s * DIHEDRAL;

    panel.add(
      buildAirfoilWing({
        stations: outerStations,
        side: s,
        camber: CAMBER,
        color: ({ isUpper, x, z }) => (isUpper ? rafCamo(x + s * 0.42, z) : SKY),
        roughness: 0.78,
        metalness: 0.08,
      }),
    );

    exterior.add(buildWingRootFillet(s, 0.36, 0.68, WING_Y + 0.03, -1.04, 0.94, DARK_GREEN));

    // Flush curved inboard flaps & outboard ailerons following the elliptical trailing edge.
    const f0 = ellChord(0.05);
    const f1 = ellChord(2.06);
    const fh0 = f0.leZ + (f0.teZ - f0.leZ) * 0.78;
    const fh1 = f1.leZ + (f1.teZ - f1.leZ) * 0.78;
    panel.add(
      buildControlSurface({
        name: `flap_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 0.05, fh0],
        outboard: [s * 2.06, fh1],
        depthIn: f0.teZ - fh0,
        depthOut: f1.teZ - fh1,
        thickIn: f0.thickness * 0.34,
        thickOut: f1.thickness * 0.34,
        y: 0.0,
        topColor: s === 1 ? DARK_EARTH : DARK_GREEN,
        underColor: SKY,
      }),
    );

    const a0 = ellChord(2.14);
    const a1 = ellChord(4.32);
    const ah0 = a0.leZ + (a0.teZ - a0.leZ) * 0.76;
    const ah1 = a1.leZ + (a1.teZ - a1.leZ) * 0.76;
    panel.add(
      buildControlSurface({
        name: `aileron_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 2.14, ah0],
        outboard: [s * 4.32, ah1],
        depthIn: a0.teZ - ah0,
        depthOut: a1.teZ - ah1,
        thickIn: a0.thickness * 0.32,
        thickOut: Math.max(0.032, a1.thickness * 0.32),
        y: 0.0,
        topColor: s === 1 ? DARK_GREEN : DARK_EARTH,
        underColor: SKY,
      }),
    );

    // Asymmetrical under-wing radiators: streamlined starboard bath, port cylindrical oil cooler.
    if (s === 1) {
      const bath = buildRadiatorPod(0.58, 0.32, 1.08, SKY);
      add(panel, bath, 1.12, -0.06, 0.14);
    } else {
      const cooler = buildRadiatorPod(0.30, 0.21, 0.58, SKY);
      add(panel, cooler, -0.98, -0.06, 0.08);
    }

    // Upper Type B roundels & lower Type A roundels conforming to airfoil curvature.
    const topY = airfoilSurfaceY(discSt, 0.40, true, CAMBER) + 0.009;
    const botY = airfoilSurfaceY(discSt, 0.40, false, CAMBER) - 0.009;
    const upperR = roundel([[0.55, ROUNDEL_BLUE], [0.24, ROUNDEL_RED]]);
    upperR.rotation.x = -Math.PI / 2;
    add(panel, upperR, s * 3.12, topY, -0.20);

    const lowerR = roundel([[0.50, ROUNDEL_BLUE], [0.31, ROUNDEL_WHITE], [0.16, ROUNDEL_RED]]);
    lowerR.rotation.x = Math.PI / 2;
    add(panel, lowerR, s * 3.12, botY, -0.20);

    exterior.add(panel);
  }

  // Eight .303 Browning wing machine guns (flush red doped gun-port patches along LE).
  let gunIdx = 1;
  for (const s of [-1, 1] as const) {
    for (const wx of [1.55, 2.02, 2.52, 3.05]) {
      const e = ellChord(wx - 0.42);
      const gx = s * wx;
      const gy = WING_Y + Math.sin(DIHEDRAL) * (wx - 0.42);
      const gz = e.leZ;
      const muzzle = named(new Object3D(), `muzzle_mg_${gunIdx++}`);
      muzzle.position.set(gx, gy, gz - 0.02);
      exterior.add(muzzle);
      add(exterior, new Mesh(new BoxGeometry(0.085, 0.065, 0.045), mat(ROUNDEL_RED)), gx, gy, gz + 0.015);
    }
  }

  // Wingtip navigation lights & port pitot boom.
  const tipY = WING_Y + Math.sin(DIHEDRAL) * halfOuter;
  addNavLights(exterior, [-5.60, tipY, -0.06], [5.60, tipY, -0.06], {
    start: [-3.95, WING_Y + Math.sin(DIHEDRAL) * 3.53 - 0.11, -0.45],
    end: [-3.95, WING_Y + Math.sin(DIHEDRAL) * 3.53 - 0.11, -0.92],
  });

  // --- Elliptical-tip airfoil tailplane, rounded teardrop fin & rudder (TE z = 5.08 -> 9.12 m) ---
  const tail = new Group();
  tail.position.set(0, 0.10, 0);
  const hTailStations: AirfoilStation[] = [
    { span: 0.0, leZ: 3.88, teZ: 4.44, thickness: 0.10, teThickness: 0.048 },
    { span: 1.05, leZ: 3.94, teZ: 4.44, thickness: 0.075, teThickness: 0.036 },
    { span: 1.48, leZ: 4.08, teZ: 4.54, thickness: 0.048, teThickness: 0.014 },
    { span: 1.66, leZ: 4.24, teZ: 4.46, thickness: 0.026, teThickness: 0.01 },
  ];
  for (const s of [-1, 1] as const) {
    tail.add(
      buildAirfoilWing({
        stations: hTailStations,
        side: s,
        camber: 0,
        color: ({ isUpper, x, z }) => (isUpper ? rafCamo(x, z) : SKY),
      }),
    );
    tail.add(
      buildControlSurface({
        name: `elevator_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 0.08, 4.44],
        outboard: [s * 1.46, 4.44],
        depthIn: 0.36,
        depthOut: 0.24,
        thickIn: 0.046,
        thickOut: 0.028,
        y: 0.0,
        topColor: DARK_EARTH,
        underColor: SKY,
      }),
    );
  }
  exterior.add(tail);

  exterior.add(
    buildVerticalAirfoil(
      [
        { y: 0.04, leZ: 3.44, teZ: 4.56, thickness: 0.12, teThickness: 0.056 },
        { y: 0.72, leZ: 3.86, teZ: 4.56, thickness: 0.09, teThickness: 0.046 },
        { y: 1.24, leZ: 4.14, teZ: 4.56, thickness: 0.06, teThickness: 0.034 },
        { y: 1.44, leZ: 4.32, teZ: 4.56, thickness: 0.034, teThickness: 0.02 },
      ],
      DARK_EARTH,
    ),
  );
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.02, 4.56);
  rudder.add(
    buildVerticalAirfoil(
      [
        { y: 0.0, leZ: -0.02, teZ: 0.44, thickness: 0.058, teThickness: 0.012 },
        { y: 0.62, leZ: -0.02, teZ: 0.52, thickness: 0.052, teThickness: 0.012 },
        { y: 1.16, leZ: -0.02, teZ: 0.42, thickness: 0.038, teThickness: 0.01 },
        { y: 1.40, leZ: -0.02, teZ: 0.18, thickness: 0.022, teThickness: 0.01 },
      ],
      DARK_GREEN,
    ),
  );
  exterior.add(rudder);

  // RAF fin flash (red stripe ALWAYS forward on both sides!).
  for (const s of [-1, 1] as const) {
    const flash = rafFinFlash(0.42, 0.56, s);
    flash.rotation.y = (s * Math.PI) / 2;
    add(exterior, flash, s * 0.052, 0.58, 4.28);
  }

  // Flush fuselage Type A1 roundels ahead of Sky band.
  for (const s of [-1, 1] as const) {
    const r = roundel([
      [0.37, ROUNDEL_YELLOW],
      [0.30, ROUNDEL_BLUE],
      [0.19, ROUNDEL_WHITE],
      [0.09, ROUNDEL_RED],
    ]);
    r.rotation.y = (s * Math.PI) / 2;
    add(exterior, r, s * 0.35, 0.07, 1.98);
  }

  // --- Narrow-track outward-splaying landing gear (matches spec gear exactly) ---
  exterior.add(
    buildRetractableGear({
      mainWheel: [0.88, -1.68, -0.95],
      mainRoot: [0.58, -0.26, -0.92],
      wheelRadius: 0.30,
      wheelWidth: 0.15,
      tail: [0, -0.56, 4.78],
      tailRoot: [0, -0.02, 4.38],
      tailWheelRadius: 0.10,
      doorColor: SKY,
      strutColor: 0x6f767a,
      hubColor: 0x5c6266,
    }),
  );

  // --- Early Mk I framed canopy + streamlined razorback turtledeck ---
  exterior.add(
    buildWW2Canopy({
      stations: [
        { z: -0.44, hw: 0.35, yBase: 0.44, yTop: 0.55, arch: 'round' },
        { z: -0.14, hw: 0.37, yBase: 0.46, yTop: 0.93, arch: 'round' },
        { z: 0.24, hw: 0.37, yBase: 0.46, yTop: 0.95, arch: 'round' },
        { z: 0.68, hw: 0.34, yBase: 0.46, yTop: 0.90, arch: 'round' },
        { z: 1.06, hw: 0.29, yBase: 0.45, yTop: 0.78, arch: 'round' },
      ],
      frameColor: DARK_GREEN,
      glassColor: 0x9ec6d8,
      opacity: 0.36,
      frameRadius: 0.015,
      hoopIndices: [0, 1, 2, 3, 4],
    }),
  );
  exterior.add(
    buildTurtledeck(
      [
        { z: 1.04, hw: 0.28, yBase: 0.45, yTop: 0.76, arch: 'round' },
        { z: 1.85, hw: 0.21, yBase: 0.39, yTop: 0.59, arch: 'round' },
        { z: 2.58, hw: 0.15, yBase: 0.34, yTop: 0.44, arch: 'round' },
        { z: 3.04, hw: 0.10, yBase: 0.30, yTop: 0.36, arch: 'round' },
        { z: 3.22, hw: 0.08, yBase: 0.28, yTop: 0.32, arch: 'round' },
      ],
      (seg) => (seg === 2 ? SKY : DARK_EARTH),
    ),
  );

  // Raked radio antenna mast + taut wire back to fin tip.
  addRadioMastAndWire(exterior, [0, 0.70, 1.12], [0, 1.14, 1.30], [0, 1.40, 4.38], DARK_EARTH);

  // --- Pilot, RAF spade-grip cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4b3b2a));
  buildWW2Cockpit(cockpit, EYE, interior, DARK_GREEN, 0.38, 'spitfire');
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.96, 1.06, 2.25, 0, 0.06, -2.25);
  hit('pilot', 0.62, 0.85, 0.90, 0, 0.56, 0.22);
  hit('fuel', 0.86, 0.68, 1.05, 0, 0.02, -0.78);
  hit('wing_L', 5.2, 0.55, 2.1, -3.0, -0.18, -0.1);
  hit('wing_R', 5.2, 0.55, 2.1, 3.0, -0.18, -0.1);
  hit('tail', 3.4, 1.65, 1.5, 0, 0.55, 4.45);
  hit('fuselage', 0.90, 0.98, 4.9, 0, 0.04, 1.85);

  root.add(exterior, cockpit, eye);
  return root;
}
