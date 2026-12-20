import * as THREE from 'three';
import { stackedWingHit } from './parts';
import { buildGunnerFigure, buildPilot } from './biplaneParts';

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
  return isUpper ? yc + yt : yc - yt * 0.55;
}

function createAirfoilGeometry(
  span: number,
  chord: number,
  thickness: number,
  chordStartRatio = 0,
  chordEndRatio = 1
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
  addStrut(parent, p1, p2, 0.008, 0.008, material);
}

function createConformedDiscGeometry(
  radius: number,
  chord: number,
  thickness: number,
  isUpper: boolean,
  zCenterOnChord: number,
  surfaceOffset: number
): THREE.BufferGeometry {
  const rings = 5;
  const segs = 24;
  const positions: number[] = [];
  const indices: number[] = [];

  const yAt = (dz: number) =>
    sampleAirfoilY((zCenterOnChord + dz) / chord, chord, thickness, isUpper) +
    (isUpper ? surfaceOffset : -surfaceOffset);

  // Center vertex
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

  // Inner fan
  for (let s = 0; s < segs; s++) {
    const next = (s + 1) % segs;
    if (isUpper) {
      indices.push(0, 1 + next, 1 + s);
    } else {
      indices.push(0, 1 + s, 1 + next);
    }
  }

  // Outer rings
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

function createWingRoundel(
  outerRadius: number,
  chord: number,
  thickness: number,
  isUpper: boolean,
  zCenterOnChord: number,
  matBlue: THREE.Material,
  matWhite: THREE.Material,
  matRed: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const layers: [number, THREE.Material, number][] = [
    [outerRadius * 1.05, matWhite, 0.005],
    [outerRadius, matBlue, 0.006],
    [outerRadius * 0.56, matWhite, 0.007],
    [outerRadius * 0.30, matRed, 0.008],
  ];
  for (const [rad, mat, off] of layers) {
    const geo = createConformedDiscGeometry(rad, chord, thickness, isUpper, zCenterOnChord, off);
    group.add(new THREE.Mesh(geo, mat));
  }
  return group;
}

function createNightRoundel(
  outerRadius: number,
  matBlue: THREE.Material,
  matWhite: THREE.Material,
  matRed: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const segs = 24;

  const border = new THREE.Mesh(new THREE.CircleGeometry(outerRadius * 1.05, segs), matWhite);
  border.rotation.x = -Math.PI / 2;
  group.add(border);

  const blue = new THREE.Mesh(new THREE.CircleGeometry(outerRadius, segs), matBlue);
  blue.rotation.x = -Math.PI / 2;
  blue.position.y = 0.001;
  group.add(blue);

  const white = new THREE.Mesh(new THREE.CircleGeometry(outerRadius * 0.56, segs), matWhite);
  white.rotation.x = -Math.PI / 2;
  white.position.y = 0.002;
  group.add(white);

  const red = new THREE.Mesh(new THREE.CircleGeometry(outerRadius * 0.30, segs), matRed);
  red.rotation.x = -Math.PI / 2;
  red.position.y = 0.003;
  group.add(red);

  return group;
}

function createBomberPanelTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#472b18';
  ctx.fillRect(0, 0, 512, 256);

  const drawDial = (cx: number, cy: number, r: number, needle: number, label: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = '#9e803b';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#181818';
    ctx.fill();
    ctx.strokeStyle = '#e6dec8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needle) * (r - 6), cy + Math.sin(needle) * (r - 6));
    ctx.stroke();
    ctx.fillStyle = '#d4cbb8';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + r * 0.58);
  };

  // Dual engine gauges + flight instruments
  drawDial(75, 85, 34, -2.0, 'ASI');
  drawDial(160, 85, 34, -1.3, 'ALT');
  drawDial(256, 85, 38, 0.3, 'COMP');
  drawDial(352, 85, 34, -0.7, 'RPM L');
  drawDial(437, 85, 34, -0.7, 'RPM R');
  drawDial(120, 185, 28, -0.9, 'OIL L');
  drawDial(210, 185, 28, -0.9, 'OIL R');
  drawDial(302, 185, 28, -1.4, 'TEMP L');
  drawDial(392, 185, 28, -1.4, 'TEMP R');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHandleyPageO400(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'HandleyPageO400';

  // --- Materials (NIVO dark night-bomber green scheme) ---
  const matNIVO = new THREE.MeshStandardMaterial({
    color: 0x353e2c,
    roughness: 0.8,
    metalness: 0.05,
    flatShading: true,
  });
  const matDarkGreen = new THREE.MeshStandardMaterial({
    color: 0x2b3324,
    roughness: 0.82,
    metalness: 0.05,
    flatShading: true,
  });
  const matAluminium = new THREE.MeshStandardMaterial({
    color: 0x8e969c,
    roughness: 0.42,
    metalness: 0.68,
    flatShading: true,
  });
  const matDarkMetal = new THREE.MeshStandardMaterial({
    color: 0x26292d,
    roughness: 0.48,
    metalness: 0.75,
    flatShading: true,
  });
  const matExhaust = new THREE.MeshStandardMaterial({
    color: 0x47362b,
    roughness: 0.72,
    metalness: 0.5,
    flatShading: true,
  });
  const matWood = new THREE.MeshStandardMaterial({
    color: 0x694024,
    roughness: 0.65,
    metalness: 0.05,
    flatShading: true,
  });
  const matPropWood = new THREE.MeshStandardMaterial({
    color: 0x542c15,
    roughness: 0.46,
    metalness: 0.08,
    flatShading: true,
  });
  const matBrass = new THREE.MeshStandardMaterial({
    color: 0xb08d40,
    roughness: 0.35,
    metalness: 0.8,
    flatShading: true,
  });
  const matLeather = new THREE.MeshStandardMaterial({
    color: 0x3a2013,
    roughness: 0.75,
    metalness: 0.05,
    flatShading: true,
  });
  const matRubber = new THREE.MeshStandardMaterial({
    color: 0x1d1e20,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const matRed = new THREE.MeshStandardMaterial({
    color: 0x992424,
    roughness: 0.72,
    metalness: 0.05,
    flatShading: true,
  });
  const matWhite = new THREE.MeshStandardMaterial({
    color: 0xe0dcd0,
    roughness: 0.75,
    metalness: 0.02,
    flatShading: true,
  });
  const matBlue = new THREE.MeshStandardMaterial({
    color: 0x1c3054,
    roughness: 0.72,
    metalness: 0.05,
    flatShading: true,
  });
  const matBomb = new THREE.MeshStandardMaterial({
    color: 0x424a38,
    roughness: 0.55,
    metalness: 0.35,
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
    color: 0x202020,
    roughness: 0.6,
    metalness: 0.1,
    transparent: true,
    opacity: 0.14,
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
  // Length: 19.16 m (-5.80 nose to +13.36 rudder TE)
  // Wingspan: 30.48 m (upper), 21.34 m (lower)
  // Height: 6.71 m (-3.61 wheel bottom to +3.10 upper wing top)
  const upperSpan = 30.48;
  const upperHalfSpan = upperSpan / 2; // 15.24
  const lowerSpan = 21.34;
  const wingChord = 3.05;
  const wingThickness = 0.34;
  const upperWingY = 2.75;
  const lowerWingY = -0.55;
  const wingLEZ = -0.76; // 1/4 chord at z = 0.0

  // -------------------------------------------------------------------------
  // 1. FUSELAGE (boxy slab-sided heavy bomber hull)
  // -------------------------------------------------------------------------
  // Nose gunner's pulpit (z = -5.80 to -4.35)
  const noseFloor = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.65, 1.45), matNIVO);
  noseFloor.position.set(0, -0.22, -5.08);
  exterior.add(noseFloor);

  const noseTip = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.52, 0.95, 10), matNIVO);
  noseTip.position.set(0, -0.05, -5.42);
  exterior.add(noseTip);

  // Nose Scarff ring + Lewis gun
  const noseRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.035, 6, 14), matDarkMetal);
  noseRing.rotation.x = Math.PI / 2;
  noseRing.position.set(0, 0.52, -5.20);
  exterior.add(noseRing);

  const noseGun = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.15, 8), matDarkMetal);
  noseGun.rotation.x = Math.PI / 2;
  noseGun.position.set(0, 0.72, -5.45);
  exterior.add(noseGun);

  const noseDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 10), matDarkMetal);
  noseDrum.position.set(0, 0.79, -5.20);
  exterior.add(noseDrum);

  const muzzle1 = new THREE.Object3D();
  muzzle1.name = 'muzzle_mg_1';
  muzzle1.position.set(0, 0.72, -6.04);
  root.add(muzzle1);

  // Pilot cockpit bay (z = -4.35 to -2.35) - open top for side-by-side pilots
  const ckExtFloor = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.25, 2.00), matDarkGreen);
  ckExtFloor.position.set(0, -0.45, -3.35);
  exterior.add(ckExtFloor);

  const ckExtSideL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 2.00), matNIVO);
  ckExtSideL.position.set(-0.62, 0.02, -3.35);
  exterior.add(ckExtSideL);

  const ckExtSideR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 2.00), matNIVO);
  ckExtSideR.position.set(0.62, 0.02, -3.35);
  exterior.add(ckExtSideR);

  // Center fuselage / internal bomb bay (z = -2.35 to +3.10)
  const centerHull = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.48, 5.45), matNIVO);
  centerHull.position.set(0, 0.14, 0.38);
  exterior.add(centerHull);

  // Visible bomb racks & 250 lb bombs under center fuselage
  for (let row = 0; row < 2; row++) {
    for (const bx of [-0.32, 0.32]) {
      const bz = -0.35 + row * 1.45;
      const bomb = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.10, 1.15, 8), matBomb);
      bomb.rotation.x = Math.PI / 2;
      bomb.position.set(bx, -0.72, bz);
      exterior.add(bomb);

      const bombNose = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 8), matBomb);
      bombNose.rotation.x = -Math.PI / 2;
      bombNose.position.set(bx, -0.72, bz - 0.70);
      exterior.add(bombNose);
    }
  }

  // Tapered rear fuselage (z = +3.10 to +12.10)
  const buildRearFuselage = () => {
    const z0 = 3.10;
    const z1 = 12.10;
    const w0 = 0.71;
    const w1 = 0.24;
    const yTop0 = 0.88;
    const yTop1 = 0.56;
    const yBot0 = -0.60;
    const yBot1 = -0.10;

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
    const idx = [
      0, 3, 7, 0, 7, 4,
      1, 5, 6, 1, 6, 2,
      0, 4, 5, 0, 5, 1,
      3, 2, 6, 3, 6, 7,
      4, 7, 6, 4, 6, 5,
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    exterior.add(new THREE.Mesh(geo, matNIVO));
  };
  buildRearFuselage();

  // Dorsal gunner's ring & Lewis gun behind wing (z = +4.2)
  const dorsalRing = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.035, 6, 14), matDarkMetal);
  dorsalRing.rotation.x = Math.PI / 2;
  dorsalRing.position.set(0, 0.88, 4.20);
  exterior.add(dorsalRing);

  const dorsalGun = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.15, 8), matDarkMetal);
  dorsalGun.rotation.x = Math.PI / 2 - 0.15;
  dorsalGun.position.set(0, 1.16, 4.55);
  exterior.add(dorsalGun);

  const muzzle2 = new THREE.Object3D();
  muzzle2.name = 'muzzle_mg_2';
  muzzle2.position.set(0, 1.24, 5.12);
  root.add(muzzle2);

  // Fuselage side roundels (aligned to tapered rear fuselage walls, 5 mm outside)
  const fSideAngle = Math.atan2(0.71 - 0.24, 12.10 - 3.10);
  const fXAtZ = (z: number) => 0.71 - ((z - 3.10) / (12.10 - 3.10)) * (0.71 - 0.24);
  const frZ = 7.2;
  const frX = fXAtZ(frZ);

  for (const side of [-1, 1] as const) {
    const fRoundel = createNightRoundel(0.50, matBlue, matWhite, matRed);
    fRoundel.rotation.order = 'YZX';
    fRoundel.rotation.z = -side * (Math.PI / 2);
    fRoundel.rotation.y = -side * fSideAngle;
    fRoundel.position.set(
      side * (frX + 0.005 * Math.cos(fSideAngle)),
      0.16,
      frZ + 0.005 * Math.sin(fSideAngle)
    );
    exterior.add(fRoundel);
  }

  // -------------------------------------------------------------------------
  // 2. TWIN ENGINE NACELLES & 4-BLADE PROPELLERS (Rolls-Royce Eagle VIII)
  // -------------------------------------------------------------------------
  const nacelleX = 3.65;
  const nacelleY = 0.72;
  const propHubZ = -1.78;

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.055);
  bladeShape.lineTo(0.55, -0.11);
  bladeShape.lineTo(1.25, -0.115);
  bladeShape.lineTo(1.52, -0.06);
  bladeShape.lineTo(1.56, 0.0);
  bladeShape.lineTo(1.52, 0.06);
  bladeShape.lineTo(1.25, 0.105);
  bladeShape.lineTo(0.55, 0.085);
  bladeShape.lineTo(0, 0.055);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.028, bevelEnabled: false });
  bladeGeo.translate(0, 0, -0.014);

  const sides: (-1 | 1)[] = [-1, 1];
  for (let i = 0; i < 2; i++) {
    const side = sides[i];
    const nx = side * nacelleX;

    // Streamlined armoured nacelle
    const nacBody = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.08, 2.75), matNIVO);
    nacBody.position.set(nx, nacelleY, -0.25);
    exterior.add(nacBody);

    // Front radiator grille
    const nacRad = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.96, 0.12), matAluminium);
    nacRad.position.set(nx, nacelleY, -1.64);
    exterior.add(nacRad);

    // Tapered rear nacelle cone
    const nacRear = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.35, 8), matNIVO);
    nacRear.rotation.x = Math.PI / 2;
    nacRear.position.set(nx, nacelleY, 1.78);
    exterior.add(nacRear);

    // Exhaust pipes running aft along nacelle sides
    const exPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 2.4, 6), matExhaust);
    exPipe.rotation.x = Math.PI / 2;
    exPipe.position.set(nx + side * 0.50, nacelleY + 0.28, 0.15);
    exterior.add(exPipe);

    const exhaust = new THREE.Object3D();
    exhaust.name = `exhaust_${i + 1}`;
    exhaust.position.set(nx + side * 0.50, nacelleY + 0.28, 1.36);
    root.add(exhaust);

    // Nacelle support struts to upper & lower wings
    addStrut(exterior, new THREE.Vector3(nx - 0.35, lowerWingY, -0.1), new THREE.Vector3(nx - 0.35, upperWingY, -0.1), 0.04, 0.07, matWood);
    addStrut(exterior, new THREE.Vector3(nx + 0.35, lowerWingY, -0.1), new THREE.Vector3(nx + 0.35, upperWingY, -0.1), 0.04, 0.07, matWood);
    addStrut(exterior, new THREE.Vector3(nx - 0.35, lowerWingY, 1.35), new THREE.Vector3(nx - 0.35, upperWingY, 1.35), 0.04, 0.07, matWood);
    addStrut(exterior, new THREE.Vector3(nx + 0.35, lowerWingY, 1.35), new THREE.Vector3(nx + 0.35, upperWingY, 1.35), 0.04, 0.07, matWood);

    // 4-blade tractor propeller
    const prop = new THREE.Group();
    prop.name = `propeller_${i + 1}`;
    prop.position.set(nx, nacelleY + 0.05, propHubZ);
    prop.userData.spin = -1; // Rolls-Royce Eagle VIII anticlockwise from cockpit
    exterior.add(prop);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.14, 0.24, 10), matBrass);
    hub.rotation.x = Math.PI / 2;
    prop.add(hub);

    for (let b = 0; b < 4; b++) {
      const holder = new THREE.Group();
      holder.rotation.z = (b * Math.PI) / 2 + 0.3;
      const blade = new THREE.Mesh(bladeGeo, matPropWood);
      blade.rotation.x = -0.22;
      holder.add(blade);
      prop.add(holder);
    }

    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.56, 24), matPropDisc);
    disc.position.z = -0.02;
    prop.add(disc);
  }

  // -------------------------------------------------------------------------
  // 3. UPPER WING (30.48 m span, overhanging tips & overhanging ailerons)
  // -------------------------------------------------------------------------
  const aileronSpan = 4.60;
  const aileronStartX = upperHalfSpan - aileronSpan - 0.25; // 10.39 to 14.99
  const aileronChordRatio = 0.28;
  const aileronHingeZ = wingLEZ + wingChord * (1 - aileronChordRatio);

  // Inner full-chord upper wing (-10.39 to +10.39)
  const uCenterGeo = createAirfoilGeometry(aileronStartX * 2, wingChord, wingThickness, 0, 1);
  const uCenter = new THREE.Mesh(uCenterGeo, matNIVO);
  uCenter.position.set(0, upperWingY, wingLEZ);
  exterior.add(uCenter);

  // Outer upper wing forward sections ahead of ailerons
  const uOuterSpan = upperHalfSpan - aileronStartX;
  const uOuterMidX = aileronStartX + uOuterSpan / 2;
  const uOuterGeo = createAirfoilGeometry(uOuterSpan, wingChord, wingThickness, 0, 1 - aileronChordRatio);
  for (const side of sides) {
    const seg = new THREE.Mesh(uOuterGeo, matNIVO);
    seg.position.set(side * uOuterMidX, upperWingY, wingLEZ);
    exterior.add(seg);

    // Tip trailing cap
    const capGeo = createAirfoilGeometry(0.25, wingChord, wingThickness, 1 - aileronChordRatio, 1);
    const cap = new THREE.Mesh(capGeo, matNIVO);
    cap.position.set(side * (upperHalfSpan - 0.125), upperWingY, wingLEZ);
    exterior.add(cap);

    // Upper wing RAF roundel (conformed to curved airfoil, 5 mm above upper skin)
    const uRoundelZChord = wingChord * 0.48;
    const r = createWingRoundel(1.28, wingChord, wingThickness, true, uRoundelZChord, matBlue, matWhite, matRed);
    r.position.set(side * 12.2, upperWingY, wingLEZ + uRoundelZChord);
    exterior.add(r);
  }

  // Upper wing ailerons (+X rotation moves trailing edge DOWN)
  const aileronGeo = createAirfoilGeometry(aileronSpan - 0.06, wingChord, wingThickness, 1 - aileronChordRatio, 1);
  for (const side of sides) {
    const aileron = new THREE.Group();
    aileron.name = side < 0 ? 'aileron_L' : 'aileron_R';
    aileron.position.set(side * (aileronStartX + aileronSpan / 2), upperWingY, aileronHingeZ);
    aileron.add(new THREE.Mesh(aileronGeo, matNIVO));
    exterior.add(aileron);
  }

  // -------------------------------------------------------------------------
  // 4. LOWER WING (21.34 m span, shorter than upper wing)
  // -------------------------------------------------------------------------
  const lowerGeo = createAirfoilGeometry(lowerSpan, wingChord, wingThickness, 0, 1);
  const lowerWing = new THREE.Mesh(lowerGeo, matNIVO);
  lowerWing.position.set(0, lowerWingY, wingLEZ);
  exterior.add(lowerWing);

  // Lower wing underside roundels (conformed to lower airfoil skin, 5 mm below)
  const lRoundelZChord = wingChord * 0.48;
  for (const side of sides) {
    const lr = createWingRoundel(1.16, wingChord, wingThickness, false, lRoundelZChord, matBlue, matWhite, matRed);
    lr.position.set(side * 8.4, lowerWingY, wingLEZ + lRoundelZChord);
    exterior.add(lr);
  }

  // -------------------------------------------------------------------------
  // 5. MULTI-BAY INTERPLANE STRUTS, OVERHANG STRUTS & BRACING WIRES
  // -------------------------------------------------------------------------
  const frontSparZ = wingLEZ + wingChord * 0.24;
  const rearSparZ = wingLEZ + wingChord * 0.72;
  const bayXs = [0.75, 3.65, 7.10, 10.35];

  for (const side of sides) {
    for (let b = 0; b < bayXs.length; b++) {
      const sx = side * bayXs[b];
      if (b !== 1) {
        // Nacelle struts already cover bayXs[1]
        addStrut(exterior, new THREE.Vector3(sx, lowerWingY, frontSparZ), new THREE.Vector3(sx, upperWingY, frontSparZ), 0.032, 0.065, matWood);
        addStrut(exterior, new THREE.Vector3(sx, lowerWingY, rearSparZ), new THREE.Vector3(sx, upperWingY, rearSparZ), 0.032, 0.065, matWood);
      }

      // Cross-bay X-bracing wires between adjacent bays
      if (b > 0) {
        const prevX = side * bayXs[b - 1];
        for (const sz of [frontSparZ, rearSparZ]) {
          addWire(exterior, new THREE.Vector3(prevX, lowerWingY + 0.08, sz), new THREE.Vector3(sx, upperWingY - 0.05, sz), matDarkMetal);
          addWire(exterior, new THREE.Vector3(prevX, upperWingY - 0.05, sz), new THREE.Vector3(sx, lowerWingY + 0.08, sz), matDarkMetal);
        }
      }
    }

    // Diagonal overhang support struts from lower wingtip to upper wing overhang
    for (const sz of [frontSparZ, rearSparZ]) {
      addStrut(
        exterior,
        new THREE.Vector3(side * 10.35, lowerWingY + 0.05, sz),
        new THREE.Vector3(side * 13.6, upperWingY - 0.02, sz),
        0.026,
        0.05,
        matWood
      );
    }
  }

  // -------------------------------------------------------------------------
  // 6. BIPLANE BOX TAIL, ELEVATORS & TWIN RUDDERS
  // -------------------------------------------------------------------------
  const tailSpan = 6.80;
  const tailChord = 1.55;
  const tailLEZ = 10.65;
  const tailHingeZ = tailLEZ + tailChord; // 12.20
  const tailLowY = 0.48;
  const tailHighY = 2.05;

  // Lower & upper horizontal stabilizers
  const hStabGeo = createAirfoilGeometry(tailSpan, tailChord, 0.14, 0, 1);
  const hStabLow = new THREE.Mesh(hStabGeo, matNIVO);
  hStabLow.position.set(0, tailLowY, tailLEZ);
  exterior.add(hStabLow);

  const hStabHigh = new THREE.Mesh(hStabGeo, matNIVO);
  hStabHigh.position.set(0, tailHighY, tailLEZ);
  exterior.add(hStabHigh);

  // Tail interplane struts
  for (const tx of [-3.2, -1.6, 1.6, 3.2]) {
    addStrut(exterior, new THREE.Vector3(tx, tailLowY, tailLEZ + 0.35), new THREE.Vector3(tx, tailHighY, tailLEZ + 0.35), 0.022, 0.04, matWood);
    addStrut(exterior, new THREE.Vector3(tx, tailLowY, tailHingeZ - 0.1), new THREE.Vector3(tx, tailHighY, tailHingeZ - 0.1), 0.022, 0.04, matWood);
  }

  // Elevators (left & right on upper tailplane, plus synchronized lower strip; +X rotation moves TE DOWN)
  const elevGeo = new THREE.BoxGeometry(tailSpan / 2 - 0.18, 0.07, 0.92);
  elevGeo.translate(0, 0, 0.46);

  const elevL = new THREE.Group();
  elevL.name = 'elevator_L';
  elevL.position.set(-tailSpan / 4, tailHighY, tailHingeZ);
  elevL.add(new THREE.Mesh(elevGeo, matNIVO));
  exterior.add(elevL);

  const elevR = new THREE.Group();
  elevR.name = 'elevator_R';
  elevR.position.set(tailSpan / 4, tailHighY, tailHingeZ);
  elevR.add(new THREE.Mesh(elevGeo, matNIVO));
  exterior.add(elevR);

  // Twin vertical fins & twin rudders (rudder_1, rudder_2; +Y moves TE towards +X)
  const finPositionsX = [-2.15, 2.15];
  for (let i = 0; i < 2; i++) {
    const fx = finPositionsX[i];
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, tailHighY - tailLowY, 1.35), matNIVO);
    fin.position.set(fx, (tailLowY + tailHighY) / 2, tailLEZ + 0.85);
    exterior.add(fin);

    const rudder = new THREE.Group();
    rudder.name = `rudder_${i + 1}`;
    rudder.position.set(fx, (tailLowY + tailHighY) / 2, tailHingeZ);
    exterior.add(rudder);

    const rudH = tailHighY - tailLowY + 0.18;
    const rudLen = 1.16; // TE at z = 12.20 + 1.16 = 13.36 (total length = 19.16 m)
    const rudMesh = new THREE.Mesh(new THREE.BoxGeometry(0.065, rudH, rudLen), matWhite);
    rudMesh.position.set(0, 0, rudLen / 2);
    rudder.add(rudMesh);

    // RFC vertical stripes on both sides (5 mm outside rudder)
    for (const s of sides) {
      const redStripe = new THREE.Mesh(new THREE.PlaneGeometry(rudLen * 0.33, rudH - 0.04), matRed);
      redStripe.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      redStripe.position.set(s * (0.0325 + 0.005), 0, rudLen * 0.17);
      rudder.add(redStripe);

      const blueStripe = new THREE.Mesh(new THREE.PlaneGeometry(rudLen * 0.33, rudH - 0.04), matBlue);
      blueStripe.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      blueStripe.position.set(s * (0.0325 + 0.005), 0, rudLen * 0.83);
      rudder.add(blueStripe);
    }
  }

  // -------------------------------------------------------------------------
  // 7. QUAD MAIN LANDING GEAR (2 wheels under each nacelle) & TAIL SKID
  // -------------------------------------------------------------------------
  // Wheel radius 0.62 m, axle at y = -2.99 => wheel bottom at y = -3.61 (height = 3.10 - (-3.61) = 6.71 m)
  const axleY = -2.99;
  const axleZ = -0.55;
  const wheelRadius = 0.62;

  for (const side of sides) {
    const nx = side * nacelleX;

    // Axle between twin wheels under each nacelle
    const nacAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.35, 8), matDarkMetal);
    nacAxle.rotation.z = Math.PI / 2;
    nacAxle.position.set(nx, axleY, axleZ);
    exterior.add(nacAxle);

    // Heavy V-struts from nacelle/lower wing to axle
    addStrut(exterior, new THREE.Vector3(nx - 0.35, lowerWingY, -0.75), new THREE.Vector3(nx - 0.35, axleY, axleZ), 0.045, 0.065, matDarkMetal);
    addStrut(exterior, new THREE.Vector3(nx + 0.35, lowerWingY, -0.75), new THREE.Vector3(nx + 0.35, axleY, axleZ), 0.045, 0.065, matDarkMetal);
    addStrut(exterior, new THREE.Vector3(nx - 0.35, lowerWingY, 0.95), new THREE.Vector3(nx - 0.35, axleY, axleZ), 0.04, 0.055, matDarkMetal);
    addStrut(exterior, new THREE.Vector3(nx + 0.35, lowerWingY, 0.95), new THREE.Vector3(nx + 0.35, axleY, axleZ), 0.04, 0.055, matDarkMetal);

    // Diagonal brace strut to fuselage bottom
    addStrut(exterior, new THREE.Vector3(side * 0.68, -0.58, -0.55), new THREE.Vector3(nx - side * 0.45, axleY, axleZ), 0.038, 0.05, matDarkMetal);

    // Pair of large wheels under each nacelle
    for (const wOff of [-0.48, 0.48]) {
      const wheel = new THREE.Group();
      wheel.position.set(nx + wOff, axleY, axleZ);

      const tyre = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius - 0.10, 0.10, 8, 16), matRubber);
      tyre.rotation.y = Math.PI / 2;
      wheel.add(tyre);

      const disc = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius - 0.08, wheelRadius - 0.08, 0.11, 14), matNIVO);
      disc.rotation.z = Math.PI / 2;
      wheel.add(disc);

      exterior.add(wheel);
    }
  }

  // Heavy tail skid
  addStrut(exterior, new THREE.Vector3(0, -0.18, 11.15), new THREE.Vector3(0, -1.15, 11.95), 0.055, 0.075, matWood);
  addStrut(exterior, new THREE.Vector3(0, -0.22, 10.55), new THREE.Vector3(0, -0.72, 11.45), 0.035, 0.035, matDarkMetal);

  // Exterior windscreen
  const extWs = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.32), matGlass);
  extWs.position.set(0, 0.78, -4.18);
  extWs.rotation.x = -0.35;
  exterior.add(extWs);

  // =========================================================================
  // PILOT EYE POSITION (left pilot seat in side-by-side cockpit)
  // =========================================================================
  const eye = new THREE.Object3D();
  eye.name = 'eye';
  eye.position.set(-0.30, 0.92, -3.30);
  root.add(eye);
  exterior.add(buildPilot(eye.position, 0x4b3a28));
  exterior.add(buildPilot(new THREE.Vector3(0.30, 0.92, -3.30), 0x4b3a28, { hideInCockpit: false }));
  exterior.add(buildGunnerFigure(new THREE.Vector3(0, 0.82, -5.28), 'front', 0x4b3a28));
  exterior.add(buildGunnerFigure(new THREE.Vector3(0, 1.18, 4.30), 'rear', 0x4b3a28));

  // =========================================================================
  // COCKPIT GROUP (SEPARATE FROM EXTERIOR)
  // =========================================================================
  const cockpit = new THREE.Group();
  cockpit.name = 'cockpit';
  root.add(cockpit);

  const ckFloor = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.08, 2.05), matWood);
  ckFloor.position.set(0, -0.35, -3.35);
  cockpit.add(ckFloor);

  const ckWallL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 2.05), matWood);
  ckWallL.position.set(-0.62, 0.12, -3.35);
  cockpit.add(ckWallL);

  const ckWallR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 2.05), matWood);
  ckWallR.position.set(0.62, 0.12, -3.35);
  cockpit.add(ckWallR);

  const ckFwdWall = new THREE.Mesh(new THREE.BoxGeometry(1.26, 1.05, 0.06), matWood);
  ckFwdWall.position.set(0, 0.12, -4.35);
  cockpit.add(ckFwdWall);

  const ckRearWall = new THREE.Mesh(new THREE.BoxGeometry(1.26, 1.15, 0.06), matWood);
  ckRearWall.position.set(0, 0.18, -2.35);
  cockpit.add(ckRearWall);

  // Instrument panel
  const panelTex = createBomberPanelTexture();
  const matPanel = new THREE.MeshStandardMaterial({
    color: panelTex ? 0xffffff : 0x472b18,
    map: panelTex,
    roughness: 0.6,
    metalness: 0.12,
    flatShading: true,
  });
  const instPanel = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.42, 0.04), matPanel);
  instPanel.position.set(0, 0.42, -4.15);
  cockpit.add(instPanel);

  // Windscreen frame & glass
  const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.03, 0.03), matBrass);
  wsFrame.position.set(0, 0.92, -4.14);
  cockpit.add(wsFrame);

  const wsGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.32), matGlass);
  wsGlass.position.set(0, 0.78, -4.17);
  wsGlass.rotation.x = -0.35;
  cockpit.add(wsGlass);

  // Dual control wheels & pilot/co-pilot seats
  for (const px of [-0.30, 0.30]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.72, 6), matDarkMetal);
    col.position.set(px, 0.04, -3.72);
    cockpit.add(col);

    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 6, 12), matWood);
    wheel.position.set(px, 0.40, -3.68);
    cockpit.add(wheel);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.46), matLeather);
    seat.position.set(px, -0.18, -3.15);
    cockpit.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.07), matLeather);
    back.position.set(px, 0.12, -2.90);
    cockpit.add(back);
  }

  // Center throttle quadrant (twin engine levers)
  const quad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.26), matDarkMetal);
  quad.position.set(0, 0.12, -3.75);
  cockpit.add(quad);

  // =========================================================================
  // DAMAGE ZONES
  // =========================================================================
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const addHitbox = (name: string, sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), hitMat);
    box.name = name;
    box.position.set(x, y, z);
    root.add(box);
  };

  addHitbox('hit_engine_1', 1.6, 1.4, 3.2, -nacelleX, 0.72, -0.2);
  addHitbox('hit_engine_2', 1.6, 1.4, 3.2, nacelleX, 0.72, -0.2);
  addHitbox('hit_pilot', 1.4, 1.3, 1.8, 0, 0.35, -3.35);
  addHitbox('hit_fuel', 1.5, 1.4, 2.8, 0, 0.15, 0.3);
  {
    const wingHit = stackedWingHit('hit_wing_L', 2, 14.5, 3.8, 3.4, hitMat, 0.8);
    wingHit.position.set(-8.0, 1.1, 0.75);
    root.add(wingHit);
  }
  {
    const wingHit = stackedWingHit('hit_wing_R', 2, 14.5, 3.8, 3.4, hitMat, 0.8);
    wingHit.position.set(8.0, 1.1, 0.75);
    root.add(wingHit);
  }
  addHitbox('hit_tail', 7.2, 2.4, 3.2, 0, 1.25, 11.9);
  addHitbox('hit_fuselage', 1.6, 1.7, 17.5, 0, 0.15, 3.1);
  addHitbox('hit_gunner_1', 1.0, 1.0, 1.2, 0, 0.75, -5.05);
  addHitbox('hit_gunner_2', 1.0, 1.0, 1.2, 0, 0.85, 4.20);

  // =========================================================================
  // DEFENSIVE GUNNER MOUNTS
  // =========================================================================
  const gunner1 = new THREE.Object3D();
  gunner1.name = 'gunner_1';
  gunner1.position.set(0, 1.05, -5.05);
  gunner1.userData = { label: 'Nose Gunner', facing: 'front', yawHalfArc: 85, pitchMin: -35, pitchMax: 70 };
  root.add(gunner1);

  const gunner2 = new THREE.Object3D();
  gunner2.name = 'gunner_2';
  gunner2.position.set(0, 1.20, 4.20);
  gunner2.userData = { label: 'Dorsal Gunner', facing: 'rear', yawHalfArc: 115, pitchMin: -25, pitchMax: 80 };
  root.add(gunner2);

  return root;
}
