import type { MapDef } from './maps';

export type GameModeId = 'free-flight' | 'dogfight' | 'balloon-busting' | 'raid-escort' | 'intercept-defend';
export type StartMode = 'air' | 'runway';
export type LivesMode = 'respawn' | 'single';
export type MissionKind = 'raid-escort' | 'intercept-defend';

export interface GameModeDef {
  id: GameModeId;
  name: string;
  blurb: string;
  defaultStart: StartMode;
  /** Whether enemy fighters appear in this mode. */
  hasEnemies: boolean;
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
}

export const MODES: readonly GameModeDef[] = [
  {
    id: 'free-flight',
    name: 'Free Flight',
    blurb: 'No enemies. Explore the sector, test aircraft, and practise take-offs and landings.',
    defaultStart: 'runway',
    hasEnemies: false,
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
    defaultEnemies: 1,
    configurableEnemies: true,
    balloons: 0,
  },
  {
    id: 'balloon-busting',
    name: 'Balloon Busting',
    blurb: 'Destroy all 3 enemy observation balloons defended by AA gun pits and patrolling scouts.',
    defaultStart: 'air',
    hasEnemies: true,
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
    defaultEnemies: 5,
    configurableEnemies: false,
    balloons: 0,
    missionKind: 'raid-escort',
    configurableLives: true,
  },
  {
    id: 'intercept-defend',
    name: 'Intercept / Defend',
    blurb: 'Stop an inbound raid of 4 enemy heavy bombers and their fighter escort before they destroy the Allied base.',
    defaultStart: 'air',
    hasEnemies: true,
    defaultEnemies: 5,
    configurableEnemies: false,
    balloons: 0,
    missionKind: 'intercept-defend',
    configurableLives: true,
  },
];

const MODE_KEY = 'hfg.mode';
const START_KEY = 'hfg.start';
const ENEMIES_KEY = 'hfg.enemies';
const LIVES_KEY = 'hfg.lives';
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
