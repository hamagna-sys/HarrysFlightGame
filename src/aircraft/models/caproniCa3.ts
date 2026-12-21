import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Shape,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, sideSlab, stackedWingHit } from './parts';
import { buildGunnerRing, buildPilot, station, undersideEdge } from './biplaneParts';

/**
 * Low-poly Caproni Ca.3 (Ca.33, 1916), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 22.74 m (±11.37 m equal-span 3-bay biplane), length 11.05 m.
 * Iconic Italian WW1 three-engine twin-boom heavy bomber:
 *   - Central varnished-wood crew nacelle with nose gunner pulpit (`gunner_1`),
 *     side-by-side pilot & co-pilot cockpit, iconic elevated mid-dorsal steel gun cage
 *     ("gabbia", `gunner_2`, twin Fiat-Revelli MGs), and central 150 hp Isotta-Fraschini
 *     V.4B pusher engine (`propeller_3`, `userData.pusher = true`).
 *   - Two wing-mounted tractor engine nacelles (`x = ±2.75 m`, carrying `propeller_1` &
 *     `propeller_2`) extending aft into slender varnished-wood twin tail booms braced to
 *     the wings with struts and flying wires.
 *   - Wide 22.74 m three-bay rectangular biplane wings in warm Italian cream-doped linen
 *     with crisp green-white-red upper roundels and full-chord under-wing tricolour bands.
 *   - Wide horizontal tailplane spanning between the twin booms topped by the unmistakable
 *     TRIPLE VERTICAL RUDDERS (`rudder_1`, `rudder_2`, `rudder_3`) in Italian green-white-red
 *     vertical stripes.
 *   - Heavy dual-wheel main undercarriage beneath each boom, nose anti-capsize double wheel
 *     under the central nacelle, and twin tail skids under the booms.
 */

// --- Livery & structural palette (kept cleanly separate from Italian national markings) ---
const CREAM = 0xe2d5b0; // warm Italian clear-doped cream linen (upper surfaces)
const CREAM_UNDER = 0xd2c49e; // shaded cream linen (undersides)
const WOOD_HULL = 0xc29052; // warm varnished birch/spruce wood (central nacelle & twin booms)
const WOOD_SHADE = 0xa6763c; // shaded varnished wood lower bevels / undersides
const METAL = 0x959c9f; // brushed aluminium engine cowlings & radiator shrouds
const STRUT_WOOD = 0x6f4725; // dark varnished spruce interplane struts & skids
const PROP_WOOD = 0x562c14; // laminated mahogany propeller blades
const STEEL = 0x2a2d31; // gun cage, mounts, undercarriage struts & engine blocks
const EXHAUST = 0x46342a; // heat-tinted exhaust manifolds & pipes
const BRASS = 0xae8b3e; // radiator header caps & cockpit fittings
const LEATHER = 0x3b2214; // cockpit coaming & seats
const RUBBER = 0x1d1e20; // tyres
const BOMB_OLIVE = 0x3f4936; // Italian aerial bombs
const ITA_GREEN = 0x1c7a38; // Italian tricolour green
const ITA_WHITE = 0xf2f0e6; // Italian tricolour white
const ITA_RED = 0xc82626; // Italian tricolour red

// --- Key dimensions (metres) ---
const HALF_SPAN = 11.37; // 22.74 m equal-span upper & lower wings
const WING_CHORD = 2.16;
const WING_LE_Z = -0.84;
const WING_T = 0.16;
const UPPER_Y = 1.66;
const LOWER_Y = -0.46;

const BOOM_X = 2.75;
const ENGINE_Y = 0.28;
const TRACTOR_PROP_Z = -2.02; // cleanly ahead of pilot EYE.z = -1.62
const PUSHER_PROP_Y = 0.36;
const PUSHER_PROP_Z = 1.86;

const TAIL_Y = 0.86;
const TAIL_LE_Z = 4.88;
const TAIL_HINGE_Z = 5.95; // rudder TE reaches 5.95 + 1.14 = 7.09 m; nose gun tip at -3.96 m -> 11.05 m length

/** Left-seat pilot eye position inside the open side-by-side central nacelle cockpit. */
const EYE = new Vector3(-0.26, 0.78, -1.62);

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
  const yc = 0.038 * chord * 4 * tc * (1 - tc);
  return isUpper ? yc + yt : yc - yt * 0.55;
}

/**
 * Extruded cambered airfoil segment spanning `span` along X, starting at `chordStartRatio * chord`
 * (translated so local z = 0 sits at chordStartRatio * chord, extending toward +Z).
 */
function createAirfoilGeometry(
  span: number,
  chord: number,
  thickness: number,
  chordStartRatio = 0,
  chordEndRatio = 1,
): BufferGeometry {
  const samples = 12;
  const upper: Vector2[] = [];
  const lower: Vector2[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = chordStartRatio + (chordEndRatio - chordStartRatio) * (i / samples);
    const x = t * chord;
    upper.push(new Vector2(x, sampleAirfoilY(t, chord, thickness, true)));
    lower.push(new Vector2(x, sampleAirfoilY(t, chord, thickness, false)));
  }
  const shape = new Shape();
  shape.moveTo(upper[0].x, upper[0].y);
  for (let i = 1; i < upper.length; i++) shape.lineTo(upper[i].x, upper[i].y);
  for (let i = lower.length - 1; i >= 0; i--) shape.lineTo(lower[i].x, lower[i].y);
  shape.closePath();

  const geo = new ExtrudeGeometry(shape, {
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

/**
 * Cambered lower-skin sheet conformed cleanly beneath an airfoil segment so the underside
 * has its own distinct cream-linen material (used by both the default palette and ENEMY_LIVERIES).
 */
function createConformedStripGeometry(
  x0: number,
  x1: number,
  chordStartRatio: number,
  chordEndRatio: number,
  chord: number,
  thickness: number,
  isUpper: boolean,
  offset: number,
): BufferGeometry {
  const segs = 10;
  const xMin = Math.min(x0, x1);
  const xMax = Math.max(x0, x1);
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = chordStartRatio + (chordEndRatio - chordStartRatio) * (i / segs);
    const z = t * chord;
    const y = sampleAirfoilY(t, chord, thickness, isUpper) + (isUpper ? offset : -offset);
    positions.push(xMin, y, z, xMax, y, z);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    if (isUpper) {
      indices.push(a, c, b, b, c, d);
    } else {
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createConformedDiscGeometry(
  radius: number,
  chord: number,
  thickness: number,
  isUpper: boolean,
  zCenterOnChord: number,
  surfaceOffset: number,
): BufferGeometry {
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
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Conformed Italian WW1 wing roundel: green outer, white middle, red centre. */
function createItalianWingRoundel(
  outerRadius: number,
  chord: number,
  thickness: number,
  zCenterOnChord: number,
  matGreen: Material,
  matWhite: Material,
  matRed: Material,
): Group {
  const g = new Group();
  const layers: [number, Material, number][] = [
    [outerRadius, matGreen, 0.005],
    [outerRadius * 0.66, matWhite, 0.0065],
    [outerRadius * 0.33, matRed, 0.008],
  ];
  for (const [rad, m, off] of layers) {
    g.add(new Mesh(createConformedDiscGeometry(rad, chord, thickness, true, zCenterOnChord, off), m));
  }
  return g;
}

function addStrut(
  parent: Object3D,
  p1: Vector3,
  p2: Vector3,
  radiusX: number,
  radiusZ: number,
  material: Material,
): Mesh {
  const dir = new Vector3().subVectors(p2, p1);
  const geo = new CylinderGeometry(1, 1, dir.length(), 6);
  geo.scale(radiusX, 1, radiusZ);
  const mesh = new Mesh(geo, material);
  mesh.position.addVectors(p1, p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

function addWire(parent: Object3D, p1: Vector3, p2: Vector3, material: Material): void {
  addStrut(parent, p1, p2, 0.007, 0.007, material);
}

/** Tri-motor Italian cockpit instrument board texture. */
function createCaproniPanelTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#5a391e';
  ctx.fillRect(0, 0, 512, 256);

  const drawDial = (cx: number, cy: number, r: number, needle: number, label: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = '#a8873d';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#efe9d8';
    ctx.fill();
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needle) * (r - 6), cy + Math.sin(needle) * (r - 6));
    ctx.stroke();
    ctx.fillStyle = '#1e1e1e';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + r * 0.58);
  };

  drawDial(72, 82, 34, -2.0, 'KM/H');
  drawDial(156, 82, 34, -1.2, 'ALTIM');
  drawDial(256, 82, 38, 0.4, 'BUSS');
  drawDial(356, 82, 32, -0.7, 'GIRI S');
  drawDial(440, 82, 32, -0.7, 'GIRI D');
  drawDial(156, 184, 30, -0.6, 'GIRI C');
  drawDial(256, 184, 28, -1.3, 'OLIO');
  drawDial(356, 184, 28, -1.0, 'ACQUA');

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export function createCaproniCa3(): Group {
  const root = new Group();
  root.name = 'caproni-ca3';

  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');
  root.add(exterior, cockpit);

  // --- Materials ---
  const matCream = mat(CREAM, { roughness: 0.78 });
  const matCreamUnder = mat(CREAM_UNDER, { roughness: 0.82, emissive: 0x332f24 });
  const matWoodHull = mat(WOOD_HULL, { roughness: 0.62 });
  const matWoodShade = mat(WOOD_SHADE, { roughness: 0.68 });
  const matMetal = mat(METAL, { metalness: 0.52, roughness: 0.38 });
  const matStrutWood = mat(STRUT_WOOD, { roughness: 0.62 });
  const matPropWood = mat(PROP_WOOD, { roughness: 0.46, metalness: 0.08 });
  const matSteel = mat(STEEL, { metalness: 0.56, roughness: 0.46 });
  const matExhaust = mat(EXHAUST, { metalness: 0.52, roughness: 0.68 });
  const matBrass = mat(BRASS, { metalness: 0.72, roughness: 0.34 });
  const matLeather = mat(LEATHER, { roughness: 0.82 });
  const matRubber = mat(RUBBER, { roughness: 0.90, metalness: 0.02 });
  const matBomb = mat(BOMB_OLIVE, { roughness: 0.55, metalness: 0.32 });
  const matItaGreen = mat(ITA_GREEN, { roughness: 0.74 });
  const matItaWhite = mat(ITA_WHITE, { roughness: 0.76 });
  const matItaRed = mat(ITA_RED, { roughness: 0.74 });
  const matWire = mat(0x1e2022, { metalness: 0.55, roughness: 0.45 });
  const matGlass = new MeshStandardMaterial({
    color: 0xcce6f5,
    roughness: 0.15,
    metalness: 0.15,
    transparent: true,
    opacity: 0.35,
    flatShading: true,
    side: DoubleSide,
  });
  const matPropDisc = new MeshStandardMaterial({
    color: 0x26201a,
    roughness: 0.6,
    metalness: 0.1,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    flatShading: true,
    side: DoubleSide,
  });

  // =========================================================================
  // 1. CENTRAL VARNISHED-WOOD CREW NACELLE & CENTRAL PUSHER ENGINE
  // =========================================================================
  // Nose gunner pulpit (z = -3.44 .. -2.42)
  const noseStations: LoftStation[] = [
    station(-3.44, 0.34, -0.14, 0.32),
    station(-3.16, 0.50, -0.36, 0.44),
    station(-2.42, 0.56, -0.44, 0.48),
  ];
  exterior.add(
    new Mesh(
      loft(noseStations, (_seg, edge) => (undersideEdge(edge) ? WOOD_SHADE : WOOD_HULL)),
      mat(0xffffff, { vertexColors: true }),
    ),
  );
  // Brushed aluminium nose bow bumper plate
  add(exterior, new Mesh(new BoxGeometry(0.46, 0.34, 0.05), matMetal), 0, 0.09, -3.45);

  // Nose turret circular well + animated Nose Gunner (`gunner_1`, `gun_ring_1`, `gun_pivot_1`)
  const noseHole = new Mesh(new CircleGeometry(0.33, 14), mat(0x161310));
  noseHole.rotation.x = -Math.PI / 2;
  add(exterior, noseHole, 0, 0.454, -2.80);
  const noseTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, 0.46, -2.80),
    facing: 'front',
    label: 'Nose Gunner',
    yawHalfArc: 70,
    pitchMin: -25,
    pitchMax: 55,
    ringRadius: 0.34,
    jacket: 0x4a3824,
    steel: matSteel,
  });
  exterior.add(noseTurret.visual);
  root.add(noseTurret.anchor);

  const muzzle1 = named(new Object3D(), 'muzzle_mg_1');
  muzzle1.position.set(0, 0.70, -3.96);
  root.add(muzzle1);

  // Open side-by-side pilot & co-pilot cockpit bay (z = -2.42 .. -1.08)
  add(exterior, new Mesh(new BoxGeometry(1.12, 0.18, 1.34), matWoodShade), 0, -0.36, -1.75);
  for (const s of [-1, 1] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.10, 0.88, 1.34), matWoodHull), s * 0.52, 0.04, -1.75);
    // Leather cockpit side coaming pads
    add(exterior, new Mesh(new BoxGeometry(0.12, 0.06, 1.34), matLeather), s * 0.52, 0.49, -1.75);
    // Exterior dual windscreens ahead of pilot & co-pilot
    const extWs = new Mesh(new PlaneGeometry(0.36, 0.22), matGlass);
    extWs.rotation.x = -0.38;
    add(exterior, extWs, s * 0.26, 0.62, -2.26);
  }
  add(exterior, new Mesh(new BoxGeometry(1.12, 0.12, 0.24), matWoodHull), 0, 0.44, -2.32);

  // Mid & rear central nacelle (fuel tank bay + central Isotta-Fraschini pusher engine, z = -1.08 .. +1.68)
  const aftNacelleStations: LoftStation[] = [
    station(-1.08, 0.58, -0.46, 0.54),
    station(0.28, 0.58, -0.46, 0.56),
    station(1.18, 0.52, -0.36, 0.58),
    station(1.68, 0.34, -0.06, 0.54),
  ];
  exterior.add(
    new Mesh(
      loft(aftNacelleStations, (seg, edge) => {
        if (seg >= 1) return METAL; // brushed aluminium pusher engine cowling
        return undersideEdge(edge) ? WOOD_SHADE : WOOD_HULL;
      }),
      mat(0xffffff, { vertexColors: true }),
    ),
  );

  // Exposed central 150 hp Isotta-Fraschini V.4B inline-6 cylinder bank + dual flank radiators
  add(exterior, new Mesh(new BoxGeometry(0.24, 0.26, 1.18), matSteel), 0, 0.68, 0.94);
  for (const s of [-1, 1] as const) {
    // Side-mounted cooling radiators flanking the central pusher engine
    add(exterior, new Mesh(new BoxGeometry(0.10, 0.52, 0.42), matMetal), s * 0.58, 0.24, 0.72);
    add(exterior, new Mesh(new BoxGeometry(0.11, 0.42, 0.32), matSteel), s * 0.585, 0.24, 0.72);
    // Swept exhaust pipes from central inline-6
    const exPipe = new Mesh(new CylinderGeometry(0.036, 0.040, 1.25, 6), matExhaust);
    exPipe.rotation.x = Math.PI / 2;
    add(exterior, exPipe, s * 0.34, 0.66, 1.02);
  }
  const exhaust3 = named(new Object3D(), 'exhaust_3');
  exhaust3.position.set(0.34, 0.66, 1.65);
  root.add(exhaust3);

  // Tapered aluminium rear pusher propeller shaft housing
  const pusherCone = new Mesh(new CylinderGeometry(0.13, 0.30, 0.26, 8), matMetal);
  pusherCone.rotation.x = Math.PI / 2;
  add(exterior, pusherCone, 0, PUSHER_PROP_Y, 1.74);

  // Under-nacelle external bomb rack (2 rows x 3 Italian aerial bombs)
  for (const bz of [-0.52, 0.32]) {
    add(exterior, new Mesh(new BoxGeometry(0.84, 0.05, 0.08), matSteel), 0, -0.50, bz);
    for (const bx of [-0.30, 0, 0.30]) {
      const bBody = new Mesh(new CylinderGeometry(0.085, 0.068, 0.74, 8), matBomb);
      bBody.rotation.x = Math.PI / 2;
      add(exterior, bBody, bx, -0.62, bz);
      const bNose = new Mesh(new ConeGeometry(0.085, 0.18, 8), matBomb);
      bNose.rotation.x = -Math.PI / 2;
      add(exterior, bNose, bx, -0.62, bz - 0.46);
    }
  }

  // --- Iconic Caproni Elevated Mid-Dorsal Protective Gun Cage ("Gabbia") ---
  // Raised open tubular steel cage standing directly behind the upper wing cutout & ahead of the pusher prop
  const CAGE_Z = 0.36;
  const CAGE_RING_Y = 1.38;
  const CAGE_FLOOR_Y = 0.88;
  // Elevated gunner floor deck + waist-high Caproni protective pulpit apron above the central engine bay
  add(exterior, new Mesh(new BoxGeometry(0.76, 0.05, 0.68), matWoodHull), 0, CAGE_FLOOR_Y, CAGE_Z);
  add(exterior, new Mesh(new BoxGeometry(0.72, 0.28, 0.04), matWoodHull), 0, CAGE_FLOOR_Y + 0.14, CAGE_Z - 0.31);
  add(exterior, new Mesh(new BoxGeometry(0.72, 0.28, 0.04), matWoodHull), 0, CAGE_FLOOR_Y + 0.14, CAGE_Z + 0.31);
  for (const sx of [-0.34, 0.34]) {
    add(exterior, new Mesh(new BoxGeometry(0.04, 0.28, 0.64), matWoodHull), sx, CAGE_FLOOR_Y + 0.14, CAGE_Z);
    for (const sz of [CAGE_Z - 0.30, CAGE_Z + 0.30]) {
      exterior.add(bar(new Vector3(sx, 0.50, sz), new Vector3(sx, CAGE_RING_Y, sz), 0.020, matSteel, 6));
    }
    // Side horizontal safety rails & diagonal cage braces
    exterior.add(bar(new Vector3(sx, 1.18, CAGE_Z - 0.30), new Vector3(sx, 1.18, CAGE_Z + 0.30), 0.015, matSteel, 5));
    exterior.add(bar(new Vector3(sx, CAGE_FLOOR_Y, CAGE_Z - 0.30), new Vector3(sx, CAGE_RING_Y, CAGE_Z + 0.30), 0.012, matSteel, 4));
  }
  // Rear protective propeller-guard horizontal bars behind the gunner
  for (const gy of [1.06, 1.24, CAGE_RING_Y]) {
    exterior.add(bar(new Vector3(-0.34, gy, CAGE_Z + 0.30), new Vector3(0.34, gy, CAGE_Z + 0.30), 0.016, matSteel, 5));
  }
  // Forward cage bar
  exterior.add(bar(new Vector3(-0.34, 1.14, CAGE_Z - 0.30), new Vector3(0.34, 1.14, CAGE_Z - 0.30), 0.015, matSteel, 5));
  // Diagonal bracing struts from cage floor down to nacelle flanks
  for (const s of [-1, 1] as const) {
    exterior.add(bar(new Vector3(s * 0.54, 0.52, CAGE_Z - 0.42), new Vector3(s * 0.34, CAGE_FLOOR_Y, CAGE_Z - 0.30), 0.018, matSteel, 5));
    exterior.add(bar(new Vector3(s * 0.54, 0.52, CAGE_Z + 0.42), new Vector3(s * 0.34, CAGE_FLOOR_Y, CAGE_Z + 0.30), 0.018, matSteel, 5));
  }

  // Animated Elevated Dorsal Gunner (`gunner_2`, `gun_ring_2`, `gun_pivot_2`, twin Fiat-Revelli MGs)
  const dorsalTurret = buildGunnerRing({
    index: 2,
    position: new Vector3(0, CAGE_RING_Y, CAGE_Z),
    facing: 'rear',
    label: 'Dorsal Gunner',
    yawHalfArc: 110,
    pitchMin: -10,
    pitchMax: 78,
    ringRadius: 0.35,
    twin: true,
    jacket: 0x4a3824,
    steel: matSteel,
  });
  exterior.add(dorsalTurret.visual);
  root.add(dorsalTurret.anchor);

  const muzzle2 = named(new Object3D(), 'muzzle_mg_2');
  muzzle2.position.set(0, CAGE_RING_Y + 0.24, CAGE_Z + 1.18);
  root.add(muzzle2);

  // =========================================================================
  // 2. PROPELLER BLADE GEOMETRY & 3 PROPELLERS (2 BOOM TRACTORS + 1 CENTRAL PUSHER)
  // =========================================================================
  const bladeShape = new Shape();
  bladeShape.moveTo(0, -0.042);
  bladeShape.lineTo(0.38, -0.090);
  bladeShape.lineTo(0.96, -0.095);
  bladeShape.lineTo(1.18, -0.048);
  bladeShape.lineTo(1.22, 0.0);
  bladeShape.lineTo(1.18, 0.048);
  bladeShape.lineTo(0.96, 0.086);
  bladeShape.lineTo(0.38, 0.072);
  bladeShape.lineTo(0, 0.042);
  bladeShape.closePath();
  const bladeGeo = new ExtrudeGeometry(bladeShape, { depth: 0.024, bevelEnabled: false });
  bladeGeo.translate(0, 0, -0.012);

  const buildProp = (name: string, x: number, y: number, z: number, isPusher: boolean) => {
    const prop = named(new Group(), name);
    prop.position.set(x, y, z);
    prop.userData.spin = 1;
    if (isPusher) prop.userData.pusher = true;
    const hub = new Mesh(new CylinderGeometry(0.09, 0.11, 0.16, 10), matBrass);
    hub.rotation.x = Math.PI / 2;
    prop.add(hub);
    for (let b = 0; b < 2; b++) {
      const holder = new Group();
      holder.rotation.z = b * Math.PI + (isPusher ? 0.55 : 0.35);
      const blade = new Mesh(bladeGeo, matPropWood);
      blade.rotation.x = isPusher ? 0.22 : -0.22;
      holder.add(blade);
      prop.add(holder);
    }
    const disc = new Mesh(new CircleGeometry(1.22, 24), matPropDisc);
    disc.position.z = isPusher ? 0.02 : -0.02;
    prop.add(disc);
    exterior.add(prop);
  };

  // Central pusher propeller (`propeller_3` with `userData.pusher = true`)
  buildProp('propeller_3', 0, PUSHER_PROP_Y, PUSHER_PROP_Z, true);

  // =========================================================================
  // 3. TWIN TRACTOR ENGINE NACELLES & SLENDER VARNISHED-WOOD TWIN TAIL BOOMS
  // =========================================================================
  const sides: (-1 | 1)[] = [-1, 1];
  for (let i = 0; i < 2; i++) {
    const side = sides[i];
    const bx = side * BOOM_X;

    // Continuous lofted boom from front tractor engine bay (z = -1.90) to tailplane (z = 5.95)
    const boomStations: LoftStation[] = [
      station(-1.90, 0.30, ENGINE_Y - 0.32, ENGINE_Y + 0.32), // front radiator bulkhead
      station(-0.70, 0.34, ENGINE_Y - 0.35, ENGINE_Y + 0.35), // engine bay
      station(1.05, 0.31, ENGINE_Y - 0.32, ENGINE_Y + 0.32), // behind trailing edge
      station(3.40, 0.20, 0.28, 0.72), // mid-boom taper rising gently to tail
      station(TAIL_HINGE_Z, 0.11, TAIL_Y - 0.18, TAIL_Y + 0.08), // sternpost under tailplane
    ];
    const boomMesh = new Mesh(
      loft(boomStations, (seg, edge) => {
        if (seg === 0) return METAL; // brushed aluminium tractor engine cowling
        return undersideEdge(edge) ? WOOD_SHADE : WOOD_HULL;
      }),
      mat(0xffffff, { vertexColors: true }),
    );
    boomMesh.position.x = bx;
    exterior.add(boomMesh);

    // Tall flat slatted nose radiator + brass header cap at front of each boom engine
    add(exterior, new Mesh(new BoxGeometry(0.60, 0.64, 0.09), matMetal), bx, ENGINE_Y, -1.93);
    add(exterior, new Mesh(new BoxGeometry(0.50, 0.54, 0.02), mat(0x1b1c1d)), bx, ENGINE_Y, -1.972);
    for (let k = -3; k <= 3; k++) {
      add(exterior, new Mesh(new BoxGeometry(0.50, 0.022, 0.024), matSteel), bx, ENGINE_Y + k * 0.072, -1.98);
    }
    add(exterior, new Mesh(new CylinderGeometry(0.04, 0.046, 0.08, 8), matBrass), bx, ENGINE_Y + 0.36, -1.92);

    // Exposed 6-cylinder Isotta-Fraschini V.4B top cylinder bank + outboard swept exhaust pipe
    add(exterior, new Mesh(new BoxGeometry(0.20, 0.22, 1.38), matSteel), bx, ENGINE_Y + 0.42, -1.02);
    const exPipe = new Mesh(new CylinderGeometry(0.038, 0.044, 2.35, 6), matExhaust);
    exPipe.rotation.x = Math.PI / 2;
    add(exterior, exPipe, bx + side * 0.38, ENGINE_Y + 0.26, -0.35);

    const exhaust = named(new Object3D(), `exhaust_${i + 1}`);
    exhaust.position.set(bx + side * 0.38, ENGINE_Y + 0.26, 0.84);
    root.add(exhaust);

    // Boom tractor propeller (`propeller_1` port, `propeller_2` starboard)
    buildProp(`propeller_${i + 1}`, bx, ENGINE_Y + 0.02, TRACTOR_PROP_Z, false);

    // Heavy twin-boom engine bay interplane struts tying each boom directly to upper & lower wings
    for (const dx of [-0.28, 0.28]) {
      addStrut(exterior, new Vector3(bx + dx, LOWER_Y, WING_LE_Z + 0.48), new Vector3(bx + dx, UPPER_Y, WING_LE_Z + 0.48), 0.030, 0.052, matStrutWood);
      addStrut(exterior, new Vector3(bx + dx, LOWER_Y, WING_LE_Z + 1.56), new Vector3(bx + dx, UPPER_Y, WING_LE_Z + 1.56), 0.030, 0.052, matStrutWood);
    }

    // Diagonal boom-to-wing bracing struts & cross-wires behind the trailing edge
    addStrut(exterior, new Vector3(bx, 0.26, 2.15), new Vector3(bx, UPPER_Y - 0.04, WING_LE_Z + 1.56), 0.022, 0.034, matStrutWood);
    addStrut(exterior, new Vector3(bx, 0.20, 2.15), new Vector3(bx, LOWER_Y + 0.04, WING_LE_Z + 1.56), 0.022, 0.034, matStrutWood);
    // Lateral triangulation wires from mid-boom to adjacent wing bays
    addWire(exterior, new Vector3(bx, 0.50, 3.40), new Vector3(side * 5.65, UPPER_Y - 0.04, WING_LE_Z + 1.56), matWire);
    addWire(exterior, new Vector3(bx, 0.32, 3.40), new Vector3(side * 5.65, LOWER_Y + 0.04, WING_LE_Z + 1.56), matWire);
  }

  // Subtle cross-bracing tie wires between the two booms (aft of the pusher propeller disc)
  addWire(exterior, new Vector3(-BOOM_X, 0.56, 3.20), new Vector3(BOOM_X, 0.78, 5.20), matWire);
  addWire(exterior, new Vector3(BOOM_X, 0.56, 3.20), new Vector3(-BOOM_X, 0.78, 5.20), matWire);

  // =========================================================================
  // 4. WIDE 22.74 m THREE-BAY RECTANGULAR BIPLANE WINGS (CREAM LINEN + ITALIAN MARKINGS)
  // =========================================================================
  const aileronSpan = 3.32;
  const tipCapSpan = 0.18;
  const aileronStartX = HALF_SPAN - aileronSpan - tipCapSpan; // 7.87 m
  const aileronChordRatio = 0.28;
  const aileronHingeZ = WING_LE_Z + WING_CHORD * (1 - aileronChordRatio); // +0.715 m
  const cutoutHalfX = 0.92;

  // Helper: adds a cambered wing panel with cream upper surface + shaded cream underside skin
  const addCamberedWingPanel = (
    xCenter: number,
    span: number,
    y: number,
    cStart: number,
    cEnd: number,
    parent: Object3D = exterior,
  ) => {
    const geo = createAirfoilGeometry(span, WING_CHORD, WING_T, cStart, cEnd);
    const mesh = new Mesh(geo, matCream);
    mesh.position.set(xCenter, y, WING_LE_Z + cStart * WING_CHORD);
    parent.add(mesh);

    const underGeo = createConformedStripGeometry(
      -span / 2,
      span / 2,
      cStart,
      cEnd,
      WING_CHORD,
      WING_T,
      false,
      0.004,
    );
    const underMesh = new Mesh(underGeo, matCreamUnder);
    underMesh.position.set(xCenter, y, WING_LE_Z);
    parent.add(underMesh);
  };

  // --- Upper Wing (22.74 m span, center trailing-edge cutout for dorsal gun cage) ---
  addCamberedWingPanel(0, cutoutHalfX * 2, UPPER_Y, 0, 0.44);
  const uMidSpan = aileronStartX - cutoutHalfX; // 6.95 m per side
  for (const side of sides) {
    // Full-chord inner/mid panel
    addCamberedWingPanel(side * (cutoutHalfX + uMidSpan / 2), uMidSpan, UPPER_Y, 0, 1);
    // Forward wing section ahead of upper aileron + tip trailing cap
    const outerSpan = HALF_SPAN - aileronStartX;
    addCamberedWingPanel(side * (aileronStartX + outerSpan / 2), outerSpan, UPPER_Y, 0, 1 - aileronChordRatio);
    addCamberedWingPanel(side * (HALF_SPAN - tipCapSpan / 2), tipCapSpan, UPPER_Y, 1 - aileronChordRatio, 1);

    // Upper aileron (`aileron_L_1` / `aileron_R_1`) with matching underside tricolour bands
    const ailCenterX = side * (aileronStartX + aileronSpan / 2);
    const ail = named(new Group(), `aileron_${side < 0 ? 'L' : 'R'}_1`);
    ail.position.set(ailCenterX, UPPER_Y, aileronHingeZ);
    ail.add(new Mesh(createAirfoilGeometry(aileronSpan - 0.06, WING_CHORD, WING_T, 1 - aileronChordRatio, 1), matCream));
    const ailUnder = new Mesh(
      createConformedStripGeometry(-(aileronSpan - 0.06) / 2, (aileronSpan - 0.06) / 2, 1 - aileronChordRatio, 0.99, WING_CHORD, WING_T, false, 0.004),
      matCreamUnder,
    );
    ailUnder.position.z = WING_LE_Z - aileronHingeZ;
    ail.add(ailUnder);
    const uAilOuter = new Mesh(
      createConformedStripGeometry(side * 9.55 - ailCenterX, side * (aileronStartX + aileronSpan - 0.04) - ailCenterX, 1 - aileronChordRatio + 0.01, 0.98, WING_CHORD, WING_T, false, 0.007),
      side < 0 ? matItaRed : matItaGreen,
    );
    uAilOuter.position.z = WING_LE_Z - aileronHingeZ;
    ail.add(uAilOuter);
    const uAilWhite = new Mesh(
      createConformedStripGeometry(side * 8.15 - ailCenterX, side * 9.55 - ailCenterX, 1 - aileronChordRatio + 0.01, 0.98, WING_CHORD, WING_T, false, 0.007),
      matItaWhite,
    );
    uAilWhite.position.z = WING_LE_Z - aileronHingeZ;
    ail.add(uAilWhite);
    exterior.add(ail);

    // Crisp Italian green-white-red roundels on upper wingtips (conformed above upper airfoil)
    const r = createItalianWingRoundel(0.92, WING_CHORD, WING_T, WING_CHORD * 0.48, matItaGreen, matItaWhite, matItaRed);
    r.position.set(side * 9.35, UPPER_Y, WING_LE_Z + WING_CHORD * 0.48);
    exterior.add(r);

    // Full-chord Italian under-wing tricolour bands on upper wingtip underside
    // Port (-X): red outer + white inner; Starboard (+X): green outer + white inner
    const outerBand = new Mesh(
      createConformedStripGeometry(side * 9.55, side * (HALF_SPAN - 0.04), 0.02, 1 - aileronChordRatio, WING_CHORD, WING_T, false, 0.007),
      side < 0 ? matItaRed : matItaGreen,
    );
    outerBand.position.set(0, UPPER_Y, WING_LE_Z);
    exterior.add(outerBand);

    const whiteBand = new Mesh(
      createConformedStripGeometry(side * 8.15, side * 9.55, 0.02, 1 - aileronChordRatio, WING_CHORD, WING_T, false, 0.007),
      matItaWhite,
    );
    whiteBand.position.set(0, UPPER_Y, WING_LE_Z);
    exterior.add(whiteBand);
  }

  // --- Lower Wing (22.74 m equal-span rectangular three-bay wing) ---
  addCamberedWingPanel(0, aileronStartX * 2, LOWER_Y, 0, 1);
  for (const side of sides) {
    const outerSpan = HALF_SPAN - aileronStartX;
    addCamberedWingPanel(side * (aileronStartX + outerSpan / 2), outerSpan, LOWER_Y, 0, 1 - aileronChordRatio);
    addCamberedWingPanel(side * (HALF_SPAN - tipCapSpan / 2), tipCapSpan, LOWER_Y, 1 - aileronChordRatio, 1);

    // Lower aileron (`aileron_L_2` / `aileron_R_2`) with matching underside tricolour bands
    const ailCenterX = side * (aileronStartX + aileronSpan / 2);
    const ail = named(new Group(), `aileron_${side < 0 ? 'L' : 'R'}_2`);
    ail.position.set(ailCenterX, LOWER_Y, aileronHingeZ);
    ail.add(new Mesh(createAirfoilGeometry(aileronSpan - 0.06, WING_CHORD, WING_T, 1 - aileronChordRatio, 1), matCream));
    const ailUnder = new Mesh(
      createConformedStripGeometry(-(aileronSpan - 0.06) / 2, (aileronSpan - 0.06) / 2, 1 - aileronChordRatio, 0.99, WING_CHORD, WING_T, false, 0.004),
      matCreamUnder,
    );
    ailUnder.position.z = WING_LE_Z - aileronHingeZ;
    ail.add(ailUnder);
    const lAilOuter = new Mesh(
      createConformedStripGeometry(side * 9.35 - ailCenterX, side * (aileronStartX + aileronSpan - 0.04) - ailCenterX, 1 - aileronChordRatio + 0.01, 0.98, WING_CHORD, WING_T, false, 0.007),
      side < 0 ? matItaRed : matItaGreen,
    );
    lAilOuter.position.z = WING_LE_Z - aileronHingeZ;
    ail.add(lAilOuter);
    const lAilWhite = new Mesh(
      createConformedStripGeometry(side * 7.95 - ailCenterX, side * 9.35 - ailCenterX, 1 - aileronChordRatio + 0.01, 0.98, WING_CHORD, WING_T, false, 0.007),
      matItaWhite,
    );
    lAilWhite.position.z = WING_LE_Z - aileronHingeZ;
    ail.add(lAilWhite);
    exterior.add(ail);

    // Classic WW1 Italian full-chord under-wing green/white/red bands on lower wingtips
    const outerBand = new Mesh(
      createConformedStripGeometry(side * 9.35, side * (HALF_SPAN - 0.04), 0.02, 1 - aileronChordRatio, WING_CHORD, WING_T, false, 0.007),
      side < 0 ? matItaRed : matItaGreen,
    );
    outerBand.position.set(0, LOWER_Y, WING_LE_Z);
    exterior.add(outerBand);

    const whiteBand = new Mesh(
      createConformedStripGeometry(side * 7.95, side * 9.35, 0.02, 1 - aileronChordRatio, WING_CHORD, WING_T, false, 0.007),
      matItaWhite,
    );
    whiteBand.position.set(0, LOWER_Y, WING_LE_Z);
    exterior.add(whiteBand);
  }

  // =========================================================================
  // 5. THREE-BAY INTERPLANE STRUTS, CABANE STRUTS & X-BRACING FLYING WIRES
  // =========================================================================
  const frontSparZ = WING_LE_Z + 0.48;
  const rearSparZ = WING_LE_Z + 1.56;
  const strutBays = [0.64, BOOM_X, 5.65, 8.50, 10.95];

  for (const side of sides) {
    for (let b = 0; b < strutBays.length; b++) {
      const sx = side * strutBays[b];
      if (b === 0) {
        // Central nacelle cabane struts (front full height; rear angles to clear center cutout)
        addStrut(exterior, new Vector3(sx, 0.48, frontSparZ), new Vector3(sx, UPPER_Y, frontSparZ), 0.025, 0.044, matStrutWood);
        addStrut(exterior, new Vector3(sx, 0.48, rearSparZ - 0.58), new Vector3(side * 0.96, UPPER_Y, rearSparZ - 0.58), 0.024, 0.042, matStrutWood);
      } else if (b !== 1) {
        // Three outboard interplane strut pairs per wing (b = 2, 3, 4); b = 1 covered by boom struts
        addStrut(exterior, new Vector3(sx, LOWER_Y, frontSparZ), new Vector3(sx, UPPER_Y, frontSparZ), 0.026, 0.052, matStrutWood);
        addStrut(exterior, new Vector3(sx, LOWER_Y, rearSparZ), new Vector3(sx, UPPER_Y, rearSparZ), 0.026, 0.052, matStrutWood);
      }

      // Cross-bay flying & landing wires
      if (b > 0) {
        const prevX = side * strutBays[b - 1];
        const prevBotY = b === 1 ? 0.48 : LOWER_Y + 0.06;
        addWire(exterior, new Vector3(prevX, prevBotY, frontSparZ), new Vector3(sx, UPPER_Y - 0.04, frontSparZ), matWire);
        addWire(exterior, new Vector3(prevX, UPPER_Y - 0.04, frontSparZ), new Vector3(sx, LOWER_Y + 0.06, frontSparZ), matWire);
        if (b > 1) {
          addWire(exterior, new Vector3(prevX, prevBotY, rearSparZ), new Vector3(sx, UPPER_Y - 0.04, rearSparZ), matWire);
          addWire(exterior, new Vector3(prevX, UPPER_Y - 0.04, rearSparZ), new Vector3(sx, LOWER_Y + 0.06, rearSparZ), matWire);
        }
      }
    }
  }

  // =========================================================================
  // 6. WIDE HORIZONTAL TAILPLANE, ELEVATORS & ICONIC TRIPLE ITALIAN RUDDERS
  // =========================================================================
  const tailSpan = 6.90; // spans between booms (±2.75 m) with clean outboard tips (±3.45 m)
  const tailChord = TAIL_HINGE_Z - TAIL_LE_Z; // 1.07 m
  const hStab = new Mesh(createAirfoilGeometry(tailSpan, tailChord, 0.11, 0, 1), matCream);
  hStab.position.set(0, TAIL_Y, TAIL_LE_Z);
  exterior.add(hStab);
  const hStabUnder = new Mesh(
    createConformedStripGeometry(-tailSpan / 2, tailSpan / 2, 0.02, 0.98, tailChord, 0.11, false, 0.004),
    matCreamUnder,
  );
  hStabUnder.position.set(0, TAIL_Y, TAIL_LE_Z);
  exterior.add(hStabUnder);

  // Split full-span elevators (`elevator_L`, `elevator_R`; +X rotation moves TE DOWN)
  const elevDepth = 0.78;
  const elevHalfSpan = tailSpan / 2 - 0.12;
  for (const side of sides) {
    const elev = named(new Group(), `elevator_${side < 0 ? 'L' : 'R'}`);
    elev.position.set(side * (tailSpan / 4 + 0.02), TAIL_Y, TAIL_HINGE_Z);
    const eTop = new Mesh(new BoxGeometry(elevHalfSpan, 0.064, elevDepth), matCream);
    eTop.position.z = elevDepth / 2;
    const eBot = new Mesh(new BoxGeometry(elevHalfSpan, 0.004, elevDepth), matCreamUnder);
    eBot.position.set(0, -0.035, elevDepth / 2);
    elev.add(eTop, eBot);
    exterior.add(elev);
  }

  // Iconic TRIPLE VERTICAL FINS & RUDDERS (`rudder_1`, `rudder_2`, `rudder_3`) in Italian green-white-red
  const RUDDER_DEPTH = 1.14; // TE at 5.95 + 1.14 = 7.09 m -> total model length = 11.05 m
  const rudderOutline: [number, number][] = [
    [0, 0.02],
    [0.54, 0.02],
    [0.94, 0.14],
    [1.14, 0.48],
    [1.12, 0.92],
    [0.92, 1.24],
    [0.54, 1.34],
    [0.14, 1.32],
    [0, 1.22],
  ];
  const finOutline: [number, number][] = [
    [-TAIL_HINGE_Z, TAIL_Y + 0.02],
    [-5.12, TAIL_Y + 0.02],
    [-5.52, TAIL_Y + 0.46],
    [-TAIL_HINGE_Z, TAIL_Y + 0.86],
  ];
  const rudderXs = [-BOOM_X, 0, BOOM_X];
  const stripeEdges = [0, 1, 2, 3].map((k) => (k * RUDDER_DEPTH) / 3);
  const stripeMats = [matItaGreen, matItaWhite, matItaRed];

  for (let i = 0; i < 3; i++) {
    const rx = rudderXs[i];
    // Fixed cream-linen fin ahead of each rudder hinge
    const finMesh = new Mesh(sideSlab(finOutline, 0.056), matCream);
    finMesh.position.x = rx;
    exterior.add(finMesh);

    // Tall rounded vertical rudder striped green (hinge) / white (mid) / red (aft)
    const rudder = named(new Group(), `rudder_${i + 1}`);
    rudder.position.set(rx, TAIL_Y, TAIL_HINGE_Z);
    for (let s = 0; s < 3; s++) {
      const band = clipX(rudderOutline, stripeEdges[s], stripeEdges[s + 1]);
      if (band.length >= 3) {
        rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.052), stripeMats[s]));
      }
    }
    exterior.add(rudder);
  }

  // Horizontal tubular tie-bar strut & diagonal bracing between the triple vertical fins (ahead of hinge)
  exterior.add(bar(new Vector3(-BOOM_X, TAIL_Y + 0.78, TAIL_HINGE_Z - 0.08), new Vector3(BOOM_X, TAIL_Y + 0.78, TAIL_HINGE_Z - 0.08), 0.018, matSteel, 5));
  for (const s of sides) {
    addWire(exterior, new Vector3(s * BOOM_X, TAIL_Y + 0.76, TAIL_HINGE_Z - 0.08), new Vector3(0, TAIL_Y + 0.04, TAIL_HINGE_Z - 0.14), matWire);
    addWire(exterior, new Vector3(0, TAIL_Y + 0.76, TAIL_HINGE_Z - 0.08), new Vector3(s * BOOM_X, TAIL_Y + 0.04, TAIL_HINGE_Z - 0.14), matWire);
  }

  // =========================================================================
  // 7. HEAVY DUAL-WHEEL BOOM UNDERCARRIAGE + NOSE ANTI-CAPSIZE DOUBLE WHEEL + TWIN TAIL SKIDS
  // =========================================================================
  // Main wheels beneath each boom: wheelRadius = 0.44 m, axleY = -1.52 -> bottom y = -1.96 m
  // Matches spec.gear.mainWheel = [2.75, -1.96, -0.30] to 0.00 m!
  const AXLE_Y = -1.52;
  const AXLE_Z = -0.30;
  const WHEEL_R = 0.44;

  const buildWheel = (x: number, y: number, z: number, radius: number, width: number) => {
    const w = new Group();
    w.position.set(x, y, z);
    const tyre = new Mesh(new TorusGeometry(radius - width * 0.5, width * 0.5, 8, 16), matRubber);
    tyre.rotation.y = Math.PI / 2;
    w.add(tyre);
    const disc = new Mesh(new CylinderGeometry(radius - width * 0.42, radius - width * 0.42, width * 0.55, 14), matCream);
    disc.rotation.z = Math.PI / 2;
    w.add(disc);
    const hub = new Mesh(new CylinderGeometry(0.055, 0.055, width * 0.75, 8), matSteel);
    hub.rotation.z = Math.PI / 2;
    w.add(hub);
    exterior.add(w);
  };

  for (const side of sides) {
    const bx = side * BOOM_X;
    // Heavy steel axle between twin boom wheels
    const axle = new Mesh(new CylinderGeometry(0.040, 0.040, 0.96, 8), matSteel);
    axle.rotation.z = Math.PI / 2;
    add(exterior, axle, bx, AXLE_Y, AXLE_Z);

    // Quad V-struts from boom/lower wing down to the axle
    addStrut(exterior, new Vector3(bx - 0.28, LOWER_Y, -0.58), new Vector3(bx - 0.28, AXLE_Y, AXLE_Z), 0.032, 0.048, matSteel);
    addStrut(exterior, new Vector3(bx + 0.28, LOWER_Y, -0.58), new Vector3(bx + 0.28, AXLE_Y, AXLE_Z), 0.032, 0.048, matSteel);
    addStrut(exterior, new Vector3(bx - 0.28, LOWER_Y, 0.78), new Vector3(bx - 0.28, AXLE_Y, AXLE_Z), 0.028, 0.042, matSteel);
    addStrut(exterior, new Vector3(bx + 0.28, LOWER_Y, 0.78), new Vector3(bx + 0.28, AXLE_Y, AXLE_Z), 0.028, 0.042, matSteel);
    // Inboard diagonal brace strut to lower wing / nacelle
    addStrut(exterior, new Vector3(side * 1.15, LOWER_Y - 0.02, -0.35), new Vector3(bx - side * 0.34, AXLE_Y, AXLE_Z), 0.026, 0.036, matSteel);

    for (const wOff of [-0.34, 0.34]) {
      buildWheel(bx + wOff, AXLE_Y, AXLE_Z, WHEEL_R, 0.14);
    }

    // Twin laminated-wood tail skids beneath the aft end of both booms
    // Bottom contact tip at y = -0.78, z = 5.75 -> matches spec.gear.tail = [0, -0.78, 5.75]
    addStrut(exterior, new Vector3(bx, 0.68, 5.05), new Vector3(bx, -0.76, 5.75), 0.034, 0.046, matStrutWood);
    addStrut(exterior, new Vector3(bx, 0.70, 5.75), new Vector3(bx, -0.26, 5.52), 0.022, 0.026, matSteel);
    addStrut(exterior, new Vector3(bx, 0.60, 4.40), new Vector3(bx, -0.20, 5.45), 0.020, 0.024, matSteel);
  }

  // Iconic Caproni Nose Anti-Capsize Double Wheel under front of central nacelle
  // Axle at y = -1.36, z = -2.82, radius = 0.30 -> bottom at y = -1.66 (0.30 m above main wheel contact)
  const NOSE_AXLE_Y = -1.36;
  const NOSE_AXLE_Z = -2.82;
  const noseAxle = new Mesh(new CylinderGeometry(0.030, 0.030, 0.68, 8), matSteel);
  noseAxle.rotation.z = Math.PI / 2;
  add(exterior, noseAxle, 0, NOSE_AXLE_Y, NOSE_AXLE_Z);
  for (const s of sides) {
    addStrut(exterior, new Vector3(s * 0.32, -0.34, -3.12), new Vector3(s * 0.18, NOSE_AXLE_Y, NOSE_AXLE_Z), 0.024, 0.034, matSteel);
    addStrut(exterior, new Vector3(s * 0.40, -0.44, -2.02), new Vector3(s * 0.18, NOSE_AXLE_Y, NOSE_AXLE_Z), 0.024, 0.034, matSteel);
    buildWheel(s * 0.24, NOSE_AXLE_Y, NOSE_AXLE_Z, 0.30, 0.10);
  }

  // =========================================================================
  // 8. PILOT EYE POSITION, SIDE-BY-SIDE PILOT & CO-PILOT FIGURES
  // =========================================================================
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);
  root.add(eye);
  // Left-seat pilot (hidden in cockpit view) + right-seat co-pilot (visible in cockpit view!)
  exterior.add(buildPilot(EYE, 0x4a3824));
  exterior.add(buildPilot(new Vector3(0.26, EYE.y, EYE.z), 0x4a3824, { hideInCockpit: false }));

  // =========================================================================
  // 9. COCKPIT GROUP (SEPARATE FROM EXTERIOR)
  // =========================================================================
  add(cockpit, new Mesh(new BoxGeometry(1.06, 0.07, 1.38), matWoodHull), 0, -0.30, -1.75);
  add(cockpit, new Mesh(new BoxGeometry(0.05, 0.86, 1.38), matWoodHull), -0.52, 0.08, -1.75);
  add(cockpit, new Mesh(new BoxGeometry(0.05, 0.86, 1.38), matWoodHull), 0.52, 0.08, -1.75);
  add(cockpit, new Mesh(new BoxGeometry(1.06, 0.86, 0.05), matWoodHull), 0, 0.08, -2.42);
  add(cockpit, new Mesh(new BoxGeometry(1.06, 0.94, 0.05), matWoodHull), 0, 0.12, -1.08);

  // Italian tri-motor instrument panel
  const panelTex = createCaproniPanelTexture();
  const matPanel = new MeshStandardMaterial({
    color: panelTex ? 0xffffff : 0x5a391e,
    map: panelTex,
    roughness: 0.6,
    metalness: 0.12,
    flatShading: true,
  });
  add(cockpit, new Mesh(new BoxGeometry(0.96, 0.34, 0.035), matPanel), 0, 0.32, -2.26);

  // Dual control wheels, leather seats & brass-framed windscreens for pilot & co-pilot
  for (const px of [-0.26, 0.26]) {
    add(cockpit, new Mesh(new CylinderGeometry(0.020, 0.024, 0.60, 6), matSteel), px, 0.00, -1.96);
    add(cockpit, new Mesh(new TorusGeometry(0.15, 0.017, 6, 12), matStrutWood), px, 0.30, -1.92);
    add(cockpit, new Mesh(new BoxGeometry(0.40, 0.07, 0.38), matLeather), px, -0.18, -1.46);
    add(cockpit, new Mesh(new BoxGeometry(0.40, 0.48, 0.06), matLeather), px, 0.08, -1.25);

    add(cockpit, new Mesh(new BoxGeometry(0.38, 0.022, 0.022), matBrass), px, 0.72, -2.23);
    const ws = new Mesh(new PlaneGeometry(0.36, 0.22), matGlass);
    ws.rotation.x = -0.38;
    add(cockpit, ws, px, 0.62, -2.26);
  }
  // Central 3-engine throttle quadrant (left, centre, right Isotta-Fraschini levers)
  add(cockpit, new Mesh(new BoxGeometry(0.12, 0.20, 0.22), matSteel), 0, 0.08, -1.96);
  for (const lx of [-0.032, 0, 0.032]) {
    add(cockpit, new Mesh(new BoxGeometry(0.012, 0.14, 0.016), matBrass), lx, 0.22, -1.96);
  }

  // =========================================================================
  // 10. DAMAGE ZONES (ALL 3 ENGINES, 2 GUNNERS, PILOT, FUEL, STACKED WINGS, TAIL, FUSELAGE)
  // =========================================================================
  const hitMat = new MeshBasicMaterial({ visible: false });
  const addHitbox = (name: string, sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
    const box = named(new Mesh(new BoxGeometry(sx, sy, sz), hitMat), name);
    box.position.set(x, y, z);
    root.add(box);
  };

  addHitbox('hit_engine_1', 1.2, 1.1, 3.0, -BOOM_X, ENGINE_Y, -0.45);
  addHitbox('hit_engine_2', 1.2, 1.1, 3.0, BOOM_X, ENGINE_Y, -0.45);
  addHitbox('hit_engine_3', 1.1, 1.0, 2.0, 0, 0.34, 0.98);
  addHitbox('hit_gunner_1', 0.9, 0.9, 1.1, 0, 0.65, -2.80);
  addHitbox('hit_gunner_2', 0.95, 1.0, 1.1, 0, 1.52, CAGE_Z);
  addHitbox('hit_pilot', 1.2, 1.1, 1.4, 0, 0.36, -1.68);
  addHitbox('hit_fuel', 1.1, 1.0, 1.4, 0, 0.08, -0.35);
  {
    const wingHitL = stackedWingHit('hit_wing_L', 2, 10.4, 2.4, 2.4, hitMat, 0.7);
    wingHitL.position.set(-6.05, 0.60, 0.24);
    root.add(wingHitL);
  }
  {
    const wingHitR = stackedWingHit('hit_wing_R', 2, 10.4, 2.4, 2.4, hitMat, 0.7);
    wingHitR.position.set(6.05, 0.60, 0.24);
    root.add(wingHitR);
  }
  addHitbox('hit_tail', 7.1, 1.8, 2.4, 0, 1.35, 5.95);
  addHitbox('hit_fuselage', 1.3, 1.2, 5.3, 0, 0.14, -0.82);

  return root;
}
