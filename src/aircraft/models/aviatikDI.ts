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
import { add, bar, clipX, loft, type LoftStation, mat, named, sideSlab, slab, stackedWingHit } from './parts';
import { balkenkreuz, buildCockpit, buildPilot, camoStrips, flap, paintStrips, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Aviatik (Berg) D.I (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.00 m (±4.00 m upper, ±3.61 m lower), length 6.86 m
 * (-2.14 m spinner boss nose to +4.72 m rounded rudder trailing edge).
 *
 * Iconic silhouette:
 *   - Compact 8.00 m wingspan single-bay biplane fighter with sleek boxy-to-tapered fuselage
 *     and signature slightly angled flat nose radiator.
 *   - Exposed upright 200 hp Austro-Daimler 6-cylinder inline engine with curved starboard
 *     collector manifold exhaust sweeping back alongside the fuselage.
 *   - Twin synchronised 8 mm Schwarzlose machine guns mounted atop the forward decking.
 *   - Distinctive Austro-Hungarian autumn-swirl / hexagonal camouflage (olive-green, ochre-tan,
 *     and burnt-sienna strips & hexagonal camo patches across wings & fuselage flanks over
 *     warm cream linen undersides).
 *   - Small triangular dorsal fin + classic rounded Berg rudder painted in Austro-Hungarian
 *     red-white-red horizontal bands, plus crisp KuK black crosses.
 */

// Primary livery palette (distinct from national markings & crew colours)
const BERG_OLIVE = 0x56643a; // Austro-Hungarian autumn-camo olive-green
const BERG_OCHRE = 0xb58f48; // Austro-Hungarian autumn-camo ochre-tan
const BERG_SIENNA = 0x8f4c30; // Austro-Hungarian autumn-camo burnt-sienna
const BERG_LINEN = 0xdcd1b2; // warm cream doped linen undersides

// National markings (never included in ENEMY_LIVERIES)
const BERG_RED = 0xb01e1c; // Austro-Hungarian rudder red band
const BERG_WHITE = 0xebe6da; // Austro-Hungarian rudder white band (distinct from Balkenkreuz 0xf1efe8)

// Mechanical & structural materials
const NOSE_METAL = 0x82888c; // brushed aluminium cowling & nose trim
const RAD_BRASS = 0x927238; // brass nose radiator frame
const RAD_CORE = 0x362c1e; // radiator honeycomb core
const WOOD = 0x6b4525;
const PROP_WOOD = 0x522e16;
const STEEL = 0x2b2d30;
const ALUMINIUM = 0xa6aeb4;
const EXHAUST = 0x46362c;

/** Rudder hinge line at sternpost. */
const HINGE_Z = 4.18;
/** Pilot eye position behind the upper wing trailing-edge cutout. */
const EYE = new Vector3(0, 0.78, 0.98);

const UPPER_Y = 0.96;
const WING_T = 0.064;
const LOWER_ROOT = new Vector3(0.38, -0.42, 0);
const DIHEDRAL = (1.6 * Math.PI) / 180;
const LOWER_SPAN = 3.23; // 0.38 + 3.23 = 3.61 m -> 7.22 m lower span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.02;

/** Regular hexagon planform patch in [x, forward (-z)] clipped to [xMin, xMax]. */
function hexPatch(cx: number, cf: number, r: number, xMin: number, xMax: number, rot = 0.25): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = rot + (i * Math.PI) / 3;
    pts.push([cx + Math.cos(a) * r, cf + Math.sin(a) * r * 0.85]);
  }
  return clipX(pts, xMin, xMax);
}

/** Paint hexagonal Austro-Hungarian autumn-camo patches on a wing surface. */
function paintHexPatches(
  parent: Object3D,
  specs: [cx: number, cf: number, r: number, rot: number, useSienna: boolean][],
  xMin: number,
  xMax: number,
  thickness: number,
  ochreMat: MeshStandardMaterial,
  siennaMat: MeshStandardMaterial,
): void {
  for (const [cx, cf, r, rot, useSienna] of specs) {
    const poly = hexPatch(cx, cf, r, xMin, xMax, rot);
    if (poly.length >= 3) {
      add(
        parent,
        new Mesh(slab(poly, 0.0025), useSienna ? siennaMat : ochreMat),
        0,
        thickness / 2 + (useSienna ? 0.0038 : 0.0024),
        0,
      );
    }
  }
}

export function createAviatikDI(): Group {
  const root = new Group();
  root.name = 'aviatik-di';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const bergOlive = mat(BERG_OLIVE);
  const bergOchre = mat(BERG_OCHRE);
  const bergSienna = mat(BERG_SIENNA);
  const bergLinen = mat(BERG_LINEN, { emissive: 0x25221a });
  const bergRed = mat(BERG_RED, { roughness: 0.65 });
  const bergWhite = mat(BERG_WHITE, { roughness: 0.70 });
  const noseMetal = mat(NOSE_METAL, { metalness: 0.48, roughness: 0.44 });
  const radBrass = mat(RAD_BRASS, { metalness: 0.58, roughness: 0.36 });
  const radCore = mat(RAD_CORE, { metalness: 0.35, roughness: 0.72 });
  const wood = mat(WOOD, { roughness: 0.62 });
  const propWood = mat(PROP_WOOD, { roughness: 0.48 });
  const steel = mat(STEEL, { metalness: 0.52, roughness: 0.45 });
  const aluminium = mat(ALUMINIUM, { metalness: 0.65, roughness: 0.35 });
  const exhaustMat = mat(EXHAUST, { metalness: 0.5, roughness: 0.65 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1d1f21, { metalness: 0.55 });

  // -------------------------------------------------------------------------
  // 1. SLEEK BOXY-TO-TAPERED FUSELAGE WITH AUTUMN-SWIRL CAMO & ANGLED RADIATOR
  // -------------------------------------------------------------------------
  const fuselage: LoftStation[] = [
    station(-1.98, 0.25, -0.28, 0.30), // nose behind angled radiator
    station(-1.18, 0.39, -0.41, 0.46), // aft of metal cowling
    station(-0.08, 0.40, -0.43, 0.50), // mid-fuselage
    station(1.05, 0.39, -0.41, 0.50), // cockpit station (top decking y = 0.50)
    station(2.10, 0.30, -0.30, 0.39), // autumn camo segment transition
    station(3.25, 0.17, -0.17, 0.27),
    station(HINGE_Z, 0.04, -0.04, 0.18), // slim vertical sternpost
  ];
  // Segment 0 = brushed aluminium cowling; segments 1..5 = autumn camo (olive, ochre, sienna) over cream linen belly!
  const fuselageGeo = loft(fuselage, (segment, edge) => {
    if (segment === 0) return NOSE_METAL;
    if (undersideEdge(edge)) return BERG_LINEN;
    if (segment === 1) return edge % 2 === 0 ? BERG_OLIVE : BERG_OCHRE;
    if (segment === 2) return edge === 2 || edge === 5 ? BERG_SIENNA : BERG_OLIVE;
    if (segment === 3) return edge % 2 === 0 ? BERG_OCHRE : BERG_SIENNA;
    if (segment === 4) return edge === 2 || edge === 5 ? BERG_OLIVE : BERG_OCHRE;
    return BERG_OLIVE;
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Signature Aviatik Berg flat slightly angled nose radiator.
  const radiator = new Group();
  radiator.position.set(0, 0.01, -1.99);
  radiator.rotation.x = -0.12; // subtle backward rake from bottom to top
  add(radiator, new Mesh(new BoxGeometry(0.46, 0.56, 0.07), radBrass), 0, 0, 0);
  add(radiator, new Mesh(new BoxGeometry(0.38, 0.48, 0.04), radCore), 0, 0, -0.025);
  for (let i = -3; i <= 3; i++) {
    add(radiator, new Mesh(new BoxGeometry(0.37, 0.013, 0.015), radBrass), 0, i * 0.064, -0.042);
  }
  add(radiator, new Mesh(new CylinderGeometry(0.028, 0.034, 0.07, 8), radBrass), 0, 0.31, 0.01);
  exterior.add(radiator);

  // -------------------------------------------------------------------------
  // 2. EXPOSED UPRIGHT 200 HP AUSTRO-DAIMLER ENGINE + CURVED MANIFOLD EXHAUST
  // -------------------------------------------------------------------------
  add(exterior, new Mesh(new BoxGeometry(0.17, 0.20, 1.02), steel), 0, 0.52, -1.28);
  add(exterior, new Mesh(new CylinderGeometry(0.042, 0.042, 0.98, 8).rotateX(Math.PI / 2), aluminium), 0, 0.64, -1.28);
  for (let c = 0; c < 6; c++) {
    const cz = -1.70 + c * 0.168;
    add(exterior, new Mesh(new CylinderGeometry(0.060, 0.064, 0.16, 8), steel), 0, 0.47, cz);
    // Individual manifold branches sweeping out to starboard curved collector.
    exterior.add(bar(new Vector3(0.08, 0.50, cz), new Vector3(0.36, 0.44, cz + 0.05), 0.017, exhaustMat, 5));
  }
  // Curved starboard manifold exhaust running smoothly aft alongside the fuselage.
  exterior.add(bar(new Vector3(0.36, 0.44, -1.65), new Vector3(0.44, 0.38, -0.78), 0.038, exhaustMat, 7));
  exterior.add(bar(new Vector3(0.44, 0.38, -0.78), new Vector3(0.46, 0.27, 0.15), 0.038, exhaustMat, 7));
  exterior.add(bar(new Vector3(0.46, 0.27, 0.15), new Vector3(0.45, 0.20, 0.78), 0.034, exhaustMat, 7));
  const exhaust1 = named(new Object3D(), 'exhaust_1');
  exhaust1.position.set(0.46, 0.19, 0.80);
  exterior.add(exhaust1);

  // Twin synchronised 8 mm Schwarzlose MGs mounted atop the cowling ahead of windscreen.
  for (const [i, gx] of [[1, -0.155], [2, 0.155]] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.070, 0.095, 0.28), steel), gx, 0.55, -0.18);
    add(exterior, new Mesh(new CylinderGeometry(0.032, 0.032, 0.86, 8).rotateX(Math.PI / 2), steel), gx, 0.55, -0.74);
    add(exterior, new Mesh(new CylinderGeometry(0.020, 0.024, 0.14, 6).rotateX(Math.PI / 2), steel), gx, 0.55, -1.24);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(gx, 0.55, -1.32);
    exterior.add(muzzle);
  }

  // -------------------------------------------------------------------------
  // 3. COCKPIT OPENING, LEATHER COAMING, HEADREST & WINDSCREEN
  // -------------------------------------------------------------------------
  const topY = 0.50;
  const cockpitZ = EYE.z + 0.12; // z = 1.10, cleanly aligned around pilot torso
  const hole = new Mesh(new CircleGeometry(0.285, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, topY + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.275, 0.335, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, topY + 0.008, cockpitZ);
  const bolster = new Mesh(new TorusGeometry(0.295, 0.032, 6, 12, Math.PI), leather);
  bolster.rotation.x = Math.PI / 2;
  add(exterior, bolster, 0, topY + 0.012, cockpitZ + 0.02);

  // Sleek tapered headrest fairing behind cockpit.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.11 + 0.07 * Math.min(h / 0.12, 1);
    const y0 = 0.48 - Math.max(0, z - 1.38) * 0.095;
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
      loft([deck(1.38, 0), deck(1.48, 0.12), deck(1.76, 0.08), deck(2.08, 0)], () => BERG_OLIVE),
      mat(0xffffff, { vertexColors: true }),
    ),
  );

  // Neat framed windscreen ahead of pilot eye.
  const screen = new Mesh(
    new BoxGeometry(0.32, 0.135, 0.012),
    mat(0xbfd6de, { transparent: true, opacity: 0.36, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, topY + 0.08, EYE.z - 0.24);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.16, topY + 0.01, EYE.z - 0.27), new Vector3(s * 0.16, topY + 0.135, EYE.z - 0.21), 0.008, steel, 4));
  }

  // -------------------------------------------------------------------------
  // 4. COMPACT ROUNDED PROPELLER HUB & TWO-BLADE PROPELLER (tip at z = -2.14)
  // -------------------------------------------------------------------------
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.06);
  propeller.userData.spin = 1;
  // Compact rounded Berg spinner hub extending forward to z = -2.14 world.
  add(propeller, new Mesh(new CylinderGeometry(0.055, 0.15, 0.16, 12).rotateX(-Math.PI / 2), noseMetal), 0, 0, 0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.165, 1.12, 0.042), propWood);
    blade.position.y = sign * 0.63;
    blade.rotation.y = 0.25 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.19, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // -------------------------------------------------------------------------
  // 5. COMPACT UPPER WING (8.00 m span -> ±4.00 m) WITH AUTUMN HEX CAMOUFLAGE
  // -------------------------------------------------------------------------
  const upper = new Group();
  upper.position.y = UPPER_Y;
  // Outline in [x, forward (-z)]: LE at z = -0.62, TE at z = +0.76, aileron hinge at z = +0.38.
  const upperOutline: [number, number][] = [
    [-3.76, 0.62],
    [3.76, 0.62],
    [4.00, 0.36],
    [3.94, -0.38],
    [2.10, -0.38],
    [2.10, -0.76],
    [0.46, -0.76],
    [0.32, -0.44],
    [-0.32, -0.44],
    [-0.46, -0.76],
    [-2.10, -0.76],
    [-2.10, -0.38],
    [-3.94, -0.38],
    [-4.00, 0.36],
  ];
  wingPanel(upper, upperOutline, WING_T, bergOlive, bergLinen);

  // Distinctive Austro-Hungarian autumn-swirl / hexagonal camo: ochre-tan & burnt-sienna over olive-green!
  // Stagger Y offsets cleanly so overlapping ochre, sienna, and hex layers never z-fight.
  paintStrips(upper, camoStrips(-3.84, 3.84, 0.58, -0.36, 0.72, 2.15, -0.52, 0.15), WING_T, bergOchre);
  for (const s of camoStrips(-3.84, 3.84, 0.56, -0.36, 0.58, 2.35, 0.44, 1.15)) {
    add(upper, new Mesh(slab(s, 0.002), bergSienna), 0, WING_T / 2 + 0.0038, 0);
  }
  paintHexPatches(
    upper,
    [
      [-3.15, 0.14, 0.38, 0.2, false],
      [-2.05, 0.24, 0.42, 0.5, true],
      [-1.10, -0.18, 0.40, 0.1, false],
      [-0.25, 0.18, 0.38, 0.4, true],
      [0.85, -0.14, 0.42, 0.25, false],
      [1.75, 0.22, 0.40, 0.55, true],
      [2.85, 0.10, 0.38, 0.15, false],
      [-1.45, 0.28, 0.30, 0.35, true],
      [1.20, 0.30, 0.32, 0.45, false],
    ],
    -3.82,
    3.82,
    WING_T + 0.005,
    bergOchre,
    bergSienna,
  );

  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.80, 0.38, s * 3.02, 0, 0.38, bergOlive, bergLinen, 0.048));
    const topCross = balkenkreuz(0.90);
    topCross.rotation.x = -Math.PI / 2;
    add(upper, topCross, s * 3.02, WING_T / 2 + 0.009, -0.06);
  }
  exterior.add(upper);

  // -------------------------------------------------------------------------
  // 6. COMPACT LOWER WING (7.22 m span -> ±3.61 m) WITH AUTUMN HEX CAMOUFLAGE
  // -------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    // LE at z = -0.18 (forward +0.18), TE at z = +1.04 (forward -1.04).
    const outline: [number, number][] = [
      [0, 0.18],
      [s * (L - 0.18), 0.18],
      [s * L, -0.04],
      [s * (L - 0.12), -1.00],
      [0, -1.04],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, bergOlive, bergLinen);

    const xLo = s < 0 ? -(L - 0.15) : 0.15;
    const xHi = s < 0 ? -0.15 : L - 0.15;
    paintStrips(half, camoStrips(xLo, xHi, 0.14, -0.98, 0.66, 1.95, -0.45, 0.25), WING_T, bergOchre);
    for (const strip of camoStrips(xLo, xHi, 0.12, -0.96, 0.52, 2.15, 0.38, 1.10)) {
      add(half, new Mesh(slab(strip, 0.002), bergSienna), 0, WING_T / 2 + 0.0038, 0);
    }
    paintHexPatches(
      half,
      [
        [s * 0.85, -0.32, 0.36, 0.2, false],
        [s * 1.75, -0.58, 0.38, 0.5, true],
        [s * 2.55, -0.28, 0.34, 0.3, false],
      ],
      xLo,
      xHi,
      WING_T + 0.005,
      bergOchre,
      bergSienna,
    );

    const botCross = balkenkreuz(0.76);
    botCross.rotation.x = Math.PI / 2;
    add(half, botCross, s * (L - 0.86), UNDER_Y, 0.42);
    exterior.add(half);
  }

  // -------------------------------------------------------------------------
  // 7. CLEAN SINGLE-BAY INTERPLANE STRUTS, CABANE STRUTS & RIGGING WIRES
  // -------------------------------------------------------------------------
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T / 2;
  const upperBot = UPPER_Y - WING_T / 2;
  const uFrontZ = -0.38;
  const uRearZ = 0.34;
  const lFrontZ = 0.04;
  const lRearZ = 0.72;

  for (const s of [-1, 1]) {
    // Neat splayed cabane struts over the forward decking.
    const cTopF = new Vector3(s * 0.46, upperBot, uFrontZ);
    const cTopR = new Vector3(s * 0.46, upperBot, uRearZ);
    exterior.add(bar(new Vector3(s * 0.34, 0.43, -0.74), cTopF, 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.34, 0.44, 0.14), cTopR, 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.34, 0.43, -0.74), cTopR, 0.016, steel));

    // Single-bay streamlined wooden interplane struts at x = ±2.52.
    const sx = s * 2.52;
    const ly = lowerY(sx);
    const uF = new Vector3(sx, upperBot, uFrontZ);
    const uR = new Vector3(sx, upperBot, uRearZ);
    const lF = new Vector3(sx, ly, lFrontZ);
    const lR = new Vector3(sx, ly, lRearZ);
    exterior.add(bar(lF, uF, 0.028, wood));
    exterior.add(bar(lR, uR, 0.028, wood));

    // Flying, landing & incidence rigging wires.
    const rootLF = new Vector3(s * 0.42, lowerY(0.42), lFrontZ);
    const rootLR = new Vector3(s * 0.42, lowerY(0.42), lRearZ);
    exterior.add(bar(rootLF, uF, 0.0065, wire, 4));
    exterior.add(bar(cTopF, lF, 0.0065, wire, 4));
    exterior.add(bar(rootLR, uR, 0.0065, wire, 4));
    exterior.add(bar(cTopR, lR, 0.0065, wire, 4));
    exterior.add(bar(lF, uR, 0.0055, wire, 3));
    exterior.add(bar(lR, uF, 0.0055, wire, 3));
  }

  // -------------------------------------------------------------------------
  // 8. TAIL: COMPACT TAILPLANE + SMALL TRIANGULAR FIN + ROUNDED RED-WHITE-RED RUDDER
  // -------------------------------------------------------------------------
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.20, -3.28],
    [0.20, -3.28],
    [1.18, -3.72],
    [1.28, -3.96],
    [1.28, -4.16],
    [-1.28, -4.16],
    [-1.28, -3.96],
    [-1.18, -3.72],
  ];
  tail.add(new Mesh(slab(tailplane, 0.046), bergOlive));
  add(tail, new Mesh(slab(tailplane, 0.004), bergLinen), 0, -0.026, 0);
  // Tailplane autumn camo patches strictly inside the tapered leading edge.
  for (const s of [-1, 1]) {
    const tailPatch: [number, number][] = [
      [s * 0.36, -3.40],
      [s * 0.96, -3.66],
      [s * 1.12, -4.12],
      [s * 0.48, -4.12],
    ];
    if (s < 0) tailPatch.reverse();
    add(tail, new Mesh(slab(tailPatch, 0.0025), s < 0 ? bergOchre : bergSienna), 0, 0.025, 0);
  }
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.22, 0.42, s * 0.66, 0, 4.16, bergOlive, bergLinen, 0.04));
  }
  exterior.add(tail);

  // Small triangular dorsal fin (classic Aviatik Berg profile).
  const dorsalFin: [number, number][] = [
    [-HINGE_Z, 0.16],
    [-3.38, 0.18],
    [-HINGE_Z, 0.72],
  ];
  exterior.add(new Mesh(sideSlab(dorsalFin, 0.046), bergOlive));

  // Classic rounded Berg rudder extending aft to z = 4.72 (length = 6.86 m exact),
  // painted in bold horizontal Austro-Hungarian RED - WHITE - RED bands!
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  // Bottom red band (y = -0.06 .. +0.28)
  const rudBot: [number, number][] = [
    [0, -0.06],
    [0.30, -0.04],
    [0.48, 0.10],
    [0.54, 0.28],
    [0, 0.28],
  ];
  // Middle white band (y = +0.28 .. +0.62)
  const rudMid: [number, number][] = [
    [0, 0.28],
    [0.54, 0.28],
    [0.54, 0.56],
    [0.50, 0.62],
    [0, 0.62],
  ];
  // Top red band (y = +0.62 .. +0.96)
  const rudTop: [number, number][] = [
    [0, 0.62],
    [0.50, 0.62],
    [0.42, 0.84],
    [0.24, 0.96],
    [0.06, 0.94],
    [0, 0.74],
  ];
  rudder.add(new Mesh(sideSlab(rudBot.map(([a, u]) => [-a, u]), 0.044), bergRed));
  rudder.add(new Mesh(sideSlab(rudMid.map(([a, u]) => [-a, u]), 0.044), bergWhite));
  rudder.add(new Mesh(sideSlab(rudTop.map(([a, u]) => [-a, u]), 0.044), bergRed));
  exterior.add(rudder);

  // Crisp KuK black crosses on the camouflaged fuselage flanks (between z = 2.10 and 3.25).
  const fuseCrossZ = 2.46;
  const hwAtCross = 0.30 - ((fuseCrossZ - 2.10) / (3.25 - 2.10)) * (0.30 - 0.17);
  const sideSlope = (0.30 - 0.17) / (3.25 - 2.10);
  for (const s of [-1, 1]) {
    const fc = balkenkreuz(0.40);
    fc.rotation.y = Math.atan2(s, sideSlope);
    add(exterior, fc, s * (hwAtCross + 0.015), 0.05, fuseCrossZ);
  }

  // -------------------------------------------------------------------------
  // 9. FIXED UNDERCARRIAGE: matches spec gear.mainWheel [0.76, -1.47, -0.62]
  // -------------------------------------------------------------------------
  const AXLE = new Vector3(0, -1.14, -0.62);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.34, -0.39, -1.08), new Vector3(s * 0.63, AXLE.y, AXLE.z), 0.025, steel));
    exterior.add(bar(new Vector3(s * 0.34, -0.40, -0.16), new Vector3(s * 0.63, AXLE.y, AXLE.z), 0.025, steel));
    // Wheel radius 0.33 -> bottom at -1.14 - 0.33 = -1.47 exact.
    add(exterior, new Mesh(new CylinderGeometry(0.33, 0.33, 0.095, 14).rotateZ(Math.PI / 2), mat(0x222222)), s * 0.76, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.24, 0.24, 0.105, 14).rotateZ(Math.PI / 2), bergOlive), s * 0.76, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.80, AXLE.y, AXLE.z), new Vector3(0.80, AXLE.y, AXLE.z), 0.028, steel));
  exterior.add(bar(new Vector3(-0.34, -0.39, -1.08), new Vector3(0.63, AXLE.y, AXLE.z), 0.006, wire, 3));
  exterior.add(bar(new Vector3(0.34, -0.39, -1.08), new Vector3(-0.63, AXLE.y, AXLE.z), 0.006, wire, 3));

  // Tail skid mounted beneath the rear fuselage: tip matches spec gear.tail [0, -0.52, 4.06].
  exterior.add(bar(new Vector3(0, -0.10, 3.60), new Vector3(0, -0.51, 4.05), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.16, 4.02), new Vector3(0, -0.36, 3.88), 0.014, steel));

  // -------------------------------------------------------------------------
  // 10. PILOT, COCKPIT INTERIOR & EYE
  // -------------------------------------------------------------------------
  exterior.add(buildPilot(EYE, 0x3c342b));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.37, 0.36);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // -------------------------------------------------------------------------
  // 11. HIT ZONES (all 7 core zones, stackedWingHit for 2 wings)
  // -------------------------------------------------------------------------
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.82, 0.90, 1.18, 0, 0.06, -1.36);
  hit('pilot', 0.50, 0.78, 0.62, 0, 0.56, cockpitZ);
  hit('fuel', 0.66, 0.54, 0.60, 0, 0.04, 0.08);
  add(root, stackedWingHit('hit_wing_L', 2, 3.65, 1.48, 1.55, hitMat), -2.20, 0.27, 0.20);
  add(root, stackedWingHit('hit_wing_R', 2, 3.65, 1.48, 1.55, hitMat), 2.20, 0.27, 0.20);
  hit('tail', 2.64, 1.18, 1.48, 0, 0.34, 4.18);
  hit('fuselage', 0.84, 0.92, 5.10, 0, 0.04, 1.48);

  root.add(exterior, cockpit, eye);
  return root;
}
