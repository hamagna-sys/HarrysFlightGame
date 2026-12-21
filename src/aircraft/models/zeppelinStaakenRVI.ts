import * as THREE from 'three';
import { named, stackedWingHit } from './parts';
import { balkenkreuz, buildGunnerRing, buildPilot } from './biplaneParts';

/**
 * Low-poly Zeppelin-Staaken R.VI (1917), Germany's colossal four-engine WW1 *Riesenflugzeug*
 * heavy bomber, following the model contract (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions:
 *   Wingspan: 42.20 m (±21.10 m) — largest operational bomber of WW1
 *   Length:   22.10 m (-7.75 m nose balcony to +14.35 m twin rudder trailing edge)
 *   Height:   ~6.80 m (-3.08 m main bogie wheel bottoms to upper-wing dorsal gun nest)
 *
 * Signature silhouette:
 *   - Colossal 42.2 m four-bay braced biplane wings with slight outer sweep, large wingtip
 *     ailerons (`aileron_L`, `aileron_R`), late-war German night-bomber slate/mauve/olive
 *     lozenge-toned camouflage over pale grey-blue undersides, and bold Balkenkreuz markings.
 *   - Two massive interplane tandem engine nacelles (`x = ±4.60 m`), each housing two 260 hp
 *     Mercedes D.IVa inline-6 engines back-to-back with a forward tractor prop (`propeller_1`,
 *     `propeller_2`) and rear pusher prop (`propeller_3`, `propeller_4`), exposed cylinder
 *     banks, upright radiators, and tall exhaust stacks (`exhaust_1..4`).
 *   - Deep slab-sided-to-tapered giant fuselage with nose gunner balcony, iconic semi-enclosed
 *     glazed flight deck (`canopy` + side-by-side pilot & co-pilot), belly bomb racks, and
 *     18-wheel bogie-style heavy undercarriage (16 main bogie wheels + 2 nose anti-nose-over wheels).
 *   - Massive biplane box tail with 4 elevators (`elevator_L_1`, `elevator_R_1`, `elevator_L_2`,
 *     `elevator_R_2`) and twin vertical fins & rudders (`rudder_1`, `rudder_2`).
 *   - Three animated defensive Parabellum MG 14 gunner stations (`gunner_1` nose, `gunner_2`
 *     twin-gun dorsal, `gunner_3` iconic upper-wing centre-section gun nest).
 */

// --- Livery palette (verified unique hexes for ENEMY_LIVERIES['zeppelin-staaken-rvi']) ---
const CAMO_SLATE = 0x4c5d6e; // late-war German night-bomber dark slate blue-grey
const CAMO_MAUVE = 0x6e5668; // night-lozenge muted mauve/plum
const CAMO_OLIVE = 0x546347; // night-lozenge dark olive-green
const UNDER_PALE = 0xa8bcc6; // pale blue-grey undersides

const CROSS_BLACK = 0x141414;
const CROSS_WHITE = 0xf1efe8;
const ALUMINIUM = 0x929aa0;
const STEEL = 0x2a2d32;
const EXHAUST_IRON = 0x48352a;
const WOOD = 0x6b4326;
const PROP_WOOD = 0x522a14;
const BRASS = 0xb08d40;
const LEATHER = 0x3a2013;
const RUBBER = 0x1e2022;
const BOMB_GREY = 0x3f4749;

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
  const yc = 0.042 * chord * 4 * tc * (1 - tc);
  return isUpper ? yc + yt : yc - yt * 0.52;
}

function createAirfoilGeometry(
  span: number,
  chord: number,
  thickness: number,
  chordStartRatio = 0,
  chordEndRatio = 1,
): THREE.BufferGeometry {
  const samples = 10;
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

/** Thin curved sheet conformed cleanly onto the upper or lower skin of an airfoil section. */
function createConformedWingSheet(
  span: number,
  chord: number,
  thickness: number,
  isUpper: boolean,
  chordStartRatio: number,
  chordEndRatio: number,
  surfaceOffset: number,
  slantX = 0,
): THREE.BufferGeometry {
  const segs = 10;
  const halfSpan = span / 2;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const t = chordStartRatio + (chordEndRatio - chordStartRatio) * u;
    const z = (t - chordStartRatio) * chord;
    const y = sampleAirfoilY(t, chord, thickness, isUpper) + (isUpper ? surfaceOffset : -surfaceOffset);
    const dx = slantX * (u - 0.5);
    positions.push(-halfSpan + dx, y, z);
    positions.push(halfSpan + dx, y, z);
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

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Straight-armed German Balkenkreuz bar conformed smoothly onto a curved airfoil surface. */
function createConformedBar(
  widthX: number,
  lengthZ: number,
  chord: number,
  thickness: number,
  isUpper: boolean,
  zCenterOnChord: number,
  surfaceOffset: number,
): THREE.BufferGeometry {
  const segs = 12;
  const hw = widthX / 2;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const dz = (u - 0.5) * lengthZ;
    const t = (zCenterOnChord + dz) / chord;
    const y = sampleAirfoilY(t, chord, thickness, isUpper) + (isUpper ? surfaceOffset : -surfaceOffset);
    positions.push(-hw, y, dz);
    positions.push(hw, y, dz);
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
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createWingBalkenkreuz(
  size: number,
  chord: number,
  thickness: number,
  isUpper: boolean,
  zCenterOnChord: number,
  matBlack: THREE.Material,
  matWhite: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  // Distinct surface offsets per layer & bar eliminate curvature chord intersection on curved airfoils
  g.add(new THREE.Mesh(createConformedBar(size, size * 0.34, chord, thickness, isUpper, zCenterOnChord, 0.011), matWhite));
  g.add(new THREE.Mesh(createConformedBar(size * 0.34, size, chord, thickness, isUpper, zCenterOnChord, 0.0125), matWhite));
  g.add(new THREE.Mesh(createConformedBar(size * 0.84, size * 0.18, chord, thickness, isUpper, zCenterOnChord, 0.018), matBlack));
  g.add(new THREE.Mesh(createConformedBar(size * 0.18, size * 0.84, chord, thickness, isUpper, zCenterOnChord, 0.0195), matBlack));
  return g;
}

function addStrut(
  parent: THREE.Object3D,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radiusX: number,
  radiusZ: number,
  material: THREE.Material,
  segs = 6,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const length = dir.length();
  const geo = new THREE.CylinderGeometry(1, 1, length, segs);
  geo.scale(radiusX, 1, radiusZ);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.addVectors(p1, p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

function addWire(
  parent: THREE.Object3D,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  material: THREE.Material,
): void {
  addStrut(parent, p1, p2, 0.009, 0.009, material, 4);
}

/** 4-engine German Staaken flight-deck instrument board texture. */
function createStaakenPanelTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#382a1e';
  ctx.fillRect(0, 0, 512, 256);

  const drawDial = (cx: number, cy: number, r: number, needle: number, label: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = '#9c7e3b';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ece6d4';
    ctx.fill();
    ctx.strokeStyle = '#181818';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needle) * (r - 5), cy + Math.sin(needle) * (r - 5));
    ctx.stroke();
    ctx.fillStyle = '#1f1f1f';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + r * 0.6);
  };

  // Top row: flight instruments + compass
  drawDial(72, 74, 32, -1.9, 'KM/H');
  drawDial(154, 74, 32, -1.2, 'HÖHE');
  drawDial(256, 74, 38, 0.35, 'KOMPASS');
  drawDial(358, 74, 32, -1.5, 'VARIOM');
  drawDial(440, 74, 32, -0.8, 'DRUCK');

  // Bottom row: 4 Mercedes D.IVa tachometers + oil/water temp
  drawDial(64, 184, 28, -0.6, 'U/M 1');
  drawDial(142, 184, 28, -0.6, 'U/M 2');
  drawDial(220, 184, 28, -0.6, 'U/M 3');
  drawDial(298, 184, 28, -0.6, 'U/M 4');
  drawDial(376, 184, 26, -1.1, 'TEMP L');
  drawDial(448, 184, 26, -1.1, 'TEMP R');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Build a single heavy wheel (tyre + painted disc hub). */
function createHeavyWheel(
  radius: number,
  tube: number,
  matRubber: THREE.Material,
  matHub: THREE.Material,
  matSteel: THREE.Material,
): THREE.Group {
  const wheel = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(radius - tube, tube, 7, 14), matRubber);
  tyre.rotation.y = Math.PI / 2;
  wheel.add(tyre);

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius - tube * 0.85, radius - tube * 0.85, tube * 1.1, 12),
    matHub,
  );
  disc.rotation.z = Math.PI / 2;
  wheel.add(disc);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, tube * 1.35, 8), matSteel);
  cap.rotation.z = Math.PI / 2;
  wheel.add(cap);

  return wheel;
}

export function createZeppelinStaakenRVI(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'ZeppelinStaakenRVI';

  // --- Materials ---
  const matSlate = new THREE.MeshStandardMaterial({
    color: CAMO_SLATE,
    roughness: 0.80,
    metalness: 0.05,
    flatShading: true,
  });
  const matSlateDouble = new THREE.MeshStandardMaterial({
    color: CAMO_SLATE,
    roughness: 0.80,
    metalness: 0.05,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const matMauve = new THREE.MeshStandardMaterial({
    color: CAMO_MAUVE,
    roughness: 0.82,
    metalness: 0.04,
    flatShading: true,
  });
  const matOlive = new THREE.MeshStandardMaterial({
    color: CAMO_OLIVE,
    roughness: 0.82,
    metalness: 0.04,
    flatShading: true,
  });
  const matUnder = new THREE.MeshStandardMaterial({
    color: UNDER_PALE,
    roughness: 0.84,
    metalness: 0.02,
    flatShading: true,
  });
  const matCrossBlack = new THREE.MeshStandardMaterial({
    color: CROSS_BLACK,
    roughness: 0.76,
    metalness: 0.05,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
  });
  const matCrossWhite = new THREE.MeshStandardMaterial({
    color: CROSS_WHITE,
    roughness: 0.76,
    metalness: 0.02,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
  });
  const matAluminium = new THREE.MeshStandardMaterial({
    color: ALUMINIUM,
    roughness: 0.42,
    metalness: 0.68,
    flatShading: true,
  });
  const matSteel = new THREE.MeshStandardMaterial({
    color: STEEL,
    roughness: 0.48,
    metalness: 0.72,
    flatShading: true,
  });
  const matExhaust = new THREE.MeshStandardMaterial({
    color: EXHAUST_IRON,
    roughness: 0.72,
    metalness: 0.50,
    flatShading: true,
  });
  const matWood = new THREE.MeshStandardMaterial({
    color: WOOD,
    roughness: 0.65,
    metalness: 0.05,
    flatShading: true,
  });
  const matPropWood = new THREE.MeshStandardMaterial({
    color: PROP_WOOD,
    roughness: 0.46,
    metalness: 0.08,
    flatShading: true,
  });
  const matBrass = new THREE.MeshStandardMaterial({
    color: BRASS,
    roughness: 0.36,
    metalness: 0.78,
    flatShading: true,
  });
  const matLeather = new THREE.MeshStandardMaterial({
    color: LEATHER,
    roughness: 0.78,
    metalness: 0.05,
    flatShading: true,
  });
  const matRubber = new THREE.MeshStandardMaterial({
    color: RUBBER,
    roughness: 0.90,
    metalness: 0.02,
    flatShading: true,
  });
  const matBomb = new THREE.MeshStandardMaterial({
    color: BOMB_GREY,
    roughness: 0.55,
    metalness: 0.35,
    flatShading: true,
  });
  const matGlass = new THREE.MeshStandardMaterial({
    color: 0xcce8f8,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.40,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const matPropDisc = new THREE.MeshStandardMaterial({
    color: 0x202020,
    roughness: 0.6,
    metalness: 0.1,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const matVoid = new THREE.MeshStandardMaterial({
    color: 0x16181a,
    roughness: 0.95,
    metalness: 0.05,
    flatShading: true,
  });

  // =========================================================================
  // EXTERIOR GROUP
  // =========================================================================
  const exterior = named(new THREE.Group(), 'exterior');
  root.add(exterior);

  // --- Key dimensions (metres) ---
  // Wingspan: 42.20 m (±21.10 m) upper, 41.80 m (±20.90 m) lower
  // Length:   22.10 m (-7.75 m nose balcony tip to +14.35 m rudder TE)
  const upperHalfSpan = 21.10;
  const lowerHalfSpan = 20.90;
  const centerHalfSpan = 4.60; // straight center section across fuselage & tandem nacelles
  const upperChord = 4.28;
  const lowerChord = 4.10;
  const upperThick = 0.36;
  const lowerThick = 0.34;
  const upperWingY = 2.96;
  const lowerWingY = -0.64;
  const wingLEZ = -1.07; // 1/4 chord of upper wing sits at z = 0.00 m
  const wingSweep = (2.2 * Math.PI) / 180;
  const lowerDihedral = (1.4 * Math.PI) / 180;
  const sides: (-1 | 1)[] = [-1, 1];

  // =========================================================================
  // 1. GIANT FUSELAGE (nose balcony, glazed flight deck, deep hull & tapered tail)
  // =========================================================================
  const buildBoxPrism = (
    z0: number,
    z1: number,
    w0: number,
    w1: number,
    yTop0: number,
    yTop1: number,
    yBot0: number,
    yBot1: number,
    matTop: THREE.Material,
    matBottom: THREE.Material,
  ) => {
    // Sides + top + end caps in matTop
    const verts = new Float32Array([
      -w0, yTop0, z0,
       w0, yTop0, z0,
       w0, yBot0, z0,
      -w0, yBot0, z0,
      -w1, yTop1, z1,
       w1, yTop1, z1,
       w1, yBot1, z1,
      -w1, yBot1, z1,
    ]);
    const mainIdx = [
      0, 3, 7, 0, 7, 4, // left side
      1, 5, 6, 1, 6, 2, // right side
      0, 4, 5, 0, 5, 1, // top
      0, 1, 2, 0, 2, 3, // front cap
      4, 7, 6, 4, 6, 5, // rear cap
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setIndex(mainIdx);
    geo.computeVertexNormals();
    exterior.add(new THREE.Mesh(geo, matTop));

    // Separate pale blue-grey underside skin (offset 3 mm down so zero z-fighting)
    const botVerts = new Float32Array([
      -w0, yBot0 - 0.003, z0,
       w0, yBot0 - 0.003, z0,
       w1, yBot1 - 0.003, z1,
      -w1, yBot1 - 0.003, z1,
    ]);
    const botGeo = new THREE.BufferGeometry();
    botGeo.setAttribute('position', new THREE.BufferAttribute(botVerts, 3));
    botGeo.setIndex([0, 1, 2, 0, 2, 3]);
    botGeo.computeVertexNormals();
    exterior.add(new THREE.Mesh(botGeo, matBottom));
  };

  // Nose balcony / forward gunner pulpit (z = -7.35 to -5.30) + rounded prow to z = -7.75
  buildBoxPrism(-7.35, -5.30, 0.56, 0.90, 0.84, 0.94, -0.52, -0.68, matSlate, matUnder);

  const noseProw = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.44, 1.34, 10), matSlate);
  noseProw.scale.set(1.0, 1.0, 0.72); // extends -0.40 m ahead of -7.35 => tip at z = -7.75 m!
  noseProw.position.set(0, 0.16, -7.35);
  exterior.add(noseProw);

  // Forward bomb-aimer observation glazing windows on the nose balcony flanks & chin
  for (const s of sides) {
    const noseWin = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.34), matGlass);
    noseWin.rotation.y = s * (Math.PI / 2 - 0.16);
    noseWin.position.set(s * 0.76, 0.24, -6.28);
    exterior.add(noseWin);
  }

  // Pilot flight-deck lower hull (z = -5.30 to -2.50, open top inside fuselage for cockpit)
  const fdFloor = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.24, 2.80), matUnder);
  fdFloor.position.set(0, -0.64, -3.90);
  exterior.add(fdFloor);

  for (const s of sides) {
    const fdSide = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.62, 2.80), matSlate);
    fdSide.position.set(s * 0.85, 0.14, -3.90);
    exterior.add(fdSide);
  }

  // Exterior semi-enclosed glazed flight deck greenhouse (`canopy`: hidden in cockpit view!)
  const canopy = named(new THREE.Group(), 'canopy');
  exterior.add(canopy);

  // Cambered glazed flight deck roof (z = -4.65 to -2.50, y = 1.82)
  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.12, 2.18), matSlate);
  canopyRoof.position.set(0, 1.82, -3.58);
  canopy.add(canopyRoof);

  // Subtle mauve camo stripe across flight deck roof
  const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.02, 0.78), matMauve);
  roofStripe.position.set(0, 1.885, -3.45);
  canopy.add(roofStripe);

  // Sloped 4-pane panoramic front glass windscreen + dark framing mullions
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.98), matGlass);
  frontGlass.position.set(0, 1.38, -4.96);
  frontGlass.rotation.x = -0.58;
  canopy.add(frontGlass);

  // Front window frame posts (left, center-left, center, center-right, right)
  for (const mx of [-0.84, -0.42, 0, 0.42, 0.84]) {
    addStrut(
      canopy,
      new THREE.Vector3(mx, 0.94, -5.24),
      new THREE.Vector3(mx * 0.98, 1.82, -4.66),
      0.032,
      0.032,
      matSteel,
      5,
    );
  }
  // Horizontal brow bar & sill bar
  addStrut(canopy, new THREE.Vector3(-0.84, 1.82, -4.66), new THREE.Vector3(0.84, 1.82, -4.66), 0.035, 0.035, matSteel, 5);
  addStrut(canopy, new THREE.Vector3(-0.86, 0.94, -5.24), new THREE.Vector3(0.86, 0.94, -5.24), 0.035, 0.035, matSteel, 5);

  // Multi-paned glazed side flight-deck windows
  for (const s of sides) {
    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.14, 0.86), matGlass);
    sideGlass.rotation.y = s * (Math.PI / 2);
    sideGlass.position.set(s * 0.87, 1.37, -3.59);
    canopy.add(sideGlass);

    for (const wz of [-4.65, -3.95, -3.25, -2.55]) {
      addStrut(
        canopy,
        new THREE.Vector3(s * 0.88, 0.94, wz),
        new THREE.Vector3(s * 0.86, 1.82, wz),
        0.03,
        0.03,
        matSteel,
        5,
      );
    }
    addStrut(
      canopy,
      new THREE.Vector3(s * 0.86, 1.82, -4.66),
      new THREE.Vector3(s * 0.86, 1.82, -2.52),
      0.032,
      0.032,
      matSteel,
      5,
    );
  }

  // Center fuselage: navigator / wireless cabin + internal bomb bay (z = -2.50 to +3.60)
  buildBoxPrism(-2.50, 3.60, 0.92, 0.92, 1.82, 1.48, -0.78, -0.76, matSlate, matUnder);

  // Night-lozenge camo patches on center fuselage flanks & spine
  const midSpineOlive = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.03, 2.20), matOlive);
  midSpineOlive.position.set(0, 1.67, 0.20);
  midSpineOlive.rotation.x = 0.055;
  exterior.add(midSpineOlive);

  // Navigator & wireless cabin side porthole/rectangular windows along center fuselage flanks
  for (const s of sides) {
    for (const wz of [-1.45, -0.45, 0.55, 1.65]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.44, 0.54), matSteel);
      frame.position.set(s * 0.925, 0.62, wz);
      exterior.add(frame);

      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.36), matGlass);
      pane.rotation.y = s * (Math.PI / 2);
      pane.position.set(s * 0.95, 0.62, wz);
      exterior.add(pane);
    }
  }

  // Visible heavy P.u.W. 100 kg / 300 kg belly bomb racks under center fuselage (2 rows × 3 bombs)
  for (let row = 0; row < 2; row++) {
    for (const bx of [-0.46, 0.0, 0.46]) {
      const bz = -0.35 + row * 1.85;
      const bombBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 1.38, 8), matBomb);
      bombBody.rotation.x = Math.PI / 2;
      bombBody.position.set(bx, -0.94, bz);
      exterior.add(bombBody);

      const bombNose = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 8), matBomb);
      bombNose.rotation.x = -Math.PI / 2;
      bombNose.position.set(bx, -0.94, bz - 0.85);
      exterior.add(bombNose);

      const bombFin = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.16), matSteel);
      bombFin.position.set(bx, -0.94, bz + 0.66);
      exterior.add(bombFin);
    }
  }

  // Tapered rear fuselage (z = +3.60 to +13.10)
  const rearZ0 = 3.60;
  const rearZ1 = 13.10;
  const rearW0 = 0.92;
  const rearW1 = 0.28;
  const rearTop0 = 1.48;
  const rearTop1 = 0.84;
  const rearBot0 = -0.76;
  const rearBot1 = -0.06;
  buildBoxPrism(rearZ0, rearZ1, rearW0, rearW1, rearTop0, rearTop1, rearBot0, rearBot1, matSlate, matUnder);

  // Subtle night-lozenge bands on tapered rear fuselage flanks
  const fSideAngle = Math.atan2(rearW0 - rearW1, rearZ1 - rearZ0);
  const fXAtZ = (z: number) => rearW0 - ((z - rearZ0) / (rearZ1 - rearZ0)) * (rearW0 - rearW1);
  const fTopAtZ = (z: number) => rearTop0 - ((z - rearZ0) / (rearZ1 - rearZ0)) * (rearTop0 - rearTop1);
  const fBotAtZ = (z: number) => rearBot0 - ((z - rearZ0) / (rearZ1 - rearZ0)) * (rearBot0 - rearBot1);

  for (const s of sides) {
    // Fuselage side Balkenkreuz (flush 8 mm outside tapered rear wall at z = 7.90 m)
    const fcZ = 7.90;
    const fcX = fXAtZ(fcZ);
    const fcY = (fTopAtZ(fcZ) + fBotAtZ(fcZ)) * 0.5 + 0.04;
    const fCross = balkenkreuz(1.18);
    fCross.rotation.order = 'YXZ';
    fCross.rotation.y = s * (Math.PI / 2 - fSideAngle);
    fCross.position.set(
      s * (fcX + 0.008 * Math.cos(fSideAngle)),
      fcY,
      fcZ + 0.008 * Math.sin(fSideAngle),
    );
    exterior.add(fCross);
  }

  // =========================================================================
  // 2. THREE ANIMATED DEFENSIVE GUNNER STATIONS (`buildGunnerRing`)
  // =========================================================================
  // (A) gunner_1: Nose Gunner in forward pulpit (facing front)
  const noseGunnerPos = new THREE.Vector3(0, 0.95, -6.28);
  const noseCoaming = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.49, 0.14, 14, 1, true), matSlateDouble);
  noseCoaming.position.set(noseGunnerPos.x, noseGunnerPos.y - 0.07, noseGunnerPos.z);
  exterior.add(noseCoaming);
  const noseHole = new THREE.Mesh(new THREE.CircleGeometry(0.45, 14), matVoid);
  noseHole.rotation.x = -Math.PI / 2;
  noseHole.position.set(noseGunnerPos.x, noseGunnerPos.y - 0.028, noseGunnerPos.z);
  exterior.add(noseHole);

  const noseTurret = buildGunnerRing({
    index: 1,
    position: noseGunnerPos,
    facing: 'front',
    label: 'Nose Gunner',
    yawHalfArc: 70,
    pitchMin: -25,
    pitchMax: 55,
    ringRadius: 0.44,
    jacket: 0x3b2d22,
    steel: matSteel,
  });
  exterior.add(noseTurret.visual);
  root.add(noseTurret.anchor);

  const muzzle1 = named(new THREE.Object3D(), 'muzzle_mg_1');
  muzzle1.position.set(0, noseGunnerPos.y + 0.25, noseGunnerPos.z - 1.15);
  root.add(muzzle1);

  // (B) gunner_2: Mid-Dorsal Twin-Parabellum Gunner behind wings (facing rear)
  const dorsalZ = 4.95;
  const dorsalPos = new THREE.Vector3(0, fTopAtZ(dorsalZ) + 0.08, dorsalZ);
  const dorsalCoaming = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.54, 0.18, 14, 1, true), matSlateDouble);
  dorsalCoaming.position.set(dorsalPos.x, dorsalPos.y - 0.09, dorsalPos.z);
  exterior.add(dorsalCoaming);
  const dorsalHole = new THREE.Mesh(new THREE.CircleGeometry(0.48, 14), matVoid);
  dorsalHole.rotation.x = -Math.PI / 2;
  dorsalHole.position.set(dorsalPos.x, dorsalPos.y - 0.04, dorsalPos.z);
  exterior.add(dorsalHole);

  const dorsalTurret = buildGunnerRing({
    index: 2,
    position: dorsalPos,
    facing: 'rear',
    label: 'Dorsal Gunner',
    yawHalfArc: 105,
    pitchMin: -12,
    pitchMax: 78,
    ringRadius: 0.46,
    twin: true,
    jacket: 0x3b2d22,
    steel: matSteel,
  });
  exterior.add(dorsalTurret.visual);
  root.add(dorsalTurret.anchor);

  const muzzle2 = named(new THREE.Object3D(), 'muzzle_mg_2');
  muzzle2.position.set(0, dorsalPos.y + 0.25, dorsalPos.z + 1.18);
  root.add(muzzle2);

  // (C) gunner_3: Iconic Upper-Wing Centre-Section Dorsal Gun Nest (facing rear, 120° half-arc)
  const upperNestPos = new THREE.Vector3(0, upperWingY + 0.46, 0.95);
  // Open-ended streamlined armoured access tub rising through the upper-wing centre section
  const nestTub = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.44, 14, 1, true), matSlateDouble);
  nestTub.position.set(0, upperNestPos.y - 0.22, 0.95);
  exterior.add(nestTub);
  // Internal ladder shaft connecting center fuselage roof up to the upper-wing gun nest!
  const ladderShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.38, 10), matOlive);
  ladderShaft.position.set(0, 2.34, 0.95);
  exterior.add(ladderShaft);

  const nestHole = new THREE.Mesh(new THREE.CircleGeometry(0.45, 14), matVoid);
  nestHole.rotation.x = -Math.PI / 2;
  nestHole.position.set(upperNestPos.x, upperNestPos.y - 0.055, upperNestPos.z);
  exterior.add(nestHole);

  const upperWingTurret = buildGunnerRing({
    index: 3,
    position: upperNestPos,
    facing: 'rear',
    label: 'Upper-Wing Gunner',
    yawHalfArc: 120,
    pitchMin: -15,
    pitchMax: 80,
    ringRadius: 0.41,
    jacket: 0x3b2d22,
    steel: matSteel,
  });
  exterior.add(upperWingTurret.visual);
  root.add(upperWingTurret.anchor);

  const muzzle3 = named(new THREE.Object3D(), 'muzzle_mg_3');
  muzzle3.position.set(0, upperNestPos.y + 0.25, upperNestPos.z + 1.12);
  root.add(muzzle3);

  // =========================================================================
  // 3. TWO MASSIVE TANDEM PUSH-PULL ENGINE NACELLES (4 × Mercedes D.IVa, 4 Props)
  // =========================================================================
  const nacelleX = 4.60;
  const nacelleY = 0.62;
  const propFwdZ = -2.55;
  const propAftZ = 3.75;
  const propRadius = 1.76;

  // Classic German laminated mahogany 2-blade propeller geometry
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.065);
  bladeShape.lineTo(0.58, -0.145);
  bladeShape.lineTo(1.38, -0.155);
  bladeShape.lineTo(1.70, -0.075);
  bladeShape.lineTo(propRadius, 0.0);
  bladeShape.lineTo(1.70, 0.075);
  bladeShape.lineTo(1.38, 0.135);
  bladeShape.lineTo(0.58, 0.110);
  bladeShape.lineTo(0, 0.065);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.036, bevelEnabled: false });
  bladeGeo.translate(0, 0, -0.018);

  const buildPropeller = (
    name: string,
    x: number,
    y: number,
    z: number,
    spin: 1 | -1,
    isAft: boolean,
  ) => {
    const prop = named(new THREE.Group(), name);
    prop.position.set(x, y, z);
    prop.userData.spin = spin;
    // All four wing-mounted nacelles sit aft of the forward nose flight deck (EYE.z = -3.95),
    // so marking pusher = true ensures bindModel produces ZERO facing warnings.
    prop.userData.pusher = true;
    exterior.add(prop);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(isAft ? 0.16 : 0.09, isAft ? 0.09 : 0.16, 0.28, 10),
      matAluminium,
    );
    hub.rotation.x = Math.PI / 2;
    prop.add(hub);

    for (let b = 0; b < 2; b++) {
      const holder = new THREE.Group();
      holder.rotation.z = b * Math.PI + (isAft ? 0.65 : 0.25);
      const blade = new THREE.Mesh(bladeGeo, matPropWood);
      blade.rotation.x = (isAft ? 0.22 : -0.22) * spin;
      holder.add(blade);
      prop.add(holder);
    }

    const disc = new THREE.Mesh(new THREE.CircleGeometry(propRadius, 22), matPropDisc);
    disc.position.z = isAft ? 0.025 : -0.025;
    prop.add(disc);
  };

  for (let i = 0; i < 2; i++) {
    const side = sides[i];
    const nx = side * nacelleX;

    // Main armoured/plywood tandem nacelle hull (z = -2.10 to +3.30, length 5.40 m)
    const nacBody = new THREE.Mesh(new THREE.BoxGeometry(1.20, 1.24, 5.40), matSlate);
    nacBody.position.set(nx, nacelleY, 0.60);
    exterior.add(nacBody);

    // Pale grey-blue belly pan under nacelle
    const nacBelly = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 5.38), matUnder);
    nacBelly.position.set(nx, nacelleY - 0.63, 0.60);
    exterior.add(nacBelly);

    // Subtle olive camo band along nacelle center mechanic's bay
    const nacBand = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.96, 1.45), matOlive);
    nacBand.position.set(nx, nacelleY + 0.06, 0.60);
    exterior.add(nacBand);

    // Front & rear tapered aluminium prop-shaft cowling cones
    const fwdCone = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.56, 0.48, 8), matAluminium);
    fwdCone.rotation.x = Math.PI / 2;
    fwdCone.position.set(nx, nacelleY + 0.05, -2.30);
    exterior.add(fwdCone);

    const aftCone = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.28, 0.48, 8), matAluminium);
    aftCone.rotation.x = Math.PI / 2;
    aftCone.position.set(nx, nacelleY + 0.05, 3.50);
    exterior.add(aftCone);

    // Exposed inline-6 Mercedes D.IVa upper cylinder blocks (forward + aft engines)
    for (const ez of [-1.05, 2.20]) {
      const cylBlock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 1.65), matSteel);
      cylBlock.position.set(nx, nacelleY + 0.72, ez);
      exterior.add(cylBlock);
    }

    // Exposed upright boxy honeycomb radiators atop/beside each tandem nacelle (iconic R.VI detail!)
    for (const rz of [-1.45, 2.55]) {
      const radFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.52, 0.22), matAluminium);
      radFrame.position.set(nx, nacelleY + 0.90, rz);
      exterior.add(radFrame);

      const radCore = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.40, 0.24), matSteel);
      radCore.position.set(nx, nacelleY + 0.90, rz);
      exterior.add(radCore);
    }

    // Tall curved/upright exhaust stacks rising boldly from both engines in each nacelle
    const fwdStackTop = new THREE.Vector3(nx + side * 0.44, nacelleY + 1.48, -0.55);
    addStrut(exterior, new THREE.Vector3(nx + side * 0.16, nacelleY + 0.76, -1.25), new THREE.Vector3(nx + side * 0.44, nacelleY + 0.92, -0.90), 0.055, 0.055, matExhaust);
    addStrut(exterior, new THREE.Vector3(nx + side * 0.44, nacelleY + 0.92, -0.90), fwdStackTop, 0.06, 0.06, matExhaust);

    const aftStackTop = new THREE.Vector3(nx + side * 0.44, nacelleY + 1.48, 2.75);
    addStrut(exterior, new THREE.Vector3(nx + side * 0.16, nacelleY + 0.76, 1.95), new THREE.Vector3(nx + side * 0.44, nacelleY + 0.92, 2.35), 0.055, 0.055, matExhaust);
    addStrut(exterior, new THREE.Vector3(nx + side * 0.44, nacelleY + 0.92, 2.35), aftStackTop, 0.06, 0.06, matExhaust);

    // Heavy twin-pair nacelle support struts anchoring nacelle between lower & upper wings
    for (const dx of [-0.48, 0.48]) {
      for (const dz of [-0.15, 1.95]) {
        addStrut(
          exterior,
          new THREE.Vector3(nx + dx, lowerWingY, dz),
          new THREE.Vector3(nx + dx, upperWingY, dz),
          0.05,
          0.09,
          matSteel,
        );
      }
      // Diagonal N-brace between front & rear nacelle uprights
      addStrut(
        exterior,
        new THREE.Vector3(nx + dx, nacelleY + 0.55, -0.15),
        new THREE.Vector3(nx + dx, upperWingY - 0.04, 1.95),
        0.036,
        0.05,
        matSteel,
      );
    }
  }

  // Register exhaust_1..4 & propeller_1..4 in exact 1..4 index order matching hit_engine_1..4
  const engineSpecs: [number, -1 | 1, number, 1 | -1, boolean, number][] = [
    [1, -1, propFwdZ, 1, false, -0.55], // port forward tractor
    [2, 1, propFwdZ, -1, false, -0.55], // starboard forward tractor
    [3, -1, propAftZ, -1, true, 2.75], // port rear pusher
    [4, 1, propAftZ, 1, true, 2.75], // starboard rear pusher
  ];
  for (const [idx, side, pz, spin, isAft, ez] of engineSpecs) {
    const nx = side * nacelleX;
    const ex = named(new THREE.Object3D(), `exhaust_${idx}`);
    ex.position.set(nx + side * 0.44, nacelleY + 1.48, ez);
    root.add(ex);
    buildPropeller(`propeller_${idx}`, nx, nacelleY + 0.06, pz, spin, isAft);
  }

  // =========================================================================
  // 4. COLOSSAL 42.20 m UPPER WING (straight centre + slightly swept outer panels)
  // =========================================================================
  const outerUpperSpan = (upperHalfSpan - centerHalfSpan) / Math.cos(wingSweep);
  const aileronSpan = 5.40;
  const aileronChordRatio = 0.28;
  const aileronHingeZOff = upperChord * (1 - aileronChordRatio);
  const uOuterInnerSpan = outerUpperSpan - aileronSpan - 0.26;

  // Straight centre section (-4.60 to +4.60)
  const uCenterMesh = new THREE.Mesh(createAirfoilGeometry(centerHalfSpan * 2, upperChord, upperThick, 0, 1), matSlate);
  uCenterMesh.position.set(0, upperWingY, wingLEZ);
  exterior.add(uCenterMesh);

  const uCenterUnder = new THREE.Mesh(
    createConformedWingSheet(centerHalfSpan * 2, upperChord, upperThick, false, 0.03, 0.98, 0.004),
    matUnder,
  );
  uCenterUnder.position.set(0, upperWingY, wingLEZ);
  exterior.add(uCenterUnder);

  // Night-lozenge bands on upper centre section
  for (const [cx, cw, m] of [
    [-2.8, 1.9, matMauve],
    [0.0, 2.2, matOlive],
    [2.8, 1.9, matMauve],
  ] as const) {
    const band = new THREE.Mesh(
      createConformedWingSheet(cw, upperChord, upperThick, true, 0.04, 0.96, 0.004, 0.55),
      m,
    );
    band.position.set(cx, upperWingY, wingLEZ);
    exterior.add(band);
  }

  // Outer upper wing panels, lozenge bands, Balkenkreuz & wingtip ailerons
  for (const side of sides) {
    const outerGroup = new THREE.Group();
    outerGroup.position.set(side * centerHalfSpan, upperWingY, wingLEZ);
    outerGroup.rotation.y = -side * wingSweep;
    exterior.add(outerGroup);

    // Full-chord inner portion of outer panel
    const innerMesh = new THREE.Mesh(createAirfoilGeometry(uOuterInnerSpan, upperChord, upperThick, 0, 1), matSlate);
    innerMesh.position.x = side * (uOuterInnerSpan / 2);
    outerGroup.add(innerMesh);

    const innerUnder = new THREE.Mesh(
      createConformedWingSheet(uOuterInnerSpan, upperChord, upperThick, false, 0.03, 0.98, 0.004),
      matUnder,
    );
    innerUnder.position.x = side * (uOuterInnerSpan / 2);
    outerGroup.add(innerUnder);

    // Forward section ahead of aileron
    const fwdAilSpan = outerUpperSpan - uOuterInnerSpan;
    const fwdAilMesh = new THREE.Mesh(
      createAirfoilGeometry(fwdAilSpan, upperChord, upperThick, 0, 1 - aileronChordRatio),
      matSlate,
    );
    fwdAilMesh.position.x = side * (uOuterInnerSpan + fwdAilSpan / 2);
    outerGroup.add(fwdAilMesh);

    const fwdAilUnder = new THREE.Mesh(
      createConformedWingSheet(fwdAilSpan, upperChord, upperThick, false, 0.03, 1 - aileronChordRatio, 0.004),
      matUnder,
    );
    fwdAilUnder.position.x = side * (uOuterInnerSpan + fwdAilSpan / 2);
    outerGroup.add(fwdAilUnder);

    // Tip trailing cap
    const tipCap = new THREE.Mesh(
      createAirfoilGeometry(0.26, upperChord, upperThick, 1 - aileronChordRatio, 1),
      matSlate,
    );
    tipCap.position.x = side * (outerUpperSpan - 0.13);
    outerGroup.add(tipCap);

    // Diagonal night-lozenge camo bands across outer upper wing
    const bands: [number, number, THREE.Material, number][] = [
      [1.8, 2.4, matOlive, 0.96],
      [5.4, 2.5, matMauve, 0.96],
      [9.0, 2.4, matOlive, 0.96],
      [12.6, 2.4, matMauve, 1 - aileronChordRatio - 0.02],
    ];
    for (const [bx, bw, bm, cEnd] of bands) {
      const patch = new THREE.Mesh(
        createConformedWingSheet(bw, upperChord, upperThick, true, 0.04, cEnd, 0.004, side * 0.65),
        bm,
      );
      patch.position.x = side * bx;
      outerGroup.add(patch);
    }

    // Huge crisp upper-wing Balkenkreuz (conformed to curved airfoil)
    const uCrossZ = upperChord * 0.44;
    const uCross = createWingBalkenkreuz(2.55, upperChord, upperThick, true, uCrossZ, matCrossBlack, matCrossWhite);
    uCross.position.set(side * (outerUpperSpan - 3.05), 0, uCrossZ);
    outerGroup.add(uCross);

    // Large wingtip aileron (+X rotation moves TE DOWN)
    const aileron = named(new THREE.Group(), side < 0 ? 'aileron_L' : 'aileron_R');
    aileron.position.set(side * (uOuterInnerSpan + aileronSpan / 2), 0, aileronHingeZOff);
    aileron.add(
      new THREE.Mesh(
        createAirfoilGeometry(aileronSpan - 0.08, upperChord, upperThick, 1 - aileronChordRatio, 1),
        matSlate,
      ),
    );
    aileron.add(
      new THREE.Mesh(
        createConformedWingSheet(aileronSpan - 0.10, upperChord, upperThick, false, 1 - aileronChordRatio, 0.98, 0.004),
        matUnder,
      ),
    );
    // Overhanging horn balance at outer aileron tip
    const horn = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.42), matSlate);
    horn.position.set(side * (aileronSpan / 2 - 0.22), 0.03, -0.14);
    aileron.add(horn);
    outerGroup.add(aileron);
  }

  // =========================================================================
  // 5. COLOSSAL 41.80 m LOWER WING (equal-class giant wing + gentle dihedral)
  // =========================================================================
  const outerLowerSpan = (lowerHalfSpan - centerHalfSpan) / Math.cos(wingSweep);
  const lowerLEZ = wingLEZ + 0.10;

  // Straight lower centre section (-4.60 to +4.60)
  const lCenterMesh = new THREE.Mesh(createAirfoilGeometry(centerHalfSpan * 2, lowerChord, lowerThick, 0, 1), matSlate);
  lCenterMesh.position.set(0, lowerWingY, lowerLEZ);
  exterior.add(lCenterMesh);

  const lCenterUnder = new THREE.Mesh(
    createConformedWingSheet(centerHalfSpan * 2, lowerChord, lowerThick, false, 0.03, 0.98, 0.004),
    matUnder,
  );
  lCenterUnder.position.set(0, lowerWingY, lowerLEZ);
  exterior.add(lCenterUnder);

  for (const side of sides) {
    const lGroup = new THREE.Group();
    lGroup.position.set(side * centerHalfSpan, lowerWingY, lowerLEZ);
    lGroup.rotation.y = -side * wingSweep;
    lGroup.rotation.z = side * lowerDihedral;
    exterior.add(lGroup);

    const lMesh = new THREE.Mesh(createAirfoilGeometry(outerLowerSpan, lowerChord, lowerThick, 0, 1), matSlate);
    lMesh.position.x = side * (outerLowerSpan / 2);
    lGroup.add(lMesh);

    const lUnder = new THREE.Mesh(
      createConformedWingSheet(outerLowerSpan, lowerChord, lowerThick, false, 0.03, 0.98, 0.004),
      matUnder,
    );
    lUnder.position.x = side * (outerLowerSpan / 2);
    lGroup.add(lUnder);

    // Night-lozenge bands on lower wing upper surface
    for (const [bx, bw, bm] of [
      [2.2, 2.6, matMauve],
      [6.2, 2.6, matOlive],
      [10.2, 2.6, matMauve],
      [14.0, 2.4, matOlive],
    ] as const) {
      const patch = new THREE.Mesh(
        createConformedWingSheet(bw, lowerChord, lowerThick, true, 0.04, 0.96, 0.004, side * 0.6),
        bm,
      );
      patch.position.x = side * bx;
      lGroup.add(patch);
    }

    // Underside Balkenkreuz (conformed to lower airfoil skin)
    const lCrossZ = lowerChord * 0.48;
    const lCross = createWingBalkenkreuz(2.35, lowerChord, lowerThick, false, lCrossZ, matCrossBlack, matCrossWhite);
    lCross.position.set(side * (outerLowerSpan - 3.0), 0, lCrossZ);
    lGroup.add(lCross);
  }

  // =========================================================================
  // 6. FOUR-BAY INTERPLANE STRUTS, CABANE STRUTS & FULL CROSS-BAY BRACING WIRES
  // =========================================================================
  const strutBays = [0.88, 4.60, 9.80, 14.80, 19.30];
  const sweepZ = (absX: number) => Math.max(0, absX - centerHalfSpan) * Math.sin(wingSweep);
  const lowerYAt = (absX: number) => lowerWingY + Math.max(0, absX - centerHalfSpan) * Math.sin(lowerDihedral);

  for (const side of sides) {
    for (let b = 0; b < strutBays.length; b++) {
      const absX = strutBays[b];
      const sx = side * absX;
      const szF = wingLEZ + 0.92 + sweepZ(absX);
      const szR = wingLEZ + 3.02 + sweepZ(absX);
      const ly = b === 0 ? 1.56 : lowerYAt(absX);

      if (b !== 1) {
        // Bay 1 already has the heavy twin nacelle support struts
        const rX = b === 0 ? 0.048 : 0.042;
        const rZ = b === 0 ? 0.085 : 0.085;
        addStrut(exterior, new THREE.Vector3(sx, ly, szF), new THREE.Vector3(sx, upperWingY, szF), rX, rZ, matWood);
        addStrut(exterior, new THREE.Vector3(sx, ly, szR), new THREE.Vector3(sx, upperWingY, szR), rX, rZ, matWood);
      }

      if (b > 0) {
        const prevAbsX = strutBays[b - 1];
        const prevX = side * prevAbsX;
        const prevZF = wingLEZ + 0.92 + sweepZ(prevAbsX);
        const prevZR = wingLEZ + 3.02 + sweepZ(prevAbsX);
        const prevLY = b === 1 ? lowerWingY + 0.12 : lowerYAt(prevAbsX) + 0.08;
        const curLY = lowerYAt(absX) + 0.08;

        addWire(exterior, new THREE.Vector3(prevX, prevLY, prevZF), new THREE.Vector3(sx, upperWingY - 0.04, szF), matSteel);
        addWire(exterior, new THREE.Vector3(prevX, upperWingY - 0.04, prevZF), new THREE.Vector3(sx, curLY, szF), matSteel);
        addWire(exterior, new THREE.Vector3(prevX, prevLY, prevZR), new THREE.Vector3(sx, upperWingY - 0.04, szR), matSteel);
        addWire(exterior, new THREE.Vector3(prevX, upperWingY - 0.04, prevZR), new THREE.Vector3(sx, curLY, szR), matSteel);
      }
    }
  }

  // =========================================================================
  // 7. ICONIC BIPLANE BOX TAIL, 4 ELEVATORS & TWIN FINS/RUDDERS
  // =========================================================================
  const tailSpan = 9.20;
  const tailChord = 1.85;
  const tailLEZ = 11.20;
  const tailHingeZ = tailLEZ + tailChord; // 13.05 m
  const tailLowY = 0.68;
  const tailHighY = 2.68;

  // Lower & upper horizontal stabilizers with pale undersides + lozenge patches
  const hStabGeo = createAirfoilGeometry(tailSpan, tailChord, 0.16, 0, 1);
  const hStabUnderGeo = createConformedWingSheet(tailSpan, tailChord, 0.16, false, 0.04, 0.98, 0.004);
  for (const ty of [tailLowY, tailHighY]) {
    const stab = new THREE.Mesh(hStabGeo, matSlate);
    stab.position.set(0, ty, tailLEZ);
    exterior.add(stab);

    const stabUnder = new THREE.Mesh(hStabUnderGeo, matUnder);
    stabUnder.position.set(0, ty, tailLEZ);
    exterior.add(stabUnder);

    for (const [tx, m] of [[-2.6, matMauve], [0, matOlive], [2.6, matMauve]] as const) {
      const band = new THREE.Mesh(createConformedWingSheet(1.75, tailChord, 0.16, true, 0.05, 0.95, 0.004, 0.35), m);
      band.position.set(tx, ty, tailLEZ);
      exterior.add(band);
    }
  }

  // Biplane tail interplane struts & under-tail fuselage braces
  for (const tx of [-4.35, -1.25, 1.25, 4.35]) {
    addStrut(exterior, new THREE.Vector3(tx, tailLowY, tailLEZ + 0.42), new THREE.Vector3(tx, tailHighY, tailLEZ + 0.42), 0.028, 0.05, matWood);
    addStrut(exterior, new THREE.Vector3(tx, tailLowY, tailHingeZ - 0.14), new THREE.Vector3(tx, tailHighY, tailHingeZ - 0.14), 0.028, 0.05, matWood);
  }
  for (const s of sides) {
    addStrut(exterior, new THREE.Vector3(s * 0.34, -0.02, 12.15), new THREE.Vector3(s * 2.85, tailLowY - 0.02, 12.15), 0.032, 0.045, matSteel);
    addWire(exterior, new THREE.Vector3(s * 2.85, tailLowY + 0.04, tailLEZ + 0.42), new THREE.Vector3(s * 4.35, tailHighY - 0.04, tailLEZ + 0.42), matSteel);
    addWire(exterior, new THREE.Vector3(s * 2.85, tailHighY - 0.04, tailLEZ + 0.42), new THREE.Vector3(s * 4.35, tailLowY + 0.04, tailLEZ + 0.42), matSteel);
  }

  // 4 Biplane Elevators: elevator_L_1, elevator_R_1 (lower) & elevator_L_2, elevator_R_2 (upper)
  const elevDepth = 1.02;
  const elevHalfW = tailSpan / 2 - 0.18;
  const elevGeo = new THREE.BoxGeometry(elevHalfW, 0.08, elevDepth);
  elevGeo.translate(0, 0, elevDepth / 2);
  const elevUnderGeo = new THREE.BoxGeometry(elevHalfW, 0.008, elevDepth);
  elevUnderGeo.translate(0, -0.044, elevDepth / 2);

  const elevLevels: [number, number][] = [
    [1, tailLowY],
    [2, tailHighY],
  ];
  for (const [lvl, ey] of elevLevels) {
    for (const side of sides) {
      const elev = named(new THREE.Group(), `elevator_${side < 0 ? 'L' : 'R'}_${lvl}`);
      elev.position.set(side * (tailSpan / 4), ey, tailHingeZ);
      elev.add(new THREE.Mesh(elevGeo, matSlate));
      elev.add(new THREE.Mesh(elevUnderGeo, matUnder));
      exterior.add(elev);
    }
  }

  // Central vertical dorsal finlet (stabilizing spine on centerline)
  const midFin = new THREE.Mesh(new THREE.BoxGeometry(0.08, tailHighY - tailLowY, 1.55), matSlate);
  midFin.position.set(0, (tailLowY + tailHighY) / 2, tailLEZ + 1.02);
  exterior.add(midFin);

  // Twin vertical fins & twin rudders (`rudder_1`, `rudder_2`, TE at z = 13.05 + 1.30 = 14.35 m => 22.10 m total length!)
  const finPositionsX = [-2.85, 2.85];
  const rudLen = 1.30;
  const rudH = tailHighY - tailLowY + 0.34;
  for (let i = 0; i < 2; i++) {
    const fx = finPositionsX[i];
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.10, tailHighY - tailLowY + 0.24, 1.60), matSlate);
    fin.position.set(fx, (tailLowY + tailHighY) / 2 + 0.08, tailLEZ + 1.04);
    exterior.add(fin);

    const rudder = named(new THREE.Group(), `rudder_${i + 1}`);
    rudder.position.set(fx, (tailLowY + tailHighY) / 2 + 0.08, tailHingeZ);
    exterior.add(rudder);

    const rudMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, rudH, rudLen), matSlate);
    rudMesh.position.set(0, 0, rudLen / 2);
    rudder.add(rudMesh);

    // Bold Balkenkreuz on both sides of each rudder
    for (const s of sides) {
      const rc = balkenkreuz(1.12);
      rc.rotation.y = s * (Math.PI / 2);
      rc.position.set(s * (0.04 + 0.006), 0.02, rudLen * 0.50);
      rudder.add(rc);
    }
  }

  // =========================================================================
  // 8. 18-WHEEL BOGIE-STYLE HEAVY UNDERCARRIAGE + NOSE AUXILIARY WHEELS + TAIL SKID
  // =========================================================================
  // 16 main wheels (4 × 4-wheel bogie trucks under the nacelles) + 2 nose wheels = 18 wheels!
  // Wheel radius 0.56 m, axle at y = -2.52 => wheel bottoms at y = -3.08 m (exact match with spec.gear.mainWheel[1]!)
  const axleY = -2.52;
  const wheelRadius = 0.56;
  const bogieZs = [-1.15, 0.35]; // midpoint z = -0.40 m (matches spec.gear.mainWheel[2])
  const wheelOffsetsX = [-0.74, -0.42, 0.42, 0.74];

  for (const side of sides) {
    const nx = side * nacelleX;

    // Twin longitudinal bogie rocker beams connecting front & rear 4-wheel bogie trucks
    for (const bx of [-0.58, 0.58]) {
      addStrut(
        exterior,
        new THREE.Vector3(nx + bx, axleY + 0.06, bogieZs[0] - 0.10),
        new THREE.Vector3(nx + bx, axleY + 0.06, bogieZs[1] + 0.10),
        0.06,
        0.07,
        matSteel,
      );
    }

    // Heavy V-struts / oleo legs rising from bogies to lower wing & nacelle base
    for (const bz of bogieZs) {
      // Transverse axle spanning all 4 wheels of this bogie truck
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.72, 8), matSteel);
      axle.rotation.z = Math.PI / 2;
      axle.position.set(nx, axleY, bz);
      exterior.add(axle);

      for (const sx of [-0.55, 0.55]) {
        addStrut(
          exterior,
          new THREE.Vector3(nx + sx, lowerWingY, bz - 0.12),
          new THREE.Vector3(nx + sx, axleY, bz),
          0.052,
          0.072,
          matSteel,
        );
      }

      // 4 wheels on this bogie truck
      for (const wOff of wheelOffsetsX) {
        const wheel = createHeavyWheel(wheelRadius, 0.105, matRubber, matSlate, matSteel);
        wheel.position.set(nx + wOff, axleY, bz);
        exterior.add(wheel);
      }
    }

    // Cross-bracing & diagonal struts inward to fuselage belly keel
    addStrut(exterior, new THREE.Vector3(nx - 0.55, lowerWingY, -0.40), new THREE.Vector3(nx + 0.55, axleY, 0.35), 0.04, 0.04, matSteel);
    addStrut(exterior, new THREE.Vector3(nx + 0.55, lowerWingY, -0.40), new THREE.Vector3(nx - 0.55, axleY, -1.15), 0.04, 0.04, matSteel);
    addStrut(exterior, new THREE.Vector3(side * 0.88, -0.74, -0.40), new THREE.Vector3(nx - side * 0.58, axleY + 0.12, -0.40), 0.048, 0.06, matSteel);
  }

  // Twin nose auxiliary anti-nose-over wheels (#17 & #18, bottom at y = -2.70 m, safely above main wheel contact!)
  const noseWheelY = -2.28;
  const noseWheelZ = -5.65;
  const noseWheelR = 0.42;
  const noseAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.05, 8), matSteel);
  noseAxle.rotation.z = Math.PI / 2;
  noseAxle.position.set(0, noseWheelY, noseWheelZ);
  exterior.add(noseAxle);

  for (const s of sides) {
    addStrut(exterior, new THREE.Vector3(s * 0.58, -0.60, -6.20), new THREE.Vector3(s * 0.38, noseWheelY, noseWheelZ), 0.042, 0.055, matSteel);
    addStrut(exterior, new THREE.Vector3(s * 0.58, -0.66, -4.80), new THREE.Vector3(s * 0.38, noseWheelY, noseWheelZ), 0.042, 0.055, matSteel);

    const nWheel = createHeavyWheel(noseWheelR, 0.085, matRubber, matSlate, matSteel);
    nWheel.position.set(s * 0.42, noseWheelY, noseWheelZ);
    exterior.add(nWheel);
  }

  // Heavy wooden & steel tail skid (contact at y = -1.12 m, z = 12.60 m)
  addStrut(exterior, new THREE.Vector3(0, -0.10, 11.70), new THREE.Vector3(0, -1.10, 12.68), 0.065, 0.085, matWood);
  addStrut(exterior, new THREE.Vector3(0, -0.18, 11.05), new THREE.Vector3(0, -0.68, 12.10), 0.04, 0.04, matSteel);

  // =========================================================================
  // PILOT EYE & SIDE-BY-SIDE FLIGHT DECK CREW
  // =========================================================================
  const EYE = new THREE.Vector3(-0.38, 1.38, -3.95);
  const eye = named(new THREE.Object3D(), 'eye');
  eye.position.copy(EYE);
  root.add(eye);

  // Pilot (left seat, hidden in cockpit view) & Co-Pilot (right seat, visible in cockpit view!)
  exterior.add(buildPilot(EYE, 0x3b2d22));
  exterior.add(buildPilot(new THREE.Vector3(0.38, 1.38, -3.95), 0x3b2d22, { hideInCockpit: false }));

  // =========================================================================
  // COCKPIT GROUP (SEPARATE FROM EXTERIOR — GLAZED FLIGHT DECK INTERIOR)
  // =========================================================================
  const cockpit = named(new THREE.Group(), 'cockpit');
  root.add(cockpit);

  const ckFloor = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 2.75), matWood);
  ckFloor.position.set(0, -0.52, -3.90);
  cockpit.add(ckFloor);

  for (const s of sides) {
    const ckWall = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.48, 2.75), matWood);
    ckWall.position.set(s * 0.84, 0.22, -3.90);
    cockpit.add(ckWall);
  }
  const ckFwdWall = new THREE.Mesh(new THREE.BoxGeometry(1.70, 1.48, 0.06), matWood);
  ckFwdWall.position.set(0, 0.22, -5.24);
  cockpit.add(ckFwdWall);

  const ckRearWall = new THREE.Mesh(new THREE.BoxGeometry(1.70, 2.28, 0.06), matWood);
  ckRearWall.position.set(0, 0.64, -2.54);
  cockpit.add(ckRearWall);

  // Interior overhead flight deck roof & windscreen framing (clear forward sightline!)
  const ckRoof = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.06, 2.10), matWood);
  ckRoof.position.set(0, 1.84, -3.58);
  cockpit.add(ckRoof);

  const ckFrontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.94), matGlass);
  ckFrontGlass.position.set(0, 1.38, -4.96);
  ckFrontGlass.rotation.x = -0.58;
  cockpit.add(ckFrontGlass);

  for (const mx of [-0.82, 0, 0.82]) {
    addStrut(cockpit, new THREE.Vector3(mx, 0.94, -5.22), new THREE.Vector3(mx, 1.84, -4.64), 0.025, 0.025, matSteel, 5);
  }
  addStrut(cockpit, new THREE.Vector3(-0.82, 1.84, -4.64), new THREE.Vector3(0.82, 1.84, -4.64), 0.028, 0.028, matSteel, 5);

  // 4-Engine Instrument Board
  const panelTex = createStaakenPanelTexture();
  const matPanel = new THREE.MeshStandardMaterial({
    color: panelTex ? 0xffffff : 0x382a1e,
    map: panelTex,
    roughness: 0.6,
    metalness: 0.12,
    flatShading: true,
  });
  const instPanel = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.48, 0.04), matPanel);
  instPanel.position.set(0, 0.88, -4.90);
  cockpit.add(instPanel);

  // Dual control wheels & side-by-side leather seats
  for (const px of [-0.38, 0.38]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.88, 6), matSteel);
    col.position.set(px, 0.32, -4.42);
    cockpit.add(col);

    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.022, 6, 12), matWood);
    wheel.position.set(px, 0.78, -4.38);
    cockpit.add(wheel);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.50), matLeather);
    seat.position.set(px, 0.12, -3.82);
    cockpit.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.08), matLeather);
    back.position.set(px, 0.46, -3.55);
    cockpit.add(back);
  }

  // Central 4-engine throttle pedestal & brass engine telegraph levers
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.34), matSteel);
  pedestal.position.set(0, 0.56, -4.45);
  cockpit.add(pedestal);
  for (let t = 0; t < 4; t++) {
    const lx = -0.075 + t * 0.05;
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 5), matBrass);
    lever.position.set(lx, 0.80, -4.45);
    lever.rotation.x = -0.3;
    cockpit.add(lever);
  }

  // =========================================================================
  // DAMAGE ZONES (ALL 4 ENGINES, ALL 3 GUNNERS + ALL CORE ZONES)
  // =========================================================================
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const addHitbox = (name: string, sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), hitMat);
    box.name = name;
    box.position.set(x, y, z);
    root.add(box);
  };

  // 4 Engine hit zones matching propeller_1..4
  addHitbox('hit_engine_1', 1.6, 1.6, 2.7, -nacelleX, nacelleY + 0.08, -0.80);
  addHitbox('hit_engine_2', 1.6, 1.6, 2.7, nacelleX, nacelleY + 0.08, -0.80);
  addHitbox('hit_engine_3', 1.6, 1.6, 2.7, -nacelleX, nacelleY + 0.08, 2.00);
  addHitbox('hit_engine_4', 1.6, 1.6, 2.7, nacelleX, nacelleY + 0.08, 2.00);

  // 3 Gunner hit zones matching gunner_1..3
  addHitbox('hit_gunner_1', 1.2, 1.1, 1.4, noseGunnerPos.x, noseGunnerPos.y + 0.25, noseGunnerPos.z);
  addHitbox('hit_gunner_2', 1.2, 1.1, 1.4, dorsalPos.x, dorsalPos.y + 0.25, dorsalPos.z);
  addHitbox('hit_gunner_3', 1.2, 1.1, 1.4, upperNestPos.x, upperNestPos.y + 0.20, upperNestPos.z);

  // Core damage zones
  addHitbox('hit_pilot', 1.9, 1.8, 2.4, 0, 0.92, -3.95);
  addHitbox('hit_fuel', 1.9, 1.9, 3.8, 0, 0.48, 0.65);

  {
    const wingHitL = stackedWingHit('hit_wing_L', 2, 19.8, 4.1, 4.5, hitMat, 0.9);
    wingHitL.position.set(-11.0, 1.20, 1.20);
    root.add(wingHitL);
  }
  {
    const wingHitR = stackedWingHit('hit_wing_R', 2, 19.8, 4.1, 4.5, hitMat, 0.9);
    wingHitR.position.set(11.0, 1.20, 1.20);
    root.add(wingHitR);
  }

  addHitbox('hit_tail', 9.6, 2.7, 3.6, 0, 1.72, 12.70);
  addHitbox('hit_fuselage', 2.0, 2.2, 20.8, 0, 0.45, 2.70);

  return root;
}
