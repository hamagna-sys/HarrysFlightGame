import { type Airfield, HOME_FIELD } from './Airfield';
import { type MapLabel, SOMME_ALLIED_FIELD, SOMME_GERMAN_FIELD, SOMME_LABELS } from './Somme';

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
  /** Named locations shown on the Tactical Map overlay. */
  labels?: readonly MapLabel[];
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
    labels: [
      { name: HOME_FIELD.name, x: HOME_FIELD.x, z: HOME_FIELD.z, kind: 'airfield' },
      { name: 'Central Peaks', x: 0, z: 0, kind: 'ridge' },
    ],
    spawn: { kind: 'runway' },
    enemies: 0,
  },
  {
    id: 'flat',
    name: 'Flat',
    blurb: 'Open, level farmland and an enemy fighter. You start in the air at 1,000 ft, doing 100 mph.',
    terrain: 'flat',
    airfields: [],
    labels: [{ name: 'Farmland Sector', x: 0, z: 0, kind: 'town' }],
    spawn: { kind: 'air', x: 0, z: 4000, altitude: 1000 * FT, speed: 100 * MPH, heading: 0 },
    enemies: 1,
  },
  {
    id: 'somme-1916',
    name: 'Somme (Spring 1916)',
    blurb: 'Real Picardy elevation, Somme & Ancre valleys, Spring 1916 front line, Albert–Bapaume road and opposing airfields.',
    terrain: 'somme',
    airfields: [SOMME_ALLIED_FIELD, SOMME_GERMAN_FIELD],
    labels: SOMME_LABELS,
    spawn: { kind: 'air', x: -3400, z: 1200, altitude: 1600 * FT, speed: 100 * MPH, heading: Math.PI * 0.42 },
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
