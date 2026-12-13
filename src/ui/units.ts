/** Display units. The simulation is always SI; these only change what the HUD shows. */
export type UnitSystem = 'imperial' | 'metric';

export interface UnitSet {
  speedLabel: string;
  /** Multiply km/h by this. */
  speedFromKmh: number;
  altLabel: string;
  /** Multiply metres by this. */
  altFromMetres: number;
  /** Minimap scale-bar choices: [length in metres, label], small to large. */
  scaleBars: [number, string][];
}

const MILE = 1609.344;

export const UNIT_SETS: Record<UnitSystem, UnitSet> = {
  imperial: {
    speedLabel: 'mph',
    speedFromKmh: 1 / 1.609344,
    altLabel: 'ft',
    altFromMetres: 3.28084,
    scaleBars: [[0.5 * MILE, '½ mi'], [MILE, '1 mi'], [3 * MILE, '3 mi']],
  },
  metric: {
    speedLabel: 'km/h',
    speedFromKmh: 1,
    altLabel: 'm',
    altFromMetres: 1,
    scaleBars: [[1000, '1 km'], [2000, '2 km'], [5000, '5 km']],
  },
};

const STORAGE_KEY = 'hfg.units';

/** The player's saved choice (imperial unless they switched). */
export function loadUnitSystem(): UnitSystem {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'metric' ? 'metric' : 'imperial';
  } catch {
    return 'imperial';
  }
}

export function saveUnitSystem(u: UnitSystem): void {
  try {
    localStorage.setItem(STORAGE_KEY, u);
  } catch {
    // Storage unavailable (private mode etc.): the choice just won't persist.
  }
}
