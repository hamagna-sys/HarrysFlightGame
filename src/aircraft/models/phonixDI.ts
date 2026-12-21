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
import { balkenkreuz, buildCockpit, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Phönix D.I (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.80 m (±4.90 m upper, ±4.50 m lower), length 6.62 m
 * (-2.08 m prop hub nose to +4.54 m balanced rudder trailing edge).
 *
 * Iconic silhouette:
 *   - Deep, tall slab-sided varnished plywood fuselage with a flat blunt frontal radiator nose
 *     (no spinner) and brushed aluminium engine side panels.
 *   - Exposed upright 200 hp Hiero 6-cylinder inline engine with a signature tall flared exhaust
 *     chimney stack angling upward over the starboard upper wing.
 *   - Twin buried synchronised 8 mm Schwarzlose machine guns with flush nose flash-tubes.
 *   - Broad swept-back biplane wings (~5° sweep) with signature forward-leaning interplane struts
 *     and rigid N-cabane struts.
 *   - Squared-off dorsal & ventral tail fins with an aerodynamically balanced horn rudder.
 *   - Austro-Hungarian olive & ochre camouflaged wings over cream linen undersides, KuK black
 *     crosses, and red-white-red Austro-Hungarian stripes on the rudder and upper wingtips.
 */

// Primary livery palette (cleanly separated from national markings & crew colours)
const PLYWOOD_MAIN = 0xb88446; // warm varnished birch plywood fuselage
const PLYWOOD_TRIM = 0x946430; // darker varnished plywood longerons & trim
const AH_OLIVE = 0x5d6238; // Austro-Hungarian khaki-olive wing base
const AH_OCHRE = 0xa3894c; // Austro-Hungarian ochre-tan wing camouflage
const LINEN = 0xdad0b2; // warm cream doped linen undersides

// Markings (distinct from ENEMY_LIVERIES keys so recolouring never touches emblems)
const STRIPE_RED = 0xb01e1c; // Austro-Hungarian red band
const STRIPE_WHITE = 0xebe6da; // Austro-Hungarian white band (distinct from Balkenkreuz 0xf1efe8)

// Structural & mechanical materials
const COWL_METAL = 0x7e8589; // brushed aluminium nose cowling
const RADIATOR_BRASS = 0x8c6d36; // brass/copper frontal honeycomb radiator
const RADIATOR_CORE = 0x3b2f1d; // dark radiator mesh core
const WOOD = 0x6e4726;
const PROP_WOOD = 0x542f16;
const STEEL = 0x2c2e30;
const ALUMINIUM = 0xa4acb2;
const EXHAUST = 0x45372d;

/** Rudder hinge line (vertical sternpost at end of fuselage). */
const HINGE_Z = 3.92;
/** Pilot eye position behind the upper wing cutout. */
const EYE = new Vector3(0, 0.82, 0.96);

const UPPER_Y = 1.04;
const WING_T = 0.068;
const LOWER_ROOT = new Vector3(0.42, -0.44, 0);
const DIHEDRAL = (1.5 * Math.PI) / 180;
const LOWER_SPAN = 4.08; // 0.42 + 4.08 = 4.50 m -> 9.00 m lower span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

/** Wing backward sweep tangent (~4.9°). */
const SWEEP_TAN = 0.086;

/** Slab-sided deep Phönix fuselage cross-section with tall flat vertical flanks. */
function slabStation(z: number, hw: number, bottom: number, top: number): LoftStation {
  const h = top - bottom;
  return {
    z,
    points: [
      [0.86 * hw, bottom],
      [hw, bottom + 0.08 * h],
      [hw, top - 0.14 * h],
      [0.64 * hw, top],
      [-0.64 * hw, top],
      [-hw, top - 0.14 * h],
      [-hw, bottom + 0.08 * h],
      [-0.86 * hw, bottom],
    ],
  };
}

/** Leading-edge Z of the upper wing at spanwise |x|. */
function upperLeZ(absX: number): number {
  return -0.66 + Math.max(0, absX - 0.48) * SWEEP_TAN;
}

/** Trailing-edge Z of the upper wing at spanwise |x|. */
function upperTeZ(absX: number): number {
  return 0.76 + Math.max(0, absX - 0.48) * SWEEP_TAN;
}

export function createPhonixDI(): Group {
  const root = new Group();
  root.name = 'phonix-di';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const plywoodMain = mat(PLYWOOD_MAIN, { roughness: 0.56 });
  const plywoodTrim = mat(PLYWOOD_TRIM, { roughness: 0.60 });
  const ahOlive = mat(AH_OLIVE);
  const ahOchre = mat(AH_OCHRE);
  const linen = mat(LINEN, { emissive: 0x242119 });
  const stripeRed = mat(STRIPE_RED, { roughness: 0.65 });
  const stripeWhite = mat(STRIPE_WHITE, { roughness: 0.70 });
  const cowlMetal = mat(COWL_METAL, { metalness: 0.48, roughness: 0.44 });
  const radBrass = mat(RADIATOR_BRASS, { metalness: 0.58, roughness: 0.36 });
  const radCore = mat(RADIATOR_CORE, { metalness: 0.35, roughness: 0.72 });
  const wood = mat(WOOD, { roughness: 0.62 });
  const propWood = mat(PROP_WOOD, { roughness: 0.48 });
  const steel = mat(STEEL, { metalness: 0.52, roughness: 0.45 });
  const aluminium = mat(ALUMINIUM, { metalness: 0.65, roughness: 0.35 });
  const exhaustMat = mat(EXHAUST, { metalness: 0.5, roughness: 0.65 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1d1f21, { metalness: 0.55 });

  // -------------------------------------------------------------------------
  // 1. DEEP, TALL SLAB-SIDED VARNISHED PLYWOOD FUSELAGE + BLUNT RADIATOR NOSE
  // -------------------------------------------------------------------------
  const fuselage: LoftStation[] = [
    slabStation(-1.94, 0.30, -0.34, 0.36), // flat blunt nose bulkhead
    slabStation(-1.12, 0.42, -0.45, 0.50), // aft of metal cowling -> plywood begins
    slabStation(-0.05, 0.44, -0.47, 0.54), // full-depth slab-sided mid-fuselage
    slabStation(1.10, 0.43, -0.45, 0.54), // cockpit station (top decking y = 0.54)
    slabStation(2.38, 0.31, -0.32, 0.42), // tapered plywood rear
    slabStation(3.45, 0.15, -0.17, 0.29),
    station(HINGE_Z, 0.04, -0.06, 0.22), // vertical sternpost
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => {
    if (segment === 0) return COWL_METAL;
    if (undersideEdge(edge)) return PLYWOOD_TRIM;
    return PLYWOOD_MAIN;
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true, roughness: 0.56 })));

  // Iconic Phönix flat blunt frontal radiator framed in brass/copper right behind the prop.
  add(exterior, new Mesh(new BoxGeometry(0.56, 0.64, 0.06), radBrass), 0, 0.01, -1.94);
  add(exterior, new Mesh(new BoxGeometry(0.46, 0.54, 0.04), radCore), 0, 0.01, -1.965);
  // Subtle horizontal radiator louvre slats + top brass filler cap.
  for (let i = -3; i <= 3; i++) {
    add(exterior, new Mesh(new BoxGeometry(0.45, 0.014, 0.016), radBrass), 0, 0.01 + i * 0.072, -1.982);
  }
  add(exterior, new Mesh(new CylinderGeometry(0.032, 0.038, 0.08, 8), radBrass), 0, 0.37, -1.90);

  // Subtle dark varnished longitudinal side trim battens highlighting the slab-sided wood hull.
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.425, 0.38, -1.10), new Vector3(s * 0.435, 0.40, 1.10), 0.012, plywoodTrim, 4));
    exterior.add(bar(new Vector3(s * 0.435, 0.40, 1.10), new Vector3(s * 0.055, 0.19, HINGE_Z), 0.011, plywoodTrim, 4));
    exterior.add(bar(new Vector3(s * 0.425, -0.37, -1.10), new Vector3(s * 0.435, -0.39, 1.10), 0.012, plywoodTrim, 4));
    exterior.add(bar(new Vector3(s * 0.435, -0.39, 1.10), new Vector3(s * 0.055, -0.04, HINGE_Z), 0.011, plywoodTrim, 4));
  }

  // -------------------------------------------------------------------------
  // 2. EXPOSED UPRIGHT 200 HP HIERO 6-CYL INLINE ENGINE + TALL FLARED EXHAUST
  // -------------------------------------------------------------------------
  add(exterior, new Mesh(new BoxGeometry(0.18, 0.22, 1.06), steel), 0, 0.56, -1.24);
  add(exterior, new Mesh(new CylinderGeometry(0.046, 0.046, 1.02, 8).rotateX(Math.PI / 2), aluminium), 0, 0.69, -1.24);
  for (let c = 0; c < 6; c++) {
    const cz = -1.68 + c * 0.175;
    add(exterior, new Mesh(new CylinderGeometry(0.064, 0.068, 0.18, 8), steel), 0, 0.51, cz);
    // Individual exhaust stubs feeding into the starboard collector pipe.
    exterior.add(bar(new Vector3(0.08, 0.56, cz), new Vector3(0.26, 0.58, cz + 0.03), 0.018, exhaustMat, 5));
  }
  // Signature tall flared exhaust stack sweeping upward and aft along starboard side.
  exterior.add(bar(new Vector3(0.26, 0.58, -1.66), new Vector3(0.28, 0.62, -0.78), 0.040, exhaustMat, 7));
  exterior.add(bar(new Vector3(0.28, 0.62, -0.78), new Vector3(0.36, 1.24, -0.40), 0.044, exhaustMat, 8));
  // Flared trumpet exhaust mouth protruding cleanly above the upper wing center.
  const flare = new Mesh(new CylinderGeometry(0.068, 0.044, 0.18, 8), exhaustMat);
  flare.rotation.x = 0.54;
  flare.rotation.z = -0.12;
  add(exterior, flare, 0.37, 1.31, -0.35);
  const exhaust1 = named(new Object3D(), 'exhaust_1');
  exhaust1.position.set(0.38, 1.38, -0.30);
  exterior.add(exhaust1);

  // Twin buried synchronised 8 mm Schwarzlose MGs (recessed inside nose decking, flash-tubes emerging).
  for (const [i, gx] of [[1, -0.19], [2, 0.19]] as const) {
    // Low-profile gun trough fairing along cowling + projecting steel muzzle flash-tube.
    add(exterior, new Mesh(new BoxGeometry(0.065, 0.065, 0.42), cowlMetal), gx, 0.46, -1.20);
    add(exterior, new Mesh(new CylinderGeometry(0.022, 0.024, 0.34, 7).rotateX(Math.PI / 2), steel), gx, 0.46, -1.56);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(gx, 0.46, -1.75);
    exterior.add(muzzle);
  }

  // -------------------------------------------------------------------------
  // 3. COCKPIT OPENING, LEATHER COAMING, HEADREST & WINDSCREEN
  // -------------------------------------------------------------------------
  const topY = 0.54;
  const cockpitZ = EYE.z + 0.12; // z = 1.08, aligned cleanly with pilot torso
  const hole = new Mesh(new CircleGeometry(0.295, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, topY + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.285, 0.345, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, topY + 0.008, cockpitZ);
  const bolster = new Mesh(new TorusGeometry(0.305, 0.034, 6, 12, Math.PI), leather);
  bolster.rotation.x = Math.PI / 2;
  add(exterior, bolster, 0, topY + 0.014, cockpitZ + 0.02);

  // Varnished plywood headrest fairing behind the pilot.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.12 + 0.07 * Math.min(h / 0.13, 1);
    const y0 = 0.52 - Math.max(0, z - 1.38) * 0.085;
    return {
      z,
      points: [
        [w, y0],
        [0.82 * w, y0 + 0.65 * h],
        [0.35 * w, y0 + h],
        [-0.35 * w, y0 + h],
        [-0.82 * w, y0 + 0.65 * h],
        [-w, y0],
      ],
    };
  };
  exterior.add(
    new Mesh(
      loft([deck(1.38, 0), deck(1.48, 0.13), deck(1.78, 0.09), deck(2.12, 0)], () => PLYWOOD_MAIN),
      mat(0xffffff, { vertexColors: true, roughness: 0.56 }),
    ),
  );

  // Framed angled windscreen ahead of pilot eye.
  const screen = new Mesh(
    new BoxGeometry(0.34, 0.14, 0.012),
    mat(0xbfd6de, { transparent: true, opacity: 0.36, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, topY + 0.08, EYE.z - 0.24);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.17, topY + 0.01, EYE.z - 0.27), new Vector3(s * 0.17, topY + 0.14, EYE.z - 0.21), 0.008, steel, 4));
  }

  // -------------------------------------------------------------------------
  // 4. BLUNT PROPELLER HUB & TWO-BLADE WOODEN PROPELLER (front tip at z = -2.08)
  // -------------------------------------------------------------------------
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.02);
  propeller.userData.spin = 1;
  // Compact blunt metal hub boss (no Albatros spinner), reaching z = -2.08 world.
  add(propeller, new Mesh(new CylinderGeometry(0.085, 0.125, 0.12, 12).rotateX(-Math.PI / 2), cowlMetal), 0, 0, 0);
  add(propeller, new Mesh(new CylinderGeometry(0.035, 0.065, 0.04, 10).rotateX(-Math.PI / 2), steel), 0, 0, -0.04);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.175, 1.14, 0.044), propWood);
    blade.position.y = sign * 0.65;
    blade.rotation.y = 0.25 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.22, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // -------------------------------------------------------------------------
  // 5. SWEPT-BACK BROAD UPPER WING (9.80 m span -> ±4.90 m, swept ailerons)
  // -------------------------------------------------------------------------
  const upper = new Group();
  upper.position.y = UPPER_Y;
  // Planform outline in [x, forward (-z)]: center straight, outboard swept back ~4.9°.
  const leTipF = -upperLeZ(4.78); // +0.29
  const teMidF = -upperTeZ(2.65); // -0.947
  const aileronInZ = 0.565;
  const aileronOutZ = 0.752;
  const upperOutline: [number, number][] = [
    [-0.48, 0.66],
    [0.48, 0.66],
    [4.78, leTipF],
    [4.90, 0.02],
    [4.84, -aileronOutZ],
    [2.65, -aileronInZ],
    [2.65, teMidF],
    [0.48, -0.76],
    [0.34, -0.46],
    [-0.34, -0.46],
    [-0.48, -0.76],
    [-2.65, teMidF],
    [-2.65, -aileronInZ],
    [-4.84, -aileronOutZ],
    [-4.90, 0.02],
    [-4.78, leTipF],
  ];
  wingPanel(upper, upperOutline, WING_T, ahOlive, linen);

  // Austro-Hungarian ochre-tan camouflaged patches over olive upper wing (kept inboard of wingtip stripes).
  for (const s of [-1, 1]) {
    const patches: [number, number][] = [
      [0.85, 1.95],
      [2.35, 3.30],
    ];
    for (const [xA, xB] of patches) {
      const fA0 = -upperLeZ(xA) - 0.03;
      const fB0 = -upperLeZ(xB) - 0.03;
      const fA1 = -(xA < 2.60 ? upperTeZ(xA) : aileronInZ + (xA - 2.65) * SWEEP_TAN) + 0.04;
      const fB1 = -(xB < 2.60 ? upperTeZ(xB) : aileronInZ + (xB - 2.65) * SWEEP_TAN) + 0.04;
      const quad: [number, number][] = [
        [s * xA, fA0],
        [s * xB, fB0],
        [s * (xB - 0.16), fB1],
        [s * (xA - 0.16), fA1],
      ];
      if (s < 0) quad.reverse();
      add(upper, new Mesh(slab(quad, 0.003), ahOchre), 0, WING_T / 2 + 0.002, 0);
    }
  }

  // Swept ailerons aligned with the swept trailing edge hinge line.
  const sweepRad = Math.atan2(aileronOutZ - aileronInZ, 4.84 - 2.65);
  const ailMidX = 3.77;
  const ailMidZ = aileronInZ + (ailMidX - 2.65) * SWEEP_TAN;
  for (const s of [-1, 1]) {
    const ail = flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.08, 0.36, s * ailMidX, 0, ailMidZ, ahOlive, linen, 0.05);
    ail.rotation.y = -s * sweepRad;
    upper.add(ail);

    // Bold Austro-Hungarian red-white-red wingtip stripes (chordwise near outer wingtip).
    const tipBands: [number, number, MeshStandardMaterial][] = [
      [4.18, 4.38, stripeRed],
      [4.38, 4.58, stripeWhite],
      [4.58, 4.78, stripeRed],
    ];
    for (const [x0, x1, bandMat] of tipBands) {
      const f0 = -upperLeZ(x0) - 0.02;
      const f1 = -upperLeZ(x1) - 0.02;
      const r0 = -(aileronInZ + (x0 - 2.65) * SWEEP_TAN) + 0.02;
      const r1 = -(aileronInZ + (x1 - 2.65) * SWEEP_TAN) + 0.02;
      const strip: [number, number][] = [
        [s * x0, f0],
        [s * x1, f1],
        [s * x1, r1],
        [s * x0, r0],
      ];
      if (s < 0) strip.reverse();
      add(upper, new Mesh(slab(strip, 0.004), bandMat), 0, WING_T / 2 + 0.004, 0);
    }

    // KuK black cross inboard of the red-white-red wingtip bands.
    const topCross = balkenkreuz(0.96);
    topCross.rotation.x = -Math.PI / 2;
    add(upper, topCross, s * 3.44, WING_T / 2 + 0.006, 0.14);
  }
  exterior.add(upper);

  // -------------------------------------------------------------------------
  // 6. SWEPT-BACK LOWER WING (9.00 m span -> ±4.50 m, positive stagger)
  // -------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    const sweepTip = L * SWEEP_TAN; // 0.351 m aft sweep at tip
    // Root LE at z = -0.04 (forward +0.04), root TE at z = +1.18 (forward -1.18).
    const outline: [number, number][] = [
      [0, 0.04],
      [s * (L - 0.16), 0.04 - (L - 0.16) * SWEEP_TAN],
      [s * L, -0.18 - sweepTip],
      [s * (L - 0.12), -1.14 - sweepTip],
      [0, -1.18],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, ahOlive, linen);

    // Exact swept-back ochre camo patches following the lower wing's sweep angle cleanly.
    const lowerPatches: [number, number][] = [
      [0.55, 1.55],
      [2.15, 3.25],
    ];
    for (const [xA, xB] of lowerPatches) {
      const fA0 = 0.02 - xA * SWEEP_TAN;
      const fB0 = 0.02 - xB * SWEEP_TAN;
      const fA1 = -1.15 - xA * SWEEP_TAN;
      const fB1 = -1.15 - xB * SWEEP_TAN;
      const quad: [number, number][] = [
        [s * xA, fA0],
        [s * xB, fB0],
        [s * Math.max(0.15, xB - 0.18), fB1],
        [s * Math.max(0.10, xA - 0.18), fA1],
      ];
      if (s < 0) quad.reverse();
      add(half, new Mesh(slab(quad, 0.003), ahOchre), 0, WING_T / 2 + 0.002, 0);
    }

    // Lower wing underside KuK cross.
    const botCross = balkenkreuz(0.84);
    botCross.rotation.x = Math.PI / 2;
    add(half, botCross, s * (L - 1.02), UNDER_Y, 0.68);
    exterior.add(half);
  }

  // -------------------------------------------------------------------------
  // 7. SIGNATURE FORWARD-LEANING INTERPLANE STRUTS & RIGID N-CABANE STRUTS
  // -------------------------------------------------------------------------
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T / 2;
  const upperBot = UPPER_Y - WING_T / 2;

  for (const s of [-1, 1]) {
    // Rigid N-cabane struts framing the engine & center section.
    const cBotF = new Vector3(s * 0.40, 0.48, -0.78);
    const cBotR = new Vector3(s * 0.40, 0.48, 0.14);
    const cTopF = new Vector3(s * 0.50, upperBot, -0.46);
    const cTopR = new Vector3(s * 0.50, upperBot, 0.44);
    exterior.add(bar(cBotF, cTopF, 0.024, steel));
    exterior.add(bar(cBotR, cTopR, 0.024, steel));
    exterior.add(bar(cBotF, cTopR, 0.020, steel)); // rigid N-brace diagonal!

    // Signature Phönix forward-leaning interplane struts at x = ±3.02.
    // Lower wing spars are well aft of upper wing spars so struts lean sharply forward!
    const sx = s * 3.02;
    const ly = lowerY(sx);
    const uF = new Vector3(sx, upperBot, -0.22);
    const uR = new Vector3(sx, upperBot, 0.44);
    const lF = new Vector3(sx, ly, 0.34);
    const lR = new Vector3(sx, ly, 0.96);

    exterior.add(bar(lF, uF, 0.032, plywoodTrim));
    exterior.add(bar(lR, uR, 0.032, plywoodTrim));

    // Flying & landing bracing wires + strut incidence wires.
    const rootLF = new Vector3(s * 0.45, lowerY(0.45), 0.14);
    const rootLR = new Vector3(s * 0.45, lowerY(0.45), 0.80);
    exterior.add(bar(rootLF, uF, 0.007, wire, 4));
    exterior.add(bar(cTopF, lF, 0.007, wire, 4));
    exterior.add(bar(rootLR, uR, 0.007, wire, 4));
    exterior.add(bar(cTopR, lR, 0.007, wire, 4));
    exterior.add(bar(lF, uR, 0.006, wire, 3));
    exterior.add(bar(lR, uF, 0.006, wire, 3));
  }

  // -------------------------------------------------------------------------
  // 8. SQUARED-OFF DORSAL & VENTRAL TAIL FINS + BALANCED RED-WHITE-RED RUDDER
  // -------------------------------------------------------------------------
  const tail = new Group();
  tail.position.set(0, 0.20, 0);
  const tailplane: [number, number][] = [
    [-0.22, -3.02],
    [0.22, -3.02],
    [1.36, -3.48],
    [1.42, -3.70],
    [1.42, -3.90],
    [-1.42, -3.90],
    [-1.42, -3.70],
    [-1.36, -3.48],
  ];
  tail.add(new Mesh(slab(tailplane, 0.048), ahOlive));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.027, 0);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.34, 0.46, s * 0.74, 0, 3.90, ahOlive, linen, 0.04));
  }
  exterior.add(tail);

  // Squared-off angular Phönix dorsal fin & squared-off ventral fin.
  const dorsalFin: [number, number][] = [
    [-HINGE_Z, 0.20],
    [-3.04, 0.22],
    [-3.42, 0.78],
    [-3.88, 0.78],
    [-HINGE_Z, 0.76],
  ];
  exterior.add(new Mesh(sideSlab(dorsalFin, 0.050), plywoodMain));

  const ventralFin: [number, number][] = [
    [-HINGE_Z, -0.02],
    [-3.12, -0.04],
    [-3.48, -0.34],
    [-HINGE_Z, -0.34],
  ];
  exterior.add(new Mesh(sideSlab(ventralFin, 0.050), plywoodTrim));

  // Aerodynamically balanced Phönix rudder (extends to z = 4.54 -> length 6.62 m exact)
  // Painted in iconic horizontal Austro-Hungarian RED - WHITE - RED bands!
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  // Bottom red band (y = -0.34 .. +0.12)
  const rudBot: [number, number][] = [
    [0, -0.34],
    [0.44, -0.34],
    [0.58, -0.14],
    [0.62, 0.12],
    [0, 0.12],
  ];
  // Middle white band (y = +0.12 .. +0.60)
  const rudMid: [number, number][] = [
    [0, 0.12],
    [0.62, 0.12],
    [0.62, 0.60],
    [0, 0.60],
  ];
  // Top red band with forward aerodynamic horn balance above the squared dorsal fin (y = +0.60 .. +1.06)
  const rudTop: [number, number][] = [
    [0, 0.60],
    [0.62, 0.60],
    [0.56, 0.96],
    [0.34, 1.06],
    [-0.18, 1.04],
    [-0.18, 0.78],
    [0, 0.78],
  ];
  rudder.add(new Mesh(sideSlab(rudBot.map(([a, u]) => [-a, u]), 0.044), stripeRed));
  rudder.add(new Mesh(sideSlab(rudMid.map(([a, u]) => [-a, u]), 0.044), stripeWhite));
  rudder.add(new Mesh(sideSlab(rudTop.map(([a, u]) => [-a, u]), 0.044), stripeRed));
  exterior.add(rudder);

  // Fuselage side KuK black crosses on the slab-sided varnished plywood flanks (between z = 1.10 and 2.38).
  const fuseCrossZ = 2.02;
  const hwAtCross = 0.43 - ((fuseCrossZ - 1.10) / (2.38 - 1.10)) * (0.43 - 0.31);
  const sideSlope = (0.43 - 0.31) / (2.38 - 1.10);
  for (const s of [-1, 1]) {
    const fc = balkenkreuz(0.46);
    fc.rotation.y = Math.atan2(s, sideSlope);
    add(exterior, fc, s * (hwAtCross + 0.014), 0.06, fuseCrossZ);
  }

  // -------------------------------------------------------------------------
  // 9. FIXED UNDERCARRIAGE: matches spec gear.mainWheel [0.80, -1.50, -0.58]
  // -------------------------------------------------------------------------
  const AXLE = new Vector3(0, -1.16, -0.58);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.38, -0.43, -1.06), new Vector3(s * 0.66, AXLE.y, AXLE.z), 0.028, steel));
    exterior.add(bar(new Vector3(s * 0.38, -0.44, -0.10), new Vector3(s * 0.66, AXLE.y, AXLE.z), 0.028, steel));
    // Wheel radius 0.34 -> bottom at -1.16 - 0.34 = -1.50 exact.
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.10, 14).rotateZ(Math.PI / 2), mat(0x222222)), s * 0.80, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.11, 14).rotateZ(Math.PI / 2), ahOlive), s * 0.80, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.84, AXLE.y, AXLE.z), new Vector3(0.84, AXLE.y, AXLE.z), 0.030, steel));
  exterior.add(bar(new Vector3(-0.38, -0.43, -1.06), new Vector3(0.66, AXLE.y, AXLE.z), 0.006, wire, 3));
  exterior.add(bar(new Vector3(0.38, -0.43, -1.06), new Vector3(-0.66, AXLE.y, AXLE.z), 0.006, wire, 3));

  // Tail skid mounted beneath the squared ventral fin: tip matches spec gear.tail [0, -0.54, 3.84].
  exterior.add(bar(new Vector3(0, -0.26, 3.38), new Vector3(0, -0.53, 3.82), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.32, 3.74), new Vector3(0, -0.45, 3.64), 0.015, steel));

  // -------------------------------------------------------------------------
  // 10. PILOT, COCKPIT INTERIOR & EYE
  // -------------------------------------------------------------------------
  exterior.add(buildPilot(EYE, 0x3e3226));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.40, 0.40);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // -------------------------------------------------------------------------
  // 11. HIT ZONES (all 7 core zones, stackedWingHit for 2 wings)
  // -------------------------------------------------------------------------
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.88, 0.96, 1.20, 0, 0.08, -1.32);
  hit('pilot', 0.52, 0.78, 0.64, 0, 0.60, cockpitZ);
  hit('fuel', 0.70, 0.56, 0.62, 0, 0.06, 0.05);
  add(root, stackedWingHit('hit_wing_L', 2, 4.50, 1.56, 1.85, hitMat), -2.65, 0.30, 0.35);
  add(root, stackedWingHit('hit_wing_R', 2, 4.50, 1.56, 1.85, hitMat), 2.65, 0.30, 0.35);
  hit('tail', 2.90, 1.44, 1.45, 0, 0.34, 3.92);
  hit('fuselage', 0.90, 1.00, 4.85, 0, 0.06, 1.32);

  root.add(exterior, cockpit, eye);
  return root;
}
