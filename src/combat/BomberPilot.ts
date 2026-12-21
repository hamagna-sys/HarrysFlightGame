import { Vector3 } from 'three';
import type { GroundProvider } from '../flight/FlightModel';
import { Instructor } from '../flight/Instructor';
import { type BombSystem, predictBombImpact } from './Bombs';
import type { Combatant } from './Combatant';

const DEFAULT_CRUISE_AGL = 460;
const RETURN_REARM_DIST = 650;
const WAYPOINT_REACH = 460;

const _want = new Vector3();
const _toGoal = new Vector3();
const _impact = new Vector3();

export interface BomberRouteOptions {
  /** Lateral corridor offset (m) to the right of the home -> target line (keeps opposing streams apart). */
  flankOffset?: number;
  /** Per-bomber lateral offset (m) inside the formation so wingmen hold distinct tracks. */
  formationLateral?: number;
  /** Target cruise altitude above ground level (m). */
  cruiseAgl?: number;
}

export type BomberPhase = 'ingress' | 'attack' | 'egress' | 'returning';

/**
 * AI pilot for heavy bombers in Base Assault:
 *   - Flies out along its side's right-hand flanking corridor so Allied and Enemy bomber streams
 *     stay laterally and vertically separated instead of meeting head-on mid-map.
 *   - Turns onto a level final bombing run toward the opposing base and uses `predictBombImpact`
 *     to release salvos when the predicted impact falls on the target base.
 *   - Egresses back along its own outer flank to a flank rally point near home base to rearm.
 *   - Relies on its defensive gunners (GunnerBattery) and escorts to fend off intercepting fighters.
 */
export class BomberPilot {
  readonly instructor = new Instructor();
  readonly aim = new Vector3(0, 0, -1);
  phase: BomberPhase = 'ingress';
  readonly cruiseAgl: number;
  readonly ingressPoint: Vector3;
  readonly egressPoint: Vector3;
  readonly rearmPoint: Vector3;
  private readonly routeDirX: number;
  private readonly routeDirZ: number;
  private readonly routeDist: number;
  private targetPos: Vector3;
  private droppedOnRun = 0;

  constructor(
    readonly self: Combatant,
    private readonly homePos: Vector3,
    targetPos: Vector3,
    options: BomberRouteOptions = {},
  ) {
    self.fm.forward(this.aim);
    this.targetPos = targetPos.clone();
    this.cruiseAgl = options.cruiseAgl ?? DEFAULT_CRUISE_AGL;

    const dx = this.targetPos.x - homePos.x;
    const dz = this.targetPos.z - homePos.z;
    this.routeDist = Math.max(1, Math.hypot(dx, dz));
    this.routeDirX = dx / this.routeDist;
    this.routeDirZ = dz / this.routeDist;
    // Right-hand perpendicular to home -> target in the XZ plane (opposite world sides for opposing teams).
    const rightX = -this.routeDirZ;
    const rightZ = this.routeDirX;

    const flank = options.flankOffset ?? Math.min(1000, this.routeDist * 0.22);
    const formLat = options.formationLateral ?? 0;

    this.ingressPoint = new Vector3(
      homePos.x + this.routeDirX * (this.routeDist * 0.52) + rightX * (flank + formLat),
      homePos.y,
      homePos.z + this.routeDirZ * (this.routeDist * 0.52) + rightZ * (flank + formLat),
    );
    this.egressPoint = new Vector3(
      homePos.x + this.routeDirX * (this.routeDist * 0.45) + rightX * (flank * 1.15 + formLat),
      homePos.y,
      homePos.z + this.routeDirZ * (this.routeDist * 0.45) + rightZ * (flank * 1.15 + formLat),
    );
    const rearmFlank = Math.min(450, flank * 0.45);
    this.rearmPoint = new Vector3(
      homePos.x + rightX * (rearmFlank + formLat * 0.5),
      homePos.y,
      homePos.z + rightZ * (rearmFlank + formLat * 0.5),
    );
  }

  /** Redirect this bomber's attack run toward a different living rear base. */
  setTarget(pos: Vector3): void {
    this.targetPos.copy(pos);
  }

  /** Current target base position. */
  get currentTarget(): Vector3 {
    return this.targetPos;
  }

  private forwardProgress(pos: Vector3): number {
    return (pos.x - this.homePos.x) * this.routeDirX + (pos.z - this.homePos.z) * this.routeDirZ;
  }

  update(dt: number, ground: GroundProvider, bombs: BombSystem): void {
    const fm = this.self.fm;
    const c = this.self.aircraft.controls;
    this.self.firing = false;

    const progress = this.forwardProgress(fm.position);

    if (this.phase === 'ingress') {
      const distIn = Math.hypot(this.ingressPoint.x - fm.position.x, this.ingressPoint.z - fm.position.z);
      if (distIn < WAYPOINT_REACH || progress >= this.routeDist * 0.56) {
        this.phase = 'attack';
      }
    } else if (this.phase === 'attack') {
      if (this.self.bombsRemaining <= 0 || (this.droppedOnRun > 0 && progress > this.routeDist + 320)) {
        this.phase = 'egress';
      }
    } else if (this.phase === 'egress') {
      const distOut = Math.hypot(this.egressPoint.x - fm.position.x, this.egressPoint.z - fm.position.z);
      if (distOut < WAYPOINT_REACH || progress <= this.routeDist * 0.42) {
        this.phase = 'returning';
      }
    }

    const goal =
      this.phase === 'ingress'
        ? this.ingressPoint
        : this.phase === 'attack'
          ? this.targetPos
          : this.phase === 'egress'
            ? this.egressPoint
            : this.rearmPoint;
    const dx = goal.x - fm.position.x;
    const dz = goal.z - fm.position.z;
    const horizDist = Math.hypot(dx, dz);

    // Rearm when returning bomber reaches home flank airspace.
    if (this.phase === 'returning' && horizDist < RETURN_REARM_DIST && this.self.spec.bombs) {
      this.self.bombsRemaining = this.self.spec.bombs.count;
      this.self.fm.droppedMass = 0;
      this.droppedOnRun = 0;
      this.phase = 'ingress';
    }

    // Target altitude above terrain at current position (keeps bomber clear of hills).
    const groundY = ground.heightAt(fm.position.x, fm.position.z);
    const targetAlt = groundY + this.cruiseAgl;
    const altErr = targetAlt - fm.position.y;
    const climbPitch = Math.max(-0.18, Math.min(0.24, altErr / 450));

    _toGoal.set(dx, 0, dz);
    if (_toGoal.lengthSq() > 1) _toGoal.normalize();
    else fm.forward(_toGoal).setY(0).normalize();

    _want.set(_toGoal.x * Math.cos(climbPitch), Math.sin(climbPitch), _toGoal.z * Math.cos(climbPitch)).normalize();
    this.aim.lerp(_want, Math.min(1, 2.2 * dt)).normalize();

    this.instructor.update(fm, this.aim, c, dt);
    c.throttle = fm.spinning ? 0 : 0.92;
    c.wep = false;
    c.airbrake = false;

    // Bomb release check on attack run when aligned with the opposing base.
    const bombSpec = this.self.spec.bombs;
    if (this.phase === 'attack' && bombSpec && this.self.bombsRemaining > 0 && horizDist < 1200) {
      const imp = predictBombImpact(fm.position, fm.velocity, ground, _impact);
      if (imp) {
        const distToTarget = Math.hypot(imp.x - this.targetPos.x, imp.z - this.targetPos.z);
        if (distToTarget <= bombSpec.blastRadius * 1.4 + 28) {
          if (this.self.dropBomb(bombs)) {
            this.droppedOnRun++;
          }
        }
      }
    }
  }
}
