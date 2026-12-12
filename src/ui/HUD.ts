export interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

export interface HudState {
  speedKmh: number;
  altitude: number;
  throttle: number;
  gLoad: number;
  aoaDeg: number;
  stallWarning: boolean;
  pullUp: boolean;
  crashed: boolean;
  view: string;
  overrides: string[];
  aim: ScreenPoint;
  nose: ScreenPoint;
}

/** DOM-based HUD overlay. */
export class HUD {
  private readonly aim: HTMLElement;
  private readonly nose: HTMLElement;
  private readonly speed: HTMLElement;
  private readonly alt: HTMLElement;
  private readonly thr: HTMLElement;
  private readonly thrBar: HTMLElement;
  private readonly g: HTMLElement;
  private readonly aoa: HTMLElement;
  private readonly view: HTMLElement;
  private readonly warning: HTMLElement;
  private readonly crash: HTMLElement;

  constructor(root: HTMLElement) {
    root.innerHTML = `
      <div class="hud-aim"></div>
      <div class="hud-nose"></div>
      <div class="hud-panel hud-left">
        <div><span class="label">SPD</span><span data-k="speed">0</span><span class="unit">km/h</span></div>
        <div><span class="label">ALT</span><span data-k="alt">0</span><span class="unit">m</span></div>
        <div><span class="label">THR</span><span data-k="thr">0</span><span class="unit">%</span></div>
        <div class="hud-bar"><div data-k="thrBar"></div></div>
      </div>
      <div class="hud-panel hud-right">
        <div><span class="label">G</span><span data-k="g">1.0</span></div>
        <div><span class="label">AoA</span><span data-k="aoa">0</span><span class="unit">°</span></div>
        <div><span class="label">VIEW</span><span data-k="view">CHASE</span></div>
      </div>
      <div class="hud-warning" data-k="warning"></div>
      <div class="hud-crash" data-k="crash">CRASHED<small>Press R or Enter to respawn</small></div>
    `;
    const q = (k: string) => root.querySelector<HTMLElement>(`[data-k="${k}"]`)!;
    this.aim = root.querySelector('.hud-aim')!;
    this.nose = root.querySelector('.hud-nose')!;
    this.speed = q('speed');
    this.alt = q('alt');
    this.thr = q('thr');
    this.thrBar = q('thrBar');
    this.g = q('g');
    this.aoa = q('aoa');
    this.view = q('view');
    this.warning = q('warning');
    this.crash = q('crash');
  }

  update(s: HudState): void {
    place(this.aim, s.aim);
    place(this.nose, s.nose);
    this.speed.textContent = Math.round(s.speedKmh).toString();
    this.alt.textContent = Math.round(s.altitude).toString();
    this.thr.textContent = Math.round(s.throttle * 100).toString();
    this.thrBar.style.width = `${Math.round(s.throttle * 100)}%`;
    this.g.textContent = s.gLoad.toFixed(1);
    this.aoa.textContent = s.aoaDeg.toFixed(0);
    this.view.textContent = s.view.toUpperCase();

    const warnings: string[] = [];
    if (s.pullUp) warnings.push('PULL UP');
    if (s.stallWarning) warnings.push('STALL');
    if (s.overrides.length) warnings.push(`MANUAL ${s.overrides.join(' ')}`);
    this.warning.textContent = warnings.join('  ·  ');
    this.warning.classList.toggle('danger', s.pullUp || s.stallWarning);
    this.crash.style.display = s.crashed ? 'flex' : 'none';
  }
}

function place(el: HTMLElement, p: ScreenPoint): void {
  el.style.display = p.visible ? 'block' : 'none';
  if (p.visible) el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
}
