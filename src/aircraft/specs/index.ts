import type { AircraftSpec } from '../types';
import { fokkerDr1 } from './fokkerDr1';
import { sopwithCamel } from './sopwithCamel';
import { spadXIII } from './spadXIII';

/**
 * All flyable aircraft, in start-screen order. Add new specs here.
 * (prototypeFighter.ts is kept out of this list: it's the test aircraft for WEP, airbrakes etc.)
 */
export const AIRCRAFT: readonly AircraftSpec[] = [sopwithCamel, spadXIII, fokkerDr1];

/** What you fly, and what you fight, until you pick something else. */
export const DEFAULT_AIRCRAFT = sopwithCamel;
export const DEFAULT_ENEMY = spadXIII;

export function findAircraft(id: string | null | undefined): AircraftSpec | undefined {
  return AIRCRAFT.find((a) => a.id === id);
}

const STORAGE = { player: 'hfg.plane', enemy: 'hfg.enemy' } as const;
const PARAM = { player: 'plane', enemy: 'enemy' } as const;
export type PlaneRole = keyof typeof STORAGE;

/** `?plane=` / `?enemy=` in the URL win, then the saved choice, then the default. */
export function choosePlane(role: PlaneRole, params: URLSearchParams): AircraftSpec {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE[role]);
  } catch {
    // Storage unavailable.
  }
  return findAircraft(params.get(PARAM[role])) ?? findAircraft(saved) ?? (role === 'player' ? DEFAULT_AIRCRAFT : DEFAULT_ENEMY);
}

export function savePlane(role: PlaneRole, id: string): void {
  try {
    localStorage.setItem(STORAGE[role], id);
  } catch {
    // Storage unavailable: the choice just won't persist.
  }
}

/** The URL parameter that overrides a role's saved choice (cleared when the player picks). */
export function planeParam(role: PlaneRole): string {
  return PARAM[role];
}
