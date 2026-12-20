import * as THREE from 'three';
import { stackedWingHit } from './parts';
import { buildPilot } from './biplaneParts';

function createThickAirfoilGeometry(
  span: number,
  chord: number,
  thickness: number,
  chordStartRatio = 0,
  chordEndRatio = 1
): THREE.BufferGeometry {
  const samples = 14;
  const upper: THREE.Vector2[] = [];
  const lower: THREE.Vector2[] = [];

  for (let i = 0; i <= samples; i++) {
    const t = chordStartRatio + (chordEndRatio - chordStartRatio) * (i / samples);
    // Thick Fokker cantilever airfoil (flat-ish underside, high upper camber)
    const yt =
      5 *
      thickness *
      (0.2969 * Math.sqrt(Math.max(t, 0.0001)) -
        0.126 * t -
        0.3516 * t * t +
        0.2843 * t * t * t -
        0.1015 * t * t * t * t);
    const yc = 0.04 * chord * 4 * t * (1 - t);
    const x = t * chord;
    upper.push(new THREE.Vector2(x, yc + yt));
    lower.push(new THREE.Vector2(x, yc - yt * 0.42));
  }

  const shape = new THREE.Shape();
  shape.moveTo(upper[0].x, upper[0].y);
  for (let i = 1; i < upper.length; i++) {
    shape.lineTo(upper[i].x, upper[i].y);
  }
  for (let i = lower.length - 1; i >= 0; i--) {
    shape.lineTo(lower[i].x, lower[i].y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: span,
    bevelEnabled: false,
    curveSegments: 1,
    steps: 1,
  });

  // Span along X, chord along +Z, camber along +Y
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
  material: THREE.Material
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

function addWire(
  parent: THREE.Object3D,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  material: THREE.Material
): void {
  addStrut(parent, p1, p2, 0.0045, 0.0045, material);
}

/**
 * A 1918 straight-armed Balkenkreuz (black cross with a white border) laid onto a surface.
 * `place(u, v)` turns flat cross coordinates (u across, v along, in metres from the centre) into a
 * point on the surface, already lifted 5-6 mm off it. The cross is cut into small cells that follow
 * the surface, so it hugs curved wings; the black and white parts don't overlap, so they can't flicker.
 * With `split`, the cells beyond v = split.at go to split.parent (an aileron), placed relative to
 * split.origin, so that part of the cross moves with the aileron.
 */
function addBalkenkreuz(
  parent: THREE.Object3D,
  size: number,
  place: (u: number, v: number) => THREE.Vector3,
  matBlack: THREE.Material,
  matWhite: THREE.Material,
  split?: { at: number; parent: THREE.Object3D; origin: THREE.Vector3 }
): void {
  const arm = size * 0.26; // black arm width
  const border = size * 0.07; // white border, the same all round
  const outerArm = arm + border * 2;
  const outerLen = size + border * 2;

  const lines = (extra: number[]) => {
    const base = [outerLen, size, outerArm, arm].flatMap((d) => [-d / 2, d / 2]);
    // Extra cuts every 8 cm so the cells follow the curve of the surface.
    for (let x = -outerLen / 2; x < outerLen / 2; x += 0.08) base.push(x);
    return [...new Set([...base, ...extra].map((x) => Math.round(x * 1e5) / 1e5))].sort((a, b) => a - b);
  };
  const us = lines([]);
  const vs = lines(split ? [split.at] : []);

  const inCross = (u: number, v: number, len: number, w: number) =>
    (Math.abs(u) <= len / 2 && Math.abs(v) <= w / 2) || (Math.abs(v) <= len / 2 && Math.abs(u) <= w / 2);

  // Four buckets: black/white, on the parent or on the split-off part.
  const buckets: { pos: number[]; mat: THREE.Material; target: THREE.Object3D; origin: THREE.Vector3 }[] = [];
  const bucket = (mat: THREE.Material, onSplit: boolean) => {
    const target = onSplit && split ? split.parent : parent;
    const origin = onSplit && split ? split.origin : new THREE.Vector3();
    let b = buckets.find((x) => x.mat === mat && x.target === target);
    if (!b) buckets.push((b = { pos: [], mat, target, origin }));
    return b;
  };

  for (let i = 0; i < us.length - 1; i++) {
    for (let j = 0; j < vs.length - 1; j++) {
      const u0 = us[i], u1 = us[i + 1], v0 = vs[j], v1 = vs[j + 1];
      const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
      const black = inCross(uc, vc, size, arm);
      const white = !black && inCross(uc, vc, outerLen, outerArm);
      if (!black && !white) continue;
      const b = bucket(black ? matBlack : matWhite, !!split && vc > split.at);
      const c = [place(u0, v0), place(u1, v0), place(u1, v1), place(u0, v1)].map((p) => p.sub(b.origin));
      for (const k of [0, 1, 2, 0, 2, 3]) b.pos.push(c[k].x, c[k].y, c[k].z);
    }
  }
  for (const b of buckets) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.computeVertexNormals();
    b.target.add(new THREE.Mesh(geo, b.mat));
  }
}

/** Height of the upper surface of createThickAirfoilGeometry's airfoil at fraction t of the chord. */
function airfoilUpper(t: number, chord: number, thickness: number): number {
  const yt =
    5 *
    thickness *
    (0.2969 * Math.sqrt(Math.max(t, 0.0001)) - 0.126 * t - 0.3516 * t * t + 0.2843 * t * t * t - 0.1015 * t * t * t * t);
  return 0.04 * chord * 4 * t * (1 - t) + yt;
}

function createLozengeTexture(isUpper: boolean): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const palette = isUpper
    ? ['#515e43', '#68545c', '#4b5a69', '#87784d', '#5d4d3e']
    : ['#9aa89b', '#a995a3', '#8ba0b0', '#c7b88c', '#9c8b7e'];

  ctx.fillStyle = palette[0];
  ctx.fillRect(0, 0, 256, 256);

  // Repeating low-contrast irregular polygon patches
  const cols = 8;
  const rows = 8;
  const cw = 256 / cols;
  const ch = 256 / rows;
  let seed = isUpper ? 17 : 53;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const color = palette[Math.floor(nextRand() * palette.length)];
      ctx.fillStyle = color;
      const x0 = c * cw;
      const y0 = r * ch;
      ctx.beginPath();
      ctx.moveTo(x0 - 4, y0 + nextRand() * 6);
      ctx.lineTo(x0 + cw * 0.6, y0 - 4);
      ctx.lineTo(x0 + cw + 5, y0 + ch * 0.45);
      ctx.lineTo(x0 + cw * 0.75, y0 + ch + 4);
      ctx.lineTo(x0 + cw * 0.15, y0 + ch + 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRadiatorTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#332a1d';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#8f7440';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 128; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createInstrumentPanelTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Painted steel/plywood Fokker dash
  ctx.fillStyle = '#3d3c38';
  ctx.fillRect(0, 0, 512, 256);

  const drawDial = (cx: number, cy: number, r: number, needleAngle: number, label: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
    ctx.fillStyle = '#202020';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ece6d4';
    ctx.fill();

    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * 0.75 + (i / 8) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8));
      ctx.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
      ctx.stroke();
    }

    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needleAngle) * (r - 6), cy + Math.sin(needleAngle) * (r - 6));
    ctx.stroke();

    ctx.fillStyle = '#222222';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + r * 0.58);
  };

  drawDial(105, 95, 42, -1.9, 'KM/H');
  drawDial(215, 88, 45, -0.6, 'U/MIN');
  drawDial(325, 88, 45, -1.4, 'HOHE');
  drawDial(425, 95, 38, 0.5, 'KOMP');
  drawDial(175, 192, 28, -0.9, 'TEMP');
  drawDial(335, 192, 28, -0.3, 'DRUCK');

  // Bosch magneto switch
  ctx.fillStyle = '#a3823d';
  ctx.fillRect(236, 175, 40, 32);
  ctx.fillStyle = '#181818';
  ctx.fillRect(250, 182, 12, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Fokker D.VII (1918): the Mercedes-engined version in Jasta 18's red nose and white tail.
 * First drafted by Gemini in the Model Lab, then tidied up: the national markings are laid onto
 * the surfaces (and the wing crosses move with the ailerons), and the propeller turns clockwise
 * seen from the cockpit, like most direct-drive engines of the time.
 * Conventions: nose -Z, up +Y, right +X, metres, origin at the centre of gravity.
 */
export function createFokkerDVII(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'FokkerDVII';

  // --- Materials ---
  const lozengeUpperTex = createLozengeTexture(true);
  const lozengeLowerTex = createLozengeTexture(false);
  const radiatorTex = createRadiatorTexture();

  const matRed = new THREE.MeshStandardMaterial({
    color: 0xa82020,
    roughness: 0.65,
    metalness: 0.08,
    flatShading: true,
  });
  const matWhite = new THREE.MeshStandardMaterial({
    color: 0xe8e4d8,
    roughness: 0.72,
    metalness: 0.04,
    flatShading: true,
  });
  const matLozengeUpper = new THREE.MeshStandardMaterial({
    color: lozengeUpperTex ? 0xffffff : 0x566048,
    map: lozengeUpperTex,
    roughness: 0.78,
    metalness: 0.04,
    flatShading: true,
  });
  const matLozengeLower = new THREE.MeshStandardMaterial({
    color: lozengeLowerTex ? 0xffffff : 0xa6b0a4,
    map: lozengeLowerTex,
    roughness: 0.82,
    metalness: 0.02,
    flatShading: true,
  });
  const matOlive = new THREE.MeshStandardMaterial({
    color: 0x4b5239,
    roughness: 0.75,
    metalness: 0.06,
    flatShading: true,
  });
  const matRadiator = new THREE.MeshStandardMaterial({
    color: radiatorTex ? 0xffffff : 0x6e5932,
    map: radiatorTex,
    roughness: 0.45,
    metalness: 0.65,
    flatShading: true,
  });
  const matDarkMetal = new THREE.MeshStandardMaterial({
    color: 0x2b2f33,
    roughness: 0.45,
    metalness: 0.78,
    flatShading: true,
  });
  const matExhaust = new THREE.MeshStandardMaterial({
    color: 0x4a382d,
    roughness: 0.7,
    metalness: 0.55,
    flatShading: true,
  });
  const matAluminium = new THREE.MeshStandardMaterial({
    color: 0x9aa2a8,
    roughness: 0.38,
    metalness: 0.72,
    flatShading: true,
  });
  const matBrass = new THREE.MeshStandardMaterial({
    color: 0xb29044,
    roughness: 0.35,
    metalness: 0.8,
    flatShading: true,
  });
  const matWood = new THREE.MeshStandardMaterial({
    color: 0x6e4326,
    roughness: 0.65,
    metalness: 0.05,
    flatShading: true,
  });
  const matPropWood = new THREE.MeshStandardMaterial({
    color: 0x5c2e16,
    roughness: 0.45,
    metalness: 0.08,
    flatShading: true,
  });
  const matLeather = new THREE.MeshStandardMaterial({
    color: 0x3b2013,
    roughness: 0.75,
    metalness: 0.05,
    flatShading: true,
  });
  const matRubber = new THREE.MeshStandardMaterial({
    color: 0x1e1f21,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const matGlass = new THREE.MeshStandardMaterial({
    color: 0xcce6f5,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.35,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const matPropDisc = new THREE.MeshStandardMaterial({
    color: 0x222222,
    roughness: 0.6,
    metalness: 0.1,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    flatShading: true,
    side: THREE.DoubleSide,
  });

  // Markings have their own colours, so an enemy livery repaints the plane but not the crosses.
  const matMarkBlack = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.75, metalness: 0.05, flatShading: true, side: THREE.DoubleSide });
  const matMarkWhite = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.72, metalness: 0.04, flatShading: true, side: THREE.DoubleSide });

  // =========================================================================
  // EXTERIOR GROUP
  // =========================================================================
  const exterior = new THREE.Group();
  exterior.name = 'exterior';
  root.add(exterior);

  // --- Key dimensions (metres) ---
  // Length: 6.95 m (-2.14 spinner tip to +4.81 rudder TE)
  // Wingspan: 8.90 m (upper), 7.00 m (lower)
  // Height: 2.75 m (-1.55 wheel bottom to +1.20 upper wing top)
  const upperSpan = 8.90;
  const upperHalfSpan = upperSpan / 2; // 4.45
  const upperChord = 1.60;
  const upperThickness = 0.21;
  const upperWingY = 1.02;
  const upperWingLEZ = -0.40; // 1/4 chord at z = 0.0

  const lowerSpan = 7.00;
  const lowerChord = 1.20;
  const lowerThickness = 0.16;
  const lowerWingY = -0.46;
  const lowerWingLEZ = 0.22;

  // -------------------------------------------------------------------------
  // 1. FUSELAGE, CAR-STYLE RADIATOR & INLINE ENGINE
  // -------------------------------------------------------------------------
  // Nose cowling box (red Jasta 18 style, z = -1.92 to +0.25)
  const noseBody = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.84, 2.16), matRed);
  noseBody.position.set(0, -0.04, -0.84);
  exterior.add(noseBody);

  // Rounded upper cowling deck over nose
  const noseDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.39, 2.16, 10, 1, false, -Math.PI / 2, Math.PI),
    matRed
  );
  noseDeck.rotation.x = Math.PI / 2;
  noseDeck.scale.set(1.0, 1.0, 0.36);
  noseDeck.position.set(0, 0.37, -0.84);
  exterior.add(noseDeck);

  // Iconic flat rectangular car-type radiator at front (z = -1.94)
  const radiatorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.78, 0.08), matAluminium);
  radiatorFrame.position.set(0, -0.02, -1.92);
  exterior.add(radiatorFrame);

  const radiatorCore = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.03), matRadiator);
  radiatorCore.position.set(0, -0.02, -1.955);
  exterior.add(radiatorCore);

  // Radiator filler cap on top of nose
  const radCap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 8), matBrass);
  radCap.position.set(0, 0.42, -1.88);
  exterior.add(radCap);

  // Exposed top of 6-cylinder Mercedes D.IIIa inline engine + overhead camshaft
  const camCover = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 1.15), matDarkMetal);
  camCover.position.set(0, 0.53, -1.16);
  exterior.add(camCover);

  for (let c = 0; c < 6; c++) {
    const cz = -1.64 + c * 0.19;
    const cylHead = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.16, 8), matDarkMetal);
    cylHead.position.set(0, 0.46, cz);
    exterior.add(cylHead);

    // Individual exhaust stub feeding into starboard manifold
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 6), matExhaust);
    stub.rotation.z = Math.PI / 2;
    stub.position.set(0.28, 0.36, cz);
    exterior.add(stub);
  }

  // Swept starboard exhaust manifold pipe
  const exhaustManifold = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 1.55, 8), matExhaust);
  exhaustManifold.rotation.x = Math.PI / 2;
  exhaustManifold.position.set(0.42, 0.32, -0.98);
  exterior.add(exhaustManifold);

  const exhaustTailpipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.32, 8), matExhaust);
  exhaustTailpipe.rotation.x = Math.PI / 2 + 0.28;
  exhaustTailpipe.rotation.z = -0.25;
  exhaustTailpipe.position.set(0.45, 0.27, -0.14);
  exterior.add(exhaustTailpipe);

  // Exhaust point at tailpipe outlet
  const exhaust1 = new THREE.Object3D();
  exhaust1.name = 'exhaust_1';
  exhaust1.position.set(0.48, 0.24, 0.01);
  root.add(exhaust1);

  // Mid fuselage around cockpit (z = +0.24 to +1.72) - open on top for cockpit
  const midFloor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 1.48), matRed);
  midFloor.position.set(0, -0.43, 0.98);
  exterior.add(midFloor);

  const midSideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.80, 1.48), matRed);
  midSideL.position.set(-0.34, -0.02, 0.98);
  exterior.add(midSideL);

  const midSideR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.80, 1.48), matRed);
  midSideR.position.set(0.34, -0.02, 0.98);
  exterior.add(midSideR);

  // Forward cockpit decking (z = +0.24 to +0.86)
  const midFwdDeck = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.14, 0.64), matRed);
  midFwdDeck.position.set(0, 0.37, 0.55);
  exterior.add(midFwdDeck);

  // Leather cockpit coaming rim
  const rimRear = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.042, 6, 12, Math.PI), matLeather);
  rimRear.rotation.x = Math.PI / 2;
  rimRear.position.set(0, 0.39, 1.38);
  exterior.add(rimRear);

  // Tapered rear fuselage (white rear section, z = +1.72 to +4.12)
  const buildTaperedRearFuselage = () => {
    const z0 = 1.72;
    const z1 = 4.12;
    const w0 = 0.38;
    const w1 = 0.045;
    const yTop0 = 0.38;
    const yTop1 = 0.28;
    const yBot0 = -0.46;
    const yBot1 = -0.18;

    const vertices = new Float32Array([
      -w0, yTop0, z0,
       w0, yTop0, z0,
       w0, yBot0, z0,
      -w0, yBot0, z0,
      -w1, yTop1, z1,
       w1, yTop1, z1,
       w1, yBot1, z1,
      -w1, yBot1, z1,
    ]);

    const indices = [
      0, 3, 7, 0, 7, 4, // Left
      1, 5, 6, 1, 6, 2, // Right
      0, 4, 5, 0, 5, 1, // Top
      3, 2, 6, 3, 6, 7, // Bottom
      4, 7, 6, 4, 6, 5, // Rear
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    exterior.add(new THREE.Mesh(geo, matWhite));

    // Subtle rounded upper spine behind cockpit
    const spine = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.34, z1 - z0, 8, 1, false, -Math.PI / 2, Math.PI),
      matWhite
    );
    spine.rotation.x = Math.PI / 2;
    spine.scale.set(1.0, 1.0, 0.35);
    spine.position.set(0, 0.34, (z0 + z1) / 2);
    exterior.add(spine);
  };
  buildTaperedRearFuselage();

  // Fuselage side Balkenkreuz markings, laid flat on the tapering sides at z = 2.65
  const sideTaper = (0.38 - 0.045) / (4.12 - 1.72); // the sides close in by this much per metre
  const crossZ = 2.65;
  for (const side of [-1, 1] as const) {
    const wallX = side * (0.38 - (crossZ - 1.72) * sideTaper);
    const along = new THREE.Vector3(-side * sideTaper, 0, 1).normalize(); // along the side, towards the tail
    const out = new THREE.Vector3(side, 0, sideTaper).normalize(); // straight out of the side
    const centre = new THREE.Vector3(wallX, 0.02, crossZ).addScaledVector(out, 0.006);
    addBalkenkreuz(
      exterior,
      0.46,
      (u, v) => centre.clone().addScaledVector(along, u).add(new THREE.Vector3(0, v, 0)),
      matMarkBlack,
      matMarkWhite
    );
  }

  // -------------------------------------------------------------------------
  // 2. TWIN LMG 08/15 "SPANDAU" 7.92 MM MACHINE GUNS
  // -------------------------------------------------------------------------
  const gunXs = [-0.14, 0.14];
  for (let i = 0; i < 2; i++) {
    const gx = gunXs[i];
    // Receiver box
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.42), matDarkMetal);
    receiver.position.set(gx, 0.50, 0.38);
    exterior.add(receiver);

    // Perforated cooling jacket
    const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.72, 8), matDarkMetal);
    jacket.rotation.x = Math.PI / 2;
    jacket.position.set(gx, 0.52, -0.16);
    exterior.add(jacket);

    // Muzzle booster
    const booster = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.14, 6), matDarkMetal);
    booster.rotation.x = Math.PI / 2;
    booster.position.set(gx, 0.52, -0.56);
    exterior.add(booster);

    const muzzle = new THREE.Object3D();
    muzzle.name = `muzzle_mg_${i + 1}`;
    muzzle.position.set(gx, 0.52, -0.64);
    root.add(muzzle);
  }

  // -------------------------------------------------------------------------
  // 3. PROPELLER (clockwise seen from the cockpit: spin = 1)
  // -------------------------------------------------------------------------
  const propeller = new THREE.Group();
  propeller.name = 'propeller';
  propeller.position.set(0, 0.04, -2.02);
  propeller.userData.spin = 1; // clockwise seen from the cockpit
  exterior.add(propeller);

  // Hub & short nose boss (tip at z = -2.14 world)
  const propHub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.11, 0.18, 10), matAluminium);
  propHub.rotation.x = Math.PI / 2;
  propHub.position.z = -0.04;
  propeller.add(propHub);

  // Two laminated wooden blades (diameter ~2.64 m, radius 1.32 m)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.045);
  bladeShape.lineTo(0.45, -0.09);
  bladeShape.lineTo(1.08, -0.10);
  bladeShape.lineTo(1.28, -0.055);
  bladeShape.lineTo(1.32, 0.0);
  bladeShape.lineTo(1.28, 0.055);
  bladeShape.lineTo(1.08, 0.09);
  bladeShape.lineTo(0.45, 0.07);
  bladeShape.lineTo(0, 0.045);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.024, bevelEnabled: false });
  bladeGeo.translate(0, 0, -0.012);

  for (let b = 0; b < 2; b++) {
    const holder = new THREE.Group();
    holder.rotation.z = b * Math.PI + Math.PI / 5;
    const blade = new THREE.Mesh(bladeGeo, matPropWood);
    blade.rotation.x = 0.22; // blade pitch for clockwise rotation
    holder.add(blade);
    propeller.add(holder);
  }

  // Faint transparent propeller disc
  const propDisc = new THREE.Mesh(new THREE.CircleGeometry(1.32, 24), matPropDisc);
  propDisc.position.z = -0.01;
  propeller.add(propDisc);

  // -------------------------------------------------------------------------
  // 4. UPPER WING (8.90 m span, thick cantilever, ailerons on upper wing only)
  // -------------------------------------------------------------------------
  const aileronSpan = 1.68;
  const aileronStartX = upperHalfSpan - aileronSpan - 0.10; // 2.67 to 4.35
  const aileronChordRatio = 0.28;
  const aileronHingeZOffset = upperChord * (1 - aileronChordRatio);

  const addUpperWingSegment = (
    span: number,
    startRatio: number,
    endRatio: number,
    x: number
  ) => {
    const geo = createThickAirfoilGeometry(span, upperChord, upperThickness, startRatio, endRatio);
    const mesh = new THREE.Mesh(geo, matLozengeUpper);
    mesh.position.set(x, upperWingY, upperWingLEZ);
    exterior.add(mesh);

    const len = upperChord * (endRatio - startRatio);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(span - 0.02, len - 0.04), matLozengeLower);
    under.rotation.x = Math.PI / 2;
    under.position.set(x, upperWingY - 0.018, upperWingLEZ + upperChord * ((startRatio + endRatio) / 2));
    exterior.add(under);
  };

  // Center section with cockpit cutout at trailing edge
  addUpperWingSegment(0.84, 0.0, 0.80, 0);

  // Inner full-chord panels
  const uInnerSpan = aileronStartX - 0.42;
  const uInnerMidX = 0.42 + uInnerSpan / 2;
  addUpperWingSegment(uInnerSpan, 0, 1, -uInnerMidX);
  addUpperWingSegment(uInnerSpan, 0, 1, uInnerMidX);

  // Outer forward panels ahead of ailerons
  const uOuterSpan = upperHalfSpan - aileronStartX;
  const uOuterMidX = aileronStartX + uOuterSpan / 2;
  addUpperWingSegment(uOuterSpan, 0, 1 - aileronChordRatio, -uOuterMidX);
  addUpperWingSegment(uOuterSpan, 0, 1 - aileronChordRatio, uOuterMidX);

  // Wingtip trailing edge caps outside ailerons
  addUpperWingSegment(0.10, 1 - aileronChordRatio, 1, -(upperHalfSpan - 0.05));
  addUpperWingSegment(0.10, 1 - aileronChordRatio, 1, upperHalfSpan - 0.05);

  // Upper wing ailerons (with characteristic Fokker horn balance; +X rotation moves trailing edge DOWN)
  const aileronGeo = createThickAirfoilGeometry(
    aileronSpan - 0.03,
    upperChord,
    upperThickness,
    1 - aileronChordRatio,
    1
  );

  const buildAileron = (side: -1 | 1) => {
    const aileron = new THREE.Group();
    aileron.name = side < 0 ? 'aileron_L' : 'aileron_R';
    aileron.position.set(side * (aileronStartX + aileronSpan / 2), upperWingY, upperWingLEZ + aileronHingeZOffset);
    aileron.add(new THREE.Mesh(aileronGeo, matLozengeUpper));

    // Horn balance tab projecting slightly forward at outer tip
    const horn = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.22), matLozengeUpper);
    horn.position.set(side * (aileronSpan / 2 - 0.06), 0.02, -0.08);
    aileron.add(horn);

    exterior.add(aileron);
  };
  buildAileron(-1);
  buildAileron(1);

  // Upper wing Balkenkreuz markings, 5 mm above the curved top surface. The back of each cross is on
  // the aileron, so it moves with it.
  const upperCrossZ = upperWingLEZ + upperChord * 0.46;
  const hingeZ = upperWingLEZ + aileronHingeZOffset;
  for (const side of [-1, 1] as const) {
    const aileron = exterior.getObjectByName(side < 0 ? 'aileron_L' : 'aileron_R')!;
    addBalkenkreuz(
      exterior,
      1.12,
      (u, v) => {
        const z = upperCrossZ + v;
        const y = upperWingY + airfoilUpper((z - upperWingLEZ) / upperChord, upperChord, upperThickness) + 0.005;
        return new THREE.Vector3(side * 3.35 + u, y, z);
      },
      matMarkBlack,
      matMarkWhite,
      { at: hingeZ - upperCrossZ, parent: aileron, origin: aileron.position.clone() }
    );
  }

  // -------------------------------------------------------------------------
  // 5. LOWER WING (7.00 m span, shorter & narrower, no ailerons, flat)
  // -------------------------------------------------------------------------
  const lowerGeo = createThickAirfoilGeometry(lowerSpan, lowerChord, lowerThickness, 0, 1);
  const lowerWing = new THREE.Mesh(lowerGeo, matLozengeUpper);
  lowerWing.position.set(0, lowerWingY, lowerWingLEZ);
  exterior.add(lowerWing);

  const lowerUnder = new THREE.Mesh(new THREE.PlaneGeometry(lowerSpan - 0.04, lowerChord - 0.06), matLozengeLower);
  lowerUnder.rotation.x = Math.PI / 2;
  lowerUnder.position.set(0, lowerWingY - 0.015, lowerWingLEZ + lowerChord * 0.5);
  exterior.add(lowerUnder);

  // Lower wing underside Balkenkreuz markings, 5 mm below the flat under-skin
  for (const side of [-1, 1] as const) {
    addBalkenkreuz(
      exterior,
      0.92,
      (u, v) => new THREE.Vector3(side * 2.55 + u, lowerWingY - 0.015 - 0.005, lowerWingLEZ + lowerChord * 0.48 + v),
      matMarkBlack,
      matMarkWhite
    );
  }

  // -------------------------------------------------------------------------
  // 6. ICONIC N-SHAPED INTERPLANE & CABANE STRUTS + BRACING WIRES
  // -------------------------------------------------------------------------
  const uFrontZ = upperWingLEZ + upperChord * 0.24;
  const uRearZ = upperWingLEZ + upperChord * 0.68;
  const lFrontZ = lowerWingLEZ + lowerChord * 0.24;
  const lRearZ = lowerWingLEZ + lowerChord * 0.68;

  for (const side of [-1, 1] as const) {
    // Interplane N-struts (slanted slightly outward from lower wing to wider upper wing)
    const pUF = new THREE.Vector3(side * 2.85, upperWingY, uFrontZ);
    const pUR = new THREE.Vector3(side * 2.85, upperWingY, uRearZ);
    const pLF = new THREE.Vector3(side * 2.48, lowerWingY + 0.04, lFrontZ);
    const pLR = new THREE.Vector3(side * 2.48, lowerWingY + 0.04, lRearZ);

    addStrut(exterior, pLF, pUF, 0.018, 0.036, matOlive);
    addStrut(exterior, pLR, pUR, 0.018, 0.036, matOlive);
    addStrut(exterior, pLF, pUR, 0.016, 0.032, matOlive); // N-strut diagonal member

    // Cabane N-struts supporting upper wing above fuselage
    const pCFTop = new THREE.Vector3(side * 0.46, upperWingY, uFrontZ);
    const pCRTop = new THREE.Vector3(side * 0.46, upperWingY, uRearZ - 0.14);
    const pCFBot = new THREE.Vector3(side * 0.36, 0.36, -0.34);
    const pCRBot = new THREE.Vector3(side * 0.36, 0.36, 0.44);

    addStrut(exterior, pCFBot, pCFTop, 0.015, 0.026, matOlive);
    addStrut(exterior, pCRBot, pCRTop, 0.015, 0.026, matOlive);
    addStrut(exterior, pCFBot, pCRTop, 0.014, 0.022, matOlive);
  }

  // Forward cabane cross-bracing wires
  addWire(
    exterior,
    new THREE.Vector3(-0.36, 0.36, -0.34),
    new THREE.Vector3(0.46, upperWingY, uFrontZ),
    matDarkMetal
  );
  addWire(
    exterior,
    new THREE.Vector3(0.36, 0.36, -0.34),
    new THREE.Vector3(-0.46, upperWingY, uFrontZ),
    matDarkMetal
  );

  // -------------------------------------------------------------------------
  // 7. TAILPLANE, ELEVATORS, FIN & COMMA-SHAPED RUDDER
  // -------------------------------------------------------------------------
  const tailY = 0.28;
  const tailHingeZ = 4.10;
  const tailHalfSpan = 1.38;

  // Triangular swept horizontal stabilizer
  const hStabShape = new THREE.Shape();
  hStabShape.moveTo(0, -1.05);
  hStabShape.lineTo(0.28, -1.05);
  hStabShape.lineTo(tailHalfSpan, -0.14);
  hStabShape.lineTo(tailHalfSpan, 0.0);
  hStabShape.lineTo(-tailHalfSpan, 0.0);
  hStabShape.lineTo(-tailHalfSpan, -0.14);
  hStabShape.lineTo(-0.28, -1.05);
  hStabShape.closePath();

  const hStabGeo = new THREE.ExtrudeGeometry(hStabShape, { depth: 0.06, bevelEnabled: false });
  hStabGeo.rotateX(Math.PI / 2);
  hStabGeo.translate(0, 0.03, 0);
  const hStab = new THREE.Mesh(hStabGeo, matWhite);
  hStab.position.set(0, tailY, tailHingeZ);
  exterior.add(hStab);

  // Tailplane under-struts & bracing wires
  for (const side of [-1, 1] as const) {
    addStrut(
      exterior,
      new THREE.Vector3(side * 0.06, -0.16, 3.85),
      new THREE.Vector3(side * 0.92, tailY - 0.02, 3.96),
      0.012,
      0.018,
      matWhite
    );
    addWire(
      exterior,
      new THREE.Vector3(0, tailY + 0.56, 3.96),
      new THREE.Vector3(side * 0.92, tailY + 0.02, 3.96),
      matDarkMetal
    );
  }

  // Elevators (left & right with horn tips; +X rotation moves trailing edge DOWN)
  const buildElevator = (side: -1 | 1) => {
    const elev = new THREE.Group();
    elev.name = side < 0 ? 'elevator_L' : 'elevator_R';
    elev.position.set(0, tailY, tailHingeZ);

    const eShape = new THREE.Shape();
    const xIn = side * 0.10;
    const xOut = side * tailHalfSpan;
    const xHorn = side * (tailHalfSpan + 0.14);
    if (side > 0) {
      eShape.moveTo(xIn, 0.01);
      eShape.lineTo(xOut, 0.01);
      eShape.lineTo(xOut, -0.16);
      eShape.lineTo(xHorn, -0.12);
      eShape.lineTo(xHorn, 0.36);
      eShape.lineTo(xIn + 0.04, 0.48);
    } else {
      eShape.moveTo(xOut, 0.01);
      eShape.lineTo(xIn, 0.01);
      eShape.lineTo(xIn - 0.04, 0.48);
      eShape.lineTo(xHorn, 0.36);
      eShape.lineTo(xHorn, -0.12);
      eShape.lineTo(xOut, -0.16);
    }
    eShape.closePath();

    const eGeo = new THREE.ExtrudeGeometry(eShape, { depth: 0.048, bevelEnabled: false });
    eGeo.rotateX(Math.PI / 2);
    eGeo.translate(0, 0.024, 0);
    elev.add(new THREE.Mesh(eGeo, matWhite));
    exterior.add(elev);
  };
  buildElevator(-1);
  buildElevator(1);

  // Small triangular dorsal fin
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.86, 0);
  finShape.lineTo(0.86, 0.56);
  finShape.lineTo(0.32, 0.24);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.055, bevelEnabled: false });
  finGeo.translate(-0.86, 0, -0.0275);
  finGeo.rotateY(-Math.PI / 2);
  const finMesh = new THREE.Mesh(finGeo, matWhite);
  finMesh.position.set(0, tailY, 4.10);
  exterior.add(finMesh);

  // Characteristic Fokker comma-shaped balanced rudder (pivoted at z = 4.12; +Y moves trailing edge to +X)
  const rudder = new THREE.Group();
  rudder.name = 'rudder';
  rudder.position.set(0, tailY + 0.04, 4.12);
  exterior.add(rudder);

  const rudShape = new THREE.Shape();
  rudShape.moveTo(0.0, -0.34);
  rudShape.lineTo(0.38, -0.30);
  rudShape.lineTo(0.62, -0.10);
  rudShape.lineTo(0.69, 0.24);
  rudShape.lineTo(0.60, 0.62);
  rudShape.lineTo(0.36, 0.80);
  rudShape.lineTo(-0.14, 0.78); // forward balance horn over fin
  rudShape.lineTo(-0.18, 0.56);
  rudShape.lineTo(0.0, 0.52);
  rudShape.closePath();

  const rudGeo = new THREE.ExtrudeGeometry(rudShape, { depth: 0.048, bevelEnabled: false });
  rudGeo.translate(0, 0, -0.024);
  rudGeo.rotateY(-Math.PI / 2);
  rudder.add(new THREE.Mesh(rudGeo, matWhite));

  // Rudder Balkenkreuz on both sides, 5 mm off the rudder's faces
  for (const side of [-1, 1] as const) {
    addBalkenkreuz(
      rudder,
      0.42,
      (u, v) => new THREE.Vector3(side * (0.024 + 0.005), 0.24 + v, 0.34 + u),
      matMarkBlack,
      matMarkWhite
    );
  }

  // -------------------------------------------------------------------------
  // 8. LANDING GEAR WITH AXLE SUB-WING & TAIL SKID
  // -------------------------------------------------------------------------
  // Wheel radius 0.36 m, axle at y = -1.19 => bottom at y = -1.55 (total height 1.20 - (-1.55) = 2.75 m)
  const axleY = -1.19;
  const axleZ = -0.52;
  const wheelRadius = 0.36;
  const wheelTrackHalf = 0.84;

  // Iconic Fokker airfoil-shaped axle sub-wing between the wheels
  const axleWingGeo = createThickAirfoilGeometry(wheelTrackHalf * 2 - 0.14, 0.42, 0.11, 0, 1);
  const axleWing = new THREE.Mesh(axleWingGeo, matRed);
  axleWing.position.set(0, axleY - 0.02, axleZ - 0.16);
  exterior.add(axleWing);

  // Steel axle inside fairing
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, wheelTrackHalf * 2 + 0.12, 8), matDarkMetal);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0, axleY, axleZ);
  exterior.add(axle);

  for (const side of [-1, 1] as const) {
    const pAxleF = new THREE.Vector3(side * (wheelTrackHalf - 0.12), axleY, axleZ - 0.06);
    const pAxleR = new THREE.Vector3(side * (wheelTrackHalf - 0.12), axleY, axleZ + 0.08);
    const pFuseF = new THREE.Vector3(side * 0.36, -0.45, -1.18);
    const pFuseR = new THREE.Vector3(side * 0.36, -0.45, -0.04);

    addStrut(exterior, pAxleF, pFuseF, 0.02, 0.038, matRed);
    addStrut(exterior, pAxleR, pFuseR, 0.02, 0.038, matRed);

    // Wheel
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(side * wheelTrackHalf, axleY, axleZ);

    const tyre = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius - 0.055, 0.055, 8, 16), matRubber);
    tyre.rotation.y = Math.PI / 2;
    wheelGroup.add(tyre);

    const discOut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, wheelRadius - 0.04, 0.045, 14), matRed);
    discOut.rotation.z = -Math.PI / 2;
    discOut.position.x = 0.022;
    wheelGroup.add(discOut);

    const discIn = new THREE.Mesh(new THREE.CylinderGeometry(0.04, wheelRadius - 0.04, 0.045, 14), matWhite);
    discIn.rotation.z = Math.PI / 2;
    discIn.position.x = -0.022;
    wheelGroup.add(discIn);

    exterior.add(wheelGroup);
  }

  // Undercarriage front cross-bracing wires
  addWire(
    exterior,
    new THREE.Vector3(-0.36, -0.45, -1.18),
    new THREE.Vector3(wheelTrackHalf - 0.12, axleY, axleZ - 0.06),
    matDarkMetal
  );
  addWire(
    exterior,
    new THREE.Vector3(0.36, -0.45, -1.18),
    new THREE.Vector3(-(wheelTrackHalf - 0.12), axleY, axleZ - 0.06),
    matDarkMetal
  );

  // Tail skid: short, so the plane sits about 11.5° nose-up on the ground
  addStrut(exterior, new THREE.Vector3(0, -0.2, 3.62), new THREE.Vector3(0, -0.6, 3.96), 0.022, 0.028, matWood);
  addStrut(exterior, new THREE.Vector3(0, -0.22, 3.42), new THREE.Vector3(0, -0.4, 3.8), 0.014, 0.014, matDarkMetal);

  // Small windscreen visible from outside
  const extWsFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.17, 0.018), matAluminium);
  extWsFrame.position.set(0, 0.56, 0.88);
  extWsFrame.rotation.x = -0.45;
  exterior.add(extWsFrame);

  const extWsGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.13), matGlass);
  extWsGlass.position.set(0, 0.56, 0.886);
  extWsGlass.rotation.x = -0.45;
  exterior.add(extWsGlass);

  // =========================================================================
  // PILOT EYE POSITION
  // =========================================================================
  const eye = new THREE.Object3D();
  eye.name = 'eye';
  eye.position.set(0, 0.72, 1.30);
  root.add(eye);
  exterior.add(buildPilot(eye.position, 0x3b2d22));

  // =========================================================================
  // COCKPIT GROUP (SEPARATE FROM EXTERIOR)
  // =========================================================================
  const cockpit = new THREE.Group();
  cockpit.name = 'cockpit';
  root.add(cockpit);

  // Solid cockpit tub (floor, walls, front & rear bulkheads so ground cannot be seen)
  const ckFloor = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 1.34), matWood);
  ckFloor.position.set(0, -0.38, 1.18);
  cockpit.add(ckFloor);

  const ckWallL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.82, 1.34), matOlive);
  ckWallL.position.set(-0.34, 0.01, 1.18);
  cockpit.add(ckWallL);

  const ckWallR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.82, 1.34), matOlive);
  ckWallR.position.set(0.34, 0.01, 1.18);
  cockpit.add(ckWallR);

  const ckFrontBulkhead = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.82, 0.05), matAluminium);
  ckFrontBulkhead.position.set(0, 0.01, 0.52);
  cockpit.add(ckFrontBulkhead);

  const ckRearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.82, 0.05), matWood);
  ckRearBulkhead.position.set(0, 0.01, 1.84);
  cockpit.add(ckRearBulkhead);

  // Welded steel-tube Fokker fuselage frame visible along cockpit walls
  for (const side of [-1, 1] as const) {
    const x = side * 0.315;
    addStrut(cockpit, new THREE.Vector3(x, 0.35, 0.56), new THREE.Vector3(x, 0.35, 1.78), 0.014, 0.014, matDarkMetal);
    addStrut(cockpit, new THREE.Vector3(x, -0.34, 0.56), new THREE.Vector3(x, -0.34, 1.78), 0.014, 0.014, matDarkMetal);
    addStrut(cockpit, new THREE.Vector3(x, -0.34, 0.65), new THREE.Vector3(x, 0.35, 1.38), 0.012, 0.012, matDarkMetal);
  }

  // Forward coaming & leather rim
  const ckCoaming = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.12, 0.36), matRed);
  ckCoaming.position.set(0, 0.43, 0.72);
  cockpit.add(ckCoaming);

  const ckPad = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.04, 6, 12, Math.PI), matLeather);
  ckPad.rotation.x = Math.PI / 2;
  ckPad.position.set(0, 0.40, 1.38);
  cockpit.add(ckPad);

  // Instrument panel with CanvasTexture dials
  const panelTex = createInstrumentPanelTexture();
  const matPanel = new THREE.MeshStandardMaterial({
    color: panelTex ? 0xffffff : 0x3d3c38,
    map: panelTex,
    roughness: 0.6,
    metalness: 0.15,
    flatShading: true,
  });
  const instPanel = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.30, 0.03), matPanel);
  instPanel.position.set(0, 0.25, 0.80);
  instPanel.rotation.x = -0.10;
  cockpit.add(instPanel);

  // Twin Spandau gun breeches inside cockpit
  for (const gx of [-0.14, 0.14]) {
    const breech = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.10, 0.28), matDarkMetal);
    breech.position.set(gx, 0.51, 0.74);
    cockpit.add(breech);
  }

  // Ring-and-bead / telescopic gunsight
  const sightBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), matDarkMetal);
  sightBar.rotation.x = Math.PI / 2;
  sightBar.position.set(0, 0.60, 0.68);
  cockpit.add(sightBar);

  const sightRing = new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.004, 6, 12), matBrass);
  sightRing.position.set(0, 0.65, 0.78);
  cockpit.add(sightRing);

  // Windscreen frame & glass
  const wsTop = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.02), matAluminium);
  wsTop.position.set(0, 0.63, 0.84);
  cockpit.add(wsTop);

  const wsL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.17, 0.02), matAluminium);
  wsL.position.set(-0.16, 0.56, 0.87);
  wsL.rotation.x = -0.45;
  cockpit.add(wsL);

  const wsR = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.17, 0.02), matAluminium);
  wsR.position.set(0.16, 0.56, 0.87);
  wsR.rotation.x = -0.45;
  cockpit.add(wsR);

  const wsGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.15), matGlass);
  wsGlass.position.set(0, 0.56, 0.875);
  wsGlass.rotation.x = -0.45;
  cockpit.add(wsGlass);

  // Control stick with Fokker twin-handle grip
  const stickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.58, 6), matDarkMetal);
  stickShaft.position.set(0, -0.06, 1.04);
  stickShaft.rotation.x = 0.10;
  cockpit.add(stickShaft);

  const stickBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.025), matDarkMetal);
  stickBar.position.set(0, 0.22, 1.07);
  cockpit.add(stickBar);

  for (const side of [-1, 1] as const) {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.11, 6), matWood);
    handle.position.set(side * 0.085, 0.26, 1.07);
    cockpit.add(handle);
  }

  // Rudder bar
  const rudderBar = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.03, 0.04), matDarkMetal);
  rudderBar.position.set(0, -0.30, 0.68);
  cockpit.add(rudderBar);

  // Pilot seat
  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.42), matLeather);
  seatBase.position.set(0, -0.24, 1.38);
  cockpit.add(seatBase);

  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.06), matLeather);
  seatBack.position.set(0, 0.02, 1.58);
  seatBack.rotation.x = -0.14;
  cockpit.add(seatBack);

  // =========================================================================
  // DAMAGE ZONES (invisible hitboxes)
  // =========================================================================
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const addHitbox = (name: string, sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), hitMat);
    box.name = name;
    box.position.set(x, y, z);
    root.add(box);
  };

  addHitbox('hit_engine', 0.85, 0.95, 1.1, 0, 0.02, -1.4);
  addHitbox('hit_pilot', 0.5, 0.8, 0.6, 0, 0.28, 1.28);
  addHitbox('hit_fuel', 0.74, 0.72, 0.62, 0, 0.0, -0.08);
  {
    const wingHit = stackedWingHit('hit_wing_L', 2, 4.1, 1.8, 1.9, hitMat, 0.45);
    wingHit.position.set(-2.42, 0.35, 0.45);
    root.add(wingHit);
  }
  {
    const wingHit = stackedWingHit('hit_wing_R', 2, 4.1, 1.8, 1.9, hitMat, 0.45);
    wingHit.position.set(2.42, 0.35, 0.45);
    root.add(wingHit);
  }
  addHitbox('hit_tail', 2.9, 1.3, 1.3, 0, 0.36, 4.25);
  addHitbox('hit_fuselage', 0.85, 0.95, 5.2, 0, 0.0, 1.45);

  return root;
}


