import { Vector3 } from 'three';
import type { GroundProvider } from '../flight/FlightModel';
import { Instructor } from '../flight/Instructor';
import { type BombSystem, predictBombImpact } from './Bombs';
import type { Combatant } from './Combatant';

const CRUISE_AGL = 460;
const RETURN_REARM_DIST = 650;

const _want = new Vector3();
const _toGoal = new Vector3();
const _impact = new Vector3();

/**
 * AI pilot for heavy bombers in Base Assault:
 *   - Flies steady, level bombing runs at ~460 m AGL toward the opposing base.
 *   - Uses `predictBombImpact` to release salvos when the predicted impact falls on the target base.
 *   - Once out of bombs, flies back to its home base to rearm and begin another raid.
 *   - Relies on its defensive gunners (GunnerBattery) to fend off intercepting fighters.
 */
export class BomberPilot {
  readonly instructor = new Instructor();
  readonly aim = new Vector3(0, 0, -1);
  phase: 'inbound' | 'returning' = 'inbound';

  constructor(
    readonly self: Combatant,
    private readonly homePos: Vector3,
    private readonly targetPos: Vector3,
  ) {
    self.fm.forward(this.aim);
  }

  update(dt: number, ground: GroundProvider, bombs: BombSystem): void {
    const fm = this.self.fm;
    const c = this.self.aircraft.controls;
    this.self.firing = false;

    if (this.self.bombsRemaining <= 0) {
      this.phase = 'returning';
    }

    const goal = this.phase === 'inbound' ? this.targetPos : this.homePos;
    const dx = goal.x - fm.position.x;
    const dz = goal.z - fm.position.z;
    const horizDist = Math.hypot(dx, dz);

    // Rearm when returning bomber reaches home airspace.
    if (this.phase === 'returning' && horizDist < RETURN_REARM_DIST && this.self.spec.bombs) {
      this.self.bombsRemaining = this.self.spec.bombs.count;
      this.self.fm.droppedMass = 0;
      this.phase = 'inbound';
    }

    // Target altitude above terrain at current position (keeps bomber clear of hills).
    const groundY = ground.heightAt(fm.position.x, fm.position.z);
    const targetAlt = groundY + CRUISE_AGL;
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

    // Bomb release check on inbound run when aligned with the opposing base.
    const bombSpec = this.self.spec.bombs;
    if (this.phase === 'inbound' && bombSpec && this.self.bombsRemaining > 0 && horizDist < 1200) {
      const imp = predictBombImpact(fm.position, fm.velocity, ground, _impact);
      if (imp) {
        const distToTarget = Math.hypot(imp.x - this.targetPos.x, imp.z - this.targetPos.z);
        if (distToTarget <= bombSpec.blastRadius * 1.4 + 28) {
          this.self.dropBomb(bombs);
        }
      }
    }
  }
}
