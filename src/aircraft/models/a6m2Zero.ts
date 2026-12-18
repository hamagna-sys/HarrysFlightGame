import { BoxGeometry, CircleGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, roundel, sideSlab } from './parts';
import { buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';
import { buildCanopy, buildProp3Blade, buildRetractableGear, buildWW2Cockpit } from './ww2Parts';

/**
 * Low-poly Mitsubishi A6M2 Zero (Model 21, 1940), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: wingspan 12.00 m (±6.00 m), length 9.06 m.
 * Matte-black radial cowling, pale IJN Ame-iro grey-green airframe, long framed
 * greenhouse canopy, tapered low wing with rounded tips and 5° dihedral, crimson
 * Hinomaru discs and red fuselage band, twin cowl MGs + twin wing 20 mm cannons.
 */

const AME_IRO = 0xb8beb2; // IJN pale grey-green upper & fuselage
const UNDERSIDE = 0x9ea69a; // slightly darker belly & control surface tone
const COWL = 0x242628; // matte black radial cowling
const HINOMARU = 0xb31b1b; // crimson national disc & tail band
const STEEL = 0x2d3033;
const SPINNER = 0xa8b0a8;

const EYE = new Vector3(0, 0.86, 0.05);
const WING_Y = -0.32;
const WING_T = 0.22;
const DIHEDRAL = (5 * Math.PI) / 180;
const NOSE_Y = 0.04;

export function createA6M2Zero(): Group {
  const root = new Group();
  root.name = 'a6m2-zero';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const ameIro = mat(AME_IRO, { roughness: 0.72, metalness: 0.14 });
  const under = mat(UNDERSIDE, { roughness: 0.76, metalness: 0.12 });
  const cowlMat = mat(COWL, { roughness: 0.65, metalness: 0.25 });
  const red = mat(HINOMARU, { roughness: 0.65, metalness: 0.08 });
  const steel = mat(STEEL, { roughness: 0.5, metalness: 0.45 });
  const interior = 0x4b5848; // Mitsubishi bamboo-green interior approximation

  // --- Radial engine cowling & tapered fuselage ---
  const fuselage: LoftStation[] = [
    station(-2.35, 0.50, -0.44, 0.52),
    station(-1.45, 0.52, -0.46, 0.55),
    station(-0.45, 0.49, -0.48, 0.56),
    station(0.65, 0.44, -0.44, 0.54),
    station(2.45, 0.30, -0.26, 0.40),
    station(4.05, 0.14, -0.09, 0.24),
    station(4.62, 0.05, -0.02, 0.16),
  ];
  const fuselageGeo = loft(fuselage, (seg, edge) => {
    if (seg === 0) return COWL;
    if (undersideEdge(edge)) return UNDERSIDE;
    return AME_IRO;
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true, roughness: 0.74, metalness: 0.14 })));

  // Distinct cylindrical matte-black radial engine cowling ring and cooling intake face.
  const cowlRing = new CylinderGeometry(0.56, 0.58, 0.92, 14);
  cowlRing.rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowlRing, cowlMat), 0, NOSE_Y, -2.72);
  const cowlLip = new CylinderGeometry(0.46, 0.56, 0.18, 14);
  cowlLip.rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowlLip, cowlMat), 0, NOSE_Y, -3.22);
  const engineFace = new CircleGeometry(0.44, 14);
  engineFace.rotateY(Math.PI);
  add(exterior, new Mesh(engineFace, mat(0x161718, { roughness: 0.85 })), 0, NOSE_Y, -3.14);

  // Subtle radial cylinder banks inside cowl opening.
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7;
    const cyl = new Mesh(new CylinderGeometry(0.08, 0.08, 0.26, 6), steel);
    cyl.rotation.z = a - Math.PI / 2;
    add(exterior, cyl, Math.cos(a) * 0.28, NOSE_Y + Math.sin(a) * 0.28, -3.02);
  }

  // Chin carburettor intake scoop under the cowl.
  add(exterior, new Mesh(new BoxGeometry(0.24, 0.15, 0.68), cowlMat), 0, -0.50, -2.78);

  // Red fuselage identification band behind cockpit.
  const band = new CylinderGeometry(0.295, 0.34, 0.32, 10);
  band.rotateX(Math.PI / 2);
  add(exterior, new Mesh(band, red), 0, 0.05, 2.38);

  // Dorsal radio antenna mast behind canopy.
  exterior.add(bar(new Vector3(0, 0.50, 0.92), new Vector3(0, 1.06, 1.05), 0.016, ameIro, 5));

  // --- 3-blade silver-grey propeller (hub z = -3.28, tip z = -3.85) ---
  exterior.add(
    buildProp3Blade({
      position: [0, NOSE_Y, -3.28],
      radius: 1.45,
      spinnerRadius: 0.24,
      spinnerLength: 0.62,
      spinnerColor: SPINNER,
      bladeColor: 0x3b4044,
      tipColor: 0xb31b1b,
      bladeWidth: 0.19,
    }),
  );

  // Exhaust stubs on lower cowl flanks.
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.10, 0.12, 0.34), steel), s * 0.54, -0.22, -2.35);
    const ex = named(new Object3D(), `exhaust_${i}`);
    ex.position.set(s * 0.60, -0.22, -2.32);
    exterior.add(ex);
  }

  // --- Twin 7.7 mm cowling machine guns ---
  for (const [i, x] of [[1, -0.16], [2, 0.16]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.024, 0.024, 0.62, 6).rotateX(Math.PI / 2), steel), x, 0.55, -2.22);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.55, -2.55);
    exterior.add(muzzle);
  }

  // --- Low tapered cantilever wing: 12.00 m span (±6.00 m), 5° dihedral ---
  const centre = new Group();
  centre.position.y = WING_Y;
  wingPanel(centre, [[-0.56, 1.05], [0.56, 1.05], [0.56, -1.25], [-0.56, -1.25]], WING_T, ameIro, under);
  exterior.add(centre);

  const L = 5.46; // 0.56 + 5.46 * cos(5°) = 6.00 m
  for (const s of [-1, 1] as const) {
    const panel = new Group();
    panel.position.set(s * 0.56, WING_Y, 0);
    panel.rotation.z = s * DIHEDRAL;

    // Tapered planform with rounded outer wingtip.
    const outline: [number, number][] = [
      [0, 1.05],
      [s * (L - 0.55), 0.42],
      [s * (L - 0.15), 0.24],
      [s * L, -0.02],
      [s * (L - 0.14), -0.30],
      [s * (L - 0.55), -0.45],
      [0, -1.25],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T * 0.84, ameIro, under);

    // Wing root fillet fairing.
    add(panel, new Mesh(new BoxGeometry(0.45, 0.18, 2.0), ameIro), s * 0.14, 0.14, 0.08);

    // Flaps (inboard trailing edge, strictly behind hinge).
    const flapX = s * 1.18;
    panel.add(flap(`flap_${s < 0 ? 'L' : 'R'}`, 2.05, 0.36, flapX, -0.01, 0.90, ameIro, under, 0.055));

    // Ailerons (outboard trailing edge, strictly behind hinge).
    const ailX = s * 3.65;
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.25, 0.32, ailX, 0.0, 0.62, under, under, 0.05));

    // Wing-mounted 20 mm Type 99 cannons.
    const cannonX = s * 1.62; // world x ≈ ±2.18
    add(panel, new Mesh(new CylinderGeometry(0.032, 0.036, 0.88, 6).rotateX(Math.PI / 2), steel), cannonX, 0.0, -1.36);
    const cannonMuzzle = named(new Object3D(), `muzzle_cannon_${s < 0 ? 1 : 2}`);
    cannonMuzzle.position.set(cannonX, 0.0, -1.82);
    panel.add(cannonMuzzle);

    // Crimson Hinomaru discs on upper & lower wing surfaces.
    const topDisc = roundel([[0.64, HINOMARU]]);
    topDisc.rotation.x = -Math.PI / 2;
    add(panel, topDisc, s * 3.55, WING_T * 0.42 + 0.008, -0.10);
    const botDisc = roundel([[0.64, HINOMARU]]);
    botDisc.rotation.x = Math.PI / 2;
    add(panel, botDisc, s * 3.55, -WING_T * 0.42 - 0.008, -0.10);

    exterior.add(panel);
  }

  // --- Empennage (tailplane + tall swept fin & rudder, TE z = 5.21 -> total length 9.06 m) ---
  const tail = new Group();
  tail.position.set(0, 0.10, 0);
  const tailOutline: [number, number][] = [
    [-2.05, -4.18],
    [-0.20, -3.72],
    [0.20, -3.72],
    [2.05, -4.18],
    [2.05, -4.52],
    [-2.05, -4.52],
  ];
  wingPanel(tail, tailOutline, 0.08, ameIro, under);
  for (const s of [-1, 1] as const) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.80, 0.42, s * 1.08, 0, 4.52, under, under, 0.05));
  }
  exterior.add(tail);

  // Swept vertical fin and balanced rudder extending strictly behind hinge (z = 4.62..5.21).
  const finPts: [number, number][] = [
    [-3.45, 0.12],
    [-4.32, 1.48],
    [-4.62, 1.48],
    [-4.62, 0.02],
  ];
  exterior.add(new Mesh(sideSlab(finPts, 0.08), ameIro));
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.02, 4.62);
  const rudderPts: [number, number][] = [
    [0, -0.02],
    [-0.59, 0.02],
    [-0.54, 1.24],
    [-0.18, 1.50],
    [0, 1.46],
  ];
  rudder.add(new Mesh(sideSlab(rudderPts, 0.06), under));
  exterior.add(rudder);

  // Fuselage Hinomaru discs on both flanks.
  for (const s of [-1, 1] as const) {
    const disc = roundel([[0.36, HINOMARU]]);
    disc.rotation.y = (s * Math.PI) / 2;
    add(exterior, disc, s * 0.36, 0.08, 1.75);
  }

  // --- Wide-track retractable landing gear (matches spec gear) ---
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

  // --- Greenhouse canopy (outside view only) ---
  exterior.add(
    buildCanopy({
      position: [0, 0.50, 0.02],
      size: [0.39, 0.50, 1.18],
      frameColor: AME_IRO,
      glassColor: 0xa2c8da,
      opacity: 0.42,
      style: 'greenhouse',
      hoops: 4,
    }),
  );

  // --- Pilot, enclosed cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x5c4b32));
  buildWW2Cockpit(cockpit, EYE, interior, AME_IRO, 0.40);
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
