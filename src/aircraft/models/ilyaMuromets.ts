import * as THREE from 'three';
import { clipX, loft, type LoftStation, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildGunnerRing, buildPilot, undersideEdge } from './biplaneParts';

/**
 * Low-poly Sikorsky Ilya Muromets Type V / G (1914 Imperial Russian four-engine heavy bomber),
 * following the model contract (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions:
 *   Upper wingspan 29.80 m (±14.90 m), lower wingspan 21.00 m (±10.50 m)
 *   Length 17.50 m (-5.78 m glazed prow to +11.72 m tail-stinger gun tip)
 *   Wheel bottoms at y = -2.28 m, tail skid at y = -0.88 m
 *
 * Iconic Imperial Russian Sky-Dreadnought silhouette:
 *   - Long, slender streamlined mahogany/plywood forward salon hull extending far ahead of
 *     the wings with a glazed panoramic greenhouse prow and rows of rectangular cabin windows,
 *     blending into warm cream-doped linen aft fuselage.
 *   - Four 150 hp inline-6 tractor engines mounted four-abreast directly on top of the lower wing
 *     (x = ±2.40 m, ±5.10 m) with exposed 6-cylinder blocks, brass honeycomb radiators, tall
 *     vertical exhaust stacks, and four wooden 2-blade tractor propellers (propeller_1..4).
 *   - Massive 29.80 m / 21.00 m unequal-span biplane wings with multi-bay wooden struts,
 *     diagonal overhang bracing struts, wire rigging, and bold Imperial Russian roundels
 *     (red outer, blue middle, white centre).
 *   - Huge wide single-plane lifting horizontal tailplane topped by TRIPLE Sikorsky vertical
 *     rudders (rudder_1, rudder_2, rudder_3) painted in horizontal white-blue-red tricolour stripes.
 *   - Heavy multi-strut undercarriage with dual tandem ski-skids and four main wheels.
 *   - Two animated defensive gunner stations (`gunner_1` dorsal promenade, `gunner_2` extreme
 *     tail-cone stinger — history's first dedicated tail gunner cockpit).
 */

const LINEN = 0xe6dab8; // warm clear-doped cream linen wings, tailplane & aft fuselage
const LINEN_UNDER = 0xd5c69e; // shaded cream linen underside
const MAHOGANY = 0x9b6232; // varnished mahogany/plywood forward cabin hull
const MAHOGANY_DARK = 0x7b4a22; // dark varnished wood trim, window mullions & promenade decking
const COWL_METAL = 0x949ca2; // brushed aluminium/steel engine crankcases & cowlings
const BRASS = 0xb89342; // radiator frames, prop hubs & cockpit brass fittings
const WOOD_STRUT = 0x6c4223; // interplane struts, ski-skids & tail skid
const PROP_WOOD = 0x562d16; // laminated mahogany tractor propeller blades
const STEEL = 0x2b2e33; // engine cylinders, guns, wires & undercarriage metalwork
const EXHAUST = 0x4a382c; // weathered iron vertical exhaust stacks
const BOMB_OLIVE = 0x3e4935; // Imperial Russian 40 kg bombs
const RUS_RED = 0xb82228; // Imperial Russian red (outer roundel + bottom rudder stripe)
const RUS_BLUE = 0x1c4594; // Imperial Russian blue (middle roundel + middle rudder stripe)
const WHITE = 0xf2f0e9; // Imperial Russian white (inner roundel + top rudder stripe)

function sampleAirfoilY(t: number, chord: number, thickness: number, isUpper: boolean): number {
  const tc = Math.max(0.0001, Math.min(1, t));
  const yt =
    5 *
    thickness *
    (0.2969 * Math.sqrt(tc) -
      0.126 * tc -
      0.3516 * tc * tc +
      0.2843 * tc * tc * tc -
      0.1015 * tc * tc * tc * tc);
  const yc = 0.044 * chord * 4 * tc * (1 - tc);
  return isUpper ? yc + yt : yc - yt * 0.52;
}

function createAirfoilGeometry(
  span: number,
  chord: number,
  thickness: number,
  chordStartRatio = 0,
  chordEndRatio = 1,
): THREE.BufferGeometry {
  const samples = 12;
  const upper: THREE.Vector2[] = [];
  const lower: THREE.Vector2[] = [];

  for (let i = 0; i <= samples; i++) {
    const t = chordStartRatio + (chordEndRatio - chordStartRatio) * (i / samples);
    const x = t * chord;
    upper.push(new THREE.Vector2(x, sampleAirfoilY(t, chord, thickness, true)));
    lower.push(new THREE.Vector2(x, sampleAirfoilY(t, chord, thickness, false)));
  }

  const shape = new THREE.Shape();
  shape.moveTo(upper[0].x, upper[0].y);
  for (let i = 1; i < upper.length; i++) shape.lineTo(upper[i].x, upper[i].y);
  for (let i = lower.length - 1; i >= 0; i--) shape.lineTo(lower[i].x, lower[i].y);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: span,
    bevelEnabled: false,
    curveSegments: 1,
    steps: 1,
  });
  geo.translate(-chordStartRatio * chord, 0, -span / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function addStrut(
  parent: THREE.Object3D,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radiusX: number,
  radiusZ: number,
  material: THREE.Material,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const length = dir.length();
  const geo = new THREE.CylinderGeometry(1, 1, length, 6);
  geo.scale(radiusX, 1, radiusZ);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.addVectors(p1, p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

function addWire(parent: THREE.Object3D, p1: THREE.Vector3, p2: THREE.Vector3, material: THREE.Material): void {
  addStrut(parent, p1, p2, 0.007, 0.007, material);
}

function createConformedDiscGeometry(
  radius: number,
  chord: number,
  thickness: number,
  isUpper: boolean,
  zCenterOnChord: number,
  surfaceOffset: number,
): THREE.BufferGeometry {
  const rings = 5;
  const segs = 24;
  const positions: number[] = [];
  const indices: number[] = [];

  const yAt = (dz: number) =>
    sampleAirfoilY((zCenterOnChord + dz) / chord, chord, thickness, isUpper) +
    (isUpper ? surfaceOffset : -surfaceOffset);

  positions.push(0, yAt(0), 0);

  for (let r = 1; r <= rings; r++) {
    const rad = (r / rings) * radius;
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const vx = Math.cos(a) * rad;
      const vz = Math.sin(a) * rad;
      positions.push(vx, yAt(vz), vz);
    }
  }

  for (let s = 0; s < segs; s++) {
    const next = (s + 1) % segs;
    if (isUpper) indices.push(0, 1 + next, 1 + s);
    else indices.push(0, 1 + s, 1 + next);
  }

  for (let r = 1; r < rings; r++) {
    const base0 = 1 + (r - 1) * segs;
    const base1 = 1 + r * segs;
    for (let s = 0; s < segs; s++) {
      const next = (s + 1) % segs;
      if (isUpper) {
        indices.push(base0 + s, base0 + next, base1 + next);
        indices.push(base0 + s, base1 + next, base1 + s);
      } else {
        indices.push(base0 + s, base1 + next, base0 + next);
        indices.push(base0 + s, base1 + s, base1 + next);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Imperial Russian wing roundel (RED outer, BLUE middle, WHITE centre), conformed to curved airfoil. */
function createRussianWingRoundel(
  outerRadius: number,
  chord: number,
  thickness: number,
  isUpper: boolean,
  zCenterOnChord: number,
  matRed: THREE.Material,
  matBlue: THREE.Material,
  matWhite: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();
  const layers: [number, THREE.Material, number][] = [
    [outerRadius, matRed, 0.018],
    [outerRadius * 0.66, matBlue, 0.022],
    [outerRadius * 0.33, matWhite, 0.026],
  ];
  for (const [rad, mat, off] of layers) {
    const geo = createConformedDiscGeometry(rad, chord, thickness, isUpper, zCenterOnChord, off);
    group.add(new THREE.Mesh(geo, mat));
  }
  return group;
}

/** Flat-sided rectangular cabin fuselage cross-section (8 points, anticlockwise seen from +Z). */
function hullStation(z: number, hw: number, bottom: number, top: number): LoftStation {
  const h = top - bottom;
  return {
    z,
    points: [
      [0.88 * hw, bottom],
      [hw, bottom + 0.08 * h],
      [hw, top - 0.10 * h],
      [0.82 * hw, top],
      [-0.82 * hw, top],
      [-hw, top - 0.10 * h],
      [-hw, bottom + 0.08 * h],
      [-0.88 * hw, bottom],
    ],
  };
}

/** Build a Sikorsky vertical rudder with horizontal Imperial Russian tricolour stripes (WHITE / BLUE / RED). */
function buildTricolourRudder(
  name: string,
  x: number,
  yOffset: number,
  hingeZ: number,
  outline: [number, number][],
  yMin: number,
  yMax: number,
  thickness: number,
  matWhite: THREE.Material,
  matBlue: THREE.Material,
  matRed: THREE.Material,
): THREE.Group {
  const rudder = new THREE.Group();
  rudder.name = name;
  rudder.position.set(x, yOffset, hingeZ);

  const spanY = yMax - yMin;
  const y1 = yMin + spanY / 3;
  const y2 = yMin + (2 * spanY) / 3;
  const bands: [number, number, THREE.Material][] = [
    [yMin - 0.02, y1, matRed], // bottom stripe: red
    [y1, y2, matBlue], // middle stripe: blue
    [y2, yMax + 0.02, matWhite], // top stripe: white
  ];

  // clipX clips on the first coordinate, so temporarily swap [aft, y] -> [y, aft]
  const swapped: [number, number][] = outline.map(([a, u]) => [u, a]);
  for (const [b0, b1, m] of bands) {
    const slice = clipX(swapped, b0, b1);
    if (slice.length >= 3) {
      rudder.add(new THREE.Mesh(sideSlab(slice.map(([u, a]) => [-a, u]), thickness), m));
    }
  }
  return rudder;
}

function createMurometsPanelTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Varnished mahogany flight-deck panel
  ctx.fillStyle = '#5a361a';
  ctx.fillRect(0, 0, 512, 256);

  const drawDial = (cx: number, cy: number, r: number, needle: number, label: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = '#b89342';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#f2ede0';
    ctx.fill();
    ctx.strokeStyle = '#1d1c19';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needle) * (r - 6), cy + Math.sin(needle) * (r - 6));
    ctx.stroke();
    ctx.fillStyle = '#252320';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + r * 0.62);
  };

  // Top row: flight instruments + compass
  drawDial(84, 78, 34, -2.1, 'KM/H');
  drawDial(172, 78, 34, -1.3, 'ALT');
  drawDial(256, 78, 38, 0.35, 'COMP');
  drawDial(340, 78, 34, -1.6, 'CLIMB');
  drawDial(428, 78, 34, -0.5, 'PRESS');

  // Bottom row: 4 individual engine tachometers (ENG 1..4)
  drawDial(92, 184, 30, -0.75, 'RPM 1');
  drawDial(200, 184, 30, -0.72, 'RPM 2');
  drawDial(312, 184, 30, -0.74, 'RPM 3');
  drawDial(420, 184, 30, -0.76, 'RPM 4');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createIlyaMuromets(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'SikorskyIlyaMuromets';

  // --- Materials ---
  const matLinen = new THREE.MeshStandardMaterial({
    color: LINEN,
    roughness: 0.78,
    metalness: 0.03,
    flatShading: true,
  });
  const matLinenUnder = new THREE.MeshStandardMaterial({
    color: LINEN_UNDER,
    roughness: 0.82,
    metalness: 0.02,
    flatShading: true,
  });
  const matMahogany = new THREE.MeshStandardMaterial({
    color: MAHOGANY,
    roughness: 0.56,
    metalness: 0.06,
    flatShading: true,
  });
  const matMahoganyDark = new THREE.MeshStandardMaterial({
    color: MAHOGANY_DARK,
    roughness: 0.62,
    metalness: 0.05,
    flatShading: true,
  });
  const matCowlMetal = new THREE.MeshStandardMaterial({
    color: COWL_METAL,
    roughness: 0.42,
    metalness: 0.65,
    flatShading: true,
  });
  const matBrass = new THREE.MeshStandardMaterial({
    color: BRASS,
    roughness: 0.36,
    metalness: 0.78,
    flatShading: true,
  });
  const matWoodStrut = new THREE.MeshStandardMaterial({
    color: WOOD_STRUT,
    roughness: 0.65,
    metalness: 0.04,
    flatShading: true,
  });
  const matPropWood = new THREE.MeshStandardMaterial({
    color: PROP_WOOD,
    roughness: 0.44,
    metalness: 0.08,
    flatShading: true,
  });
  const matSteel = new THREE.MeshStandardMaterial({
    color: STEEL,
    roughness: 0.48,
    metalness: 0.72,
    flatShading: true,
  });
  const matExhaust = new THREE.MeshStandardMaterial({
    color: EXHAUST,
    roughness: 0.72,
    metalness: 0.5,
    flatShading: true,
  });
  const matLeather = new THREE.MeshStandardMaterial({
    color: 0x3b2214,
    roughness: 0.82,
    metalness: 0.04,
    flatShading: true,
  });
  const matRubber = new THREE.MeshStandardMaterial({
    color: 0x1e1f21,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const matBomb = new THREE.MeshStandardMaterial({
    color: BOMB_OLIVE,
    roughness: 0.55,
    metalness: 0.35,
    flatShading: true,
  });
  const matRusRed = new THREE.MeshStandardMaterial({
    color: RUS_RED,
    roughness: 0.74,
    metalness: 0.04,
    flatShading: true,
  });
  const matRusBlue = new THREE.MeshStandardMaterial({
    color: RUS_BLUE,
    roughness: 0.74,
    metalness: 0.04,
    flatShading: true,
  });
  const matWhite = new THREE.MeshStandardMaterial({
    color: WHITE,
    roughness: 0.75,
    metalness: 0.02,
    flatShading: true,
  });
  const matCabinGlass = new THREE.MeshStandardMaterial({
    color: 0x8eb8cc,
    roughness: 0.16,
    metalness: 0.25,
    transparent: true,
    opacity: 0.48,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const matWindscreen = new THREE.MeshStandardMaterial({
    color: 0xcce6f5,
    roughness: 0.14,
    metalness: 0.15,
    transparent: true,
    opacity: 0.36,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const matDarkInterior = new THREE.MeshStandardMaterial({
    color: 0x1a1714,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const matPropDisc = new THREE.MeshStandardMaterial({
    color: 0x261f18,
    roughness: 0.6,
    metalness: 0.08,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    flatShading: true,
    side: THREE.DoubleSide,
  });

  // =========================================================================
  // EXTERIOR GROUP
  // =========================================================================
  const exterior = new THREE.Group();
  exterior.name = 'exterior';
  root.add(exterior);

  // --- Key dimensions (metres) ---
  // Upper wingspan: 29.80 m (±14.90 m), Lower wingspan: 21.00 m (±10.50 m)
  // Length: 17.50 m (-5.78 m glazed prow to +11.72 m tail-stinger gun tip)
  const upperSpan = 29.80;
  const upperHalfSpan = upperSpan / 2; // 14.90
  const lowerSpan = 21.00;
  const upperChord = 2.65;
  const lowerChord = 2.18;
  const upperThick = 0.24;
  const lowerThick = 0.20;
  const upperWingY = 2.24;
  const lowerWingY = -0.46;
  const upperLEZ = -0.68; // 1/4 chord near z = 0.0
  const lowerLEZ = -0.58;
  const sides: (-1 | 1)[] = [-1, 1];

  // -------------------------------------------------------------------------
  // 1. STREAMLINED CABIN FUSELAGE (GLAZED PROW + MAHOGANY SALON + CREAM LINEN AFT)
  // -------------------------------------------------------------------------
  // Forward-to-aft lofted hull (from behind glazed nose prow z = -4.35 to tail cone z = +10.95)
  const hullStations: LoftStation[] = [
    hullStation(-4.35, 0.64, -0.48, 0.78), // aft frame of glazed nose greenhouse
    hullStation(-3.35, 0.72, -0.52, 0.88), // forward flight-deck bulkhead
    hullStation(-1.90, 0.74, -0.52, 0.92), // full-section cabin ahead of wing
    hullStation(1.85, 0.74, -0.52, 0.92), // wing box & main salon
    hullStation(4.50, 0.56, -0.34, 0.80), // aft of dorsal promenade gunner
    hullStation(7.75, 0.36, -0.14, 0.64), // forward tailplane mount
    hullStation(9.35, 0.30, -0.04, 0.56), // under triple rudders
    hullStation(10.95, 0.28, 0.04, 0.52), // tail-stinger gunner pulpit stern
  ];
  const hullGeo = loft(hullStations, (segment, edge) => {
    // Forward cabin & wing section (segments 0..2: z = -4.35 .. +1.85) in varnished mahogany plywood
    if (segment <= 2) {
      if (undersideEdge(edge)) return MAHOGANY_DARK;
      return MAHOGANY;
    }
    // Aft fuselage (segments 3..6: z = +1.85 .. +10.95) in warm clear-doped cream linen
    if (undersideEdge(edge)) return LINEN_UNDER;
    return LINEN;
  });
  exterior.add(new THREE.Mesh(hullGeo, new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.04,
    flatShading: true,
  })));

  // --- Iconic Glazed Panoramic Glass Nose ("Greenhouse Prow", z = -5.78 to -4.35) ---
  // Lower mahogany wooden keel/belly under the glazed nose
  const noseBellyStations: LoftStation[] = [
    hullStation(-5.78, 0.24, -0.14, 0.04), // blunt rounded prow tip
    hullStation(-5.15, 0.48, -0.38, 0.06),
    hullStation(-4.35, 0.64, -0.48, 0.08),
  ];
  exterior.add(
    new THREE.Mesh(
      loft(noseBellyStations, (_seg, edge) => (undersideEdge(edge) ? MAHOGANY_DARK : MAHOGANY)),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.58,
        metalness: 0.05,
        flatShading: true,
      }),
    ),
  );

  // Dark interior floor & nose bulkhead visible through the panoramic glass nose
  const noseFloor = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.08, 1.32), matMahoganyDark);
  noseFloor.position.set(0, 0.04, -5.02);
  exterior.add(noseFloor);
  const noseBackBulk = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.68, 0.06), matDarkInterior);
  noseBackBulk.position.set(0, 0.42, -4.38);
  exterior.add(noseBackBulk);

  // Faceted panoramic glass nose canopy (sloped front windshield + angled side panes + skylight roof)
  const noseGlassStations: LoftStation[] = [
    hullStation(-5.74, 0.22, 0.04, 0.34), // panoramic glass prow face
    hullStation(-5.10, 0.46, 0.06, 0.62), // sloped glazed nose bay
    hullStation(-4.35, 0.63, 0.08, 0.78), // joins cabin nose bulkhead
  ];
  exterior.add(new THREE.Mesh(loft(noseGlassStations), matCabinGlass));

  // Crisp mahogany structural window ribs/mullions framing the panoramic glass prow
  const noseCornersFront = [
    new THREE.Vector3(-0.22, 0.04, -5.75),
    new THREE.Vector3(0.22, 0.04, -5.75),
    new THREE.Vector3(0.18, 0.34, -5.75),
    new THREE.Vector3(-0.18, 0.34, -5.75),
  ];
  const noseCornersMid = [
    new THREE.Vector3(-0.46, 0.06, -5.10),
    new THREE.Vector3(0.46, 0.06, -5.10),
    new THREE.Vector3(0.38, 0.62, -5.10),
    new THREE.Vector3(-0.38, 0.62, -5.10),
  ];
  const noseCornersAft = [
    new THREE.Vector3(-0.63, 0.08, -4.35),
    new THREE.Vector3(0.63, 0.08, -4.35),
    new THREE.Vector3(0.52, 0.78, -4.35),
    new THREE.Vector3(-0.52, 0.78, -4.35),
  ];
  for (let i = 0; i < 4; i++) {
    const next = (i + 1) % 4;
    // Longitudinal nose frame ribs
    addStrut(exterior, noseCornersFront[i], noseCornersMid[i], 0.022, 0.022, matMahoganyDark);
    addStrut(exterior, noseCornersMid[i], noseCornersAft[i], 0.024, 0.024, matMahoganyDark);
    // Transverse nose frames
    addStrut(exterior, noseCornersFront[i], noseCornersFront[next], 0.022, 0.022, matMahoganyDark);
    addStrut(exterior, noseCornersMid[i], noseCornersMid[next], 0.022, 0.022, matMahoganyDark);
    addStrut(exterior, noseCornersAft[i], noseCornersAft[next], 0.026, 0.026, matMahoganyDark);
  }
  // Centre vertical & roof spine mullion on the panoramic glass nose
  addStrut(exterior, new THREE.Vector3(0, 0.04, -5.75), new THREE.Vector3(0, 0.34, -5.75), 0.02, 0.02, matMahoganyDark);
  addStrut(exterior, new THREE.Vector3(0, 0.34, -5.75), new THREE.Vector3(0, 0.62, -5.10), 0.022, 0.022, matMahoganyDark);
  addStrut(exterior, new THREE.Vector3(0, 0.62, -5.10), new THREE.Vector3(0, 0.78, -4.35), 0.024, 0.024, matMahoganyDark);

  // --- Row of Rectangular Glass Cabin Windows along BOTH Forward Fuselage Flanks ---
  // (Classic Sikorsky airliner salon windows: 5 crisp framed windows per side from z = -4.00 to -0.60!)
  const hullHalfWidthAt = (z: number): number => {
    if (z <= -3.35) return 0.64 + ((z + 4.35) / 1.0) * 0.08;
    if (z <= -1.90) return 0.72 + ((z + 3.35) / 1.45) * 0.02;
    if (z <= 1.85) return 0.74;
    if (z <= 4.50) return 0.74 - ((z - 1.85) / 2.65) * 0.18;
    if (z <= 7.75) return 0.56 - ((z - 4.50) / 3.25) * 0.20;
    if (z <= 9.35) return 0.36 - ((z - 7.75) / 1.60) * 0.06;
    return 0.30 - ((z - 9.35) / 1.60) * 0.02;
  };
  const hullTopAt = (z: number): number => {
    if (z <= -3.35) return 0.78 + ((z + 4.35) / 1.0) * 0.10;
    if (z <= -1.90) return 0.88 + ((z + 3.35) / 1.45) * 0.04;
    if (z <= 1.85) return 0.92;
    if (z <= 4.50) return 0.92 - ((z - 1.85) / 2.65) * 0.12;
    if (z <= 7.75) return 0.80 - ((z - 4.50) / 3.25) * 0.16;
    if (z <= 9.35) return 0.64 - ((z - 7.75) / 1.60) * 0.08;
    return 0.56 - ((z - 9.35) / 1.60) * 0.04;
  };

  const windowZs = [-3.92, -3.14, -2.36, -1.58, -0.82];
  for (const side of sides) {
    for (const wz of windowZs) {
      const wx = hullHalfWidthAt(wz);
      const slopeAngle = wz < -3.35 ? Math.atan2(0.08, 1.0) : wz < -1.90 ? Math.atan2(0.02, 1.45) : 0;
      const winGroup = new THREE.Group();
      winGroup.position.set(side * (wx + 0.008), 0.34, wz);
      winGroup.rotation.y = side * slopeAngle;

      // Dark wooden window frame
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.42, 0.54), matMahoganyDark);
      winGroup.add(frame);
      // Dark interior recess backing + reflective sky-tinted glass pane
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.34, 0.46), matDarkInterior);
      winGroup.add(back);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.33), matCabinGlass);
      pane.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      pane.position.x = side * 0.016;
      winGroup.add(pane);
      // Vertical centre mullion bar
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.35, 0.028), matMahoganyDark);
      winGroup.add(mullion);

      exterior.add(winGroup);
    }
  }

  // --- Semi-Open Forward Flight Deck (z = -3.30 to -2.18) with Side-by-Side Pilots ---
  const flightDeckTop = hullTopAt(-2.72);
  const flightWell = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.04, 1.08), matDarkInterior);
  flightWell.position.set(0, flightDeckTop + 0.005, -2.74);
  exterior.add(flightWell);

  // Stitched leather coaming rails around the semi-open flight deck
  const coamFwd = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.07), matLeather);
  coamFwd.position.set(0, flightDeckTop + 0.025, -3.28);
  exterior.add(coamFwd);
  const coamAft = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.06, 0.07), matLeather);
  coamAft.position.set(0, flightDeckTop + 0.025, -2.20);
  exterior.add(coamAft);
  for (const s of sides) {
    const coamSide = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 1.15), matLeather);
    coamSide.position.set(s * 0.56, flightDeckTop + 0.025, -2.74);
    exterior.add(coamSide);
  }

  // Framed multi-pane flight-deck windscreen (exterior)
  const extWs = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.32), matWindscreen);
  extWs.position.set(0, flightDeckTop + 0.17, -3.30);
  extWs.rotation.x = -0.34;
  exterior.add(extWs);
  addStrut(exterior, new THREE.Vector3(-0.55, flightDeckTop + 0.03, -3.35), new THREE.Vector3(-0.55, flightDeckTop + 0.31, -3.25), 0.018, 0.018, matBrass);
  addStrut(exterior, new THREE.Vector3(0.55, flightDeckTop + 0.03, -3.35), new THREE.Vector3(0.55, flightDeckTop + 0.31, -3.25), 0.018, 0.018, matBrass);
  addStrut(exterior, new THREE.Vector3(0, flightDeckTop + 0.03, -3.35), new THREE.Vector3(0, flightDeckTop + 0.31, -3.25), 0.015, 0.015, matBrass);
  addStrut(exterior, new THREE.Vector3(-0.55, flightDeckTop + 0.31, -3.25), new THREE.Vector3(0.55, flightDeckTop + 0.31, -3.25), 0.018, 0.018, matBrass);

  // --- Upper Wooden Dorsal "Promenade" Decking behind Upper Wing (z = 2.00 to 4.10) ---
  const promDeck = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 2.05), matMahoganyDark);
  promDeck.position.set(0, 0.89, 3.05);
  promDeck.rotation.x = 0.045;
  exterior.add(promDeck);
  for (const s of sides) {
    addStrut(exterior, new THREE.Vector3(s * 0.42, 0.94, 2.05), new THREE.Vector3(s * 0.42, 1.12, 2.05), 0.014, 0.014, matSteel);
    addStrut(exterior, new THREE.Vector3(s * 0.42, 0.89, 3.05), new THREE.Vector3(s * 0.42, 1.08, 3.05), 0.014, 0.014, matSteel);
    addStrut(exterior, new THREE.Vector3(s * 0.42, 0.84, 4.00), new THREE.Vector3(s * 0.42, 1.03, 4.00), 0.014, 0.014, matSteel);
    addStrut(exterior, new THREE.Vector3(s * 0.42, 1.12, 2.05), new THREE.Vector3(s * 0.42, 1.03, 4.00), 0.014, 0.014, matSteel);
  }

  // --- External Under-Fuselage Bomb Racks (12 x 40 kg Russian aerial bombs in 2 racks of 6) ---
  for (const bx of [-0.42, 0.42]) {
    const rackBeam = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.07, 2.85), matSteel);
    rackBeam.position.set(bx, -0.57, 0.40);
    exterior.add(rackBeam);
  }
  for (let row = 0; row < 3; row++) {
    for (const bx of [-0.46, -0.16, 0.16, 0.46]) {
      const bz = -0.45 + row * 0.88;
      const bomb = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.062, 0.62, 8), matBomb);
      bomb.rotation.x = Math.PI / 2;
      bomb.position.set(bx, -0.68, bz);
      exterior.add(bomb);

      const bombNose = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.18, 8), matBomb);
      bombNose.rotation.x = -Math.PI / 2;
      bombNose.position.set(bx, -0.68, bz - 0.40);
      exterior.add(bombNose);

      const bombFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.10), matSteel);
      bombFin.position.set(bx, -0.68, bz + 0.32);
      exterior.add(bombFin);
    }
  }

  // --- Fuselage Side Imperial Russian Roundels (aligned flush to tapered cream-linen aft walls) ---
  const frZ = 6.15;
  const frX = hullHalfWidthAt(frZ);
  const fSideAngle = Math.atan2(0.56 - 0.36, 7.75 - 4.50);
  for (const side of sides) {
    const fRoundel = roundel([
      [0.44, RUS_RED],
      [0.44 * 0.66, RUS_BLUE],
      [0.44 * 0.33, WHITE],
    ]);
    fRoundel.rotation.y = side > 0 ? Math.PI / 2 - fSideAngle : -Math.PI / 2 + fSideAngle;
    fRoundel.position.set(
      side * (frX + 0.006 * Math.cos(fSideAngle)),
      0.24,
      frZ + 0.006 * Math.sin(fSideAngle),
    );
    exterior.add(fRoundel);
  }

  // -------------------------------------------------------------------------
  // 2. FOUR INLINE-6 TRACTOR ENGINES MOUNTED ABREAST ON TOP OF THE LOWER WING
  // -------------------------------------------------------------------------
  // Engine 1 (Port Outer), 2 (Port Inner), 3 (Starboard Inner), 4 (Starboard Outer)
  const engineXs = [-5.10, -2.40, 2.40, 5.10];
  const engineBaseY = lowerWingY + 0.22; // sits directly atop lower wing upper skin!
  const engineCenterY = engineBaseY + 0.30; // +0.06 m
  const propHubY = engineCenterY + 0.12; // +0.18 m
  const propHubZ = -1.96;

  // Carved 2-blade laminated mahogany propeller blade geometry (radius 1.20 m, broad WW1 paddle tips)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.056);
  bladeShape.lineTo(0.40, -0.112);
  bladeShape.lineTo(0.92, -0.118);
  bladeShape.lineTo(1.16, -0.064);
  bladeShape.lineTo(1.20, 0.0);
  bladeShape.lineTo(1.16, 0.064);
  bladeShape.lineTo(0.92, 0.106);
  bladeShape.lineTo(0.40, 0.090);
  bladeShape.lineTo(0, 0.056);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.036, bevelEnabled: false });
  bladeGeo.translate(0, 0, -0.018);

  for (let i = 0; i < engineXs.length; i++) {
    const ex = engineXs[i];
    const side = ex < 0 ? -1 : 1;

    // Longitudinal wooden engine bearer beams resting directly on lower wing spars
    for (const bxOff of [-0.18, 0.18]) {
      const bearer = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.12, 2.35), matWoodStrut);
      bearer.position.set(ex + bxOff, engineBaseY - 0.03, -0.62);
      exterior.add(bearer);
    }

    // Streamlined narrow inline-6 crankcase & lower cowling (directly atop lower wing)
    const crankcase = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.50, 1.84), matCowlMetal);
    crankcase.position.set(ex, engineCenterY, -0.84);
    exterior.add(crankcase);

    // Tapered rectangular-to-wedge aluminium aft nacelle fairing blending smoothly over lower wing
    const aftFairingStations: LoftStation[] = [
      hullStation(0.08, 0.22, engineCenterY - 0.25, engineCenterY + 0.25),
      hullStation(0.92, 0.07, engineCenterY - 0.25, engineCenterY + 0.04),
    ];
    const aftFairing = new THREE.Mesh(loft(aftFairingStations), matCowlMetal);
    aftFairing.position.x = ex;
    exterior.add(aftFairing);

    // Exposed vertical 6-cylinder row protruding above the crankcase!
    for (let cyl = 0; cyl < 6; cyl++) {
      const cz = -1.56 + cyl * 0.25;
      const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.28, 8), matSteel);
      cylinder.position.set(ex, engineCenterY + 0.35, cz);
      exterior.add(cylinder);
    }
    // Overhead camshaft & rocker rail linking all 6 cylinders
    const camRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 1.44), matCowlMetal);
    camRail.position.set(ex, engineCenterY + 0.50, -0.94);
    exterior.add(camRail);

    // Iconic tall boxy brass-framed honeycomb frontal radiator
    const radFrame = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.68, 0.12), matBrass);
    radFrame.position.set(ex, engineCenterY + 0.08, -1.80);
    exterior.add(radFrame);
    const radCore = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.58, 0.13), matDarkInterior);
    radCore.position.set(ex, engineCenterY + 0.08, -1.805);
    exterior.add(radCore);

    // Exhaust manifold collector + iconic tall vertical Sikorsky exhaust stack!
    const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 1.42, 6), matExhaust);
    manifold.rotation.x = Math.PI / 2;
    manifold.position.set(ex + side * 0.22, engineCenterY + 0.34, -0.92);
    exterior.add(manifold);

    // Tall upward-curving exhaust chimney stack rising well above cylinder bank
    addStrut(
      exterior,
      new THREE.Vector3(ex + side * 0.22, engineCenterY + 0.34, -0.45),
      new THREE.Vector3(ex + side * 0.26, engineCenterY + 1.02, -0.22),
      0.038,
      0.038,
      matExhaust,
    );
    addStrut(
      exterior,
      new THREE.Vector3(ex + side * 0.26, engineCenterY + 1.02, -0.22),
      new THREE.Vector3(ex + side * 0.28, engineCenterY + 1.10, 0.06),
      0.036,
      0.036,
      matExhaust,
    );

    const exhaust = new THREE.Object3D();
    exhaust.name = `exhaust_${i + 1}`;
    exhaust.position.set(ex + side * 0.28, engineCenterY + 1.10, 0.08);
    root.add(exhaust);

    // Engine bay support struts linking lower wing engine mount cleanly to upper wing spars
    const eFrontZ = upperLEZ + upperChord * 0.24;
    const eRearZ = upperLEZ + upperChord * 0.72;
    addStrut(exterior, new THREE.Vector3(ex - 0.22, lowerWingY, eFrontZ), new THREE.Vector3(ex - 0.22, upperWingY, eFrontZ), 0.032, 0.058, matWoodStrut);
    addStrut(exterior, new THREE.Vector3(ex + 0.22, lowerWingY, eFrontZ), new THREE.Vector3(ex + 0.22, upperWingY, eFrontZ), 0.032, 0.058, matWoodStrut);
    addStrut(exterior, new THREE.Vector3(ex - 0.22, lowerWingY, eRearZ), new THREE.Vector3(ex - 0.22, upperWingY, eRearZ), 0.032, 0.058, matWoodStrut);
    addStrut(exterior, new THREE.Vector3(ex + 0.22, lowerWingY, eRearZ), new THREE.Vector3(ex + 0.22, upperWingY, eRearZ), 0.032, 0.058, matWoodStrut);
    // Diagonal forward engine-bearer brace to upper front spar
    addStrut(exterior, new THREE.Vector3(ex, engineCenterY + 0.16, -1.68), new THREE.Vector3(ex, upperWingY - 0.06, eFrontZ), 0.022, 0.028, matSteel);

    // 2-blade tractor wooden propeller (propeller_1 .. propeller_4)
    const prop = new THREE.Group();
    prop.name = `propeller_${i + 1}`;
    prop.position.set(ex, propHubY, propHubZ);
    prop.userData.spin = 1; // clockwise from cockpit
    exterior.add(prop);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.115, 0.22, 10), matBrass);
    hub.rotation.x = Math.PI / 2;
    prop.add(hub);

    for (let b = 0; b < 2; b++) {
      const holder = new THREE.Group();
      holder.rotation.z = b * Math.PI + (i % 2 === 0 ? 0.35 : 0.95);
      const blade = new THREE.Mesh(bladeGeo, matPropWood);
      blade.rotation.x = 0.24;
      holder.add(blade);
      prop.add(holder);
    }

    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.20, 24), matPropDisc);
    disc.position.z = -0.02;
    prop.add(disc);
  }

  // -------------------------------------------------------------------------
  // 3. MASSIVE UPPER WING (29.80 m span, overhanging tips & wide ailerons)
  // -------------------------------------------------------------------------
  const aileronSpan = 4.35;
  const aileronStartX = upperHalfSpan - aileronSpan - 0.25; // 10.30 to 14.65
  const aileronChordRatio = 0.28;
  const aileronHingeZ = upperLEZ + upperChord * (1 - aileronChordRatio);

  // Full-chord inner upper wing (-10.30 to +10.30)
  const uCenterGeo = createAirfoilGeometry(aileronStartX * 2, upperChord, upperThick, 0, 1);
  const uCenter = new THREE.Mesh(uCenterGeo, matLinen);
  uCenter.position.set(0, upperWingY, upperLEZ);
  exterior.add(uCenter);

  // Outer upper wing forward sections + tip caps + Imperial Russian upper roundels
  const uOuterSpan = upperHalfSpan - aileronStartX;
  const uOuterMidX = aileronStartX + uOuterSpan / 2;
  const uOuterGeo = createAirfoilGeometry(uOuterSpan, upperChord, upperThick, 0, 1 - aileronChordRatio);
  const uTipCapGeo = createAirfoilGeometry(0.25, upperChord, upperThick, 1 - aileronChordRatio, 1);
  const aileronGeo = createAirfoilGeometry(aileronSpan - 0.06, upperChord, upperThick, 1 - aileronChordRatio, 1);

  for (const side of sides) {
    const seg = new THREE.Mesh(uOuterGeo, matLinen);
    seg.position.set(side * uOuterMidX, upperWingY, upperLEZ);
    exterior.add(seg);

    const cap = new THREE.Mesh(uTipCapGeo, matLinen);
    cap.position.set(side * (upperHalfSpan - 0.125), upperWingY, upperLEZ);
    exterior.add(cap);

    // Bold Imperial Russian roundel on upper wing overhang (conformed to curved airfoil)
    const uRoundelZChord = upperChord * 0.48;
    const uRoundel = createRussianWingRoundel(
      1.16,
      upperChord,
      upperThick,
      true,
      uRoundelZChord,
      matRusRed,
      matRusBlue,
      matWhite,
    );
    uRoundel.position.set(side * 12.10, upperWingY, upperLEZ + uRoundelZChord);
    exterior.add(uRoundel);

    // Upper wing overhanging aileron (+X rotation moves TE DOWN)
    const aileron = new THREE.Group();
    aileron.name = side < 0 ? 'aileron_L' : 'aileron_R';
    aileron.position.set(side * (aileronStartX + aileronSpan / 2), upperWingY, aileronHingeZ);
    aileron.add(new THREE.Mesh(aileronGeo, matLinen));
    exterior.add(aileron);
  }

  // -------------------------------------------------------------------------
  // 4. SHORTER LOWER WING (21.00 m span, dramatic unequal-span biplane!)
  // -------------------------------------------------------------------------
  const lowerGeo = createAirfoilGeometry(lowerSpan, lowerChord, lowerThick, 0, 1);
  const lowerWing = new THREE.Mesh(lowerGeo, matLinen);
  lowerWing.position.set(0, lowerWingY, lowerLEZ);
  exterior.add(lowerWing);

  // Lower wing underside Imperial Russian roundels (conformed to lower airfoil skin)
  const lRoundelZChord = lowerChord * 0.48;
  for (const side of sides) {
    const lr = createRussianWingRoundel(
      0.94,
      lowerChord,
      lowerThick,
      false,
      lRoundelZChord,
      matRusRed,
      matRusBlue,
      matWhite,
    );
    lr.position.set(side * 8.25, lowerWingY, lowerLEZ + lRoundelZChord);
    exterior.add(lr);
  }

  // -------------------------------------------------------------------------
  // 5. MULTI-BAY WOODEN INTERPLANE STRUTS, OVERHANG STRUTS & KINGPOST BRACING
  // -------------------------------------------------------------------------
  const frontSparZ = upperLEZ + upperChord * 0.24;
  const rearSparZ = upperLEZ + upperChord * 0.72;
  const bayXs = [0.76, 2.40, 5.10, 7.75, 10.18];

  for (const side of sides) {
    for (let b = 0; b < bayXs.length; b++) {
      const sx = side * bayXs[b];
      // Bays 1 and 2 already have paired engine-bay struts
      if (b !== 1 && b !== 2) {
        const ly = b === 0 ? 0.88 : lowerWingY;
        addStrut(exterior, new THREE.Vector3(sx, ly, frontSparZ), new THREE.Vector3(sx, upperWingY, frontSparZ), 0.030, 0.060, matWoodStrut);
        addStrut(exterior, new THREE.Vector3(sx, ly, rearSparZ), new THREE.Vector3(sx, upperWingY, rearSparZ), 0.030, 0.060, matWoodStrut);
      }

      // Cross-bay X-bracing wires between adjacent bays
      if (b > 0) {
        const prevX = side * bayXs[b - 1];
        const prevLY = b === 1 ? 0.88 : lowerWingY + 0.08;
        for (const sz of [frontSparZ, rearSparZ]) {
          addWire(exterior, new THREE.Vector3(prevX, prevLY, sz), new THREE.Vector3(sx, upperWingY - 0.05, sz), matSteel);
          addWire(exterior, new THREE.Vector3(prevX, upperWingY - 0.05, sz), new THREE.Vector3(sx, lowerWingY + 0.08, sz), matSteel);
        }
      }
    }

    // Crisp outward diagonal overhang bracing struts + iconic Sikorsky upper-wing kingposts!
    for (const sz of [frontSparZ, rearSparZ]) {
      addStrut(
        exterior,
        new THREE.Vector3(side * 10.18, lowerWingY + 0.04, sz),
        new THREE.Vector3(side * 13.65, upperWingY - 0.02, sz),
        0.026,
        0.048,
        matWoodStrut,
      );
      // Iconic Sikorsky upper-wing kingpost mast above outermost strut bay
      const kpBase = new THREE.Vector3(side * 10.18, upperWingY + 0.14, sz);
      const kpTop = new THREE.Vector3(side * 10.18, upperWingY + 0.68, sz);
      addStrut(exterior, kpBase, kpTop, 0.020, 0.032, matWoodStrut);
      addWire(exterior, kpTop, new THREE.Vector3(side * 14.45, upperWingY + 0.14, sz), matSteel);
      addWire(exterior, kpTop, new THREE.Vector3(side * 7.75, upperWingY + 0.14, sz), matSteel);
    }
  }

  // -------------------------------------------------------------------------
  // 6. HUGE WIDE SINGLE-PLANE TAILPLANE, SPLIT ELEVATORS & TRIPLE SIKORSKY RUDDERS
  // -------------------------------------------------------------------------
  const tailY = 0.56;
  const tailLEZ = 7.65;
  const tailHingeZ = 9.25;
  const tailHalfSpan = 3.80; // massive 7.60 m lifting tailplane!

  // Characteristic broad Sikorsky lifting horizontal stabilizer with curved leading edge
  const hStabOutline: [number, number][] = [
    [-0.45, -tailLEZ],
    [0.45, -tailLEZ],
    [2.65, -(tailLEZ + 0.14)],
    [3.55, -(tailLEZ + 0.52)],
    [tailHalfSpan, -(tailLEZ + 0.92)],
    [tailHalfSpan, -tailHingeZ],
    [-tailHalfSpan, -tailHingeZ],
    [-tailHalfSpan, -(tailLEZ + 0.92)],
    [-3.55, -(tailLEZ + 0.52)],
    [-2.65, -(tailLEZ + 0.14)],
  ];
  const hStab = new THREE.Mesh(slab(hStabOutline, 0.11), matLinen);
  hStab.position.set(0, tailY, 0);
  exterior.add(hStab);
  const hStabUnder = new THREE.Mesh(slab(hStabOutline, 0.008), matLinenUnder);
  hStabUnder.position.set(0, tailY - 0.059, 0);
  exterior.add(hStabUnder);

  // Diagonal wooden under-tailplane bracing struts from lower rear fuselage
  for (const s of sides) {
    addStrut(exterior, new THREE.Vector3(s * 0.28, -0.02, 8.20), new THREE.Vector3(s * 2.35, tailY - 0.04, 8.45), 0.024, 0.036, matWoodStrut);
    addStrut(exterior, new THREE.Vector3(s * 0.26, 0.00, 9.10), new THREE.Vector3(s * 2.35, tailY - 0.04, 9.15), 0.024, 0.036, matWoodStrut);
  }

  // Twin wide split elevators flanking the tail-stinger cockpit (+X rotation moves TE DOWN)
  const elevSpan = 3.40;
  const elevDepth = 0.80;
  const elevGeo = new THREE.BoxGeometry(elevSpan, 0.072, elevDepth);
  elevGeo.translate(0, 0, elevDepth / 2);
  const elevUnderGeo = new THREE.BoxGeometry(elevSpan, 0.006, elevDepth);
  elevUnderGeo.translate(0, -0.039, elevDepth / 2);

  for (const side of sides) {
    const elev = new THREE.Group();
    elev.name = side < 0 ? 'elevator_L' : 'elevator_R';
    elev.position.set(side * (0.36 + elevSpan / 2), tailY, tailHingeZ);
    elev.add(new THREE.Mesh(elevGeo, matLinen));
    elev.add(new THREE.Mesh(elevUnderGeo, matLinenUnder));
    exterior.add(elev);
  }

  // --- TRIPLE SIKORSKY VERTICAL FINS & RUDDERS (rudder_1, rudder_2, rudder_3) ---
  // Tall central vertical fin + balanced central tricolour rudder (`rudder_2`)
  const centerFinPts: [number, number][] = [
    [-tailHingeZ, tailY + 0.02],
    [-(tailLEZ + 0.05), tailY + 0.06],
    [-(tailLEZ + 0.65), tailY + 1.15],
    [-(tailHingeZ - 0.22), tailY + 1.78],
    [-tailHingeZ, tailY + 1.82],
  ];
  exterior.add(new THREE.Mesh(sideSlab(centerFinPts, 0.064), matLinen));

  const centerRudderPts: [number, number][] = [
    [0.0, 0.04],
    [0.64, 0.06],
    [0.86, 0.36],
    [0.88, 1.38],
    [0.68, 1.82],
    [0.24, 1.90],
    [0.0, 1.84],
  ];
  exterior.add(
    buildTricolourRudder(
      'rudder_2',
      0,
      tailY,
      tailHingeZ,
      centerRudderPts,
      0.04,
      1.90,
      0.056,
      matWhite,
      matRusBlue,
      matRusRed,
    ),
  );

  // Twin flanking vertical fins & tricolour rudders (`rudder_1` port, `rudder_3` starboard)
  const flankConfigs: [string, number][] = [
    ['rudder_1', -2.35],
    ['rudder_3', 2.35],
  ];
  const flankFinPts: [number, number][] = [
    [-tailHingeZ, tailY + 0.02],
    [-(tailLEZ + 0.25), tailY + 0.04],
    [-(tailLEZ + 0.78), tailY + 0.92],
    [-(tailHingeZ - 0.16), tailY + 1.38],
    [-tailHingeZ, tailY + 1.40],
  ];
  const flankRudderPts: [number, number][] = [
    [0.0, 0.02],
    [0.58, 0.04],
    [0.82, 0.30],
    [0.84, 1.08],
    [0.62, 1.40],
    [0.20, 1.46],
    [0.0, 1.40],
  ];
  for (const [rName, fx] of flankConfigs) {
    const fMesh = new THREE.Mesh(sideSlab(flankFinPts, 0.054), matLinen);
    fMesh.position.x = fx;
    exterior.add(fMesh);

    exterior.add(
      buildTricolourRudder(
        rName,
        fx,
        tailY,
        tailHingeZ,
        flankRudderPts,
        0.02,
        1.46,
        0.048,
        matWhite,
        matRusBlue,
        matRusRed,
      ),
    );
  }
  // Upper horizontal tie-bar & cross-bracing wires tying the triple vertical fins together
  addStrut(exterior, new THREE.Vector3(-2.35, tailY + 1.24, tailHingeZ - 0.10), new THREE.Vector3(2.35, tailY + 1.24, tailHingeZ - 0.10), 0.018, 0.018, matSteel);
  for (const s of sides) {
    addWire(exterior, new THREE.Vector3(0, tailY + 1.65, tailHingeZ - 0.10), new THREE.Vector3(s * 2.35, tailY + 0.08, tailHingeZ - 0.10), matSteel);
    addWire(exterior, new THREE.Vector3(s * 2.35, tailY + 1.24, tailHingeZ - 0.10), new THREE.Vector3(0, tailY + 0.12, tailHingeZ - 0.10), matSteel);
  }

  // -------------------------------------------------------------------------
  // 7. HEAVY MULTI-STRUT UNDERCARRIAGE WITH DUAL TANDEM SKI-SKIDS & 4 MAIN WHEELS
  // -------------------------------------------------------------------------
  // Wheel radius 0.50 m, axle at y = -1.78 => wheel bottom at y = -2.28 (matches spec.gear.mainWheel[1])
  const skidX = 1.75;
  const axleY = -1.78;
  const axleZ = -0.85;
  const wheelRadius = 0.50;
  const skidY = -1.94;

  // Heavy cross-axle connecting both wheel bogies
  const mainAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 4.70, 8), matSteel);
  mainAxle.rotation.z = Math.PI / 2;
  mainAxle.position.set(0, axleY, axleZ);
  exterior.add(mainAxle);

  for (const side of sides) {
    const sx = side * skidX;

    // Long heavy wooden anti-nose-over ski-skid beam + upturned curved forward snow/grass ski tip!
    const skidMain = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 2.70), matWoodStrut);
    skidMain.position.set(sx, skidY, -0.88);
    exterior.add(skidMain);

    // Upturned curved forward ski-skid prow (z = -2.23 to -2.92)
    addStrut(exterior, new THREE.Vector3(sx, skidY, -2.20), new THREE.Vector3(sx, skidY + 0.24, -2.72), 0.052, 0.068, matWoodStrut);
    addStrut(exterior, new THREE.Vector3(sx, skidY + 0.24, -2.72), new THREE.Vector3(sx, skidY + 0.54, -3.02), 0.044, 0.056, matWoodStrut);

    // Heavy multi-strut undercarriage legs from lower wing / fuselage down to ski-skid & axle
    addStrut(exterior, new THREE.Vector3(side * 0.72, -0.50, -2.05), new THREE.Vector3(sx, skidY + 0.08, -2.18), 0.040, 0.058, matWoodStrut);
    addStrut(exterior, new THREE.Vector3(side * 2.40, lowerWingY, -0.55), new THREE.Vector3(sx, skidY + 0.08, -1.65), 0.044, 0.065, matWoodStrut);
    addStrut(exterior, new THREE.Vector3(side * 2.40, lowerWingY, 0.78), new THREE.Vector3(sx, skidY + 0.08, 0.28), 0.044, 0.065, matWoodStrut);
    addStrut(exterior, new THREE.Vector3(side * 0.72, -0.50, -0.45), new THREE.Vector3(sx, axleY, axleZ), 0.036, 0.048, matSteel);
    addStrut(exterior, new THREE.Vector3(side * 0.72, -0.50, 0.75), new THREE.Vector3(sx, skidY + 0.08, 0.28), 0.036, 0.048, matSteel);

    // Twin large spoked/covered main wheels straddling each ski-skid (4 main wheels total!)
    for (const wOff of [-0.44, 0.44]) {
      const wheel = new THREE.Group();
      wheel.position.set(sx + wOff, axleY, axleZ);

      const tyre = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius - 0.085, 0.085, 8, 16), matRubber);
      tyre.rotation.y = Math.PI / 2;
      wheel.add(tyre);

      const disc = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius - 0.07, wheelRadius - 0.07, 0.095, 14), matLinen);
      disc.rotation.z = Math.PI / 2;
      wheel.add(disc);

      const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.13, 10), matBrass);
      hubCap.rotation.z = Math.PI / 2;
      wheel.add(hubCap);

      exterior.add(wheel);
    }
  }

  // Heavy rear tail skid (matches spec.gear.tail [0, -0.88, 10.10] within 0.02 m)
  addStrut(exterior, new THREE.Vector3(0, -0.02, 9.20), new THREE.Vector3(0, -0.86, 10.10), 0.048, 0.068, matWoodStrut);
  addStrut(exterior, new THREE.Vector3(0, 0.02, 9.95), new THREE.Vector3(0, -0.50, 9.75), 0.030, 0.030, matSteel);

  // -------------------------------------------------------------------------
  // 8. TWO ANIMATED DEFENSIVE GUNNER STATIONS (`buildGunnerRing`)
  // -------------------------------------------------------------------------
  // Station 1: Upper Dorsal "Promenade" Gunner atop forward-mid spine behind the wings
  const dorsalZ = 3.30;
  const dorsalTopY = hullTopAt(dorsalZ);
  const dorsalWell = new THREE.Mesh(new THREE.CircleGeometry(0.38, 14), matDarkInterior);
  dorsalWell.rotation.x = -Math.PI / 2;
  dorsalWell.position.set(0, dorsalTopY + 0.015, dorsalZ);
  exterior.add(dorsalWell);

  const dorsalTurret = buildGunnerRing({
    index: 1,
    position: new THREE.Vector3(0, dorsalTopY + 0.025, dorsalZ),
    facing: 'rear',
    label: 'Dorsal Promenade Gunner',
    yawHalfArc: 135,
    pitchMin: -12,
    pitchMax: 80,
    ringRadius: 0.40,
    twin: false,
    jacket: 0x4b3a28,
    steel: matSteel,
  });
  exterior.add(dorsalTurret.visual);
  root.add(dorsalTurret.anchor);

  const muzzle1 = new THREE.Object3D();
  muzzle1.name = 'muzzle_mg_1';
  muzzle1.position.set(0, dorsalTopY + 0.275, dorsalZ + 0.40 * 0.85 + 0.87);
  root.add(muzzle1);

  // Station 2: Iconic Extreme Tail Stinger Gunner at the aft fuselage / tail cone!
  // (World's first dedicated tail-gunner cockpit, positioned cleanly behind central rudder TE at z = 10.13 m)
  const tailGunnerZ = 10.60;
  const tailGunnerTopY = hullTopAt(tailGunnerZ);
  const tailPulpitRim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.30, 0.44, 12), matLinen);
  tailPulpitRim.position.set(0, tailGunnerTopY - 0.20, tailGunnerZ);
  exterior.add(tailPulpitRim);

  const tailWell = new THREE.Mesh(new THREE.CircleGeometry(0.28, 14), matDarkInterior);
  tailWell.rotation.x = -Math.PI / 2;
  tailWell.position.set(0, tailGunnerTopY + 0.015, tailGunnerZ);
  exterior.add(tailWell);

  const tailTurret = buildGunnerRing({
    index: 2,
    position: new THREE.Vector3(0, tailGunnerTopY + 0.022, tailGunnerZ),
    facing: 'rear',
    label: 'Tail Stinger Gunner',
    yawHalfArc: 85,
    pitchMin: -25,
    pitchMax: 65,
    ringRadius: 0.30,
    twin: false,
    jacket: 0x4b3a28,
    steel: matSteel,
  });
  exterior.add(tailTurret.visual);
  root.add(tailTurret.anchor);

  const muzzle2 = new THREE.Object3D();
  muzzle2.name = 'muzzle_mg_2';
  muzzle2.position.set(0, tailGunnerTopY + 0.272, tailGunnerZ + 0.30 * 0.85 + 0.87);
  root.add(muzzle2);

  // =========================================================================
  // PILOT EYE POSITION & SIDE-BY-SIDE FLIGHT CREW
  // =========================================================================
  const EYE = new THREE.Vector3(-0.30, 1.06, -2.72);
  const eye = new THREE.Object3D();
  eye.name = 'eye';
  eye.position.copy(EYE);
  root.add(eye);

  exterior.add(buildPilot(EYE, 0x4b3a28));
  exterior.add(buildPilot(new THREE.Vector3(0.30, 1.06, -2.72), 0x4b3a28, { hideInCockpit: false }));

  // =========================================================================
  // COCKPIT GROUP (SEPARATE FROM EXTERIOR)
  // =========================================================================
  const cockpit = new THREE.Group();
  cockpit.name = 'cockpit';
  root.add(cockpit);

  const ckFloor = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.08, 2.25), matMahoganyDark);
  ckFloor.position.set(0, -0.34, -3.05);
  cockpit.add(ckFloor);

  for (const s of sides) {
    const ckWall = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.18, 2.25), matMahogany);
    ckWall.position.set(s * 0.66, 0.24, -3.05);
    cockpit.add(ckWall);
  }

  const ckFwdWall = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.96, 0.06), matMahogany);
  ckFwdWall.position.set(0, 0.14, -4.15);
  cockpit.add(ckFwdWall);

  const ckRearWall = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.24, 0.06), matMahogany);
  ckRearWall.position.set(0, 0.28, -1.94);
  cockpit.add(ckRearWall);

  // Mahogany instrument panel with 4 engine RPM gauges
  const panelTex = createMurometsPanelTexture();
  const matPanel = new THREE.MeshStandardMaterial({
    color: panelTex ? 0xffffff : 0x5a361a,
    map: panelTex,
    roughness: 0.56,
    metalness: 0.12,
    flatShading: true,
  });
  const instPanel = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 0.04), matPanel);
  instPanel.position.set(0, 0.58, -3.45);
  cockpit.add(instPanel);

  // Interior windscreen glass & brass frame
  const wsTop = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.03, 0.03), matBrass);
  wsTop.position.set(0, flightDeckTop + 0.31, -3.26);
  cockpit.add(wsTop);

  const wsGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.10, 0.32), matWindscreen);
  wsGlass.position.set(0, flightDeckTop + 0.17, -3.30);
  wsGlass.rotation.x = -0.34;
  cockpit.add(wsGlass);

  // Side-by-side dual wooden control wheels & leather seats
  for (const px of [-0.30, 0.30]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.80, 6), matSteel);
    col.position.set(px, 0.12, -3.12);
    cockpit.add(col);

    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 6, 12), matPropWood);
    wheel.position.set(px, 0.52, -3.08);
    cockpit.add(wheel);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.46), matLeather);
    seat.position.set(px, -0.06, -2.56);
    cockpit.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.07), matLeather);
    back.position.set(px, 0.24, -2.32);
    cockpit.add(back);
  }

  // Centre quadruple throttle quadrant (4 brass-tipped levers for the 4 inline engines!)
  const quadBase = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.26, 0.28), matSteel);
  quadBase.position.set(0, 0.22, -3.14);
  cockpit.add(quadBase);
  for (let l = 0; l < 4; l++) {
    const lx = -0.06 + l * 0.04;
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), matSteel);
    lever.position.set(lx, 0.42, -3.14);
    lever.rotation.x = -0.25;
    cockpit.add(lever);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), matBrass);
    knob.position.set(lx, 0.52, -3.17);
    cockpit.add(knob);
  }

  // =========================================================================
  // ALL DAMAGE HIT ZONES (4 ENGINES + 2 GUNNERS + CORE ZONES)
  // =========================================================================
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const addHitbox = (name: string, sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), hitMat);
    box.name = name;
    box.position.set(x, y, z);
    root.add(box);
  };

  // 4 independent engine hit zones matching propeller_1..4 (left to right)
  for (let i = 0; i < engineXs.length; i++) {
    addHitbox(`hit_engine_${i + 1}`, 0.95, 1.15, 2.65, engineXs[i], engineCenterY + 0.15, -0.70);
  }
  addHitbox('hit_pilot', 1.45, 1.35, 1.85, 0, 0.45, -2.72);
  addHitbox('hit_fuel', 1.50, 1.45, 2.80, 0, 0.20, 0.35);
  {
    const wingHit = stackedWingHit('hit_wing_L', 2, 14.1, 3.10, 2.85, hitMat, 0.72);
    wingHit.position.set(-7.80, 0.90, 0.62);
    root.add(wingHit);
  }
  {
    const wingHit = stackedWingHit('hit_wing_R', 2, 14.1, 3.10, 2.85, hitMat, 0.72);
    wingHit.position.set(7.80, 0.90, 0.62);
    root.add(wingHit);
  }
  addHitbox('hit_tail', 7.60, 2.40, 2.85, 0, 1.35, 9.00);
  addHitbox('hit_fuselage', 1.55, 1.60, 16.50, 0, 0.20, 2.45);
  addHitbox('hit_gunner_1', 0.95, 1.05, 1.15, 0, dorsalTopY + 0.35, dorsalZ);
  addHitbox('hit_gunner_2', 0.85, 1.00, 1.10, 0, tailGunnerTopY + 0.30, tailGunnerZ);

  return root;
}
