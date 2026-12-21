import { Euler, Quaternion, Vector3 } from 'three';
import { airDensity, dragPolar, SEA_LEVEL_DENSITY, thrustAvailable } from '../aircraft/powerplant';
import type { AircraftSpec } from '../aircraft/types';
import { clamp } from './math';

export const GRAVITY = 9.81;
export { airDensity, SEA_LEVEL_DENSITY };

/**
 * Aircraft-local axis convention used everywhere in the game:
 * nose points along -Z, top of the aircraft is +Y, right wing is +X.
 * (Same as a Three.js camera, so camera maths and aircraft maths line up.)
 * Treat these as constants: never mutate them.
 */
export const AXIS_FORWARD = new Vector3(0, 0, -1);
export const AXIS_UP = new Vector3(0, 1, 0);
export const AXIS_RIGHT = new Vector3(1, 0, 0);

/** Normalised stick / pedal / throttle positions. */
export interface ControlInputs {
  /** -1..1, positive pulls the nose up. */
  pitch: number;
  /** -1..1, positive rolls right. */
  roll: number;
  /** -1..1, positive yaws the nose right. */
  yaw: number;
  /** 0..1 */
  throttle: number;
  /** Request War Emergency Power (ignored if the aircraft has none or the meter is locked). */
  wep: boolean;
  /** Request airbrakes open (ignored if the aircraft has none). */
  airbrake: boolean;
}

export function createInputs(): ControlInputs {
  return { pitch: 0, roll: 0, yaw: 0, throttle: 0, wep: false, airbrake: false };
}

/** Body rotation rates in rad/s, using the same sign convention as ControlInputs. */
export interface Rates {
  pitch: number;
  yaw: number;
  roll: number;
}

/** Lift coefficient: linear up to the stall, then a soft drop-off. */
export function liftCoefficient(alpha: number, clAlpha: number, stallAlpha: number): number {
  const a = Math.abs(alpha);
  if (a <= stallAlpha) return clAlpha * alpha;
  const clMax = clAlpha * stallAlpha;
  const falloff = Math.max(0.4, 1 - (a - stallAlpha) * 2.5);
  const highAlphaFade = Math.max(0, Math.cos(a)) / Math.cos(stallAlpha);
  return Math.sign(alpha) * clMax * falloff * highAlphaFade;
}

/** What the aircraft can land on. */
export interface GroundProvider {
  /** Height of the surface (terrain or sea) at (x, z). */
  heightAt(x: number, z: number): number;
  isWater(x: number, z: number): boolean;
}

/** Why the aircraft was destroyed on contact with the ground. */
/** How battle damage changes the way the airframe flies. All 1 / 0 when undamaged. */
export interface AirframeDamage {
  /** Lift each wing still makes, 0..1. A weak wing also pulls the aircraft over towards it. */
  liftLeft: number;
  liftRight: number;
  /** Added to the drag coefficient (holes, torn fabric, dangling bits). */
  extraDrag: number;
  /** Control authority, 0..1. */
  rollAuthority: number;
  pitchAuthority: number;
  yawAuthority: number;
  /** Fraction the stall angle is lowered by (a holed wing stalls early). */
  stallLoss: number;
  /** 0..1: a shot-up engine misfires and surges. */
  engineRough: number;
  /**
   * Signed thrust imbalance across multi-engine nacelles (-1..+1):
   * + = more thrust on the right (+X) side, pulling the nose left (toward the dead left engine).
   * - = more thrust on the left (-X) side, pulling the nose right (toward the dead right engine).
   */
  asymmetricThrust: number;
}

export function undamagedAirframe(): AirframeDamage {
  return {
    liftLeft: 1,
    liftRight: 1,
    extraDrag: 0,
    rollAuthority: 1,
    pitchAuthority: 1,
    yawAuthority: 1,
    stallLoss: 0,
    engineRough: 0,
    asymmetricThrust: 0,
  };
}

/** Roll rate (rad/s) a wing with no lift at all would cause, at full airflow. */
const DAMAGE_ROLL_PULL = 1.2;
/** Yaw & roll pull (rad/s) at full asymmetric thrust (one engine dead on a twin) and full throttle. */
const ASYMMETRIC_YAW_PULL = 0.45;
const ASYMMETRIC_ROLL_PULL = 0.22;

export type CrashReason = 'terrain' | 'water' | 'hard-landing' | 'strike';

/** Steepest ground (rise per metre) the gear can stand on. */
const MAX_GROUND_SLOPE = 0.2;
/** The fuselage hits the ground if the centre of gravity gets this low. */
const BODY_CLEARANCE = 0.6;
/** On the ground the nose can be pushed down to this pitch (tail fully up), rad. */
const TAIL_UP_PITCH = 0;
/** How fast the tail rises or settles, rad/s. */
const TAIL_RATE = 0.45;
/** Fraction of the propeller's swing felt on the ground (the wheels and skid resist some of it). */
const GROUND_SWING = 0.5;

const _qInv = new Quaternion();
const _euler = new Euler();
const _p = new Vector3();
const _dq = new Quaternion();
const _vLocal = new Vector3();
const _vDir = new Vector3();
const _fwd = new Vector3();
const _up = new Vector3();
const _right = new Vector3();
const _liftDir = new Vector3();
const _sideDir = new Vector3();
const _aero = new Vector3();
const _force = new Vector3();
const _omega = new Vector3();

/**
 * Arcade flight model: real lift/drag/thrust forces move the aircraft, while
 * rotation is driven by commanded rates plus "weathervane" stability, which
 * keeps it stable and predictable but still lets it stall and bleed energy.
 */
export class FlightModel {
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly orientation = new Quaternion();
  /** Commanded body rates the control surfaces are currently producing. */
  readonly rates: Rates = { pitch: 0, yaw: 0, roll: 0 };
  /** Actual engine throttle after spool-up, 0..1. */
  throttle = 0;

  // Telemetry, updated every step.
  airspeed = 0;
  /** Angle of attack, rad. Positive when the airflow hits the underside. */
  alpha = 0;
  /** Sideslip, rad. Positive when the aircraft is moving to its right. */
  beta = 0;
  /** Load factor felt by the pilot, in g. */
  gLoad = 1;
  stalled = false;
  /** Current propeller-induced yaw and roll rates (rad/s, + = right). Zero for jets. */
  readonly propEffect = { yaw: 0, roll: 0, pitch: 0 };
  private noseRate = 0;
  private yawRateTotal = 0;
  /** 0..1: how close a hard, slow turn towards the spin direction is to snapping (spec.snapSpin). */
  snapRisk = 0;
  /** Spin rotation rate (rad/s, + = right). Zero when not spinning. */
  spinRate = 0;

  /** WEP is currently boosting the engine. */
  wepActive = false;
  /** WEP meter, 0..1. */
  wepCharge = 1;
  /** WEP ran empty and is locked until it recharges to spec.wep.unlockAt. */
  wepLocked = false;
  /** Airbrake position, 0 = closed, 1 = fully open. */
  airbrakeDeploy = 0;

  /** Indicated airspeed, m/s: true airspeed corrected for air density. */
  ias = 0;
  /** ias / Vne (0 if the aircraft has no overspeed limit). */
  overspeedRatio = 0;
  /** Airframe overstress 0..1; at 1 the structure fails. */
  stress = 0;
  /** Buffeting intensity 0..1 near and above Vne. */
  buffet = 0;
  /** The wings have failed: no control, little lift. */
  structuralFailure = false;
  /** When false, suppresses snap-spins and overspeed wing breakup (combat wing loss still applies). */
  allowFailuresAndSpins = true;
  /** Engine health from battle damage: multiplies thrust (1 = undamaged, 0 = dead engine). */
  powerFactor = 1;
  /** Mass already dropped (e.g. released bombs), kg. Subtracted from spec.mass. */
  droppedMass = 0;
  /** Battle damage to the wings, tail and fuselage (see AirframeDamage). */
  readonly damage: AirframeDamage = undamagedAirframe();
  private time = 0;
  private failureRollDir = -1;

  /** Terrain to roll on. Without one the aircraft is always airborne (used by tests). */
  ground: GroundProvider | null = null;
  /** Wheels on the ground. */
  onGround = false;
  /** Set when the aircraft is destroyed by hitting the ground. */
  crashReason: CrashReason | null = null;
  /** Nose-up pitch when resting on main wheels and tail (rad); 0 without gear. */
  readonly restPitch: number;

  constructor(readonly spec: AircraftSpec) {
    const g = spec.gear;
    this.restPitch = g ? Math.atan2(g.tail[1] - g.mainWheel[1], g.tail[2] - g.mainWheel[2]) : 0;
  }

  /** Height of the centre of gravity above level ground when sitting on the main wheels at `pitch`. */
  gearHeight(pitch: number): number {
    const [, y, z] = this.spec.gear!.mainWheel;
    return -(y * Math.cos(pitch) - z * Math.sin(pitch));
  }

  /**
   * Park the aircraft on the ground, engine idling, resting on its wheels and tail.
   * Needs `ground` and a spec with gear.
   */
  placeOnGround(x: number, z: number, heading: number): void {
    this.reset(_p.set(x, 0, z), heading, 0, 0);
    this.setAttitude(heading, this.restPitch, 0);
    this.position.y = this.ground!.heightAt(x, z) + this.gearHeight(this.restPitch);
    this.onGround = true;
  }

  private setAttitude(heading: number, pitch: number, bank: number): void {
    this.orientation.setFromEuler(_euler.set(pitch, -heading, -bank, 'YXZ'));
  }

  /** Airspeed (m/s) at which the wings lift the weight in the tail-down attitude: the slowest lift-off. */
  liftOffSpeed(): number {
    const s = this.spec;
    const cl = liftCoefficient(this.restPitch, s.clAlpha, s.stallAlpha);
    return Math.sqrt((2 * this.currentMass * GRAVITY) / (airDensity(this.position.y) * s.wingArea * Math.max(cl, 0.1)));
  }

  /** Bank angle in radians, + = right wing down. */
  bankAngle(): number {
    const f = this.forward(_fwd);
    const r = this.right(_right);
    const cosPitch = Math.max(1e-6, Math.sqrt(1 - f.y * f.y));
    return Math.asin(clamp(-r.y / cosPitch, -1, 1));
  }

  /**
   * @param heading radians, clockwise from -Z ("north").
   */
  reset(position: Vector3, heading: number, speed: number, throttle = 0.8): void {
    this.position.copy(position);
    this.orientation.setFromAxisAngle(AXIS_UP, -heading);
    this.velocity.copy(this.forward(_fwd)).multiplyScalar(speed);
    this.rates.pitch = this.rates.yaw = this.rates.roll = 0;
    this.throttle = throttle;
    this.airspeed = speed;
    this.alpha = this.beta = 0;
    this.gLoad = 1;
    this.stalled = false;
    this.propEffect.yaw = this.propEffect.roll = this.propEffect.pitch = 0;
    this.noseRate = 0;
    this.yawRateTotal = 0;
    this.snapRisk = 0;
    this.spinRate = 0;
    this.wepActive = false;
    this.wepCharge = 1;
    this.wepLocked = false;
    this.airbrakeDeploy = 0;
    this.ias = speed;
    this.overspeedRatio = 0;
    this.stress = 0;
    this.buffet = 0;
    this.structuralFailure = false;
    this.powerFactor = 1;
    this.droppedMass = 0;
    Object.assign(this.damage, undamagedAirframe());
    this.time = 0;
    this.onGround = false;
    this.crashReason = null;
  }

  /** Current live aircraft mass (kg), accounting for dropped bombs. */
  get currentMass(): number {
    return Math.max(this.spec.mass * 0.4, this.spec.mass - this.droppedMass);
  }

  /** Stall angle of attack, lowered by wing damage. */
  get stallAngle(): number {
    const snap = this.spec.snapSpin ? this.spec.snapSpin.stallLoss * this.snapRisk : 0;
    return this.spec.stallAlpha * (1 - this.damage.stallLoss) * (1 - snap);
  }

  /** In a spin (spec.snapSpin): rotating hard enough that the controls hardly bite. */
  get spinning(): boolean {
    return Math.abs(this.spinRate) > 0.5;
  }

  /** Direction quirks favour: +1 = right (clockwise propeller seen from the cockpit). */
  private get spinDir(): number {
    return this.spec.propeller?.rotation ?? 1;
  }

  /**
   * Snap risk: slow, banked towards the spin direction and pulling. Uses last step's rates,
   * so it is computed before this step's stall check.
   */
  private updateSnapRisk(speed: number): void {
    const sp = this.spec.snapSpin;
    if (!sp || this.onGround || !this.allowFailuresAndSpins) {
      this.snapRisk = 0;
      return;
    }
    const slow = clamp((sp.belowSpeed - speed) / 6, 0, 1);
    // Right wing down = banked right; mirrored for an anticlockwise propeller.
    const bank = clamp((-this.right(_right).y * this.spinDir) / 0.5, 0, 1);
    const pulling = clamp(this.noseRate / 0.15, 0, 1);
    const torque = 0.4 + 0.6 * this.throttle;
    this.snapRisk = slow * bank * pulling * torque;
    // Once spinning, the engine keeps the wing stalled until the throttle comes back.
    const spin = clamp(Math.abs(this.spinRate) / sp.rate, 0, 1);
    this.snapRisk = Math.max(this.snapRisk, spin * this.throttle);
  }

  /** Engine output multiplier from misfires (1 = running smoothly). */
  private misfire(): number {
    const r = this.damage.engineRough;
    if (r <= 0) return 1;
    // Irregular coughs: deterministic so tests repeat.
    const t = this.time;
    const cough = Math.max(0, Math.sin(t * 5.3) * Math.sin(t * 1.7 + 0.4) * Math.sin(t * 11.9));
    return 1 - r * (0.25 + 0.75 * Math.min(1, cough * 3));
  }

  /** A wing is shot off (or fails): no control, little lift, rolling towards `rollDir` (+1 right). */
  failStructure(rollDir: number): void {
    if (this.structuralFailure) return;
    this.structuralFailure = true;
    this.failureRollDir = rollDir >= 0 ? 1 : -1;
  }

  /** Track overstress beyond Vne; may fail the structure. */
  private updateOverspeed(dt: number, rho: number): void {
    const o = this.spec.overspeed;
    this.ias = this.airspeed * Math.sqrt(rho / SEA_LEVEL_DENSITY);
    if (!o) {
      this.overspeedRatio = this.buffet = 0;
      return;
    }
    const r = this.ias / o.vne;
    this.overspeedRatio = r;
    this.buffet = clamp((r - o.warnAt) / (1.05 - o.warnAt), 0, 1);
    if (this.structuralFailure) return;
    if (r > 1 && this.allowFailuresAndSpins) {
      // The further over Vne, the faster the airframe gives way.
      this.stress += (dt / o.damageTime) * (1 + (r - 1) * 20);
      if (this.stress >= 1) {
        this.stress = 1;
        this.structuralFailure = true;
        // One wing goes first: roll towards the side that is already dropping.
        this.failureRollDir = this.rates.roll > 0 ? 1 : -1;
      }
    } else {
      this.stress = Math.max(0, this.stress - o.recoveryRate * dt);
    }
  }

  /** Update the WEP meter and decide whether WEP is boosting this step. */
  private updateWep(dt: number, requested: boolean): void {
    const w = this.spec.wep;
    if (!w) {
      this.wepActive = false;
      return;
    }
    this.wepActive = requested && !this.wepLocked && this.wepCharge > 0;
    if (this.wepActive) {
      this.wepCharge = Math.max(0, this.wepCharge - dt / w.duration);
      if (this.wepCharge === 0) this.wepLocked = true;
    } else {
      this.wepCharge = Math.min(1, this.wepCharge + dt / w.rechargeTime);
      if (this.wepLocked && this.wepCharge >= w.unlockAt) this.wepLocked = false;
    }
  }

  private updateAirbrake(dt: number, requested: boolean): void {
    const a = this.spec.airbrake;
    const target = a && requested ? 1 : 0;
    const step = a ? dt / a.deployTime : 1;
    this.airbrakeDeploy += clamp(target - this.airbrakeDeploy, -step, step);
  }

  forward(out = new Vector3()): Vector3 {
    return out.copy(AXIS_FORWARD).applyQuaternion(this.orientation);
  }

  up(out = new Vector3()): Vector3 {
    return out.copy(AXIS_UP).applyQuaternion(this.orientation);
  }

  right(out = new Vector3()): Vector3 {
    return out.copy(AXIS_RIGHT).applyQuaternion(this.orientation);
  }

  /** Compass heading in radians, clockwise from -Z. */
  heading(): number {
    const f = this.forward(_fwd);
    return Math.atan2(f.x, -f.z);
  }

  /** Nose elevation above the horizon in radians. */
  pitchAngle(): number {
    return Math.asin(clamp(this.forward(_fwd).y, -1, 1));
  }

  /** 0..1 multiplier on control authority: mushy when slow, stiff when very fast. */
  controlEffectiveness(speed = this.airspeed): number {
    const s = this.spec;
    const low = clamp(speed / s.controlRefSpeed, 0.15, 1);
    const lock = clamp((speed - s.controlLockSpeed) / 80, 0, 0.65);
    return low * (1 - lock);
  }

  /** How strongly the airflow weathervanes the nose; scales with airspeed. */
  aeroAuthority(speed = this.airspeed): number {
    return clamp(speed / this.spec.controlRefSpeed, 0.2, 1.2);
  }

  /** Pitch rate needed just to hold the current angle of attack against stability. */
  alphaHoldRate(): number {
    return this.alpha * this.spec.pitchStability * this.aeroAuthority();
  }

  /**
   * Yaw and roll the propeller is pushing the aircraft with right now (rad/s, + = right).
   * Strongest at full throttle, low speed and high angle of attack.
   */
  computePropEffect(out = this.propEffect): { yaw: number; roll: number; pitch: number } {
    const p = this.spec.propeller;
    if (!p) {
      out.yaw = out.roll = out.pitch = 0;
      return out;
    }
    const lowSpeed = clamp((p.referenceSpeed / Math.max(this.airspeed, 25)) ** (p.speedFade ?? 2), 0, 2.5);
    const power = this.throttle * (this.wepActive ? 1 + this.spec.wep!.powerBoost : 1);
    // A clockwise prop (seen from the cockpit) rolls the aircraft left and yaws the nose left.
    const dir = -p.rotation;
    const yaw = dir * power * (p.slipstreamYaw * lowSpeed + p.pFactor * Math.max(0, this.alpha));
    // Gyroscopic precession: with a clockwise prop, pitching up yaws the nose right,
    // and yawing right pitches the nose down (so it drops in right turns and rises in left ones).
    const spin = p.rotation * p.gyroscopic * clamp(0.3 + power, 0, 1);
    out.yaw = yaw + spin * this.noseRate;
    out.pitch = -spin * this.yawRateTotal;
    out.roll = dir * power * p.torqueRoll * lowSpeed;
    return out;
  }

  step(dt: number, input: ControlInputs): void {
    const s = this.spec;
    this.time += dt;

    this.throttle += (clamp(input.throttle, 0, 1) - this.throttle) * Math.min(1, dt * s.engineSpool);
    this.updateWep(dt, input.wep && this.throttle > 0.95);
    this.updateAirbrake(dt, input.airbrake);

    // --- Airflow relative to the airframe ---
    _qInv.copy(this.orientation).invert();
    _vLocal.copy(this.velocity).applyQuaternion(_qInv);
    const speed = this.velocity.length();
    const flying = speed > 1;
    this.airspeed = speed;
    this.alpha = flying ? Math.atan2(-_vLocal.y, -_vLocal.z) : 0;
    this.beta = flying ? Math.atan2(_vLocal.x, -_vLocal.z) : 0;
    this.updateSnapRisk(speed);
    const absAlpha = Math.abs(this.alpha);
    const stallAlpha = this.stallAngle;
    this.stalled = absAlpha > stallAlpha;
    const stallSeverity = clamp((absAlpha - stallAlpha) / 0.2, 0, 1);
    const dmg = this.damage;

    // --- Forces ---
    this.forward(_fwd);
    this.up(_up);
    this.right(_right);
    const rho = airDensity(this.position.y);
    const qbar = 0.5 * rho * speed * speed;
    this.updateOverspeed(dt, rho);
    const broken = this.structuralFailure;

    _aero.set(0, 0, 0);
    if (flying) {
      _vDir.copy(this.velocity).divideScalar(speed);
      const cl = liftCoefficient(this.alpha, s.clAlpha, stallAlpha) * (dmg.liftLeft + dmg.liftRight) * 0.5;

      _liftDir.copy(_up).addScaledVector(_vDir, -_up.dot(_vDir));
      if (_liftDir.lengthSq() > 1e-8) {
        _aero.addScaledVector(_liftDir.normalize(), qbar * s.wingArea * cl * (broken ? 0.3 : 1));
      }

      const cd =
        dragPolar(s, cl) +
        s.idleDrag * (1 - this.throttle) +
        (s.airbrake?.dragCoef ?? 0) * this.airbrakeDeploy +
        stallSeverity * 0.12 +
        (broken ? 0.06 : 0) +
        dmg.extraDrag +
        0.4 * this.beta * this.beta;
      _aero.addScaledVector(_vDir, -qbar * s.wingArea * cd);

      _sideDir.copy(_right).addScaledVector(_vDir, -_right.dot(_vDir));
      if (_sideDir.lengthSq() > 1e-8) {
        _aero.addScaledVector(_sideDir.normalize(), -qbar * s.wingArea * s.sideForceCoef * this.beta);
      }
    }
    const mass = this.currentMass;
    this.gLoad = _aero.dot(_up) / (mass * GRAVITY);

    const boost = this.wepActive ? 1 + s.wep!.powerBoost : 1;
    const thrust = this.powerFactor * this.misfire() * this.throttle * thrustAvailable(s, speed, this.position.y, boost);

    _force.copy(_aero).addScaledVector(_fwd, thrust);
    _force.y -= mass * GRAVITY;

    this.velocity.addScaledVector(_force, dt / mass);
    this.position.addScaledVector(this.velocity, dt);

    // --- Rotation ---
    if (this.onGround && s.gear) this.groundRotate(dt, input, speed);
    else this.flightRotate(dt, input, speed, stallSeverity, broken);

    if (this.ground) this.groundContact(dt);
  }

  /**
   * Extra control authority on the tail surfaces (elevator & rudder) for a pusher aircraft,
   * where the aft propeller blows slipstream directly over the empennage while the wings
   * ahead of the prop stay in clean air.
   */
  tailPropWash(speed = this.airspeed): number {
    if (!this.spec.propeller?.pusher) return 0;
    const thrustFactor = this.throttle * this.powerFactor;
    const lowSpeed = clamp(1 - speed / (this.spec.controlRefSpeed * 1.4), 0, 1);
    return 0.28 * thrustFactor * lowSpeed;
  }

  /** Airborne rotation: commanded rates, weathervaning and propeller effects. */
  private flightRotate(dt: number, input: ControlInputs, speed: number, stallSeverity: number, broken: boolean): void {
    const s = this.spec;
    const eff = this.controlEffectiveness(speed);
    const effTail = clamp(eff + this.tailPropWash(speed), 0.15, 1);
    const alphaHold = this.alphaHoldRate();
    // Limit pitch rate so the turn never exceeds the g limit
    // (gravity can add up to 1 g on top of the turn itself).
    const gRate = ((s.maxG - 1) * GRAVITY) / Math.max(speed, 30);
    // After a structural failure the controls no longer do anything.
    const control = broken ? 0 : 1;
    const dmg = this.damage;
    // In a spin the engine holds the nose up and the controls hardly bite, unless the throttle is cut.
    const sp = s.snapSpin;
    const spinIntensity = sp ? clamp(Math.abs(this.spinRate) / sp.rate, 0, 1) : 0;
    const enginePull = sp ? sp.enginePower * (0.35 + 0.65 * this.throttle) : 0;
    const spinGrip = 1 - spinIntensity * enginePull;
    let targetPitch = clamp(input.pitch, -1, 1) * s.maxPitchRate * effTail * control * dmg.pitchAuthority * spinGrip;
    targetPitch = clamp(targetPitch, alphaHold - 0.5 * gRate, alphaHold + gRate);
    // Rotary quirk: rolls quicker towards the spin direction, slower the other way, with power on.
    const bias = (s.propeller?.turnBias ?? 0) * (0.3 + 0.7 * this.throttle);
    const rollIn = clamp(input.roll, -1, 1);
    const rollBias = 1 + bias * Math.sign(rollIn) * this.spinDir;
    const targetRoll = broken ? this.failureRollDir * 3 : rollIn * s.maxRollRate * eff * dmg.rollAuthority * rollBias * spinGrip;
    const targetYaw = clamp(input.yaw, -1, 1) * s.maxYawRate * effTail * control * dmg.yawAuthority;

    const k = Math.min(1, s.controlResponse * dt);
    this.rates.pitch += (targetPitch - this.rates.pitch) * k;
    this.rates.roll += (targetRoll - this.rates.roll) * k;
    this.rates.yaw += (targetYaw - this.rates.yaw) * k;

    if (stallSeverity > 0 && !this.spinning) {
      // A stalled wing drops: kick the roll towards the side we are slipping to.
      this.rates.roll += (this.beta >= 0 ? 1 : -1) * stallSeverity * s.stallWingDrop * dt;
    }

    if (sp && !broken && this.allowFailuresAndSpins) {
      // Snap spin: stall in a slow, hard turn the "wrong" way and it flicks over into a spin, which
      // keeps going while the wing stays stalled. Cutting the throttle lets the nose drop and it unwinds.
      const winding = this.stalled && (this.snapRisk > 0.25 || this.spinning);
      if (winding) this.spinRate += (this.spinDir * sp.rate - this.spinRate) * Math.min(1, 4 * dt);
      else if (Math.abs(this.alpha) < this.stallAngle * 0.85) this.spinRate -= this.spinRate * Math.min(1, 1.5 * dt);
    } else {
      this.spinRate = 0;
    }

    if (this.buffet > 0 && !broken) {
      // Buffeting: the airframe shakes. Deterministic noise so tests are repeatable.
      const t = this.time;
      const b = this.buffet * 0.35;
      this.rates.pitch += Math.sin(t * 37.1) * Math.sin(t * 5.3) * b * dt * 60;
      this.rates.roll += Math.sin(t * 29.7 + 1.3) * Math.sin(t * 4.1) * b * dt * 60;
    }

    // Weathervaning: the airflow pushes the nose back towards the flight path.
    this.noseRate = this.rates.pitch - alphaHold;
    const prop = this.computePropEffect();
    // A spin holds the nose up against the airflow (autorotation), harder with the engine pulling.
    const spinHold = spinIntensity * alphaHold * (0.85 + 0.3 * this.throttle) * (sp ? 1 : 0);
    const pitchRate = this.noseRate + prop.pitch + spinHold;
    // Asymmetric thrust (multi-engine): a live engine on one side pulls the nose toward the dead engine.
    const asym = broken ? 0 : dmg.asymmetricThrust * this.throttle;
    const asymYaw = -asym * ASYMMETRIC_YAW_PULL;
    const asymRoll = -asym * ASYMMETRIC_ROLL_PULL;
    const yawRate = this.rates.yaw + this.beta * s.yawStability * this.aeroAuthority(speed) + prop.yaw + asymYaw;
    this.yawRateTotal = yawRate;
    // A weak wing drops: roll towards it, harder the faster we fly.
    const wingPull = broken ? 0 : (dmg.liftLeft - dmg.liftRight) * DAMAGE_ROLL_PULL * this.aeroAuthority(speed);
    const rollRate = this.rates.roll + prop.roll + wingPull + asymRoll + this.spinRate;

    // Local angular velocity: +X pitches up, +Y yaws left, +Z rolls left.
    _omega.set(pitchRate, -(yawRate + this.spinRate * 0.5), -rollRate);
    const angle = _omega.length() * dt;
    if (angle > 1e-9) {
      _dq.setFromAxisAngle(_omega.normalize(), angle);
      this.orientation.multiply(_dq).normalize();
    }

    // Rotary quirk: while pulling in a bank, the nose swings round towards the spin direction
    // (about the vertical, so it doesn't tip the nose down). Turns that way come round quicker;
    // turns the other way are sluggish and go wide.
    const banked = clamp(Math.abs(this.right(_right).y) / 0.5, 0, 1);
    const swing = bias * this.spinDir * Math.max(this.noseRate, 0) * banked;
    if (swing !== 0) {
      _dq.setFromAxisAngle(AXIS_UP, -swing * dt);
      this.orientation.premultiply(_dq).normalize();
    }
  }

  /**
   * On the wheels: rudder steering (helped by the propeller slipstream), the tail rises when the
   * elevator has enough airflow and the stick is pushed, and settles back when it isn't.
   * Wings stay level. Lift-off happens by itself once the wings carry the weight.
   */
  private groundRotate(dt: number, input: ControlInputs, speed: number): void {
    const s = this.spec;
    const g = s.gear!;
    const heading = this.heading();
    let pitch = this.pitchAngle();
    let bank = this.bankAngle();

    // Pushers blow direct slipstream onto the elevator and rudder, lifting the tail earlier.
    const washSpeed = s.propeller?.pusher ? speed + 6 * this.throttle * this.powerFactor : speed;
    const elevator = clamp((washSpeed / g.tailUpSpeed) ** 2, 0, 1);
    const push = clamp(-input.pitch, 0, 1);
    const targetPitch = this.restPitch - (this.restPitch - TAIL_UP_PITCH) * push * elevator;
    const pitchRate = clamp((targetPitch - pitch) * 4, -TAIL_RATE, TAIL_RATE);
    pitch += pitchRate * dt;
    bank *= 1 - Math.min(1, dt * 8);

    // Rudder bites from the slipstream even when slow; nothing turns when standing still.
    this.noseRate = pitchRate;
    const prop = this.computePropEffect();
    const asymYaw = -this.damage.asymmetricThrust * this.throttle * ASYMMETRIC_YAW_PULL * GROUND_SWING;
    const rudderWash = s.propeller?.pusher ? 0.52 : 0.35;
    const rudder = s.maxYawRate * clamp(this.controlEffectiveness(speed) + rudderWash * this.throttle * this.powerFactor, 0.2, 1);
    const rolling = clamp(speed / 4, 0, 1);
    const targetYaw = (clamp(input.yaw, -1, 1) * rudder + prop.yaw * GROUND_SWING + asymYaw) * rolling;
    const yawRate = this.rates.yaw + (targetYaw - this.rates.yaw) * Math.min(1, s.controlResponse * dt);
    this.yawRateTotal = yawRate;

    this.rates.pitch = pitchRate;
    this.rates.yaw = yawRate;
    this.rates.roll = 0;
    this.setAttitude(heading + yawRate * dt, pitch, bank);
  }

  /** World height of a model-space point on the airframe. */
  private pointHeight(p: readonly number[]): number {
    return _p.set(p[0], p[1], p[2]).applyQuaternion(this.orientation).y + this.position.y;
  }

  /** Touch-down, rolling and crash detection against the ground. */
  private groundContact(dt: number): void {
    const ground = this.ground!;
    const { x, z } = this.position;
    const h = ground.heightAt(x, z);
    const g = this.spec.gear;

    if (!g) {
      if (this.position.y - h < BODY_CLEARANCE * 2) this.crash(ground.isWater(x, z) ? 'water' : 'terrain');
      return;
    }
    for (const sp of g.strikePoints) {
      if (this.pointHeight(sp) < h) return this.crash(ground.isWater(x, z) ? 'water' : 'strike');
    }
    if (this.position.y - h < BODY_CLEARANCE) return this.crash(ground.isWater(x, z) ? 'water' : 'terrain');

    const [wx, wy, wz] = g.mainWheel;
    const lowest = Math.min(
      this.pointHeight([wx, wy, wz]),
      this.pointHeight([-wx, wy, wz]),
      this.pointHeight(g.tail),
    );
    // Airborne, or the wings are lifting it off (on the ground the vertical speed is reset to 0 each step,
    // so any upward speed means lift and thrust now carry more than the weight).
    if (lowest > h + 0.01 || this.velocity.y > 0) {
      this.onGround = false;
      return;
    }

    // --- Wheels touching ---
    if (ground.isWater(x, z)) return this.crash('water');
    const slope = Math.hypot(ground.heightAt(x + 4, z) - ground.heightAt(x - 4, z), ground.heightAt(x, z + 4) - ground.heightAt(x, z - 4)) / 8;
    if (slope > MAX_GROUND_SLOPE) return this.crash('terrain');
    if (!this.onGround) {
      if (-this.velocity.y > g.maxSinkRate) return this.crash('hard-landing');
      if (this.pitchAngle() < TAIL_UP_PITCH - 0.08) return this.crash('strike'); // nosed in
    }
    this.onGround = true;
    this.gLoad = 1; // the ground carries what the wings don't

    // Sit on the wheels (tail no lower than the skid allows).
    const heading = this.heading();
    const pitch = clamp(this.pitchAngle(), TAIL_UP_PITCH - 0.02, this.restPitch);
    const bank = this.bankAngle();
    this.setAttitude(heading, pitch, bank);
    this.position.y = h + this.gearHeight(pitch);

    // The ground takes the weight the wings don't: that sets the friction.
    const normal = Math.max(0, -this.velocity.y) * this.spec.mass / dt;
    this.velocity.y = 0;
    const fx = Math.sin(heading);
    const fz = -Math.cos(heading);
    let along = this.velocity.x * fx + this.velocity.z * fz;
    let side = this.velocity.x * -fz + this.velocity.z * fx;
    side *= Math.exp(-12 * dt); // wheels don't skid sideways
    const tailDown = this.restPitch > 0 ? clamp(pitch / this.restPitch, 0, 1) : 0;
    const mu = g.rollingFriction + g.tailFriction * tailDown;
    const slow = (mu * normal * dt) / this.spec.mass;
    along = Math.sign(along) * Math.max(0, Math.abs(along) - slow);
    this.velocity.x = fx * along - fz * side;
    this.velocity.z = fz * along + fx * side;
  }

  private crash(reason: CrashReason): void {
    if (this.crashReason) return;
    this.crashReason = reason;
    this.velocity.set(0, 0, 0);
  }
}
