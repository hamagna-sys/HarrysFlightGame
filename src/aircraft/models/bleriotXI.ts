import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab } from './parts';
import { buildCockpit, buildGunnerRing, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Blériot XI-2 Military (1911–1914), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 10.35 m (±5.175 m), length 8.48 m (propeller tip z = -2.28 m
 * to rudder trailing edge z = +6.20 m).
 * Iconic pioneer monoplane silhouette:
 *   - Forward fuselage wrapped in warm cream linen, tapering into an unmistakable
 *     OPEN wire-braced ash wood lattice truss all the way to the tail!
 *   - Half-cowled 7-cylinder Gnome 7 Gamma rotary engine + 2-blade walnut Chauvière propeller.
 *   - Iconic Blériot "birdcage" wide-track castering undercarriage with twin vertical columns,
 *     crossbeams, trailing caster arms, and spoked wheels.
 *   - Tall pyramidal dorsal cabane mast + under-fuselage pylon with radiating fan of
 *     warping/flying/landing rigging wires to the broad round-tipped monoplane wings.
 *   - Tandem open cockpits: pilot forward, observer aft with flexible rear light MG/carbine
 *     (`gunner_1`, `gun_ring_1`, `gun_pivot_1`) + 4×10 kg early light bombs.
 */

const LINEN = 0xe7dcbf; // warm unbleached cream linen
const LINEN_UNDER = 0xd2c4a0;
const COWL = 0xb4b8bc; // spun aluminium half-cowling
const WOOD = 0x9b6d3a; // ash wood truss longerons & struts
const STEEL = 0x2c2c2c;
const FR_BLUE = 0x1f3a8a;
const FR_RED = 0xb42a2a;
const WHITE = 0xf1efe8;

const HALF_SPAN = 5.175; // 10.35 m wingspan
const WING_Y = 0.28;
const WING_T = 0.062;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.08;
const HINGE_Z = 5.45;
/** Pilot sits forward between the monoplane wings. */
const EYE = new Vector3(0, 0.78, -0.32);
/** Observer sits aft in the tandem cockpit. */
const GUNNER_Z = 0.68;

export function createBleriotXI(): Group {
  const root = new Group();
  root.name = 'bleriot-xi';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const linen = mat(LINEN);
  const linenUnder = mat(LINEN_UNDER, { emissive: 0x353024 });
  const cowlMat = mat(COWL, { metalness: 0.52, roughness: 0.36 });
  const wood = mat(WOOD, { roughness: 0.66 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Forward fabric-covered fuselage box (z = -1.94 to +1.08) ---
  const fuselage: LoftStation[] = [
    station(-1.94, 0.34, -0.26, 0.34),
    station(-1.10, 0.37, -0.30, 0.38),
    station(0.45, 0.37, -0.29, 0.38),
    station(1.08, 0.34, -0.26, 0.35),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? COWL : undersideEdge(edge) ? LINEN_UNDER : LINEN));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // --- Signature OPEN ash-wood box-truss rear fuselage (z = +1.08 to HINGE_Z = +5.45) ---
  const stationsZ = [1.08, 1.95, 2.82, 3.70, 4.58, HINGE_Z];
  const trussHW = (z: number) => 0.34 - (0.31 * (z - 1.08)) / (HINGE_Z - 1.08);
  const trussTop = (z: number) => 0.35 - (0.20 * (z - 1.08)) / (HINGE_Z - 1.08);
  const trussBot = (z: number) => -0.26 + (0.24 * (z - 1.08)) / (HINGE_Z - 1.08);
  for (let i = 0; i < stationsZ.length; i++) {
    const z0 = stationsZ[i];
    const w0 = trussHW(z0);
    const t0 = trussTop(z0);
    const b0 = trussBot(z0);
    // Vertical & horizontal cross-frame struts at each station.
    for (const s of [-1, 1]) {
      exterior.add(bar(new Vector3(s * w0, b0, z0), new Vector3(s * w0, t0, z0), 0.022, wood, 5));
    }
    exterior.add(bar(new Vector3(-w0, t0, z0), new Vector3(w0, t0, z0), 0.020, wood, 5));
    exterior.add(bar(new Vector3(-w0, b0, z0), new Vector3(w0, b0, z0), 0.020, wood, 5));

    if (i < stationsZ.length - 1) {
      const z1 = stationsZ[i + 1];
      const w1 = trussHW(z1);
      const t1 = trussTop(z1);
      const b1 = trussBot(z1);
      for (const s of [-1, 1]) {
        // Four main longerons tapering aft.
        exterior.add(bar(new Vector3(s * w0, t0, z0), new Vector3(s * w1, t1, z1), 0.028, wood, 5));
        exterior.add(bar(new Vector3(s * w0, b0, z0), new Vector3(s * w1, b1, z1), 0.028, wood, 5));
        // Side X-bracing wires.
        exterior.add(bar(new Vector3(s * w0, t0, z0), new Vector3(s * w1, b1, z1), 0.006, wire, 3));
        exterior.add(bar(new Vector3(s * w0, b0, z0), new Vector3(s * w1, t1, z1), 0.006, wire, 3));
      }
      // Top diagonal wire bracing (seen clearly from above/chase camera).
      exterior.add(bar(new Vector3(-w0, t0, z0), new Vector3(w1, t1, z1), 0.006, wire, 3));
      exterior.add(bar(new Vector3(w0, t0, z0), new Vector3(-w1, t1, z1), 0.006, wire, 3));
    }
  }

  // --- Forward pilot cockpit opening, leather rim & windscreen ---
  const pilotZ = EYE.z + 0.08;
  const pilotHole = new Mesh(new CircleGeometry(0.28, 14), mat(0x151310));
  pilotHole.rotation.x = -Math.PI / 2;
  add(exterior, pilotHole, 0, 0.384, pilotZ);
  const pilotRim = new Mesh(new RingGeometry(0.28, 0.33, 14), leather);
  pilotRim.rotation.x = -Math.PI / 2;
  add(exterior, pilotRim, 0, 0.388, pilotZ);

  const screen = new Mesh(
    new BoxGeometry(0.28, 0.11, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.34, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, 0.46, pilotZ - 0.30);

  // --- Rear observer cockpit & lightweight flexible rear mount (`gunner_1`) ---
  const obsHole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  obsHole.rotation.x = -Math.PI / 2;
  add(exterior, obsHole, 0, 0.376, GUNNER_Z);
  const rearTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, 0.39, GUNNER_Z),
    facing: 'rear',
    label: 'Observer Gun',
    yawHalfArc: 135,
    pitchMin: -20,
    pitchMax: 75,
    ringRadius: 0.31,
    twin: false,
    jacket: 0x453524,
    steel,
  });
  exterior.add(rearTurret.visual);
  root.add(rearTurret.anchor);

  // --- Open horseshoe aluminium cowling, 7-cyl Gnome rotary & walnut Chauvière prop ---
  add(exterior, new Mesh(new CylinderGeometry(0.40, 0.39, 0.26, 16, 1, false, -Math.PI * 0.72, Math.PI * 1.44).rotateX(Math.PI / 2), cowlMat), 0, NOSE_Y, -2.02);
  add(exterior, new Mesh(new CircleGeometry(0.32, 16), mat(0x161616)), 0, NOSE_Y, -2.14).rotation.y = Math.PI;
  const cylMat = mat(0x323232, { metalness: 0.6, roughness: 0.38 });
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7;
    const cyl = new Mesh(new CylinderGeometry(0.038, 0.040, 0.27, 6), cylMat);
    cyl.position.set(Math.cos(a) * 0.15, NOSE_Y + Math.sin(a) * 0.15, -2.09);
    cyl.rotation.z = a - Math.PI / 2;
    exterior.add(cyl);
  }
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.34, -2.02);
  exterior.add(exhaust);

  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.24);
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.075, 0.095, 0.12, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.02);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.15, 1.12, 0.042), wood);
    blade.position.y = sign * 0.62;
    blade.rotation.y = -0.24 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.18, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Broad round-tipped monoplane wings (10.35 m -> ±5.175 m) ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * 0.36, WING_Y, 0);
    const L = HALF_SPAN - 0.36;
    const outline: [number, number][] = [
      [0, 1.16], [s * (L - 0.56), 1.16], [s * (L - 0.14), 0.90], [s * L, 0.42],
      [s * L, -0.44], [s * (L - 0.28), -0.82], [s * (L - 2.08), -0.82],
      [s * (L - 2.08), -1.16], [0, -1.16],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, linen, linenUnder);
    // Wing-warping control surface hinges represented as outer ailerons.
    half.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.98, 0.34, s * (L - 1.12), 0, 0.82, linen, linenUnder, 0.040));
    const r = frRoundel(0.68);
    r.rotation.x = -Math.PI / 2;
    add(half, r, s * (L - 1.25), WING_T / 2 + 0.004, -0.10);
    const u = frRoundel(0.64);
    u.rotation.x = Math.PI / 2;
    add(half, u, s * (L - 1.25), UNDER_Y, -0.10);
    exterior.add(half);
  }

  // --- Tall pyramidal dorsal cabane mast + lower pylon + radiating rigging wires ---
  const pylonTop = new Vector3(0, 1.48, -0.78);
  const pylonBot = new Vector3(0, -1.12, -0.68);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.35, 0.38, -1.18), pylonTop, 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.35, 0.38, -0.36), pylonTop, 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.35, -0.28, -1.12), new Vector3(s * 0.56, pylonBot.y, pylonBot.z), 0.024, wood));
    exterior.add(bar(new Vector3(s * 0.35, -0.28, -0.22), new Vector3(s * 0.56, pylonBot.y, pylonBot.z), 0.024, wood));

    // Landing & warping wires fanning from pylon top to upper wing spars.
    for (const wx of [1.85, 3.35, 4.45]) {
      exterior.add(bar(pylonTop, new Vector3(s * wx, WING_Y + 0.04, -0.58), 0.007, wire, 3));
      exterior.add(bar(pylonTop, new Vector3(s * wx, WING_Y + 0.04, 0.52), 0.007, wire, 3));
      // Flying wires from lower undercarriage beam to underside spars.
      exterior.add(bar(new Vector3(s * 0.56, pylonBot.y, pylonBot.z), new Vector3(s * wx, WING_Y - 0.04, -0.58), 0.007, wire, 3));
      exterior.add(bar(new Vector3(s * 0.56, pylonBot.y, pylonBot.z), new Vector3(s * wx, WING_Y - 0.04, 0.52), 0.007, wire, 3));
    }
  }

  // --- Classic Blériot "birdcage" wide-track castering undercarriage ---
  // Matches spec gear.mainWheel [0.84, -1.52, -1.24].
  const TRACK = 0.84;
  const AXLE_Y = -1.20;
  const COL_Z = -1.32;
  exterior.add(bar(new Vector3(-TRACK, 0.34, COL_Z), new Vector3(TRACK, 0.34, COL_Z), 0.032, wood, 6));
  exterior.add(bar(new Vector3(-TRACK, -0.82, COL_Z), new Vector3(TRACK, -0.82, COL_Z), 0.032, wood, 6));
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * TRACK, 0.34, COL_Z), new Vector3(s * TRACK, AXLE_Y, COL_Z), 0.030, steel, 6));
    // Trailing caster arm holding the wheel axle slightly aft of column.
    exterior.add(bar(new Vector3(s * TRACK, -0.82, COL_Z), new Vector3(s * TRACK, AXLE_Y, -1.24), 0.024, steel, 5));
    // Diagonal brace back to fuselage lower longeron.
    exterior.add(bar(new Vector3(s * TRACK, -0.82, COL_Z), new Vector3(s * 0.35, -0.28, -0.45), 0.024, steel, 5));
    add(exterior, new Mesh(new CylinderGeometry(0.32, 0.32, 0.09, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * TRACK, AXLE_Y, -1.24);
    add(exterior, new Mesh(new CylinderGeometry(0.24, 0.24, 0.10, 14).rotateZ(Math.PI / 2), linen), s * TRACK, AXLE_Y, -1.24);
  }
  // Twin rear cane tail-hoop skid matching spec gear.tail [0, -0.62, 4.92].
  exterior.add(bar(new Vector3(-0.08, -0.06, 4.58), new Vector3(0, -0.60, 4.92), 0.020, wood, 5));
  exterior.add(bar(new Vector3(0.08, -0.06, 4.58), new Vector3(0, -0.60, 4.92), 0.020, wood, 5));
  exterior.add(bar(new Vector3(0, -0.02, 5.20), new Vector3(0, -0.60, 4.92), 0.016, steel, 5));

  // --- Tail: broad flat horizontal stabiliser, split elevators & square-rounded tricolour rudder ---
  const tail = new Group();
  tail.position.set(0, 0.02, 0);
  const tailplane: [number, number][] = [
    [-1.45, -4.64], [1.45, -4.64], [1.52, -5.06], [1.48, -HINGE_Z],
    [-1.48, -HINGE_Z], [-1.52, -5.06],
  ];
  tail.add(new Mesh(slab(tailplane, 0.038), linen));
  add(tail, new Mesh(slab(tailplane, 0.004), linenUnder), 0, -0.022, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.38, 0.48, s * 0.78, 0, HINGE_Z, linen, linenUnder, 0.034));
  exterior.add(tail);

  // Small upright rounded rudder (HINGE_Z 5.45 + 0.72 = 6.17 -> total length ~8.41 m).
  const RUDDER_DEPTH = 0.72;
  const rudderOutline: [number, number][] = [
    [0, -0.08], [0.56, -0.08], [0.72, 0.14], [0.72, 0.72], [0.52, 0.96], [0, 0.94],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [FR_BLUE, WHITE, FR_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.036), mat(color)));
  });
  exterior.add(rudder);

  // --- Light early-war bomb racks: 4×10 kg bombs beneath the cockpit flanks ---
  const bombMat = mat(0x3a3d34, { metalness: 0.35, roughness: 0.55 });
  for (const s of [-1, 1]) {
    for (const bx of [0.46, 0.68]) {
      const by = -0.34;
      exterior.add(bar(new Vector3(s * bx, -0.18, 0.10), new Vector3(s * bx, by, 0.10), 0.01, steel, 4));
      add(exterior, new Mesh(new CylinderGeometry(0.025, 0.035, 0.30, 7).rotateX(Math.PI / 2), bombMat), s * bx, by, 0.12);
      add(exterior, new Mesh(new BoxGeometry(0.07, 0.07, 0.06), bombMat), s * bx, by, 0.28);
    }
  }

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.48;
  buildCockpit(cockpit, wood, steel, 0.36, 0.28);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (7 core zones + hit_gunner) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.84, 0.86, 0.90, 0, NOSE_Y, -1.78);
  hit('pilot', 0.50, 0.82, 0.58, 0, 0.44, pilotZ);
  hit('gunner', 0.54, 0.86, 0.66, 0, 0.44, GUNNER_Z);
  hit('fuel', 0.64, 0.44, 0.52, 0, 0.04, -0.82);
  hit('wing_L', 4.80, 0.65, 2.20, -2.76, WING_Y, 0.16);
  hit('wing_R', 4.80, 0.65, 2.20, 2.76, WING_Y, 0.16);
  hit('tail', 3.05, 1.25, 1.65, 0, 0.30, 5.38);
  hit('fuselage', 0.78, 0.78, 6.20, 0, 0.04, 1.60);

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
