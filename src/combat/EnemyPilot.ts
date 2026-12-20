import { Vector3 } from 'three';
import { estimatePerformance } from '../aircraft/performance';
import type { AircraftSpec } from '../aircraft/types';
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
const _away = new Vector3();

/**
 * How this plane stacks up against its target. Stall speed stands in for turning (it folds in
 * wing loading and how much lift the wing can make); the rest come from the performance estimate.
 */
export interface Matchup {
  /** Turns about as well as the target, or better: happy to turn-fight. */
  turnsWell: boolean;
  /** Clearly better climb. */
  climbsBetter: boolean;
  /** Own climb rate over the target's. */
  climbRatio: number;
  /** Clearly faster in level flight. */
  faster: boolean;
  /** Can dive faster before the wings are at risk, and is no slower. */
  divesBetter: boolean;
  /** Has the power to fight in the vertical: climbs at well over a third of its stall speed. */
  verticalPower: boolean;
  /** Turns worse but has speed or climb to use instead: fight with energy, not by turning. */
  energyFighter: boolean;
  /** Enough level speed in hand to run away from the other plane. */
  outruns: boolean;
  /** Enough dive speed in hand to dive away from it, given the height. */
  outdives: boolean;
  /** Metres of separation needed to turn round and face the other plane before it arrives. */
  turnRoom: number;
}

/** How the two planes compare at an altitude: engines fade differently with height, so it can change. */
export function matchup(own: AircraftSpec, their: AircraftSpec, altitude = 0): Matchup {
  const a = estimatePerformance(own, altitude);
  const b = estimatePerformance(their, altitude);
  const turnsWell = !(a.stallSpeed > b.stallSpeed * 1.05);
  const climbsBetter = a.climbRate > b.climbRate * 1.08;
  const faster = a.topSpeed > b.topSpeed * 1.02;
  const divesBetter = a.vne > b.vne * 1.02 && a.topSpeed > b.topSpeed * 0.97;
  const outruns = a.topSpeed > b.topSpeed * 1.04;
  const outdives = a.vne > b.vne * 1.03 && a.topSpeed > b.topSpeed * 0.97;
  const turnRoom = (Math.PI / Math.max(a.turnRate, 0.05)) * b.topSpeed * 1.3;
  return { outruns, outdives, turnRoom, turnsWell, climbsBetter, climbRatio: a.climbRate / Math.max(b.climbRate, 0.1), faster, verticalPower: a.climbRate > 0.37 * a.stallSpeed, divesBetter, energyFighter: !turnsWell && (climbsBetter || faster || divesBetter) };
}

/** An energy fighter's fight: climb into the merge ('gain'), then fight with its speed ('engage'). */
type EnergyPhase = 'gain' | 'engage' | 'extend';
/** How to get a fighter off its tail (two-seaters can hold pursuers in their rear gunner's arc). */
type Escape = 'break' | 'dive' | 'climb' | 'gunner';

/**
 * The enemy's brain. It decides where to point the nose and when to shoot, then
 * hands the aim to the same instructor the player uses, so it flies by the same rules.
 * It fights to its plane's strengths against the plane it is fighting (see `matchup`):
 *
 *   - Too low, or about to hit the ground: climb away.
 *   - Someone on its tail and aiming at it: get away the way its plane does best. A two-seater
 *     with a living rear gunner weaves gently to keep the attacker in its gunner's arc (breaking
 *     hard if the attacker closes inside 120 m or knocks out the gunner). Otherwise a steep
 *     spiral dive from a plane it out-dives, a climb from one it far out-climbs (only with a
 *     head start), or a hard break to one side, switching sides. A dive that hasn't shaken the
 *     attacker off after 12 s (a climb, 6 s) becomes a break.
 *   - Turns as well as the target: chase it round, aiming ahead, and fire short bursts.
 *   - Turns worse, but is faster, climbs or dives better: fight with energy. Climb on the way
 *     into the first merge to come down on the target with height in hand, and never pull
 *     itself slow chasing a better turner: below a speed floor it eases the turn and lets the
 *     nose drop a little to keep its speed up.
 *     If it has the power (the WW2 fighters), it fights in the vertical, pulling up through its
 *     turns instead of turning flat with the better turner.
 *
 *     And it never turns to face a better turner that is already behind it: that is a race the
 *     turner wins. If it has a live rear gunner it holds the pursuer in the rear gun's arc;
 *     otherwise if it can outrun or out-dive the target it breaks away straight and slightly
 *     downhill at full power until it has room to turn round (`breakAway`).
 *
 * `skill` (0..1) sets how quickly it reacts, how steady its aim is and how keen it is to shoot.
 */
export class EnemyPilot {
  readonly instructor = new Instructor();
  /** Where it wants the nose (unit vector). Smoothed: this is its reaction time. */
  readonly aim = new Vector3(0, 0, -1);
  mode: 'climb' | 'attack' | 'evade' = 'attack';
  /** Where it is in an energy fight (only used when it fights with energy). */
  energyPhase: EnergyPhase = 'gain';
  /** How it is getting away, while it evades. */
  escape: Escape = 'break';
  private phaseTime = 0;
  /** Distance to the target when the last threat check ran. */
  private attackerDistance = Infinity;
  private escapeTime = 0;
  private breakSide = 1;
  private breakTimer = 0;
  private burstTimer = 0;
  private pauseTimer = 0;
  private time = 0;
  private readonly phase: number;
  /** Sea-level stall speed: compare it with indicated airspeed, which reads the same at any height. */
  private readonly stall: number;
  private sizedUp: { their: AircraftSpec; band: number; m: Matchup } | null = null;

  constructor(
    readonly self: Combatant,
    readonly skill = 0.5,
    private readonly rng: () => number = Math.random,
  ) {
    this.phase = rng() * 100;
    this.stall = estimatePerformance(self.aircraft.spec).stallSpeed;
    self.fm.forward(this.aim);
  }

  /** True when this aircraft has a living rear-facing gunner with ammunition remaining. */
  hasActiveRearGunner(): boolean {
    const g = this.self.gunners;
    if (!g || g.ammo <= 0) return false;
    return g.stations.some((s) => s.facing === 'rear' && this.self.damage.gunnerAlive(s.index));
  }

  /** True when this aircraft has a living front-facing gunner with ammunition remaining. */
  hasActiveFrontGunner(): boolean {
    const g = this.self.gunners;
    if (!g || g.ammo <= 0) return false;
    return g.stations.some((s) => s.facing === 'front' && this.self.damage.gunnerAlive(s.index));
  }

  /** The matchup at the height the fight is at now, worked out afresh every 500 m of height. */
  private matchupNow(target: Combatant): Matchup {
    const their = target.aircraft.spec;
    const band = Math.round(this.self.fm.position.y / 500);
    if (!this.sizedUp || this.sizedUp.their !== their || this.sizedUp.band !== band) {
      this.sizedUp = { their, band, m: matchup(this.self.aircraft.spec, their, band * 500) };
    }
    return this.sizedUp.m;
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
    const m = target ? this.matchupNow(target) : null;
    if (mode === 'evade' && this.mode !== 'evade') {
      this.escape = this.chooseEscape(m!, ground);
      this.escapeTime = 0;
    }
    this.escapeTime += dt;
    // If the gunner is knocked out or the attacker closes right onto our tail, abandon the gunner weave and break hard.
    if (mode === 'evade' && this.escape === 'gunner' && (!this.hasActiveRearGunner() || this.attackerDistance < 120)) {
      this.escape = 'break';
    }
    // A dive or climb run that hasn't shaken the attacker off within a few seconds becomes a hard break.
    if (
      mode === 'evade' &&
      (this.escape === 'dive' || this.escape === 'climb') &&
      this.escapeTime > (this.escape === 'dive' ? 12 : 6) &&
      this.attackerDistance < 450
    ) {
      this.escape = 'break';
    }
    if (mode === 'attack' && this.mode !== 'attack') {
      this.energyPhase = 'gain';
      this.phaseTime = 0;
    }
    this.mode = mode;
    this.phaseTime += dt;
    let wep = false;

    if (mode === 'climb') {
      // Wings level, nose up 20° along the current track.
      _flat.set(fm.velocity.x, 0, fm.velocity.z);
      if (_flat.lengthSq() < 1) _flat.set(_fwd.x, 0, _fwd.z);
      _flat.normalize();
      const climb = !target || !target.alive ? 0.12 : 0.35;
      _want.copy(_flat).multiplyScalar(Math.cos(climb)).setY(Math.sin(climb));
    } else if (mode === 'evade' && this.escape === 'gunner') {
      this.presentRearGunner(target!);
    } else if (mode === 'evade' && this.escape !== 'break') {
      // Run for it: straight away from the attacker, diving or climbing at full power.
      _away.copy(pos).sub(target!.fm.position).setY(0);
      if (_away.lengthSq() < 1) _away.set(_fwd.x, 0, _fwd.z);
      _away.normalize();
      // Keep most of the current track so it doesn't bleed speed turning away.
      _flat.set(_fwd.x, 0, _fwd.z).normalize().multiplyScalar(0.55).addScaledVector(_away, 0.45).normalize();
      if (this.escape === 'dive') {
        // A spiralling dive: hard to track, and it soon runs away from a plane that can't follow.
        fm.right(_right);
        _flat.addScaledVector(_right.setY(0).normalize(), 0.5 * this.breakSide).normalize();
      }
      const pitch = this.escape === 'dive' ? -0.8 : this.climbPitch();
      _want.copy(_flat).multiplyScalar(Math.cos(pitch)).setY(Math.sin(pitch));
      wep = true;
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
    } else if (this.useRearGunnerInFight(target!, m!)) {
      this.presentRearGunner(target!);
    } else if (!this.self.guns && this.hasActiveFrontGunner()) {
      // Front-gunner-only aircraft (e.g. FE.2b): point the nose smoothly toward the target so the observer can fire.
      _toTarget.copy(target!.fm.position).sub(pos);
      const dist = _toTarget.length();
      _want.copy(_toTarget).normalize();
      // Keep the target slightly above the nose line for a clear turret arc, and don't ram.
      _want.y = Math.max(-0.25, Math.min(0.35, _want.y - 0.06));
      _want.normalize();
      if (dist < 85) _want.set(_fwd.x, 0.45, _fwd.z).normalize();
    } else if (m!.energyFighter && this.energyPhase === 'gain' && this.gainHeight(target!, m!)) {
      wep = true;
    } else if (m!.energyFighter && this.breakAway(target!, m!, ground)) {
      wep = true;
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
      // An energy fighter won't pull itself slow chasing a better turner: below a speed floor it
      // eases the turn and lets the nose drop a little to keep its speed up.
      if (m!.energyFighter && fm.ias < this.stall * 1.5) {
        _want.lerp(_fwd, 0.5);
        _want.y = Math.min(_want.y, _fwd.y) - 0.08;
        _want.normalize();
      }
      // Fight in the vertical: with the target off to the side, an energy fighter with the power
      // for it (a climb rate well over a third of its stall speed: the WW2 fighters, not the WW1 ones) pulls
      // up through its turn instead of turning flat, trading speed for height (a high yo-yo)
      // that it can bring back down on the target.
      if (m!.energyFighter && m!.verticalPower && _fwd.angleTo(_toTarget) > 0.5) {
        _want.y += 0.25;
        _want.normalize();
      }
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
    c.wep = wep && !nearVne;
    c.airbrake = false;
  }

  /**
   * Hold a pursuing enemy inside the rear gunner's fire arc: fly smoothly away from the
   * target with a gentle sinusoidal weave to throw off their fixed guns while giving our
   * rear gunner a steady, unobstructed shot (keeping the target slightly above our tail).
   */
  private presentRearGunner(t: Combatant): void {
    const fm = this.self.fm;
    _away.copy(fm.position).sub(t.fm.position).setY(0);
    if (_away.lengthSq() < 1) _away.set(_fwd.x, 0, _fwd.z);
    _away.normalize();
    // Lateral perpendicular to `_away` for a gentle, steady weave inside the rear arc.
    const weave = Math.sin(this.time * 1.15 + this.phase) * 0.28;
    _flat.set(_away.x - _away.z * weave, 0, _away.z + _away.x * weave).normalize();
    // Slight pitch adjustment so the attacker stays slightly above our tail plane (clear of the fin).
    const dy = t.fm.position.y - fm.position.y;
    const pitch = dy < -10 ? -0.1 : dy > 60 ? 0.08 : 0.02;
    _want.copy(_flat).multiplyScalar(Math.cos(pitch)).setY(Math.sin(pitch));
  }

  /**
   * Decide whether a two-seater should actively keep the enemy astern for its rear gunner
   * instead of turning into a losing dogfight (or when it has no forward fixed guns).
   */
  private useRearGunnerInFight(t: Combatant, m: Matchup): boolean {
    if (!this.hasActiveRearGunner()) return false;
    const fm = this.self.fm;
    _toTarget.copy(t.fm.position).sub(fm.position);
    const dist = _toTarget.length();
    const behind = _fwd.angleTo(_toTarget) > 1.75;
    // Pure rear-gunner plane (no fixed forward guns and no front gunner): always keep the enemy astern.
    if (!this.self.guns && !this.hasActiveFrontGunner()) return dist < 480;
    // Two-seater with nose gunner (e.g. FE.2b) or out-turned fighter two-seater: if the enemy is
    // already behind us in rear-gunner range, hold them in the rear arc instead of losing a turn race.
    if (!this.self.guns) return behind && dist > 120 && dist < 440;
    return !m.turnsWell && behind && dist > 140 && dist < 440;
  }

  /**
   * Before the first merge: climb while closing on the target, to meet it with height to trade
   * for speed. Sets `_want` and returns true while still climbing; false once it is time to fight.
   */
  private gainHeight(t: Combatant, m: Matchup): boolean {
    const fm = this.self.fm;
    _toTarget.copy(t.fm.position).sub(fm.position);
    const above = fm.position.y - t.fm.position.y;
    if (_toTarget.length() < 700 || above > 250 || _fwd.angleTo(_toTarget) > 1.2 || this.phaseTime > 15) {
      this.energyPhase = 'engage';
      return false;
    }
    _flat.set(_toTarget.x, 0, _toTarget.z).normalize();
    const pitch = m.climbsBetter ? this.climbPitch() : 0.02;
    _want.copy(_flat).multiplyScalar(Math.cos(pitch)).setY(Math.sin(pitch));
    return true;
  }

  /**
   * Out-turned, with the target behind: turning to face it is a race the better turner wins.
   * Run straight instead, in a shallow dive at full power, until there is room to turn round
   * and come back at it head-on. Sets `_want` and returns true while running.
   */
  private breakAway(t: Combatant, m: Matchup, ground: GroundProvider | null): boolean {
    const fm = this.self.fm;
    _toTarget.copy(t.fm.position).sub(fm.position);
    const dist = _toTarget.length();
    if (this.energyPhase !== 'extend') {
      // Only from outside the worst of its gun range, close enough that turning in would be a
      // losing race, and with the speed (or the dive, given height) to actually get away.
      const behind = _fwd.angleTo(_toTarget) > 1.7;
      const height = fm.position.y - (ground ? ground.heightAt(fm.position.x, fm.position.z) : 0);
      if (!(behind && dist > 300 && dist < m.turnRoom * 0.5 && (m.outruns || (m.outdives && height > 700)))) return false;
      this.energyPhase = 'extend';
      this.phaseTime = 0;
    } else if (dist > m.turnRoom || this.phaseTime > 30) {
      this.energyPhase = 'engage';
      return false;
    }
    _away.copy(_toTarget).negate().setY(0);
    if (_away.lengthSq() < 1) _away.set(_fwd.x, 0, _fwd.z);
    _away.normalize();
    _flat.set(_fwd.x, 0, _fwd.z).normalize().multiplyScalar(0.6).addScaledVector(_away, 0.4).normalize();
    const agl = fm.position.y - (ground ? ground.heightAt(fm.position.x, fm.position.z) : 0);
    const pitch = agl > 400 ? -0.25 : 0.02;
    _want.copy(_flat).multiplyScalar(Math.cos(pitch)).setY(Math.sin(pitch));
    return true;
  }

  /** Nose-up angle for a steady climb: steeper while there is speed to spare. */
  private climbPitch(): number {
    const spare = this.self.fm.ias / this.stall;
    return spare > 1.9 ? 0.22 : spare > 1.6 ? 0.12 : 0.04;
  }

  /** How to escape an attacker, from what this plane does better than the attacker's. */
  private chooseEscape(m: Matchup, ground: GroundProvider | null): Escape {
    const fm = this.self.fm;
    const agl = fm.position.y - (ground ? ground.heightAt(fm.position.x, fm.position.z) : 0);
    const stall = this.stall;
    this.breakSide = this.rng() < 0.5 ? -1 : 1;
    // Two-seaters with a living rear gunner keep the attacker in their rear arc instead of breaking blindly.
    if (this.hasActiveRearGunner() && this.attackerDistance > 140 && this.attackerDistance < 480) return 'gunner';
    if (m.divesBetter && agl > 500) return 'dive';
    // Climbing away only works with a big climb advantage and a head start: otherwise a straight
    // climb is the easiest shot there is.
    if (m.climbRatio > 1.25 && fm.ias > stall * 1.8 && this.attackerDistance > 450) return 'climb';
    return 'break';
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
    this.attackerDistance = dist;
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
