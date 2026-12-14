import { frontLineOffset } from '../world/Somme';
import { UNIT_SETS, type UnitSet } from './units';

/** Anything the minimap can draw terrain from. */
export interface MinimapTerrain {
  /** Side length of the square terrain in metres, centred on the origin. */
  readonly size: number;
  heightAt(x: number, z: number): number;
  /** 'flat' maps are all farmland, so low ground is drawn green rather than as beach. */
  readonly shape?: string;
}

export interface MinimapState {
  /** Player position (world metres). */
  x: number;
  z: number;
  /** Heading of the nose, radians clockwise from north (-Z). */
  heading: number;
  /** Heading of the mouse aim, or null to hide the aim line. */
  aimHeading: number | null;
  /** Enemy aircraft to show (world metres, heading as above). */
  contacts?: { x: number; z: number; heading: number }[];
}

const BASE_RESOLUTION = 1024;
const SEA = '#2b6c8f';
/** Visible width of the map in metres, per zoom level. M cycles through them. */
const ZOOM_LEVELS = [6000, 12000, 34000];
/** The widest zoom shows the whole map centred on the island instead of on the player. */
const WHOLE_MAP = ZOOM_LEVELS.length - 1;
const GRID_SPACING = 2000;

/**
 * North-up minimap in the corner of the HUD.
 * The terrain is pre-rendered once into an offscreen image with hill shading.
 */
export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly base: HTMLCanvasElement;
  private zoomIndex = 1;
  /** Units for the scale bar. */
  units: UnitSet = UNIT_SETS.imperial;
  /** Landing strips to mark on the map. */
  airfields: readonly { x: number; z: number; heading: number; length: number; width: number }[] = [];

  constructor(
    root: HTMLElement,
    private readonly terrain: MinimapTerrain,
    cssSize = 210,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'minimap';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = this.canvas.height = Math.round(cssSize * dpr);
    this.canvas.style.width = this.canvas.style.height = `${cssSize}px`;
    root.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.base = this.renderBase();
  }

  cycleZoom(): void {
    this.zoomIndex = (this.zoomIndex + 1) % ZOOM_LEVELS.length;
  }

  update(s: MinimapState): void {
    const ctx = this.ctx;
    const px = this.canvas.width;
    const view = ZOOM_LEVELS[this.zoomIndex];
    const scale = px / view; // canvas pixels per metre
    const half = this.terrain.size / 2;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = SEA;
    ctx.fillRect(0, 0, px, px);

    // World -> canvas: north (-Z) is up, east (+X) is right.
    // Centred on the player, except at the whole-map zoom.
    const whole = this.zoomIndex === WHOLE_MAP;
    const cx = whole ? 0 : s.x;
    const cz = whole ? 0 : s.z;
    ctx.setTransform(scale, 0, 0, scale, px / 2 - cx * scale, px / 2 - cz * scale);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.base, -half, -half, this.terrain.size, this.terrain.size);

    // Grid.
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1 / scale;
    ctx.beginPath();
    const minX = Math.floor((cx - view) / GRID_SPACING) * GRID_SPACING;
    const minZ = Math.floor((cz - view) / GRID_SPACING) * GRID_SPACING;
    for (let g = minX; g <= cx + view; g += GRID_SPACING) {
      ctx.moveTo(g, cz - view);
      ctx.lineTo(g, cz + view);
    }
    for (let g = minZ; g <= cz + view; g += GRID_SPACING) {
      ctx.moveTo(cx - view, g);
      ctx.lineTo(cx + view, g);
    }
    ctx.stroke();

    // Map edge.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5 / scale;
    ctx.strokeRect(-half, -half, this.terrain.size, this.terrain.size);

    // Airfields: a pale strip, never thinner than a few pixels.
    ctx.fillStyle = '#e9f5c8';
    for (const f of this.airfields) {
      ctx.save();
      ctx.translate(f.x, f.z);
      ctx.rotate(f.heading);
      const w = Math.max(f.width, 4 / scale);
      const l = Math.max(f.length, 10 / scale);
      ctx.fillRect(-w / 2, -l / 2, w, l);
      ctx.restore();
    }

    // Enemies: red arrowheads, pinned to the frame edge when out of view.
    const u0 = px / 210;
    for (const c of s.contacts ?? []) {
      const m = 8 * u0;
      const ex = Math.min(px - m, Math.max(m, px / 2 + (c.x - cx) * scale));
      const ey = Math.min(px - m, Math.max(m, px / 2 + (c.z - cz) * scale));
      ctx.setTransform(1, 0, 0, 1, ex, ey);
      ctx.rotate(c.heading);
      ctx.fillStyle = '#ff5a4a';
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.lineWidth = 1.2 * u0;
      ctx.beginPath();
      ctx.moveTo(0, -6.5 * u0);
      ctx.lineTo(5 * u0, 5 * u0);
      ctx.lineTo(-5 * u0, 5 * u0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Player overlays in canvas pixels (clamped to the frame if the player is off the map view).
    const margin = 10;
    const playerX = Math.min(px - margin, Math.max(margin, px / 2 + (s.x - cx) * scale));
    const playerY = Math.min(px - margin, Math.max(margin, px / 2 + (s.z - cz) * scale));
    ctx.setTransform(1, 0, 0, 1, playerX, playerY);
    const u = px / 210; // keep symbols the same size on any canvas resolution

    if (s.aimHeading !== null) {
      ctx.save();
      ctx.rotate(s.aimHeading);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.setLineDash([4 * u, 4 * u]);
      ctx.lineWidth = 1.5 * u;
      ctx.beginPath();
      ctx.moveTo(0, -10 * u);
      ctx.lineTo(0, -px);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.rotate(s.heading);
    ctx.fillStyle = '#c8ffd0';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 1.5 * u;
    ctx.beginPath();
    ctx.moveTo(0, -9 * u);
    ctx.lineTo(6.5 * u, 7 * u);
    ctx.lineTo(0, 3.5 * u);
    ctx.lineTo(-6.5 * u, 7 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // North marker (top-left badge) and scale bar.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(16 * u, 16 * u, 10 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `bold ${12 * u}px Consolas, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#c8ffd0';
    ctx.fillText('N', 16 * u, 16.5 * u);

    const [barMetres, barLabel] = this.units.scaleBars[view >= 20000 ? 2 : view >= 10000 ? 1 : 0];
    const barPx = barMetres * scale;
    const x0 = 10 * u;
    const y0 = px - 12 * u;
    ctx.strokeStyle = '#c8ffd0';
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(x0, y0 - 4 * u);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + barPx, y0);
    ctx.lineTo(x0 + barPx, y0 - 4 * u);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.font = `${11 * u}px Consolas, Menlo, monospace`;
    ctx.fillStyle = '#c8ffd0';
    ctx.fillText(barLabel, x0 + barPx + 5 * u, y0 + 2 * u);
  }

  /** Pre-render the terrain as a shaded relief image. */
  private renderBase(): HTMLCanvasElement {
    const n = BASE_RESOLUTION;
    const size = this.terrain.size;
    const cell = size / n;
    const half = size / 2;
    const heights = new Float32Array(n * n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        heights[j * n + i] = this.terrain.heightAt(-half + (i + 0.5) * cell, -half + (j + 0.5) * cell);
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = n;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(n, n);
    const at = (i: number, j: number) => heights[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];

    for (let j = 0; j < n; j++) {
      const wz = -half + (j + 0.5) * cell;
      for (let i = 0; i < n; i++) {
        const wx = -half + (i + 0.5) * cell;
        const h = at(i, j);
        const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * cell);
        const dz = (at(i, j + 1) - at(i, j - 1)) / (2 * cell);
        const slope = Math.hypot(dx, dz);
        // Light from the north-west.
        const shade = Math.max(0.55, Math.min(1.25, 1 + (-dx - dz) * 0.9));
        let rgb: [number, number, number];
        if (this.terrain.shape === 'flat' && h > 0) {
          rgb = FARMLAND;
        } else if (this.terrain.shape === 'somme' && h > 0) {
          rgb = Math.abs(frontLineOffset(wx, wz)) < 430 ? NO_MANS_LAND : h < 20 ? RIVER_MEADOW : FARMLAND;
        } else {
          rgb = colourFor(h, slope);
        }
        const [r, g, b] = rgb;
        const k = h <= 0 ? 1 : shade;
        const o = (j * n + i) * 4;
        image.data[o] = Math.min(255, r * k);
        image.data[o + 1] = Math.min(255, g * k);
        image.data[o + 2] = Math.min(255, b * k);
        image.data[o + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }
}

const FARMLAND: [number, number, number] = [104, 140, 66];
const RIVER_MEADOW: [number, number, number] = [94, 136, 78];
const NO_MANS_LAND: [number, number, number] = [142, 126, 98];

function colourFor(h: number, slope: number): [number, number, number] {
  if (h <= 0) {
    // Shallow water near the coast is lighter.
    const t = Math.min(1, -h / 120);
    return [64 - 21 * t, 140 - 32 * t, 170 - 27 * t];
  }
  if (h < 18) return [216, 201, 143];
  if (h > 1150 && slope < 0.6) return [240, 243, 246];
  if (slope > 0.45 || h > 950) return [128, 121, 114];
  if (h > 450) return [70, 108, 54];
  return [93, 138, 58];
}
