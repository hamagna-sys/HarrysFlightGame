import type { AircraftSpec } from './types';

/** Sea-level performance estimated straight from a spec (no flying needed). Speeds in m/s. */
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

const RHO = 1.225;
const G = 9.81;
/** Cheap enough to call every frame (a few dozen arithmetic steps), so nothing is cached. */
export function estimatePerformance(spec: AircraftSpec): PerformanceEstimate {
  const clMax = spec.clAlpha * spec.stallAlpha;
  const denom = RHO * spec.wingArea * clMax;
  const stallSpeed = denom > 0 ? Math.sqrt((2 * spec.mass * G) / denom) : NaN;

  // Top speed: solve P*eta/v = 0.5*rho*S*cd0*v^2 + k*(m*g)^2/(0.5*rho*S*v^2).
  const pAvail = spec.enginePower * spec.propEfficiency;
  let v = spec.wingArea > 0 && spec.cd0 > 0 ? Math.cbrt((2 * pAvail) / (RHO * spec.wingArea * spec.cd0)) : NaN;
  if (Number.isFinite(v) && v > 5) {
    const qS = 0.5 * RHO * spec.wingArea;
    const w2 = (spec.mass * G) ** 2;
    for (let i = 0; i < 6; i++) {
      const drag = qS * spec.cd0 * v * v + (spec.inducedDragK * w2) / (qS * v * v);
      const thrust = pAvail / v;
      v = Math.max(10, v * Math.cbrt(thrust / Math.max(1, drag)));
    }
  }
  const topSpeed = v;

  // Climb: best excess specific power across v in [1.15*vStall, 0.85*vTop], capped by static thrust.
  let climbRate = NaN;
  if (Number.isFinite(stallSpeed) && stallSpeed > 5 && Number.isFinite(v) && spec.mass > 0 && spec.wingArea > 0) {
    const qS = 0.5 * RHO * spec.wingArea;
    const w2 = (spec.mass * G) ** 2;
    const vMin = stallSpeed * 1.15;
    const vMax = Math.max(vMin + 5, v * 0.85);
    let best = 0.5;
    for (let i = 0; i <= 16; i++) {
      const vc = vMin + ((vMax - vMin) * i) / 16;
      const dragC = qS * spec.cd0 * vc * vc + (spec.inducedDragK * w2) / (qS * vc * vc);
      const pClimb = Math.min(pAvail, spec.staticThrust * vc);
      best = Math.max(best, (pClimb - dragC * vc) / (spec.mass * G));
    }
    climbRate = best;
  }

  const vne = spec.overspeed && Number.isFinite(spec.overspeed.vne) ? spec.overspeed.vne : Infinity;
  return { stallSpeed, topSpeed, climbRate, vne, wingLoading: spec.wingArea > 0 ? spec.mass / spec.wingArea : Infinity };
}
