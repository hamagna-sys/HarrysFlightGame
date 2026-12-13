import { Vector3 } from 'three';
import { GRAVITY } from '../flight/FlightModel';

/**
 * Where to point the guns to hit a target flying in a straight line.
 * Rounds inherit the shooter's velocity and drop under gravity, so the answer
 * depends on both aircraft. Writes the unit direction into `out` and returns
 * the time of flight (s).
 */
export function leadDirection(
  shooterPos: Vector3,
  shooterVel: Vector3,
  targetPos: Vector3,
  targetVel: Vector3,
  muzzleVelocity: number,
  out: Vector3,
): number {
  let t = shooterPos.distanceTo(targetPos) / muzzleVelocity;
  for (let i = 0; i < 3; i++) {
    out
      .copy(targetPos)
      .sub(shooterPos)
      .addScaledVector(targetVel, t)
      .addScaledVector(shooterVel, -t);
    out.y += 0.5 * GRAVITY * t * t;
    t = out.length() / muzzleVelocity;
  }
  out.normalize();
  return t;
}
