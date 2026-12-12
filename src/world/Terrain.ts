import { BufferAttribute, Color, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { smoothstep } from '../flight/math';
import { fbm, valueNoise } from './noise';

/** Low-poly, flat-shaded island terrain built from a height grid. */
export class Terrain {
  readonly size: number;
  readonly segments: number;
  readonly mesh: Mesh;
  private readonly heights: Float32Array;
  private readonly cell: number;
  private readonly half: number;

  constructor(
    private readonly seed = 7,
    size = 32000,
    segments = 220,
  ) {
    this.size = size;
    this.segments = segments;
    this.cell = size / segments;
    this.half = size / 2;
    const n = segments + 1;
    this.heights = new Float32Array(n * n);

    const indexed = new PlaneGeometry(size, size, segments, segments);
    indexed.rotateX(-Math.PI / 2);
    const pos = indexed.attributes.position as BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = this.sample(x, z);
      pos.setY(i, h);
      const ix = Math.round((x + this.half) / this.cell);
      const iz = Math.round((z + this.half) / this.cell);
      this.heights[iz * n + ix] = h;
    }

    // Non-indexed so every triangle gets its own flat colour and normal.
    const geometry = indexed.toNonIndexed();
    indexed.dispose();
    geometry.computeVertexNormals();
    this.colorize(geometry.attributes.position as BufferAttribute, geometry);

    this.mesh = new Mesh(
      geometry,
      new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 }),
    );
    this.mesh.receiveShadow = true;
  }

  /** Analytic terrain shape. */
  sample(x: number, z: number): number {
    const nx = x / 5500;
    const nz = z / 5500;
    const base = fbm(nx, nz, 5, this.seed);
    const ridgeNoise = fbm(nx * 1.8 + 11, nz * 1.8 - 7, 4, this.seed + 100);
    const ridge = Math.pow(1 - Math.abs(ridgeNoise * 2 - 1), 3);
    let h = (base - 0.42) * 1500 + ridge * 1100 * smoothstep(0.45, 0.7, base);

    // Sink the edges into the sea so the map reads as an island chain.
    const r = Math.max(Math.abs(x), Math.abs(z)) / this.half;
    const mask = 1 - smoothstep(0.7, 0.97, r);
    h = h * mask + -220 * (1 - mask);
    return h;
  }

  /** Height of the rendered terrain surface at (x, z); deep water outside the map. */
  heightAt(x: number, z: number): number {
    const n = this.segments + 1;
    const gx = (x + this.half) / this.cell;
    const gz = (z + this.half) / this.cell;
    if (gx < 0 || gz < 0 || gx >= this.segments || gz >= this.segments) return -220;
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const h00 = this.heights[iz * n + ix];
    const h10 = this.heights[iz * n + ix + 1];
    const h01 = this.heights[(iz + 1) * n + ix];
    const h11 = this.heights[(iz + 1) * n + ix + 1];
    return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
  }

  private colorize(pos: BufferAttribute, geometry: PlaneGeometry | ReturnType<PlaneGeometry['toNonIndexed']>): void {
    const colors = new Float32Array(pos.count * 3);
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    const color = new Color();
    const sand = new Color(0xd8c98f);
    const seabed = new Color(0x8b8462);
    const grass = new Color(0x5d8a3a);
    const forest = new Color(0x3e6b30);
    const rock = new Color(0x77706a);
    const snow = new Color(0xf2f5f8);

    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      const h = (a.y + b.y + c.y) / 3;
      const cx = (a.x + b.x + c.x) / 3;
      const cz = (a.z + b.z + c.z) / 3;
      const normalY = b.clone().sub(a).cross(c.clone().sub(a)).normalize().y;
      const slope = 1 - Math.abs(normalY);
      const jitter = (valueNoise(cx / 300, cz / 300, 3) - 0.5) * 0.12;

      if (h < -4) color.copy(seabed);
      else if (h < 18) color.copy(sand);
      else if (h > 1150 && slope < 0.5) color.copy(snow);
      else if (slope > 0.35 || h > 950) color.copy(rock);
      else if (h > 450) color.copy(forest).lerp(rock, smoothstep(700, 950, h));
      else color.copy(grass).lerp(forest, valueNoise(cx / 1500, cz / 1500, 9));

      color.offsetHSL(0, 0, jitter);
      for (let k = 0; k < 3; k++) {
        colors[(i + k) * 3] = color.r;
        colors[(i + k) * 3 + 1] = color.g;
        colors[(i + k) * 3 + 2] = color.b;
      }
    }
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
  }
}
