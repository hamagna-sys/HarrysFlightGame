import {
  AMMO_BELT_ORDER,
  AMMO_BELTS,
  bombLoadoutsFor,
  defaultLoadout,
  loadLoadout,
  resolveLoadout,
  saveLoadout,
  type LoadoutSelection,
} from '../aircraft/loadouts';
import { allAircraft, isCustomAircraft, type PlaneRole, planeParam, savePlane } from '../aircraft/specs';
import { estimatePerformance } from '../aircraft/performance';
import type { AircraftEra, AircraftPlaneType, AircraftSide, AircraftSpec, AircraftTier, NicheGrade } from '../aircraft/types';

export type PlaneSortMode =
  | 'default'
  | 'tier'
  | 'era'
  | 'type'
  | 'country'
  | 'side'
  | 'year'
  | 'speed'
  | 'climb'
  | 'turn'
  | 'toughness';

export type SortDir = 'asc' | 'desc';

export interface PlaneFilters {
  era?: AircraftEra | 'all';
  type?: AircraftPlaneType | 'all';
  side?: AircraftSide | 'all';
  query?: string;
}

const SORT_KEY = 'hfg.planeSort';
const SORT_DIR_KEY = 'hfg.planeSortDir';
const ERA_FILTER_KEY = 'hfg.planeEra';
const TYPE_FILTER_KEY = 'hfg.planeType';
const SIDE_FILTER_KEY = 'hfg.planeSide';
const FAV_KEY = 'hfg.favorites';
const ROLE_KEY = 'hfg.pickerRole';
const ERA_ORDER: AircraftEra[] = ['WW1', 'Interwar', 'WW2', 'Cold War', 'Modern'];
const TYPE_ORDER: AircraftPlaneType[] = ['Fighter', 'Attack', 'Bomber', 'Recon', 'Seaplane'];
const COUNTRY_ORDER = ['Britain', 'France', 'Germany', 'Italy', 'Austria-Hungary', 'Russia', 'USA', 'Japan'];
const SIDE_ORDER: AircraftSide[] = ['Allies', 'Central', 'Axis'];
const GRADE_ORDER: NicheGrade[] = ['S', 'A', 'B', 'C'];
export const TIER_ROMAN: Record<AircraftTier, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' };

const VALID_SORTS = new Set<PlaneSortMode>([
  'default', 'era', 'tier', 'type', 'country', 'side',
  'year', 'speed', 'climb', 'turn', 'toughness',
]);
const METRIC_SORTS = new Set<PlaneSortMode>(['year', 'speed', 'climb', 'turn', 'toughness']);

export function isMetricSort(mode: PlaneSortMode): boolean {
  return METRIC_SORTS.has(mode);
}

export function defaultDirFor(mode: PlaneSortMode): SortDir {
  return mode === 'year' || mode === 'turn' ? 'asc' : 'desc';
}

function loadSortMode(): PlaneSortMode {
  try {
    const v = localStorage.getItem(SORT_KEY) as PlaneSortMode | null;
    if (v && VALID_SORTS.has(v)) return v;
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

function loadSortDir(mode: PlaneSortMode): SortDir {
  try {
    const v = localStorage.getItem(SORT_DIR_KEY);
    if (v === 'asc' || v === 'desc') return v;
  } catch {
    // Storage unavailable.
  }
  return defaultDirFor(mode);
}

function saveSortDir(dir: SortDir): void {
  try {
    localStorage.setItem(SORT_DIR_KEY, dir);
  } catch {
    // Storage unavailable.
  }
}

function loadEnumFilter<T extends string>(key: string, allowed: readonly T[]): T | 'all' {
  try {
    const v = localStorage.getItem(key);
    if (v === 'all' || (v && allowed.includes(v as T))) return v as T | 'all';
  } catch {
    // Storage unavailable.
  }
  return 'all';
}

function saveFilter(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage unavailable.
  }
}

function loadFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return new Set(parsed.filter((x): x is string => typeof x === 'string'));
  } catch {
    // Storage unavailable or corrupt.
  }
  return new Set();
}

function saveFavorites(favs: Set<string>): void {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify([...favs]));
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

export function countryOf(spec: AircraftSpec): string {
  return spec.country?.trim() || 'Other';
}

export function sideOf(spec: AircraftSpec): AircraftSide | undefined {
  if (spec.side) return spec.side;
  const country = spec.country?.trim();
  if (!country) return undefined;
  const era = eraOf(spec);
  if (era === 'WW1') return country === 'Germany' || country === 'Austria-Hungary' ? 'Central' : 'Allies';
  if (era === 'WW2') return country === 'Germany' || country === 'Japan' || country === 'Italy' ? 'Axis' : 'Allies';
  return undefined;
}

/** Filter a list of aircraft by historical era, or return all when `era` is `'all'`. */
export function filterAircraftByEra(list: readonly AircraftSpec[], era: AircraftEra | 'all'): AircraftSpec[] {
  if (era === 'all') return [...list];
  return list.filter((spec) => eraOf(spec) === era);
}

/** Filter aircraft by era, role/type, faction/side, and free-text search query. */
export function filterAircraft(list: readonly AircraftSpec[], filters: PlaneFilters): AircraftSpec[] {
  const q = (filters.query ?? '').trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  return list.filter((spec) => {
    if (filters.era && filters.era !== 'all' && eraOf(spec) !== filters.era) return false;
    if (filters.type && filters.type !== 'all' && typeOf(spec) !== filters.type) return false;
    if (filters.side && filters.side !== 'all' && sideOf(spec) !== filters.side) return false;
    if (terms.length > 0) {
      const hay = [
        spec.name,
        spec.shortName ?? '',
        countryOf(spec),
        sideOf(spec) ?? '',
        eraOf(spec),
        typeOf(spec),
        spec.niche ?? '',
        spec.year ? String(spec.year) : '',
        spec.description,
      ].join(' ').toLowerCase();
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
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

function groupByKey(
  list: readonly AircraftSpec[],
  keyFn: (spec: AircraftSpec) => string,
  cmp: (a: AircraftSpec, b: AircraftSpec) => number,
): { heading: string; planes: AircraftSpec[] }[] {
  const sorted = [...list].sort(cmp);
  const groups = new Map<string, AircraftSpec[]>();
  for (const spec of sorted) {
    const key = keyFn(spec);
    const bucket = groups.get(key) ?? [];
    bucket.push(spec);
    groups.set(key, bucket);
  }
  return [...groups.entries()].map(([heading, planes]) => ({ heading, planes }));
}

function byYearThenName(a: AircraftSpec, b: AircraftSpec): number {
  const ya = a.year ?? 9999;
  const yb = b.year ?? 9999;
  if (ya !== yb) return ya - yb;
  return (a.shortName ?? a.name).localeCompare(b.shortName ?? b.name);
}

const METRIC_HEADINGS: Record<string, { asc: string; desc: string }> = {
  year: { asc: 'By Year (Oldest first)', desc: 'By Year (Newest first)' },
  speed: { asc: 'By Top Speed (Slowest first)', desc: 'By Top Speed (Fastest first)' },
  climb: { asc: 'By Climb Rate (Lowest first)', desc: 'By Climb Rate (Best first)' },
  turn: { asc: 'By Turn Time (Tightest first)', desc: 'By Turn Time (Widest first)' },
  toughness: { asc: 'By Toughness (Lightest first)', desc: 'By Toughness (Toughest first)' },
};

export function metricValue(spec: AircraftSpec, mode: PlaneSortMode): number {
  if (mode === 'year') return spec.year ?? NaN;
  if (mode === 'toughness') return spec.toughness ?? 1;
  const m = getMetrics(spec);
  if (mode === 'speed') return m.topKmh;
  if (mode === 'climb') return m.climbMs;
  if (mode === 'turn') return m.turnSeconds;
  return NaN;
}

export function formatSortBadge(spec: AircraftSpec, mode: PlaneSortMode): { text: string; title: string } {
  const tierTag = TIER_ROMAN[tierOf(spec)];
  const grade = nicheGradeOf(spec);
  if (mode === 'year') {
    const y = spec.year;
    return y ? { text: String(y), title: `Service entry ${y}` } : { text: '—', title: 'Year unknown' };
  }
  if (mode === 'speed') {
    const v = getMetrics(spec).topKmh;
    return Number.isFinite(v)
      ? { text: `${Math.round(v)}`, title: `${Math.round(v)} km/h top speed` }
      : { text: '—', title: 'Top speed unavailable' };
  }
  if (mode === 'climb') {
    const v = getMetrics(spec).climbMs;
    return Number.isFinite(v)
      ? { text: v.toFixed(1), title: `${v.toFixed(1)} m/s climb rate` }
      : { text: '—', title: 'Climb rate unavailable' };
  }
  if (mode === 'turn') {
    const v = getMetrics(spec).turnSeconds;
    return Number.isFinite(v)
      ? { text: `${v.toFixed(1)}s`, title: `${v.toFixed(1)} s full sustained circle` }
      : { text: '—', title: 'Turn time unavailable' };
  }
  if (mode === 'toughness') {
    const t = spec.toughness ?? 1;
    const text = `${t.toFixed(2).replace(/\.?0+$/, '')}×`;
    return { text, title: `Toughness ${text} (${toughnessWord(t)})` };
  }
  return { text: tierTag, title: `Tier ${tierTag} · ${grade}-tier` };
}

function compareMetric(a: AircraftSpec, b: AircraftSpec, mode: PlaneSortMode, dir: SortDir): number {
  const va = metricValue(a, mode);
  const vb = metricValue(b, mode);
  const aOk = Number.isFinite(va);
  const bOk = Number.isFinite(vb);
  if (aOk && !bOk) return -1;
  if (!aOk && bOk) return 1;
  if (aOk && bOk && va !== vb) return dir === 'asc' ? va - vb : vb - va;
  return (a.shortName ?? a.name).localeCompare(b.shortName ?? b.name);
}

/** Group and sort aircraft according to the chosen sort mode, pinning any starred favorites at the top. */
export function groupAircraft(
  list: readonly AircraftSpec[],
  mode: PlaneSortMode,
  favorites?: ReadonlySet<string>,
  dir?: SortDir,
): { heading?: string; planes: AircraftSpec[]; isFavorites?: boolean }[] {
  const effectiveDir = dir ?? defaultDirFor(mode);
  const metricMode = isMetricSort(mode);
  const favPlanes = favorites && favorites.size > 0 ? list.filter((s) => favorites.has(s.id)) : [];
  const rest = favPlanes.length > 0 ? list.filter((s) => !favorites!.has(s.id)) : [...list];
  const favCmp = metricMode
    ? (a: AircraftSpec, b: AircraftSpec) => compareMetric(a, b, mode, effectiveDir)
    : (a: AircraftSpec, b: AircraftSpec) => (a.shortName ?? a.name).localeCompare(b.shortName ?? b.name);
  const prefix: { heading?: string; planes: AircraftSpec[]; isFavorites?: boolean }[] =
    favPlanes.length > 0
      ? [{ heading: '★ Favorites', planes: [...favPlanes].sort(favCmp), isFavorites: true }]
      : [];

  if (rest.length === 0) return prefix;

  if (metricMode) {
    const heading = METRIC_HEADINGS[mode][effectiveDir];
    return [
      ...prefix,
      { heading, planes: [...rest].sort((a, b) => compareMetric(a, b, mode, effectiveDir)) },
    ];
  }

  if (mode === 'default') {
    return prefix.length > 0
      ? [...prefix, { heading: 'All Aircraft', planes: rest }]
      : [{ planes: rest }];
  }

  if (mode === 'tier') {
    return [
      ...prefix,
      ...groupByKey(
        rest,
        (s) => `Tier ${TIER_ROMAN[tierOf(s)]}`,
        (a, b) => {
          const d = tierOf(a) - tierOf(b);
          if (d !== 0) return d;
          const g = GRADE_ORDER.indexOf(nicheGradeOf(a)) - GRADE_ORDER.indexOf(nicheGradeOf(b));
          return g !== 0 ? g : (a.shortName ?? a.name).localeCompare(b.shortName ?? b.name);
        },
      ),
    ];
  }

  if (mode === 'era') {
    const eras = new Set(rest.map(eraOf));
    const singleEra = eras.size === 1;
    return [
      ...prefix,
      ...groupByKey(
        rest,
        (s) => {
          const e = eraOf(s);
          return singleEra && s.year ? `${e} · ${s.year}` : e;
        },
        (a, b) => {
          const d = ERA_ORDER.indexOf(eraOf(a)) - ERA_ORDER.indexOf(eraOf(b));
          return d !== 0 ? d : byYearThenName(a, b);
        },
      ),
    ];
  }

  if (mode === 'country') {
    return [
      ...prefix,
      ...groupByKey(
        rest,
        countryOf,
        (a, b) => {
          const ca = countryOf(a);
          const cb = countryOf(b);
          const ia = COUNTRY_ORDER.indexOf(ca);
          const ib = COUNTRY_ORDER.indexOf(cb);
          if (ia !== ib) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
          if (ia === -1 && ca !== cb) return ca.localeCompare(cb);
          return byYearThenName(a, b);
        },
      ),
    ];
  }

  if (mode === 'side') {
    return [
      ...prefix,
      ...groupByKey(
        rest,
        (s) => sideOf(s) ?? 'Other',
        (a, b) => {
          const sa = sideOf(a);
          const sb = sideOf(b);
          const ia = sa ? SIDE_ORDER.indexOf(sa) : 999;
          const ib = sb ? SIDE_ORDER.indexOf(sb) : 999;
          if (ia !== ib) return ia - ib;
          const ca = countryOf(a);
          const cb = countryOf(b);
          if (ca !== cb) return ca.localeCompare(cb);
          return byYearThenName(a, b);
        },
      ),
    ];
  }

  // mode === 'type'
  return [
    ...prefix,
    ...groupByKey(
      rest,
      typeOf,
      (a, b) => {
        const d = TYPE_ORDER.indexOf(typeOf(a)) - TYPE_ORDER.indexOf(typeOf(b));
        return d !== 0 ? d : byYearThenName(a, b);
      },
    ),
  ];
}

/**
 * Hangar aircraft selector (shared single roster toggling Your Plane / Enemy),
 * era filter pills, sort toggles, matchup strip, and right-side dossier briefing.
 */
export function bindPlanePicker(
  overlay: HTMLElement,
  player: AircraftSpec,
  enemy: AircraftSpec,
  hasEnemies: boolean,
  onRoleChange?: (role: PlaneRole) => void,
  onLoadoutChange?: (baseSpec: AircraftSpec, sel: LoadoutSelection) => void,
): PlaneRole {
  const eraTag = player.year ? ` · ${eraOf(player)} ${player.year}` : '';
  const subtitle = overlay.querySelector<HTMLElement>('.subtitle');
  if (subtitle) subtitle.textContent = `Flying the ${player.name}${eraTag}`;

  const dossierDock = overlay.querySelector<HTMLElement>('.dossier-dock');
  const dossierName = overlay.querySelector<HTMLElement>('.dossier-name');
  const blurb = overlay.querySelector<HTMLElement>('.plane-blurb');
  const badgesRoot = overlay.querySelector<HTMLElement>('.dossier-badges');
  const statsRoot = overlay.querySelector<HTMLElement>('.plane-stats');
  const loadoutSection = overlay.querySelector<HTMLElement>('.loadout-section');
  const loadoutMassDelta = overlay.querySelector<HTMLElement>('.loadout-mass-delta');
  const loadoutBombsRoot = overlay.querySelector<HTMLElement>('.loadout-bombs');
  const loadoutBeltsRoot = overlay.querySelector<HTMLElement>('.loadout-belts');
  const loadoutBlurb = overlay.querySelector<HTMLElement>('.loadout-blurb');

  let currentLoadout: LoadoutSelection = loadLoadout(player);
  const baseLoadout = defaultLoadout(player);
  let lastBlurbKind: 'bomb' | 'belt' =
    currentLoadout.beltId !== baseLoadout.beltId && currentLoadout.bombId === baseLoadout.bombId ? 'belt' : 'bomb';

  const renderLoadout = (spec: AircraftSpec) => {
    const bombOptions = bombLoadoutsFor(spec);
    const chosenBomb = bombOptions.find((o) => o.id === currentLoadout.bombId) ?? bombOptions[0];
    const resolved = resolveLoadout(spec, currentLoadout);

    if (loadoutMassDelta) {
      const deltaKg = Math.round(resolved.mass - spec.mass);
      loadoutMassDelta.classList.toggle('hidden', deltaKg === 0);
      loadoutMassDelta.classList.toggle('heavier', deltaKg > 0);
      loadoutMassDelta.classList.toggle('lighter', deltaKg < 0);
      loadoutMassDelta.textContent =
        deltaKg === 0 ? '' : deltaKg > 0 ? `+${deltaKg} kg` : `−${Math.abs(deltaKg)} kg`;
    }

    if (loadoutBombsRoot) {
      loadoutBombsRoot.replaceChildren(
        ...bombOptions.map((opt) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = opt.name;
          btn.title = opt.blurb;
          const active = opt.id === chosenBomb.id;
          btn.classList.toggle('selected', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (currentLoadout.bombId === opt.id && lastBlurbKind === 'bomb') return;
            currentLoadout = { ...currentLoadout, bombId: opt.id };
            lastBlurbKind = 'bomb';
            saveLoadout(spec.id, currentLoadout);
            renderDossier('player');
            onLoadoutChange?.(spec, { ...currentLoadout });
          });
          return btn;
        }),
      );
    }

    if (loadoutBeltsRoot) {
      loadoutBeltsRoot.replaceChildren(
        ...AMMO_BELT_ORDER.map((beltId) => {
          const belt = AMMO_BELTS[beltId];
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = belt.name;
          btn.title = belt.blurb;
          const active = beltId === currentLoadout.beltId;
          btn.classList.toggle('selected', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (currentLoadout.beltId === beltId && lastBlurbKind === 'belt') return;
            currentLoadout = { ...currentLoadout, beltId };
            lastBlurbKind = 'belt';
            saveLoadout(spec.id, currentLoadout);
            renderDossier('player');
            onLoadoutChange?.(spec, { ...currentLoadout });
          });
          return btn;
        }),
      );
    }

    if (loadoutBlurb) {
      loadoutBlurb.textContent =
        lastBlurbKind === 'belt' ? AMMO_BELTS[currentLoadout.beltId].blurb : chosenBomb.blurb;
    }
  };

  const renderDossier = (role: PlaneRole) => {
    const viewingEnemy = hasEnemies && role === 'enemy';
    const playerShown = resolveLoadout(player, currentLoadout);
    const shown = viewingEnemy ? enemy : playerShown;
    const compare = hasEnemies ? (viewingEnemy ? playerShown : enemy) : null;
    if (dossierDock) dossierDock.dataset.role = viewingEnemy ? 'enemy' : 'player';
    if (dossierName) dossierName.textContent = shown.name;
    if (blurb) blurb.textContent = shown.description;
    renderDossierBadges(badgesRoot, shown, viewingEnemy);
    renderStats(statsRoot, shown, compare, viewingEnemy ? 'enemy' : 'player');
    loadoutSection?.classList.toggle('hidden', viewingEnemy);
    if (!viewingEnemy) renderLoadout(player);
  };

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
    activeRole = hasEnemies ? role : 'player';
    savePickerRole(activeRole);
    roleBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.role === activeRole));
    playerRoot?.classList.toggle('active', activeRole === 'player');
    enemyRoot?.classList.toggle('active', activeRole === 'enemy');
    renderDossier(activeRole);
    onRoleChange?.(activeRole);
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

  // Filters (Era, Faction/Side, Role/Type, Search) + Sort toggles + Favorites
  const all = allAircraft();
  const presentEras = ERA_ORDER.filter((e) => all.some((a) => eraOf(a) === e));
  const presentTypes = TYPE_ORDER.filter((t) => all.some((a) => typeOf(a) === t));
  let eraFilter: AircraftEra | 'all' = loadEnumFilter(ERA_FILTER_KEY, ERA_ORDER);
  if (eraFilter !== 'all' && !presentEras.includes(eraFilter)) eraFilter = 'all';
  let typeFilter: AircraftPlaneType | 'all' = loadEnumFilter(TYPE_FILTER_KEY, TYPE_ORDER);
  if (typeFilter !== 'all' && !presentTypes.includes(typeFilter)) typeFilter = 'all';
  let sideFilter: AircraftSide | 'all' = loadEnumFilter(SIDE_FILTER_KEY, SIDE_ORDER);
  let query = '';
  let mode = loadSortMode();
  let sortDir: SortDir = loadSortDir(mode);
  const favorites = loadFavorites();

  const searchInput = overlay.querySelector<HTMLInputElement>('.plane-search');
  const searchClear = overlay.querySelector<HTMLButtonElement>('.plane-search-clear');
  const eraRoot = overlay.querySelector<HTMLElement>('.era-filter');
  const sideRoot = overlay.querySelector<HTMLElement>('.side-filter');
  const roleRoot = overlay.querySelector<HTMLElement>('.role-filter');
  const sortRoot = overlay.querySelector<HTMLElement>('.plane-sort');
  let dirBtn: HTMLButtonElement | null = null;

  const clearAllFilters = () => {
    eraFilter = 'all';
    typeFilter = 'all';
    sideFilter = 'all';
    query = '';
    saveFilter(ERA_FILTER_KEY, 'all');
    saveFilter(TYPE_FILTER_KEY, 'all');
    saveFilter(SIDE_FILTER_KEY, 'all');
    if (searchInput) searchInput.value = '';
    searchClear?.classList.add('hidden');
    syncFilterButtons();
    renderAll();
  };

  const toggleFavorite = (id: string) => {
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    saveFavorites(favorites);
    renderAll();
  };

  const renderAll = () => {
    const filtered = filterAircraft(all, { era: eraFilter, type: typeFilter, side: sideFilter, query });
    renderRow(playerRoot, 'player', player, filtered, mode, sortDir, favorites, toggleFavorite, clearAllFilters);
    renderRow(enemyRoot, 'enemy', enemy, filtered, mode, sortDir, favorites, toggleFavorite, clearAllFilters);
  };

  const syncFilterButtons = () => {
    // Re-render side filter so it only shows factions present in the selected era (e.g. Allies/Central for WW1).
    if (sideRoot) {
      const inEra = filterAircraftByEra(all, eraFilter);
      const presentSides = SIDE_ORDER.filter((s) => inEra.some((a) => sideOf(a) === s));
      if (sideFilter !== 'all' && !presentSides.includes(sideFilter)) {
        sideFilter = 'all';
        saveFilter(SIDE_FILTER_KEY, 'all');
      }
      sideRoot.replaceChildren();
      const sideChoices: (AircraftSide | 'all')[] = ['all', ...presentSides];
      for (const s of sideChoices) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = s === 'all' ? 'All Sides' : s;
        b.classList.toggle('active', s === sideFilter);
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          if (sideFilter === s) return;
          sideFilter = s;
          saveFilter(SIDE_FILTER_KEY, sideFilter);
          syncFilterButtons();
          renderAll();
        });
        sideRoot.appendChild(b);
      }
    }

    eraRoot?.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.val ?? 'all') === eraFilter);
    });
    roleRoot?.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.val ?? 'all') === typeFilter);
    });
    sortRoot?.querySelectorAll<HTMLButtonElement>('button[data-val]').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.val ?? 'default') === mode);
    });
    if (dirBtn) {
      const active = isMetricSort(mode);
      dirBtn.classList.toggle('hidden', !active);
      dirBtn.textContent = sortDir === 'asc' ? '↑' : '↓';
      dirBtn.title = sortDir === 'asc' ? 'Ascending — click to reverse' : 'Descending — click to reverse';
    }
  };

  if (searchInput) {
    searchInput.addEventListener('click', (e) => e.stopPropagation());
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && searchInput.value) {
        e.stopPropagation();
        searchInput.value = '';
        query = '';
        searchClear?.classList.add('hidden');
        renderAll();
      }
    });
    searchInput.addEventListener('input', () => {
      query = searchInput.value;
      searchClear?.classList.toggle('hidden', query.length === 0);
      renderAll();
    });
  }
  if (searchClear) {
    searchClear.addEventListener('click', (e) => {
      e.stopPropagation();
      query = '';
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
      searchClear.classList.add('hidden');
      renderAll();
    });
  }

  if (eraRoot) {
    eraRoot.replaceChildren();
    const choices: (AircraftEra | 'all')[] = ['all', ...presentEras];
    for (const c of choices) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.val = c;
      b.textContent = c === 'all' ? 'All' : c;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (eraFilter === c) return;
        eraFilter = c;
        saveFilter(ERA_FILTER_KEY, eraFilter);
        syncFilterButtons();
        renderAll();
      });
      eraRoot.appendChild(b);
    }
  }

  if (roleRoot) {
    roleRoot.replaceChildren();
    const choices: (AircraftPlaneType | 'all')[] = ['all', ...presentTypes];
    for (const c of choices) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.val = c;
      b.textContent = c === 'all' ? 'All Roles' : c;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeFilter === c) return;
        typeFilter = c;
        saveFilter(TYPE_FILTER_KEY, typeFilter);
        syncFilterButtons();
        renderAll();
      });
      roleRoot.appendChild(b);
    }
  }

  if (sortRoot) {
    sortRoot.replaceChildren();
    const options: [PlaneSortMode, string][] = [
      ['default', 'Default'],
      ['era', 'Era'],
      ['tier', 'Tier'],
      ['type', 'Type'],
      ['country', 'Nation'],
      ['side', 'Side'],
      ['year', 'Year'],
      ['speed', 'Speed'],
      ['climb', 'Climb'],
      ['turn', 'Turn'],
      ['toughness', 'Tough'],
    ];
    for (const [m, text] of options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.val = m;
      b.textContent = text;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (mode === m) {
          if (!isMetricSort(m)) return;
          sortDir = sortDir === 'asc' ? 'desc' : 'asc';
          saveSortDir(sortDir);
        } else {
          mode = m;
          saveSortMode(mode);
          if (isMetricSort(m)) {
            sortDir = defaultDirFor(m);
            saveSortDir(sortDir);
          }
        }
        syncFilterButtons();
        renderAll();
      });
      sortRoot.appendChild(b);
    }

    dirBtn = document.createElement('button');
    dirBtn.type = 'button';
    dirBtn.className = 'sort-dir-btn hidden';
    dirBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      sortDir = sortDir === 'asc' ? 'desc' : 'asc';
      saveSortDir(sortDir);
      syncFilterButtons();
      renderAll();
    });
    sortRoot.appendChild(dirBtn);
  }

  syncFilterButtons();
  renderAll();
  return activeRole;
}

interface PlaneMetrics {
  hp: number;
  engineKind: string;
  mass: number;
  stallKmh: number;
  topKmh: number;
  /** Altitude in metres where topKmh is reached (0 = sea level). */
  topAltitude: number;
  climbMs: number;
  /** Seconds for a full sustained circle at sea level, holding speed and height. */
  turnSeconds: number;
  /** Full-stick roll rate in degrees per second. */
  rollDeg: number;
  diveKmh: number;
}

const clampPct = (val: number, min: number, max: number) =>
  Math.max(8, Math.min(100, Math.round(((val - min) / (max - min)) * 92 + 8)));

/** Performance figures worked out from an AircraftSpec for the dossier bars: sea level, except the top speed of a supercharged plane. */
function computeMetrics(spec: AircraftSpec): PlaneMetrics {
  const hp = Math.round(spec.enginePower / 745.7);
  const baseKind = spec.engineType ?? ((spec.propeller?.gyroscopic ?? 0) >= 0.12 ? 'Rotary' : 'Inline');
  const engineKind = spec.propeller?.pusher ? `Pusher ${baseKind}` : baseKind;
  const perf = estimatePerformance(spec);
  const stallKmh = Number.isFinite(perf.stallSpeed) ? perf.stallSpeed * 3.6 : NaN;
  // A supercharged plane is fastest at its critical altitude, which is the figure the history books quote.
  const topAltitude = spec.criticalAltitude ?? 0;
  const top = topAltitude > 0 ? estimatePerformance(spec, topAltitude).topSpeed : perf.topSpeed;
  const topKmh = Number.isFinite(top) ? top * 3.6 : NaN;
  const climbMs = perf.climbRate;

  const turnSeconds = perf.turnRate > 0 ? (2 * Math.PI) / perf.turnRate : NaN;
  const rollDeg = (spec.maxRollRate * 180) / Math.PI;

  const diveKmh = spec.overspeed && Number.isFinite(spec.overspeed.vne) ? spec.overspeed.vne * 3.6 : NaN;

  return { hp, engineKind, mass: spec.mass, stallKmh, topKmh, topAltitude, climbMs, turnSeconds, rollDeg, diveKmh };
}

const metricsCache = new WeakMap<AircraftSpec, PlaneMetrics>();
function getMetrics(spec: AircraftSpec): PlaneMetrics {
  let m = metricsCache.get(spec);
  if (!m) {
    m = computeMetrics(spec);
    metricsCache.set(spec, m);
  }
  return m;
}

/** How well the airframe takes hits (spec.toughness: structural damage taken is divided by it). */
function toughnessWord(t: number): string {
  if (t >= 1.8) return 'Heavy';
  if (t >= 1.3) return 'Rugged';
  if (t >= 1.1) return 'Sturdy';
  if (t > 0.95) return 'Standard';
  return 'Fragile';
}

function loadoutSummary(spec: AircraftSpec): string {
  const parts: string[] = [];
  if (spec.guns) parts.push(`${spec.guns.rpm} rpm`);
  if (spec.gunnerGuns) parts.push(spec.guns ? 'Rear Gunner' : 'Observer Gunner');
  if (spec.propeller?.pusher) parts.push('Pusher');
  if (spec.protection && ((spec.protection.crew ?? 1) >= 1.2 || (spec.protection.fireRisk ?? 1) <= 0.6)) {
    parts.push('Armoured');
  }
  if (spec.wep) parts.push('WEP');
  if (spec.airbrake) parts.push('Brakes');
  if (spec.bombs) parts.push(`${spec.bombs.count} bombs`);
  return parts.length > 0 ? parts.join(' · ') : 'Unarmed';
}

function renderDossierBadges(root: HTMLElement | null, spec: AircraftSpec, isEnemy = false): void {
  if (!root) return;
  const tier = tierOf(spec);
  const grade = nicheGradeOf(spec);
  const badges: HTMLElement[] = [];

  if (isEnemy) {
    const roleChip = document.createElement('span');
    roleChip.className = 'stat-chip enemy-role-chip';
    roleChip.textContent = 'Enemy';
    badges.push(roleChip);
  }

  if (spec.country) {
    const nationChip = document.createElement('span');
    nationChip.className = 'stat-chip nation-chip';
    const side = sideOf(spec);
    nationChip.textContent = side ? `${spec.country} · ${side}` : spec.country;
    badges.push(nationChip);
  }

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

function renderStats(
  root: HTMLElement | null,
  spec: AircraftSpec,
  compare: AircraftSpec | null,
  role: PlaneRole = 'player',
): void {
  if (!root) return;
  const m = computeMetrics(spec);
  const cm = compare && compare.id !== spec.id ? computeMetrics(compare) : null;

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
    compare ? ERA_ORDER.indexOf(eraOf(compare)) : 0,
  );
  const topRange: [number, number] = maxEraIdx <= 0 ? [125, 232] : maxEraIdx === 1 ? [200, 460] : [300, 660];
  const climbRange: [number, number] = maxEraIdx <= 0 ? [2.5, 8.5] : maxEraIdx === 1 ? [6.0, 15.0] : [8.0, 18.0];
  const turnRange: [number, number] = maxEraIdx <= 0 ? [9, 20] : maxEraIdx === 1 ? [10, 24] : [12, 26];
  const rollRange: [number, number] = [40, 170];
  const diveRange: [number, number] = maxEraIdx <= 0 ? [200, 350] : maxEraIdx === 1 ? [350, 620] : [450, 820];

  const bars = document.createElement('div');
  bars.className = 'stat-bars';
  const rows: { label: string; pct: number; value: string; comparePct?: number }[] = [];
  if (Number.isFinite(m.topKmh)) {
    rows.push({
      label: m.topAltitude > 0 ? `Top at ${(m.topAltitude / 1000).toFixed(1)} km` : 'Top speed',
      pct: clampPct(m.topKmh, topRange[0], topRange[1]),
      value: `${Math.round(m.topKmh)} km/h`,
      comparePct: cm && Number.isFinite(cm.topKmh) ? clampPct(cm.topKmh, topRange[0], topRange[1]) : undefined,
    });
  }
  if (Number.isFinite(m.climbMs)) {
    rows.push({
      label: 'Climb',
      pct: clampPct(m.climbMs, climbRange[0], climbRange[1]),
      value: `${m.climbMs.toFixed(1)} m/s`,
      comparePct: cm && Number.isFinite(cm.climbMs) ? clampPct(cm.climbMs, climbRange[0], climbRange[1]) : undefined,
    });
  }
  // A quicker circle is better, so the bar runs the other way.
  const turnPct = (t: number) => clampPct(-t, -turnRange[1], -turnRange[0]);
  if (Number.isFinite(m.turnSeconds)) {
    rows.push({
      label: 'Full circle',
      pct: turnPct(m.turnSeconds),
      value: `${m.turnSeconds.toFixed(1)} s`,
      comparePct: cm && Number.isFinite(cm.turnSeconds) ? turnPct(cm.turnSeconds) : undefined,
    });
  }
  rows.push({
    label: 'Roll',
    pct: clampPct(m.rollDeg, rollRange[0], rollRange[1]),
    value: `${Math.round(m.rollDeg)}°/s`,
    comparePct: cm ? clampPct(cm.rollDeg, rollRange[0], rollRange[1]) : undefined,
  });
  if (Number.isFinite(m.diveKmh)) {
    rows.push({
      label: 'Dive limit',
      pct: clampPct(m.diveKmh, diveRange[0], diveRange[1]),
      value: `${Math.round(m.diveKmh)} km/h`,
      comparePct: cm && Number.isFinite(cm.diveKmh) ? clampPct(cm.diveKmh, diveRange[0], diveRange[1]) : undefined,
    });
  }

  const tough = spec.toughness ?? 1;
  const compareTough = compare?.toughness ?? 1;
  const toughMax = Math.max(tough, cm ? compareTough : 1) > 1.6 ? 2.5 : 1.6;
  rows.push({
    label: 'Toughness',
    pct: clampPct(tough, 0.7, toughMax),
    value: toughnessWord(tough),
    comparePct: cm && compare ? clampPct(compareTough, 0.7, toughMax) : undefined,
  });

  const compareLabel = role === 'enemy' ? 'Your' : 'Enemy';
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
    if (r.comparePct !== undefined) {
      const tick = document.createElement('div');
      tick.className = 'stat-enemy-tick';
      tick.style.left = `${r.comparePct}%`;
      tick.title = `${compareLabel} ${r.label.toLowerCase()}`;
      track.appendChild(tick);
    }

    const val = document.createElement('span');
    val.className = 'stat-val';
    val.textContent = r.value;

    line.append(lbl, track, val);
    bars.appendChild(line);
  }

  const children: HTMLElement[] = [specsGrid, bars];
  if (cm && compare) {
    const legend = document.createElement('div');
    legend.className = 'enemy-legend';
    legend.textContent =
      role === 'enemy'
        ? `Marker vs Your ${compare.shortName ?? compare.name}`
        : `Marker vs ${compare.shortName ?? compare.name}`;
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
  sortDir: SortDir,
  favorites: ReadonlySet<string>,
  onToggleFavorite: (id: string) => void,
  onClearFilters: () => void,
): void {
  if (!root) return;
  if (list.length === 0) {
    root.classList.add('grouped');
    const empty = document.createElement('div');
    empty.className = 'roster-empty';
    const msg = document.createElement('p');
    msg.textContent = 'No aircraft match your filters.';
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'roster-clear-btn';
    reset.textContent = 'Clear filters';
    reset.addEventListener('click', (e) => {
      e.stopPropagation();
      onClearFilters();
    });
    empty.append(msg, reset);
    root.replaceChildren(empty);
    return;
  }

  const groups = groupAircraft(list, mode, favorites, sortDir);
  const showGrouped = mode !== 'default' || groups.some((g) => g.heading);
  root.classList.toggle('grouped', showGrouped);
  const metricActive = isMetricSort(mode);
  const nodes: HTMLElement[] = [];

  for (const g of groups) {
    const makeBtn = (spec: AircraftSpec) => {
      const b = document.createElement('button');
      b.type = 'button';
      const isFav = favorites.has(spec.id);
      const tierTag = TIER_ROMAN[tierOf(spec)];
      const grade = nicheGradeOf(spec);
      const badge = formatSortBadge(spec, mode);

      const star = document.createElement('span');
      star.className = isFav ? 'fav-star active' : 'fav-star';
      star.textContent = isFav ? '★' : '☆';
      star.title = isFav ? 'Remove from favorites' : 'Pin to favorites';
      star.setAttribute('role', 'button');
      star.setAttribute('aria-label', isFav ? `Unfavorite ${spec.name}` : `Favorite ${spec.name}`);
      star.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        onToggleFavorite(spec.id);
      });

      const nameSpan = document.createElement('span');
      nameSpan.className = 'btn-name';
      nameSpan.textContent = spec.shortName ?? spec.name;

      const tierSpan = document.createElement('span');
      tierSpan.className = metricActive ? 'btn-tier btn-metric' : 'btn-tier';
      tierSpan.title = badge.title;
      tierSpan.textContent = badge.text;

      b.append(star, nameSpan, tierSpan);
      const origin = spec.country ? `${spec.country} · ` : '';
      b.title = `${origin}${eraOf(spec)} · Tier ${tierTag} · ${grade}-tier${spec.niche ? ` ${spec.niche}` : ''} — ${spec.description}`;
      if (isCustomAircraft(spec)) b.classList.add('custom');
      if (isFav) b.classList.add('favorited');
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
      wrap.className = g.isFavorites ? 'plane-group plane-group-favs' : 'plane-group';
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
