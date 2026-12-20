import type { AircraftSpec } from '../types';
import { a6m2Zero } from './a6m2Zero';
import { aircoDH2 } from './aircoDH2';
import { albatrosDV } from './albatrosDV';
import { bf109E } from './bf109E';
import { bristolF2b } from './bristolF2b';
import { fokkerDr1 } from './fokkerDr1';
import { fokkerDVII } from './fokkerDVII';
import { fokkerDVIII } from './fokkerDVIII';
import { fokkerEIII } from './fokkerEIII';
import { gothaGV } from './gothaGV';
import { halberstadtCLII } from './halberstadtCLII';
import { handleyPageO400 } from './handleyPageO400';
import { junkersDI } from './junkersDI';
import { nieuport17 } from './nieuport17';
import { p40Warhawk } from './p40Warhawk';
import { rafFE2b } from './rafFE2b';
import { se5a } from './se5a';
import { sopwithCamel } from './sopwithCamel';
import { sopwithDolphin } from './sopwithDolphin';
import { sopwithTriplane } from './sopwithTriplane';
import { spadXIII } from './spadXIII';
import { spitfireMkIa } from './spitfireMkIa';

/**
 * All flyable aircraft, in start-screen order. Add new specs here.
 * (prototypeFighter.ts is kept out of this list: it's the test aircraft for WEP, airbrakes etc.)
 */
export const AIRCRAFT: readonly AircraftSpec[] = [
  sopwithCamel, spadXIII, fokkerDr1, fokkerDVII, se5a, albatrosDV, nieuport17,
  fokkerEIII, sopwithTriplane, fokkerDVIII, junkersDI, sopwithDolphin,
  aircoDH2, rafFE2b, bristolF2b, halberstadtCLII,
  gothaGV, handleyPageO400,
  a6m2Zero, spitfireMkIa, bf109E, p40Warhawk,
];

/** What you fly, and what you fight, until you pick something else. */
export const DEFAULT_AIRCRAFT = sopwithCamel;
export const DEFAULT_ENEMY = spadXIII;

/** Planes made in the Model Lab and saved in this browser, added at start-up (see src/lab/customPlanes.ts). */
const custom: AircraftSpec[] = [];

export function registerCustomAircraft(spec: AircraftSpec): void {
  const i = custom.findIndex((a) => a.id === spec.id);
  if (i >= 0) custom[i] = spec;
  else custom.push(spec);
}

/** Built-in planes, then the Model Lab ones. */
export function allAircraft(): readonly AircraftSpec[] {
  return [...AIRCRAFT, ...custom];
}

export function isCustomAircraft(spec: AircraftSpec): boolean {
  return custom.includes(spec);
}

export function findAircraft(id: string | null | undefined): AircraftSpec | undefined {
  return allAircraft().find((a) => a.id === id);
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
