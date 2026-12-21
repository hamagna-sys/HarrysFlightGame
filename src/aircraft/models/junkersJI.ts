import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab, stackedWingHit } from './parts';
import { balkenkreuz, buildCockpit, buildGunnerRing, buildPilot, camoStrips, flap, paintStrips, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Junkers J.I (J 4) (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: upper wingspan 16.00 m (±8.00 m), lower stub wingspan 10.70 m (±5.35 m),
 * length 9.10 m. Nicknamed the "Möbelwagen" (Furniture Van) — the world's first mass-produced
 * all-metal armoured aircraft:
 *   - Heavy angular slab-sided 5 mm chrome-nickel steel armoured bathtub enclosing the 200 hp
 *     Benz Bz.IV inline-6, fuel tank, pilot cockpit, and rear Parabellum gunner bay, stepping
 *     abruptly to a lighter, narrower corrugated duralumin rear fuselage.
 *   - Thick, wire-free cantilever all-metal corrugated duralumin sesquiplane wings with
 *     pronounced dihedral, swept leading edges, physical corrugated metal rib strips, and clean
 *     angled steel N-struts (ZERO rigging wires).
 *   - Boxy frontal nose radiator grille, exposed Benz Bz.IV cylinder head with tall starboard
 *     exhaust chimney, forward synchronised Spandau MG, raised rear Parabellum MG 14 ring mount
 *     (`gunner_1`, `gun_ring_1`, `gun_pivot_1`), 6 × 25 kg light bombs, and tall squared-off
 *     Junkers fin & balanced rudder.
 *
 * Paint: German dark green & mauve corrugated wing camouflage over pale blue corrugated
 * undersides, steel-grey armoured forward hull, and crisp Balkenkreuz markings.
 */

const GREEN = 0x4a5b38; // painted corrugated metal dark green
const MAUVE = 0x6b5365; // painted corrugated metal mauve
const PALE_BLUE = 0x9cb4c3; // pale blue corrugated duralumin underside
const ARMOUR_GREY = 0x707982; // 5 mm chrome-nickel steel armoured bathtub
const ARMOUR_DARK = 0x535b63; // armoured seams, bulkhead collar, radiator frame
const DURAL_RIB = 0x848e96; // corrugated metal rib strips & bare duralumin accents
const WOOD = 0x76502b; // propeller blades & cockpit wood
const STEEL = 0x2b2d30; // engine block, guns, undercarriage & N-struts
const LEATHER = 0x3b2416; // cockpit coaming leather

const HINGE_Z = 5.45; // tailplane / rudder hinge line
const NOSE_Y = 0.06;
/** Pilot eye position inside the armoured forward cockpit, under the upper wing trailing-edge cutout. */
const EYE = new Vector3(0, 0.94, 0.02);

const UPPER_Y = 1.44;
const UPPER_T = 0.30; // thick cantilever Junkers metal upper wing
const LOWER_Y = -0.46;
const LOWER_T = 0.20; // thick cantilever stub lower wing
const DIHEDRAL_UP = (3.5 * Math.PI) / 180;
const DIHEDRAL_LO = (3.0 * Math.PI) / 180;

/** Slab-sided angular armoured steel bathtub cross-section (anticlockwise from +Z; edges 0, 6, 7 face down). */
function armourStation(z: number, hw: number, bottom: number, top: number): LoftStation {
  const h = top - bottom;
  return {
    z,
    points: [
      [0.92 * hw, bottom],
      [hw, bottom + 0.08 * h],
      [hw, top - 0.08 * h],
      [0.88 * hw, top],
      [-0.88 * hw, top],
      [-hw, top - 0.08 * h],
      [-hw, bottom + 0.08 * h],
      [-0.92 * hw, bottom],
    ],
  };
}

/** Clip a convex 2D polygon against half-plane ax + by <= c (used to trim camo strips to tapered wing edges). */
function clipHalfPlane(pts: [number, number][], a: number, b: number, c: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    const dp = a * p[0] + b * p[1] - c;
    const dq = a * q[0] + b * q[1] - c;
    if (dp <= 0) out.push(p);
    if ((dp <= 0) !== (dq <= 0)) {
      const t = dp / (dp - dq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

/** Clip camo strips cleanly inside a trapezoidal wing panel defined by root [fRoot, aRoot] and tip [fTip, aTip]. */
function taperedCamoStrips(
  s: 1 | -1,
  len: number,
  fRoot: number,
  fTip: number,
  aRoot: number,
  aTip: number,
  width: number,
  period: number,
  slant: number,
): [number, number][][] {
  const xMin = Math.min(0, s * len);
  const xMax = Math.max(0, s * len);
  const raw = camoStrips(xMin, xMax, Math.max(fRoot, fTip), Math.min(aRoot, aTip), width, period, slant);
  // Leading edge line: f <= fRoot + (fTip - fRoot) * (s * x / len)
  // Trailing edge line: f >= aRoot + (aTip - aRoot) * (s * x / len)
  const kF = (s * (fTip - fRoot)) / len;
  const kA = (s * (aTip - aRoot)) / len;
  const out: [number, number][][] = [];
  for (const poly of raw) {
    let clipped = clipHalfPlane(poly, -kF, 1, fRoot - 0.02);
    clipped = clipHalfPlane(clipped, kA, -1, -(aRoot + 0.02));
    if (clipped.length >= 3) out.push(clipped);
  }
  return out;
}

export function createJunkersJI(): Group {
  const root = new Group();
  root.name = 'junkers-ji';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const green = mat(GREEN, { metalness: 0.24, roughness: 0.62 });
  const mauve = mat(MAUVE, { metalness: 0.24, roughness: 0.62 });
  const paleBlue = mat(PALE_BLUE, { metalness: 0.32, roughness: 0.54, emissive: 0x1e262b });
  const armourGrey = mat(ARMOUR_GREY, { metalness: 0.30, roughness: 0.56 });
  const armourDark = mat(ARMOUR_DARK, { metalness: 0.36, roughness: 0.50 });
  const duralRib = mat(DURAL_RIB, { metalness: 0.40, roughness: 0.48 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(LEATHER, { roughness: 0.9 });

  // --- 1. Heavy angular 5 mm chrome-nickel steel armoured bathtub (nose through rear gunner bay) ---
  const armourTub: LoftStation[] = [
    armourStation(-2.66, 0.44, -0.36, 0.46),
    armourStation(-1.90, 0.56, -0.52, 0.62),
    armourStation(0.20, 0.58, -0.56, 0.64),
    armourStation(1.72, 0.54, -0.48, 0.64),
  ];
  const armourGeo = loft(armourTub, (segment, edge) =>
    segment === 0 && (edge === 3 || edge === 4) ? ARMOUR_DARK : undersideEdge(edge) ? ARMOUR_DARK : ARMOUR_GREY,
  );
  exterior.add(new Mesh(armourGeo, mat(0xffffff, { vertexColors: true, metalness: 0.30, roughness: 0.56 })));

  // Riveted steel armour plate seam strips & heavy rear bulkhead collar at the abrupt fuselage step (z = 1.72).
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.575, 0.56, -1.86), new Vector3(s * 0.545, 0.56, 1.72), 0.018, armourDark, 4));
    exterior.add(bar(new Vector3(s * 0.575, -0.46, -1.86), new Vector3(s * 0.545, -0.42, 1.72), 0.018, armourDark, 4));
    for (const seamZ of [-1.20, -0.38, 0.56]) {
      const hw = seamZ < 0.2 ? 0.576 : 0.566;
      add(exterior, new Mesh(new BoxGeometry(0.018, 1.04, 0.032), armourDark), s * hw, 0.05, seamZ);
    }
  }
  add(exterior, new Mesh(new BoxGeometry(1.10, 1.14, 0.07), armourDark), 0, 0.08, 1.72);

  // --- 2. Lighter, narrower corrugated duralumin rear fuselage tapering to tail knife-edge ---
  const rearFuselage: LoftStation[] = [
    station(1.68, 0.43, -0.38, 0.50),
    station(3.30, 0.30, -0.26, 0.36),
    station(HINGE_Z, 0.05, -0.05, 0.18),
  ];
  const camoRear = (segment: number, edge: number) => ((segment + (edge >> 1)) % 2 === 0 ? GREEN : MAUVE);
  const rearGeo = loft(rearFuselage, (segment, edge) => (undersideEdge(edge) ? PALE_BLUE : camoRear(segment, edge)));
  exterior.add(new Mesh(rearGeo, mat(0xffffff, { vertexColors: true, metalness: 0.26, roughness: 0.6 })));

  // Physical longitudinal corrugated metal rib strips along the rear fuselage sides & top.
  for (const s of [-1, 1]) {
    for (const [y0, y1] of [[-0.20, -0.01], [-0.04, 0.04], [0.12, 0.09], [0.28, 0.14]] as const) {
      exterior.add(bar(new Vector3(s * 0.435, y0, 1.74), new Vector3(s * 0.095, y1, 5.18), 0.011, duralRib, 4));
    }
  }
  for (const xFrac of [-0.45, 0, 0.45]) {
    exterior.add(bar(new Vector3(xFrac * 0.43, 0.505, 1.74), new Vector3(xFrac * 0.08, 0.20, 5.18), 0.011, duralRib, 4));
  }

  // --- 3. Armoured pilot cockpit & raised rear Parabellum MG 14 gunner bay ---
  // Pilot cockpit opening, padded leather rim, and armoured framed windscreen.
  add(exterior, new Mesh(new BoxGeometry(0.76, 0.02, 0.86), mat(0x141210)), 0, 0.642, 0.08);
  for (const s of [-1, 1]) {
    add(exterior, new Mesh(new BoxGeometry(0.055, 0.05, 0.92), leather), s * 0.40, 0.66, 0.08);
  }
  add(exterior, new Mesh(new BoxGeometry(0.86, 0.05, 0.055), leather), 0, 0.66, -0.36);
  add(exterior, new Mesh(new BoxGeometry(0.86, 0.05, 0.055), leather), 0, 0.66, 0.52);

  const screen = new Mesh(
    new BoxGeometry(0.42, 0.16, 0.014),
    mat(0xbfd6de, { transparent: true, opacity: 0.36, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.36;
  add(exterior, screen, 0, 0.74, -0.34);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.21, 0.66, -0.37), new Vector3(s * 0.21, 0.81, -0.31), 0.012, steel, 4));
  }

  // Rear gunner armoured well & raised open-ended steel Parabellum turret ring (`gunner_1`, `gun_ring_1`, `gun_pivot_1`).
  const gunnerZ = 1.12;
  const gunnerWell = new Mesh(new CircleGeometry(0.425, 14), mat(0x141210));
  gunnerWell.rotation.x = -Math.PI / 2;
  add(exterior, gunnerWell, 0, 0.652, gunnerZ);
  const collarMat = mat(ARMOUR_DARK, { metalness: 0.36, roughness: 0.50, side: DoubleSide });
  add(exterior, new Mesh(new CylinderGeometry(0.43, 0.46, 0.16, 14, 1, true), collarMat), 0, 0.70, gunnerZ);
  const rearTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, 0.78, gunnerZ),
    facing: 'rear',
    label: 'Rear Gunner',
    yawHalfArc: 135,
    pitchMin: -25,
    pitchMax: 82,
    ringRadius: 0.42,
    jacket: 0x3b3e36,
    steel,
  });
  exterior.add(rearTurret.visual);
  root.add(rearTurret.anchor);

  // --- 4. Forward synchronised Spandau MG, Benz Bz.IV inline-6 & tall exhaust chimney ---
  add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 1.02, 7).rotateX(Math.PI / 2), steel), -0.23, 0.68, -1.48);
  add(exterior, new Mesh(new BoxGeometry(0.09, 0.11, 0.28), steel), -0.23, 0.69, -0.84);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(-0.23, 0.68, -2.02);
  exterior.add(muzzle);

  // Exposed upright 200 hp Benz Bz.IV cylinder bank + 6 individual cylinder heads.
  add(exterior, new Mesh(new BoxGeometry(0.24, 0.30, 1.24), steel), 0, 0.68, -1.76);
  for (let i = 0; i < 6; i++) {
    add(exterior, new Mesh(new CylinderGeometry(0.072, 0.078, 0.12, 8), armourDark), 0, 0.85, -2.26 + i * 0.20);
  }
  // Starboard exhaust collector sweeping into the tall Junkers chimney stack.
  const exhaustMat = mat(0x3a322c, { metalness: 0.52, roughness: 0.5 });
  exterior.add(bar(new Vector3(0.16, 0.72, -2.28), new Vector3(0.32, 0.76, -1.24), 0.044, exhaustMat, 6));
  exterior.add(bar(new Vector3(0.32, 0.76, -1.24), new Vector3(0.42, 1.18, -0.92), 0.048, exhaustMat, 6));
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0.42, 1.19, -0.90);
  exterior.add(exhaust);

  // --- 5. Boxy frontal radiator grille & heavy two-blade wooden propeller ---
  add(exterior, new Mesh(new BoxGeometry(0.84, 0.80, 0.10), armourDark), 0, NOSE_Y, -2.70);
  const slat = mat(0x1f2124, { metalness: 0.35 });
  for (let i = -4; i <= 4; i++) {
    add(exterior, new Mesh(new BoxGeometry(0.74, 0.032, 0.022), slat), 0, NOSE_Y + i * 0.082, -2.755);
  }
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.84);
  propeller.userData.spin = -1; // Benz Bz.IV spins anticlockwise seen from cockpit
  add(propeller, new Mesh(new CylinderGeometry(0.08, 0.14, 0.14, 10).rotateX(-Math.PI / 2), steel), 0, 0, 0.01);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.21, 1.32, 0.052), wood);
    blade.position.y = sign * 0.74;
    blade.rotation.y = 0.25 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.42, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- 6. Thick wire-free cantilever corrugated sesquiplane wings ---
  // Massive 16.00 m upper wing (±8.00 m): flat centre section + swept dihedral outer panels.
  const upperCentre = new Group();
  upperCentre.position.set(0, UPPER_Y, 0);
  const centreOutline: [number, number][] = [
    [-1.65, 1.35], [1.65, 1.35], [1.65, -0.58],
    [0.56, -0.58], [0.40, -0.14], [-0.40, -0.14], [-0.56, -0.58],
    [-1.65, -0.58],
  ];
  wingPanel(upperCentre, centreOutline, UPPER_T, green, paleBlue);
  paintStrips(upperCentre, camoStrips(-1.60, 1.60, 1.32, -0.54, 0.95, 2.25, 0.45), UPPER_T, mauve);
  // Corrugation rib strips across the upper centre section.
  for (let rx = -1.44; rx <= 1.45; rx += 0.48) {
    const aftZ = Math.abs(rx) < 0.46 ? 0.12 : 0.54;
    const len = 1.32 + aftZ;
    add(upperCentre, new Mesh(new BoxGeometry(0.026, 0.014, len), duralRib), rx, UPPER_T / 2 + 0.005, (aftZ - 1.32) / 2);
  }
  exterior.add(upperCentre);

  const L_UP = 6.352; // 1.65 + 6.352 * cos(3.5°) + dihedral tip thickness = exact 8.00 m -> 16.00 m span
  const OUTER_UP_T = UPPER_T * 0.84;
  for (const s of [-1, 1] as const) {
    const panel = new Group();
    panel.position.set(s * 1.65, UPPER_Y, 0);
    panel.rotation.z = s * DIHEDRAL_UP;
    // Swept leading edge from forward=1.35 at root to 0.56 at tip; aileron cutout outboard.
    const outline: [number, number][] = [
      [0, 1.35],
      [s * (L_UP - 0.18), 0.56],
      [s * L_UP, 0.36],
      [s * L_UP, -0.22],
      [s * (L_UP - 0.14), -0.26],
      [s * (L_UP - 2.40), -0.26],
      [s * (L_UP - 2.40), -0.64],
      [0, -0.58],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, OUTER_UP_T, green, paleBlue);
    // Tapered mauve camo strips clipped cleanly to the swept leading edge and trailing/aileron hinge edges.
    paintStrips(
      panel,
      taperedCamoStrips(s, L_UP - 0.22, 1.34, 0.54, -0.56, -0.28, 1.18, 2.55, -0.55),
      OUTER_UP_T,
      mauve,
    );

    // Physical corrugated metal rib strips across the outer upper wing (signature Junkers corrugated skin!).
    for (let rx = 0.42; rx < L_UP - 0.35; rx += 0.48) {
      const t = rx / L_UP;
      const foreZ = -(1.32 - 0.80 * t);
      const aftZ = rx > L_UP - 2.40 ? 0.24 : 0.58;
      const ribLen = Math.max(0.45, aftZ - foreZ);
      const midZ = (foreZ + aftZ) / 2;
      add(panel, new Mesh(new BoxGeometry(0.026, 0.014, ribLen), duralRib), s * rx, OUTER_UP_T / 2 + 0.005, midZ);
      add(panel, new Mesh(new BoxGeometry(0.022, 0.010, ribLen * 0.92), duralRib), s * rx, -OUTER_UP_T / 2 - 0.007, midZ);
    }

    // Wide outboard Junkers ailerons extending cleanly behind their hinge at z = 0.26.
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.24, 0.44, s * (L_UP - 1.27), 0, 0.26, green, paleBlue, 0.08));

    // Crisp upper & underside Balkenkreuz markings.
    const topCross = balkenkreuz(1.26);
    topCross.rotation.x = -Math.PI / 2;
    add(panel, topCross, s * (L_UP - 1.55), OUTER_UP_T / 2 + 0.010, -0.24);
    const botCross = balkenkreuz(1.16);
    botCross.rotation.x = Math.PI / 2;
    add(panel, botCross, s * (L_UP - 1.55), -OUTER_UP_T / 2 - 0.012, -0.24);
    exterior.add(panel);
  }

  // Short 10.70 m lower stub sesquiplane wing (±5.35 m) attached to the armoured bathtub flanks.
  const L_LO = 4.817; // 0.54 + 4.817 * cos(3.0°) = 5.35 m -> exact 10.70 m lower span
  for (const s of [-1, 1] as const) {
    const lower = new Group();
    lower.position.set(s * 0.54, LOWER_Y, 0);
    lower.rotation.z = s * DIHEDRAL_LO;
    const outline: [number, number][] = [
      [0, 0.62],
      [s * (L_LO - 0.22), 0.20],
      [s * L_LO, 0.02],
      [s * (L_LO - 0.10), -0.74],
      [0, -0.72],
    ];
    if (s < 0) outline.reverse();
    wingPanel(lower, outline, LOWER_T, green, paleBlue);
    paintStrips(
      lower,
      taperedCamoStrips(s, L_LO - 0.22, 0.60, 0.18, -0.70, -0.72, 1.05, 2.35, -0.42),
      LOWER_T,
      mauve,
    );

    // Physical corrugation rib strips across the lower stub wing.
    for (let rx = 0.45; rx < L_LO - 0.30; rx += 0.50) {
      const t = rx / L_LO;
      const foreZ = -(0.58 - 0.42 * t);
      const aftZ = 0.70;
      const ribLen = Math.max(0.45, aftZ - foreZ);
      add(lower, new Mesh(new BoxGeometry(0.024, 0.012, ribLen), duralRib), s * rx, LOWER_T / 2 + 0.005, (foreZ + aftZ) / 2);
    }

    // Underside Balkenkreuz on lower stub wing.
    const lCross = balkenkreuz(0.86);
    lCross.rotation.x = Math.PI / 2;
    add(lower, lCross, s * (L_LO - 1.10), -LOWER_T / 2 - 0.010, 0.22);
    exterior.add(lower);
  }

  // --- 7. Clean angled steel cabane N-struts & mid-span N-struts (ZERO rigging wires!) ---
  const uyCentre = UPPER_Y - UPPER_T / 2 + 0.02;
  for (const s of [-1, 1]) {
    // Clean splayed steel cabane N-struts linking the 5 mm steel armoured tub to the upper centre wing.
    exterior.add(bar(new Vector3(s * 0.54, 0.60, -1.08), new Vector3(s * 1.24, uyCentre, -1.02), 0.032, steel, 6));
    exterior.add(bar(new Vector3(s * 0.54, 0.60, 0.24), new Vector3(s * 1.24, uyCentre, 0.24), 0.032, steel, 6));
    exterior.add(bar(new Vector3(s * 0.54, 0.60, -1.08), new Vector3(s * 1.24, uyCentre, 0.24), 0.024, steel, 5));

    // Iconic clean angled mid-span steel N-struts (lower wing x ≈ ±3.35 -> upper wing x ≈ ±3.90).
    const loX = s * 3.35;
    const loY = LOWER_Y + (3.35 - 0.54) * Math.sin(DIHEDRAL_LO) + LOWER_T * 0.42;
    const upX = s * 3.90;
    const upY = UPPER_Y + (3.90 - 1.65) * Math.sin(DIHEDRAL_UP) - OUTER_UP_T * 0.42;
    exterior.add(bar(new Vector3(loX, loY, -0.18), new Vector3(upX, upY, -0.68), 0.036, steel, 6));
    exterior.add(bar(new Vector3(loX, loY, 0.48), new Vector3(upX, upY, 0.26), 0.036, steel, 6));
    exterior.add(bar(new Vector3(loX, loY, 0.48), new Vector3(upX, upY, -0.68), 0.028, steel, 5));
  }

  // --- 8. 6 × 25 kg light infantry-support bombs slung under inner lower wings ---
  const bombMat = mat(0x2e3338, { metalness: 0.45, roughness: 0.55 });
  for (const s of [-1, 1]) {
    for (const bx of [1.22, 1.62, 2.02]) {
      const by = LOWER_Y + (bx - 0.54) * Math.sin(DIHEDRAL_LO) - LOWER_T / 2 - 0.11;
      const bomb = new Group();
      bomb.position.set(s * bx, by, 0.06);
      add(bomb, new Mesh(new CylinderGeometry(0.055, 0.055, 0.52, 8).rotateX(Math.PI / 2), bombMat), 0, 0, 0);
      add(bomb, new Mesh(new CylinderGeometry(0.015, 0.055, 0.14, 8).rotateX(-Math.PI / 2), bombMat), 0, 0, -0.32);
      add(bomb, new Mesh(new BoxGeometry(0.14, 0.012, 0.16), bombMat), 0, 0, 0.28);
      add(bomb, new Mesh(new BoxGeometry(0.012, 0.14, 0.16), bombMat), 0, 0, 0.28);
      add(bomb, new Mesh(new BoxGeometry(0.03, 0.09, 0.12), steel), 0, 0.08, 0);
      exterior.add(bomb);
    }
  }

  // --- 9. Corrugated tailplane & tall squared-off Junkers fin + balanced rudder ---
  const tail = new Group();
  tail.position.set(0, 0.22, 0);
  const tailplane: [number, number][] = [
    [-1.92, -4.60], [1.92, -4.60], [1.92, -HINGE_Z], [-1.92, -HINGE_Z],
  ];
  tail.add(new Mesh(slab(tailplane, 0.08), green));
  add(tail, new Mesh(slab(tailplane, 0.005), paleBlue), 0, -0.044, 0);
  // Corrugation ribs across the horizontal tailplane.
  for (let rx = -1.68; rx <= 1.69; rx += 0.42) {
    add(tail, new Mesh(new BoxGeometry(0.022, 0.012, 0.80), duralRib), rx, 0.045, 5.02);
  }
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.82, 0.56, s * 0.96, 0, HINGE_Z, green, paleBlue, 0.06));
  }
  exterior.add(tail);

  // Tall squared-off fixed Junkers vertical fin with corrugated horizontal ribs.
  const finOutline: [number, number][] = [
    [-HINGE_Z, 0.16], [-4.30, 0.24], [-4.76, 1.14], [-HINGE_Z, 1.18],
  ];
  exterior.add(new Mesh(sideSlab(finOutline, 0.064), green));
  for (const s of [-1, 1]) {
    for (const fy of [0.42, 0.70, 0.98]) {
      const fz0 = 4.40 + (fy - 0.24) * 0.48;
      exterior.add(bar(new Vector3(s * 0.036, fy, fz0), new Vector3(s * 0.036, fy, HINGE_Z - 0.03), 0.009, duralRib, 4));
    }
  }

  // Tall squared-off horn-balanced Junkers rudder extending aft to z = 6.20 (total length = 9.10 m!).
  const rudderOutline: [number, number][] = [
    [0, -0.06], [0.75, -0.06], [0.75, 1.48], [-0.18, 1.48], [-0.18, 1.16], [0, 1.16],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.04, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.06), mauve));
  for (const s of [-1, 1]) {
    const rc = balkenkreuz(0.56);
    rc.rotation.y = (s * Math.PI) / 2;
    add(rudder, rc, s * 0.034, 0.72, 0.36);
  }
  exterior.add(rudder);

  // Rear fuselage Balkenkreuz markings seated flush on the tapering corrugated rear hull (z = 3.10).
  for (const s of [-1, 1]) {
    const fc = balkenkreuz(0.54);
    fc.rotation.y = Math.atan2(s, 0.0802);
    add(exterior, fc, s * 0.326, 0.06, 3.10);
  }

  // --- 10. Heavy wide-track undercarriage & steel tail skid ---
  // Main wheels match spec.gear.mainWheel = [1.18, -1.86, -0.78] (axle y = -1.42, wheel radius = 0.44).
  const AXLE = new Vector3(0, -1.42, -0.78);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.56, -0.54, -1.46), new Vector3(s * 0.98, AXLE.y, AXLE.z), 0.038, steel, 6));
    exterior.add(bar(new Vector3(s * 0.56, -0.54, -0.10), new Vector3(s * 0.98, AXLE.y, AXLE.z), 0.038, steel, 6));
    // Diagonal cross-bracing struts between the gear legs (no wires — steel tubes!).
    exterior.add(bar(new Vector3(s * 0.56, -0.54, -1.46), new Vector3(-s * 0.96, AXLE.y, AXLE.z), 0.020, steel, 5));
    add(exterior, new Mesh(new CylinderGeometry(0.44, 0.44, 0.14, 16).rotateZ(Math.PI / 2), mat(0x232323)), s * 1.18, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.32, 0.32, 0.15, 16).rotateZ(Math.PI / 2), armourGrey), s * 1.18, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-1.24, AXLE.y, AXLE.z), new Vector3(1.24, AXLE.y, AXLE.z), 0.042, steel, 6));

  // Heavy steel tail skid matching spec.gear.tail = [0, -0.66, 5.28].
  exterior.add(bar(new Vector3(0, -0.14, 4.65), new Vector3(0, -0.64, 5.28), 0.030, steel, 6));
  exterior.add(bar(new Vector3(0, -0.07, 5.24), new Vector3(0, -0.44, 5.06), 0.020, steel, 5));

  // --- 11. Pilot, cockpit interior & eye anchor ---
  exterior.add(buildPilot(EYE, 0x3b3e36));
  cockpit.position.z = EYE.z - 0.50;
  buildCockpit(cockpit, wood, steel, 0.52, 0.36);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- 12. All 8 hit zones (7 core zones + hit_gunner, stackedWingHit for sesquiplane wings) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 1.12, 1.15, 1.45, 0, 0.14, -1.88);
  hit('pilot', 0.64, 0.92, 0.72, 0, 0.56, EYE.z + 0.06);
  hit('gunner', 0.74, 1.02, 0.84, 0, 0.68, gunnerZ);
  hit('fuel', 0.90, 0.64, 0.72, 0, 0.02, -0.82);
  add(root, stackedWingHit('hit_wing_L', 2, 7.2, 2.0, 2.0, hitMat, 0.45), -4.25, 0.54, -0.15);
  add(root, stackedWingHit('hit_wing_R', 2, 7.2, 2.0, 2.0, hitMat, 0.45), 4.25, 0.54, -0.15);
  hit('tail', 3.9, 1.65, 1.9, 0, 0.52, 5.30);
  hit('fuselage', 1.14, 1.20, 7.6, 0, 0.08, 1.55);

  root.add(exterior, cockpit, eye);
  return root;
}
