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
  const yc = 0.04 * chord * 4 * tc * (1 - tc);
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
  addStrut(parent, p1, p2, 0.007, 0.007, material);
}

function createFlaredCrossGeometry(
  size: number,
  armInnerRatio: number,
  armOuterRatio: number,
  yFn?: (dz: number) => number,
  flipWinding = false
): THREE.BufferGeometry {
  // Builds a subdivided flared Iron Cross (Eisernes Kreuz) in XZ plane, optionally conformed to yFn(dz)
  const h = size / 2;
  const wIn = size * armInnerRatio;
  const wOut = size * armOuterRatio;
  const segs = 6;
  const positions: number[] = [];
  const indices: number[] = [];

  const getY = (dz: number) => (yFn ? yFn(dz) : 0);

  const addQuad = (
    ax: number, az: number,
    bx: number, bz: number,
    cx: number, cz: number,
    dx: number, dz: number
  ) => {
    const base = positions.length / 3;
    positions.push(
      ax, getY(az), az,
      bx, getY(bz), bz,
      cx, getY(cz), cz,
      dx, getY(dz), dz
    );
    if (!flipWinding) {
      indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    } else {
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  };

  // Center square
  addQuad(-wIn, -wIn, wIn, -wIn, wIn, wIn, -wIn, wIn);

  // 4 flared arms: +Z, -Z, +X, -X
  for (let i = 0; i < segs; i++) {
    const f0 = i / segs;
    const f1 = (i + 1) / segs;
    const d0 = wIn + (h - wIn) * f0;
    const d1 = wIn + (h - wIn) * f1;
    const hw0 = wIn + (wOut - wIn) * f0 * f0;
    const hw1 = wIn + (wOut - wIn) * f1 * f1;

    // +Z arm
    addQuad(-hw0, d0, hw0, d0, hw1, d1, -hw1, d1);
    // -Z arm
    addQuad(-hw1, -d1, hw1, -d1, hw0, -d0, -hw0, -d0);
    // +X arm
    addQuad(d0, -hw0, d1, -hw1, d1, hw1, d0, hw0);
    // -X arm
    addQuad(-d1, -hw1, -d0, -hw0, -d0, hw0, -d1, hw1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createCrossPatee(
  size: number,
  matBlack: THREE.Material,
  matWhite: THREE.Material
): THREE.Group {
  // 1917 German Iron Cross with crisp matching white outline, lying in XZ plane facing +Y
  const group = new THREE.Group();
  const whiteGeo = createFlaredCrossGeometry(size * 1.12, 0.175, 0.34);
  group.add(new THREE.Mesh(whiteGeo, matWhite));

  const blackGeo = createFlaredCrossGeometry(size, 0.135, 0.295);
  const blackMesh = new THREE.Mesh(blackGeo, matBlack);
  blackMesh.position.y = 0.0015;
  group.add(blackMesh);

  return group;
}

function createWingCrossPatee(
  size: number,
  chord: number,
  thickness: number,
  isUpper: boolean,
  zCenterOnChord: number,
  matBlack: THREE.Material,
  matWhite: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const yWhite = (dz: number) =>
    sampleAirfoilY((zCenterOnChord + dz) / chord, chord, thickness, isUpper) + (isUpper ? 0.005 : -0.005);
  const yBlack = (dz: number) =>
    sampleAirfoilY((zCenterOnChord + dz) / chord, chord, thickness, isUpper) + (isUpper ? 0.0065 : -0.0065);

  const whiteGeo = createFlaredCrossGeometry(size * 1.12, 0.175, 0.34, yWhite, !isUpper);
  group.add(new THREE.Mesh(whiteGeo, matWhite));

  const blackGeo = createFlaredCrossGeometry(size, 0.135, 0.295, yBlack, !isUpper);
  group.add(new THREE.Mesh(blackGeo, matBlack));

  return group;
}

function createGothaPanelTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#3c3a36';
  ctx.fillRect(0, 0, 512, 256);

  const drawDial = (cx: number, cy: number, r: number, needle: number, label: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = '#1d1d1d';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#ebe5d3';
    ctx.fill();
    ctx.strokeStyle = '#181818';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needle) * (r - 6), cy + Math.sin(needle) * (r - 6));
    ctx.stroke();
    ctx.fillStyle = '#222222';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + r * 0.58);
  };

  drawDial(85, 88, 36, -1.9, 'KM/H');
  drawDial(180, 88, 36, -1.2, 'HOHE');
  drawDial(275, 88, 38, 0.4, 'KOMP');
  drawDial(370, 88, 34, -0.6, 'U/M L');
  drawDial(448, 88, 34, -0.6, 'U/M R');
  drawDial(155, 188, 28, -0.8, 'TEMP L');
  drawDial(256, 188, 28, -0.8, 'TEMP R');
  drawDial(357, 188, 28, -1.5, 'DRUCK');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGothaGV(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'GothaGV';

  // --- Materials (classic 1917 pale sky-blue / light grey-blue Gotha bomber scheme) ---
  const matSkyBlue = new THREE.MeshStandardMaterial({
    color: 0x99b3c2,
    roughness: 0.78,
    metalness: 0.04,
    flatShading: true,
  });
  const matPaleBlue = new THREE.MeshStandardMaterial({
    color: 0xb4cad6,
    roughness: 0.82,
    metalness: 0.02,
    flatShading: true,
  });
  const matBlack = new THREE.MeshStandardMaterial({
    color: 0x1a1b1d,
    roughness: 0.76,
    metalness: 0.06,
    flatShading: true,
  });
  const matWhite = new THREE.MeshStandardMaterial({
    color: 0xe8e4d8,
    roughness: 0.75,
    metalness: 0.02,
    flatShading: true,
  });
  const matAluminium = new THREE.MeshStandardMaterial({
    color: 0x959ea4,
    roughness: 0.4,
    metalness: 0.7,
    flatShading: true,
  });
  const matDarkMetal = new THREE.MeshStandardMaterial({
    color: 0x2a2e33,
    roughness: 0.46,
    metalness: 0.76,
    flatShading: true,
  });
  const matExhaust = new THREE.MeshStandardMaterial({
    color: 0x4b382c,
    roughness: 0.7,
    metalness: 0.52,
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
  const matBomb = new THREE.MeshStandardMaterial({
    color: 0x3f474a,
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
    color: 0x222222,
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
  // Length: 12.36 m (-4.20 nose to +8.16 rudder TE)
  // Wingspan: 23.70 m (upper), 21.90 m (lower)
  // Height: 4.30 m (-2.18 wheel bottom to +2.12 upper wing top)
  const upperSpan = 23.70;
  const upperHalfSpan = upperSpan / 2; // 11.85
  const lowerSpan = 21.90;
  const lowerHalfSpan = lowerSpan / 2; // 10.95
  const upperChord = 2.30;
  const lowerChord = 2.15;
  const wingThickness = 0.22;
  const upperWingY = 1.90;
  const lowerWingY = -0.42;
  const wingLEZ = -0.58; // 1/4 chord at z = 0.0
  const wingSweep = (4.5 * Math.PI) / 180; // characteristic swept-back Gotha wings
  const lowerDihedral = (2.0 * Math.PI) / 180;

  // -------------------------------------------------------------------------
  // 1. FUSELAGE (nose gunner, offset pilot cockpit, dorsal & ventral gun tunnel)
  // -------------------------------------------------------------------------
  // Tapered nose gunner's pulpit (z = -4.20 to -2.85)
  const noseHull = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.88, 1.35), matSkyBlue);
  noseHull.position.set(0, 0.02, -3.52);
  exterior.add(noseHull);

  const noseFront = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.40, 0.88, 8), matSkyBlue);
  noseFront.position.set(0, 0.02, -3.76);
  exterior.add(noseFront);

  // Nose gunner ring + Parabellum MG 14
  const noseRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.03, 6, 14), matDarkMetal);
  noseRing.rotation.x = Math.PI / 2;
  noseRing.position.set(0, 0.50, -3.58);
  exterior.add(noseRing);

  const noseGun = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.05, 8), matDarkMetal);
  noseGun.rotation.x = Math.PI / 2;
  noseGun.position.set(0, 0.68, -3.85);
  exterior.add(noseGun);

  const muzzle1 = new THREE.Object3D();
  muzzle1.name = 'muzzle_mg_1';
  muzzle1.position.set(0, 0.68, -4.39);
  root.add(muzzle1);

  // Pilot cockpit section (z = -2.85 to -1.15) - open top
  const ckExtFloor = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 1.70), matPaleBlue);
  ckExtFloor.position.set(0, -0.35, -2.00);
  exterior.add(ckExtFloor);

  const ckExtSideL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.96, 1.70), matSkyBlue);
  ckExtSideL.position.set(-0.48, 0.04, -2.00);
  exterior.add(ckExtSideL);

  const ckExtSideR = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.96, 1.70), matSkyBlue);
  ckExtSideR.position.set(0.48, 0.04, -2.00);
  exterior.add(ckExtSideR);

  // Center fuselage (z = -1.15 to +2.10)
  const midHull = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.12, 3.25), matSkyBlue);
  midHull.position.set(0, 0.12, 0.48);
  exterior.add(midHull);

  // Under-fuselage external bomb racks (P.u.W. 50 kg / 100 kg bombs)
  for (const bx of [-0.30, 0.0, 0.30]) {
    const bomb = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.08, 1.18, 8), matBomb);
    bomb.rotation.x = Math.PI / 2;
    bomb.position.set(bx, -0.58, 0.25);
    exterior.add(bomb);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.24, 8), matBomb);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(bx, -0.58, -0.46);
    exterior.add(nose);
  }

  // Tapered rear fuselage with recessed ventral gun tunnel (z = +2.10 to +7.10)
  const buildRearFuselage = () => {
    const z0 = 2.10;
    const z1 = 7.10;
    const w0 = 0.54;
    const w1 = 0.12;
    const yTop0 = 0.68;
    const yTop1 = 0.42;
    const yBot0 = -0.44;
    const yBot1 = -0.05;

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
    exterior.add(new THREE.Mesh(geo, matSkyBlue));
  };
  buildRearFuselage();

  // Ventral gun tunnel dark recess on rear underside
  const gunTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 2.35), matDarkMetal);
  gunTunnel.position.set(0, -0.28, 3.85);
  gunTunnel.rotation.x = 0.08;
  exterior.add(gunTunnel);

  // Dorsal gunner ring & Parabellum MG 14 (z = +2.55)
  const dorsalRing = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 6, 14), matDarkMetal);
  dorsalRing.rotation.x = Math.PI / 2;
  dorsalRing.position.set(0, 0.70, 2.55);
  exterior.add(dorsalRing);

  const dorsalGun = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 8), matDarkMetal);
  dorsalGun.rotation.x = Math.PI / 2 - 0.14;
  dorsalGun.position.set(0, 0.96, 2.92);
  exterior.add(dorsalGun);

  const muzzle2 = new THREE.Object3D();
  muzzle2.name = 'muzzle_mg_2';
  muzzle2.position.set(0, 1.03, 3.45);
  root.add(muzzle2);

  // Fuselage side crosses (aligned to tapered rear fuselage walls, 5 mm outside)
  const fSideAngle = Math.atan2(0.54 - 0.12, 7.10 - 2.10);
  const fXAtZ = (z: number) => 0.54 - ((z - 2.10) / (7.10 - 2.10)) * (0.54 - 0.12);
  const fcZ = 4.35;
  const fcX = fXAtZ(fcZ);

  for (const side of [-1, 1] as const) {
    const fCross = createCrossPatee(0.58, matBlack, matWhite);
    fCross.rotation.order = 'YZX';
    fCross.rotation.z = -side * (Math.PI / 2);
    fCross.rotation.y = -side * fSideAngle;
    fCross.position.set(
      side * (fcX + 0.005 * Math.cos(fSideAngle)),
      0.16,
      fcZ + 0.005 * Math.sin(fSideAngle)
    );
    exterior.add(fCross);
  }

  // -------------------------------------------------------------------------
  // 2. TWIN PUSHER ENGINE NACELLES (Mercedes D.IVa, props at REAR)
  // -------------------------------------------------------------------------
  const nacelleX = 2.45;
  const nacelleY = 0.25;
  const propHubZ = 2.10; // pusher propellers spin behind wing trailing edge!

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, -0.05);
  bladeShape.lineTo(0.45, -0.105);
  bladeShape.lineTo(1.15, -0.11);
  bladeShape.lineTo(1.42, -0.055);
  bladeShape.lineTo(1.46, 0.0);
  bladeShape.lineTo(1.42, 0.055);
  bladeShape.lineTo(1.15, 0.10);
  bladeShape.lineTo(0.45, 0.08);
  bladeShape.lineTo(0, 0.05);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.026, bevelEnabled: false });
  bladeGeo.translate(0, 0, -0.013);

  const sides: (-1 | 1)[] = [-1, 1];
  for (let i = 0; i < 2; i++) {
    const side = sides[i];
    const nx = side * nacelleX;

    // Streamlined pusher nacelle
    const nacBody = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.88, 2.75), matSkyBlue);
    nacBody.position.set(nx, nacelleY, 0.35);
    exterior.add(nacBody);

    // Nose radiator fairing
    const nacNose = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.76, 0.22), matAluminium);
    nacNose.position.set(nx, nacelleY, -1.08);
    exterior.add(nacNose);

    // Exposed top of 6-cylinder Mercedes D.IVa inline engine
    const engineTop = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 1.45), matDarkMetal);
    engineTop.position.set(nx, nacelleY + 0.52, 0.15);
    exterior.add(engineTop);

    // Swept exhaust pipe
    const exPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.85, 6), matExhaust);
    exPipe.rotation.x = Math.PI / 2;
    exPipe.position.set(nx + side * 0.42, nacelleY + 0.30, 0.45);
    exterior.add(exPipe);

    const exhaust = new THREE.Object3D();
    exhaust.name = `exhaust_${i + 1}`;
    exhaust.position.set(nx + side * 0.42, nacelleY + 0.30, 1.38);
    root.add(exhaust);

    // Tapered rear nacelle shaft housing to pusher prop
    const rearCone = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.38, 0.42, 8), matAluminium);
    rearCone.rotation.x = Math.PI / 2;
    rearCone.position.set(nx, nacelleY + 0.05, 1.88);
    exterior.add(rearCone);

    // Nacelle struts connecting to lower & upper wings
    addStrut(exterior, new THREE.Vector3(nx - 0.32, lowerWingY, -0.15), new THREE.Vector3(nx - 0.32, upperWingY, -0.15), 0.032, 0.055, matWood);
    addStrut(exterior, new THREE.Vector3(nx + 0.32, lowerWingY, -0.15), new THREE.Vector3(nx + 0.32, upperWingY, -0.15), 0.032, 0.055, matWood);
    addStrut(exterior, new THREE.Vector3(nx - 0.32, lowerWingY, 1.15), new THREE.Vector3(nx - 0.32, upperWingY, 1.15), 0.032, 0.055, matWood);
    addStrut(exterior, new THREE.Vector3(nx + 0.32, lowerWingY, 1.15), new THREE.Vector3(nx + 0.32, upperWingY, 1.15), 0.032, 0.055, matWood);

    // 2-blade pusher propeller (spins at rear of nacelle)
    const prop = new THREE.Group();
    prop.name = `propeller_${i + 1}`;
    prop.position.set(nx, nacelleY + 0.05, propHubZ);
    prop.userData.spin = 1; // clockwise seen from cockpit (pusher Mercedes D.IVa)
    prop.userData.pusher = true;
    exterior.add(prop);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.05, 0.20, 10), matAluminium);
    hub.rotation.x = Math.PI / 2;
    prop.add(hub);

    for (let b = 0; b < 2; b++) {
      const holder = new THREE.Group();
      holder.rotation.z = b * Math.PI + Math.PI / 4;
      const blade = new THREE.Mesh(bladeGeo, matPropWood);
      blade.rotation.x = 0.22;
      holder.add(blade);
      prop.add(holder);
    }

    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.46, 24), matPropDisc);
    disc.position.z = 0.02;
    prop.add(disc);
  }

  // -------------------------------------------------------------------------
  // 3. UPPER WING (23.70 m span, swept outer panels, pusher cutouts, swept ailerons)
  // -------------------------------------------------------------------------
  const centerHalfSpan = 3.15;
  const outerUpperSpan = upperHalfSpan - centerHalfSpan; // 8.70 m per side
  const aileronSpan = 3.25;
  const aileronChordRatio = 0.28;
  const aileronHingeZOff = upperChord * (1 - aileronChordRatio);

  // Straight center section (-3.15 to +3.15)
  const uCenterGeo = createAirfoilGeometry(centerHalfSpan * 2, upperChord, wingThickness, 0, 0.86);
  const uCenter = new THREE.Mesh(uCenterGeo, matSkyBlue);
  uCenter.position.set(0, upperWingY, wingLEZ);
  exterior.add(uCenter);

  // Swept outer upper wing panels + swept ailerons
  const uOuterInnerSpan = outerUpperSpan - aileronSpan - 0.15;
  for (const side of sides) {
    const outerGroup = new THREE.Group();
    outerGroup.position.set(side * centerHalfSpan, upperWingY, wingLEZ);
    // Sweep trailing back (+Z as |X| increases): right (+X) rotates -Y, left (-X) rotates +Y
    outerGroup.rotation.y = -side * wingSweep;
    exterior.add(outerGroup);

    // Full-chord inner portion of swept panel
    const innerGeo = createAirfoilGeometry(uOuterInnerSpan, upperChord, wingThickness, 0, 1);
    const innerMesh = new THREE.Mesh(innerGeo, matSkyBlue);
    innerMesh.position.x = side * (uOuterInnerSpan / 2);
    outerGroup.add(innerMesh);

    // Forward section ahead of aileron
    const fwdAilSpan = outerUpperSpan - uOuterInnerSpan;
    const fwdAilGeo = createAirfoilGeometry(fwdAilSpan, upperChord, wingThickness, 0, 1 - aileronChordRatio);
    const fwdAilMesh = new THREE.Mesh(fwdAilGeo, matSkyBlue);
    fwdAilMesh.position.x = side * (uOuterInnerSpan + fwdAilSpan / 2);
    outerGroup.add(fwdAilMesh);

    // Tip trailing cap
    const tipCapGeo = createAirfoilGeometry(0.15, upperChord, wingThickness, 1 - aileronChordRatio, 1);
    const tipCap = new THREE.Mesh(tipCapGeo, matSkyBlue);
    tipCap.position.x = side * (outerUpperSpan - 0.075);
    outerGroup.add(tipCap);

    // Upper wing Iron Cross (conformed to curved airfoil, 5 mm above top skin)
    const uCrossZChord = upperChord * 0.46;
    const uCross = createWingCrossPatee(1.36, upperChord, wingThickness, true, uCrossZChord, matBlack, matWhite);
    uCross.position.set(side * (outerUpperSpan - 2.1), 0, uCrossZChord);
    outerGroup.add(uCross);

    // Swept aileron (child of outerGroup so local X runs along swept hinge; +X moves TE DOWN)
    const aileron = new THREE.Group();
    aileron.name = side < 0 ? 'aileron_L' : 'aileron_R';
    aileron.position.set(side * (uOuterInnerSpan + aileronSpan / 2), 0, aileronHingeZOff);
    const ailGeo = createAirfoilGeometry(aileronSpan - 0.05, upperChord, wingThickness, 1 - aileronChordRatio, 1);
    aileron.add(new THREE.Mesh(ailGeo, matSkyBlue));

    // Overhanging horn balance at tip
    const horn = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.36), matSkyBlue);
    horn.position.set(side * (aileronSpan / 2 - 0.14), 0.03, -0.14);
    aileron.add(horn);
    outerGroup.add(aileron);
  }

  // -------------------------------------------------------------------------
  // 4. LOWER WING (21.90 m span, swept outer panels, 2 deg dihedral)
  // -------------------------------------------------------------------------
  const lCenterGeo = createAirfoilGeometry(centerHalfSpan * 2, lowerChord, wingThickness * 0.92, 0, 0.84);
  const lCenter = new THREE.Mesh(lCenterGeo, matSkyBlue);
  lCenter.position.set(0, lowerWingY, wingLEZ + 0.08);
  exterior.add(lCenter);

  const outerLowerSpan = lowerHalfSpan - centerHalfSpan; // 7.80 m per side
  for (const side of sides) {
    const lGroup = new THREE.Group();
    lGroup.position.set(side * centerHalfSpan, lowerWingY, wingLEZ + 0.08);
    lGroup.rotation.y = -side * wingSweep;
    lGroup.rotation.z = side * lowerDihedral;
    exterior.add(lGroup);

    const lGeo = createAirfoilGeometry(outerLowerSpan, lowerChord, wingThickness * 0.92, 0, 1);
    const lMesh = new THREE.Mesh(lGeo, matSkyBlue);
    lMesh.position.x = side * (outerLowerSpan / 2);
    lGroup.add(lMesh);

    // Underside cross (conformed to lower airfoil skin, 5 mm below)
    const lCrossZChord = lowerChord * 0.48;
    const lCross = createWingCrossPatee(1.20, lowerChord, wingThickness * 0.92, false, lCrossZChord, matBlack, matWhite);
    lCross.position.set(side * (outerLowerSpan - 1.8), 0, lCrossZChord);
    lGroup.add(lCross);
  }

  // -------------------------------------------------------------------------
  // 5. INTERPLANE STRUTS, CABANE STRUTS & BRACING WIRES
  // -------------------------------------------------------------------------
  const strutBays = [0.58, 2.45, 5.40, 8.20, 10.60];
  const sweepZ = (absX: number) => Math.max(0, absX - centerHalfSpan) * Math.sin(wingSweep);
  const lowerYAt = (absX: number) => lowerWingY + Math.max(0, absX - centerHalfSpan) * Math.sin(lowerDihedral);

  for (const side of sides) {
    for (let b = 0; b < strutBays.length; b++) {
      const absX = strutBays[b];
      const sx = side * absX;
      const szF = wingLEZ + 0.52 + sweepZ(absX);
      const szR = wingLEZ + 1.56 + sweepZ(absX);
      const ly = lowerYAt(absX);

      if (b !== 1) {
        // Bay 1 has engine nacelle struts
        addStrut(exterior, new THREE.Vector3(sx, b === 0 ? 0.65 : ly, szF), new THREE.Vector3(sx, upperWingY, szF), 0.025, 0.05, matWood);
        addStrut(exterior, new THREE.Vector3(sx, b === 0 ? 0.65 : ly, szR), new THREE.Vector3(sx, upperWingY, szR), 0.025, 0.05, matWood);
      }

      if (b > 0) {
        const prevAbsX = strutBays[b - 1];
        const prevX = side * prevAbsX;
        const prevZF = wingLEZ + 0.52 + sweepZ(prevAbsX);
        const prevZR = wingLEZ + 1.56 + sweepZ(prevAbsX);
        const prevLY = b === 1 ? 0.65 : lowerYAt(prevAbsX);

        addWire(exterior, new THREE.Vector3(prevX, prevLY, prevZF), new THREE.Vector3(sx, upperWingY, szF), matDarkMetal);
        addWire(exterior, new THREE.Vector3(prevX, upperWingY, prevZF), new THREE.Vector3(sx, ly, szF), matDarkMetal);
        addWire(exterior, new THREE.Vector3(prevX, prevLY, prevZR), new THREE.Vector3(sx, upperWingY, szR), matDarkMetal);
        addWire(exterior, new THREE.Vector3(prevX, upperWingY, prevZR), new THREE.Vector3(sx, ly, szR), matDarkMetal);
      }
    }
  }

  // -------------------------------------------------------------------------
  // 6. TAILPLANE, ELEVATORS, FIN & COMMA-SHAPED RUDDER
  // -------------------------------------------------------------------------
  const tailY = 0.44;
  const tailHingeZ = 7.08;
  const tailHalfSpan = 2.45;

  const hStabShape = new THREE.Shape();
  hStabShape.moveTo(0, -1.65);
  hStabShape.lineTo(0.45, -1.65);
  hStabShape.lineTo(tailHalfSpan, -0.35);
  hStabShape.lineTo(tailHalfSpan, 0.0);
  hStabShape.lineTo(-tailHalfSpan, 0.0);
  hStabShape.lineTo(-tailHalfSpan, -0.35);
  hStabShape.lineTo(-0.45, -1.65);
  hStabShape.closePath();

  const hStabGeo = new THREE.ExtrudeGeometry(hStabShape, { depth: 0.09, bevelEnabled: false });
  hStabGeo.rotateX(Math.PI / 2);
  hStabGeo.translate(0, 0.045, 0);
  const hStab = new THREE.Mesh(hStabGeo, matSkyBlue);
  hStab.position.set(0, tailY, tailHingeZ);
  exterior.add(hStab);

  // Elevators (left & right with horn balance; +X moves TE DOWN)
  for (const side of sides) {
    const elev = new THREE.Group();
    elev.name = side < 0 ? 'elevator_L' : 'elevator_R';
    elev.position.set(0, tailY, tailHingeZ);

    const eShape = new THREE.Shape();
    const xIn = side * 0.16;
    const xOut = side * tailHalfSpan;
    const xHorn = side * (tailHalfSpan + 0.24);
    if (side > 0) {
      eShape.moveTo(xIn, 0.02);
      eShape.lineTo(xOut, 0.02);
      eShape.lineTo(xOut, -0.22);
      eShape.lineTo(xHorn, -0.18);
      eShape.lineTo(xHorn, 0.62);
      eShape.lineTo(xIn + 0.06, 0.78);
    } else {
      eShape.moveTo(xOut, 0.02);
      eShape.lineTo(xIn, 0.02);
      eShape.lineTo(xIn - 0.06, 0.78);
      eShape.lineTo(xHorn, 0.62);
      eShape.lineTo(xHorn, -0.18);
      eShape.lineTo(xOut, -0.22);
    }
    eShape.closePath();

    const eGeo = new THREE.ExtrudeGeometry(eShape, { depth: 0.07, bevelEnabled: false });
    eGeo.rotateX(Math.PI / 2);
    eGeo.translate(0, 0.035, 0);
    elev.add(new THREE.Mesh(eGeo, matSkyBlue));
    exterior.add(elev);

    // Tail struts
    addStrut(exterior, new THREE.Vector3(side * 0.14, -0.02, 6.75), new THREE.Vector3(side * 1.65, tailY - 0.02, 6.85), 0.02, 0.035, matWood);
  }

  // Tall dorsal fin
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(1.75, 0);
  finShape.lineTo(1.75, 1.38);
  finShape.lineTo(0.85, 0.72);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.08, bevelEnabled: false });
  finGeo.translate(-1.75, 0, -0.04);
  finGeo.rotateY(-Math.PI / 2);
  const fin = new THREE.Mesh(finGeo, matSkyBlue);
  fin.position.set(0, tailY, 7.08);
  exterior.add(fin);

  // Large balanced rudder (pivoted at z = 7.10; +Y moves TE to +X; TE reaches z = 8.16 => length 12.36 m)
  const rudder = new THREE.Group();
  rudder.name = 'rudder';
  rudder.position.set(0, tailY + 0.12, 7.10);
  exterior.add(rudder);

  const rudShape = new THREE.Shape();
  rudShape.moveTo(0.0, -0.52);
  rudShape.lineTo(0.55, -0.45);
  rudShape.lineTo(0.95, -0.12);
  rudShape.lineTo(1.06, 0.42);
  rudShape.lineTo(0.90, 1.15);
  rudShape.lineTo(0.45, 1.52);
  rudShape.lineTo(-0.22, 1.48);
  rudShape.lineTo(-0.26, 1.18);
  rudShape.lineTo(0.0, 1.12);
  rudShape.closePath();

  const rudGeo = new THREE.ExtrudeGeometry(rudShape, { depth: 0.07, bevelEnabled: false });
  rudGeo.translate(0, 0, -0.035);
  rudGeo.rotateY(-Math.PI / 2);
  rudder.add(new THREE.Mesh(rudGeo, matWhite));

  // Rudder Iron Crosses (5 mm outside rudder surface, centered cleanly on rudder)
  for (const s of sides) {
    const rc = createCrossPatee(0.66, matBlack, matWhite);
    rc.rotation.z = -s * (Math.PI / 2);
    rc.position.set(s * (0.035 + 0.005), 0.48, 0.46);
    rudder.add(rc);
  }

  // -------------------------------------------------------------------------
  // 7. QUAD MAIN LANDING GEAR (twin wheels under each engine nacelle) & TAIL SKID
  // -------------------------------------------------------------------------
  // Wheel radius 0.45 m, axle at y = -1.73 => wheel bottom at y = -2.18 (height = 2.12 - (-2.18) = 4.30 m)
  const axleY = -1.73;
  const axleZ = -0.35;
  const wheelRadius = 0.45;

  for (const side of sides) {
    const nx = side * nacelleX;

    const nacAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.05, 8), matDarkMetal);
    nacAxle.rotation.z = Math.PI / 2;
    nacAxle.position.set(nx, axleY, axleZ);
    exterior.add(nacAxle);

    addStrut(exterior, new THREE.Vector3(nx - 0.28, lowerWingY, -0.55), new THREE.Vector3(nx - 0.28, axleY, axleZ), 0.034, 0.05, matDarkMetal);
    addStrut(exterior, new THREE.Vector3(nx + 0.28, lowerWingY, -0.55), new THREE.Vector3(nx + 0.28, axleY, axleZ), 0.034, 0.05, matDarkMetal);
    addStrut(exterior, new THREE.Vector3(nx - 0.28, lowerWingY, 0.85), new THREE.Vector3(nx - 0.28, axleY, axleZ), 0.03, 0.045, matDarkMetal);
    addStrut(exterior, new THREE.Vector3(nx + 0.28, lowerWingY, 0.85), new THREE.Vector3(nx + 0.28, axleY, axleZ), 0.03, 0.045, matDarkMetal);

    // Pair of wheels under each nacelle
    for (const wOff of [-0.38, 0.38]) {
      const wheel = new THREE.Group();
      wheel.position.set(nx + wOff, axleY, axleZ);

      const tyre = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius - 0.075, 0.075, 8, 16), matRubber);
      tyre.rotation.y = Math.PI / 2;
      wheel.add(tyre);

      const disc = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius - 0.06, wheelRadius - 0.06, 0.08, 14), matPaleBlue);
      disc.rotation.z = Math.PI / 2;
      wheel.add(disc);

      exterior.add(wheel);
    }
  }

  // Tail skid
  addStrut(exterior, new THREE.Vector3(0, -0.10, 6.40), new THREE.Vector3(0, -0.92, 7.05), 0.038, 0.05, matWood);
  addStrut(exterior, new THREE.Vector3(0, -0.14, 5.95), new THREE.Vector3(0, -0.52, 6.68), 0.025, 0.025, matDarkMetal);

  // Exterior windscreen
  const extWs = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.26), matGlass);
  extWs.position.set(-0.18, 0.68, -2.52);
  extWs.rotation.x = -0.40;
  exterior.add(extWs);

  // =========================================================================
  // PILOT EYE POSITION (offset slightly left in Gotha cockpit)
  // =========================================================================
  const eye = new THREE.Object3D();
  eye.name = 'eye';
  eye.position.set(-0.18, 0.82, -1.92);
  root.add(eye);
  exterior.add(buildPilot(eye.position, 0x3b2d22));
  exterior.add(buildGunnerFigure(new THREE.Vector3(0, 0.80, -3.62), 'front', 0x3b2d22));
  exterior.add(buildGunnerFigure(new THREE.Vector3(0, 1.00, 2.66), 'rear', 0x3b2d22));

  // =========================================================================
  // COCKPIT GROUP (SEPARATE FROM EXTERIOR)
  // =========================================================================
  const cockpit = new THREE.Group();
  cockpit.name = 'cockpit';
  root.add(cockpit);

  const ckFloor = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.07, 1.72), matWood);
  ckFloor.position.set(0, -0.32, -2.00);
  cockpit.add(ckFloor);

  const ckWallL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.94, 1.72), matWood);
  ckWallL.position.set(-0.48, 0.12, -2.00);
  cockpit.add(ckWallL);

  const ckWallR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.94, 1.72), matWood);
  ckWallR.position.set(0.48, 0.12, -2.00);
  cockpit.add(ckWallR);

  const ckFwdWall = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.94, 0.05), matWood);
  ckFwdWall.position.set(0, 0.12, -2.84);
  cockpit.add(ckFwdWall);

  const ckRearWall = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.98, 0.05), matWood);
  ckRearWall.position.set(0, 0.14, -1.16);
  cockpit.add(ckRearWall);

  // Instrument panel
  const panelTex = createGothaPanelTexture();
  const matPanel = new THREE.MeshStandardMaterial({
    color: panelTex ? 0xffffff : 0x3c3a36,
    map: panelTex,
    roughness: 0.6,
    metalness: 0.15,
    flatShading: true,
  });
  const instPanel = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.36, 0.035), matPanel);
  instPanel.position.set(0, 0.36, -2.62);
  cockpit.add(instPanel);

  // Windscreen frame & glass
  const wsTop = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.025, 0.025), matAluminium);
  wsTop.position.set(-0.18, 0.80, -2.48);
  cockpit.add(wsTop);

  const wsGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.26), matGlass);
  wsGlass.position.set(-0.18, 0.68, -2.51);
  wsGlass.rotation.x = -0.40;
  cockpit.add(wsGlass);

  // Control wheel & pilot seat (offset left)
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.64, 6), matDarkMetal);
  col.position.set(-0.18, 0.02, -2.26);
  cockpit.add(col);

  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 6, 12), matWood);
  wheel.position.set(-0.18, 0.34, -2.22);
  cockpit.add(wheel);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 0.42), matLeather);
  seat.position.set(-0.18, -0.16, -1.75);
  cockpit.add(seat);

  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.06), matLeather);
  seatBack.position.set(-0.18, 0.12, -1.52);
  cockpit.add(seatBack);

  // Twin engine throttle levers
  const throttle = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.20, 0.22), matDarkMetal);
  throttle.position.set(-0.40, 0.14, -2.24);
  cockpit.add(throttle);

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

  addHitbox('hit_engine_1', 1.4, 1.2, 3.0, -nacelleX, 0.25, 0.35);
  addHitbox('hit_engine_2', 1.4, 1.2, 3.0, nacelleX, 0.25, 0.35);
  addHitbox('hit_pilot', 1.1, 1.1, 1.6, 0, 0.25, -2.0);
  addHitbox('hit_fuel', 1.1, 1.1, 2.2, 0, 0.12, 0.45);
  {
    const wingHit = stackedWingHit('hit_wing_L', 2, 11.2, 2.7, 3.0, hitMat, 0.8);
    wingHit.position.set(-6.2, 0.75, 0.85);
    root.add(wingHit);
  }
  {
    const wingHit = stackedWingHit('hit_wing_R', 2, 11.2, 2.7, 3.0, hitMat, 0.8);
    wingHit.position.set(6.2, 0.75, 0.85);
    root.add(wingHit);
  }
  addHitbox('hit_tail', 5.4, 2.2, 2.8, 0, 0.85, 6.95);
  addHitbox('hit_fuselage', 1.2, 1.3, 11.5, 0, 0.12, 1.5);
  addHitbox('hit_gunner_1', 0.9, 0.9, 1.1, 0, 0.65, -3.55);
  addHitbox('hit_gunner_2', 0.9, 0.9, 1.1, 0, 0.75, 2.55);

  // =========================================================================
  // DEFENSIVE GUNNER MOUNTS
  // =========================================================================
  const gunner1 = new THREE.Object3D();
  gunner1.name = 'gunner_1';
  gunner1.position.set(0, 0.95, -3.55);
  gunner1.userData = { label: 'Nose Gunner', facing: 'front', yawHalfArc: 85, pitchMin: -35, pitchMax: 70 };
  root.add(gunner1);

  const gunner2 = new THREE.Object3D();
  gunner2.name = 'gunner_2';
  gunner2.position.set(0, 1.05, 2.55);
  gunner2.userData = { label: 'Dorsal Gunner', facing: 'rear', yawHalfArc: 110, pitchMin: -25, pitchMax: 80 };
  root.add(gunner2);

  return root;
}
