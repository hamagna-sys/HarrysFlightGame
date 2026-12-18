import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Vector3 } from 'three';
import { add, bar, mat, named, roundel } from './parts';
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
  ww2Station,
  ww2UndersideEdge,
} from './ww2Parts';

/**
 * Supermarine Spitfire Mk Ia (Battle of Britain, 1940), matched to classic
 * X4009 / P9386 side profiles (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: wingspan 11.23 m (±5.615 m), length 9.12 m.
 * Features: short matte-black bullet spinner, deep rounded Sky chin cowl sweeping
 * back under a flat-topped Merlin nose, 3-piece Mk I canopy (angled windscreen,
 * clear blown sliding hood, flush rectangular rear glazing), straight flat dorsal
 * spine tapering to a vertical aerial mast, broad semicircular D-shaped fin/rudder
 * with tall forward-red fin flash, big fuselage Type A1 roundel, low Sky belly line,
 * organic A-scheme Dark Earth / Dark Green camo, and silky-smooth elliptical wing.
 */

const DARK_EARTH = 0x6b563c;
const DARK_GREEN = 0x435036;
const SKY = 0xbecdb4; // Sky Type S underside & deep chin cowl
const ROUNDEL_BLUE = 0x1b3466;
const ROUNDEL_RED = 0xa82424;
const ROUNDEL_YELLOW = 0xd8a820;
const ROUNDEL_WHITE = 0xf2f0ea;
const BLACK_SPINNER = 0x1f2123;

const EYE = new Vector3(0, 0.86, 0.08);
const WING_Y = -0.34;
const DIHEDRAL = (5.5 * Math.PI) / 180;
const NOSE_Y = 0.08;
const CAMBER = 0.025;

/** Authentic broad flowing RAF "A-Scheme" camouflage lobes (Dark Earth & Dark Green). */
function rafWingCamo(x: number, z: number): number {
  const u = Math.abs(x) * 0.62;
  const band = Math.sin(u + z * 1.15 * (x >= 0 ? 1 : -0.85) + 0.4);
  return band > 0.05 ? DARK_GREEN : DARK_EARTH;
}

function rafFuselageCamo(z: number, midY: number, isRight: boolean): number {
  const wave = Math.sin(z * 0.82 + midY * 1.9 + (isRight ? 0.25 : -0.55));
  return wave > 0.05 ? DARK_GREEN : DARK_EARTH;
}

export function createSpitfireMkIa(): Group {
  const root = new Group();
  root.name = 'spitfire-mk1a';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const interior = 0x5c6e58; // RAF cockpit grey-green

  // --- Authentic Spitfire Mk Ia fuselage (flat-topped Merlin nose, deep curved Sky chin cowl,
  //     straight nearly horizontal dorsal spine, low Sky belly line — matching X4009 / P9386) ---
  const fuselage = [
    ww2Station(-3.32, 0.31, -0.22, 0.37, { topTaper: 0.90, bottomFullness: 0.95 }), // tight behind black bullet spinner
    ww2Station(-2.90, 0.38, -0.38, 0.44, { topTaper: 0.91, bottomFullness: 0.92 }), // deep rounded Sky chin curve
    ww2Station(-2.22, 0.43, -0.49, 0.49, { topTaper: 0.92, bottomFullness: 0.95 }), // full rounded belly cowl
    ww2Station(-1.35, 0.45, -0.52, 0.52, { topTaper: 0.93 }), // flat-topped fuel tank deck
    ww2Station(-0.56, 0.45, -0.50, 0.48), // dipped slightly at cockpit opening
    ww2Station(0.45, 0.43, -0.46, 0.48), // aft cockpit sill
    ww2Station(1.30, 0.39, -0.39, 0.48), // straight spine past mast
    ww2Station(2.25, 0.32, -0.30, 0.46), // gentle taper
    ww2Station(3.25, 0.23, -0.20, 0.42), // stays full right up to tailplane
    ww2Station(4.02, 0.14, -0.10, 0.34), // smooth tailcone
    ww2Station(4.56, 0.06, -0.02, 0.22), // sternpost
  ];
  exterior.add(
    buildLoftMesh(
      fuselage,
      (_seg, edge, midZ, midY, isRight) => {
        // Low Sky belly line matching the reference profiles (curves higher under the chin cowl!).
        const isChinBelly = midZ < -2.1 && (edge === 11 || edge === 0 || edge === 10 || edge === 1 || edge === 9);
        if (ww2UndersideEdge(edge) || isChinBelly) return SKY;
        return rafFuselageCamo(midZ, midY, isRight);
      },
      { roughness: 0.72, metalness: 0.08 },
    ),
  );

  // Subtle recessed chin carburettor intake scoop directly beneath wing leading edge root.
  const chinScoop = buildLoftMesh(
    [
      ww2Station(-2.12, 0.09, -0.54, -0.42, { topFullness: 1.2, bottomFullness: 1.2 }),
      ww2Station(-1.72, 0.11, -0.59, -0.44, { topFullness: 1.2, bottomFullness: 1.2 }),
      ww2Station(-1.26, 0.10, -0.54, -0.45, { topFullness: 1.2, bottomFullness: 1.2 }),
    ],
    () => SKY,
    { roughness: 0.74, metalness: 0.08 },
  );
  exterior.add(chinScoop);
  add(exterior, new Mesh(new BoxGeometry(0.14, 0.075, 0.04), mat(0x16181a)), 0, -0.51, -2.12);

  // Tight recessed triple-stack Merlin exhausts in dark bronze-steel (matching X4009 / P9386).
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.055, 0.085, 1.06), mat(0x1c1a18)), s * 0.415, 0.12, -2.14);
    buildExhaustRow(exterior, i, s, s * 0.435, 0.12, -2.62, -1.66, 6, 0x3b3126);
  }

  // --- 3-blade black prop with short blunt matte-black bullet spinner (matches references!) ---
  exterior.add(
    buildProp3Blade({
      position: [0, NOSE_Y, -3.38],
      radius: 1.50,
      spinnerRadius: 0.32,
      spinnerLength: 0.58,
      spinnerColor: BLACK_SPINNER,
      spinnerBandColor: 0x181a1c,
      bladeColor: 0x1a1c1e,
      tipColor: ROUNDEL_YELLOW,
      bladeWidth: 0.21,
    }),
  );

  // --- Silky-smooth lofted NACA elliptical low wing: 11.23 m span (±5.615 m) ---
  const halfOuter = 5.22; // 0.42 + 5.22 * cos(5.5°) = 5.616 m
  const ellChord = (span: number) => {
    const t = Math.min(0.999, span / halfOuter);
    const mid = -0.06;
    const halfC = 1.09 * Math.sqrt(Math.max(0.012, 1 - t * t));
    return {
      leZ: mid - halfC * 0.88 - Math.sin(t * Math.PI) * 0.06,
      teZ: mid + halfC * 1.12 + Math.sin(t * Math.PI) * 0.05,
      thickness: 0.24 * Math.pow(1 - t * t, 0.40),
    };
  };

  // Centre wing box running cleanly through the fuselage belly.
  const c0 = ellChord(0);
  const centre = new Group();
  centre.position.y = WING_Y;
  for (const s of [-1, 1] as const) {
    centre.add(
      buildAirfoilWing({
        stations: [
          { span: 0.0, leZ: c0.leZ, teZ: c0.teZ, thickness: c0.thickness, teThickness: 0.014 },
          { span: 0.42, leZ: c0.leZ, teZ: c0.teZ, thickness: c0.thickness, teThickness: 0.014 },
        ],
        side: s,
        camber: CAMBER,
        color: ({ isUpper, x, z }) => (isUpper ? rafWingCamo(x, z) : SKY),
      }),
    );
  }
  exterior.add(centre);

  const spanSamples = [
    0.0, 0.45, 0.95, 1.50, 2.08, 2.65, 3.25, 3.85, 4.30, 4.62, 4.86, 5.02, 5.14, 5.22,
  ];
  const outerStations: AirfoilStation[] = spanSamples.map((sp) => {
    const e = ellChord(sp);
    return {
      span: sp,
      leZ: e.leZ,
      teZ: e.teZ - (sp <= 4.30 ? 0.02 : 0.0),
      thickness: Math.max(0.028, e.thickness),
      teThickness: 0.012,
    };
  });

  const discInfo = ellChord(3.12);
  const discSt: AirfoilStation = { span: 3.12, leZ: discInfo.leZ, teZ: discInfo.teZ, thickness: discInfo.thickness };

  for (const s of [-1, 1] as const) {
    const panel = new Group();
    panel.position.set(s * 0.42, WING_Y, 0);
    panel.rotation.z = s * DIHEDRAL;

    panel.add(
      buildAirfoilWing({
        stations: outerStations,
        side: s,
        camber: CAMBER,
        color: ({ isUpper, x, z }) => (isUpper ? rafWingCamo(x + s * 0.42, z) : SKY),
        roughness: 0.72,
        metalness: 0.08,
      }),
    );

    exterior.add(buildWingRootFillet(s, 0.36, 0.70, WING_Y + 0.04, -1.04, 1.02, DARK_GREEN));

    const f0 = ellChord(0.04);
    const f1 = ellChord(2.04);
    const fh0 = f0.leZ + (f0.teZ - f0.leZ) * 0.80;
    const fh1 = f1.leZ + (f1.teZ - f1.leZ) * 0.80;
    panel.add(
      buildControlSurface({
        name: `flap_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 0.04, fh0],
        outboard: [s * 2.04, fh1],
        depthIn: f0.teZ - fh0,
        depthOut: f1.teZ - fh1,
        thickIn: Math.max(0.04, f0.thickness * 0.32),
        thickOut: Math.max(0.036, f1.thickness * 0.32),
        y: 0.0,
        topColor: s === 1 ? DARK_EARTH : DARK_GREEN,
        underColor: SKY,
      }),
    );

    const a0 = ellChord(2.08);
    const a1 = ellChord(4.26);
    const ah0 = a0.leZ + (a0.teZ - a0.leZ) * 0.78;
    const ah1 = a1.leZ + (a1.teZ - a1.leZ) * 0.78;
    panel.add(
      buildControlSurface({
        name: `aileron_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 2.08, ah0],
        outboard: [s * 4.26, ah1],
        depthIn: a0.teZ - ah0,
        depthOut: a1.teZ - ah1,
        thickIn: Math.max(0.034, a0.thickness * 0.30),
        thickOut: Math.max(0.024, a1.thickness * 0.28),
        y: 0.0,
        topColor: s === 1 ? DARK_GREEN : DARK_EARTH,
        underColor: SKY,
      }),
    );

    // Tucked flat-bottomed Sky radiator bath (starboard) & compact oil cooler (port),
    // closely matching X4009 / P9386 side profiles.
    if (s === 1) {
      const bath = buildRadiatorPod(0.50, 0.22, 0.98, SKY);
      add(panel, bath, 1.05, -0.04, 0.16);
    } else {
      const cooler = buildRadiatorPod(0.28, 0.16, 0.54, SKY);
      add(panel, cooler, -0.95, -0.04, 0.12);
    }

    // Upper Type B roundels & lower Type A roundels conforming cleanly ahead of aileron seam.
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

  // Eight .303 Browning wing machine guns (red doped gun-port patches along leading edge).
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

  // --- Elliptical horizontal tailplane & iconic semicircular D-shaped fin/rudder ---
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const hTailStations: AirfoilStation[] = [
    { span: 0.0, leZ: 3.82, teZ: 4.46, thickness: 0.10, teThickness: 0.014 },
    { span: 0.65, leZ: 3.88, teZ: 4.48, thickness: 0.086, teThickness: 0.014 },
    { span: 1.18, leZ: 4.02, teZ: 4.54, thickness: 0.065, teThickness: 0.012 },
    { span: 1.50, leZ: 4.18, teZ: 4.52, thickness: 0.042, teThickness: 0.012 },
    { span: 1.66, leZ: 4.30, teZ: 4.44, thickness: 0.024, teThickness: 0.01 },
  ];
  for (const s of [-1, 1] as const) {
    tail.add(
      buildAirfoilWing({
        stations: hTailStations,
        side: s,
        camber: 0,
        color: ({ isUpper, x, z }) => (isUpper ? rafWingCamo(x, z) : SKY),
      }),
    );
    tail.add(
      buildControlSurface({
        name: `elevator_${s < 0 ? 'L' : 'R'}`,
        inboard: [s * 0.08, 4.44],
        outboard: [s * 1.44, 4.44],
        depthIn: 0.36,
        depthOut: 0.22,
        thickIn: 0.042,
        thickOut: 0.024,
        y: 0.0,
        topColor: DARK_EARTH,
        underColor: SKY,
      }),
    );
  }
  exterior.add(tail);

  // Iconic broad semicircular D-shaped Spitfire vertical fin & bulbous rounded rudder
  // (matching X4009 / P9386 side profiles; TE z = 5.14 -> length ~9.10 m).
  exterior.add(
    buildVerticalAirfoil(
      [
        { y: 0.14, leZ: 3.55, teZ: 4.54, thickness: 0.13, teThickness: 0.058 },
        { y: 0.48, leZ: 3.84, teZ: 4.54, thickness: 0.11, teThickness: 0.054 },
        { y: 0.88, leZ: 3.98, teZ: 4.54, thickness: 0.086, teThickness: 0.048 },
        { y: 1.24, leZ: 4.16, teZ: 4.54, thickness: 0.06, teThickness: 0.036 },
        { y: 1.44, leZ: 4.38, teZ: 4.54, thickness: 0.034, teThickness: 0.02 },
      ],
      DARK_GREEN,
    ),
  );
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.02, 4.54);
  rudder.add(
    buildVerticalAirfoil(
      [
        { y: -0.06, leZ: -0.02, teZ: 0.36, thickness: 0.056, teThickness: 0.012 }, // rounded bottom overhang
        { y: 0.18, leZ: -0.02, teZ: 0.56, thickness: 0.058, teThickness: 0.012 },
        { y: 0.62, leZ: -0.02, teZ: 0.60, thickness: 0.054, teThickness: 0.012 },
        { y: 1.06, leZ: -0.02, teZ: 0.50, thickness: 0.044, teThickness: 0.012 },
        { y: 1.32, leZ: -0.02, teZ: 0.34, thickness: 0.030, teThickness: 0.01 },
        { y: 1.46, leZ: -0.02, teZ: 0.12, thickness: 0.018, teThickness: 0.01 },
      ],
      (seg) => (seg <= 1 ? DARK_EARTH : DARK_GREEN),
    ),
  );
  exterior.add(rudder);

  // Tall bold RAF fin flash spanning from tailplane up toward crown (red ALWAYS forward!).
  for (const s of [-1, 1] as const) {
    const flash = rafFinFlash(0.42, 0.90, s);
    flash.rotation.y = (s * Math.PI) / 2;
    add(exterior, flash, s * 0.062, 0.72, 4.30);
  }

  // Prominent Battle of Britain fuselage Type A1 roundel (yellow/blue/white/red).
  for (const s of [-1, 1] as const) {
    const r = roundel([
      [0.44, ROUNDEL_YELLOW],
      [0.36, ROUNDEL_BLUE],
      [0.23, ROUNDEL_WHITE],
      [0.11, ROUNDEL_RED],
    ]);
    r.rotation.y = (s * Math.PI) / 2;
    add(exterior, r, s * 0.39, 0.07, 1.66);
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
      strutColor: 0xc2c8cc,
      hubColor: 0x9ea6aa,
    }),
  );

  // --- Authentic 3-piece Spitfire Mk I canopy (matching X4009 / P9386 side profiles!) ---
  // 1) Angled windscreen + 2) Blown rounded sliding hood (stands slightly proud!)
  exterior.add(
    buildWW2Canopy({
      stations: [
        { z: -0.62, hw: 0.30, yBase: 0.50, yTop: 0.56, arch: 'round' }, // base of angled windscreen
        { z: -0.24, hw: 0.33, yBase: 0.48, yTop: 0.89, arch: 'round' }, // windscreen frame top
        { z: 0.02, hw: 0.34, yBase: 0.48, yTop: 0.94, arch: 'round' }, // blown hood crest!
        { z: 0.32, hw: 0.33, yBase: 0.48, yTop: 0.90, arch: 'round' }, // blown hood rear arch
      ],
      frameColor: DARK_GREEN,
      glassColor: 0xb4d6e4,
      opacity: 0.30,
      frameRadius: 0.011,
      hoopIndices: [0, 1, 3],
      railIndices: [0, 6],
    }),
  );
  // 3) Flush fixed rear transparency panels (straight flat top line meeting dorsal spine!).
  const rearGlassMat = mat(0xb4d6e4, {
    roughness: 0.08,
    metalness: 0.45,
    transparent: true,
    opacity: 0.34,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  for (const s of [-1, 1] as const) {
    const sidePane = new Mesh(new PlaneGeometry(0.46, 0.25), rearGlassMat);
    sidePane.rotation.y = (s * Math.PI) / 2;
    add(exterior, sidePane, s * 0.315, 0.65, 0.55);
  }
  // Thin straight top spine cap over rear glazing + rear bulkhead vertical frame bars.
  add(exterior, new Mesh(new BoxGeometry(0.62, 0.026, 0.48), mat(DARK_GREEN)), 0, 0.78, 0.55);
  for (const s of [-1, 1] as const) {
    exterior.add(bar(new Vector3(s * 0.315, 0.48, 0.78), new Vector3(s * 0.315, 0.78, 0.78), 0.012, mat(DARK_GREEN), 5));
  }

  // Straight flat dorsal turtledeck running smoothly from rear glazing back to vertical fin root.
  exterior.add(
    buildTurtledeck(
      [
        { z: 0.78, hw: 0.31, yBase: 0.47, yTop: 0.79, arch: 'round' },
        { z: 1.65, hw: 0.26, yBase: 0.43, yTop: 0.71, arch: 'round' },
        { z: 2.65, hw: 0.19, yBase: 0.36, yTop: 0.57, arch: 'round' },
        { z: 3.45, hw: 0.12, yBase: 0.30, yTop: 0.44, arch: 'round' },
        { z: 3.92, hw: 0.07, yBase: 0.26, yTop: 0.34, arch: 'round' },
      ],
      (seg) => (seg === 1 ? DARK_EARTH : DARK_GREEN),
    ),
  );

  // Straight vertical aerial mast (characteristic of early Spitfire Mk Ia!) + wire to fin tip.
  addRadioMastAndWire(exterior, [0, 0.76, 1.00], [0, 1.24, 1.00], [0, 1.46, 4.44], DARK_EARTH);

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
