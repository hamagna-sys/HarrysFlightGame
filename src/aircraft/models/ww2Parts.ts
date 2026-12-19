import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RingGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { add, bar, loft, type LoftStation, mat, named } from './parts';

// ---------------------------------------------------------------------------
// 1. Monocoque 12-point fuselage station & loft helpers
// ---------------------------------------------------------------------------

export interface WW2StationOpts {
  /** Crown/side curvature exponent (1 = smooth ellipse, >1 = slightly squarer shoulders). */
  topFullness?: number;
  /** Lower bilge curvature exponent (1 = smooth ellipse, >1 = flatter belly/cheeks). */
  bottomFullness?: number;
  /** Extra vertical chin drop (metres, positive = downward) for sculpted chin radiators (e.g. P-40E). */
  chinDrop?: number;
  /** Half-width scaling factor for the chin radiator keel (defaults to 0.72). */
  chinWidth?: number;
  /** Pinch the upper flank widths (0..1, e.g. 0.85 for sleek razorback / inverted-V nose). */
  topTaper?: number;
}

const RING12_ANGLES = Array.from({ length: 12 }, (_, i) => ((-75 + i * 30) * Math.PI) / 180);

/**
 * Smooth 12-point monocoque fuselage cross-section, anticlockwise seen from behind (+Z).
 * Edges: 11 = flat bottom keel, 0/10 = lower bilges, 1/9 = lower cheeks, 2/8 = flanks,
 * 3/7 = upper shoulders, 4/6 = crown, 5 = top spine.
 */
export function ww2Station(
  z: number,
  hw: number,
  bottom: number,
  top: number,
  opts: WW2StationOpts = {},
): LoftStation {
  const yc = (bottom + top) * 0.5;
  const hh = (top - bottom) * 0.5;
  const pt = opts.topFullness ?? 1.0;
  const pb = opts.bottomFullness ?? 1.0;
  const topTaper = opts.topTaper ?? 1.0;
  const chinDrop = opts.chinDrop ?? 0;
  const chinWidth = opts.chinWidth ?? 0.72;

  const points: [number, number][] = RING12_ANGLES.map((a, idx) => {
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const isTop = sa >= 0;
    const p = isTop ? pt : pb;
    let x = Math.sign(ca) * Math.pow(Math.abs(ca), p) * hw;
    let y = yc + Math.sign(sa) * Math.pow(Math.abs(sa), p) * hh;
    if (isTop && topTaper !== 1) {
      x *= 1 - (1 - topTaper) * Math.pow(sa, 1.3);
    }
    if (chinDrop > 0) {
      if (idx === 0 || idx === 11) {
        y -= chinDrop;
        x *= chinWidth / Math.max(0.25, Math.abs(ca)) * 0.26;
      } else if (idx === 1 || idx === 10) {
        y -= chinDrop * 0.55;
        x *= 0.92;
      }
    }
    return [x, y];
  });
  return { z, points };
}

/** True for the lower 3 edges of `ww2Station` (keel + lower bilges). */
export const ww2UndersideEdge = (edge: number) => edge === 11 || edge === 0 || edge === 10;

/** True for the lower 5 edges of `ww2Station` (high belly/side demarcation line, e.g. Bf 109 / Spitfire). */
export const ww2HighUndersideEdge = (edge: number) =>
  edge === 11 || edge === 0 || edge === 10 || edge === 1 || edge === 9;

/** True for the upper 5 crown edges of `ww2Station`. */
export const ww2TopEdge = (edge: number) => edge >= 3 && edge <= 7;

/** Midpoint Z, angle, and half-width helper for smooth fuselage lofting with per-face vertex colours. */
export function buildLoftMesh(
  stations: LoftStation[],
  color: (segment: number, edge: number, midZ: number, midY: number, isRight: boolean) => number,
  extra: { roughness?: number; metalness?: number } = {},
): Mesh {
  const geo = loft(stations, (seg, edge) => {
    const s0 = stations[seg];
    const s1 = stations[seg + 1];
    const n = s0.points.length;
    const p0 = s0.points[edge % n];
    const p1 = s0.points[(edge + 1) % n];
    const q0 = s1.points[edge % n];
    const q1 = s1.points[(edge + 1) % n];
    const midZ = (s0.z + s1.z) * 0.5;
    const midY = (p0[1] + p1[1] + q0[1] + q1[1]) * 0.25;
    const midX = (p0[0] + p1[0] + q0[0] + q1[0]) * 0.25;
    return color(seg, edge, midZ, midY, midX >= 0);
  });
  return new Mesh(
    geo,
    mat(0xffffff, {
      vertexColors: true,
      roughness: extra.roughness ?? 0.74,
      metalness: extra.metalness ?? 0.12,
    }),
  );
}

// ---------------------------------------------------------------------------
// 2. Lofted cambered NACA airfoil wings, control surfaces, fins & rudders
// ---------------------------------------------------------------------------

export interface AirfoilStation {
  /** Distance outboard from centreline (m, >= 0). */
  span: number;
  /** Leading edge Z coordinate (negative = forward). */
  leZ: number;
  /** Trailing edge Z coordinate (positive = aft). */
  teZ: number;
  /** Maximum local airfoil thickness (m). */
  thickness: number;
  /** Optional local Y camber/offset (m). */
  yOffset?: number;
  /** Trailing-edge opening thickness (m); set higher at hinge cuts to mate with control surfaces. */
  teThickness?: number;
}

const AIRFOIL_T = [0.0, 0.08, 0.22, 0.42, 0.65, 0.85, 1.0];

function nacaHalf(t: number, thickness: number): number {
  const ct = Math.max(0.0001, t);
  return 5 * thickness * (0.2969 * Math.sqrt(ct) - 0.126 * ct - 0.3516 * ct * ct + 0.2843 * ct * ct * ct - 0.1015 * ct * ct * ct * ct);
}

function airfoilRing(st: AirfoilStation, x: number, camber: number): [number, number, number][] {
  const chord = Math.max(0.06, st.teZ - st.leZ);
  const y0 = st.yOffset ?? 0;
  const teHalf = Math.max(0.006, (st.teThickness ?? 0.014) * 0.5);
  const pts: [number, number, number][] = [];

  // Index 0: leading edge (slightly rounded midpoint)
  pts.push([x, y0, st.leZ]);
  // Indices 1..5: upper surface moving LE -> TE
  for (let i = 1; i < AIRFOIL_T.length - 1; i++) {
    const t = AIRFOIL_T[i];
    const yc = camber * chord * 4 * t * (1 - t);
    const yt = nacaHalf(t, st.thickness);
    pts.push([x, y0 + yc + yt, st.leZ + t * chord]);
  }
  // Index 6: upper TE corner, Index 7: lower TE corner
  pts.push([x, y0 + teHalf, st.teZ]);
  pts.push([x, y0 - teHalf, st.teZ]);
  // Indices 8..12: lower surface moving TE -> LE
  for (let i = AIRFOIL_T.length - 2; i >= 1; i--) {
    const t = AIRFOIL_T[i];
    const yc = camber * chord * 4 * t * (1 - t);
    const yt = nacaHalf(t, st.thickness);
    pts.push([x, y0 + yc - yt * 0.72, st.leZ + t * chord]);
  }
  return pts;
}

export interface AirfoilWingOptions {
  /** Spanwise stations from inner root to outer tip (`span >= 0`). */
  stations: AirfoilStation[];
  /** Wing side: `1` = starboard (+X), `-1` = port (-X). */
  side: 1 | -1;
  /** Airfoil camber ratio (defaults to 0.022 for mild WW2 wing camber). */
  camber?: number;
  /** Per-face vertex colour callback using exact hex paint values. */
  color: (info: {
    spanT: number;
    chordT: number;
    isUpper: boolean;
    x: number;
    z: number;
    side: 1 | -1;
  }) => number;
  roughness?: number;
  metalness?: number;
}

/**
 * Watertight lofted NACA-style cambered airfoil wing panel with per-face linear vertex colours.
 * Handles winding order correctly for both port and starboard sides and supports tapered thickness
 * plus rounded or squared wingtips.
 */
export function buildAirfoilWing(opts: AirfoilWingOptions): Mesh {
  const { stations, side, camber = 0.022, color } = opts;
  // Always loft strictly from min X to max X so AC = +X guarantees outward normals on both wings.
  const ordered =
    side === 1
      ? stations.map((s) => ({ st: s, x: s.span }))
      : [...stations].reverse().map((s) => ({ st: s, x: -s.span }));

  const rings = ordered.map(({ st, x }) => airfoilRing(st, x, camber));
  const ringLen = rings[0].length; // 13
  const maxSpan = Math.max(0.01, stations[stations.length - 1].span);
  const pos: number[] = [];
  const col: number[] = [];
  const c3 = new Color();

  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], hex: number) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    c3.setHex(hex);
    for (let i = 0; i < 3; i++) col.push(c3.r, c3.g, c3.b);
  };

  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    const st0 = ordered[i].st;
    const st1 = ordered[i + 1].st;
    const midX = (ordered[i].x + ordered[i + 1].x) * 0.5;
    const spanT = Math.abs(midX) / maxSpan;
    const chord = Math.max(0.06, (st0.teZ + st1.teZ) * 0.5 - (st0.leZ + st1.leZ) * 0.5);
    const leZ = (st0.leZ + st1.leZ) * 0.5;

    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      const a = r0[j];
      const b = r0[jn];
      const c = r1[jn];
      const d = r1[j];
      const midZ = (a[2] + b[2] + c[2] + d[2]) * 0.25;
      const isUpper = j <= 5;
      const chordT = Math.max(0, Math.min(1, (midZ - leZ) / chord));
      const hex = color({ spanT, chordT, isUpper, x: midX, z: midZ, side });
      pushTri(a, b, c, hex);
      pushTri(a, c, d, hex);
    }
  }

  // Watertight root and tip end caps.
  const capRing = (ring: [number, number, number][], st: AirfoilStation, x: number, isMaxX: boolean) => {
    const cx = x;
    const cy = ring.reduce((acc, p) => acc + p[1], 0) / ringLen;
    const cz = ring.reduce((acc, p) => acc + p[2], 0) / ringLen;
    const centre: [number, number, number] = [cx, cy, cz];
    const spanT = st.span / maxSpan;
    for (let j = 0; j < ringLen; j++) {
      const jn = (j + 1) % ringLen;
      const isUpper = j <= 5;
      const hex = color({ spanT, chordT: 0.5, isUpper, x, z: cz, side });
      if (isMaxX) pushTri(centre, ring[j], ring[jn], hex);
      else pushTri(centre, ring[jn], ring[j], hex);
    }
  };
  capRing(rings[0], ordered[0].st, ordered[0].x, false);
  capRing(rings[rings.length - 1], ordered[ordered.length - 1].st, ordered[ordered.length - 1].x, true);

  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return new Mesh(
    geo,
    mat(0xffffff, {
      vertexColors: true,
      roughness: opts.roughness ?? 0.74,
      metalness: opts.metalness ?? 0.12,
    }),
  );
}

/**
 * Helper to query upper or lower Y height on an `AirfoilWing` surface at local chord fraction `t`
 * so decals (roundels, Balkenkreuz, USAAF stars) hug the airfoil cleanly without z-fighting.
 */
export function airfoilSurfaceY(st: AirfoilStation, t: number, upper: boolean, camber = 0.022): number {
  const chord = Math.max(0.06, st.teZ - st.leZ);
  const yc = camber * chord * 4 * t * (1 - t);
  const yt = nacaHalf(t, st.thickness);
  return (st.yOffset ?? 0) + (upper ? yc + yt : yc - yt * 0.72);
}

export interface ControlSurfaceOptions {
  name: string;
  /** Inboard hinge point `[x, hingeZ]` (in parent frame). */
  inboard: [number, number];
  /** Outboard hinge point `[x, hingeZ]` (in parent frame). */
  outboard: [number, number];
  /** Chord depth behind hinge at inboard edge (m). */
  depthIn: number;
  /** Chord depth behind hinge at outboard edge (m). */
  depthOut: number;
  /** Airfoil thickness at hinge line (inboard, outboard). */
  thickIn: number;
  thickOut: number;
  /** Vertical offset of the hinge line (m). */
  y: number;
  /** Upper and underside paint hex values. */
  topColor: number;
  underColor: number;
  /** Optional colour override callback for painted stripes/camo on the control surface. */
  color?: (spanT: number, isUpper: boolean) => number;
}

/**
 * Tapered airfoil-wedge control surface (`aileron_L/R`, `flap_L/R`, `elevator_L/R`)
 * aligned directly along its swept hinge line so `ModelAnimator` deflects it smoothly
 * with zero overhangs or sawtooth gaps.
 */
export function buildControlSurface(opts: ControlSurfaceOptions): Group {
  const { inboard, outboard } = opts;
  const dx = outboard[0] - inboard[0];
  const leftFirst = dx >= 0;
  const p0 = leftFirst ? inboard : outboard;
  const p1 = leftFirst ? outboard : inboard;
  const dIn = leftFirst ? opts.depthIn : opts.depthOut;
  const dOut = leftFirst ? opts.depthOut : opts.depthIn;
  const tIn = leftFirst ? opts.thickIn : opts.thickOut;
  const tOut = leftFirst ? opts.thickOut : opts.thickIn;

  const midX = (p0[0] + p1[0]) * 0.5;
  const midZ = (p0[1] + p1[1]) * 0.5;
  const spanDx = p1[0] - p0[0];
  const spanDz = p1[1] - p0[1];
  const len = Math.hypot(spanDx, spanDz);
  const ry = -Math.atan2(spanDz, spanDx);
  const cosSweep = Math.max(0.5, Math.cos(ry));

  const wedge = (x: number, depth: number, thick: number): [number, number, number][] => {
    const dp = Math.max(0.06, depth * cosSweep);
    const h = Math.max(0.02, thick * 0.5);
    const teH = 0.007;
    return [
      [x, 0, -0.012], // 0: rounded hinge nose
      [x, h, 0.0], // 1: top hinge
      [x, h * 0.58, dp * 0.45], // 2: top mid
      [x, teH, dp], // 3: top TE
      [x, -teH, dp], // 4: bot TE
      [x, -h * 0.58, dp * 0.45], // 5: bot mid
      [x, -h, 0.0], // 6: bot hinge
    ];
  };

  const r0 = wedge(-len * 0.5, dIn, tIn);
  const r1 = wedge(len * 0.5, dOut, tOut);
  const n = r0.length;
  const pos: number[] = [];
  const col: number[] = [];
  const c3 = new Color();

  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], hex: number) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    c3.setHex(hex);
    for (let i = 0; i < 3; i++) col.push(c3.r, c3.g, c3.b);
  };

  for (let j = 0; j < n; j++) {
    const jn = (j + 1) % n;
    const isUpper = j <= 2;
    const hex = opts.color ? opts.color(0.5, isUpper) : isUpper ? opts.topColor : opts.underColor;
    pushTri(r0[j], r0[jn], r1[jn], hex);
    pushTri(r0[j], r1[jn], r1[j], hex);
  }
  const cap = (ring: [number, number, number][], x: number, isMaxX: boolean) => {
    const cy = 0;
    const cz = ring.reduce((acc, p) => acc + p[2], 0) / n;
    const centre: [number, number, number] = [x, cy, cz];
    const hex = opts.color ? opts.color(isMaxX ? 1 : 0, false) : opts.underColor;
    for (let j = 0; j < n; j++) {
      const jn = (j + 1) % n;
      if (isMaxX) pushTri(centre, ring[j], ring[jn], hex);
      else pushTri(centre, ring[jn], ring[j], hex);
    }
  };
  cap(r0, -len * 0.5, false);
  cap(r1, len * 0.5, true);

  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();

  const pivot = named(new Group(), opts.name);
  pivot.position.set(midX, opts.y, midZ);
  pivot.rotation.y = ry;
  pivot.add(new Mesh(geo, mat(0xffffff, { vertexColors: true, roughness: 0.74, metalness: 0.12 })));
  return pivot;
}

export interface VerticalAirfoilStation {
  /** Height Y (m). */
  y: number;
  /** Leading edge Z coordinate (negative = forward). */
  leZ: number;
  /** Trailing edge Z coordinate (positive = aft). */
  teZ: number;
  /** Maximum local symmetric thickness (m). */
  thickness: number;
  /** Trailing-edge thickness (m, higher along hinge line). */
  teThickness?: number;
}

/**
 * Watertight lofted symmetric vertical airfoil (vertical fin or balanced rudder).
 * Stations must be ordered ascending in Y (`y0 < y1`).
 */
export function buildVerticalAirfoil(
  stations: VerticalAirfoilStation[],
  color: number | ((seg: number, isRight: boolean) => number),
): Mesh {
  const ringOf = (st: VerticalAirfoilStation): [number, number, number][] => {
    const chord = Math.max(0.05, st.teZ - st.leZ);
    const h = st.thickness * 0.5;
    const teH = Math.max(0.008, (st.teThickness ?? 0.016) * 0.5);
    return [
      [teH, st.y, st.teZ], // 0: stbd TE
      [h * 0.72, st.y, st.leZ + chord * 0.55], // 1: stbd mid
      [h, st.y, st.leZ + chord * 0.25], // 2: stbd shoulder
      [0, st.y, st.leZ], // 3: LE
      [-h, st.y, st.leZ + chord * 0.25], // 4: port shoulder
      [-h * 0.72, st.y, st.leZ + chord * 0.55], // 5: port mid
      [-teH, st.y, st.teZ], // 6: port TE
    ];
  };

  const rings = stations.map(ringOf);
  const n = rings[0].length;
  const pos: number[] = [];
  const col: number[] = [];
  const c3 = new Color();

  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], hex: number) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    c3.setHex(hex);
    for (let i = 0; i < 3; i++) col.push(c3.r, c3.g, c3.b);
  };

  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i];
    const r1 = rings[i + 1];
    for (let j = 0; j < n; j++) {
      const jn = (j + 1) % n;
      const isRight = j <= 2;
      const hex = typeof color === 'number' ? color : color(i, isRight);
      pushTri(r0[j], r0[jn], r1[jn], hex);
      pushTri(r0[j], r1[jn], r1[j], hex);
    }
  }
  const cap = (ring: [number, number, number][], y: number, isTop: boolean) => {
    const cz = ring.reduce((acc, p) => acc + p[2], 0) / n;
    const centre: [number, number, number] = [0, y, cz];
    const hex = typeof color === 'number' ? color : color(isTop ? rings.length - 2 : 0, true);
    for (let j = 0; j < n; j++) {
      const jn = (j + 1) % n;
      if (isTop) pushTri(centre, ring[j], ring[jn], hex);
      else pushTri(centre, ring[jn], ring[j], hex);
    }
  };
  cap(rings[0], stations[0].y, false);
  cap(rings[rings.length - 1], stations[stations.length - 1].y, true);

  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return new Mesh(geo, mat(0xffffff, { vertexColors: true, roughness: 0.74, metalness: 0.12 }));
}

// ---------------------------------------------------------------------------
// 3. Ogive spinner & sculpted tapered 3-blade propeller
// ---------------------------------------------------------------------------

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
  /** Optional small tip cap accent (e.g. hollow cannon aperture). */
  hollowTip?: boolean;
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
 * Three-blade constant-speed WW2 propeller pivot (`propeller`) with a smooth ogive
 * `LatheGeometry` spinner, sculpted tapered pitched blades with painted tips, and
 * a subtle spinning blur disc.
 */
export function buildProp3Blade(opts: Prop3BladeOptions): Group {
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(...opts.position);
  if (opts.spin !== undefined) propeller.userData.spin = opts.spin;

  const spinnerMat = mat(opts.spinnerColor, { roughness: 0.42, metalness: 0.25 });
  const bladeMat = mat(opts.bladeColor ?? 0x202224, { roughness: 0.52, metalness: 0.35 });
  const tipMat = mat(opts.tipColor ?? 0xd8a820, { roughness: 0.48, metalness: 0.1 });
  const bandMat = mat(opts.spinnerBandColor ?? 0x2d3033, { roughness: 0.46, metalness: 0.35 });

  // Smooth parabolic ogive profile rotated so +Y maps to -Z (forward).
  const hasBand = opts.spinnerBandColor !== undefined;
  const splitT = hasBand ? 0.28 : 0;
  const buildOgive = (t0: number, t1: number, steps: number, material: MeshStandardMaterial) => {
    const pts: Vector2[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = t0 + (t1 - t0) * (i / steps);
      const r = t >= 0.999 ? (opts.hollowTip ? opts.spinnerRadius * 0.18 : 0.004) : Math.max(0.004, opts.spinnerRadius * Math.pow(1 - t * t, 0.58));
      pts.push(new Vector2(r, t * opts.spinnerLength));
    }
    const geo = new LatheGeometry(pts, 14);
    geo.rotateX(-Math.PI / 2);
    return new Mesh(geo, material);
  };

  if (hasBand) {
    add(propeller, buildOgive(0, splitT, 3, bandMat), 0, 0, 0.06);
    add(propeller, buildOgive(splitT, 1, 8, spinnerMat), 0, 0, 0.06);
  } else {
    add(propeller, buildOgive(0, 1, 10, spinnerMat), 0, 0, 0.06);
    const plate = new CylinderGeometry(opts.spinnerRadius, opts.spinnerRadius * 1.01, 0.06, 14);
    plate.rotateX(Math.PI / 2);
    add(propeller, new Mesh(plate, bandMat), 0, 0, 0.03);
  }

  if (opts.hollowTip) {
    const bore = new CircleGeometry(opts.spinnerRadius * 0.19, 10);
    bore.rotateY(Math.PI);
    add(propeller, new Mesh(bore, mat(0x111213, { roughness: 0.9 })), 0, 0, 0.06 - opts.spinnerLength - 0.002);
  }

  // Sculpted tapered propeller blades (shank -> broad mid-chord -> rounded tip).
  const r0 = opts.spinnerRadius * 0.52;
  const rTip = opts.radius;
  const rSplit = r0 + (rTip - r0) * 0.85;
  const w = opts.bladeWidth ?? 0.21;

  const makeBladePart = (y0: number, y1: number, w0: number, wMid: number, w1: number, roundTip: boolean) => {
    const shape = new Shape();
    const ym = (y0 + y1) * 0.52;
    shape.moveTo(-w0 * 0.5, y0);
    shape.quadraticCurveTo(-wMid * 0.54, ym, -w1 * 0.5, roundTip ? y1 - 0.04 : y1);
    if (roundTip) shape.quadraticCurveTo(0, y1 + 0.025, w1 * 0.5, y1 - 0.04);
    else shape.lineTo(w1 * 0.5, y1);
    shape.quadraticCurveTo(wMid * 0.52, ym, w0 * 0.5, y0);
    shape.closePath();
    const geo = new ExtrudeGeometry(shape, { depth: 0.028, bevelEnabled: false, curveSegments: 4 });
    geo.translate(0, 0, -0.014);
    return geo;
  };

  const shankGeo = new CylinderGeometry(0.038, 0.046, r0 * 0.75 + 0.08, 7);
  const bodyGeo = makeBladePart(r0, rSplit, w * 0.48, w * 1.08, w * 0.78, false);
  const tipGeo = makeBladePart(rSplit, rTip, w * 0.78, w * 0.72, w * 0.46, true);

  for (let i = 0; i < 3; i++) {
    const arm = new Group();
    // Offset 60° so no stationary blade stands vertically across the cockpit gunsight.
    arm.rotation.z = Math.PI / 3 + (i * Math.PI * 2) / 3;
    const bladeGroup = new Group();
    bladeGroup.rotation.y = 0.34;
    const shank = new Mesh(shankGeo, bandMat);
    shank.position.y = r0 * 0.65;
    bladeGroup.add(shank, new Mesh(bodyGeo, bladeMat), new Mesh(tipGeo, tipMat));
    arm.add(bladeGroup);
    propeller.add(arm);
  }

  propeller.add(
    new Mesh(
      new CircleGeometry(opts.radius, 28),
      new MeshStandardMaterial({
        color: 0x222222,
        transparent: true,
        opacity: 0.08,
        side: DoubleSide,
        depthWrite: false,
      }),
    ),
  );

  return propeller;
}

// ---------------------------------------------------------------------------
// 4. Sculpted multi-station WW2 canopy (zero floating bars!) + turtledeck
// ---------------------------------------------------------------------------

export interface CanopyStation {
  z: number;
  hw: number;
  yBase: number;
  yTop: number;
  /** Arch cross-section profile (`'round'` for Spitfire/Zero, `'angular'` for Bf 109 E). */
  arch?: 'round' | 'angular';
}

export interface WW2CanopyOptions {
  stations: CanopyStation[];
  frameColor: number;
  glassColor?: number;
  opacity?: number;
  frameRadius?: number;
  /** Indices of stations that get full transverse hoops (default: all). */
  hoopIndices?: number[];
  /** Arch vertex indices receiving longitudinal rails (default: sills + crown + shoulders). */
  railIndices?: number[];
}

function canopyArchPoints(st: CanopyStation): [number, number, number][] {
  const h = st.yTop - st.yBase;
  if (st.arch === 'angular') {
    // Crisp flat-sided & flat-topped Bf 109 E canopy framing.
    return [
      [-st.hw, st.yBase, st.z],
      [-st.hw * 0.88, st.yBase + h * 0.56, st.z],
      [-st.hw * 0.54, st.yBase + h * 0.96, st.z],
      [0, st.yTop, st.z],
      [st.hw * 0.54, st.yBase + h * 0.96, st.z],
      [st.hw * 0.88, st.yBase + h * 0.56, st.z],
      [st.hw, st.yBase, st.z],
    ];
  }
  // Smooth rounded dome arch (Spitfire / Zero / P-40).
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI - (i * Math.PI) / 6;
    pts.push([Math.cos(a) * st.hw, st.yBase + Math.sin(a) * h, st.z]);
  }
  return pts;
}

/**
 * Multi-station lofted WW2 canopy (`canopy`, hidden in cockpit view) whose painted frame bars
 * trace the exact lofted arch vertices — zero floating roof-rack bars.
 */
export function buildWW2Canopy(opts: WW2CanopyOptions): Group {
  const canopy = named(new Group(), 'canopy');
  const glassMat = new MeshStandardMaterial({
    color: opts.glassColor ?? 0x9ec6d8,
    roughness: 0.08,
    metalness: 0.45,
    transparent: true,
    opacity: opts.opacity ?? 0.36,
    flatShading: true,
    side: DoubleSide,
    depthWrite: false,
  });
  const frameMat = mat(opts.frameColor, { roughness: 0.62, metalness: 0.18 });
  const r = opts.frameRadius ?? 0.016;

  const rings = opts.stations.map(canopyArchPoints);
  const pos: number[] = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    for (let j = 0; j < a.length - 1; j++) {
      pos.push(...a[j], ...a[j + 1], ...b[j + 1], ...a[j], ...b[j + 1], ...b[j]);
    }
  }
  const glassGeo = new BufferGeometry();
  glassGeo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  glassGeo.computeVertexNormals();
  canopy.add(new Mesh(glassGeo, glassMat));

  const hoopSet = new Set(opts.hoopIndices ?? opts.stations.map((_, i) => i));
  const v3 = (p: [number, number, number]) => new Vector3(p[0], p[1], p[2]);
  for (let i = 0; i < rings.length; i++) {
    if (!hoopSet.has(i)) continue;
    const ring = rings[i];
    for (let j = 0; j < ring.length - 1; j++) {
      canopy.add(bar(v3(ring[j]), v3(ring[j + 1]), r, frameMat, 5));
    }
  }

  const railIdx = opts.railIndices ?? [0, 1, 3, 5, 6];
  for (let i = 0; i < rings.length - 1; i++) {
    for (const j of railIdx) {
      const rr = j === 0 || j === 6 ? r * 1.25 : r * 0.85;
      canopy.add(bar(v3(rings[i][j]), v3(rings[i + 1][j]), rr, frameMat, 5));
    }
  }

  return canopy;
}

/**
 * Painted rear fuselage turtledeck fairing sitting directly behind the canopy (in `exterior`),
 * tapering smoothly back into the aft spine.
 */
export function buildTurtledeck(stations: CanopyStation[], color: number | ((seg: number, edge: number) => number)): Mesh {
  const loftStations: LoftStation[] = stations.map((st) => {
    const arch = canopyArchPoints(st);
    // Arch runs port->starboard over top; reverse so closed loft runs anticlockwise seen from +Z.
    const pts: [number, number][] = arch.reverse().map(([x, y]) => [x, y]);
    pts.push([-st.hw * 0.96, st.yBase - 0.04], [st.hw * 0.96, st.yBase - 0.04]);
    return { z: st.z, points: pts };
  });
  const geo = loft(loftStations, (seg, edge) => (typeof color === 'number' ? color : color(seg, edge)));
  return new Mesh(geo, mat(0xffffff, { vertexColors: true, roughness: 0.74, metalness: 0.12 }));
}

/** Shared tinted canopy glass material with crisp specular reflection and no depth-write artifacts. */
export function makeCanopyGlass(color = 0x9ec6d8, opacity = 0.30): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    roughness: 0.08,
    metalness: 0.45,
    transparent: true,
    opacity,
    flatShading: true,
    side: DoubleSide,
    depthWrite: false,
  });
}

/** Flat-faceted transparent quad pane defined by exact 3D corners `a, b, c, d`. */
export function addCanopyQuad(
  parent: Group,
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  d: [number, number, number],
  glassMat: MeshStandardMaterial,
): void {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  geo.computeVertexNormals();
  parent.add(new Mesh(geo, glassMat));
}

/** Flat-faceted transparent triangular pane defined by exact 3D corners `a, b, c`. */
export function addCanopyTri(
  parent: Group,
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  glassMat: MeshStandardMaterial,
): void {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([...a, ...b, ...c], 3));
  geo.computeVertexNormals();
  parent.add(new Mesh(geo, glassMat));
}

/** Lofted smooth glass shell from explicit point rings (for custom blown hoods and teardrops). */
export function buildCanopyShell(rings: [number, number, number][][], glassMat: MeshStandardMaterial): Mesh {
  const pos: number[] = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    for (let j = 0; j < a.length - 1; j++) {
      pos.push(...a[j], ...a[j + 1], ...b[j + 1], ...a[j], ...b[j + 1], ...b[j]);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return new Mesh(geo, glassMat);
}

export interface WW2PilotOptions {
  /** Collar / scarf colour (defaults to a cream silk scarf). */
  collar?: number;
  /** Make the collar a puffy life vest (e.g. the Luftwaffe yellow Schwimmweste). */
  lifeVest?: boolean;
  /** Flying helmet colour. */
  helmet?: number;
  /** Goggle lens colour. */
  goggles?: number;
}

/**
 * Low-profile seated WW2 pilot (hidden in cockpit view) sized so the helmet sits naturally
 * inside closed fighter canopies without clipping through the upper glass. The torso is a
 * rounded chest with sloping shoulders and arms reaching down to the controls, so it reads
 * as a person through the glass rather than a box.
 */
export function buildWW2Pilot(eye: Vector3, jacket: number, opts: WW2PilotOptions = {}): Group {
  const pilot = new Group();
  pilot.userData.hideInCockpit = true;
  const jacketMat = mat(jacket, { roughness: 0.86 });
  const leather = mat(opts.helmet ?? 0x3b2416, { roughness: 0.88 });
  const x = eye.x, y = eye.y, z = eye.z;

  // Rounded chest, wider than deep, tucked down inside the cockpit coaming.
  const chest = new Mesh(new SphereGeometry(0.17, 12, 8), jacketMat);
  chest.scale.set(1.0, 0.9, 0.62);
  add(pilot, chest, x, y - 0.32, z + 0.15);
  // Sloping shoulders and upper arms reaching forward and down towards stick and throttle.
  for (const s of [-1, 1] as const) {
    add(pilot, new Mesh(new SphereGeometry(0.068, 8, 6), jacketMat), x + s * 0.145, y - 0.245, z + 0.15);
    pilot.add(bar(new Vector3(x + s * 0.16, y - 0.26, z + 0.15), new Vector3(x + s * 0.15, y - 0.44, z + 0.0), 0.05, jacketMat, 8));
  }
  // Neck.
  const neck = new Mesh(new CylinderGeometry(0.042, 0.048, 0.09, 10), mat(0xc49a7c, { roughness: 0.8 }));
  add(pilot, neck, x, y - 0.165, z + 0.11);
  // Scarf, or a puffy life-vest collar.
  const collar = new Mesh(
    new SphereGeometry(opts.lifeVest ? 0.11 : 0.075, 10, 6),
    mat(opts.collar ?? 0xe6dfd0, { roughness: 0.9 }),
  );
  collar.scale.set(opts.lifeVest ? 1.35 : 1.25, 0.42, opts.lifeVest ? 0.95 : 0.9);
  add(pilot, collar, x, y - 0.2, z + 0.11);
  // Rounded leather flying helmet seated cleanly below canopy crest.
  const head = new Mesh(new SphereGeometry(0.088, 10, 8), leather);
  head.scale.set(0.92, 1.04, 1.02);
  add(pilot, head, x, y - 0.09, z + 0.10);
  // Goggles across the brow.
  add(
    pilot,
    new Mesh(new BoxGeometry(0.13, 0.032, 0.035), mat(opts.goggles ?? 0x9fb7c0, { metalness: 0.6, roughness: 0.2 })),
    x,
    y - 0.075,
    z + 0.015,
  );
  return pilot;
}

/**
 * Smooth Catmull-Rom curve through 2D points, with `perSegment` samples between each pair.
 * Handy for turning a few profile points (e.g. a fin's leading edge) into a rounded outline.
 */
export function catmullRom2(points: [number, number][], perSegment = 4): [number, number][] {
  const out: [number, number][] = [];
  const n = points.length;
  const pt = (i: number) => points[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) {
    const p0 = pt(i - 1), p1 = pt(i), p2 = pt(i + 1), p3 = pt(i + 2);
    for (let k = 0; k < perSegment; k++) {
      const t = k / perSegment, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push([...points[n - 1]]);
  return out;
}

// ---------------------------------------------------------------------------
// 5. Upgraded retractable taildragger landing gear
// ---------------------------------------------------------------------------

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
  /** Strut / oleo housing colour. */
  strutColor?: number;
  /** Wheel door colour (matches wing underside). */
  doorColor: number;
  /** Wheel hub colour. */
  hubColor?: number;
  /** Optional outward/inward wheel door side offset relative to strut. */
  doorSide?: 1 | -1;
}

function contouredTireGeometry(radius: number, width: number): LatheGeometry {
  const hw = width * 0.5;
  const rRim = radius * 0.52;
  const rSh = radius * 0.9;
  const pts: Vector2[] = [
    new Vector2(rRim, -hw * 0.85),
    new Vector2(rSh, -hw),
    new Vector2(radius, -hw * 0.55),
    new Vector2(radius, hw * 0.55),
    new Vector2(rSh, hw),
    new Vector2(rRim, hw * 0.85),
  ];
  const geo = new LatheGeometry(pts, 18);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

/**
 * Retractable taildragger landing gear group (`gear`), positioned so tire bottoms
 * sit flush at `mainWheel[1]` and `tail[1]`.
 */
export function buildRetractableGear(opts: RetractableGearOptions): Group {
  const gear = named(new Group(), 'gear');
  const tireMat = mat(0x1f2124, { roughness: 0.9, metalness: 0.06 });
  const strutMat = mat(opts.strutColor ?? 0x6f767c, { roughness: 0.45, metalness: 0.52 });
  const chromeMat = mat(0xcfd6dc, { roughness: 0.22, metalness: 0.85 });
  const hubMat = mat(opts.hubColor ?? 0x5c6268, { roughness: 0.44, metalness: 0.5 });
  const doorMat = mat(opts.doorColor, { roughness: 0.76, metalness: 0.1 });

  const [wx, wy, wz] = opts.mainWheel;
  const [rx, ry, rz] = opts.mainRoot;
  const r = opts.wheelRadius;
  const width = opts.wheelWidth ?? 0.16;
  const axleY = wy + r;
  const doorSide = opts.doorSide ?? 1;

  const mainTireGeo = contouredTireGeometry(r, width);
  const mainHubGeo = new CylinderGeometry(r * 0.5, r * 0.46, width * 0.72, 12).rotateZ(Math.PI / 2);
  const hubCapGeo = new CylinderGeometry(r * 0.2, r * 0.2, width * 0.92, 10).rotateZ(Math.PI / 2);

  for (const s of [-1, 1] as const) {
    const rootPt = new Vector3(s * rx, ry, rz);
    const midPt = rootPt.clone().lerp(new Vector3(s * wx, axleY, wz), 0.56);
    const axlePt = new Vector3(s * wx, axleY, wz);
    const strutDir = axlePt.clone().sub(rootPt).normalize();

    // Painted upper oleo cylinder + bright metallic lower sliding piston.
    gear.add(bar(rootPt, midPt, 0.044, strutMat, 8));
    gear.add(bar(midPt, axlePt, 0.032, chromeMat, 8));

    // Scissor torque links hugging the forward face of the oleo.
    const knee = midPt.clone().add(new Vector3(0, -0.08, -0.14));
    gear.add(bar(midPt.clone().add(new Vector3(0, 0.07, -0.03)), knee, 0.014, strutMat, 5));
    gear.add(bar(knee, axlePt.clone().add(new Vector3(0, 0.08, -0.03)), 0.014, strutMat, 5));

    // Secondary retraction brace strut.
    const bracePt = rootPt.clone().lerp(axlePt, 0.45);
    gear.add(bar(new Vector3(s * rx * 0.72, ry + 0.02, rz + 0.34), bracePt, 0.020, strutMat, 5));

    // Thin contoured wheel door hugging the oleo strut cleanly.
    const strutLen = rootPt.distanceTo(axlePt);
    const door = new Mesh(new BoxGeometry(0.022, strutLen * 0.86, 0.29), doorMat);
    door.position.copy(rootPt.clone().lerp(axlePt, 0.48));
    door.position.x += s * doorSide * 0.068;
    door.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), strutDir);
    gear.add(door);

    // Lower stub axle + contoured tire + recessed metallic wheel dish.
    const wheelX = s * (wx + doorSide * 0.015);
    gear.add(bar(axlePt, new Vector3(wheelX, axleY, wz), 0.028, chromeMat, 6));
    add(gear, new Mesh(mainTireGeo, tireMat), wheelX, axleY, wz);
    add(gear, new Mesh(mainHubGeo, hubMat), wheelX, axleY, wz);
    add(gear, new Mesh(hubCapGeo, chromeMat), wheelX, axleY, wz);
  }

  // Forked tail wheel.
  const tr = opts.tailWheelRadius ?? 0.12;
  const tailAxleY = opts.tail[1] + tr;
  const tailRoot = new Vector3(...opts.tailRoot);
  const tailAxle = new Vector3(opts.tail[0], tailAxleY, opts.tail[2]);
  const forkTop = tailRoot.clone().lerp(tailAxle, 0.52);
  gear.add(bar(tailRoot, forkTop, 0.024, strutMat, 6));
  for (const s of [-1, 1] as const) {
    gear.add(bar(forkTop, new Vector3(opts.tail[0] + s * 0.052, tailAxleY, opts.tail[2]), 0.012, strutMat, 5));
  }
  add(gear, new Mesh(contouredTireGeometry(tr, 0.078), tireMat), opts.tail[0], tailAxleY, opts.tail[2]);
  add(gear, new Mesh(new CylinderGeometry(tr * 0.45, tr * 0.45, 0.09, 10).rotateZ(Math.PI / 2), hubMat), opts.tail[0], tailAxleY, opts.tail[2]);

  return gear;
}

// ---------------------------------------------------------------------------
// 6. Variant-specific unobstructed WW2 cockpit interior
// ---------------------------------------------------------------------------

export type WW2CockpitVariant = 'zero' | 'spitfire' | 'bf109' | 'p40';

/**
 * Enclosed WW2 fighter cockpit interior (`cockpit`), built directly around `eye`.
 * Panel & reflector gunsight sit cleanly below the sightline so the horizon and
 * nose tip remain unobstructed. Must be a direct child of `root` (NOT `exterior`).
 */
export function buildWW2Cockpit(
  cockpit: Group,
  eye: Vector3,
  interiorColor: number,
  frameColor: number,
  halfWidth = 0.42,
  variant: WW2CockpitVariant = 'spitfire',
): void {
  const dark = mat(0x1f2225, { roughness: 0.62, metalness: 0.25 });
  const gunmetal = mat(0x2d3136, { roughness: 0.45, metalness: 0.55 });
  const interior = mat(interiorColor, { roughness: 0.82, metalness: 0.12 });
  const frame = mat(frameColor, { roughness: 0.62, metalness: 0.2 });

  const eyeY = eye.y;
  const eyeZ = eye.z;
  const panelZ = eyeZ - 0.58;
  const panelY = eyeY - 0.27;
  const w = halfWidth * 2;
  const sx = halfWidth / 0.42;

  // Instrument panel, dark curved coaming, and footwell bulkhead.
  add(cockpit, new Mesh(new BoxGeometry(w, 0.24, 0.04), dark), 0, panelY, panelZ);
  add(cockpit, new Mesh(new BoxGeometry(w + 0.04, 0.44, 0.04), interior), 0, panelY - 0.34, panelZ + 0.01);
  add(cockpit, new Mesh(new BoxGeometry(w + 0.02, 0.036, 0.18), dark), 0, panelY + 0.135, panelZ + 0.02);

  // Subtle brass/amber/white dials arranged per aircraft family.
  const faceMat = new MeshStandardMaterial({ color: 0x0b0d0e, roughness: 0.45 });
  const rimColor = variant === 'zero' ? 0xb49658 : variant === 'bf109' ? 0x6f7578 : 0xc8c2b0;
  const rimMat = new MeshStandardMaterial({ color: rimColor, roughness: 0.35, metalness: 0.45 });
  const needleMat = new MeshStandardMaterial({ color: 0xf4f0e4, emissive: 0x777058 });
  const warnMat = new MeshStandardMaterial({ color: 0xd8a820, emissive: 0x5c4208 });

  const layout: [number, number, number][] =
    variant === 'spitfire'
      ? [
          [-0.29, 0.04, 0.034], [-0.15, 0.06, 0.042], [0, 0.062, 0.045], [0.15, 0.06, 0.042], [0.29, 0.04, 0.034],
          [-0.15, -0.045, 0.038], [0, -0.045, 0.038], [0.15, -0.045, 0.038],
        ]
      : [
          [-0.27, 0.048, 0.042], [-0.10, 0.056, 0.046], [0.10, 0.056, 0.046], [0.27, 0.048, 0.042],
          [-0.19, -0.055, 0.035], [0, -0.058, 0.032], [0.19, -0.055, 0.035],
        ];
  for (const [dx, dy, r] of layout) {
    const dial = new Group();
    dial.position.set(dx * sx, panelY + dy, panelZ + 0.023);
    dial.add(new Mesh(new CircleGeometry(r, 16), faceMat));
    add(dial, new Mesh(new RingGeometry(r, r + 0.007, 16), rimMat), 0, 0, 0.001);
    const needle = add(dial, new Mesh(new BoxGeometry(0.004, r * 0.72, 0.002), dx === 0 && dy > 0 ? warnMat : needleMat), 0, r * 0.30, 0.002);
    needle.rotation.z = dx * 8 + dy * 11;
    cockpit.add(dial);
  }

  // Low-profile reflector gunsight with clear combiner glass + delicate amber reticle ring.
  add(cockpit, new Mesh(new CylinderGeometry(0.034, 0.04, 0.042, 10), gunmetal), 0, panelY + 0.168, panelZ + 0.085);
  const sightGlass = add(
    cockpit,
    new Mesh(
      new BoxGeometry(0.082, 0.072, 0.004),
      new MeshStandardMaterial({ color: 0x8cdbc8, transparent: true, opacity: 0.22, roughness: 0.08, side: DoubleSide, depthWrite: false }),
    ),
    0,
    panelY + 0.226,
    panelZ + 0.088,
  );
  sightGlass.rotation.x = -0.38;
  const reticleMat = new MeshBasicMaterial({ color: 0xffc64b, transparent: true, opacity: 0.85, side: DoubleSide });
  const reticle = add(cockpit, new Mesh(new RingGeometry(0.014, 0.0165, 20), reticleMat), 0, panelY + 0.232, panelZ + 0.092);
  reticle.rotation.x = -0.15;
  add(cockpit, new Mesh(new CircleGeometry(0.003, 10), reticleMat), 0, panelY + 0.232, panelZ + 0.093);

  // Control stick (authentic spade grip on Spitfire, curved grip on others).
  cockpit.add(bar(new Vector3(0, panelY - 0.38, panelZ + 0.32), new Vector3(0, panelY - 0.09, panelZ + 0.28), 0.016, gunmetal, 6));
  if (variant === 'spitfire') {
    const spade = new Mesh(new RingGeometry(0.032, 0.044, 14), gunmetal);
    add(cockpit, spade, 0, panelY - 0.06, panelZ + 0.278);
  } else {
    add(cockpit, new Mesh(new CylinderGeometry(0.019, 0.022, 0.075, 6), dark), 0, panelY - 0.065, panelZ + 0.278);
  }

  // Side consoles, port throttle/prop quadrant levers, and starboard trim wheel.
  for (const s of [-1, 1] as const) {
    add(cockpit, new Mesh(new BoxGeometry(0.06, 0.32, 1.38), interior), s * halfWidth, eyeY - 0.28, eyeZ - 0.04);
    add(cockpit, new Mesh(new BoxGeometry(0.09, 0.04, 1.24), dark), s * (halfWidth - 0.045), eyeY - 0.22, eyeZ - 0.04);
  }
  const knobColors = variant === 'zero' ? [0xd02a2a, 0x222222, 0x5688d0] : [0x222222, 0x2d68b0, 0xc82a2a];
  knobColors.forEach((c, idx) => {
    const zPos = eyeZ - 0.22 + idx * 0.055;
    cockpit.add(bar(new Vector3(-halfWidth + 0.06, eyeY - 0.22, zPos), new Vector3(-halfWidth + 0.08, eyeY - 0.145, zPos - 0.02), 0.006, gunmetal, 4));
    add(cockpit, new Mesh(new SphereGeometry(0.012, 8, 6), mat(c, { roughness: 0.45 })), -halfWidth + 0.08, eyeY - 0.14, zPos - 0.02);
  });
  const trimWheel = new Mesh(new CylinderGeometry(0.045, 0.045, 0.014, 14).rotateZ(Math.PI / 2), gunmetal);
  add(cockpit, trimWheel, halfWidth - 0.05, eyeY - 0.22, eyeZ - 0.18);

  // Cockpit floor & rear armour headrest.
  add(cockpit, new Mesh(new BoxGeometry(w + 0.04, 0.04, 1.45), interior), 0, panelY - 0.50, eyeZ - 0.02);
  add(cockpit, new Mesh(new BoxGeometry(0.28, 0.34, 0.04), dark), 0, eyeY + 0.02, eyeZ + 0.42);

  // Variant-matched windscreen framing keeping the forward sightline wide open.
  const fr = (a: Vector3, b: Vector3, rad = 0.014) => cockpit.add(bar(a, b, rad, frame, 5));
  const y0 = panelY + 0.14;
  const zWind = panelZ + 0.04;
  const y1 = eyeY + (variant === 'bf109' ? 0.20 : 0.23);
  const zTop = eyeZ - 0.22;
  const topW = halfWidth * (variant === 'bf109' ? 0.56 : 0.68);
  const br = variant === 'bf109' || variant === 'p40' ? 0.019 : 0.013;
  fr(new Vector3(-halfWidth + 0.02, y0, zWind), new Vector3(-topW, y1, zTop), br);
  fr(new Vector3(halfWidth - 0.02, y0, zWind), new Vector3(topW, y1, zTop), br);
  fr(new Vector3(-topW, y1, zTop), new Vector3(topW, y1, zTop), br);
  if (variant === 'zero' || variant === 'p40') {
    fr(new Vector3(-halfWidth + 0.02, y0, zWind + 0.24), new Vector3(-topW, y1, zTop + 0.06), br * 0.78);
    fr(new Vector3(halfWidth - 0.02, y0, zWind + 0.24), new Vector3(topW, y1, zTop + 0.06), br * 0.78);
  }
  fr(new Vector3(-topW, y1, zTop), new Vector3(-halfWidth, y0, eyeZ + 0.62), br * 0.9);
  fr(new Vector3(topW, y1, zTop), new Vector3(halfWidth, y0, eyeZ + 0.62), br * 0.9);
}

// ---------------------------------------------------------------------------
// 7. National markings & exterior detailing helpers
// ---------------------------------------------------------------------------

/**
 * Early-WW2 USAAF national insignia: blue disc, crisp 5-point white star, red centre dot, facing +Z.
 */
export function usaafStar(radius: number): Group {
  const g = new Group();
  const blueMat = mat(0x1b3466, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const whiteMat = mat(0xf2f0ea, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 });
  const redMat = mat(0xb82226, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 });

  const disc = new Mesh(new CircleGeometry(radius, 24), blueMat);
  disc.position.z = 0.002;
  g.add(disc);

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
 * RAF vertical red/white/blue fin flash facing +Z. Pass `side` (`1` starboard, `-1` port)
 * so the red stripe always faces forward (`-Z`) on both sides of the fin after rotating `side * Math.PI/2`.
 */
export function rafFinFlash(width: number, height: number, side: 1 | -1 = 1): Group {
  const g = new Group();
  const w3 = width / 3;
  // Rotating around Y by +PI/2 maps local +X -> -Z (forward); by -PI/2 maps local -X -> -Z.
  const fwdSign = side === 1 ? 1 : -1;
  const stripes: [number, number][] = [
    [fwdSign * w3, 0xa82424],
    [0, 0xf2f0ea],
    [-fwdSign * w3, 0x1b3466],
  ];
  stripes.forEach(([x, color], i) => {
    const m = mat(color, { polygonOffset: true, polygonOffsetFactor: -2 - i, polygonOffsetUnits: -4 });
    const p = new Mesh(new PlaneGeometry(w3 + 0.002, height), m);
    p.position.set(x, 0, 0.002);
    g.add(p);
  });
  return g;
}

/**
 * Six angled tubular ejector exhaust stacks along one flank of a liquid-cooled V12 nose,
 * plus the named `exhaust_1` / `exhaust_2` smoke emitter node.
 */
export function buildExhaustRow(
  parent: Object3D,
  index: 1 | 2,
  side: 1 | -1,
  x: number,
  y: number,
  zStart: number,
  zEnd: number,
  count = 6,
  color = 0x26282a,
): void {
  const stackMat = mat(color, { roughness: 0.52, metalness: 0.48 });
  const stubGeo = new CylinderGeometry(0.024, 0.032, 0.14, 6);
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const z = zStart + (zEnd - zStart) * t;
    const stub = new Mesh(stubGeo, stackMat);
    stub.rotation.x = Math.PI * 0.62;
    stub.rotation.z = side * -0.45;
    add(parent, stub, x, y, z);
  }
  const ex = named(new Object3D(), `exhaust_${index}`);
  ex.position.set(x + side * 0.07, y, (zStart + zEnd) * 0.5 + 0.08);
  parent.add(ex);
}

/**
 * Subtle port (red) / starboard (green) wingtip navigation lights plus optional pitot tube.
 */
export function addNavLights(
  parent: Object3D,
  leftTip: [number, number, number],
  rightTip: [number, number, number],
  pitot?: { start: [number, number, number]; end: [number, number, number]; color?: number },
): void {
  const redLight = new Mesh(
    new SphereGeometry(0.038, 8, 6),
    new MeshStandardMaterial({ color: 0xd82828, emissive: 0x6a1010, roughness: 0.2 }),
  );
  add(parent, redLight, ...leftTip);
  const greenLight = new Mesh(
    new SphereGeometry(0.038, 8, 6),
    new MeshStandardMaterial({ color: 0x28b856, emissive: 0x0e5c24, roughness: 0.2 }),
  );
  add(parent, greenLight, ...rightTip);
  if (pitot) {
    parent.add(bar(new Vector3(...pitot.start), new Vector3(...pitot.end), 0.011, mat(pitot.color ?? 0x2d3033, { metalness: 0.55, roughness: 0.4 }), 5));
  }
}

/**
 * Elliptical half-wing planform outline `[x (span), forward]` (forward = -z),
 * retained for compatibility with any helper callers.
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
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = side * halfSpan * Math.sin((t * Math.PI) / 2);
    const c = halfChord * Math.cos((t * Math.PI) / 2);
    pts.push([x, mid + c * 0.92 + Math.sin(t * Math.PI) * 0.05]);
  }
  for (let i = steps - 1; i >= 0; i--) {
    const t = i / steps;
    const x = side * halfSpan * Math.sin((t * Math.PI) / 2);
    const c = halfChord * Math.cos((t * Math.PI) / 2);
    pts.push([x, mid - c * 1.08 - Math.sin(t * Math.PI) * 0.04]);
  }
  if (side < 0) pts.reverse();
  return pts;
}

/**
 * Smooth lofted aerodynamic wing-root fairing blending wing root into curved fuselage flanks.
 */
export function buildWingRootFillet(
  side: 1 | -1,
  xInner: number,
  xOuter: number,
  yWing: number,
  leZ: number,
  teZ: number,
  color: number,
): Mesh {
  const stations: LoftStation[] = [];
  const steps = 5;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = leZ + (teZ - leZ) * t;
    const bulge = Math.sin(t * Math.PI);
    const h = 0.06 + 0.16 * bulge;
    const xi = side * xInner;
    const xo = side * (xInner + (xOuter - xInner) * (0.45 + 0.55 * bulge));
    const xMin = Math.min(xi, xo);
    const xMax = Math.max(xi, xo);
    const xm = (xMin + xMax) * 0.5;
    stations.push({
      z,
      points: [
        [xMax, yWing - 0.04],
        [side === 1 ? xMin : xMax, yWing + h],
        [xm, yWing + h * 0.65],
        [xMin, yWing - 0.04],
      ],
    });
  }
  return buildLoftMesh(stations, () => color, { roughness: 0.76, metalness: 0.1 });
}

/**
 * Curved multi-segment stripe or cowl band (`LatheGeometry` slice) oriented along -Z..+Z,
 * useful for rounded NACA radial cowlings.
 */
export function buildRadialCowling(
  profile: [z: number, r: number][],
  color: number,
  roughness = 0.6,
  metalness = 0.25,
): Mesh {
  // Lathe revolves around +Y; rotateX(-PI/2) maps +Y -> -Z, so pass y = -z.
  const pts = profile.map(([z, r]) => new Vector2(r, -z));
  const geo = new LatheGeometry(pts, 18);
  geo.rotateX(-Math.PI / 2);
  return new Mesh(geo, mat(color, { roughness, metalness, side: DoubleSide }));
}

/**
 * Recessed rectangular radiator bath with chamfered leading intake lip, dark core face,
 * and angled rear cooling exit flap.
 */
export function buildRadiatorPod(
  width: number,
  height: number,
  length: number,
  bodyColor: number,
  coreColor = 0x16181a,
): Group {
  const g = new Group();
  const bodyMat = mat(bodyColor, { roughness: 0.76, metalness: 0.1 });
  const coreMat = mat(coreColor, { roughness: 0.88, metalness: 0.2 });

  // Tapered aerodynamic bath loft along Z (-length/2 forward -> +length/2 aft).
  const hw = width * 0.5;
  const hl = length * 0.5;
  const stations: LoftStation[] = [
    ww2Station(-hl, hw * 0.92, -height * 0.88, 0.02, { topFullness: 1.3, bottomFullness: 1.3 }),
    ww2Station(-hl * 0.65, hw, -height, 0.04, { topFullness: 1.3, bottomFullness: 1.25 }),
    ww2Station(hl * 0.45, hw * 0.94, -height * 0.92, 0.04, { topFullness: 1.3, bottomFullness: 1.25 }),
    ww2Station(hl, hw * 0.72, -height * 0.42, 0.02, { topFullness: 1.3, bottomFullness: 1.3 }),
  ];
  g.add(buildLoftMesh(stations, () => bodyColor, { roughness: 0.76, metalness: 0.1 }));

  // Dark recessed intake core face.
  add(g, new Mesh(new BoxGeometry(width * 0.72, height * 0.66, 0.04), coreMat), 0, -height * 0.43, -hl + 0.02);
  // Subtle splitter louver bar across intake.
  add(g, new Mesh(new BoxGeometry(width * 0.76, 0.018, 0.06), bodyMat), 0, -height * 0.43, -hl + 0.01);
  // Slightly ajar rear cooling shutter flap.
  const shutter = new Mesh(new BoxGeometry(width * 0.64, height * 0.14, 0.14), bodyMat);
  shutter.rotation.x = 0.28;
  add(g, shutter, 0, -height * 0.42, hl - 0.04);

  return g;
}

/** Smooth angled antenna mast + thin taut wire running back to the vertical fin tip. */
export function addRadioMastAndWire(
  parent: Object3D,
  base: [number, number, number],
  top: [number, number, number],
  finAnchor: [number, number, number],
  mastColor: number,
  wireColor = 0x202224,
): void {
  parent.add(bar(new Vector3(...base), new Vector3(...top), 0.014, mat(mastColor, { roughness: 0.6, metalness: 0.2 }), 5));
  parent.add(bar(new Vector3(...top), new Vector3(...finAnchor), 0.004, mat(wireColor, { roughness: 0.5, metalness: 0.5 }), 3));
}

// ---------------------------------------------------------------------------
// Camouflage edge refinement
// ---------------------------------------------------------------------------

/** A camouflage pattern: scalar fields whose zero lines are the paint edges, and a colour rule. */
export interface CamoPattern {
  /** Fields of model-space position; each field's sign (>= 0 or < 0) splits the surface in two. */
  fields: ((x: number, y: number, z: number) => number)[];
  /** Colour (an exact sRGB hex, e.g. a livery key) for a region, given each field's sign there. */
  colorOf: (positive: boolean[]) => number;
  /** True when every field is linear in position, so cuts are exact without pre-splitting. */
  linear?: boolean;
}

interface CamoVert {
  p: Vector3;
  n: Vector3;
}

/**
 * Give baked per-face camouflage crisp, smooth paint edges without changing the shape.
 *
 * Coarse loft and wing faces each carry a single colour, so a pattern sampled once per face
 * shows up as a blocky checkerboard. This takes every triangle whose colour is one of
 * `camoKeys`, cuts it (in its own plane) exactly along each field's zero line, and colours
 * each piece with `pattern.colorOf`. Straight-line fields (splinter schemes) come out exact;
 * curved ones are followed closely because large triangles are first split to `maxEdge`.
 * Triangles of any other colour (undersides, markings) are left alone.
 *
 * Fields get model-space coordinates: the geometry's local position plus `offset` (the
 * mesh's position in the model, e.g. a control-surface hinge pivot).
 */
export function refineCamo(
  geo: BufferGeometry,
  camoKeys: number[],
  pattern: CamoPattern,
  opts: { offset?: Vector3; maxEdge?: number } = {},
): BufferGeometry {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const pos = src.getAttribute('position');
  const col = src.getAttribute('color');
  if (!col) return geo;
  if (!src.getAttribute('normal')) src.computeVertexNormals();
  const nrm = src.getAttribute('normal');
  const off = opts.offset ?? new Vector3();
  const maxEdge = pattern.linear ? Infinity : (opts.maxEdge ?? 0.5);
  const keys = camoKeys.map((k) => new Color(k));
  const c = new Color();
  const isCamo = (i: number) => {
    c.fromBufferAttribute(col, i);
    return keys.some((k) => Math.abs(k.r - c.r) + Math.abs(k.g - c.g) + Math.abs(k.b - c.b) < 0.02);
  };
  const field = (f: number, v: Vector3) => pattern.fields[f](v.x + off.x, v.y + off.y, v.z + off.z);

  const outPos: number[] = [];
  const outCol: number[] = [];
  const outNrm: number[] = [];
  const emit = (v: CamoVert) => {
    outPos.push(v.p.x, v.p.y, v.p.z);
    outNrm.push(v.n.x, v.n.y, v.n.z);
    outCol.push(c.r, c.g, c.b);
  };
  const lerpV = (a: CamoVert, b: CamoVert, t: number): CamoVert => ({
    p: a.p.clone().lerp(b.p, t),
    n: a.n.clone().lerp(b.n, t).normalize(),
  });

  /** Split a convex polygon by field `f`; returns its non-empty [positive, negative] parts. */
  const split = (poly: CamoVert[], f: number): [CamoVert[], CamoVert[]] => {
    const vals = poly.map((v) => field(f, v.p));
    const pos: CamoVert[] = [];
    const neg: CamoVert[] = [];
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length;
      const a = vals[i], b = vals[j];
      (a >= 0 ? pos : neg).push(poly[i]);
      if ((a >= 0) !== (b >= 0)) {
        const cut = lerpV(poly[i], poly[j], a / (a - b));
        pos.push(cut);
        neg.push(cut);
      }
    }
    return [pos.length >= 3 ? pos : [], neg.length >= 3 ? neg : []];
  };

  const piece = (tri: CamoVert[]) => {
    let parts: { poly: CamoVert[]; signs: boolean[] }[] = [{ poly: tri, signs: [] }];
    for (let f = 0; f < pattern.fields.length; f++) {
      const next: typeof parts = [];
      for (const part of parts) {
        const [pp, nn] = split(part.poly, f);
        if (pp.length) next.push({ poly: pp, signs: [...part.signs, true] });
        if (nn.length) next.push({ poly: nn, signs: [...part.signs, false] });
      }
      parts = next;
    }
    for (const { poly, signs } of parts) {
      c.setHex(pattern.colorOf(signs));
      for (let k = 1; k < poly.length - 1; k++) {
        emit(poly[0]);
        emit(poly[k]);
        emit(poly[k + 1]);
      }
    }
  };

  const vert = (i: number): CamoVert => ({
    p: new Vector3().fromBufferAttribute(pos, i),
    n: new Vector3().fromBufferAttribute(nrm, i),
  });
  for (let t = 0; t < pos.count; t += 3) {
    const a = vert(t), b = vert(t + 1), d = vert(t + 2);
    if (!isCamo(t)) {
      for (const k of [0, 1, 2]) {
        c.fromBufferAttribute(col, t + k);
        emit(k === 0 ? a : k === 1 ? b : d);
      }
      continue;
    }
    // Probe the paint colour over the triangle; where it doesn't change, keep the triangle whole.
    const probe = new Vector3();
    const colorAt = (v: Vector3) => pattern.colorOf(pattern.fields.map((_, f) => field(f, v) >= 0));
    let first = -1;
    let uniform = true;
    for (let i = 0; i <= 4 && uniform; i++) {
      for (let j = 0; j <= 4 - i; j++) {
        probe.set(0, 0, 0).addScaledVector(a.p, 1 - (i + j) / 4).addScaledVector(b.p, i / 4).addScaledVector(d.p, j / 4);
        const hex = colorAt(probe);
        if (first < 0) first = hex;
        else if (hex !== first) {
          uniform = false;
          break;
        }
      }
    }
    if (uniform) {
      c.setHex(first);
      emit(a);
      emit(b);
      emit(d);
      continue;
    }
    // Large triangles are first split evenly so curved paint edges can bend smoothly.
    const longest = Math.max(a.p.distanceTo(b.p), b.p.distanceTo(d.p), d.p.distanceTo(a.p));
    const n = Math.min(12, Math.max(1, Math.ceil(longest / maxEdge)));
    const at = (i: number, j: number): CamoVert => {
      const wa = 1 - (i + j) / n, wb = i / n, wd = j / n;
      return {
        p: new Vector3().addScaledVector(a.p, wa).addScaledVector(b.p, wb).addScaledVector(d.p, wd),
        n: new Vector3().addScaledVector(a.n, wa).addScaledVector(b.n, wb).addScaledVector(d.n, wd).normalize(),
      };
    };
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n - i; j++) {
        piece([at(i, j), at(i + 1, j), at(i, j + 1)]);
        if (j < n - i - 1) piece([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
      }
    }
  }

  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(outPos, 3));
  out.setAttribute('normal', new Float32BufferAttribute(outNrm, 3));
  out.setAttribute('color', new Float32BufferAttribute(outCol, 3));
  return out;
}

/**
 * Luftwaffe-style splinter camouflage: straight cuts at a few fixed angles divide the surface
 * into sharp-cornered polygons that alternate between two colours, mirrored about x = 0.
 * Each line is [nx, nz, d]: points with |x|*nx + z*nz > d lie on its far side.
 */
export function splinterCamo(
  colorA: number,
  colorB: number,
  lines: [nx: number, nz: number, d: number][],
): CamoPattern {
  return {
    // The first field splits at x = 0 so each line is a straight cut on either side.
    fields: [
      (x) => x,
      ...lines.map(([nx, nz, d]) => (x: number, _y: number, z: number) => Math.abs(x) * nx + z * nz - d),
    ],
    colorOf: (sg) => (sg.slice(1).filter(Boolean).length % 2 ? colorB : colorA),
    linear: true,
  };
}
