import { airDensity, thrustAvailable } from './powerplant';
import type { AircraftSpec } from './types';

/** Performance worked out straight from a spec (no flying needed). Speeds are true airspeeds in m/s. */
export interface PerformanceEstimate {
  /** 1 g stall speed. */
  stallSpeed: number;
  /** Level top speed at full throttle (no WEP). */
  topSpeed: number;
  /** Best steady climb rate. */
  climbRate: number;
  /** Never-exceed speed; Infinity when the airframe has no dive limit. */
  vne: number;
  /** kg/m²: the lower, the tighter it turns. */
  wingLoading: number;
}

const G = 9.81;

/**
 * Performance at an altitude (sea level by default). Uses the same thrust and drag as the
 * flight model; tests/historical.test.ts checks the two agree.
 * Cheap enough to call every frame (a few hundred arithmetic steps), so nothing is cached.
 */
export function estimatePerformance(spec: AircraftSpec, altitude = 0): PerformanceEstimate {
  const rho = airDensity(altitude);
  const qS = 0.5 * rho * spec.wingArea;
  const weight = spec.mass * G;
  const clMax = spec.clAlpha * spec.stallAlpha;
  const stallSpeed = qS * clMax > 0 ? Math.sqrt(weight / (qS * clMax)) : NaN;
  const vne = spec.overspeed && Number.isFinite(spec.overspeed.vne) ? spec.overspeed.vne : Infinity;
  const wingLoading = spec.wingArea > 0 ? spec.mass / spec.wingArea : Infinity;
  if (!Number.isFinite(stallSpeed) || !(spec.cd0 > 0)) return { stallSpeed, topSpeed: NaN, climbRate: NaN, vne, wingLoading };

  /** Thrust power minus drag power in level flight, per newton of weight: the climb rate at v. */
  const excess = (v: number): number => {
    const drag = qS * spec.cd0 * v * v + (spec.inducedDragK * weight * weight) / (qS * v * v);
    return ((thrustAvailable(spec, v, altitude) - drag) * v) / weight;
  };

  // Top speed: the fastest speed with no thrust to spare. Excess falls steadily past the best
  // climb speed, so walk up to find where it goes negative, then bisect.
  let lo = stallSpeed;
  let hi = stallSpeed;
  let climbRate = 0;
  for (let v = stallSpeed * 1.1; v < 400; v *= 1.04) {
    const e = excess(v);
    if (e > climbRate) climbRate = e;
    if (e > 0) lo = v;
    else if (lo > stallSpeed) {
      hi = v;
      break;
    }
  }
  for (let i = 0; i < 12 && hi > lo; i++) {
    const mid = (lo + hi) / 2;
    if (excess(mid) > 0) lo = mid;
    else hi = mid;
  }
  return { stallSpeed, topSpeed: lo, climbRate, vne, wingLoading };
}

/** Seconds to climb from sea level to an altitude at the best climb rate; Infinity above the ceiling. */
export function timeToAltitude(spec: AircraftSpec, altitude: number): number {
  const STEP = 100;
  let t = 0;
  for (let h = 0; h < altitude; h += STEP) {
    const rate = estimatePerformance(spec, h + STEP / 2).climbRate;
    if (rate < 0.1) return Infinity;
    t += Math.min(STEP, altitude - h) / rate;
  }
  return t;
}

/** Service ceiling: the altitude in metres where the best climb rate falls to 0.5 m/s. */
export function serviceCeiling(spec: AircraftSpec): number {
  let h = 0;
  while (h < 20000 && estimatePerformance(spec, h + 100).climbRate > 0.5) h += 100;
  return h;
}
