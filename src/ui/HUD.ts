import type { HitZone } from '../aircraft/model/contract';
import { DamageDiagram } from './DamageDiagram';
import { UNIT_SETS, type UnitSet, type UnitSystem } from './units';

export interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

/** An enemy, balloon, or AA gun on the HUD: a box around it, or an arrow at the screen edge pointing to it. */
export interface TargetMarker {
  x: number;
  y: number;
  onScreen: boolean;
  /** Screen-space angle of the edge arrow (radians, 0 = right, clockwise). */
  angle: number;
  /** Metres. */
  distance: number;
  kind?: 'enemy' | 'ally' | 'balloon' | 'aa' | 'base-friendly' | 'base-enemy';
  label?: string;
}

/** Battle readouts; null when the mode has no combat. */
export interface CombatHud {
  ammo: number | null;
  kills: number;
  /** Short mission objective counter, e.g. "1 / 3". */
  objective?: string | null;
  /** Base Assault opposing base health percentages. */
  baseStatus?: { friendlyName: string; friendlyPct: number; enemyName: string; enemyPct: number } | null;
  /** Mission Complete summary banner (shown without locking controls). */
  missionComplete?: { title: string; detail: string } | null;
  targets: TargetMarker[];
  /** Where to put the circle to hit the nearest enemy (in range only). */
  lead: ScreenPoint | null;
  /** 0..1: fades after your rounds hit. */
  hitMarker: number;
  /** 0..1: fades after you are hit. */
  hurt: number;
  /** Health of each part (0..1) for the damage diagram. */
  health: Map<HitZone, number>;
  jammedGuns: number;
  onFire: boolean;
  /** Short status lines, e.g. "ENGINE ROUGH". */
  status: string[];
  message: string | null;
}

export interface HudState {
  /** Indicated airspeed, km/h. */
  speedKmh: number;
  /** Overspeed state, or null if the aircraft has no Vne. */
  overspeed: { ratio: number; warnAt: number; stress: number } | null;
  structuralFailure: boolean;
  altitude: number;
  /** Throttle lever 0..1.1 (above 1 = WEP zone). */
  throttle: number;
  /** WEP state, or null if the aircraft has no WEP. */
  wep: { charge: number; active: boolean; locked: boolean; requested: boolean } | null;
  /** Airbrake position 0..1, or null if the aircraft has no airbrakes. */
  airbrake: number | null;
  gLoad: number;
  aoaDeg: number;
  stallWarning: boolean;
  /** Snapped into a spin. */
  spinning: boolean;
  pullUp: boolean;
  crashed: boolean;
  /** Why the aircraft crashed (null if it didn't, or broke up in the air). */
  crashReason: 'terrain' | 'water' | 'hard-landing' | 'strike' | null;
  /** Gentle instruction shown while on the ground, e.g. how to take off. */
  hint: string | null;
  view: string;
  overrides: string[];
  aim: ScreenPoint;
  nose: ScreenPoint;
  /** Shot down: show it, whatever is still falling. */
  shotDown: boolean;
  /** Remaining / total bombs, or null if aircraft carries no bombs. */
  bombs?: { remaining: number; total: number } | null;
  /** Predicted ground impact point for the next bomb (arcade bomb sight). */
  bombSight?: (ScreenPoint & { onTarget: boolean }) | null;
  /** Active defensive gunner seat info when player is manning a turret. */
  gunner?: { label: string; inArc: boolean } | null;
  combat: CombatHud | null;
}

/** DOM-based HUD overlay. */
export class HUD {
  private readonly aim: HTMLElement;
  private readonly nose: HTMLElement;
  private readonly bombSight: HTMLElement;
  private readonly gunnerReticle: HTMLElement;
  private readonly speed: HTMLElement;
  private readonly speedRow: HTMLElement;
  private readonly alt: HTMLElement;
  private readonly speedUnit: HTMLElement;
  private readonly altUnit: HTMLElement;
  private units: UnitSet = UNIT_SETS.imperial;
  private readonly thr: HTMLElement;
  private readonly thrBar: HTMLElement;
  private readonly thrRow: HTMLElement;
  private readonly wepRow: HTMLElement;
  private readonly wepBar: HTMLElement;
  private readonly wepText: HTMLElement;
  private readonly brkRow: HTMLElement;
  private readonly brk: HTMLElement;
  private readonly g: HTMLElement;
  private readonly aoa: HTMLElement;
  private readonly view: HTMLElement;
  private readonly warning: HTMLElement;
  private readonly crash: HTMLElement;
  private readonly crashTitle: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly root: HTMLElement;
  private readonly lead: HTMLElement;
  private readonly hitMarker: HTMLElement;
  private readonly hurt: HTMLElement;
  private readonly message: HTMLElement;
  private readonly ammoRow: HTMLElement;
  private readonly ammo: HTMLElement;
  private readonly bombsRow: HTMLElement;
  private readonly bombs: HTMLElement;
  private readonly killsRow: HTMLElement;
  private readonly kills: HTMLElement;
  private readonly objRow: HTMLElement;
  private readonly obj: HTMLElement;
  private readonly mission: HTMLElement;
  private readonly missionTitle: HTMLElement;
  private readonly missionDetail: HTMLElement;
  private readonly basesBar: HTMLElement;
  private readonly baseFriendlyName: HTMLElement;
  private readonly baseFriendlyFill: HTMLElement;
  private readonly baseFriendlyPct: HTMLElement;
  private readonly baseEnemyName: HTMLElement;
  private readonly baseEnemyFill: HTMLElement;
  private readonly baseEnemyPct: HTMLElement;
  private readonly damage = new DamageDiagram();
  private readonly targetEls: HTMLElement[] = [];

  constructor(root: HTMLElement) {
    this.root = root;
    root.innerHTML = `
      <div class="hud-hurt" data-k="hurt"></div>
      <div class="hud-lead" data-k="lead"></div>
      <div class="hud-bombsight" data-k="bombSight"></div>
      <div class="hud-gunner" data-k="gunnerReticle"><span class="hud-gunner-tag" data-k="gunnerTag"></span></div>
      <div class="hud-bases" data-k="basesBar">
        <div class="hud-base-side friendly">
          <div class="hud-base-head"><span data-k="baseFriendlyName">ALLIED BASE</span><span data-k="baseFriendlyPct">100%</span></div>
          <div class="hud-base-track"><div data-k="baseFriendlyFill"></div></div>
        </div>
        <div class="hud-base-side enemy">
          <div class="hud-base-head"><span data-k="baseEnemyName">ENEMY BASE</span><span data-k="baseEnemyPct">100%</span></div>
          <div class="hud-base-track"><div data-k="baseEnemyFill"></div></div>
        </div>
      </div>
      <div class="hud-aim"><div class="hud-hitmarker" data-k="hitMarker"></div></div>
      <div class="hud-nose"></div>
      <div class="hud-panel hud-left">
        <div data-k="speedRow"><span class="label">IAS</span><span data-k="speed">0</span><span class="unit" data-k="speedUnit">mph</span></div>
        <div><span class="label">ALT</span><span data-k="alt">0</span><span class="unit" data-k="altUnit">ft</span></div>
        <div data-k="thrRow"><span class="label">THR</span><span data-k="thr">0</span><span class="unit" data-k="thrUnit">%</span></div>
        <div class="hud-bar"><div data-k="thrBar"></div></div>
        <div class="hud-wep" data-k="wepRow">
          <span class="label">WEP</span><span class="hud-bar hud-wep-bar"><span data-k="wepBar"></span></span><span data-k="wepText"></span>
        </div>
        <div data-k="brkRow"><span class="label">BRK</span><span data-k="brk">IN</span></div>
        <div data-k="ammoRow"><span class="label">AMMO</span><span data-k="ammo">0</span></div>
        <div data-k="bombsRow"><span class="label">BOMBS</span><span data-k="bombs">0</span></div>
      </div>
      <div class="hud-panel hud-right">
        <div><span class="label">G</span><span data-k="g">1.0</span></div>
        <div><span class="label">AoA</span><span data-k="aoa">0</span><span class="unit">°</span></div>
        <div><span class="label">VIEW</span><span data-k="view">CHASE</span></div>
        <div data-k="killsRow"><span class="label">KILLS</span><span data-k="kills">0</span></div>
        <div data-k="objRow"><span class="label">BALLOONS</span><span data-k="obj">0 / 3</span></div>

      </div>
      <div class="hud-warning" data-k="warning"></div>
      <div class="hud-message" data-k="message"></div>
      <div class="hud-mission" data-k="mission"><span class="hud-mission-title" data-k="missionTitle"></span><span class="hud-mission-detail" data-k="missionDetail"></span><small>Press R to fly again · or land at base</small></div>
      <div class="hud-hint" data-k="hint"></div>
      <div class="hud-crash" data-k="crash"><span data-k="crashTitle">CRASHED</span><small>Press R or Enter to start again</small></div>
    `;
    const q = (k: string) => root.querySelector<HTMLElement>(`[data-k="${k}"]`)!;
    this.aim = root.querySelector('.hud-aim')!;
    this.nose = root.querySelector('.hud-nose')!;
    this.bombSight = q('bombSight');
    this.gunnerReticle = q('gunnerReticle');
    this.basesBar = q('basesBar');
    this.baseFriendlyName = q('baseFriendlyName');
    this.baseFriendlyFill = q('baseFriendlyFill');
    this.baseFriendlyPct = q('baseFriendlyPct');
    this.baseEnemyName = q('baseEnemyName');
    this.baseEnemyFill = q('baseEnemyFill');
    this.baseEnemyPct = q('baseEnemyPct');
    this.speed = q('speed');
    this.speedRow = q('speedRow');
    this.alt = q('alt');
    this.thr = q('thr');
    this.thrBar = q('thrBar');
    this.thrRow = q('thrRow');
    this.wepRow = q('wepRow');
    this.wepBar = q('wepBar');
    this.wepText = q('wepText');
    this.brkRow = q('brkRow');
    this.brk = q('brk');
    this.g = q('g');
    this.aoa = q('aoa');
    this.speedUnit = q('speedUnit');
    this.altUnit = q('altUnit');
    this.view = q('view');
    this.warning = q('warning');
    this.crash = q('crash');
    this.crashTitle = q('crashTitle');
    this.hint = q('hint');
    this.lead = q('lead');
    this.hitMarker = q('hitMarker');
    this.hurt = q('hurt');
    this.message = q('message');
    this.ammoRow = q('ammoRow');
    this.ammo = q('ammo');
    this.bombsRow = q('bombsRow');
    this.bombs = q('bombs');
    this.killsRow = q('killsRow');
    this.kills = q('kills');
    this.objRow = q('objRow');
    this.obj = q('obj');
    this.mission = q('mission');
    this.missionTitle = q('missionTitle');
    this.missionDetail = q('missionDetail');
    root.querySelector('.hud-right')!.appendChild(this.damage.el);
  }

  setUnits(system: UnitSystem): void {
    this.units = UNIT_SETS[system];
    this.speedUnit.textContent = this.units.speedLabel;
    this.altUnit.textContent = this.units.altLabel;
  }

  update(s: HudState): void {
    const inGunner = !!s.gunner;
    place(this.aim, inGunner ? { x: 0, y: 0, visible: false } : s.aim);
    place(this.nose, inGunner ? { x: 0, y: 0, visible: false } : s.nose);
    place(this.bombSight, s.bombSight ?? { x: 0, y: 0, visible: false });
    this.bombSight.classList.toggle('on-target', !!s.bombSight?.onTarget);
    this.gunnerReticle.style.display = inGunner ? 'block' : 'none';
    if (s.gunner) {
      this.gunnerReticle.classList.toggle('out-of-arc', !s.gunner.inArc);
      this.gunnerReticle.querySelector<HTMLElement>('[data-k="gunnerTag"]')!.textContent = s.gunner.inArc
        ? `${s.gunner.label.toUpperCase()} · AUTOPILOT`
        : `${s.gunner.label.toUpperCase()} · OUT OF ARC`;
    }
    this.speed.textContent = Math.round(s.speedKmh * this.units.speedFromKmh).toString();
    const o = s.overspeed;
    this.speedRow.classList.toggle('speed-warn', !!o && o.ratio >= o.warnAt && o.ratio < 1);
    this.speedRow.classList.toggle('speed-over', !!o && o.ratio >= 1);
    this.alt.textContent = Math.round(s.altitude * this.units.altFromMetres).toString();
    const inWep = s.throttle > 1;
    this.thr.textContent = inWep ? 'WEP' : Math.round(s.throttle * 100).toString();
    this.thrRow.classList.toggle('wep-on', inWep);
    this.thrRow.querySelector<HTMLElement>('[data-k="thrUnit"]')!.style.visibility = inWep ? 'hidden' : 'visible';
    this.thrBar.style.width = `${Math.round(Math.min(1, s.throttle) * 100)}%`;
    this.thrBar.classList.toggle('wep-on', inWep);

    this.wepRow.style.display = s.wep ? 'block' : 'none';
    if (s.wep) {
      this.wepBar.style.width = `${Math.round(s.wep.charge * 100)}%`;
      const state = s.wep.locked ? 'locked' : s.wep.active ? 'active' : 'ready';
      this.wepRow.dataset.state = state;
      this.wepText.textContent = s.wep.locked ? 'RECHARGING' : s.wep.active ? 'ON' : '';
    }

    this.brkRow.style.display = s.airbrake === null ? 'none' : 'block';
    if (s.airbrake !== null) {
      this.brk.textContent = s.airbrake > 0.98 ? 'OUT' : s.airbrake > 0.02 ? 'MOVING' : 'IN';
      this.brkRow.classList.toggle('brk-out', s.airbrake > 0.02);
    }
    this.bombsRow.style.display = s.bombs ? 'block' : 'none';
    if (s.bombs) {
      this.bombs.textContent = s.bombs.remaining > 0 ? `${s.bombs.remaining} / ${s.bombs.total}` : 'EMPTY';
      this.bombsRow.classList.toggle('ammo-low', s.bombs.remaining === 0);
    }
    this.g.textContent = s.gLoad.toFixed(1);
    this.aoa.textContent = s.aoaDeg.toFixed(0);
    this.view.textContent = s.gunner ? s.gunner.label.toUpperCase() : s.view.toUpperCase();

    const warnings: string[] = [];
    if (s.pullUp) warnings.push('PULL UP');
    if (s.spinning) warnings.push('SPIN · cut the throttle');
    else if (s.stallWarning) warnings.push('STALL');
    if (o && !s.structuralFailure && o.ratio >= o.warnAt) {
      warnings.push(o.stress > 0.05 ? `OVERSPEED · STRUCTURE ${Math.round((1 - o.stress) * 100)}%` : 'OVERSPEED');
    }
    if (s.structuralFailure && !s.crashed) warnings.push('STRUCTURAL FAILURE · press R');
    if (s.overrides.length) warnings.push(`MANUAL ${s.overrides.join(' ')}`);
    this.warning.textContent = warnings.join('  ·  ');
    const overspeedDanger = !!o && o.ratio >= 1;
    this.warning.classList.toggle('danger', s.pullUp || s.stallWarning || s.spinning || overspeedDanger || s.structuralFailure);
    this.crash.style.display = s.crashed || s.shotDown ? 'flex' : 'none';
    this.crashTitle.textContent = s.shotDown
      ? 'SHOT DOWN'
      : s.structuralFailure
      ? 'WINGS FAILED'
      : { terrain: 'CRASHED', water: 'DITCHED', 'hard-landing': 'HARD LANDING', strike: 'GROUND STRIKE' }[s.crashReason ?? 'terrain'];
    this.hint.textContent = s.hint ?? '';
    this.hint.style.display = s.hint ? 'block' : 'none';
    this.updateCombat(s.combat);
  }

  private updateCombat(c: CombatHud | null): void {
    this.ammoRow.style.display = c && c.ammo !== null ? 'block' : 'none';
    this.killsRow.style.display = c ? 'block' : 'none';
    this.objRow.style.display = c && c.objective ? 'block' : 'none';
    this.basesBar.style.display = c?.baseStatus ? 'flex' : 'none';
    if (c?.baseStatus) {
      this.baseFriendlyName.textContent = c.baseStatus.friendlyName.toUpperCase();
      this.baseFriendlyPct.textContent = `${c.baseStatus.friendlyPct}%`;
      this.baseFriendlyFill.style.width = `${c.baseStatus.friendlyPct}%`;
      this.baseEnemyName.textContent = c.baseStatus.enemyName.toUpperCase();
      this.baseEnemyPct.textContent = `${c.baseStatus.enemyPct}%`;
      this.baseEnemyFill.style.width = `${c.baseStatus.enemyPct}%`;
    }
    this.damage.el.style.display = c ? 'block' : 'none';
    this.message.textContent = c?.message ?? '';
    this.message.style.display = c?.message ? 'block' : 'none';
    if (c?.missionComplete) {
      this.mission.style.display = 'flex';
      this.missionTitle.textContent = c.missionComplete.title;
      this.missionDetail.textContent = c.missionComplete.detail;
    } else {
      this.mission.style.display = 'none';
    }
    if (!c) {
      this.lead.style.display = 'none';
      this.hitMarker.style.opacity = this.hurt.style.opacity = '0';
      this.targetEls.forEach((el) => (el.style.display = 'none'));
      return;
    }
    if (c.ammo !== null) {
      this.ammo.textContent = c.ammo > 0 ? String(c.ammo) : 'EMPTY';
      this.ammoRow.classList.toggle('ammo-low', c.ammo < 100);
    }
    this.kills.textContent = String(c.kills);
    if (c.objective) this.obj.textContent = c.objective;
    this.damage.update(c.health, c.jammedGuns, c.status, c.onFire);
    place(this.lead, c.lead ?? { x: 0, y: 0, visible: false });
    this.hitMarker.style.opacity = c.hitMarker.toFixed(2);
    this.hurt.style.opacity = c.hurt.toFixed(2);

    while (this.targetEls.length < c.targets.length) {
      const el = document.createElement('div');
      el.className = 'hud-target';
      el.innerHTML = '<div class="hud-target-arrow"></div><span></span>';
      this.root.appendChild(el);
      this.targetEls.push(el);
    }
    this.targetEls.forEach((el, i) => {
      const t = c.targets[i];
      el.style.display = t ? 'block' : 'none';
      if (!t) return;
      el.classList.toggle('offscreen', !t.onScreen);
      el.classList.toggle('kind-balloon', t.kind === 'balloon');
      el.classList.toggle('kind-aa', t.kind === 'aa');
      el.classList.toggle('kind-ally', t.kind === 'ally' || t.kind === 'base-friendly');
      el.classList.toggle('kind-base-enemy', t.kind === 'base-enemy');
      el.style.transform = `translate(${t.x}px, ${t.y}px)`;
      const arrow = el.firstElementChild as HTMLElement;
      arrow.style.transform = t.onScreen ? '' : `rotate(${t.angle}rad)`;
      const d = Math.round(t.distance * this.units.altFromMetres);
      const distStr = `${d.toLocaleString('en-US')} ${this.units.altLabel}`;
      el.lastElementChild!.textContent = t.label ? `${t.label} · ${distStr}` : distStr;
    });
  }
}

function place(el: HTMLElement, p: ScreenPoint): void {
  el.style.display = p.visible ? 'block' : 'none';
  if (p.visible) el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
}
