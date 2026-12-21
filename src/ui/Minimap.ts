import {
  ALBERT_BAPAUME_ROAD,
  ANCRE_RIVER_PATH,
  frontLineOffset,
  SOMME_FRONT_LINE,
  SOMME_RIVER_PATH,
  type MapLabel,
} from '../world/Somme';
import {
  WF_BROOK_PATH,
  WF_EXTRA_ROADS,
  WF_FRONT_LINE,
  wfFrontLineOffset,
  WF_LAKES,
  WF_LANES,
  WF_RAIL_LINES,
  WF_RIVER_PATH,
} from '../world/WesternFront';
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
  contacts?: { x: number; z: number; heading: number; bomber?: boolean }[];
  /** Allied AI aircraft to show (cyan arrowheads). */
  allies?: { x: number; z: number; heading: number; bomber?: boolean }[];
  /** Base Assault opposing bases. */
  bases?: { x: number; z: number; friendly: boolean; hpRatio: number }[];
  /** Observation balloons to mark on the map (amber diamonds for enemy, cyan for friendly). */
  balloons?: { x: number; z: number; friendly?: boolean }[];
  /** Artillery batteries to mark on the map (small triangle markers). */
  artillery?: { x: number; z: number; friendly?: boolean }[];
  /** Supply depots to mark on the map (small outlined squares). */
  depots?: { x: number; z: number; friendly?: boolean }[];
  /** Ground units (tanks, armored cars, infantry, trucks). */
  units?: { x: number; z: number; heading: number; friendly: boolean; kind: 'tank' | 'armored-car' | 'infantry' | 'truck' }[];
  /** AA gun pits to mark on the map (small dots). */
  aaGuns?: { x: number; z: number; friendly?: boolean }[];
}

const BASE_RESOLUTION = 1024;
const SEA = '#2b6c8f';
/** Visible width of the map in metres, per zoom level. M cycles through them. */
const ZOOM_LEVELS = [6000, 12000, 34000];
/** The widest zoom shows the whole map centred on the island instead of on the player. */
const WHOLE_MAP = ZOOM_LEVELS.length - 1;
const GRID_SPACING = 2000;

/**
 * North-up minimap in the corner of the HUD, plus an expandable Tactical Map
 * overlay (toggled with N or Tab) showing the entire sector with labeled locations.
 * The terrain is pre-rendered once into an offscreen image with hill shading.
 */
export class Minimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly base: HTMLCanvasElement;
  private readonly fullOverlay: HTMLDivElement;
  private readonly fullCanvas: HTMLCanvasElement;
  private readonly fullCtx: CanvasRenderingContext2D;
  private readonly fullTitle: HTMLSpanElement;
  private readonly legendEl: HTMLDivElement;
  private readonly legendItems: Record<'ally' | 'balloon' | 'depot' | 'artillery' | 'unit', HTMLSpanElement>;
  private fullOpen = false;
  private zoomIndex = 1;
  /** Units for the scale bar. */
  units: UnitSet = UNIT_SETS.imperial;
  /** Landing strips to mark on the map. */
  airfields: readonly { x: number; z: number; heading: number; length: number; width: number; team?: 'player' | 'enemy' }[] = [];
  /** Labeled locations shown on the Tactical Map overlay (and nearby on the minimap). */
  labels: readonly MapLabel[] = [];
  /** Display title for the Tactical Map header. */
  mapName = 'Tactical Map';

  constructor(
    root: HTMLElement,
    private readonly terrain: MinimapTerrain,
    cssSize = 210,
  ) {
    const wrap = document.createElement('div');
    wrap.className = 'minimap-wrap';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'minimap';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = this.canvas.height = Math.round(cssSize * dpr);
    this.canvas.style.width = this.canvas.style.height = `${cssSize}px`;
    wrap.appendChild(this.canvas);

    const hint = document.createElement('div');
    hint.className = 'minimap-hint';
    hint.textContent = 'M zoom · N / Tab map';
    wrap.appendChild(hint);
    root.appendChild(wrap);

    this.ctx = this.canvas.getContext('2d')!;
    this.base = this.renderBase();

    // Expandable full-sector Tactical Map overlay with labeled locations.
    this.fullOverlay = document.createElement('div');
    this.fullOverlay.className = 'tactical-map hidden';
    const frame = document.createElement('div');
    frame.className = 'tactical-map-frame';

    const header = document.createElement('div');
    header.className = 'tactical-map-head';
    this.fullTitle = document.createElement('span');
    this.fullTitle.className = 'tactical-map-title';
    const closeHint = document.createElement('span');
    closeHint.className = 'tactical-map-close';
    closeHint.textContent = 'N / Tab to close';
    header.append(this.fullTitle, closeHint);

    this.fullCanvas = document.createElement('canvas');
    this.fullCanvas.className = 'tactical-map-canvas';
    const fullPx = Math.round(720 * dpr);
    this.fullCanvas.width = this.fullCanvas.height = fullPx;
    this.fullCtx = this.fullCanvas.getContext('2d')!;

    this.legendEl = document.createElement('div');
    this.legendEl.className = 'tactical-map-legend';
    this.legendEl.innerHTML =
      this.terrain.shape === 'somme' || this.terrain.shape === 'western-front'
        ? '<span><i class="lg-dot lg-you"></i>You</span>' +
          '<span><i class="lg-dot lg-enemy"></i>Enemy</span>' +
          '<span data-lg="ally" class="hidden"><i class="lg-dot lg-ally"></i>Ally</span>' +
          '<span data-lg="balloon" class="hidden"><i class="lg-diamond lg-balloon"></i>Balloon</span>' +
          '<span data-lg="depot" class="hidden"><i class="lg-square lg-depot"></i>Depot</span>' +
          '<span data-lg="artillery" class="hidden"><i class="lg-tri lg-arty"></i>Artillery</span>' +
          '<span data-lg="unit" class="hidden"><i class="lg-rect lg-unit"></i>Ground</span>' +
          '<span><i class="lg-line lg-front"></i>Front Line</span>' +
          `<span><i class="lg-line lg-road"></i>${this.terrain.shape === 'somme' ? 'Roman Road' : 'Road'}</span>` +
          (this.terrain.shape === 'western-front' ? '<span><i class="lg-line lg-rail"></i>Rail</span>' : '') +
          '<span><i class="lg-line lg-river"></i>River</span>' +
          '<span><i class="lg-dot lg-field"></i>Airfield</span>'
        : '<span><i class="lg-dot lg-you"></i>You</span>' +
          '<span><i class="lg-dot lg-enemy"></i>Enemy</span>' +
          '<span data-lg="ally" class="hidden"><i class="lg-dot lg-ally"></i>Ally</span>' +
          '<span data-lg="balloon" class="hidden"><i class="lg-diamond lg-balloon"></i>Balloon</span>' +
          '<span data-lg="depot" class="hidden"><i class="lg-square lg-depot"></i>Depot</span>' +
          '<span data-lg="artillery" class="hidden"><i class="lg-tri lg-arty"></i>Artillery</span>' +
          '<span data-lg="unit" class="hidden"><i class="lg-rect lg-unit"></i>Ground</span>' +
          '<span><i class="lg-dot lg-field"></i>Airfield</span>';
    this.legendItems = {
      ally: this.legendEl.querySelector<HTMLSpanElement>('[data-lg="ally"]')!,
      balloon: this.legendEl.querySelector<HTMLSpanElement>('[data-lg="balloon"]')!,
      depot: this.legendEl.querySelector<HTMLSpanElement>('[data-lg="depot"]')!,
      artillery: this.legendEl.querySelector<HTMLSpanElement>('[data-lg="artillery"]')!,
      unit: this.legendEl.querySelector<HTMLSpanElement>('[data-lg="unit"]')!,
    };

    frame.append(header, this.fullCanvas, this.legendEl);
    this.fullOverlay.appendChild(frame);
    root.appendChild(this.fullOverlay);
  }

  cycleZoom(): void {
    this.zoomIndex = (this.zoomIndex + 1) % ZOOM_LEVELS.length;
  }

  toggleFullMap(): void {
    this.fullOpen = !this.fullOpen;
    this.fullTitle.textContent = this.mapName;
    this.fullOverlay.classList.toggle('hidden', !this.fullOpen);
  }

  get isFullMapOpen(): boolean {
    return this.fullOpen;
  }

  update(s: MinimapState): void {
    this.legendItems.ally.classList.toggle('hidden', !(s.allies && s.allies.length > 0));
    this.legendItems.balloon.classList.toggle('hidden', !(s.balloons && s.balloons.length > 0));
    this.legendItems.depot.classList.toggle('hidden', !(s.depots && s.depots.length > 0));
    this.legendItems.artillery.classList.toggle('hidden', !(s.artillery && s.artillery.length > 0));
    this.legendItems.unit.classList.toggle('hidden', !(s.units && s.units.length > 0));

    const view = ZOOM_LEVELS[this.zoomIndex];
    const whole = this.zoomIndex === WHOLE_MAP;
    this.drawView(this.ctx, this.canvas.width, view, whole ? 0 : s.x, whole ? 0 : s.z, s, false);
    if (this.fullOpen) {
      const fullView = this.terrain.shape === 'western-front' ? 18600 : this.terrain.size * 1.03;
      this.drawView(this.fullCtx, this.fullCanvas.width, fullView, 0, 0, s, true);
    }
  }

  private drawView(
    ctx: CanvasRenderingContext2D,
    px: number,
    view: number,
    cx: number,
    cz: number,
    s: MinimapState,
    fullMode: boolean,
  ): void {
    const scale = px / view; // canvas pixels per metre
    const half = this.terrain.size / 2;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = SEA;
    ctx.fillRect(0, 0, px, px);

    // World -> canvas: north (-Z) is up, east (+X) is right.
    ctx.setTransform(scale, 0, 0, scale, px / 2 - cx * scale, px / 2 - cz * scale);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.base, -half, -half, this.terrain.size, this.terrain.size);

    // Grid.
    ctx.strokeStyle = fullMode ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = (fullMode ? 1.2 : 1) / scale;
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
    ctx.strokeStyle = 'rgba(255,255,255,0.38)';
    ctx.lineWidth = 1.5 / scale;
    ctx.strokeRect(-half, -half, this.terrain.size, this.terrain.size);

    // Airfields: pale green-cream for friendly, warm ochre for enemy, never thinner than a few pixels.
    for (const f of this.airfields) {
      ctx.fillStyle = f.team === 'enemy' ? '#f0d4b8' : '#e9f5c8';
      ctx.save();
      ctx.translate(f.x, f.z);
      ctx.rotate(f.heading);
      const w = Math.max(f.width, (fullMode ? 6 : 4) / scale);
      const l = Math.max(f.length, (fullMode ? 16 : 10) / scale);
      ctx.fillRect(-w / 2, -l / 2, w, l);
      ctx.restore();
    }

    // Location labels (all on Tactical Map; towns/airfields on zoomed corner minimap).
    if (this.labels.length > 0 && (fullMode || view <= 12000)) {
      this.drawLabels(ctx, px, cx, cz, scale, fullMode);
    }

    const u0 = fullMode ? px / 520 : px / 210;

    // Supply depots (small outlined squares).
    for (const d of s.depots ?? []) {
      const dx = px / 2 + (d.x - cx) * scale;
      const dy = px / 2 + (d.z - cz) * scale;
      if (dx < 5 || dx > px - 5 || dy < 5 || dy > px - 5) continue;
      ctx.setTransform(1, 0, 0, 1, dx, dy);
      const sz = 3.6 * u0;
      ctx.fillStyle = d.friendly ? 'rgba(92,214,255,0.85)' : 'rgba(255,140,74,0.88)';
      ctx.strokeStyle = 'rgba(0,0,0,0.88)';
      ctx.lineWidth = 1.1 * u0;
      ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
      ctx.strokeRect(-sz, -sz, sz * 2, sz * 2);
    }

    // Artillery batteries (tiny triangle dots).
    for (const art of s.artillery ?? []) {
      const ax = px / 2 + (art.x - cx) * scale;
      const ay = px / 2 + (art.z - cz) * scale;
      if (ax < 4 || ax > px - 4 || ay < 4 || ay > px - 4) continue;
      ctx.setTransform(1, 0, 0, 1, ax, ay);
      ctx.fillStyle = art.friendly ? '#6cd4ff' : '#ff7b4a';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 1 * u0;
      ctx.beginPath();
      ctx.moveTo(0, -3.5 * u0);
      ctx.lineTo(3.2 * u0, 2.8 * u0);
      ctx.lineTo(-3.2 * u0, 2.8 * u0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // AA gun pits (small dots).
    for (const g of s.aaGuns ?? []) {
      const gx = px / 2 + (g.x - cx) * scale;
      const gy = px / 2 + (g.z - cz) * scale;
      if (gx < 4 || gx > px - 4 || gy < 4 || gy > px - 4) continue;
      ctx.setTransform(1, 0, 0, 1, gx, gy);
      ctx.fillStyle = g.friendly ? '#5cd6ff' : '#ff9442';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 1 * u0;
      ctx.beginPath();
      ctx.arc(0, 0, 2.6 * u0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Ground units (tanks/armored cars as tiny rectangles, trucks as small dashes, infantry as tiny circles).
    for (const unit of s.units ?? []) {
      const ux = px / 2 + (unit.x - cx) * scale;
      const uy = px / 2 + (unit.z - cz) * scale;
      if (ux < 4 || ux > px - 4 || uy < 4 || uy > px - 4) continue;
      ctx.setTransform(1, 0, 0, 1, ux, uy);
      ctx.fillStyle = unit.friendly ? '#5cd6ff' : '#ff6352';
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.lineWidth = 0.85 * u0;
      if (unit.kind === 'infantry') {
        ctx.beginPath();
        ctx.arc(0, 0, 1.9 * u0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.rotate(unit.heading);
        const w = (unit.kind === 'tank' ? 3.8 : unit.kind === 'armored-car' ? 3 : 2.1) * u0;
        const l = (unit.kind === 'tank' ? 5.6 : unit.kind === 'armored-car' ? 4.8 : 4.2) * u0;
        ctx.fillRect(-w / 2, -l / 2, w, l);
        ctx.strokeRect(-w / 2, -l / 2, w, l);
      }
    }

    // Observation balloons (amber diamonds for enemy, cyan for friendly).
    for (const b of s.balloons ?? []) {
      const m = 8 * u0;
      const bx = Math.min(px - m, Math.max(m, px / 2 + (b.x - cx) * scale));
      const by = Math.min(px - m, Math.max(m, px / 2 + (b.z - cz) * scale));
      ctx.setTransform(1, 0, 0, 1, bx, by);
      ctx.fillStyle = b.friendly ? '#5cd6ff' : '#ffd154';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 1.3 * u0;
      ctx.beginPath();
      ctx.moveTo(0, -5.5 * u0);
      ctx.lineTo(4.6 * u0, 0);
      ctx.lineTo(0, 5.5 * u0);
      ctx.lineTo(-4.6 * u0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Base Assault opposing bases: square compound markers with health bar.
    for (const base of s.bases ?? []) {
      const m = 10 * u0;
      const bx = Math.min(px - m, Math.max(m, px / 2 + (base.x - cx) * scale));
      const by = Math.min(px - m, Math.max(m, px / 2 + (base.z - cz) * scale));
      ctx.setTransform(1, 0, 0, 1, bx, by);
      const sz = 6.5 * u0;
      ctx.fillStyle = base.friendly ? '#48b8ff' : '#ff4d42';
      ctx.strokeStyle = 'rgba(0,0,0,0.9)';
      ctx.lineWidth = 1.4 * u0;
      ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
      ctx.strokeRect(-sz, -sz, sz * 2, sz * 2);
      // Mini HP bar under the base icon.
      const bw = 18 * u0;
      const bh = 2.6 * u0;
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(-bw / 2, sz + 2 * u0, bw, bh);
      ctx.fillStyle = base.friendly ? '#6cd4ff' : '#ff6b60';
      ctx.fillRect(-bw / 2, sz + 2 * u0, bw * Math.max(0, Math.min(1, base.hpRatio)), bh);
    }

    // Allies: cyan arrowheads (larger for bombers).
    for (const a of s.allies ?? []) {
      const m = 8 * u0;
      const ax = Math.min(px - m, Math.max(m, px / 2 + (a.x - cx) * scale));
      const ay = Math.min(px - m, Math.max(m, px / 2 + (a.z - cz) * scale));
      ctx.setTransform(1, 0, 0, 1, ax, ay);
      ctx.rotate(a.heading);
      const k = a.bomber ? 1.35 : 1;
      ctx.fillStyle = '#5cd6ff';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 1.2 * u0;
      ctx.beginPath();
      ctx.moveTo(0, -6.5 * u0 * k);
      ctx.lineTo(5 * u0 * k, 5 * u0 * k);
      ctx.lineTo(-5 * u0 * k, 5 * u0 * k);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Enemies: red arrowheads (larger for bombers), pinned to the frame edge when out of view.
    for (const c of s.contacts ?? []) {
      const m = 8 * u0;
      const ex = Math.min(px - m, Math.max(m, px / 2 + (c.x - cx) * scale));
      const ey = Math.min(px - m, Math.max(m, px / 2 + (c.z - cz) * scale));
      ctx.setTransform(1, 0, 0, 1, ex, ey);
      ctx.rotate(c.heading);
      const k = c.bomber ? 1.35 : 1;
      ctx.fillStyle = '#ff5a4a';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 1.2 * u0;
      ctx.beginPath();
      ctx.moveTo(0, -6.5 * u0 * k);
      ctx.lineTo(5 * u0 * k, 5 * u0 * k);
      ctx.lineTo(-5 * u0 * k, 5 * u0 * k);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Player overlays in canvas pixels (clamped to the frame if the player is off the map view).
    const margin = 10;
    const playerX = Math.min(px - margin, Math.max(margin, px / 2 + (s.x - cx) * scale));
    const playerY = Math.min(px - margin, Math.max(margin, px / 2 + (s.z - cz) * scale));
    ctx.setTransform(1, 0, 0, 1, playerX, playerY);
    const u = fullMode ? px / 520 : px / 210;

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
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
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
    const ui = fullMode ? px / 620 : px / 210;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.arc(18 * ui, 18 * ui, 11 * ui, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `bold ${12 * ui}px Consolas, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#c8ffd0';
    ctx.fillText('N', 18 * ui, 18.5 * ui);

    const [barMetres, barLabel] = this.units.scaleBars[view >= 20000 ? 2 : view >= 10000 ? 1 : 0];
    const barPx = barMetres * scale;
    const x0 = 12 * ui;
    const y0 = px - 14 * ui;
    ctx.strokeStyle = '#c8ffd0';
    ctx.lineWidth = 2 * ui;
    ctx.beginPath();
    ctx.moveTo(x0, y0 - 4 * ui);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + barPx, y0);
    ctx.lineTo(x0 + barPx, y0 - 4 * ui);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.font = `${11 * ui}px Consolas, Menlo, monospace`;
    ctx.fillStyle = '#c8ffd0';
    ctx.fillText(barLabel, x0 + barPx + 6 * ui, y0 + 2 * ui);
  }

  private drawLabels(
    ctx: CanvasRenderingContext2D,
    px: number,
    cx: number,
    cz: number,
    scale: number,
    fullMode: boolean,
  ): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const u = fullMode ? px / 720 : px / 240;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    for (const lb of this.labels) {
      if (!fullMode && lb.kind !== 'town' && lb.kind !== 'airfield' && lb.kind !== 'ridge') continue;
      const sx = px / 2 + (lb.x - cx) * scale;
      const sy = px / 2 + (lb.z - cz) * scale;
      if (sx < 8 || sx > px - 8 || sy < 8 || sy > px - 8) continue;

      let fontSize = (fullMode ? 11.5 : 9) * u;
      let fontStyle = '';
      let fill = '#f4f7f2';
      let yOff = -8 * u;

      if (lb.kind === 'airfield') {
        fontStyle = 'bold ';
        fontSize = (fullMode ? 12 : 9.5) * u;
        fill = '#d2ffc4';
        yOff = -10 * u;
      } else if (lb.kind === 'ridge') {
        fontStyle = 'bold ';
        fill = '#ffe4a3';
      } else if (lb.kind === 'wood') {
        fontStyle = 'italic ';
        fontSize = (fullMode ? 10.5 : 8.5) * u;
        fill = '#c7e8b0';
        yOff = 9 * u;
      } else if (lb.kind === 'river') {
        fontStyle = 'italic ';
        fontSize = (fullMode ? 11 : 8.5) * u;
        fill = '#9fd8ff';
        yOff = 0;
      }

      // Marker dot / triangle for towns, ridges, airfields.
      if (lb.kind === 'town') {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.lineWidth = 1.2 * u;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (lb.kind === 'ridge') {
        ctx.fillStyle = '#ffe4a3';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.lineWidth = 1.2 * u;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 3.5 * u);
        ctx.lineTo(sx + 3.2 * u, sy + 2.5 * u);
        ctx.lineTo(sx - 3.2 * u, sy + 2.5 * u);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.font = `${fontStyle}${fontSize}px system-ui, -apple-system, sans-serif`;
      const edgePad = (fullMode ? 68 : 38) * u;
      ctx.textAlign = sx < edgePad ? 'left' : sx > px - edgePad ? 'right' : 'center';
      ctx.strokeStyle = 'rgba(8, 14, 20, 0.88)';
      ctx.lineWidth = 3.2 * u;
      ctx.strokeText(lb.name, sx, sy + yOff);
      ctx.fillStyle = fill;
      ctx.fillText(lb.name, sx, sy + yOff);
    }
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

    const isSomme = this.terrain.shape === 'somme';
    const isWf = this.terrain.shape === 'western-front';
    const shadeGain = isWf ? 4.4 : isSomme ? 3.2 : 0.9;

    for (let j = 0; j < n; j++) {
      const wz = -half + (j + 0.5) * cell;
      for (let i = 0; i < n; i++) {
        const wx = -half + (i + 0.5) * cell;
        const h = at(i, j);
        const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * cell);
        const dz = (at(i, j + 1) - at(i, j - 1)) / (2 * cell);
        const slope = Math.hypot(dx, dz);
        // Light from the north-west.
        const shade = Math.max(0.52, Math.min(1.32, 1 + (-dx - dz) * shadeGain));
        let rgb: [number, number, number];
        if (this.terrain.shape === 'flat' && h > 0) {
          rgb = FARMLAND;
        } else if (isSomme && h > 0) {
          rgb = Math.abs(frontLineOffset(wx, wz)) < 380 ? NO_MANS_LAND : h < 62 ? RIVER_MEADOW : FARMLAND;
        } else if (isWf && h > 0) {
          const df = Math.abs(wfFrontLineOffset(wx, wz));
          if (df < 480) {
            rgb = h > 155 ? WF_HIGH_MUD : WF_MUD_SCAR;
          } else if (df < 920) {
            rgb = NO_MANS_LAND;
          } else if (h < 68) {
            rgb = RIVER_MEADOW;
          } else if (h > 195) {
            rgb = WF_HIGH_CREST;
          } else if (h > 145) {
            rgb = WF_UPLAND;
          } else {
            rgb = WF_AUTUMN_LAND;
          }
        } else {
          rgb = colourFor(h, slope);
        }
        let [r, g, b] = rgb;
        let k = h <= 0 ? 1 : shade;
        // Subtle 30 m topographic contour lines so ridges, saddles, and canal gorges read clearly.
        if (isWf && h > 28) {
          const band = Math.floor(h / 30);
          const bR = Math.floor(at(i + 1, j) / 30);
          const bD = Math.floor(at(i, j + 1) / 30);
          if (band !== bR || band !== bD) {
            k *= 0.78;
            r *= 0.92;
            g *= 0.9;
            b *= 0.85;
          }
        }
        const o = (j * n + i) * 4;
        image.data[o] = Math.min(255, r * k);
        image.data[o + 1] = Math.min(255, g * k);
        image.data[o + 2] = Math.min(255, b * k);
        image.data[o + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);

    // Draw crisp Somme / Western Front vector features onto the base map.
    if (isSomme || isWf) {
      const toPx = (v: number) => ((v + half) / size) * n;
      const strokePoly = (
        poly: readonly [number, number][],
        color: string,
        width: number,
        dash: number[] = [],
      ) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash(dash);
        ctx.beginPath();
        poly.forEach(([x, z], idx) => {
          if (idx === 0) ctx.moveTo(toPx(x), toPx(z));
          else ctx.lineTo(toPx(x), toPx(z));
        });
        ctx.stroke();
        ctx.restore();
      };

      if (isSomme) {
        strokePoly(SOMME_RIVER_PATH, '#3f84a8', 5.5);
        strokePoly(ANCRE_RIVER_PATH, '#468eb3', 3.2);
        strokePoly(ALBERT_BAPAUME_ROAD, 'rgba(225, 212, 178, 0.85)', 2.4);
        strokePoly(SOMME_FRONT_LINE, 'rgba(218, 72, 62, 0.9)', 2.8, [9, 6]);
      } else {
        for (const lake of WF_LAKES) {
          ctx.save();
          ctx.fillStyle = '#3c7794';
          ctx.strokeStyle = 'rgba(20, 48, 62, 0.5)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(toPx(lake.x), toPx(lake.z), (lake.rx / size) * n, (lake.rz / size) * n, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        strokePoly(WF_RIVER_PATH, '#3e7894', 5.2);
        strokePoly(WF_BROOK_PATH, '#4986a3', 2.8);
        for (const rail of WF_RAIL_LINES) {
          strokePoly(rail, 'rgba(65, 58, 52, 0.78)', 2.1);
          strokePoly(rail, 'rgba(186, 178, 162, 0.72)', 1.15, [5, 5]);
        }
        for (const road of WF_EXTRA_ROADS) {
          strokePoly(road, 'rgba(222, 208, 174, 0.74)', 1.8);
        }
        for (const lane of WF_LANES) {
          strokePoly(
            lane.waypoints,
            lane.kind === 'convoy' ? 'rgba(232, 218, 180, 0.92)' : 'rgba(202, 182, 146, 0.88)',
            lane.kind === 'convoy' ? 2.4 : 2.1,
          );
        }
        strokePoly(WF_FRONT_LINE, 'rgba(218, 72, 62, 0.92)', 2.8, [9, 6]);
      }
    }

    return canvas;
  }
}

const FARMLAND: [number, number, number] = [104, 140, 66];
const WF_AUTUMN_LAND: [number, number, number] = [104, 120, 66];
const WF_UPLAND: [number, number, number] = [132, 130, 84];
const WF_HIGH_CREST: [number, number, number] = [158, 150, 118];
const WF_MUD_SCAR: [number, number, number] = [102, 88, 70];
const WF_HIGH_MUD: [number, number, number] = [138, 126, 106];
const RIVER_MEADOW: [number, number, number] = [84, 126, 74];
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
