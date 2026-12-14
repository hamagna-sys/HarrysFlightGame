import { type Airfield, HOME_FIELD } from './Airfield';
import { SOMME_ALLIED_FIELD, SOMME_GERMAN_FIELD } from './Somme';

/** Where and how you start on a map. */
export type SpawnDef =
  | { kind: 'runway' }
  /** In the air at a height above the ground, flying `heading` (clockwise from north). */
  | { kind: 'air'; x: number; z: number; altitude: number; speed: number; heading: number };

export interface MapDef {
  id: string;
  name: string;
  /** One line for the start screen. */
  blurb: string;
  terrain: 'island' | 'flat' | 'somme';
  airfields: readonly Airfield[];
  spawn: SpawnDef;
  /** Enemy aircraft in the air at once (a new one comes when one goes down). */
  enemies: number;
}

const FT = 0.3048;
const MPH = 0.44704;

export const MAPS: readonly MapDef[] = [
  {
    id: 'island',
    name: 'Island',
    blurb: 'Hills, sea and a grass strip. You start on the runway.',
    terrain: 'island',
    airfields: [HOME_FIELD],
    spawn: { kind: 'runway' },
    enemies: 0,
  },
  {
    id: 'flat',
    name: 'Flat',
    blurb: 'Open, level farmland and an enemy fighter. You start in the air at 1,000 ft, doing 100 mph.',
    terrain: 'flat',
    airfields: [],
    spawn: { kind: 'air', x: 0, z: 4000, altitude: 1000 * FT, speed: 100 * MPH, heading: 0 },
    enemies: 1,
  },
  {
    id: 'somme-1916',
    name: 'Somme (Spring 1916)',
    blurb: 'Picardy hills, the winding Somme river, trench lines and No Man\'s Land, opposing airfields and an enemy patrol.',
    terrain: 'somme',
    airfields: [SOMME_ALLIED_FIELD, SOMME_GERMAN_FIELD],
    spawn: { kind: 'air', x: -3400, z: 500, altitude: 1600 * FT, speed: 100 * MPH, heading: Math.PI / 2 },
    enemies: 1,
  },
];

const STORAGE_KEY = 'hfg.map';

export function findMap(id: string | null | undefined): MapDef | undefined {
  return MAPS.find((m) => m.id === id);
}

/** `?map=` in the URL wins, then the saved choice, then the first map. */
export function chooseMap(params: URLSearchParams): MapDef {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage unavailable.
  }
  return findMap(params.get('map')) ?? findMap(saved) ?? MAPS[0];
}

export function saveMap(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Storage unavailable: the choice just won't persist.
  }
}
