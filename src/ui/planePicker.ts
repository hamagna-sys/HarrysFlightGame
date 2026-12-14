import { allAircraft, isCustomAircraft, type PlaneRole, planeParam, savePlane } from '../aircraft/specs';
import type { AircraftEra, AircraftPlaneType, AircraftSpec, AircraftTier, NicheGrade } from '../aircraft/types';

export type PlaneSortMode = 'default' | 'tier' | 'era' | 'type';

const SORT_KEY = 'hfg.planeSort';
const ERA_ORDER: AircraftEra[] = ['WW1', 'Interwar', 'WW2', 'Cold War', 'Modern'];
const TYPE_ORDER: AircraftPlaneType[] = ['Fighter', 'Attack', 'Bomber', 'Recon', 'Seaplane'];
const GRADE_ORDER: NicheGrade[] = ['S', 'A', 'B', 'C'];
export const TIER_ROMAN: Record<AircraftTier, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' };

function loadSortMode(): PlaneSortMode {
  try {
    const v = localStorage.getItem(SORT_KEY);
    if (v === 'tier' || v === 'era' || v === 'type' || v === 'default') return v;
  } catch {
    // Storage unavailable.
  }
  return 'default';
}

function saveSortMode(mode: PlaneSortMode): void {
  try {
    localStorage.setItem(SORT_KEY, mode);
  } catch {
    // Storage unavailable.
  }
}

function eraOf(spec: AircraftSpec): AircraftEra {
  if (spec.era) return spec.era;
  if (!spec.year) return 'WW1';
  if (spec.year <= 1918) return 'WW1';
  if (spec.year <= 1938) return 'Interwar';
  if (spec.year <= 1945) return 'WW2';
  if (spec.year <= 1991) return 'Cold War';
  return 'Modern';
}

function typeOf(spec: AircraftSpec): AircraftPlaneType {
  return spec.planeType ?? 'Fighter';
}

/** Combat Tier (1..4) within its era; estimated from year or power-to-weight for custom planes. */
export function tierOf(spec: AircraftSpec): AircraftTier {
  if (spec.tier) return spec.tier;
  if (spec.year) {
    if (spec.year <= 1916) return 1;
    if (spec.year === 1917) return 3;
    return 4;
  }
  const pwrPerKg = spec.enginePower / Math.max(1, spec.mass);
  if (pwrPerKg < 135) return 1;
  if (pwrPerKg < 175) return 2;
  if (pwrPerKg < 215) return 3;
  return 4;
}

/** Niche effectiveness grade (S / A / B / C) within its era & role. */
export function nicheGradeOf(spec: AircraftSpec): NicheGrade {
  return spec.nicheGrade ?? 'B';
}

/** Compare player vs enemy Combat Tier for the start-screen matchup badge. */
export function matchupSummary(player: AircraftSpec, enemy: AircraftSpec): { label: string; tone: 'fair' | 'hard' | 'easy' } {
  const diff = tierOf(enemy) - tierOf(player);
  if (diff === 0) return { label: 'Fair match', tone: 'fair' };
  if (diff > 0) return { label: `Outmatched (+${diff} tier${diff > 1 ? 's' : ''})`, tone: 'hard' };
  const adv = -diff;
  return { label: `Advantage (-${adv} tier${adv > 1 ? 's' : ''})`, tone: 'easy' };
}

/** Group and sort aircraft according to the chosen sort mode. */
export function groupAircraft(list: readonly AircraftSpec[], mode: PlaneSortMode): { heading?: string; planes: AircraftSpec[] }[] {
  if (mode === 'default') return [{ planes: [...list] }];

  if (mode === 'tier') {
    const sorted = [...list].sort((a, b) => {
      const ta = tierOf(a);
      const tb = tierOf(b);
      if (ta !== tb) return ta - tb;
      const ga = GRADE_ORDER.indexOf(nicheGradeOf(a));
      const gb = GRADE_ORDER.indexOf(nicheGradeOf(b));
      if (ga !== gb) return ga - gb;
      return (a.shortName ?? a.name).localeCompare(b.shortName ?? b.name);
    });
    const groups = new Map<string, AircraftSpec[]>();
    for (const spec of sorted) {
      const key = `Tier ${TIER_ROMAN[tierOf(spec)]}`;
      const bucket = groups.get(key) ?? [];
      bucket.push(spec);
      groups.set(key, bucket);
    }
    return [...groups.entries()].map(([heading, planes]) => ({ heading, planes }));
  }

  if (mode === 'era') {
    const eras = new Set(list.map(eraOf));
    const singleEra = eras.size === 1;
    const sorted = [...list].sort((a, b) => {
      const ea = ERA_ORDER.indexOf(eraOf(a));
      const eb = ERA_ORDER.indexOf(eraOf(b));
      if (ea !== eb) return ea - eb;
      const ya = a.year ?? 9999;
      const yb = b.year ?? 9999;
      if (ya !== yb) return ya - yb;
      return (a.shortName ?? a.name).localeCompare(b.shortName ?? b.name);
    });
    const groups = new Map<string, AircraftSpec[]>();
    for (const spec of sorted) {
      const e = eraOf(spec);
      const key = singleEra && spec.year ? `${e} · ${spec.year}` : e;
      const bucket = groups.get(key) ?? [];
      bucket.push(spec);
      groups.set(key, bucket);
    }
    return [...groups.entries()].map(([heading, planes]) => ({ heading, planes }));
  }

  // mode === 'type'
  const sorted = [...list].sort((a, b) => {
    const ta = TYPE_ORDER.indexOf(typeOf(a));
    const tb = TYPE_ORDER.indexOf(typeOf(b));
    if (ta !== tb) return ta - tb;
    const ya = a.year ?? 9999;
    const yb = b.year ?? 9999;
    if (ya !== yb) return ya - yb;
    return (a.shortName ?? a.name).localeCompare(b.shortName ?? b.name);
  });
  const groups = new Map<string, AircraftSpec[]>();
  for (const spec of sorted) {
    const key = typeOf(spec);
    const bucket = groups.get(key) ?? [];
    bucket.push(spec);
    groups.set(key, bucket);
  }
  return [...groups.entries()].map(([heading, planes]) => ({ heading, planes }));
}

/**
 * Plane buttons on the start screen: one row for the plane you fly, one for the enemy
 * (hidden on modes without enemies). Picking saves the choice and reloads.
 */
export function bindPlanePicker(overlay: HTMLElement, player: AircraftSpec, enemy: AircraftSpec, hasEnemies: boolean): void {
  const subtitle = overlay.querySelector<HTMLElement>('.subtitle');
  if (subtitle) subtitle.textContent = `Flying the ${player.name}`;
  const blurb = overlay.querySelector<HTMLElement>('.plane-blurb');
  if (blurb) blurb.textContent = player.description;
  renderStats(overlay.querySelector<HTMLElement>('.plane-stats'), player, hasEnemies ? enemy : null);

  const playerRoot = overlay.querySelector<HTMLElement>('.planes');
  const enemyRoot = overlay.querySelector<HTMLElement>('.enemies');
  const enemyRow = overlay.querySelector<HTMLElement>('.enemy-row');
  enemyRow?.classList.toggle('hidden', !hasEnemies);
  playerRoot?.addEventListener('click', (e) => e.stopPropagation());
  enemyRoot?.addEventListener('click', (e) => e.stopPropagation());

  // Matchup fairness indicator + quick "Match tier" button next to the Enemy label.
  if (hasEnemies && enemyRow) {
    const labelEl = enemyRow.querySelector<HTMLElement>('.enemy-label');
    if (labelEl) {
      const m = matchupSummary(player, enemy);
      const badge = document.createElement('span');
      badge.className = `matchup-badge matchup-${m.tone}`;
      badge.textContent = m.label;
      labelEl.after(badge);

      if (m.tone !== 'fair') {
        const sameTier = allAircraft().filter((a) => tierOf(a) === tierOf(player) && a.id !== player.id);
        const pick = sameTier[0] ?? allAircraft().find((a) => tierOf(a) === tierOf(player));
        if (pick) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'match-tier-btn';
          btn.textContent = `Match Tier ${TIER_ROMAN[tierOf(player)]}`;
          btn.title = `Switch enemy to ${pick.name} (Tier ${TIER_ROMAN[tierOf(player)]})`;
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            savePlane('enemy', pick.id);
            const url = new URL(window.location.href);
            url.searchParams.delete(planeParam('enemy'));
            window.location.href = url.toString();
          });
          badge.after(btn);
        }
      }
    }
  }

  let mode = loadSortMode();
  const renderAll = () => {
    renderRow(playerRoot, 'player', player, mode);
    renderRow(enemyRoot, 'enemy', enemy, mode);
  };
  renderAll();

  const sortRoot = overlay.querySelector<HTMLElement>('.plane-sort');
  if (sortRoot) {
    const label = document.createElement('span');
    label.className = 'sort-label';
    label.textContent = 'Sort';
    sortRoot.appendChild(label);
    const options: [PlaneSortMode, string][] = [
      ['default', 'Default'],
      ['tier', 'Tier'],
      ['era', 'Era'],
      ['type', 'Type'],
    ];
    const buttons: HTMLButtonElement[] = [];
    for (const [m, text] of options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.classList.toggle('active', m === mode);
      b.addEventListener('click', () => {
        if (mode === m) return;
        mode = m;
        saveSortMode(mode);
        buttons.forEach((btn, idx) => btn.classList.toggle('active', options[idx][0] === mode));
        renderAll();
      });
      buttons.push(b);
      sortRoot.appendChild(b);
    }
  }
}

interface PlaneMetrics {
  hp: number;
  engineKind: string;
  mass: number;
  stallKmh: number;
  topKmh: number;
  climbMs: number;
  agility: number; // 0..100
  diveKmh: number;
}

const clampPct = (val: number, min: number, max: number) =>
  Math.max(8, Math.min(100, Math.round(((val - min) / (max - min)) * 92 + 8)));

/** Estimate sea-level performance figures directly from an AircraftSpec for the start-screen bars. */
function computeMetrics(spec: AircraftSpec): PlaneMetrics {
  const rho = 1.225;
  const g = 9.81;
  const hp = Math.round(spec.enginePower / 745.7);
  const engineKind = (spec.propeller?.gyroscopic ?? 0) >= 0.12 ? 'Rotary' : 'Inline';
  const clMax = spec.clAlpha * spec.stallAlpha;
  const denom = rho * spec.wingArea * clMax;
  const vStall = denom > 0 ? Math.sqrt((2 * spec.mass * g) / denom) : NaN;
  const stallKmh = Number.isFinite(vStall) ? vStall * 3.6 : NaN;

  // Sea-level top speed: solve P*eta/v = 0.5*rho*S*cd0*v^2 + k*(m*g)^2/(0.5*rho*S*v^2).
  const pAvail = spec.enginePower * spec.propEfficiency;
  let v = spec.wingArea > 0 && spec.cd0 > 0 ? Math.cbrt((2 * pAvail) / (rho * spec.wingArea * spec.cd0)) : NaN;
  if (Number.isFinite(v) && v > 5) {
    const qS = 0.5 * rho * spec.wingArea;
    const w2 = (spec.mass * g) ** 2;
    for (let i = 0; i < 6; i++) {
      const drag = qS * spec.cd0 * v * v + (spec.inducedDragK * w2) / (qS * v * v);
      const thrust = pAvail / v;
      v = Math.max(10, v * Math.cbrt(thrust / Math.max(1, drag)));
    }
  }
  const topKmh = Number.isFinite(v) ? v * 3.6 : NaN;

  // Sea-level climb rate at ~1.4x stall speed.
  let climbMs = NaN;
  if (Number.isFinite(vStall) && vStall > 5 && spec.mass > 0 && spec.wingArea > 0) {
    const vc = vStall * 1.4;
    const qS = 0.5 * rho * spec.wingArea;
    const dragC = qS * spec.cd0 * vc * vc + (spec.inducedDragK * (spec.mass * g) ** 2) / (qS * vc * vc);
    climbMs = Math.max(0.5, (pAvail - dragC * vc) / (spec.mass * g));
  }

  // Agility score combining low wing loading, pitch/roll rates, low turn drag, and low-speed authority.
  const rawAgility =
    spec.mass > 0
      ? (spec.wingArea / spec.mass) *
        30 *
        ((spec.maxPitchRate + spec.maxRollRate * 0.35) / 1.85) *
        Math.sqrt(0.095 / Math.max(0.04, spec.inducedDragK)) *
        (38 / Math.max(25, spec.controlRefSpeed))
      : 0.5;
  const agility = clampPct(rawAgility, 0.38, 1.48);

  const diveKmh = spec.overspeed && Number.isFinite(spec.overspeed.vne) ? spec.overspeed.vne * 3.6 : NaN;

  return { hp, engineKind, mass: spec.mass, stallKmh, topKmh, climbMs, agility, diveKmh };
}

function agilityWord(pct: number): string {
  if (pct >= 84) return 'Razor-sharp';
  if (pct >= 68) return 'Nimble';
  if (pct >= 52) return 'Balanced';
  if (pct >= 36) return 'Steady';
  return 'Wide turner';
}

function renderStats(root: HTMLElement | null, spec: AircraftSpec, enemy: AircraftSpec | null): void {
  if (!root) return;
  const m = computeMetrics(spec);
  const em = enemy && enemy.id !== spec.id ? computeMetrics(enemy) : null;

  // Compact meta tags above the bars.
  const meta = document.createElement('div');
  meta.className = 'stat-meta';

  const tier = tierOf(spec);
  const grade = nicheGradeOf(spec);
  const tierChip = document.createElement('span');
  tierChip.className = 'stat-chip tier-chip';
  tierChip.innerHTML = `<span class="stat-k">Tier</span><span class="stat-v">${TIER_ROMAN[tier]}</span>`;
  tierChip.title = `Combat Tier ${TIER_ROMAN[tier]} (head-to-head matchup power)`;
  meta.appendChild(tierChip);

  const gradeChip = document.createElement('span');
  gradeChip.className = `stat-chip grade-chip grade-${grade.toLowerCase()}`;
  const nicheText = spec.niche ? ` · ${spec.niche}` : '';
  gradeChip.innerHTML = `<span class="grade-letter">${grade}</span><span class="stat-v">${nicheText || 'Niche'}</span>`;
  gradeChip.title = `Era Niche Rating: ${grade}-tier${spec.niche ? ` (${spec.niche})` : ''}`;
  meta.appendChild(gradeChip);

  const tags: [string, string][] = [];
  if (spec.year) tags.push([eraOf(spec), String(spec.year)]);
  if (spec.planeType) tags.push(['Type', spec.planeType]);
  if (Number.isFinite(m.hp) && m.hp > 0) tags.push(['Engine', `${m.hp} hp ${m.engineKind}`]);
  if (Number.isFinite(m.mass) && m.mass > 0) tags.push(['Weight', `${Math.round(m.mass)} kg`]);
  if (Number.isFinite(m.stallKmh) && m.stallKmh > 0) tags.push(['Stall', `${Math.round(m.stallKmh)} km/h`]);
  for (const [k, v] of tags) {
    const chip = document.createElement('span');
    chip.className = 'stat-chip';
    chip.innerHTML = `<span class="stat-k">${k}</span><span class="stat-v">${v}</span>`;
    meta.appendChild(chip);
  }
  if (em && enemy) {
    const legend = document.createElement('span');
    legend.className = 'enemy-legend';
    legend.textContent = `Enemy: ${enemy.shortName ?? enemy.name}`;
    meta.appendChild(legend);
  }

  // Horizontal stat bars.
  const bars = document.createElement('div');
  bars.className = 'stat-bars';
  const rows: { label: string; pct: number; value: string; enemyPct?: number }[] = [];
  if (Number.isFinite(m.topKmh)) {
    rows.push({
      label: 'Top speed',
      pct: clampPct(m.topKmh, 125, 232),
      value: `${Math.round(m.topKmh)} km/h`,
      enemyPct: em && Number.isFinite(em.topKmh) ? clampPct(em.topKmh, 125, 232) : undefined,
    });
  }
  if (Number.isFinite(m.climbMs)) {
    rows.push({
      label: 'Climb',
      pct: clampPct(m.climbMs, 3.0, 9.5),
      value: `${m.climbMs.toFixed(1)} m/s`,
      enemyPct: em && Number.isFinite(em.climbMs) ? clampPct(em.climbMs, 3.0, 9.5) : undefined,
    });
  }
  rows.push({
    label: 'Agility',
    pct: m.agility,
    value: agilityWord(m.agility),
    enemyPct: em ? em.agility : undefined,
  });
  if (Number.isFinite(m.diveKmh)) {
    rows.push({
      label: 'Dive limit',
      pct: clampPct(m.diveKmh, 200, 350),
      value: `${Math.round(m.diveKmh)} km/h`,
      enemyPct: em && Number.isFinite(em.diveKmh) ? clampPct(em.diveKmh, 200, 350) : undefined,
    });
  }

  for (const r of rows) {
    const line = document.createElement('div');
    line.className = 'stat-row';

    const lbl = document.createElement('span');
    lbl.className = 'stat-label';
    lbl.textContent = r.label;

    const track = document.createElement('div');
    track.className = 'stat-track';
    const fill = document.createElement('div');
    fill.className = 'stat-fill';
    fill.style.width = `${r.pct}%`;
    track.appendChild(fill);
    if (r.enemyPct !== undefined) {
      const tick = document.createElement('div');
      tick.className = 'stat-enemy-tick';
      tick.style.left = `${r.enemyPct}%`;
      tick.title = `Enemy ${r.label.toLowerCase()}`;
      track.appendChild(tick);
    }

    const val = document.createElement('span');
    val.className = 'stat-val';
    val.textContent = r.value;

    line.append(lbl, track, val);
    bars.appendChild(line);
  }

  root.replaceChildren(meta, bars);
}

function renderRow(root: HTMLElement | null, role: PlaneRole, current: AircraftSpec, mode: PlaneSortMode): void {
  if (!root) return;
  const groups = groupAircraft(allAircraft(), mode);
  root.classList.toggle('grouped', mode !== 'default');
  const nodes: HTMLElement[] = [];

  for (const g of groups) {
    const makeBtn = (spec: AircraftSpec) => {
      const b = document.createElement('button');
      b.type = 'button';
      const tierTag = TIER_ROMAN[tierOf(spec)];
      const grade = nicheGradeOf(spec);
      b.innerHTML = `${spec.shortName ?? spec.name}<span class="btn-tier" title="Tier ${tierTag} · ${grade}-tier">${tierTag}</span>`;
      b.title = `Tier ${tierTag} · ${grade}-tier${spec.niche ? ` ${spec.niche}` : ''} — ${spec.description}`;
      if (isCustomAircraft(spec)) b.classList.add('custom');
      b.classList.toggle('selected', spec.id === current.id);
      b.addEventListener('click', () => {
        if (spec.id === current.id) return;
        savePlane(role, spec.id);
        const url = new URL(window.location.href);
        url.searchParams.delete(planeParam(role));
        window.location.href = url.toString();
      });
      return b;
    };

    if (!g.heading) {
      for (const spec of g.planes) nodes.push(makeBtn(spec));
    } else {
      const wrap = document.createElement('div');
      wrap.className = 'plane-group';
      const head = document.createElement('span');
      head.className = 'plane-group-label';
      head.textContent = g.heading;
      const list = document.createElement('div');
      list.className = 'plane-group-list';
      for (const spec of g.planes) list.appendChild(makeBtn(spec));
      wrap.append(head, list);
      nodes.push(wrap);
    }
  }
  root.replaceChildren(...nodes);
}
