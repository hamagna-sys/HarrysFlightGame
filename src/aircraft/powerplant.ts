import type { AircraftSpec } from './types';

export const SEA_LEVEL_DENSITY = 1.225;

export function airDensity(altitude: number): number {
  return SEA_LEVEL_DENSITY * Math.exp(-Math.max(0, altitude) / 8500);
}

/**
 * Share of sea-level engine power left at an altitude. An unsupercharged engine loses power
 * a little faster than the air thins. A supercharged one (spec.criticalAltitude) holds full
 * power up to its critical altitude and fades the same way above it.
 */
export function powerLapse(spec: AircraftSpec, altitude: number): number {
  const critical = spec.criticalAltitude ?? 0;
  if (altitude <= critical) return 1;
  const sigma = airDensity(altitude) / airDensity(critical);
  return Math.max(0, 1.132 * sigma - 0.132);
}

/**
 * Full-throttle propeller thrust in newtons at a true airspeed and altitude. `boost` is the
 * power multiplier (1, or more on war emergency power).
 *
 * Constant-speed propellers (WW2+) hold peak efficiency across the speed range, capped only by
 * static grip at low speed: `min(grip, power * propEfficiency / speed)`.
 * Fixed-pitch propellers (WW1) roll off smoothly from `grip` at rest toward `power * propEfficiency / speed`
 * via `(grip^-4 + tp^-4)^(-1/4)`, modelling how fixed wooden blades load down the engine at climb
 * speeds while delivering strong static thrust off the ground and full power near top speed.
 */
export function thrustAvailable(spec: AircraftSpec, speed: number, altitude: number, boost = 1): number {
  const lapse = powerLapse(spec, altitude);
  const power = spec.enginePower * boost * lapse;
  // Static thrust goes with (power² × density)^(1/3).
  const grip = spec.staticThrust * Math.cbrt(boost * boost * lapse * lapse * (airDensity(altitude) / SEA_LEVEL_DENSITY));
  if (grip <= 0 || power <= 0) return 0;
  const tp = (power * spec.propEfficiency) / Math.max(speed, 0.5);
  const fixedPitch = spec.propeller?.fixedPitch ?? (spec.era ?? 'WW1') === 'WW1';
  if (!fixedPitch) return Math.min(grip, tp);
  const r = grip / tp;
  const r2 = r * r;
  return grip / Math.pow(1 + r2 * r2, 0.25);
}

/**
 * Drag coefficient of the clean airframe at a lift coefficient: profile drag, induced drag, and
 * the extra drag of a wing worked close to its stall (spec.highLiftDrag), which grows with the
 * fourth power of lift so it costs nothing in a climb and a lot in a hard turn.
 */
export function dragPolar(spec: AircraftSpec, cl: number): number {
  const cl2 = cl * cl;
  const clMax = spec.clAlpha * spec.stallAlpha;
  const near = clMax > 0 ? cl2 / (clMax * clMax) : 0;
  return spec.cd0 + spec.inducedDragK * cl2 + (spec.highLiftDrag ?? 0) * near * near;
}
