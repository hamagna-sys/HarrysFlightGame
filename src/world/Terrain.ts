import { BufferAttribute, Color, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { smoothstep } from '../flight/math';
import { fbm, valueNoise } from './noise';
import { frontLineOffset, sommeNaturalHeight } from './Somme';
import { westernFrontNaturalHeight, wfFrontLineOffset } from './WesternFront';

/** An area levelled flat, e.g. for an airfield. Heading is clockwise from north (-Z). */
export interface FlatArea {
  x: number;
  z: number;
  heading: number;
  halfLength: number;
  halfWidth: number;
  /** Width of the blend back into natural terrain around the flat area, metres. */
  blend: number;
}

export type TerrainShape = 'island' | 'flat' | 'somme' | 'western-front';

/** Height of the level farmland on the flat map (just above the sea plane so they never fight). */
export const FLAT_GROUND = 5;

/** Flat zones extend this far past the requested area so the coarse terrain grid is level under it. */
const FLAT_PADDING = 160;

/** Low-poly, flat-shaded island terrain built from a height grid. */
export class Terrain {
  readonly size: number;
  readonly segments: number;
  readonly mesh: Mesh;
  private readonly heights: Float32Array;
  private readonly cell: number;
  private readonly half: number;

  /** Level height of each flat area, in the order given. */
  readonly flatElevations: number[];

  constructor(
    private readonly seed = 7,
    size = 32000,
    segments = 220,
    private readonly flats: FlatArea[] = [],
    readonly shape: TerrainShape = 'island',
  ) {
    this.half = size / 2;
    // Each flat area sits at the average natural height under it.
    this.flatElevations = flats.map((f) => {
      let sum = 0;
      let n = 0;
      for (let a = -f.halfLength; a <= f.halfLength; a += 50) {
        for (let b = -f.halfWidth; b <= f.halfWidth; b += 25) {
          const p = flatToWorld(f, a, b);
          sum += this.natural(p.x, p.z);
          n++;
        }
      }
      return sum / n;
    });
    this.size = size;
    this.segments = segments;
    this.cell = size / segments;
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

  /** Terrain shape including levelled areas. */
  sample(x: number, z: number): number {
    let h = this.natural(x, z);
    this.flats.forEach((f, i) => {
      const dx = x - f.x;
      const dz = z - f.z;
      const along = dx * Math.sin(f.heading) - dz * Math.cos(f.heading);
      const across = dx * Math.cos(f.heading) + dz * Math.sin(f.heading);
      const outside = Math.hypot(
        Math.max(0, Math.abs(along) - f.halfLength - FLAT_PADDING),
        Math.max(0, Math.abs(across) - f.halfWidth - FLAT_PADDING),
      );
      const w = 1 - smoothstep(0, f.blend, outside);
      h += (this.flatElevations[i] - h) * w;
    });
    return h;
  }

  /** Analytic terrain shape before any levelling. */
  private natural(x: number, z: number): number {
    if (this.shape === 'flat') {
      // Level ground right out to the edge of the map, then a drop into the sea.
      const r = Math.max(Math.abs(x), Math.abs(z)) / this.half;
      const mask = 1 - smoothstep(0.93, 0.99, r);
      return FLAT_GROUND * mask + -220 * (1 - mask);
    }
    if (this.shape === 'somme') {
      return sommeNaturalHeight(x, z, this.half);
    }
    if (this.shape === 'western-front') {
      return westernFrontNaturalHeight(x, z, this.half);
    }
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
    const wheat = new Color(0xb5a85a);
    const meadow = new Color(0x7a9a45);
    const mud = new Color(0x75644c);
    const chalk = new Color(0xd2cab6);
    const ploughed = new Color(0x7d6b4d);
    const marsh = new Color(0x5d8542);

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

      if (this.shape === 'flat' && h > 0) {
        // Patchwork farmland: fields of grass, crops and the odd wood, so you can judge speed and height.
        const field = valueNoise(cx / 700, cz / 700, 21);
        if (field < 0.3) color.copy(forest);
        else if (field > 0.72) color.copy(wheat);
        else color.copy(grass).lerp(meadow, valueNoise(cx / 350, cz / 350, 5));
      } else if (this.shape === 'somme' && h > 0) {
        // Spring 1916 Picardy: lush farmland & river meadows bisected by a chalk-and-mud trench scar.
        const dFront = Math.abs(frontLineOffset(cx, cz));
        if (dFront < 380) {
          const scar = valueNoise(cx / 180, cz / 180, 41);
          color.copy(mud).lerp(chalk, smoothstep(0.55, 0.85, scar));
        } else if (h < 62) {
          color.copy(marsh).lerp(meadow, valueNoise(cx / 400, cz / 400, 17));
        } else {
          const field = valueNoise(cx / 620, cz / 620, 29);
          if (field < 0.22) color.copy(forest);
          else if (field < 0.34) color.copy(ploughed);
          else if (field > 0.76) color.copy(wheat);
          else color.copy(grass).lerp(meadow, valueNoise(cx / 340, cz / 340, 13));
          // Blend into the scarred front-line belt cleanly.
          if (dFront < 640) color.lerp(mud, 1 - smoothstep(380, 640, dFront));
        }
      } else if (this.shape === 'western-front' && h > 0) {
        // Autumn 1917 Western Front: muted olive/russet/wheat patchwork torn open by a wide mud-and-chalk scar.
        const dFront = Math.abs(wfFrontLineOffset(cx, cz));
        const autumnMeadow = new Color(0x6e7b44);
        const autumnOlive = new Color(0x4b5d33);
        const autumnWheat = new Color(0xa68f4a);
        const autumnRusset = new Color(0x7c5a37);
        const shellMud = new Color(0x524535);
        const dampSilt = new Color(0x454139);
        const scarChalk = new Color(0xb7ad98);
        const ridgeStone = new Color(0x8a8374);

        if (dFront < 480) {
          const patch = valueNoise(cx / 150, cz / 150, 53);
          const wet = valueNoise(cx / 220, cz / 220, 61);
          color.copy(shellMud).lerp(dampSilt, smoothstep(0.42, 0.72, wet));
          color.lerp(scarChalk, smoothstep(0.58, 0.86, patch) * 0.74);
          if (h > 142 || slope > 0.16) {
            color.lerp(ridgeStone, Math.min(0.68, smoothstep(142, 200, h) * 0.55 + smoothstep(0.14, 0.32, slope) * 0.45));
          }
        } else {
          if (h < 68) {
            color.copy(marsh).lerp(autumnMeadow, 0.45 + valueNoise(cx / 380, cz / 380, 19) * 0.5);
          } else {
            const field = valueNoise(cx / 560, cz / 560, 31);
            if (field < 0.24) color.copy(autumnOlive);
            else if (field < 0.39) color.copy(autumnRusset);
            else if (field > 0.74) color.copy(autumnWheat);
            else color.copy(autumnMeadow).lerp(ploughed, valueNoise(cx / 310, cz / 310, 11) * 0.35);
          }
          if (h > 152 || slope > 0.15) {
            const cliff = smoothstep(0.14, 0.34, slope) * 0.75;
            const high = smoothstep(152, 225, h) * 0.6;
            color.lerp(ridgeStone, Math.min(0.75, high + cliff));
          }
          // Scorched earth transition belt flanking both reserve lines.
          if (dFront < 1080) {
            const scorch = 1 - smoothstep(480, 1080, dFront);
            color.lerp(mud, scorch * 0.78);
            if (dFront < 720) color.lerp(shellMud, (1 - smoothstep(480, 720, dFront)) * 0.55);
          }
        }
      } else if (h < -4) color.copy(seabed);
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

function flatToWorld(f: FlatArea, along: number, across: number): { x: number; z: number } {
  const dx = Math.sin(f.heading);
  const dz = -Math.cos(f.heading);
  return { x: f.x + dx * along - dz * across, z: f.z + dz * along + dx * across };
}
