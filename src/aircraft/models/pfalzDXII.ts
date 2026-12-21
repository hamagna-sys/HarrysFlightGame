import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab, stackedWingHit } from './parts';
import { balkenkreuz, buildCockpit, buildPilot, camoStrips, flap, paintStrips, station, wingPanel } from './biplaneParts';

/**
 * Low-poly Pfalz D.XII (1918), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.00 m (±4.50 m upper, ±4.00 m lower), length 6.35 m
 * (-2.00 m propeller boss tip to +4.35 m squared-off rudder trailing edge).
 *
 * Iconic silhouette distinguishing it from the Fokker D.VII:
 *   - Flat car-style rectangular nose radiator & exposed 6-cylinder Mercedes D.IIIaü inline engine.
 *   - Streamlined oval Wickelrumpf plywood fuselage painted dark Bavarian blue-grey with a crisp
 *     white rear tail section.
 *   - Thin TWO-BAY biplane wings with two pairs of parallel interplane struts per side and dense
 *     flying, landing, and incidence cross-bracing wires.
 *   - Tall, angular SQUARED-OFF rectangular vertical fin and rudder (distinct from the D.VII's
 *     comma rudder).
 */

const FUSE_BLUE = 0x4b5c6b; // Bavarian slate blue-grey fuselage
const TAIL_WHITE = 0xe2ddd0; // crisp off-white rear tail & rudder (distinct from cross white 0xf1efe8)
const WING_GREEN = 0x465839; // German dark green wing camouflage
const WING_MAUVE = 0x6c5464; // German mauve wing camouflage
const SKY_BLUE = 0x9cbcd0; // pale blue wing undersides
const WOOD = 0x734a28;
const PROP_WOOD = 0x5c3318;
const STEEL = 0x2b2d30;
const ALUMINIUM = 0x9aa2a8;
const BRASS = 0x9e7d3c;
const EXHAUST = 0x47382e;

/** Rudder hinge line (end of the fuselage). */
const HINGE_Z = 3.72;
/** Pilot eye position behind the upper wing trailing-edge cutout. */
const EYE = new Vector3(0, 0.78, 0.92);

const UPPER_Y = 0.96;
const WING_T = 0.064;
const LOWER_ROOT = new Vector3(0.38, -0.42, 0);
const DIHEDRAL = (1.5 * Math.PI) / 180;
const LOWER_SPAN = 3.62; // 0.38 + 3.62 = 4.00 m -> 8.00 m lower span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.03;

/** 8-gon oval cross-section matching `station()` winding (anticlockwise seen from +Z). */
function ovalStation(z: number, rx: number, ry: number, cy: number): LoftStation {
  const pts: [number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (i + 0.5) * (Math.PI / 4);
    pts.push([Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return { z, points: pts };
}

export function createPfalzDXII(): Group {
  const root = new Group();
  root.name = 'pfalz-dxii';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const fuseBlue = mat(FUSE_BLUE);
  const tailWhite = mat(TAIL_WHITE, { roughness: 0.72 });
  const wingGreen = mat(WING_GREEN);
  const wingMauve = mat(WING_MAUVE);
  const skyBlue = mat(SKY_BLUE, { emissive: 0x232d35 });
  const wood = mat(WOOD, { roughness: 0.62 });
  const propWood = mat(PROP_WOOD, { roughness: 0.48 });
  const steel = mat(STEEL, { metalness: 0.55, roughness: 0.45 });
  const aluminium = mat(ALUMINIUM, { metalness: 0.65, roughness: 0.38 });
  const brass = mat(BRASS, { metalness: 0.72, roughness: 0.36 });
  const radCore = mat(0x524226, { metalness: 0.55, roughness: 0.5 });
  const exhaustMat = mat(EXHAUST, { metalness: 0.5, roughness: 0.65 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1e2022, { metalness: 0.55 });

  // -------------------------------------------------------------------------
  // 1. STREAMLINED OVAL WICKELRUMPF FUSELAGE + CAR-STYLE NOSE RADIATOR
  // -------------------------------------------------------------------------
  const fuselage: LoftStation[] = [
    station(-1.84, 0.34, -0.36, 0.40), // flat rectangular car-radiator nose bulkhead
    ovalStation(-1.20, 0.42, 0.46, 0.03),
    ovalStation(-0.15, 0.46, 0.50, 0.04),
    ovalStation(1.05, 0.44, 0.49, 0.04), // top flat ≈ 0.493 around cockpit
    ovalStation(2.05, 0.34, 0.39, 0.06), // blue-grey -> white tail transition
    ovalStation(3.00, 0.20, 0.26, 0.09),
    ovalStation(HINGE_Z, 0.045, 0.14, 0.12),
  ];
  const fuselageGeo = loft(fuselage, (segment) => (segment >= 4 ? TAIL_WHITE : FUSE_BLUE));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Flat car-style rectangular nose radiator at z = -1.86.
  add(exterior, new Mesh(new BoxGeometry(0.68, 0.76, 0.08), aluminium), 0, 0.02, -1.85);
  add(exterior, new Mesh(new BoxGeometry(0.58, 0.66, 0.03), radCore), 0, 0.02, -1.885);
  // Crisp horizontal & vertical radiator louver bars for 3D visual relief.
  for (let i = -3; i <= 3; i++) {
    add(exterior, new Mesh(new BoxGeometry(0.58, 0.014, 0.012), brass), 0, 0.02 + i * 0.09, -1.90);
  }
  for (let i = -2; i <= 2; i++) {
    add(exterior, new Mesh(new BoxGeometry(0.012, 0.66, 0.012), brass), i * 0.12, 0.02, -1.90);
  }
  // Radiator filler cap on top of nose.
  add(exterior, new Mesh(new CylinderGeometry(0.032, 0.034, 0.065, 8), brass), 0, 0.43, -1.83);

  // Exposed top of 180 hp Mercedes D.IIIaü 6-cylinder inline engine & camshaft housing.
  add(exterior, new Mesh(new BoxGeometry(0.16, 0.12, 1.06), steel), 0, 0.56, -1.10);
  add(exterior, new Mesh(new CylinderGeometry(0.042, 0.042, 1.02, 8).rotateX(Math.PI / 2), aluminium), 0, 0.63, -1.10);
  for (let c = 0; c < 6; c++) {
    const cz = -1.55 + c * 0.18;
    add(exterior, new Mesh(new CylinderGeometry(0.062, 0.066, 0.15, 8), steel), 0, 0.49, cz);
    // Individual exhaust stub feeding into starboard manifold.
    exterior.add(bar(new Vector3(0.08, 0.49, cz), new Vector3(0.41, 0.36, cz + 0.04), 0.018, exhaustMat, 5));
  }
  // Swept starboard exhaust manifold pipe & tailpipe.
  exterior.add(bar(new Vector3(0.41, 0.36, -1.52), new Vector3(0.45, 0.31, -0.34), 0.040, exhaustMat, 7));
  exterior.add(bar(new Vector3(0.45, 0.31, -0.34), new Vector3(0.48, 0.24, 0.24), 0.038, exhaustMat, 7));
  const exhaust1 = named(new Object3D(), 'exhaust_1');
  exhaust1.position.set(0.49, 0.23, 0.26);
  exterior.add(exhaust1);

  // Twin synchronised 7.92 mm Spandau LMG 08/15 machine guns straddling the engine.
  for (const [i, gx] of [[1, -0.155], [2, 0.155]] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.075, 0.10, 0.32), steel), gx, 0.55, 0.24);
    add(exterior, new Mesh(new CylinderGeometry(0.034, 0.034, 0.78, 8).rotateX(Math.PI / 2), steel), gx, 0.56, -0.30);
    add(exterior, new Mesh(new CylinderGeometry(0.022, 0.026, 0.14, 6).rotateX(Math.PI / 2), steel), gx, 0.56, -0.74);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(gx, 0.56, -0.82);
    exterior.add(muzzle);
  }

  // -------------------------------------------------------------------------
  // 2. COCKPIT OPENING, LEATHER COAMING, HEADREST & WINDSCREEN
  // -------------------------------------------------------------------------
  const topY = 0.494;
  const cockpitZ = EYE.z + 0.12; // z = 1.04, aligned around pilot torso & shoulders
  const hole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, topY + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.28, 0.34, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, topY + 0.008, cockpitZ);
  // Raised padded leather rear coaming bolster.
  const bolster = new Mesh(new TorusGeometry(0.30, 0.034, 6, 12, Math.PI), leather);
  bolster.rotation.x = Math.PI / 2;
  add(exterior, bolster, 0, topY + 0.012, cockpitZ + 0.02);

  // Subtle streamlined headrest fairing behind cockpit.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.12 + 0.08 * Math.min(h / 0.14, 1);
    const y0 = 0.47 - Math.max(0, z - 1.38) * 0.07;
    return {
      z,
      points: [
        [w, y0],
        [0.8 * w, y0 + 0.65 * h],
        [0.35 * w, y0 + h],
        [-0.35 * w, y0 + h],
        [-0.8 * w, y0 + 0.65 * h],
        [-w, y0],
      ],
    };
  };
  exterior.add(
    new Mesh(
      loft([deck(1.36, 0), deck(1.46, 0.14), deck(1.76, 0.10), deck(2.05, 0)], () => FUSE_BLUE),
      mat(0xffffff, { vertexColors: true }),
    ),
  );

  // Small angled windscreen ahead of pilot eye.
  const screen = new Mesh(
    new BoxGeometry(0.32, 0.14, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.36, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, topY + 0.08, EYE.z - 0.22);

  // -------------------------------------------------------------------------
  // 3. PROPELLER (clockwise seen from cockpit: spin = 1, boss tip at z = -2.00)
  // -------------------------------------------------------------------------
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.92);
  propeller.userData.spin = 1;
  // Short rounded metal hub boss extending to z = -2.00 world.
  add(propeller, new Mesh(new CylinderGeometry(0.036, 0.105, 0.14, 12).rotateX(-Math.PI / 2), aluminium), 0, 0, -0.01);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.165, 1.14, 0.042), propWood);
    blade.position.y = sign * 0.65;
    blade.rotation.y = 0.24 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.24, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // -------------------------------------------------------------------------
  // 4. THIN UPPER WING (9.00 m span -> ±4.50 m, upper ailerons only)
  // -------------------------------------------------------------------------
  const upper = new Group();
  upper.position.y = UPPER_Y;
  // Outline in [x, forward (-z)]: LE at z = -0.56, TE at z = +0.84, aileron hinge at z = +0.44.
  const upperOutline: [number, number][] = [
    [-4.34, 0.56],
    [4.34, 0.56],
    [4.50, 0.34],
    [4.46, -0.44],
    [2.48, -0.44],
    [2.48, -0.84],
    [0.48, -0.84],
    [0.32, -0.50],
    [-0.32, -0.50],
    [-0.48, -0.84],
    [-2.48, -0.84],
    [-2.48, -0.44],
    [-4.46, -0.44],
    [-4.50, 0.34],
  ];
  wingPanel(upper, upperOutline, WING_T, wingGreen, skyBlue);
  paintStrips(upper, camoStrips(-4.35, 4.35, 0.52, -0.42, 0.88, 1.95, -0.55), WING_T, wingMauve);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.94, 0.40, s * 3.47, 0, 0.44, wingGreen, skyBlue, 0.05));
    const topCross = balkenkreuz(0.96);
    topCross.rotation.x = -Math.PI / 2;
    add(upper, topCross, s * 3.45, WING_T / 2 + 0.005, 0.02);
  }
  exterior.add(upper);

  // -------------------------------------------------------------------------
  // 5. THIN LOWER WING (8.00 m span -> ±4.00 m, slight positive stagger)
  // -------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    // LE at z = -0.14 (forward +0.14), TE at z = +1.08 (forward -1.08).
    const outline: [number, number][] = [
      [0, 0.14],
      [s * (L - 0.18), 0.14],
      [s * L, -0.06],
      [s * (L - 0.10), -1.04],
      [0, -1.08],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, wingGreen, skyBlue);
    paintStrips(
      half,
      camoStrips(Math.min(0, s * L), Math.max(0, s * L), 0.10, -1.02, 0.78, 1.85, -0.50, 0.35),
      WING_T,
      wingMauve,
    );
    const botCross = balkenkreuz(0.80);
    botCross.rotation.x = Math.PI / 2;
    add(half, botCross, s * (L - 0.88), UNDER_Y, 0.46);
    exterior.add(half);
  }

  // -------------------------------------------------------------------------
  // 6. SIGNATURE TWO-BAY STRUTS & DENSE FLYING/LANDING/INCIDENCE WIRES
  // -------------------------------------------------------------------------
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T / 2;
  const upperBot = UPPER_Y - WING_T / 2;
  const uFrontZ = -0.32;
  const uRearZ = 0.38;
  const lFrontZ = 0.08;
  const lRearZ = 0.76;

  for (const s of [-1, 1]) {
    // Splayed cabane struts supporting the upper center section.
    const cabaneUF = new Vector3(s * 0.46, upperBot, uFrontZ);
    const cabaneUR = new Vector3(s * 0.46, upperBot, uRearZ);
    const fuseTopF = new Vector3(s * 0.34, 0.42, -0.52);
    const fuseTopR = new Vector3(s * 0.34, 0.42, 0.26);
    exterior.add(bar(fuseTopF, cabaneUF, 0.022, steel));
    exterior.add(bar(fuseTopR, cabaneUR, 0.022, steel));
    exterior.add(bar(fuseTopF, cabaneUR, 0.015, steel));

    // Inner bay struts (x = ±1.75) and outer bay struts (x = ±3.35).
    const x1 = s * 1.75;
    const x2 = s * 3.35;
    const ly1 = lowerY(x1);
    const ly2 = lowerY(x2);

    const inUF = new Vector3(x1, upperBot, uFrontZ);
    const inUR = new Vector3(x1, upperBot, uRearZ);
    const inLF = new Vector3(x1, ly1, lFrontZ);
    const inLR = new Vector3(x1, ly1, lRearZ);

    const outUF = new Vector3(x2, upperBot, uFrontZ);
    const outUR = new Vector3(x2, upperBot, uRearZ);
    const outLF = new Vector3(x2, ly2, lFrontZ);
    const outLR = new Vector3(x2, ly2, lRearZ);

    // 4 parallel streamlined steel interplane struts per side (two-bay!).
    exterior.add(bar(inLF, inUF, 0.026, steel));
    exterior.add(bar(inLR, inUR, 0.026, steel));
    exterior.add(bar(outLF, outUF, 0.026, steel));
    exterior.add(bar(outLR, outUR, 0.026, steel));

    // Dense two-bay flying & landing bracing wires:
    const rootLF = new Vector3(s * 0.42, lowerY(0.42), lFrontZ);
    const rootLR = new Vector3(s * 0.42, lowerY(0.42), lRearZ);

    // Inner bay front & rear flying/landing cross-wires.
    exterior.add(bar(rootLF, inUF, 0.0065, wire, 4));
    exterior.add(bar(cabaneUF, inLF, 0.0065, wire, 4));
    exterior.add(bar(rootLR, inUR, 0.0065, wire, 4));
    exterior.add(bar(cabaneUR, inLR, 0.0065, wire, 4));

    // Outer bay front & rear flying/landing cross-wires.
    exterior.add(bar(inLF, outUF, 0.0065, wire, 4));
    exterior.add(bar(inUF, outLF, 0.0065, wire, 4));
    exterior.add(bar(inLR, outUR, 0.0065, wire, 4));
    exterior.add(bar(inUR, outLR, 0.0065, wire, 4));

    // Fore-and-aft incidence cross-wires at both inner & outer bays.
    exterior.add(bar(inLF, inUR, 0.0055, wire, 3));
    exterior.add(bar(inLR, inUF, 0.0055, wire, 3));
    exterior.add(bar(outLF, outUR, 0.0055, wire, 3));
    exterior.add(bar(outLR, outUF, 0.0055, wire, 3));
  }

  // -------------------------------------------------------------------------
  // 7. TAIL: BROAD TAILPLANE + ICONIC TALL SQUARED-OFF RECTANGULAR FIN & RUDDER
  // -------------------------------------------------------------------------
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.22, -2.86],
    [0.22, -2.86],
    [1.26, -3.32],
    [1.38, -3.52],
    [1.38, -3.70],
    [-1.38, -3.70],
    [-1.38, -3.52],
    [-1.26, -3.32],
  ];
  tail.add(new Mesh(slab(tailplane, 0.048), tailWhite));
  add(tail, new Mesh(slab(tailplane, 0.004), skyBlue), 0, -0.027, 0);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.30, 0.42, s * 0.72, 0, 3.70, tailWhite, skyBlue, 0.04));
  }
  exterior.add(tail);

  // Tall angular squared-off vertical fin (Pfalz D.XII trademark).
  const fin: [number, number][] = [
    [-HINGE_Z, 0.14],
    [-2.92, 0.16],
    [-3.18, 0.96],
    [-3.26, 1.02],
    [-HINGE_Z, 1.02],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.048), tailWhite));

  // Tall squared-off rectangular rudder extending aft to z = 4.35 (length = 6.35 m exact).
  const rudderOutline: [number, number][] = [
    [0, -0.10],
    [0.58, -0.08],
    [0.63, 0.02],
    [0.63, 0.98],
    [0.56, 1.04],
    [0, 1.04],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.044), tailWhite));
  for (const s of [-1, 1]) {
    const rc = balkenkreuz(0.42);
    rc.rotation.y = (s * Math.PI) / 2;
    add(rudder, rc, s * 0.025, 0.48, 0.31);
  }
  exterior.add(rudder);

  // Fuselage side Balkenkreuz markings on the white rear flank (between z = 2.05 and 3.00).
  const fuseCrossZ = 2.44;
  const rxAtCross = 0.34 - ((fuseCrossZ - 2.05) / (3.00 - 2.05)) * (0.34 - 0.20);
  const sideWallX = rxAtCross * Math.cos(Math.PI / 8); // octagon flat flank
  const sideSlope = ((0.34 - 0.20) * Math.cos(Math.PI / 8)) / (3.00 - 2.05);
  for (const s of [-1, 1]) {
    const fc = balkenkreuz(0.38);
    fc.rotation.y = Math.atan2(s, sideSlope);
    add(exterior, fc, s * (sideWallX + 0.008), 0.072, fuseCrossZ);
  }

  // -------------------------------------------------------------------------
  // 8. FIXED UNDERCARRIAGE: matches spec gear.mainWheel [0.76, -1.46, -0.56]
  // -------------------------------------------------------------------------
  const AXLE = new Vector3(0, -1.12, -0.56);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.34, -0.40, -1.04), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.026, steel));
    exterior.add(bar(new Vector3(s * 0.34, -0.41, -0.14), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.026, steel));
    // Wheel radius 0.34 -> bottom at -1.12 - 0.34 = -1.46 exact.
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.76, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.11, 14).rotateZ(Math.PI / 2), fuseBlue), s * 0.76, AXLE.y, AXLE.z);
  }
  // Spreader axle + bracing wires.
  exterior.add(bar(new Vector3(-0.79, AXLE.y, AXLE.z), new Vector3(0.79, AXLE.y, AXLE.z), 0.028, steel));
  exterior.add(bar(new Vector3(-0.34, -0.40, -1.04), new Vector3(0.62, AXLE.y, AXLE.z), 0.006, wire, 3));
  exterior.add(bar(new Vector3(0.34, -0.40, -1.04), new Vector3(-0.62, AXLE.y, AXLE.z), 0.006, wire, 3));

  // Tail skid: tip matches spec gear.tail [0, -0.56, 3.68].
  exterior.add(bar(new Vector3(0, -0.10, 3.20), new Vector3(0, -0.54, 3.66), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.14, 3.58), new Vector3(0, -0.40, 3.50), 0.014, steel));

  // -------------------------------------------------------------------------
  // 9. PILOT, COCKPIT INTERIOR & EYE
  // -------------------------------------------------------------------------
  exterior.add(buildPilot(EYE, 0x3b352c));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.38, 0.36);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // -------------------------------------------------------------------------
  // 10. HIT ZONES (all 7 core zones, stackedWingHit for 2 wings)
  // -------------------------------------------------------------------------
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.86, 0.92, 1.15, 0, 0.06, -1.28);
  hit('pilot', 0.50, 0.78, 0.62, 0, 0.58, cockpitZ);
  hit('fuel', 0.68, 0.54, 0.60, 0, 0.05, 0.15);
  add(root, stackedWingHit('hit_wing_L', 2, 4.15, 1.48, 1.55, hitMat), -2.45, 0.27, 0.25);
  add(root, stackedWingHit('hit_wing_R', 2, 4.15, 1.48, 1.55, hitMat), 2.45, 0.27, 0.25);
  hit('tail', 2.85, 1.25, 1.35, 0, 0.38, 3.72);
  hit('fuselage', 0.88, 0.94, 4.60, 0, 0.05, 1.32);

  root.add(exterior, cockpit, eye);
  return root;
}
