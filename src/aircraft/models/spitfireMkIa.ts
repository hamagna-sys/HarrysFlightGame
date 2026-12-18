import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, roundel, sideSlab, slab } from './parts';
import { buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';
import { buildCanopy, buildProp3Blade, buildRetractableGear, buildWW2Cockpit, ellipticalWingOutline, rafFinFlash } from './ww2Parts';

/**
 * Low-poly Supermarine Spitfire Mk Ia (1939), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: wingspan 11.23 m (±5.615 m), length 9.12 m.
 * Slender Merlin nose, unmistakable elliptical low wing with 5.5° dihedral,
 * asymmetrical under-wing radiator (starboard) + oil cooler (port), rounded teardrop
 * fin & rudder, Battle of Britain Dark Earth / Dark Green camo over Sky Type S,
 * 8× .303 wing Brownings, Type B upper roundels, Type A1 fuselage/lower roundels,
 * and RAF fin flash.
 */

const DARK_EARTH = 0x6b563c;
const DARK_GREEN = 0x435036;
const SKY = 0xbecdb4; // Sky Type S underside & spinner
const ROUNDEL_BLUE = 0x1b3466;
const ROUNDEL_RED = 0xa82424;
const ROUNDEL_YELLOW = 0xd8a820;
const ROUNDEL_WHITE = 0xf2f0ea;
const STEEL = 0x2b2e30;

const EYE = new Vector3(0, 0.85, 0.24);
const WING_Y = -0.34;
const WING_T = 0.20;
const DIHEDRAL = (5.5 * Math.PI) / 180;
const NOSE_Y = 0.06;

export function createSpitfireMkIa(): Group {
  const root = new Group();
  root.name = 'spitfire-mk1a';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const earth = mat(DARK_EARTH, { roughness: 0.78, metalness: 0.08 });
  const green = mat(DARK_GREEN, { roughness: 0.78, metalness: 0.08 });
  const sky = mat(SKY, { roughness: 0.76, metalness: 0.08 });
  const steel = mat(STEEL, { roughness: 0.5, metalness: 0.45 });
  const interior = 0x5c6e58; // RAF cockpit grey-green

  // --- Long slender Merlin nose tapering smoothly to tail ---
  const fuselage: LoftStation[] = [
    station(-3.16, 0.30, -0.26, 0.34),
    station(-2.25, 0.40, -0.38, 0.48),
    station(-1.10, 0.44, -0.44, 0.54),
    station(0.55, 0.43, -0.44, 0.54),
    station(2.20, 0.32, -0.28, 0.40),
    station(3.95, 0.14, -0.10, 0.24),
    station(4.56, 0.05, -0.02, 0.16),
  ];
  const fuselageGeo = loft(fuselage, (seg, edge) => {
    if (undersideEdge(edge)) return SKY;
    return (seg + (edge >> 1)) % 2 === 0 ? DARK_EARTH : DARK_GREEN;
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true, roughness: 0.78, metalness: 0.08 })));

  // Distinct curved Merlin upper cowling hump & lower chin carburettor scoop.
  add(exterior, new Mesh(new BoxGeometry(0.46, 0.14, 1.85), green), 0, 0.48, -1.95);
  add(exterior, new Mesh(new BoxGeometry(0.24, 0.16, 0.62), sky), 0, -0.46, -1.92);

  // Rear fuselage Sky identification band.
  const skyBand = new CylinderGeometry(0.24, 0.295, 0.40, 10);
  skyBand.rotateX(Math.PI / 2);
  add(exterior, new Mesh(skyBand, sky), 0, 0.06, 2.75);

  // Radio mast behind the canopy.
  exterior.add(bar(new Vector3(0, 0.50, 1.05), new Vector3(0, 1.08, 1.24), 0.016, earth, 5));

  // --- 3-blade black propeller with Sky spinner (hub z = -3.32, tip z = -4.04) ---
  exterior.add(
    buildProp3Blade({
      position: [0, NOSE_Y, -3.32],
      radius: 1.52,
      spinnerRadius: 0.27,
      spinnerLength: 0.78,
      spinnerColor: SKY,
      bladeColor: 0x1f2022,
      tipColor: ROUNDEL_YELLOW,
      bladeWidth: 0.20,
    }),
  );

  // Merlin 6-stub exhaust rows along both nose flanks.
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.11, 0.10, 1.18), steel), s * 0.42, 0.12, -2.02);
    const ex = named(new Object3D(), `exhaust_${i}`);
    ex.position.set(s * 0.49, 0.12, -1.98);
    exterior.add(ex);
  }

  // --- Unmistakable elliptical low wing: 11.23 m span (±5.615 m), 5.5° dihedral ---
  const centre = new Group();
  centre.position.y = WING_Y;
  wingPanel(centre, [[-0.42, 1.02], [0.42, 1.02], [0.42, -1.14], [-0.42, -1.14]], WING_T, earth, sky);
  add(centre, new Mesh(slab([[-0.42, 0.40], [0.42, 0.40], [0.42, -0.70], [-0.42, -0.70]], 0.004), green), 0, WING_T / 2 + 0.002, 0);
  exterior.add(centre);

  const halfOuter = 5.22; // 0.42 + 5.22 * cos(5.5°) = 5.616 m
  for (const s of [-1, 1] as const) {
    const panel = new Group();
    panel.position.set(s * 0.42, WING_Y, 0);
    panel.rotation.z = s * DIHEDRAL;

    const outline = ellipticalWingOutline(halfOuter, 1.02, -1.14, s, 14);
    wingPanel(panel, outline, WING_T * 0.85, earth, sky);

    // Inner-section Dark Green camo patches kept cleanly inside the ellipse.
    const camoA: [number, number][] = [
      [0, 0.90], [s * 2.15, 0.65], [s * 2.35, -0.45], [0, -0.35],
    ];
    if (s < 0) camoA.reverse();
    add(panel, new Mesh(slab(camoA, 0.004), green), 0, WING_T * 0.425 + 0.002, 0);

    const camoB: [number, number][] = [
      [s * 2.85, 0.56], [s * 4.35, 0.34], [s * 4.25, -0.34], [s * 2.75, -0.48],
    ];
    if (s < 0) camoB.reverse();
    add(panel, new Mesh(slab(camoB, 0.004), green), 0, WING_T * 0.425 + 0.002, 0);

    // Asymmetrical under-wing radiators (large rectangular bath starboard, small oil cooler port).
    if (s === 1) {
      add(panel, new Mesh(new BoxGeometry(0.62, 0.34, 1.05), sky), 1.05, -0.22, 0.16);
      add(panel, new Mesh(new BoxGeometry(0.54, 0.24, 0.06), steel), 1.05, -0.22, -0.37);
    } else {
      add(panel, new Mesh(new BoxGeometry(0.32, 0.22, 0.56), sky), -0.95, -0.17, 0.08);
      add(panel, new Mesh(new BoxGeometry(0.26, 0.16, 0.05), steel), -0.95, -0.17, -0.21);
    }

    // Flaps and ailerons (strictly aft of hinge lines).
    panel.add(flap(`flap_${s < 0 ? 'L' : 'R'}`, 2.1, 0.26, s * 1.15, 0.0, 0.86, green, sky, 0.05));
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.0, 0.24, s * 3.35, 0.0, 0.68, earth, sky, 0.048));

    // Upper Type B roundels (blue + red) and lower Type A roundels (blue/white/red).
    const upperR = roundel([[0.64, ROUNDEL_BLUE], [0.28, ROUNDEL_RED]]);
    upperR.rotation.x = -Math.PI / 2;
    add(panel, upperR, s * 3.30, WING_T * 0.425 + 0.008, -0.02);

    const lowerR = roundel([[0.58, ROUNDEL_BLUE], [0.36, ROUNDEL_WHITE], [0.18, ROUNDEL_RED]]);
    lowerR.rotation.x = Math.PI / 2;
    add(panel, lowerR, s * 3.30, -WING_T * 0.425 - 0.008, -0.02);

    exterior.add(panel);
  }

  // Eight .303 Browning wing machine guns (4 per wing, world muzzles).
  let gunIdx = 1;
  for (const s of [-1, 1] as const) {
    for (const wx of [1.55, 2.02, 2.52, 3.05]) {
      const gx = s * wx;
      const gy = WING_Y + Math.sin(DIHEDRAL) * (wx - 0.42);
      const gz = -1.04 + (wx - 1.55) * 0.14;
      const muzzle = named(new Object3D(), `muzzle_mg_${gunIdx++}`);
      muzzle.position.set(gx, gy, gz);
      exterior.add(muzzle);
      // Red gun-port patch indicator along leading edge.
      add(exterior, new Mesh(new BoxGeometry(0.08, 0.08, 0.06), mat(ROUNDEL_RED)), gx, gy, gz + 0.04);
    }
  }

  // --- Tailplane, rounded teardrop fin & rudder (TE z = 5.08 -> length 9.12 m) ---
  const tail = new Group();
  tail.position.set(0, 0.10, 0);
  const tailOutline: [number, number][] = [
    [-1.65, -4.16],
    [-0.95, -3.88],
    [0.95, -3.88],
    [1.65, -4.16],
    [1.65, -4.44],
    [-1.65, -4.44],
  ];
  wingPanel(tail, tailOutline, 0.075, green, sky);
  for (const s of [-1, 1] as const) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.52, 0.36, s * 0.80, 0, 4.44, earth, sky, 0.048));
  }
  exterior.add(tail);

  const finPts: [number, number][] = [
    [-3.48, 0.12],
    [-4.12, 1.32],
    [-4.40, 1.44],
    [-4.56, 1.36],
    [-4.56, 0.02],
  ];
  exterior.add(new Mesh(sideSlab(finPts, 0.08), earth));
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.02, 4.56);
  const rudderPts: [number, number][] = [
    [0, -0.02],
    [-0.44, 0.12],
    [-0.52, 0.62],
    [-0.42, 1.18],
    [-0.16, 1.42],
    [0, 1.36],
  ];
  rudder.add(new Mesh(sideSlab(rudderPts, 0.06), green));
  exterior.add(rudder);

  // RAF fin flash on both sides of the vertical fin.
  for (const s of [-1, 1] as const) {
    const flash = rafFinFlash(0.42, 0.56);
    flash.rotation.y = (s * Math.PI) / 2;
    add(exterior, flash, s * 0.046, 0.56, 4.30);
  }

  // Fuselage Type A1 roundels (yellow/blue/white/red).
  for (const s of [-1, 1] as const) {
    const r = roundel([
      [0.37, ROUNDEL_YELLOW],
      [0.30, ROUNDEL_BLUE],
      [0.19, ROUNDEL_WHITE],
      [0.09, ROUNDEL_RED],
    ]);
    r.rotation.y = (s * Math.PI) / 2;
    add(exterior, r, s * 0.34, 0.08, 1.90);
  }

  // --- Narrow-track outward-retracting landing gear (matches spec gear) ---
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

  // --- Early Mk I framed bubble-ish canopy ---
  exterior.add(
    buildCanopy({
      position: [0, 0.49, 0.22],
      size: [0.36, 0.46, 1.02],
      frameColor: DARK_GREEN,
      glassColor: 0xa2c8da,
      opacity: 0.42,
      style: 'bubble',
      hoops: 3,
    }),
  );

  // --- Pilot, enclosed cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4b3b2a));
  buildWW2Cockpit(cockpit, EYE, interior, DARK_GREEN, 0.38);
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
