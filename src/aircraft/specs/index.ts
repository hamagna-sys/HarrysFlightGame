import type { AircraftSpec } from '../types';
import { prototypeFighter } from './prototypeFighter';

/** All flyable aircraft. Add new specs here. */
export const AIRCRAFT: readonly AircraftSpec[] = [prototypeFighter];

export const DEFAULT_AIRCRAFT = prototypeFighter;
