import type { HitZone } from '../aircraft/model/contract';

/** Top-down outline of the aircraft, nose up, one shape per damage zone. */
const SHAPES: { zone: HitZone; svg: string }[] = [
  { zone: 'wing_L', svg: '<rect x="3" y="24" width="41" height="13" rx="2"/>' },
  { zone: 'wing_R', svg: '<rect x="56" y="24" width="41" height="13" rx="2"/>' },
  { zone: 'fuselage', svg: '<path d="M43 18 H57 L55 74 H45 Z"/>' },
  { zone: 'tail', svg: '<path d="M33 72 H67 L65 82 H35 Z"/><rect x="48" y="68" width="4" height="18" rx="1"/>' },
  { zone: 'fuel', svg: '<rect x="45.5" y="47" width="9" height="9" rx="1.5"/>' },
  { zone: 'pilot', svg: '<circle cx="50" cy="41" r="4.2"/>' },
  { zone: 'engine', svg: '<rect x="42" y="7" width="16" height="11" rx="5"/>' },
];

/** Health -> colour: green, yellow, orange, red when gone. */
export function healthColour(h: number): string {
  if (h <= 0) return '#e0342a';
  if (h < 0.4) return '#ff8a3a';
  if (h < 0.75) return '#f2d04a';
  return '#86d98f';
}

/** A small damage diagram for the HUD, like a damage-control board. */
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
      <svg viewBox="0 0 100 90" aria-label="Damage">
        ${zones}
        <rect class="gun" x="45" y="3" width="2.4" height="12" rx="1"/>
        <rect class="gun" x="52.6" y="3" width="2.4" height="12" rx="1"/>
      </svg>
      <div class="hud-dmg-status"></div>`;
    for (const s of SHAPES) this.parts.set(s.zone, this.el.querySelector(`[data-zone="${s.zone}"]`)!);
    this.guns.push(...this.el.querySelectorAll<SVGRectElement>('.gun'));
    this.status = this.el.querySelector('.hud-dmg-status')!;
  }

  /** @param jammedGuns how many guns are jammed (drawn red from the left). */
  update(health: Map<HitZone, number>, jammedGuns: number, status: string[], onFire: boolean): void {
    // Only touch the DOM when something changed.
    const key = [...health.values()].map((h) => h.toFixed(2)).join() + jammedGuns + status.join() + onFire;
    if (key === this.last) return;
    this.last = key;
    for (const [zone, g] of this.parts) {
      const h = health.get(zone) ?? 1;
      g.setAttribute('fill', healthColour(h));
      g.classList.toggle('gone', h <= 0);
    }
    this.parts.get('engine')!.classList.toggle('burning', onFire);
    this.guns.forEach((g, i) => g.setAttribute('fill', i < jammedGuns ? '#e0342a' : '#c9d3cf'));
    this.status.innerHTML = status.map((s) => `<div>${s}</div>`).join('');
  }
}
