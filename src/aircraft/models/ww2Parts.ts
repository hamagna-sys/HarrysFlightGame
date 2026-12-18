import {
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector3,
} from 'three';
import { add, bar, mat, named } from './parts';

export interface Prop3BladeOptions {
  /** Position of the propeller hub in model space. */
  position: [number, number, number];
  /** Outer radius of each propeller blade (m). */
  radius: number;
  /** Spinner base radius (m). */
  spinnerRadius: number;
  /** Spinner length extending forward along -Z (m). */
  spinnerLength: number;
  /** Spinner paint colour (hex). */
  spinnerColor: number;
  /** Optional spinner back-plate or band colour (hex). */
  spinnerBandColor?: number;
  /** Blade colour (hex). Default matte dark charcoal. */
  bladeColor?: number;
  /** Blade tip stripe colour (hex). Default warning yellow. */
  tipColor?: number;
  /** Blade chord width (m). */
  bladeWidth?: number;
  /** Optional override for prop spin direction (`1` = CW from cockpit, `-1` = CCW). */
  spin?: 1 | -1;
}

/**
 * Three-blade constant-speed WW2 propeller pivot (`propeller`) with tapered spinner,
 * pitched blades with painted tips, and translucent spinning blur disc.
 */
export function buildProp3Blade(opts: Prop3BladeOptions): Group {
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(...opts.position);
  if (opts.spin !== undefined) propeller.userData.spin = opts.spin;

  const spinnerMat = mat(opts.spinnerColor, { roughness: 0.45, metalness: 0.25 });
  const bladeMat = mat(opts.bladeColor ?? 0x222426, { roughness: 0.55, metalness: 0.35 });
  const tipMat = mat(opts.tipColor ?? 0xd8a820, { roughness: 0.5, metalness: 0.1 });
  const hubMat = mat(0x2d3033, { roughness: 0.5, metalness: 0.45 });

  // Tapered nose spinner pointing along -Z.
  const spinnerGeo = new ConeGeometry(opts.spinnerRadius, opts.spinnerLength, 12);
  spinnerGeo.rotateX(-Math.PI / 2);
  add(propeller, new Mesh(spinnerGeo, spinnerMat), 0, 0, -opts.spinnerLength * 0.42);

  // Base collar / optional contrast band at the rear of the spinner.
  const bandMat = opts.spinnerBandColor !== undefined ? mat(opts.spinnerBandColor, { roughness: 0.45, metalness: 0.25 }) : hubMat;
  const collar = new CylinderGeometry(opts.spinnerRadius * 0.99, opts.spinnerRadius * 1.01, 0.12, 12);
  collar.rotateX(Math.PI / 2);
  add(propeller, new Mesh(collar, bandMat), 0, 0, 0.02);

  const w = opts.bladeWidth ?? 0.21;
  const tipLen = Math.min(0.18, opts.radius * 0.13);
  const bodyLen = Math.max(0.2, opts.radius - opts.spinnerRadius * 0.45 - tipLen);

  for (let i = 0; i < 3; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 3;

    const bladeGroup = new Group();
    bladeGroup.rotation.y = 0.32;
    const body = new Mesh(new BoxGeometry(w, bodyLen, 0.036), bladeMat);
    body.position.y = opts.spinnerRadius * 0.45 + bodyLen / 2;
    const tip = new Mesh(new BoxGeometry(w * 0.88, tipLen, 0.032), tipMat);
    tip.position.y = opts.spinnerRadius * 0.45 + bodyLen + tipLen / 2;
    bladeGroup.add(body, tip);

    arm.add(bladeGroup);
    propeller.add(arm);
  }

  propeller.add(
    new Mesh(
      new CircleGeometry(opts.radius, 24),
      new MeshStandardMaterial({
        color: 0x222222,
        transparent: true,
        opacity: 0.12,
        side: DoubleSide,
        depthWrite: false,
      }),
    ),
  );

  return propeller;
}

export interface RetractableGearOptions {
  /** Contact point of the right main wheel in model space (left mirrored). */
  mainWheel: [number, number, number];
  /** Upper hinge / strut root on the right wing (x, y, z). */
  mainRoot: [number, number, number];
  /** Main tire outer radius (m). */
  wheelRadius: number;
  /** Main tire width (m). */
  wheelWidth?: number;
  /** Contact point of the tail wheel in model space (x typically 0). */
  tail: [number, number, number];
  /** Upper mount point of the tail wheel strut on the aft fuselage. */
  tailRoot: [number, number, number];
  /** Tail wheel radius (m). */
  tailWheelRadius?: number;
  /** Strut / oleo colour. */
  strutColor?: number;
  /** Wheel door colour (matches wing underside). */
  doorColor: number;
  /** Wheel hub colour. */
  hubColor?: number;
  /** Optional outward/inward wheel door side offset relative to strut. */
  doorSide?: 1 | -1;
}

/**
 * Retractable taildragger landing gear group (`gear`), positioned so tire bottoms
 * sit flush at `mainWheel[1]` and `tail[1]`.
 */
export function buildRetractableGear(opts: RetractableGearOptions): Group {
  const gear = named(new Group(), 'gear');
  const tireMat = mat(0x202224, { roughness: 0.92, metalness: 0.05 });
  const strutMat = mat(opts.strutColor ?? 0x7e8488, { roughness: 0.45, metalness: 0.55 });
  const hubMat = mat(opts.hubColor ?? 0x62686c, { roughness: 0.5, metalness: 0.45 });
  const doorMat = mat(opts.doorColor, { roughness: 0.78, metalness: 0.08 });

  const [wx, wy, wz] = opts.mainWheel;
  const [rx, ry, rz] = opts.mainRoot;
  const r = opts.wheelRadius;
  const width = opts.wheelWidth ?? 0.16;
  const axleY = wy + r;
  const doorSide = opts.doorSide ?? 1;

  for (const s of [-1, 1] as const) {
    const rootPt = new Vector3(s * rx, ry, rz);
    const axlePt = new Vector3(s * wx, axleY, wz);
    gear.add(bar(rootPt, axlePt, 0.042, strutMat, 7));

    // Secondary retraction brace.
    const bracePt = new Vector3(s * (rx * 0.65 + wx * 0.35), (ry + axleY) * 0.52, wz + 0.16);
    gear.add(bar(new Vector3(s * rx * 0.7, ry, rz + 0.34), bracePt, 0.022, strutMat, 5));

    // Gear door fairing aligned along the main oleo strut.
    const strutMid = rootPt.clone().lerp(axlePt, 0.52);
    const strutLen = rootPt.distanceTo(axlePt);
    const door = new Mesh(new BoxGeometry(0.032, strutLen * 0.88, 0.34), doorMat);
    door.position.copy(strutMid);
    door.position.x += s * doorSide * 0.065;
    door.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), axlePt.clone().sub(rootPt).normalize());
    gear.add(door);

    // Wheel tire and hub, offset slightly clear of the strut.
    const wheelX = s * wx;
    const tire = new Mesh(new CylinderGeometry(r, r, width, 16).rotateZ(Math.PI / 2), tireMat);
    add(gear, tire, wheelX, axleY, wz);
    const hub = new Mesh(new CylinderGeometry(r * 0.5, r * 0.5, width + 0.014, 12).rotateZ(Math.PI / 2), hubMat);
    add(gear, hub, wheelX, axleY, wz);
  }

  // Tail wheel.
  const tr = opts.tailWheelRadius ?? 0.12;
  const tailAxleY = opts.tail[1] + tr;
  const tailRoot = new Vector3(...opts.tailRoot);
  const tailAxle = new Vector3(opts.tail[0], tailAxleY, opts.tail[2]);
  gear.add(bar(tailRoot, tailAxle, 0.024, strutMat, 6));
  add(gear, new Mesh(new CylinderGeometry(tr, tr, 0.08, 12).rotateZ(Math.PI / 2), tireMat), opts.tail[0], tailAxleY, opts.tail[2]);
  add(gear, new Mesh(new CylinderGeometry(tr * 0.45, tr * 0.45, 0.09, 10).rotateZ(Math.PI / 2), hubMat), opts.tail[0], tailAxleY, opts.tail[2]);

  return gear;
}

export interface CanopyOptions {
  /** Centre X/Y/Z of the canopy bubble in model space. */
  position: [number, number, number];
  /** Half-width (X), height (Y), half-length (Z) scale of the dome. */
  size: [number, number, number];
  /** Frame paint hex colour. */
  frameColor: number;
  /** Glass tint hex colour. */
  glassColor?: number;
  /** Glass opacity (0..1). */
  opacity?: number;
  /** Longitudinal framing style ('bubble' | 'greenhouse' | 'angular'). */
  style?: 'bubble' | 'greenhouse' | 'angular';
  /** Number of transverse hoop ribs. */
  hoops?: number;
}

/**
 * Exterior canopy glass + painted framing ribs (`canopy`). Hidden in cockpit view.
 */
export function buildCanopy(opts: CanopyOptions): Group {
  const canopy = named(new Group(), 'canopy');
  const [cx, cy, cz] = opts.position;
  const [sx, sy, sz] = opts.size;
  const style = opts.style ?? 'bubble';

  const glassMat = new MeshStandardMaterial({
    color: opts.glassColor ?? 0x9fc4d8,
    roughness: 0.1,
    metalness: 0.55,
    transparent: true,
    opacity: opts.opacity ?? 0.42,
    flatShading: true,
    side: DoubleSide,
  });
  const frameMat = mat(opts.frameColor, { roughness: 0.65, metalness: 0.15 });

  const segsW = style === 'angular' ? 6 : style === 'greenhouse' ? 8 : 10;
  const segsH = style === 'angular' ? 3 : 5;
  const domeGeo = new SphereGeometry(1, segsW, segsH, 0, Math.PI * 2, 0, Math.PI / 2);
  domeGeo.scale(sx, sy, sz);
  add(canopy, new Mesh(domeGeo, glassMat), cx, cy, cz);

  // Longitudinal centre spine rail.
  add(canopy, new Mesh(new BoxGeometry(0.036, 0.032, sz * 1.92), frameMat), cx, cy + sy * 0.99, cz);
  // Lower sill rails along both sides.
  for (const s of [-1, 1] as const) {
    add(canopy, new Mesh(new BoxGeometry(0.036, 0.038, sz * 1.94), frameMat), cx + s * sx * 0.97, cy + 0.015, cz);
    // Side horizontal greenhouse mullion bars.
    if (style !== 'bubble') {
      add(canopy, new Mesh(new BoxGeometry(0.026, 0.026, sz * 1.55), frameMat), cx + s * sx * 0.84, cy + sy * 0.52, cz + sz * 0.05);
    }
  }

  // Transverse framing hoops.
  const hoopCount = opts.hoops ?? (style === 'greenhouse' ? 4 : style === 'angular' ? 3 : 2);
  for (let i = 0; i < hoopCount; i++) {
    const t = hoopCount === 1 ? 0 : -0.58 + (i / (hoopCount - 1)) * 1.18;
    const hz = cz + t * sz;
    const rScale = Math.sqrt(Math.max(0.18, 1 - t * t));
    const hoop = new Mesh(new RingGeometry(0.955, 1.03, segsW, 1, 0, Math.PI), frameMat);
    hoop.scale.set(sx * rScale, sy * rScale, 1);
    add(canopy, hoop, cx, cy, hz);
  }

  return canopy;
}

/**
 * Enclosed WW2 fighter cockpit interior (`cockpit`), built directly around `eye`.
 * Must be a direct child of `root` (NOT inside `exterior`).
 */
export function buildWW2Cockpit(
  cockpit: Group,
  eye: Vector3,
  interiorColor: number,
  frameColor: number,
  halfWidth = 0.42,
): void {
  const dark = mat(0x202224, { roughness: 0.65, metalness: 0.25 });
  const interior = mat(interiorColor, { roughness: 0.82, metalness: 0.12 });
  const frame = mat(frameColor, { roughness: 0.65, metalness: 0.18 });

  const eyeY = eye.y;
  const eyeZ = eye.z;
  const panelZ = eyeZ - 0.68;
  const panelY = eyeY - 0.22;
  const w = halfWidth * 2;

  // Instrument panel, lower footwell bulkhead, and anti-glare coaming.
  add(cockpit, new Mesh(new BoxGeometry(w, 0.28, 0.05), dark), 0, panelY, panelZ);
  add(cockpit, new Mesh(new BoxGeometry(w + 0.04, 0.52, 0.05), interior), 0, panelY - 0.38, panelZ + 0.01);
  add(cockpit, new Mesh(new BoxGeometry(w + 0.04, 0.05, 0.22), dark), 0, panelY + 0.15, panelZ + 0.02);

  // Six crisp cockpit dials.
  const faceMat = new MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.5 });
  const rimMat = new MeshStandardMaterial({ color: 0xc8c2b0, roughness: 0.4, metalness: 0.3 });
  const needleMat = new MeshStandardMaterial({ color: 0xf2f2f2, emissive: 0x666666 });
  const dials: [number, number][] = [
    [-0.27, 0.055], [-0.09, 0.055], [0.09, 0.055], [0.27, 0.055],
    [-0.18, -0.065], [0.18, -0.065],
  ];
  for (const [dx, dy] of dials) {
    const dial = new Group();
    dial.position.set(dx * (halfWidth / 0.42), panelY + dy, panelZ + 0.028);
    dial.add(new Mesh(new CircleGeometry(0.042, 16), faceMat));
    add(dial, new Mesh(new RingGeometry(0.042, 0.050, 16), rimMat), 0, 0, 0.001);
    const needle = add(dial, new Mesh(new BoxGeometry(0.005, 0.033, 0.002), needleMat), 0, 0.016, 0.002);
    needle.rotation.z = dx * 7 + dy * 9;
    cockpit.add(dial);
  }

  // Reflector gunsight housing & angled combiner glass.
  add(cockpit, new Mesh(new BoxGeometry(0.065, 0.055, 0.11), dark), 0, panelY + 0.195, panelZ + 0.11);
  const sightGlass = add(
    cockpit,
    new Mesh(
      new BoxGeometry(0.068, 0.068, 0.004),
      new MeshStandardMaterial({ color: 0x9fd8c0, transparent: true, opacity: 0.28, roughness: 0.1, side: DoubleSide }),
    ),
    0,
    panelY + 0.255,
    panelZ + 0.11,
  );
  sightGlass.rotation.x = -0.42;

  // Control stick.
  cockpit.add(bar(new Vector3(0, panelY - 0.42, panelZ + 0.36), new Vector3(0, panelY - 0.04, panelZ + 0.31), 0.018, dark, 6));
  add(cockpit, new Mesh(new CylinderGeometry(0.022, 0.022, 0.09, 6), dark), 0, panelY - 0.01, panelZ + 0.305);

  // Side consoles / fuselage sills so nothing bleeds through the sides.
  for (const s of [-1, 1] as const) {
    add(cockpit, new Mesh(new BoxGeometry(0.06, 0.34, 1.48), interior), s * halfWidth, eyeY - 0.26, eyeZ - 0.04);
    add(cockpit, new Mesh(new BoxGeometry(0.09, 0.05, 1.35), dark), s * (halfWidth - 0.04), eyeY - 0.2, eyeZ - 0.04);
  }
  // Cockpit floor & rear armour headrest.
  add(cockpit, new Mesh(new BoxGeometry(w + 0.04, 0.04, 1.5), interior), 0, panelY - 0.56, eyeZ - 0.02);
  add(cockpit, new Mesh(new BoxGeometry(0.28, 0.34, 0.04), dark), 0, eyeY + 0.04, eyeZ + 0.44);

  // Windscreen and canopy frame bars keeping the forward sightline unobstructed.
  const fr = (a: Vector3, b: Vector3) => cockpit.add(bar(a, b, 0.014, frame, 5));
  const y0 = panelY + 0.15;
  const zWind = panelZ + 0.05;
  const y1 = eyeY + 0.21;
  const zTop = eyeZ - 0.22;
  fr(new Vector3(-halfWidth + 0.02, y0, zWind), new Vector3(-halfWidth * 0.68, y1, zTop));
  fr(new Vector3(halfWidth - 0.02, y0, zWind), new Vector3(halfWidth * 0.68, y1, zTop));
  fr(new Vector3(-halfWidth * 0.68, y1, zTop), new Vector3(halfWidth * 0.68, y1, zTop));
  fr(new Vector3(-halfWidth * 0.68, y1, zTop), new Vector3(-halfWidth, y0, eyeZ + 0.66));
  fr(new Vector3(halfWidth * 0.68, y1, zTop), new Vector3(halfWidth, y0, eyeZ + 0.66));
}

/**
 * Early-WW2 USAAF national insignia: blue disc, crisp 5-point white star, red centre dot, facing +Z.
 */
export function usaafStar(radius: number): Group {
  const g = new Group();
  const blueMat = mat(0x1b3466, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const whiteMat = mat(0xf2f0ea, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  const redMat = mat(0xb82226, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 });

  const disc = new Mesh(new CircleGeometry(radius, 24), blueMat);
  disc.position.z = 0.002;
  g.add(disc);

  // 5-pointed star with one point straight up (+Y).
  const star = new Shape();
  const outer = radius * 0.94;
  const inner = radius * 0.36;
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) star.moveTo(x, y);
    else star.lineTo(x, y);
  }
  star.closePath();
  const starMesh = new Mesh(new ShapeGeometry(star), whiteMat);
  starMesh.position.z = 0.004;
  g.add(starMesh);

  const dot = new Mesh(new CircleGeometry(radius * 0.25, 16), redMat);
  dot.position.z = 0.006;
  g.add(dot);

  return g;
}

/**
 * RAF vertical red/white/blue fin flash facing +Z (place on both sides of the fin).
 * Red stripe forward (-X in local frame when rotated to face +X, caller aligns).
 */
export function rafFinFlash(width: number, height: number): Group {
  const g = new Group();
  const w3 = width / 3;
  const stripes: [number, number][] = [
    [-w3, 0xa82424],
    [0, 0xf2f0ea],
    [w3, 0x1b3466],
  ];
  stripes.forEach(([x, color], i) => {
    const m = mat(color, { polygonOffset: true, polygonOffsetFactor: -1 - i, polygonOffsetUnits: -4 });
    const p = new Mesh(new PlaneGeometry(w3 + 0.002, height), m);
    p.position.set(x, 0, 0.002);
    g.add(p);
  });
  return g;
}

/**
 * Elliptical half-wing planform outline `[x (span), forward]` (forward = -z)
 * for the Spitfire Mk Ia. Returns anticlockwise points suitable for `slab()`.
 */
export function ellipticalWingOutline(
  halfSpan: number,
  rootFwd: number,
  rootAft: number,
  side: 1 | -1,
  steps = 12,
): [number, number][] {
  const mid = (rootFwd + rootAft) * 0.5;
  const halfChord = (rootFwd - rootAft) * 0.5;
  const pts: [number, number][] = [];

  // Leading edge from root to tip.
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = side * halfSpan * Math.sin((t * Math.PI) / 2);
    const c = halfChord * Math.cos((t * Math.PI) / 2);
    // Slightly straighter leading edge / fuller trailing edge like the real Spitfire ellipse.
    pts.push([x, mid + c * 0.92 + Math.sin(t * Math.PI) * 0.05]);
  }
  // Trailing edge back from tip to root.
  for (let i = steps - 1; i >= 0; i--) {
    const t = i / steps;
    const x = side * halfSpan * Math.sin((t * Math.PI) / 2);
    const c = halfChord * Math.cos((t * Math.PI) / 2);
    pts.push([x, mid - c * 1.08 - Math.sin(t * Math.PI) * 0.04]);
  }

  if (side < 0) pts.reverse();
  return pts;
}
