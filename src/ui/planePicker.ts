import { allAircraft, isCustomAircraft, type PlaneRole, planeParam, savePlane } from '../aircraft/specs';
import type { AircraftEra, AircraftPlaneType, AircraftSpec, AircraftTier, NicheGrade } from '../aircraft/types';

export type PlaneSortMode = 'default' | 'tier' | 'era' | 'type';

const SORT_KEY = 'hfg.planeSort';
const ERA_FILTER_KEY = 'hfg.planeEra';
const ROLE_KEY = 'hfg.pickerRole';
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

function loadEraFilter(): AircraftEra | 'all' {
  try {
    const v = localStorage.getItem(ERA_FILTER_KEY);
    if (v === 'all' || (v && ERA_ORDER.includes(v as AircraftEra))) return v as AircraftEra | 'all';
  } catch {
    // Storage unavailable.
  }
  return 'all';
}

function saveEraFilter(era: AircraftEra | 'all'): void {
  try {
    localStorage.setItem(ERA_FILTER_KEY, era);
  } catch {
    // Storage unavailable.
  }
}

function loadPickerRole(): PlaneRole {
  try {
    return sessionStorage.getItem(ROLE_KEY) === 'enemy' ? 'enemy' : 'player';
  } catch {
    return 'player';
  }
}

function savePickerRole(role: PlaneRole): void {
  try {
    sessionStorage.setItem(ROLE_KEY, role);
  } catch {
    // Storage unavailable.
  }
}

export function eraOf(spec: AircraftSpec): AircraftEra {
  if (spec.era) return spec.era;
  if (!spec.year) return 'WW1';
  if (spec.year <= 1918) return 'WW1';
  if (spec.year <= 1938) return 'Interwar';
  if (spec.year <= 1945) return 'WW2';
  if (spec.year <= 1991) return 'Cold War';
  return 'Modern';
}

/** Filter a list of aircraft by historical era, or return all when `era` is `'all'`. */
export function filterAircraftByEra(list: readonly AircraftSpec[], era: AircraftEra | 'all'): AircraftSpec[] {
  if (era === 'all') return [...list];
  return list.filter((spec) => eraOf(spec) === era);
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

/** Compare player vs enemy era first, then Combat Tier within the same era. */
export function matchupSummary(player: AircraftSpec, enemy: AircraftSpec): { label: string; tone: 'fair' | 'hard' | 'easy' } {
  const playerEra = eraOf(player);
  const enemyEra = eraOf(enemy);
  const eraDiff = ERA_ORDER.indexOf(enemyEra) - ERA_ORDER.indexOf(playerEra);
  if (eraDiff > 0) return { label: `Outmatched (${enemyEra} vs ${playerEra})`, tone: 'hard' };
  if (eraDiff < 0) return { label: `Advantage (${playerEra} vs ${enemyEra})`, tone: 'easy' };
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
 * Hangar aircraft selector (shared single roster toggling Your Plane / Enemy),
 * era filter pills, sort toggles, matchup strip, and right-side dossier briefing.
 */
export function bindPlanePicker(overlay: HTMLElement, player: AircraftSpec, enemy: AircraftSpec, hasEnemies: boolean): void {
  const eraTag = player.year ? ` · ${eraOf(player)} ${player.year}` : '';
  const subtitle = overlay.querySelector<HTMLElement>('.subtitle');
  if (subtitle) subtitle.textContent = `Flying the ${player.name}${eraTag}`;

  const dossierName = overlay.querySelector<HTMLElement>('.dossier-name');
  if (dossierName) dossierName.textContent = player.name;

  const blurb = overlay.querySelector<HTMLElement>('.plane-blurb');
  if (blurb) blurb.textContent = player.description;

  renderDossierBadges(overlay.querySelector<HTMLElement>('.dossier-badges'), player);
  renderStats(overlay.querySelector<HTMLElement>('.plane-stats'), player, hasEnemies ? enemy : null);

  const playerRoot = overlay.querySelector<HTMLElement>('.planes');
  const enemyRoot = overlay.querySelector<HTMLElement>('.enemies');
  const roleSwitch = overlay.querySelector<HTMLElement>('.role-switch');
  const matchupStrip = overlay.querySelector<HTMLElement>('.matchup-strip');
  const matchupSlot = overlay.querySelector<HTMLElement>('.matchup-slot');

  roleSwitch?.classList.toggle('hidden', !hasEnemies);
  matchupStrip?.classList.toggle('hidden', !hasEnemies);
  playerRoot?.addEventListener('click', (e) => e.stopPropagation());
  enemyRoot?.addEventListener('click', (e) => e.stopPropagation());

  const playerNameEl = overlay.querySelector<HTMLElement>('[data-role-name="player"]');
  if (playerNameEl) playerNameEl.textContent = player.shortName ?? player.name;
  const enemyNameEl = overlay.querySelector<HTMLElement>('[data-role-name="enemy"]');
  if (enemyNameEl) enemyNameEl.textContent = enemy.shortName ?? enemy.name;

  let activeRole: PlaneRole = hasEnemies ? loadPickerRole() : 'player';
  const roleBtns = overlay.querySelectorAll<HTMLButtonElement>('.role-btn');
  const applyRole = (role: PlaneRole) => {
    activeRole = role;
    savePickerRole(role);
    roleBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.role === role));
    playerRoot?.classList.toggle('active', role === 'player');
    enemyRoot?.classList.toggle('active', role === 'enemy');
  };
  roleBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      applyRole(btn.dataset.role === 'enemy' ? 'enemy' : 'player');
    });
  });
  applyRole(activeRole);

  // Matchup fairness indicator + 1-click "Match Era & Tier" button.
  if (hasEnemies && matchupSlot) {
    matchupSlot.replaceChildren();
    const m = matchupSummary(player, enemy);
    const badge = document.createElement('span');
    badge.className = `matchup-badge matchup-${m.tone}`;
    badge.textContent = m.label;
    matchupSlot.appendChild(badge);

    if (m.tone !== 'fair') {
      const all = allAircraft();
      const playerEra = eraOf(player);
      const playerTier = tierOf(player);
      const sameEraTier = all.filter((a) => eraOf(a) === playerEra && tierOf(a) === playerTier && a.id !== player.id);
      const sameEra = all.filter((a) => eraOf(a) === playerEra && a.id !== player.id);
      const sameTier = all.filter((a) => tierOf(a) === playerTier && a.id !== player.id);
      const pick = sameEraTier[0] ?? sameEra[0] ?? sameTier[0] ?? all.find((a) => tierOf(a) === playerTier);
      if (pick) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'match-tier-btn';
        btn.textContent = `Match ${playerEra} · ${TIER_ROMAN[tierOf(pick)]}`;
        btn.title = `Switch enemy to ${pick.name} (${eraOf(pick)} Tier ${TIER_ROMAN[tierOf(pick)]})`;
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          savePlane('enemy', pick.id);
          const url = new URL(window.location.href);
          url.searchParams.delete(planeParam('enemy'));
          window.location.href = url.toString();
        });
        matchupSlot.appendChild(btn);
      }
    }
  }

  // Era filter pills + Sort toggles
  const all = allAircraft();
  const presentEras = ERA_ORDER.filter((e) => all.some((a) => eraOf(a) === e));
  let eraFilter: AircraftEra | 'all' = loadEraFilter();
  if (eraFilter !== 'all' && !presentEras.includes(eraFilter)) eraFilter = 'all';
  let mode = loadSortMode();

  const renderAll = () => {
    const filtered = filterAircraftByEra(all, eraFilter);
    const list = filtered.length > 0 ? filtered : all;
    renderRow(playerRoot, 'player', player, list, mode);
    renderRow(enemyRoot, 'enemy', enemy, list, mode);
  };
  renderAll();

  const eraRoot = overlay.querySelector<HTMLElement>('.era-filter');
  if (eraRoot) {
    eraRoot.replaceChildren();
    const choices: (AircraftEra | 'all')[] = ['all', ...presentEras];
    const btns: HTMLButtonElement[] = [];
    for (const c of choices) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = c === 'all' ? 'All' : c;
      b.classList.toggle('active', c === eraFilter);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (eraFilter === c) return;
        eraFilter = c;
        saveEraFilter(eraFilter);
        btns.forEach((btn, idx) => btn.classList.toggle('active', choices[idx] === eraFilter));
        renderAll();
      });
      btns.push(b);
      eraRoot.appendChild(b);
    }
  }

  const sortRoot = overlay.querySelector<HTMLElement>('.plane-sort');
  if (sortRoot) {
    sortRoot.replaceChildren();
    const options: [PlaneSortMode, string][] = [
      ['default', 'Default'],
      ['era', 'Era'],
      ['tier', 'Tier'],
      ['type', 'Type'],
    ];
    const buttons: HTMLButtonElement[] = [];
    for (const [m, text] of options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.classList.toggle('active', m === mode);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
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

/** Estimate sea-level performance figures directly from an AircraftSpec for the dossier bars. */
function computeMetrics(spec: AircraftSpec): PlaneMetrics {
  const rho = 1.225;
  const g = 9.81;
  const hp = Math.round(spec.enginePower / 745.7);
  const engineKind = spec.engineType ?? ((spec.propeller?.gyroscopic ?? 0) >= 0.12 ? 'Rotary' : 'Inline');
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

  // Sea-level climb rate: find best excess specific power across v ∈ [1.15*vStall, 0.85*vTop], capped by static thrust.
  let climbMs = NaN;
  if (Number.isFinite(vStall) && vStall > 5 && Number.isFinite(v) && spec.mass > 0 && spec.wingArea > 0) {
    const qS = 0.5 * rho * spec.wingArea;
    const w2 = (spec.mass * g) ** 2;
    const vMin = vStall * 1.15;
    const vMax = Math.max(vMin + 5, v * 0.85);
    let best = 0.5;
    for (let i = 0; i <= 16; i++) {
      const vc = vMin + ((vMax - vMin) * i) / 16;
      const dragC = qS * spec.cd0 * vc * vc + (spec.inducedDragK * w2) / (qS * vc * vc);
      const pClimb = Math.min(pAvail, spec.staticThrust * vc);
      best = Math.max(best, (pClimb - dragC * vc) / (spec.mass * g));
    }
    climbMs = best;
  }

  // Era-aware agility score combining low wing loading, pitch/roll rates, low turn drag, and low-speed authority.
  const era = eraOf(spec);
  const eraIdx = ERA_ORDER.indexOf(era);
  const [wlScale, refBase] = eraIdx <= 0 ? [30, 38] : eraIdx === 1 ? [55, 60] : [95, 84];
  const rawAgility =
    spec.mass > 0
      ? (spec.wingArea / spec.mass) *
        wlScale *
        ((spec.maxPitchRate + spec.maxRollRate * 0.35) / 1.85) *
        Math.sqrt(0.095 / Math.max(0.04, spec.inducedDragK)) *
        (refBase / Math.max(25, spec.controlRefSpeed))
      : 0.5;
  // Widen WW2 upper bound so Zero (≈1.88) clearly beats Spitfire (≈1.48) instead of both capping at 100.
  const [agMin, agMax] = eraIdx >= 2 ? [0.42, 1.98] : [0.38, 1.52];
  const agility = clampPct(rawAgility, agMin, agMax);

  const diveKmh = spec.overspeed && Number.isFinite(spec.overspeed.vne) ? spec.overspeed.vne * 3.6 : NaN;

  return { hp, engineKind, mass: spec.mass, stallKmh, topKmh, climbMs, agility, diveKmh };
}

/** How well the airframe takes hits (spec.toughness: damage taken is divided by it). */
function toughnessWord(t: number): string {
  if (t >= 1.3) return 'Rugged';
  if (t >= 1.1) return 'Sturdy';
  if (t > 0.95) return 'Standard';
  return 'Fragile';
}

function agilityWord(pct: number): string {
  if (pct >= 84) return 'Razor-sharp';
  if (pct >= 68) return 'Nimble';
  if (pct >= 52) return 'Balanced';
  if (pct >= 36) return 'Steady';
  return 'Wide turner';
}

function loadoutSummary(spec: AircraftSpec): string {
  const parts: string[] = [];
  if (spec.guns) parts.push(`${spec.guns.rpm} rpm`);
  if (spec.wep) parts.push('WEP');
  if (spec.airbrake) parts.push('Brakes');
  if (spec.bombs) parts.push(`${spec.bombs.count} bombs`);
  return parts.length > 0 ? parts.join(' · ') : 'Unarmed';
}

function renderDossierBadges(root: HTMLElement | null, spec: AircraftSpec): void {
  if (!root) return;
  const tier = tierOf(spec);
  const grade = nicheGradeOf(spec);
  const badges: HTMLElement[] = [];

  const eraChip = document.createElement('span');
  eraChip.className = 'stat-chip era-chip';
  eraChip.textContent = spec.year ? `${eraOf(spec)} · ${spec.year}` : eraOf(spec);
  badges.push(eraChip);

  const tierChip = document.createElement('span');
  tierChip.className = 'stat-chip tier-chip';
  tierChip.innerHTML = `<span class="stat-k">Tier</span><span class="stat-v">${TIER_ROMAN[tier]}</span>`;
  tierChip.title = `Combat Tier ${TIER_ROMAN[tier]} (head-to-head matchup power)`;
  badges.push(tierChip);

  const gradeChip = document.createElement('span');
  gradeChip.className = `stat-chip grade-chip grade-${grade.toLowerCase()}`;
  const nicheText = spec.niche ? ` · ${spec.niche}` : '';
  gradeChip.innerHTML = `<span class="grade-letter">${grade}</span><span class="stat-v">${nicheText || 'Niche'}</span>`;
  gradeChip.title = `Era Niche Rating: ${grade}-tier${spec.niche ? ` (${spec.niche})` : ''}`;
  badges.push(gradeChip);

  root.replaceChildren(...badges);
}

function renderStats(root: HTMLElement | null, spec: AircraftSpec, enemy: AircraftSpec | null): void {
  if (!root) return;
  const m = computeMetrics(spec);
  const em = enemy && enemy.id !== spec.id ? computeMetrics(enemy) : null;

  // Compact 2×2 key specs grid
  const specsGrid = document.createElement('div');
  specsGrid.className = 'dossier-specs';
  const tags: { k: string; v?: string; items?: string[] }[] = [
    { k: 'Engine', v: Number.isFinite(m.hp) && m.hp > 0 ? `${m.hp} hp ${m.engineKind}` : '—' },
    { k: 'Weight', v: Number.isFinite(m.mass) && m.mass > 0 ? `${Math.round(m.mass)} kg` : '—' },
    { k: 'Stall', v: Number.isFinite(m.stallKmh) && m.stallKmh > 0 ? `${Math.round(m.stallKmh)} km/h` : '—' },
    { k: 'Role', items: [typeOf(spec), ...loadoutSummary(spec).split(' · ').filter(Boolean)] },
  ];
  for (const t of tags) {
    const cell = document.createElement('div');
    cell.className = 'spec-cell';
    const keyEl = document.createElement('span');
    keyEl.className = 'spec-k';
    keyEl.textContent = t.k;
    cell.appendChild(keyEl);
    if (t.items) {
      const wrap = document.createElement('span');
      wrap.className = 'spec-v spec-tags';
      for (const item of t.items) {
        const tag = document.createElement('span');
        tag.className = 'spec-tag';
        tag.textContent = item;
        wrap.appendChild(tag);
      }
      cell.appendChild(wrap);
    } else {
      const valEl = document.createElement('span');
      valEl.className = 'spec-v';
      valEl.textContent = t.v ?? '—';
      cell.appendChild(valEl);
    }
    specsGrid.appendChild(cell);
  }

  // Pick bar scale bounds from the higher era between player and enemy.
  const maxEraIdx = Math.max(
    ERA_ORDER.indexOf(eraOf(spec)),
    enemy ? ERA_ORDER.indexOf(eraOf(enemy)) : 0,
  );
  const topRange: [number, number] = maxEraIdx <= 0 ? [125, 232] : maxEraIdx === 1 ? [200, 460] : [300, 660];
  const climbRange: [number, number] = maxEraIdx <= 0 ? [3.0, 9.5] : maxEraIdx === 1 ? [6.0, 15.0] : [8.0, 21.0];
  const diveRange: [number, number] = maxEraIdx <= 0 ? [200, 350] : maxEraIdx === 1 ? [350, 620] : [450, 820];

  const bars = document.createElement('div');
  bars.className = 'stat-bars';
  const rows: { label: string; pct: number; value: string; enemyPct?: number }[] = [];
  if (Number.isFinite(m.topKmh)) {
    rows.push({
      label: 'Top speed',
      pct: clampPct(m.topKmh, topRange[0], topRange[1]),
      value: `${Math.round(m.topKmh)} km/h`,
      enemyPct: em && Number.isFinite(em.topKmh) ? clampPct(em.topKmh, topRange[0], topRange[1]) : undefined,
    });
  }
  if (Number.isFinite(m.climbMs)) {
    rows.push({
      label: 'Climb',
      pct: clampPct(m.climbMs, climbRange[0], climbRange[1]),
      value: `${m.climbMs.toFixed(1)} m/s`,
      enemyPct: em && Number.isFinite(em.climbMs) ? clampPct(em.climbMs, climbRange[0], climbRange[1]) : undefined,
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
      pct: clampPct(m.diveKmh, diveRange[0], diveRange[1]),
      value: `${Math.round(m.diveKmh)} km/h`,
      enemyPct: em && Number.isFinite(em.diveKmh) ? clampPct(em.diveKmh, diveRange[0], diveRange[1]) : undefined,
    });
  }

  const tough = spec.toughness ?? 1;
  rows.push({
    label: 'Toughness',
    pct: clampPct(tough, 0.7, 1.6),
    value: toughnessWord(tough),
    enemyPct: em && enemy ? clampPct(enemy.toughness ?? 1, 0.7, 1.6) : undefined,
  });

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

  const children: HTMLElement[] = [specsGrid, bars];
  if (em && enemy) {
    const legend = document.createElement('div');
    legend.className = 'enemy-legend';
    legend.textContent = `Marker vs ${enemy.shortName ?? enemy.name}`;
    children.push(legend);
  }
  root.replaceChildren(...children);
}

function renderRow(
  root: HTMLElement | null,
  role: PlaneRole,
  current: AircraftSpec,
  list: readonly AircraftSpec[],
  mode: PlaneSortMode,
): void {
  if (!root) return;
  const groups = groupAircraft(list, mode);
  root.classList.toggle('grouped', mode !== 'default');
  const nodes: HTMLElement[] = [];

  for (const g of groups) {
    const makeBtn = (spec: AircraftSpec) => {
      const b = document.createElement('button');
      b.type = 'button';
      const tierTag = TIER_ROMAN[tierOf(spec)];
      const grade = nicheGradeOf(spec);
      const nameSpan = document.createElement('span');
      nameSpan.className = 'btn-name';
      nameSpan.textContent = spec.shortName ?? spec.name;
      const tierSpan = document.createElement('span');
      tierSpan.className = 'btn-tier';
      tierSpan.title = `Tier ${tierTag} · ${grade}-tier`;
      tierSpan.textContent = tierTag;
      b.append(nameSpan, tierSpan);
      b.title = `${eraOf(spec)} · Tier ${tierTag} · ${grade}-tier${spec.niche ? ` ${spec.niche}` : ''} — ${spec.description}`;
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
      const rowList = document.createElement('div');
      rowList.className = 'plane-group-list';
      for (const spec of g.planes) rowList.appendChild(makeBtn(spec));
      wrap.append(head, rowList);
      nodes.push(wrap);
    }
  }
  root.replaceChildren(...nodes);
}
