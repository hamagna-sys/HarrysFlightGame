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
import { balkenkreuz, buildCockpit, buildPilot, camoStrips, flap, paintStrips, wingPanel } from './biplaneParts';

/**
 * Low-poly LFG Roland D.VIb (1918), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.42 m (±4.71 m upper, ±4.22 m lower), length 6.32 m
 * (-2.02 m spinner tip to +4.30 m rudder trailing edge).
 *
 * Iconic silhouette:
 *   - Clinker-built (lapstrake) varnished spruce boat-hull fuselage with alternating warm
 *     honey-timber bands and physical longitudinal lapstrake ribs along both flanks.
 *   - Tall narrow streamlined dorsal wing pylon/neck joining the upper fuselage directly to
 *     the upper wing centre section (signature Roland high-visibility layout).
 *   - Deep prominent ventral keel fin beneath the tail supporting the tail skid and lower rudder.
 *   - Clean single-bay interplane struts, green & mauve camouflaged wings over pale blue
 *     undersides, exposed 200 hp Benz Bz.IIIa inline-6 cylinders, and crisp Balkenkreuz.
 */

const SPRUCE_LIGHT = 0xc99652; // warm honey varnished spruce planks
const SPRUCE_DARK = 0xa87638; // deeper amber varnished clinker planks
const SPRUCE_RIB = 0x8a5b24; // raised lapstrake plank edges
const COWL_GREY = 0x7a8387; // brushed grey-aluminium nose cowling
const WING_GREEN = 0x455a37; // German dark green wing camouflage
const WING_MAUVE = 0x6d5466; // German mauve wing camouflage
const SKY_BLUE = 0x9ec0d4; // pale blue undersides
const RUDDER_WHITE = 0xe4dfd2; // warm off-white rudder (distinct from Balkenkreuz white 0xf1efe8)
const WOOD = 0x734a28;
const PROP_WOOD = 0x5c3318;
const STEEL = 0x2b2d30;
const ALUMINIUM = 0x9aa2a8;
const EXHAUST = 0x47382e;

/** Rudder hinge line (end of the clinker fuselage & ventral keel). */
const HINGE_Z = 3.74;
/** Pilot eye position behind the upper wing trailing-edge cutout. */
const EYE = new Vector3(0, 0.79, 0.86);

const UPPER_Y = 0.96;
const WING_T = 0.064;
const LOWER_ROOT = new Vector3(0.40, -0.42, 0);
const DIHEDRAL = (1.8 * Math.PI) / 180;
const LOWER_SPAN = 3.82; // 0.40 + 3.82 = 4.22 m -> 8.44 m lower span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.02;

/** 12-gon marine boat-hull cross-section (anticlockwise seen from +Z). */
function clinkerStation(z: number, rx: number, ry: number, cy: number): LoftStation {
  const pts: [number, number][] = [];
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + (i + 0.5) * (Math.PI / 6);
    pts.push([Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return { z, points: pts };
}

export function createRolandDVI(): Group {
  const root = new Group();
  root.name = 'roland-dvi';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const spruceLight = mat(SPRUCE_LIGHT, { roughness: 0.55 });
  const spruceDark = mat(SPRUCE_DARK, { roughness: 0.58 });
  const spruceRib = mat(SPRUCE_RIB, { roughness: 0.62 });
  const cowlGrey = mat(COWL_GREY, { metalness: 0.45, roughness: 0.48 });
  const wingGreen = mat(WING_GREEN);
  const wingMauve = mat(WING_MAUVE);
  const skyBlue = mat(SKY_BLUE, { emissive: 0x242e36 });
  const rudderWhite = mat(RUDDER_WHITE, { roughness: 0.72 });
  const wood = mat(WOOD, { roughness: 0.62 });
  const propWood = mat(PROP_WOOD, { roughness: 0.48 });
  const steel = mat(STEEL, { metalness: 0.55, roughness: 0.45 });
  const aluminium = mat(ALUMINIUM, { metalness: 0.65, roughness: 0.38 });
  const exhaustMat = mat(EXHAUST, { metalness: 0.5, roughness: 0.65 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1e2022, { metalness: 0.55 });

  // -------------------------------------------------------------------------
  // 1. CLINKER-BUILT (LAPSTRAKE) VARNISHED SPRUCE BOAT-HULL FUSELAGE
  // -------------------------------------------------------------------------
  const hullDefs: [z: number, rx: number, ry: number, cy: number][] = [
    [-1.84, 0.23, 0.24, NOSE_Y], // nose bulkhead meeting streamlined spinner
    [-1.12, 0.42, 0.46, 0.03], // end of metal engine cowling -> start of clinker wood
    [-0.10, 0.46, 0.49, 0.03],
    [0.90, 0.44, 0.48, 0.04], // cockpit station: top flat = 0.04 + 0.48 * 0.966 = 0.504
    [1.95, 0.34, 0.38, 0.06],
    [2.95, 0.20, 0.26, 0.08],
    [HINGE_Z, 0.045, 0.14, 0.10],
  ];
  const fuselage: LoftStation[] = hullDefs.map(([z, rx, ry, cy]) => clinkerStation(z, rx, ry, cy));
  // Segment 0 = grey metal nose cowl; segments 1..5 = alternating clinker spruce plank bands!
  const fuselageGeo = loft(fuselage, (segment, edge) => {
    if (segment === 0) return COWL_GREY;
    return edge % 2 === 0 ? SPRUCE_LIGHT : SPRUCE_DARK;
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true, roughness: 0.56 })));

  // Physical raised longitudinal lapstrake strake ribs along both wooden flanks (z = -1.12 to 3.74).
  const strakeAngles = [-0.62, -0.22, 0.18, 0.58]; // 4 sculpted horizontal plank overlap ribs per side
  for (const s of [-1, 1]) {
    for (const ang of strakeAngles) {
      for (let i = 1; i < hullDefs.length - 1; i++) {
        const [z0, rx0, ry0, cy0] = hullDefs[i];
        const [z1, rx1, ry1, cy1] = hullDefs[i + 1];
        const p0 = new Vector3(s * (Math.cos(ang) * rx0 + 0.008), cy0 + Math.sin(ang) * ry0, z0);
        const p1 = new Vector3(s * (Math.cos(ang) * rx1 + 0.008), cy1 + Math.sin(ang) * ry1, z1);
        exterior.add(bar(p0, p1, 0.011, spruceRib, 4));
      }
    }
  }

  // Exposed upright 200 hp Benz Bz.IIIa 6-cylinder inline engine & starboard exhaust manifold.
  add(exterior, new Mesh(new BoxGeometry(0.16, 0.14, 1.04), steel), 0, 0.55, -1.04);
  add(exterior, new Mesh(new CylinderGeometry(0.042, 0.042, 0.98, 8).rotateX(Math.PI / 2), aluminium), 0, 0.63, -1.04);
  for (let c = 0; c < 6; c++) {
    const cz = -1.48 + c * 0.175;
    add(exterior, new Mesh(new CylinderGeometry(0.062, 0.066, 0.15, 8), steel), 0, 0.48, cz);
    exterior.add(bar(new Vector3(0.08, 0.48, cz), new Vector3(0.41, 0.35, cz + 0.04), 0.018, exhaustMat, 5));
  }
  exterior.add(bar(new Vector3(0.41, 0.35, -1.45), new Vector3(0.46, 0.29, -0.26), 0.040, exhaustMat, 7));
  exterior.add(bar(new Vector3(0.46, 0.29, -0.26), new Vector3(0.49, 0.22, 0.28), 0.038, exhaustMat, 7));
  const exhaust1 = named(new Object3D(), 'exhaust_1');
  exhaust1.position.set(0.50, 0.21, 0.30);
  exterior.add(exhaust1);

  // -------------------------------------------------------------------------
  // 2. ICONIC TALL NARROW DORSAL PYLON / NECK JOINING FUSELAGE TO UPPER WING
  // -------------------------------------------------------------------------
  const upperBot = UPPER_Y - WING_T / 2;
  const pylonStation = (z: number, hwBot: number, hwTop: number, yBot: number, yTop: number): LoftStation => ({
    z,
    points: [
      [hwBot, yBot],
      [hwTop, yTop],
      [-hwTop, yTop],
      [-hwBot, yBot],
    ],
  });
  // Sculpted streamlined central neck rising from fuselage spine (y = 0.46) into upper wing (y = 0.94).
  const pylonStations: LoftStation[] = [
    pylonStation(-0.62, 0.025, 0.02, 0.46, 0.88),
    pylonStation(-0.42, 0.085, 0.062, 0.46, upperBot + 0.01),
    pylonStation(0.08, 0.085, 0.062, 0.47, upperBot + 0.01),
    pylonStation(0.32, 0.028, 0.022, 0.47, upperBot),
  ];
  exterior.add(
    new Mesh(
      loft(pylonStations, (seg, edge) => (seg === 0 ? COWL_GREY : edge % 2 === 0 ? SPRUCE_DARK : SPRUCE_LIGHT)),
      mat(0xffffff, { vertexColors: true, roughness: 0.56 }),
    ),
  );
  // Subtle lateral stiffening struts framing the narrow dorsal pylon.
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.34, 0.42, -0.46), new Vector3(s * 0.46, upperBot, -0.34), 0.018, steel));
    exterior.add(bar(new Vector3(s * 0.34, 0.42, 0.16), new Vector3(s * 0.46, upperBot, 0.24), 0.018, steel));
  }

  // Twin synchronised 7.92 mm Spandau LMG 08/15 machine guns flanking the dorsal pylon.
  for (const [i, gx] of [[1, -0.155], [2, 0.155]] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.072, 0.10, 0.30), steel), gx, 0.56, 0.20);
    add(exterior, new Mesh(new CylinderGeometry(0.034, 0.034, 0.78, 8).rotateX(Math.PI / 2), steel), gx, 0.57, -0.34);
    add(exterior, new Mesh(new CylinderGeometry(0.022, 0.026, 0.14, 6).rotateX(Math.PI / 2), steel), gx, 0.57, -0.78);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(gx, 0.57, -0.86);
    exterior.add(muzzle);
  }

  // -------------------------------------------------------------------------
  // 3. COCKPIT OPENING, LEATHER COAMING, HEADREST & WINDSCREEN
  // -------------------------------------------------------------------------
  const topY = 0.502;
  const cockpitZ = EYE.z + 0.12; // z = 0.98, aligned around pilot torso & shoulders
  const hole = new Mesh(new CircleGeometry(0.285, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, topY + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.275, 0.335, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, topY + 0.008, cockpitZ);
  const bolster = new Mesh(new TorusGeometry(0.295, 0.034, 6, 12, Math.PI), leather);
  bolster.rotation.x = Math.PI / 2;
  add(exterior, bolster, 0, topY + 0.012, cockpitZ + 0.02);

  // Varnished spruce headrest fairing behind cockpit.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.11 + 0.08 * Math.min(h / 0.13, 1);
    const y0 = 0.48 - Math.max(0, z - 1.32) * 0.07;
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
      loft([deck(1.30, 0), deck(1.40, 0.13), deck(1.68, 0.09), deck(1.98, 0)], () => SPRUCE_LIGHT),
      mat(0xffffff, { vertexColors: true, roughness: 0.56 }),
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
  // 4. STREAMLINED SPINNER & TWO-BLADE PROPELLER (tip at z = -2.02)
  // -------------------------------------------------------------------------
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.90);
  propeller.userData.spin = 1; // clockwise seen from cockpit
  // Rounded streamlined spinner cone extending to z = -2.02 world.
  add(propeller, new Mesh(new CylinderGeometry(0.03, 0.23, 0.24, 14).rotateX(-Math.PI / 2), cowlGrey), 0, 0, 0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.17, 1.18, 0.044), propWood);
    blade.position.y = sign * 0.67;
    blade.rotation.y = 0.24 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.26, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // -------------------------------------------------------------------------
  // 5. UPPER WING (9.42 m span -> ±4.71 m, upper ailerons only)
  // -------------------------------------------------------------------------
  const upper = new Group();
  upper.position.y = UPPER_Y;
  // Outline in [x, forward (-z)]: LE at z = -0.58, TE at z = +0.86, aileron hinge at z = +0.46.
  const upperOutline: [number, number][] = [
    [-4.48, 0.58],
    [4.48, 0.58],
    [4.71, 0.34],
    [4.66, -0.46],
    [2.56, -0.46],
    [2.56, -0.86],
    [0.50, -0.86],
    [0.34, -0.48],
    [-0.34, -0.48],
    [-0.50, -0.86],
    [-2.56, -0.86],
    [-2.56, -0.46],
    [-4.66, -0.46],
    [-4.71, 0.34],
  ];
  wingPanel(upper, upperOutline, WING_T, wingGreen, skyBlue);
  paintStrips(upper, camoStrips(-4.55, 4.55, 0.54, -0.44, 0.92, 2.05, -0.58), WING_T, wingMauve);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.06, 0.40, s * 3.60, 0, 0.46, wingGreen, skyBlue, 0.05));
    const topCross = balkenkreuz(0.98);
    topCross.rotation.x = -Math.PI / 2;
    add(upper, topCross, s * 3.58, WING_T / 2 + 0.005, 0.02);
  }
  exterior.add(upper);

  // -------------------------------------------------------------------------
  // 6. LOWER WING (8.44 m span -> ±4.22 m, slight positive stagger & dihedral)
  // -------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    // LE at z = -0.18 (forward +0.18), TE at z = +1.04 (forward -1.04).
    const outline: [number, number][] = [
      [0, 0.18],
      [s * (L - 0.20), 0.18],
      [s * L, -0.04],
      [s * (L - 0.12), -1.00],
      [0, -1.04],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, wingGreen, skyBlue);
    paintStrips(
      half,
      camoStrips(Math.min(0, s * L), Math.max(0, s * L), 0.14, -0.98, 0.82, 1.90, -0.52, 0.35),
      WING_T,
      wingMauve,
    );
    const botCross = balkenkreuz(0.82);
    botCross.rotation.x = Math.PI / 2;
    add(half, botCross, s * (L - 0.92), UNDER_Y, 0.42);
    exterior.add(half);
  }

  // -------------------------------------------------------------------------
  // 7. CLEAN SINGLE-BAY INTERPLANE STRUTS & RIGGING WIRES
  // -------------------------------------------------------------------------
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T / 2;
  const uFrontZ = -0.34;
  const uRearZ = 0.38;
  const lFrontZ = 0.04;
  const lRearZ = 0.72;

  for (const s of [-1, 1]) {
    const sx = s * 2.86;
    const ly = lowerY(sx);

    const uF = new Vector3(sx, upperBot, uFrontZ);
    const uR = new Vector3(sx, upperBot, uRearZ);
    const lF = new Vector3(sx, ly, lFrontZ);
    const lR = new Vector3(sx, ly, lRearZ);

    // Clean single pair of streamlined wooden interplane struts per side.
    exterior.add(bar(lF, uF, 0.030, spruceDark));
    exterior.add(bar(lR, uR, 0.030, spruceDark));

    // Clean single-bay flying & landing bracing wires + strut incidence wires.
    const rootLF = new Vector3(s * 0.44, lowerY(0.44), lFrontZ);
    const rootLR = new Vector3(s * 0.44, lowerY(0.44), lRearZ);
    const topRootF = new Vector3(s * 0.46, upperBot, uFrontZ);
    const topRootR = new Vector3(s * 0.46, upperBot, uRearZ);

    exterior.add(bar(rootLF, uF, 0.007, wire, 4));
    exterior.add(bar(topRootF, lF, 0.007, wire, 4));
    exterior.add(bar(rootLR, uR, 0.007, wire, 4));
    exterior.add(bar(topRootR, lR, 0.007, wire, 4));
    exterior.add(bar(lF, uR, 0.0055, wire, 3));
    exterior.add(bar(lR, uF, 0.0055, wire, 3));
  }

  // -------------------------------------------------------------------------
  // 8. TAIL: BROAD TAILPLANE + DORSAL FIN + DEEP VENTRAL KEEL FIN + RUDDER
  // -------------------------------------------------------------------------
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.24, -2.86],
    [0.24, -2.86],
    [1.30, -3.32],
    [1.42, -3.54],
    [1.42, -3.72],
    [-1.42, -3.72],
    [-1.42, -3.54],
    [-1.30, -3.32],
  ];
  tail.add(new Mesh(slab(tailplane, 0.048), wingGreen));
  add(tail, new Mesh(slab(tailplane, 0.004), skyBlue), 0, -0.027, 0);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.34, 0.44, s * 0.74, 0, 3.72, wingGreen, skyBlue, 0.04));
  }
  exterior.add(tail);

  // Curved dorsal fin (varnished spruce).
  const dorsalFin: [number, number][] = [
    [-HINGE_Z, 0.14],
    [-2.82, 0.15],
    [-3.18, 0.48],
    [-3.52, 0.84],
    [-HINGE_Z, 0.90],
  ];
  exterior.add(new Mesh(sideSlab(dorsalFin, 0.052), spruceLight));

  // ICONIC DEEP VENTRAL KEEL FIN beneath the tail (signature Roland D.VI silhouette!).
  const ventralKeel: [number, number][] = [
    [-HINGE_Z, 0.02],
    [-2.38, -0.14],
    [-2.82, -0.34],
    [-3.28, -0.45],
    [-HINGE_Z, -0.46],
  ];
  exterior.add(new Mesh(sideSlab(ventralKeel, 0.064), spruceDark));

  // Tall rounded Roland rudder extending aft to z = 4.30 (length = 6.32 m exact), with lower tab matching ventral keel.
  const rudderOutline: [number, number][] = [
    [0, -0.44],
    [0.24, -0.40],
    [0.44, -0.16],
    [0.56, 0.18],
    [0.56, 0.66],
    [0.44, 0.94],
    [0.22, 1.02],
    [0, 0.92],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.044), rudderWhite));
  for (const s of [-1, 1]) {
    const rc = balkenkreuz(0.38);
    rc.rotation.y = (s * Math.PI) / 2;
    add(rudder, rc, s * 0.025, 0.42, 0.27);
  }
  exterior.add(rudder);

  // Fuselage side Balkenkreuz markings on the clinker-built spruce flanks (between z = 1.95 and 2.95).
  const fuseCrossZ = 2.34;
  const rxAtCross = 0.34 - ((fuseCrossZ - 1.95) / (2.95 - 1.95)) * (0.34 - 0.20);
  const sideWallX = rxAtCross * Math.cos(Math.PI / 12); // 12-gon flat flank
  const sideSlope = ((0.34 - 0.20) * Math.cos(Math.PI / 12)) / (2.95 - 1.95);
  for (const s of [-1, 1]) {
    const fc = balkenkreuz(0.38);
    fc.rotation.y = Math.atan2(s, sideSlope);
    add(exterior, fc, s * (sideWallX + 0.022), 0.068, fuseCrossZ);
  }

  // -------------------------------------------------------------------------
  // 9. FIXED UNDERCARRIAGE: matches spec gear.mainWheel [0.78, -1.48, -0.58]
  // -------------------------------------------------------------------------
  const AXLE = new Vector3(0, -1.14, -0.58);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.34, -0.40, -1.04), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.026, steel));
    exterior.add(bar(new Vector3(s * 0.34, -0.41, -0.14), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.026, steel));
    // Wheel radius 0.34 -> bottom at -1.14 - 0.34 = -1.48 exact.
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.78, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.11, 14).rotateZ(Math.PI / 2), wingGreen), s * 0.78, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.81, AXLE.y, AXLE.z), new Vector3(0.81, AXLE.y, AXLE.z), 0.028, steel));
  exterior.add(bar(new Vector3(-0.34, -0.40, -1.04), new Vector3(0.64, AXLE.y, AXLE.z), 0.006, wire, 3));
  exterior.add(bar(new Vector3(0.34, -0.40, -1.04), new Vector3(-0.64, AXLE.y, AXLE.z), 0.006, wire, 3));

  // Tail skid mounted beneath the deep ventral keel: tip matches spec gear.tail [0, -0.62, 3.66].
  exterior.add(bar(new Vector3(0, -0.34, 3.24), new Vector3(0, -0.60, 3.64), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.42, 3.56), new Vector3(0, -0.52, 3.48), 0.014, steel));

  // -------------------------------------------------------------------------
  // 10. PILOT, COCKPIT INTERIOR & EYE
  // -------------------------------------------------------------------------
  exterior.add(buildPilot(EYE, 0x3b2d22));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.38, 0.36);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // -------------------------------------------------------------------------
  // 11. HIT ZONES (all 7 core zones, stackedWingHit for 2 wings)
  // -------------------------------------------------------------------------
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.86, 0.92, 1.15, 0, 0.06, -1.24);
  hit('pilot', 0.50, 0.78, 0.62, 0, 0.59, cockpitZ);
  hit('fuel', 0.68, 0.54, 0.60, 0, 0.05, 0.12);
  add(root, stackedWingHit('hit_wing_L', 2, 4.35, 1.48, 1.55, hitMat), -2.55, 0.27, 0.22);
  add(root, stackedWingHit('hit_wing_R', 2, 4.35, 1.48, 1.55, hitMat), 2.55, 0.27, 0.22);
  hit('tail', 2.92, 1.48, 1.35, 0, 0.28, 3.72);
  hit('fuselage', 0.88, 0.94, 4.60, 0, 0.05, 1.28);

  root.add(exterior, cockpit, eye);
  return root;
}
