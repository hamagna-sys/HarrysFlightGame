import type { AircraftSpec } from '../types';
import { sopwithCamel } from './sopwithCamel';

/**
 * All flyable aircraft. Add new specs here.
 * (prototypeFighter.ts is kept out of this list: it's the test aircraft for WEP, airbrakes etc.)
 */
export const AIRCRAFT: readonly AircraftSpec[] = [sopwithCamel];

export const DEFAULT_AIRCRAFT = sopwithCamel;
