import { Vector3 } from 'three';
import type { GroundProvider } from '../flight/FlightModel';
import { Instructor } from '../flight/Instructor';
import { leadDirection } from './aiming';
import { type BombSystem, predictBombImpact } from './Bombs';
import type { Combatant, Team } from './Combatant';
import { EnemyPilot } from './EnemyPilot';
import type { GroundTargetSystem, GroundUnit } from './GroundTargets';

export type AttackerMode = 'approach' | 'strafe' | 'pullup' | 'defend';

const DEFEND_RANGE = 420;
const STRAFE_ENTER_DIST = 900;
const STRAFE_ENTER_DOT = 0.78;
const STRAFE_FIRE_DIST = 620;
const STRAFE_FIRE_DOT = 0.94;
const PULLUP_DIST = 210;
const PULLUP_MIN_AGL = 95;
const PULLUP_LOOKAHEAD_AGL = 60;
const PULLUP_EXIT_AGL = 220;
const PULLUP_EXIT_DIST = 280;
const APPROACH_MIN_AGL = 210;
const APPROACH_MAX_AGL = 260;
const ORBIT_MIN_AGL = 180;
const ORBIT_MAX_AGL = 280;

type TargetKind = 'unit' | 'depot' | 'artillery' | 'aa' | 'balloon';

interface Targetable {
  readonly team: Team;
  readonly position: Vector3;
  readonly destroyed: boolean;
}

interface ActiveTarget {
  kind: TargetKind;
  ref: Targetable;
  unit?: GroundUnit;
}

const _want = new Vector3();
const _toTarget = new Vector3();
const _lead = new Vector3();
const _fwd = new Vector3();
const _flat = new Vector3();
const _ahead = new Vector3();
const _targetVel = new Vector3();
const _impact = new Vector3();

/**
 * Ground-attack AI pilot for WW1 two-seaters in Frontline mode:
 *   - If an enemy aircraft closes inside 420 m, switches to `defend` and delegates to `EnemyPilot`
 *     (which weaves to present the rear gunner or breaks as appropriate).
 *   - Otherwise selects the nearest opposing living target in priority order:
 *     units -> depots -> artillery -> AA guns -> balloons.
 *   - Approaches at 210-260 m AGL, enters a shallow strafing/bombing dive inside 900 m once lined up,
 *     fires forward guns and drops bombs using `predictBombImpact`, and breaks into a pull-up below
 *     95 m AGL (or inside 210 m slant range) until back above 220 m AGL.
 *   - If no ground targets remain, climbs gently and circles safely at 180-280 m AGL.
 */
export class AttackerPilot {
  readonly instructor = new Instructor();
  readonly aim = new Vector3(0, 0, -1);
  mode: AttackerMode = 'approach';
  private readonly defender: EnemyPilot;
  private cruiseAgl: number;
  private readonly orbitAgl: number;
  private readonly orbitDir: -1 | 1;
  private readonly phase: number;
  private target: ActiveTarget | null = null;
  private time = 0;

  constructor(
    readonly self: Combatant,
    public skill = 0.5,
    private readonly rng: () => number = Math.random,
  ) {
    this.defender = new EnemyPilot(self, skill, rng);
    this.phase = rng() * 100;
    this.cruiseAgl = APPROACH_MIN_AGL + rng() * (APPROACH_MAX_AGL - APPROACH_MIN_AGL);
    this.orbitAgl = ORBIT_MIN_AGL + rng() * (ORBIT_MAX_AGL - ORBIT_MIN_AGL);
    this.orbitDir = rng() < 0.5 ? -1 : 1;
    self.fm.forward(this.aim);
  }

  update(
    dt: number,
    groundTargets: GroundTargetSystem,
    threat: Combatant | null,
    ground: GroundProvider,
    bombs: BombSystem,
  ): void {
    this.time += dt;
    const fm = this.self.fm;
    const c = this.self.aircraft.controls;
    const pos = fm.position;
    this.self.firing = false;

    // Self-defense: hand control to the fighter/two-seater defender when a threat is close.
    if (threat && threat.alive && threat.fm.position.distanceTo(pos) < DEFEND_RANGE) {
      this.mode = 'defend';
      this.defender.skill = this.skill;
      this.defender.update(dt, threat, ground);
      this.aim.copy(this.defender.aim);
      return;
    }

    if (this.mode === 'defend') {
      this.mode = 'approach';
      this.target = null;
    }

    fm.forward(_fwd);
    const groundY = ground.heightAt(pos.x, pos.z);
    const agl = pos.y - groundY;
    const terrainDanger = this.terrainTooClose(pos, fm.velocity, ground);

    // Validate current target or pick a new opposing target by priority tier.
    if (!this.isValidTarget(this.target)) {
      this.target = this.selectTarget(groundTargets);
      if (this.mode === 'strafe') this.mode = 'approach';
    }

    const active = this.target;
    let dist = Infinity;
    let horizDist = Infinity;
    let headingDot = 0;

    if (active) {
      _toTarget.copy(active.ref.position).sub(pos);
      dist = _toTarget.length();
      horizDist = Math.hypot(_toTarget.x, _toTarget.z);
      if (horizDist > 1) {
        const fx = _fwd.x;
        const fz = _fwd.z;
        const fLen = Math.hypot(fx, fz);
        if (fLen > 1e-4) headingDot = (fx * _toTarget.x + fz * _toTarget.z) / (fLen * horizDist);
      }
    }

    // Immediate terrain & close-pass safety break into pull-up.
    if (agl < PULLUP_MIN_AGL || terrainDanger || (active && this.mode !== 'pullup' && dist < PULLUP_DIST)) {
      this.mode = 'pullup';
    }

    // Mode transitions.
    if (this.mode === 'pullup') {
      const clearOfTarget = !active || dist >= PULLUP_EXIT_DIST;
      if (agl >= PULLUP_EXIT_AGL && !terrainDanger && clearOfTarget) {
        this.mode = 'approach';
        this.cruiseAgl = APPROACH_MIN_AGL + this.rng() * (APPROACH_MAX_AGL - APPROACH_MIN_AGL);
        this.target = this.selectTarget(groundTargets);
      }
    } else if (this.mode === 'approach') {
      if (active && horizDist < STRAFE_ENTER_DIST && headingDot > STRAFE_ENTER_DOT) {
        this.mode = 'strafe';
      }
    } else if (this.mode === 'strafe') {
      if (!active || horizDist > STRAFE_ENTER_DIST + 200 || (dist < 360 && headingDot < 0.2)) {
        this.mode = 'pullup';
      }
    }

    let throttle = 0.9;

    if (this.mode === 'pullup') {
      // Wings level climb along current ground track back up to safe maneuver altitude.
      _flat.set(fm.velocity.x, 0, fm.velocity.z);
      if (_flat.lengthSq() < 1) _flat.set(_fwd.x, 0, _fwd.z);
      if (_flat.lengthSq() < 1e-4) _flat.set(0, 0, -1);
      _flat.normalize();
      const climbPitch = agl < 110 || terrainDanger ? 0.38 : 0.28;
      _want.copy(_flat).multiplyScalar(Math.cos(climbPitch)).setY(Math.sin(climbPitch));
      throttle = 1.0;
    } else if (!active) {
      // No opposing ground targets remain: climb gently and circle safely above terrain.
      _flat.set(_fwd.x, 0, _fwd.z);
      if (_flat.lengthSq() < 1e-4) _flat.set(0, 0, -1);
      _flat.normalize();
      const turnRate = 0.55 * this.orbitDir;
      const rx = -_flat.z * turnRate;
      const rz = _flat.x * turnRate;
      _flat.set(_flat.x + rx, 0, _flat.z + rz).normalize();
      const altErr = groundY + this.orbitAgl - pos.y;
      const pitch = Math.max(-0.14, Math.min(0.24, altErr / 260));
      _want.copy(_flat).multiplyScalar(Math.cos(pitch)).setY(Math.sin(pitch));
      throttle = 0.9;
    } else if (this.mode === 'approach') {
      // Fly toward the target at cruise attack altitude (210-260 m AGL).
      _flat.set(_toTarget.x, 0, _toTarget.z);
      if (_flat.lengthSq() > 1) _flat.normalize();
      else _flat.set(_fwd.x, 0, _fwd.z).normalize();
      const targetGroundY = ground.heightAt(active.ref.position.x, active.ref.position.z);
      const cruiseY = Math.max(groundY, targetGroundY) + this.cruiseAgl;
      const altErr = cruiseY - pos.y;
      const pitch = Math.max(-0.2, Math.min(0.26, altErr / 320));
      _want.copy(_flat).multiplyScalar(Math.cos(pitch)).setY(Math.sin(pitch));
      throttle = 0.9;
    } else {
      // Shallow strafing dive aiming slightly ahead/onto the target.
      this.targetVelocity(active, _targetVel);
      if (this.self.guns && this.self.guns.ammo > 0) {
        leadDirection(pos, fm.velocity, active.ref.position, _targetVel, this.self.guns.spec.muzzleVelocity, _lead);
        _want.copy(_lead);
      } else {
        const speed = Math.max(25, fm.velocity.length());
        _lead
          .copy(active.ref.position)
          .addScaledVector(_targetVel, Math.min(2.5, dist / speed))
          .sub(pos)
          .normalize();
        _want.copy(_lead);
      }
      // Subtle skill-scaled hand wobble so AI attackers aren't robotic lasers.
      const wobble = 0.02 - 0.014 * this.skill;
      _want.x += Math.sin(this.time * 1.1 + this.phase) * wobble;
      _want.y += Math.sin(this.time * 1.5 + this.phase * 2) * wobble * 0.6;
      // Keep the dive shallow so the attacker can always pull clear.
      if (_want.y < -0.45) _want.y = -0.45;
      _want.normalize();
      throttle = 0.9;

      // Forward gun strafing check against the un-clamped lead direction (skip tanks unless carrying AP).
      const isTankTarget = active.kind === 'unit' && active.unit?.kind === 'tank';
      const canStrafeTarget = !isTankTarget || this.self.spec.ammoBelt === 'ap';
      if (canStrafeTarget && this.self.guns && this.self.guns.ammo > 0 && dist < STRAFE_FIRE_DIST) {
        const alignDot = _fwd.dot(_lead);
        if (alignDot > STRAFE_FIRE_DOT) {
          this.self.firing = true;
        }
      }

      // Bomb release check on surface targets using shared ballistic prediction.
      const bombSpec = this.self.spec.bombs;
      if (active.kind !== 'balloon' && bombSpec && this.self.bombsRemaining > 0) {
        const imp = predictBombImpact(pos, fm.velocity, ground, _impact);
        if (imp) {
          const impDist = Math.hypot(imp.x - active.ref.position.x, imp.z - active.ref.position.z);
          if (impDist <= bombSpec.blastRadius * 1.35 + 22) {
            this.self.dropBomb(bombs);
          }
        }
      }
    }

    const rate = 2.2 + 3.5 * this.skill;
    this.aim.lerp(_want, Math.min(1, rate * dt)).normalize();
    this.instructor.update(fm, this.aim, c, dt);
    c.throttle = fm.spinning ? 0 : throttle;
    c.wep = false;
    c.airbrake = false;
  }

  private canDamageUnit(u: GroundUnit): boolean {
    return u.kind !== 'tank' || this.self.bombsRemaining > 0 || this.self.spec.ammoBelt === 'ap';
  }

  private isValidTarget(t: ActiveTarget | null): t is ActiveTarget {
    if (t === null || t.ref.destroyed || t.ref.team === this.self.team) return false;
    if (t.kind === 'unit' && t.unit && !this.canDamageUnit(t.unit)) return false;
    return true;
  }

  private selectTarget(groundTargets: GroundTargetSystem): ActiveTarget | null {
    const pos = this.self.fm.position;
    const ownTeam = this.self.team;

    const unit = this.nearestOpposing(
      groundTargets.livingUnits.filter((u) => this.canDamageUnit(u)),
      ownTeam,
      pos,
    );
    if (unit) return { kind: 'unit', ref: unit, unit };

    const depot = this.nearestOpposing(groundTargets.livingDepots, ownTeam, pos);
    if (depot) return { kind: 'depot', ref: depot };

    const artillery = this.nearestOpposing(groundTargets.livingArtillery, ownTeam, pos);
    if (artillery) return { kind: 'artillery', ref: artillery };

    const aa = this.nearestOpposing(groundTargets.livingAAGuns, ownTeam, pos);
    if (aa) return { kind: 'aa', ref: aa };

    const balloon = this.nearestOpposing(groundTargets.livingBalloons, ownTeam, pos);
    if (balloon) return { kind: 'balloon', ref: balloon };

    return null;
  }

  private nearestOpposing<T extends Targetable>(list: T[], ownTeam: Team, pos: Vector3): T | null {
    let best: T | null = null;
    let bestDistSq = Infinity;
    for (const item of list) {
      if (item.destroyed || item.team === ownTeam) continue;
      const dSq = item.position.distanceToSquared(pos);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = item;
      }
    }
    return best;
  }

  private targetVelocity(active: ActiveTarget, out: Vector3): void {
    const u = active.unit;
    if (u && !u.engaged && u.speed > 0) {
      out.set(Math.sin(u.heading) * u.speed, 0, Math.cos(u.heading) * u.speed);
    } else {
      out.set(0, 0, 0);
    }
  }

  private terrainTooClose(pos: Vector3, vel: Vector3, ground: GroundProvider): boolean {
    for (const t of [1.8, 3.2]) {
      _ahead.copy(pos).addScaledVector(vel, t);
      if (_ahead.y - ground.heightAt(_ahead.x, _ahead.z) < PULLUP_LOOKAHEAD_AGL) return true;
    }
    return false;
  }
}
