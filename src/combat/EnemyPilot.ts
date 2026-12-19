import { Vector3 } from 'three';
import type { GroundProvider } from '../flight/FlightModel';
import { Instructor } from '../flight/Instructor';
import { leadDirection } from './aiming';
import type { Combatant } from './Combatant';

/** Look this far ahead (s) for the ground. */
const GROUND_LOOKAHEAD = 5;
/** Keep at least this high (m) above the ground. */
const MIN_HEIGHT = 120;
/** Open fire inside this range (m). */
const FIRE_RANGE = 450;

const _toTarget = new Vector3();
const _lead = new Vector3();
const _want = new Vector3();
const _fwd = new Vector3();
const _right = new Vector3();
const _ahead = new Vector3();
const _flat = new Vector3();

/**
 * The enemy's brain. It decides where to point the nose and when to shoot, then
 * hands the aim to the same instructor the player uses, so it flies by the same rules.
 *
 *   - Too low, or about to hit the ground: climb away.
 *   - Someone on its tail and aiming at it: break hard to one side, and keep switching.
 *   - Otherwise: chase, aiming ahead of the target, and fire short bursts when lined up.
 *
 * `skill` (0..1) sets how quickly it reacts, how steady its aim is and how keen it is to shoot.
 */
export class EnemyPilot {
  readonly instructor = new Instructor();
  /** Where it wants the nose (unit vector). Smoothed: this is its reaction time. */
  readonly aim = new Vector3(0, 0, -1);
  mode: 'climb' | 'attack' | 'evade' = 'attack';
  private breakSide = 1;
  private breakTimer = 0;
  private burstTimer = 0;
  private pauseTimer = 0;
  private time = 0;
  private readonly phase: number;

  constructor(
    readonly self: Combatant,
    readonly skill = 0.5,
    private readonly rng: () => number = Math.random,
  ) {
    this.phase = rng() * 100;
    self.fm.forward(this.aim);
  }

  /** Skill after wounds: a wounded pilot reacts slower, aims worse and fires wilder. */
  get effectiveSkill(): number {
    return this.skill * (1 - 0.7 * this.self.damage.pilotWound);
  }

  update(dt: number, target: Combatant | null, ground: GroundProvider | null): void {
    this.time += dt;
    const skill = this.effectiveSkill;
    const fm = this.self.fm;
    const c = this.self.aircraft.controls;
    const pos = fm.position;
    fm.forward(_fwd);
    this.self.firing = false;

    let mode: EnemyPilot['mode'] = 'attack';
    if (ground && this.tooLow(ground)) mode = 'climb';
    else if (!target || !target.alive) mode = 'climb';
    else if (this.threatened(target)) mode = 'evade';
    this.mode = mode;

    if (mode === 'climb') {
      // Wings level, nose up 20° along the current track.
      _flat.set(fm.velocity.x, 0, fm.velocity.z);
      if (_flat.lengthSq() < 1) _flat.set(_fwd.x, 0, _fwd.z);
      _flat.normalize();
      const climb = !target || !target.alive ? 0.12 : 0.35;
      _want.copy(_flat).multiplyScalar(Math.cos(climb)).setY(Math.sin(climb));
    } else if (mode === 'evade') {
      this.breakTimer -= dt;
      if (this.breakTimer <= 0) {
        this.breakSide = this.rng() < 0.5 ? -1 : 1;
        this.breakTimer = 1.8 + this.rng() * 2;
      }
      // Hard turn: aim well off to one side and slightly down to keep speed.
      fm.right(_right);
      _flat.set(_right.x, 0, _right.z).normalize().multiplyScalar(this.breakSide);
      _want.copy(_flat).multiplyScalar(0.9).addScaledVector(_fwd, 0.4);
      _want.y = -0.08;
      _want.normalize();
    } else {
      const t = target!;
      const mv = this.self.guns?.spec.muzzleVelocity ?? 750;
      leadDirection(pos, fm.velocity, t.fm.position, t.fm.velocity, mv, _lead);
      _want.copy(_lead);
      // An imperfect hand: a slow wander, bigger for worse pilots.
      const wobble = 0.035 - 0.025 * skill;
      _want.x += Math.sin(this.time * 0.9 + this.phase) * wobble;
      _want.y += Math.sin(this.time * 1.3 + this.phase * 2) * wobble * 0.7;
      _want.normalize();
      // Don't ram: close and closing fast, pull up and over.
      _toTarget.copy(t.fm.position).sub(pos);
      const dist = _toTarget.length();
      const closing = -_toTarget.dot(_ahead.copy(t.fm.velocity).sub(fm.velocity)) / Math.max(dist, 1);
      if (dist < 70 && closing > 15) _want.set(_fwd.x, 0.6, _fwd.z).normalize();
      this.shoot(dt, dist, _fwd.angleTo(_lead), t);
    }

    // Near the dive limit, like a real pilot: stop steepening the dive and throttle back,
    // instead of chasing a target down until the wings come off.
    const nearVne = this.nearDiveLimit();
    if (nearVne && _want.y < 0.05) {
      _want.y = 0.05;
      _want.normalize();
    }

    // Reaction time: the aim follows what it wants at a limited rate.
    const rate = 2 + 4 * skill;
    this.aim.lerp(_want, Math.min(1, rate * dt)).normalize();

    this.instructor.update(fm, this.aim, c, dt);
    // Chop the throttle to get out of a spin, or to hold the speed down in a dive.
    c.throttle = fm.spinning || nearVne ? 0 : 1;
    c.wep = false;
    c.airbrake = false;
  }

  /** Fly close escort alongside a friendly bomber when no enemy is threatening it. */
  escort(dt: number, protectee: Combatant, ground: GroundProvider | null, slotSide: -1 | 1 = 1): void {
    this.time += dt;
    const fm = this.self.fm;
    const c = this.self.aircraft.controls;
    this.self.firing = false;

    if (ground && this.tooLow(ground)) {
      this.mode = 'climb';
      fm.forward(_fwd);
      _flat.set(_fwd.x, 0, _fwd.z).normalize();
      _want.copy(_flat).multiplyScalar(Math.cos(0.32)).setY(Math.sin(0.32));
    } else {
      this.mode = 'attack';
      // Aim for a wingman station on the left (-1) or right (+1) flank, slightly ahead and above the bomber.
      protectee.fm.forward(_fwd);
      protectee.fm.right(_right);
      _ahead
        .copy(protectee.fm.position)
        .addScaledVector(_right, 115 * slotSide)
        .addScaledVector(_fwd, 50);
      _ahead.y = protectee.fm.position.y + 60;

      _toTarget.copy(_ahead).sub(fm.position);
      const dist = _toTarget.length();
      if (dist > 180) {
        _want.copy(_toTarget).normalize();
      } else {
        // Blend smoothly onto the bomber's heading when in formation.
        _want.copy(_fwd).addScaledVector(_toTarget.normalize(), 0.35).normalize();
      }
      // Throttle back when close so a fast fighter doesn't overshoot a slow bomber.
      c.throttle = fm.spinning ? 0 : dist < 240 ? 0.62 : dist < 450 ? 0.8 : 1;
    }

    const rate = 2 + 4 * this.effectiveSkill;
    this.aim.lerp(_want, Math.min(1, rate * dt)).normalize();
    this.instructor.update(fm, this.aim, c, dt);
    if (this.mode === 'climb') c.throttle = fm.spinning ? 0 : 1;
    c.wep = false;
    c.airbrake = false;
  }

  private shoot(dt: number, dist: number, offAngle: number, target: Combatant): void {
    if (dist > FIRE_RANGE || !this.self.guns || this.self.guns.ammo <= 0) {
      this.burstTimer = 0;
      return;
    }
    // Fire when the target sits inside the cone it covers at this range, plus some slack.
    const targetAngle = Math.atan2(target.radius * 0.8, dist);
    const slack = 0.01 + (1 - this.effectiveSkill) * 0.02;
    const lined = offAngle < targetAngle + slack;
    if (this.pauseTimer > 0) {
      this.pauseTimer -= dt;
      return;
    }
    if (this.burstTimer > 0) {
      this.burstTimer -= dt;
      this.self.firing = true;
      if (this.burstTimer <= 0) this.pauseTimer = 0.4 + this.rng() * 0.9;
      return;
    }
    if (lined) {
      this.burstTimer = 0.5 + this.rng() * 1.0;
      this.self.firing = true;
    }
  }

  /** Close to the never-exceed speed (inside the buffet warning, with a little margin). */
  private nearDiveLimit(): boolean {
    const o = this.self.aircraft.spec.overspeed;
    return !!o && this.self.fm.overspeedRatio > o.warnAt - 0.07;
  }

  /** On someone's gun line: behind us, close, and pointing at us. */
  private threatened(target: Combatant): boolean {
    const fm = this.self.fm;
    _toTarget.copy(target.fm.position).sub(fm.position);
    const dist = _toTarget.length();
    if (dist > 550) return false;
    const behind = -_toTarget.dot(fm.forward(_fwd)) / dist; // 1 = dead astern
    const theirNose = target.fm.forward(_ahead).dot(_toTarget) / -dist; // 1 = pointing at us
    // Keep evading for a moment once started, so it doesn't flip-flop.
    const keep = this.mode === 'evade' ? 0.15 : 0;
    return behind > 0.55 - keep && theirNose > 0.93 - keep;
  }

  private tooLow(ground: GroundProvider): boolean {
    const fm = this.self.fm;
    const p = fm.position;
    if (p.y - ground.heightAt(p.x, p.z) < MIN_HEIGHT) return true;
    for (const k of [0.4, 0.7, 1]) {
      _ahead.copy(p).addScaledVector(fm.velocity, GROUND_LOOKAHEAD * k);
      if (_ahead.y - ground.heightAt(_ahead.x, _ahead.z) < MIN_HEIGHT * 0.5) return true;
    }
    return false;
  }
}
