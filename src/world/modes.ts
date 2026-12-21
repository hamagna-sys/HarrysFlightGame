import type { MapDef } from './maps';

export type GameModeId = 'free-flight' | 'dogfight' | 'balloon-busting' | 'raid-escort' | 'intercept-defend' | 'frontline';
export type StartMode = 'air' | 'runway';
export type LivesMode = 'respawn' | 'single';
export type MissionKind = 'raid-escort' | 'intercept-defend' | 'frontline';
export type BattleSize = 'small' | 'medium' | 'large';
export type HangarStep = 'mission' | 'aircraft';

/** Declares what kind of opposition menu and Step 2 enemy tab a mode needs. */
export type OppositionStyle =
  | 'none'
  | 'single-squad'
  | 'patrol-scout'
  | 'raid-escort'
  | 'intercept-defend'
  | 'frontline-roster';

export type FrontlineSide = 'allies' | 'central';
export type FrontlineComposition = 'balanced' | 'air-superiority' | 'ground-push' | 'bomber-raid';
export type FrontlineEra = 'all-ww1' | 'mid-war' | 'late-war';
export type AaIntensity = 'light' | 'standard' | 'heavy';
export type BalloonCountOption = 2 | 3 | 4 | 5;
export type BalloonEscortOption = 0 | 1 | 2 | 3;
export type RaidWaveCountOption = 3 | 5 | 7;
export type InterceptBomberCountOption = 2 | 4 | 6;

export interface FrontlineOptions {
  side: FrontlineSide;
  enemyComposition: FrontlineComposition;
  era: FrontlineEra;
  /** Optional specific enemy aircraft ID spawned as the opposing flight leader (`null` = full roster mix). */
  flightLeadId: string | null;
}

export interface BalloonOptions {
  balloonCount: BalloonCountOption;
  escortCount: BalloonEscortOption;
  aaIntensity: AaIntensity;
}

export interface RaidOptions {
  /** Allied heavy bomber ID used for the strike wing. */
  bomberId: string;
  interceptorCount: RaidWaveCountOption;
}

export interface InterceptOptions {
  /** Incoming enemy heavy bomber ID. */
  bomberId: string;
  bomberCount: InterceptBomberCountOption;
  escortCount: RaidWaveCountOption;
}

export interface MissionConfigBundle {
  frontline: FrontlineOptions;
  balloon: BalloonOptions;
  raid: RaidOptions;
  intercept: InterceptOptions;
}

export interface RoleCounts {
  fighters: number;
  attackers: number;
  bombers: number;
}

export interface FrontlineCompositionDef {
  id: FrontlineComposition;
  label: string;
  shortLabel: string;
  blurb: string;
  counts: Record<BattleSize, RoleCounts>;
}

export const FRONTLINE_COMPOSITIONS: readonly FrontlineCompositionDef[] = [
  {
    id: 'balanced',
    label: 'Balanced',
    shortLabel: 'Balanced',
    blurb: 'Standard combined-arms mix of scouts, two-seaters, and heavy bombers.',
    counts: {
      small: { fighters: 4, attackers: 2, bombers: 2 },
      medium: { fighters: 6, attackers: 3, bombers: 3 },
      large: { fighters: 10, attackers: 5, bombers: 5 },
    },
  },
  {
    id: 'air-superiority',
    label: 'Air Superiority',
    shortLabel: 'Jasta Sweep',
    blurb: 'Heavy fighter screen patrolling high to hunt scouts and intercept raids.',
    counts: {
      small: { fighters: 6, attackers: 1, bombers: 1 },
      medium: { fighters: 8, attackers: 2, bombers: 2 },
      large: { fighters: 14, attackers: 3, bombers: 3 },
    },
  },
  {
    id: 'ground-push',
    label: 'Ground Push',
    shortLabel: 'Ground Push',
    blurb: 'Extra two-seater attackers hammering trenches, depots, and advancing armor.',
    counts: {
      small: { fighters: 3, attackers: 3, bombers: 2 },
      medium: { fighters: 4, attackers: 5, bombers: 3 },
      large: { fighters: 7, attackers: 8, bombers: 5 },
    },
  },
  {
    id: 'bomber-raid',
    label: 'Bomber Raid',
    shortLabel: 'Bomber Raid',
    blurb: 'Large heavy bomber wave aimed at your rear bases with lighter fighter cover.',
    counts: {
      small: { fighters: 3, attackers: 1, bombers: 4 },
      medium: { fighters: 4, attackers: 2, bombers: 6 },
      large: { fighters: 7, attackers: 3, bombers: 10 },
    },
  },
];

export interface FrontlineEraDef {
  id: FrontlineEra;
  label: string;
  blurb: string;
}

export const FRONTLINE_ERAS: readonly FrontlineEraDef[] = [
  { id: 'all-ww1', label: 'All WW1', blurb: 'Full historical pool across 1915–1918.' },
  { id: 'mid-war', label: '1916–17 Mid', blurb: 'Early/mid-war airframes (service entry ≤ 1917).' },
  { id: 'late-war', label: '1918 Late', blurb: 'Late-war airframes (preferring 1918, falling back to 1917).' },
];

export interface BomberChoice {
  id: string;
  label: string;
}

export const RAID_BOMBER_CHOICES: readonly BomberChoice[] = [
  { id: 'handley-page-o400', label: 'Handley Page O/400' },
  { id: 'caproni-ca3', label: 'Caproni Ca.3' },
  { id: 'ilya-muromets', label: 'Ilya Muromets' },
];

export const INTERCEPT_BOMBER_CHOICES: readonly BomberChoice[] = [
  { id: 'gotha-gv', label: 'Gotha G.V' },
  { id: 'zeppelin-staaken-rvi', label: 'Zeppelin-Staaken R.VI' },
];

export const AA_INTENSITY_META: readonly { id: AaIntensity; label: string; aaPerSite: number; fireScale: number }[] = [
  { id: 'light', label: 'Light', aaPerSite: 1, fireScale: 0.6 },
  { id: 'standard', label: 'Standard', aaPerSite: 2, fireScale: 1.0 },
  { id: 'heavy', label: 'Heavy', aaPerSite: 3, fireScale: 1.35 },
];

export interface BattleSizeConfig {
  id: BattleSize;
  label: string;
  perSide: number;
  fighters: number;
  attackers: number;
  bombers: number;
  tickets: number;
  /** Multiplier applied to per-kill ticket losses so larger furballs don't end too quickly. */
  killBleedScale: number;
}

export const BATTLE_SIZES: readonly BattleSizeConfig[] = [
  { id: 'small', label: 'Small (8v8)', perSide: 8, fighters: 4, attackers: 2, bombers: 2, tickets: 2000, killBleedScale: 0.75 },
  { id: 'medium', label: 'Medium (12v12)', perSide: 12, fighters: 6, attackers: 3, bombers: 3, tickets: 3000, killBleedScale: 0.55 },
  { id: 'large', label: 'Large (20v20)', perSide: 20, fighters: 10, attackers: 5, bombers: 5, tickets: 4500, killBleedScale: 0.4 },
];

export const DEFAULT_BATTLE_SIZE: BattleSize = 'medium';

export interface GameModeDef {
  id: GameModeId;
  name: string;
  blurb: string;
  defaultStart: StartMode;
  /** Whether enemy fighters appear in this mode. */
  hasEnemies: boolean;
  /** Declarative opposition UI style for Steps 1 & 2. */
  oppositionStyle: OppositionStyle;
  /** Default number of active enemy fighters. */
  defaultEnemies: number;
  /** Whether the user can choose 1 / 2 / 3 enemy fighters. */
  configurableEnemies: boolean;
  /** Number of enemy observation balloons to destroy (0 if not a balloon mission). */
  balloons: number;
  /** Structured strike/defense mission type, if any. */
  missionKind?: MissionKind;
  /** Whether the user can toggle Respawn vs Single Life for this mode. */
  configurableLives?: boolean;
  /** Whether the user can choose Small (8v8) / Medium (12v12) / Large (20v20). */
  configurableBattleSize?: boolean;
}

export const MODES: readonly GameModeDef[] = [
  {
    id: 'free-flight',
    name: 'Free Flight',
    blurb: 'No enemies. Explore the sector, test aircraft, and practise take-offs and landings.',
    defaultStart: 'runway',
    hasEnemies: false,
    oppositionStyle: 'none',
    defaultEnemies: 0,
    configurableEnemies: false,
    balloons: 0,
  },
  {
    id: 'dogfight',
    name: 'Quick Dogfight',
    blurb: 'Endless air-to-air combat against 1–3 enemy scouts. Land at your airfield to rearm and repair.',
    defaultStart: 'air',
    hasEnemies: true,
    oppositionStyle: 'single-squad',
    defaultEnemies: 1,
    configurableEnemies: true,
    balloons: 0,
  },
  {
    id: 'balloon-busting',
    name: 'Balloon Busting',
    blurb: 'Destroy enemy observation balloons defended by AA gun pits and patrolling scouts.',
    defaultStart: 'air',
    hasEnemies: true,
    oppositionStyle: 'patrol-scout',
    defaultEnemies: 2,
    configurableEnemies: false,
    balloons: 3,
  },
  {
    id: 'raid-escort',
    name: 'Raid / Escort',
    blurb: 'Escort Allied heavy bombers (or fly one yourself) through enemy interceptors and AA to destroy the enemy base.',
    defaultStart: 'air',
    hasEnemies: true,
    oppositionStyle: 'raid-escort',
    defaultEnemies: 5,
    configurableEnemies: false,
    balloons: 0,
    missionKind: 'raid-escort',
    configurableLives: true,
  },
  {
    id: 'intercept-defend',
    name: 'Intercept / Defend',
    blurb: 'Stop an inbound raid of enemy heavy bombers and their fighter escort before they destroy the Allied base.',
    defaultStart: 'air',
    hasEnemies: true,
    oppositionStyle: 'intercept-defend',
    defaultEnemies: 5,
    configurableEnemies: false,
    balloons: 0,
    missionKind: 'intercept-defend',
    configurableLives: true,
  },
  {
    id: 'frontline',
    name: 'Frontline (WW1)',
    blurb: 'Two-sided WW1 ticket battle: advancing tanks, armored cars, infantry columns, supply convoys, artillery, depots, balloons, and rear bases. First to zero tickets loses.',
    defaultStart: 'air',
    hasEnemies: true,
    oppositionStyle: 'frontline-roster',
    defaultEnemies: 12,
    configurableEnemies: false,
    balloons: 0,
    missionKind: 'frontline',
    configurableLives: true,
    configurableBattleSize: true,
  },
];

const MODE_KEY = 'hfg.mode';
const START_KEY = 'hfg.start';
const ENEMIES_KEY = 'hfg.enemies';
const LIVES_KEY = 'hfg.lives';
const BATTLE_SIZE_KEY = 'hfg.battleSize';
const HANGAR_STEP_KEY = 'hfg.hangarStep';
const FRONTLINE_SIDE_KEY = 'hfg.frontline.side';
const FRONTLINE_COMP_KEY = 'hfg.frontline.comp';
const FRONTLINE_ERA_KEY = 'hfg.frontline.era';
const FRONTLINE_LEAD_KEY = 'hfg.frontline.lead';
const BALLOON_COUNT_KEY = 'hfg.balloon.count';
const BALLOON_ESCORT_KEY = 'hfg.balloon.escort';
const BALLOON_AA_KEY = 'hfg.balloon.aa';
const RAID_BOMBER_KEY = 'hfg.raid.bomber';
const RAID_INT_COUNT_KEY = 'hfg.raid.interceptors';
const INTERCEPT_BOMBER_KEY = 'hfg.intercept.bomber';
const INTERCEPT_BOMBER_COUNT_KEY = 'hfg.intercept.bombers';
const INTERCEPT_ESCORT_COUNT_KEY = 'hfg.intercept.escorts';
const BEST_TIME_PREFIX = 'hfg.best.';

export function findMode(id: string | null | undefined): GameModeDef | undefined {
  if (id === 'base-assault') return MODES.find((m) => m.id === 'raid-escort');
  return MODES.find((m) => m.id === id);
}

/** Pick game mode: `?mode=` wins, then saved choice, then a sensible default for the map. */
export function chooseMode(params: URLSearchParams, map: MapDef): GameModeDef {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(MODE_KEY);
  } catch {
    // Storage unavailable.
  }
  const fallback: GameModeId = map.enemies > 0 ? 'dogfight' : 'free-flight';
  return findMode(params.get('mode')) ?? findMode(saved) ?? findMode(fallback)!;
}

export function saveMode(id: GameModeId): void {
  try {
    localStorage.setItem(MODE_KEY, id);
  } catch {
    // Storage unavailable.
  }
}

/** Pick Air vs Runway start. Maps without an airfield (Flat) always start in the air. */
export function chooseStart(params: URLSearchParams, mode: GameModeDef, map: MapDef): StartMode {
  if (map.airfields.length === 0) return 'air';
  const fromUrl = params.get('start');
  if (fromUrl === 'air' || fromUrl === 'runway') return fromUrl;
  try {
    const saved = localStorage.getItem(START_KEY);
    if (saved === 'air' || saved === 'runway') return saved;
  } catch {
    // Storage unavailable.
  }
  return mode.defaultStart;
}

export function saveStart(start: StartMode): void {
  try {
    localStorage.setItem(START_KEY, start);
  } catch {
    // Storage unavailable.
  }
}

/** Pick Respawn vs Single Life for structured missions (`?lives=respawn|single` wins, then saved choice). */
export function chooseLives(params: URLSearchParams, mode: GameModeDef): LivesMode {
  if (!mode.configurableLives) return 'respawn';
  const fromUrl = params.get('lives');
  if (fromUrl === 'respawn' || fromUrl === 'single') return fromUrl;
  try {
    const saved = localStorage.getItem(LIVES_KEY);
    if (saved === 'respawn' || saved === 'single') return saved;
  } catch {
    // Storage unavailable.
  }
  return 'respawn';
}

export function saveLives(lives: LivesMode): void {
  try {
    localStorage.setItem(LIVES_KEY, lives);
  } catch {
    // Storage unavailable.
  }
}

export function findBattleSize(id: string | null | undefined): BattleSizeConfig | undefined {
  return BATTLE_SIZES.find((s) => s.id === id);
}

/** Pick Frontline battle size (`?size=small|medium|large` wins, then saved choice, then medium 12v12). */
export function chooseBattleSize(params: URLSearchParams): BattleSizeConfig {
  const fromUrl = params.get('size');
  const urlMatch = findBattleSize(fromUrl);
  if (urlMatch) return urlMatch;
  try {
    const saved = localStorage.getItem(BATTLE_SIZE_KEY);
    const savedMatch = findBattleSize(saved);
    if (savedMatch) return savedMatch;
  } catch {
    // Storage unavailable.
  }
  return findBattleSize(DEFAULT_BATTLE_SIZE)!;
}

export function saveBattleSize(size: BattleSize): void {
  try {
    localStorage.setItem(BATTLE_SIZE_KEY, size);
  } catch {
    // Storage unavailable.
  }
}

/** Active enemy fighter count for the selected mode (1..3 for Dogfight, mode default otherwise). */
export function chooseEnemyCount(params: URLSearchParams, mode: GameModeDef): number {
  if (!mode.hasEnemies) return 0;
  if (!mode.configurableEnemies) return mode.defaultEnemies;
  const raw = params.get('enemies') ?? (() => {
    try {
      return localStorage.getItem(ENEMIES_KEY);
    } catch {
      return null;
    }
  })();
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  if (parsed === 1 || parsed === 2 || parsed === 3) return parsed;
  return mode.defaultEnemies;
}

export function saveEnemyCount(count: number): void {
  try {
    localStorage.setItem(ENEMIES_KEY, String(Math.max(1, Math.min(3, Math.round(count)))));
  } catch {
    // Storage unavailable.
  }
}

export function loadBestTime(mapId: string, modeId: GameModeId): number | null {
  try {
    const raw = localStorage.getItem(`${BEST_TIME_PREFIX}${mapId}.${modeId}`);
    const v = raw ? Number.parseFloat(raw) : NaN;
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/** Save a new best completion time (seconds) if faster than the existing record. Returns true if new best. */
export function saveBestTime(mapId: string, modeId: GameModeId, seconds: number): boolean {
  const prev = loadBestTime(mapId, modeId);
  if (prev !== null && seconds >= prev) return false;
  try {
    localStorage.setItem(`${BEST_TIME_PREFIX}${mapId}.${modeId}`, seconds.toFixed(1));
  } catch {
    // Storage unavailable.
  }
  return true;
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage unavailable.
  }
}

function removeStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Storage unavailable.
  }
}

/** 2-step hangar navigation persistence (defaults to Step 1: Mission Setup). */
export function loadHangarStep(): HangarStep {
  try {
    return sessionStorage.getItem(HANGAR_STEP_KEY) === 'aircraft' ? 'aircraft' : 'mission';
  } catch {
    return 'mission';
  }
}

export function saveHangarStep(step: HangarStep): void {
  try {
    sessionStorage.setItem(HANGAR_STEP_KEY, step);
  } catch {
    // Storage unavailable.
  }
}

export function findFrontlineComposition(id: string | null | undefined): FrontlineCompositionDef {
  return FRONTLINE_COMPOSITIONS.find((c) => c.id === id) ?? FRONTLINE_COMPOSITIONS[0];
}

export function findFrontlineEra(id: string | null | undefined): FrontlineEraDef {
  return FRONTLINE_ERAS.find((e) => e.id === id) ?? FRONTLINE_ERAS[0];
}

export function findAaIntensity(id: string | null | undefined) {
  return AA_INTENSITY_META.find((a) => a.id === id) ?? AA_INTENSITY_META[1];
}

/** Compute exact role counts (fighters/attackers/bombers) for a Frontline side given battle size & composition. */
export function frontlineRoleCounts(size: BattleSizeConfig, composition: FrontlineComposition): RoleCounts {
  return findFrontlineComposition(composition).counts[size.id];
}

/** Filter a WW1 aircraft pool by historical era preset, falling back cleanly if empty. */
export function filterByFrontlineEra<T extends { year?: number }>(pool: readonly T[], era: FrontlineEra): readonly T[] {
  if (era === 'all-ww1') return pool;
  if (era === 'mid-war') {
    const mid = pool.filter((a) => (a.year ?? 1917) <= 1917);
    return mid.length > 0 ? mid : pool;
  }
  const late1918 = pool.filter((a) => (a.year ?? 1917) >= 1918);
  if (late1918.length > 0) return late1918;
  const late1917 = pool.filter((a) => (a.year ?? 1917) >= 1917);
  return late1917.length > 0 ? late1917 : pool;
}

export function chooseFrontlineOptions(params: URLSearchParams): FrontlineOptions {
  const rawSide = params.get('side') ?? readStorage(FRONTLINE_SIDE_KEY);
  const side: FrontlineSide = rawSide === 'central' ? 'central' : 'allies';

  const rawComp = params.get('comp') ?? readStorage(FRONTLINE_COMP_KEY);
  const enemyComposition: FrontlineComposition =
    rawComp === 'air-superiority' || rawComp === 'ground-push' || rawComp === 'bomber-raid'
      ? rawComp
      : 'balanced';

  const rawEra = params.get('era') ?? readStorage(FRONTLINE_ERA_KEY);
  const era: FrontlineEra = rawEra === 'mid-war' || rawEra === 'late-war' ? rawEra : 'all-ww1';

  const urlLead = params.get('lead');
  const savedLead = readStorage(FRONTLINE_LEAD_KEY);
  const rawLead = urlLead !== null ? urlLead : savedLead;
  const flightLeadId = rawLead && rawLead !== 'auto' && rawLead !== 'none' ? rawLead : null;

  return { side, enemyComposition, era, flightLeadId };
}

export function saveFrontlineOptions(partial: Partial<FrontlineOptions>): void {
  if (partial.side !== undefined) writeStorage(FRONTLINE_SIDE_KEY, partial.side);
  if (partial.enemyComposition !== undefined) writeStorage(FRONTLINE_COMP_KEY, partial.enemyComposition);
  if (partial.era !== undefined) writeStorage(FRONTLINE_ERA_KEY, partial.era);
  if (partial.flightLeadId !== undefined) {
    if (partial.flightLeadId) writeStorage(FRONTLINE_LEAD_KEY, partial.flightLeadId);
    else removeStorage(FRONTLINE_LEAD_KEY);
  }
}

export function chooseBalloonOptions(params: URLSearchParams): BalloonOptions {
  const rawCount = Number.parseInt(params.get('balloons') ?? readStorage(BALLOON_COUNT_KEY) ?? '', 10);
  const balloonCount: BalloonCountOption =
    rawCount === 2 || rawCount === 3 || rawCount === 4 || rawCount === 5 ? rawCount : 3;

  const rawEscort = Number.parseInt(params.get('escorts') ?? readStorage(BALLOON_ESCORT_KEY) ?? '', 10);
  const escortCount: BalloonEscortOption =
    rawEscort === 0 || rawEscort === 1 || rawEscort === 2 || rawEscort === 3 ? rawEscort : 2;

  const rawAa = params.get('aa') ?? readStorage(BALLOON_AA_KEY);
  const aaIntensity: AaIntensity = rawAa === 'light' || rawAa === 'heavy' ? rawAa : 'standard';

  return { balloonCount, escortCount, aaIntensity };
}

export function saveBalloonOptions(partial: Partial<BalloonOptions>): void {
  if (partial.balloonCount !== undefined) writeStorage(BALLOON_COUNT_KEY, String(partial.balloonCount));
  if (partial.escortCount !== undefined) writeStorage(BALLOON_ESCORT_KEY, String(partial.escortCount));
  if (partial.aaIntensity !== undefined) writeStorage(BALLOON_AA_KEY, partial.aaIntensity);
}

export function chooseRaidOptions(params: URLSearchParams): RaidOptions {
  const rawBomber = params.get('raidBomber') ?? readStorage(RAID_BOMBER_KEY);
  const bomberId = RAID_BOMBER_CHOICES.some((c) => c.id === rawBomber)
    ? rawBomber!
    : RAID_BOMBER_CHOICES[0].id;

  const rawInt = Number.parseInt(params.get('interceptors') ?? readStorage(RAID_INT_COUNT_KEY) ?? '', 10);
  const interceptorCount: RaidWaveCountOption =
    rawInt === 3 || rawInt === 5 || rawInt === 7 ? rawInt : 5;

  return { bomberId, interceptorCount };
}

export function saveRaidOptions(partial: Partial<RaidOptions>): void {
  if (partial.bomberId !== undefined) writeStorage(RAID_BOMBER_KEY, partial.bomberId);
  if (partial.interceptorCount !== undefined) writeStorage(RAID_INT_COUNT_KEY, String(partial.interceptorCount));
}

export function chooseInterceptOptions(params: URLSearchParams): InterceptOptions {
  const rawBomber = params.get('interceptBomber') ?? readStorage(INTERCEPT_BOMBER_KEY);
  const bomberId = INTERCEPT_BOMBER_CHOICES.some((c) => c.id === rawBomber)
    ? rawBomber!
    : INTERCEPT_BOMBER_CHOICES[0].id;

  const rawCount = Number.parseInt(params.get('bombers') ?? readStorage(INTERCEPT_BOMBER_COUNT_KEY) ?? '', 10);
  const bomberCount: InterceptBomberCountOption =
    rawCount === 2 || rawCount === 4 || rawCount === 6 ? rawCount : 4;

  const rawEscort = Number.parseInt(params.get('escorts') ?? readStorage(INTERCEPT_ESCORT_COUNT_KEY) ?? '', 10);
  const escortCount: RaidWaveCountOption =
    rawEscort === 3 || rawEscort === 5 || rawEscort === 7 ? rawEscort : 5;

  return { bomberId, bomberCount, escortCount };
}

export function saveInterceptOptions(partial: Partial<InterceptOptions>): void {
  if (partial.bomberId !== undefined) writeStorage(INTERCEPT_BOMBER_KEY, partial.bomberId);
  if (partial.bomberCount !== undefined) writeStorage(INTERCEPT_BOMBER_COUNT_KEY, String(partial.bomberCount));
  if (partial.escortCount !== undefined) writeStorage(INTERCEPT_ESCORT_COUNT_KEY, String(partial.escortCount));
}

export function chooseMissionConfig(params: URLSearchParams): MissionConfigBundle {
  return {
    frontline: chooseFrontlineOptions(params),
    balloon: chooseBalloonOptions(params),
    raid: chooseRaidOptions(params),
    intercept: chooseInterceptOptions(params),
  };
}
