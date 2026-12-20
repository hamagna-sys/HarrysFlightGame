import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  Object3D,
  Shape,
  Vector3,
} from 'three';

/** Shared building blocks for procedural aircraft models. */

export function named<T extends Object3D>(o: T, name: string): T {
  o.name = name;
  return o;
}

export function add<T extends Object3D>(parent: Object3D, o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

/** Flat-shaded standard material. */
export function mat(color: number, extra: MeshStandardMaterialParameters = {}): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, flatShading: true, roughness: 0.8, metalness: 0.05, ...extra });
}

/**
 * A control surface whose pivot sits on its hinge line. The geometry is built with the
 * hinge at z = 0 and the surface extending behind it (+Z); all meshes share the pivot.
 */
export function surface(name: string, meshes: Mesh[], x: number, y: number, hingeZ: number): Group {
  const pivot = named(new Group(), name);
  pivot.position.set(x, y, hingeZ);
  for (const m of meshes) pivot.add(m);
  return pivot;
}

/** Thin cylinder between two points (struts, wires, tubes). */
export function bar(a: Vector3, b: Vector3, radius: number, material: Material, sides = 5): Mesh {
  const dir = b.clone().sub(a);
  const mesh = new Mesh(new CylinderGeometry(radius, radius, dir.length(), sides), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

/**
 * A flat horizontal slab (wing, tailplane) from a planform outline.
 * Points are [x (span), forward], where forward = -z. The slab is centred on y = 0.
 */
export function slab(points: [number, number][], thickness: number): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (const [x, f] of points.slice(1)) shape.lineTo(x, f);
  shape.closePath();
  const geo = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2); // shape y -> -Z (forward), extrusion -> +Y
  geo.translate(0, -thickness / 2, 0);
  return geo;
}

/**
 * A flat vertical slab (fin, rudder) from a side outline.
 * Points are [forward, up], where forward = -z. The slab is centred on x = 0.
 */
export function sideSlab(points: [number, number][], thickness: number): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (const [f, u] of points.slice(1)) shape.lineTo(f, u);
  shape.closePath();
  const geo = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.rotateY(Math.PI / 2); // shape x -> -Z (forward), extrusion -> +X
  geo.translate(-thickness / 2, 0, 0);
  return geo;
}

export interface LoftStation {
  z: number;
  /** Cross-section outline, anticlockwise seen from behind (+Z): [x, y] pairs. */
  points: [number, number][];
}

/**
 * Skin a series of cross-sections (all with the same number of points) into a closed body,
 * like a fuselage. `color(segment, edge)` gives each face's colour (segment = index between
 * stations, edge = index of the outline edge); use with a material that has vertexColors.
 */
export function loft(stations: LoftStation[], color?: (segment: number, edge: number) => number): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const n = stations[0].points.length;
  const c3 = new Color();
  const pushTri = (a: number[], b: number[], c: number[], hex: number) => {
    pos.push(...a, ...b, ...c);
    c3.setHex(hex); // converts sRGB hex to the linear values vertex colours need
    for (let i = 0; i < 3; i++) col.push(c3.r, c3.g, c3.b);
  };
  const p = (s: LoftStation, j: number) => [s.points[j % n][0], s.points[j % n][1], s.z];
  for (let i = 0; i < stations.length - 1; i++) {
    const s0 = stations[i];
    const s1 = stations[i + 1];
    for (let j = 0; j < n; j++) {
      const hex = color ? color(i, j) : 0xffffff;
      const a = p(s0, j);
      const b = p(s0, j + 1);
      const c = p(s1, j + 1);
      const d = p(s1, j);
      pushTri(a, b, c, hex);
      pushTri(a, c, d, hex);
    }
  }
  // End caps.
  for (const [s, front] of [[stations[0], true], [stations[stations.length - 1], false]] as const) {
    const cx = s.points.reduce((t, q) => t + q[0], 0) / n;
    const cy = s.points.reduce((t, q) => t + q[1], 0) / n;
    const centre = [cx, cy, s.z];
    const hex = color ? color(front ? 0 : stations.length - 2, 0) : 0xffffff;
    for (let j = 0; j < n; j++) {
      if (front) pushTri(centre, p(s, j + 1), p(s, j), hex);
      else pushTri(centre, p(s, j), p(s, j + 1), hex);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Concentric national-marking discs (outermost first), facing +Z.
 * Each ring is drawn slightly in front of the previous one to avoid flicker.
 */
export function roundel(rings: [radius: number, color: number][]): Group {
  const g = new Group();
  rings.forEach(([r, color], i) => {
    const m = new Mesh(
      new CircleGeometry(r, 20),
      mat(color, { polygonOffset: true, polygonOffsetFactor: -1 - i, polygonOffsetUnits: -4 - i * 4 }),
    );
    m.position.z = 0.002 * (i + 1);
    g.add(m);
  });
  return g;
}

/** Clip a convex outline to x0 <= x <= x1 (used to cut stripes out of a shape). */
export function clipX(points: [number, number][], x0: number, x1: number): [number, number][] {
  const clip = (pts: [number, number][], keep: (x: number) => boolean, edge: number) => {
    const out: [number, number][] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const ka = keep(a[0]);
      const kb = keep(b[0]);
      if (ka) out.push(a);
      if (ka !== kb) {
        const t = (edge - a[0]) / (b[0] - a[0]);
        out.push([edge, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  };
  return clip(clip(points, (x) => x >= x0, x0), (x) => x <= x1, x1);
}

/**
 * Hit zone for the stacked wings of a biplane or triplane: one thin box per wing, spread over the
 * height `h`, so shots through the gap between the wings miss. Name it `hit_wing_L` / `hit_wing_R`.
 */
export function stackedWingHit(name: string, wings: 2 | 3, w: number, h: number, d: number, material: Material, thickness = 0.45): Group {
  const group = new Group();
  group.name = name;
  const t = Math.min(thickness, h / wings);
  for (let i = 0; i < wings; i++) {
    const slabBox = new Mesh(new BoxGeometry(w, t, d), material);
    slabBox.position.y = -h / 2 + t / 2 + ((h - t) * i) / (wings - 1);
    group.add(slabBox);
  }
  return group;
}
