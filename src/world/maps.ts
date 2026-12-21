import { type Airfield, HOME_FIELD } from './Airfield';
import type { CloudStyle } from './Clouds';
import type { SkyPalette } from './Sky';
import { type MapLabel, SOMME_ALLIED_FIELD, SOMME_GERMAN_FIELD, SOMME_LABELS } from './Somme';
import { WF_ALLIED_FIELD, WF_GERMAN_FIELD, WF_LABELS } from './WesternFront';

/** Optional per-map lighting, sky, fog, cloud, and airfield visual preset. */
export interface MapAtmosphere {
  sky: SkyPalette;
  fog: { color: number; near: number; far: number };
  sun: { direction: [number, number, number]; color: number; intensity: number };
  hemisphere: { sky: number; ground: number; intensity: number };
  clouds?: CloudStyle;
  airfieldStyle?: 'grass' | 'worn';
}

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
  terrain: 'island' | 'flat' | 'somme' | 'western-front';
  airfields: readonly Airfield[];
  /** Named locations shown on the Tactical Map overlay. */
  labels?: readonly MapLabel[];
  atmosphere?: MapAtmosphere;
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
  {
    id: 'western-front',
    name: 'Western Front (1917)',
    blurb: 'Purpose-built Frontline battlefield: Mont Saint-Denis fort, flooded crater belt, multi-line trenches, stone canal bridges, railheads, and 1:1 lane roads under autumn haze.',
    terrain: 'western-front',
    airfields: [WF_ALLIED_FIELD, WF_GERMAN_FIELD],
    labels: WF_LABELS,
    atmosphere: {
      sky: {
        zenith: 0x4b6a84,
        horizon: 0xd4c7b0,
        ground: 0x6f685a,
        sunGlow: 0xffe0a6,
      },
      fog: { color: 0xcbc0ac, near: 2800, far: 22500 },
      sun: { direction: [-0.72, 0.44, 0.52], color: 0xffdfae, intensity: 2.45 },
      hemisphere: { sky: 0xc7d2dc, ground: 0x7b715c, intensity: 1.35 },
      clouds: { color: 0xe6e1d7, emissive: 0x9aa3ad, emissiveIntensity: 0.48, baseHeight: 1950 },
      airfieldStyle: 'worn',
    },
    spawn: { kind: 'air', x: -2900, z: 140, altitude: 1650 * FT, speed: 100 * MPH, heading: Math.PI / 2 },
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
