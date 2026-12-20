import type { HitZone } from '../aircraft/model/contract';

/** Sleek top-down aircraft silhouette, nose up, one shape per damage zone. */
const SHAPES: { zone: HitZone; svg: string }[] = [
  { zone: 'wing_L', svg: '<path d="M44 25 L5 31 Q2 34 5 38 L44 41 Z"/>' },
  { zone: 'wing_R', svg: '<path d="M56 25 L95 31 Q98 34 95 38 L56 41 Z"/>' },
  { zone: 'fuselage', svg: '<path d="M44 17 Q50 15 56 17 L55 72 L50 82 L45 72 Z"/>' },
  { zone: 'tail', svg: '<path d="M46 72 L30 76 L32 82 L48 80 L50 88 L52 80 L68 82 L70 76 L54 72 Z"/>' },
  { zone: 'fuel', svg: '<rect x="46" y="45" width="8" height="10" rx="2"/>' },
  { zone: 'pilot', svg: '<ellipse cx="50" cy="37" rx="3.4" ry="4.4"/>' },
  { zone: 'gunner', svg: '<ellipse cx="50" cy="58" rx="3.1" ry="4.0"/>' },
  { zone: 'engine', svg: '<path d="M44 18 Q44 7 50 5 Q56 7 56 18 Z"/>' },
];

/** Health -> colour: phosphor green, amber, orange, coral red when gone. */
export function healthColour(h: number): string {
  if (h <= 0) return '#ef6458';
  if (h < 0.4) return '#ff9545';
  if (h < 0.75) return '#e8c44e';
  return '#79df93';
}

/** A crisp top-down aircraft damage-control schematic for the HUD. */
export class DamageDiagram {
  readonly el: HTMLElement;
  private readonly parts = new Map<HitZone, SVGGElement>();
  private readonly guns: SVGRectElement[] = [];
  private readonly status: HTMLElement;
  private last = '';

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'hud-dmg';
    const zones = SHAPES.map((s) => `<g data-zone="${s.zone}">${s.svg}</g>`).join('');
    this.el.innerHTML = `
      <svg viewBox="0 0 100 92" aria-label="Aircraft damage schematic">
        <line x1="36" y1="6" x2="64" y2="6" stroke="rgba(235,224,200,0.45)" stroke-width="1.2" stroke-linecap="round"/>
        ${zones}
        <rect class="gun" x="44.8" y="2" width="2.2" height="10" rx="1"/>
        <rect class="gun" x="53" y="2" width="2.2" height="10" rx="1"/>
      </svg>
      <div class="hud-dmg-status"></div>`;
    for (const s of SHAPES) this.parts.set(s.zone, this.el.querySelector(`[data-zone="${s.zone}"]`)!);
    this.guns.push(...this.el.querySelectorAll<SVGRectElement>('.gun'));
    this.status = this.el.querySelector('.hud-dmg-status')!;
  }

  /** @param jammedGuns how many guns are jammed (drawn red from the left). */
  update(health: Map<HitZone, number>, jammedGuns: number, status: string[], onFire: boolean, hasGunner = false): void {
    const key = [...health.values()].map((h) => h.toFixed(2)).join() + jammedGuns + status.join() + onFire + hasGunner;
    if (key === this.last) return;
    this.last = key;
    for (const [zone, g] of this.parts) {
      if (zone === 'gunner') g.style.display = hasGunner ? '' : 'none';
      const h = health.get(zone) ?? 1;
      g.setAttribute('fill', healthColour(h));
      g.classList.toggle('gone', h <= 0);
    }
    this.parts.get('engine')!.classList.toggle('burning', onFire);
    this.guns.forEach((g, i) => g.setAttribute('fill', i < jammedGuns ? '#ef6458' : '#e4dfd2'));
    this.status.innerHTML = status.map((s) => `<div>${s}</div>`).join('');
  }
}
