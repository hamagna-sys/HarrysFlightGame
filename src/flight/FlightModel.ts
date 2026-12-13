import { Quaternion, Vector3 } from 'three';
import type { AircraftSpec } from '../aircraft/types';
import { clamp } from './math';

export const GRAVITY = 9.81;
export const SEA_LEVEL_DENSITY = 1.225;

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

export function airDensity(altitude: number): number {
  return SEA_LEVEL_DENSITY * Math.exp(-Math.max(0, altitude) / 8500);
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

const _qInv = new Quaternion();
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
  private time = 0;
  private failureRollDir = -1;

  constructor(readonly spec: AircraftSpec) {}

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
    this.wepActive = false;
    this.wepCharge = 1;
    this.wepLocked = false;
    this.airbrakeDeploy = 0;
    this.ias = speed;
    this.overspeedRatio = 0;
    this.stress = 0;
    this.buffet = 0;
    this.structuralFailure = false;
    this.time = 0;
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
    if (r > 1) {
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
    const absAlpha = Math.abs(this.alpha);
    this.stalled = absAlpha > s.stallAlpha;
    const stallSeverity = clamp((absAlpha - s.stallAlpha) / 0.2, 0, 1);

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
      const cl = liftCoefficient(this.alpha, s.clAlpha, s.stallAlpha);

      _liftDir.copy(_up).addScaledVector(_vDir, -_up.dot(_vDir));
      if (_liftDir.lengthSq() > 1e-8) {
        _aero.addScaledVector(_liftDir.normalize(), qbar * s.wingArea * cl * (broken ? 0.3 : 1));
      }

      const cd =
        s.cd0 +
        s.inducedDragK * cl * cl +
        s.idleDrag * (1 - this.throttle) +
        (s.airbrake?.dragCoef ?? 0) * this.airbrakeDeploy +
        stallSeverity * 0.12 +
        (broken ? 0.06 : 0) +
        0.4 * this.beta * this.beta;
      _aero.addScaledVector(_vDir, -qbar * s.wingArea * cd);

      _sideDir.copy(_right).addScaledVector(_vDir, -_right.dot(_vDir));
      if (_sideDir.lengthSq() > 1e-8) {
        _aero.addScaledVector(_sideDir.normalize(), -qbar * s.wingArea * s.sideForceCoef * this.beta);
      }
    }
    this.gLoad = _aero.dot(_up) / (s.mass * GRAVITY);

    const boost = this.wepActive ? 1 + s.wep!.powerBoost : 1;
    const propThrust = (s.enginePower * boost * s.propEfficiency) / Math.max(speed, 1);
    const thrust =
      this.throttle * Math.min(s.staticThrust * boost, propThrust) * Math.sqrt(rho / SEA_LEVEL_DENSITY);

    _force.copy(_aero).addScaledVector(_fwd, thrust);
    _force.y -= s.mass * GRAVITY;

    this.velocity.addScaledVector(_force, dt / s.mass);
    this.position.addScaledVector(this.velocity, dt);

    // --- Rotation ---
    const eff = this.controlEffectiveness(speed);
    const alphaHold = this.alphaHoldRate();
    // Limit pitch rate so the turn never exceeds the g limit
    // (gravity can add up to 1 g on top of the turn itself).
    const gRate = ((s.maxG - 1) * GRAVITY) / Math.max(speed, 30);
    // After a structural failure the controls no longer do anything.
    const control = broken ? 0 : 1;
    let targetPitch = clamp(input.pitch, -1, 1) * s.maxPitchRate * eff * control;
    targetPitch = clamp(targetPitch, alphaHold - 0.5 * gRate, alphaHold + gRate);
    const targetRoll = broken ? this.failureRollDir * 3 : clamp(input.roll, -1, 1) * s.maxRollRate * eff;
    const targetYaw = clamp(input.yaw, -1, 1) * s.maxYawRate * eff * control;

    const k = Math.min(1, s.controlResponse * dt);
    this.rates.pitch += (targetPitch - this.rates.pitch) * k;
    this.rates.roll += (targetRoll - this.rates.roll) * k;
    this.rates.yaw += (targetYaw - this.rates.yaw) * k;

    if (stallSeverity > 0) {
      // A stalled wing drops: kick the roll towards the side we are slipping to.
      this.rates.roll += (this.beta >= 0 ? 1 : -1) * stallSeverity * s.stallWingDrop * dt;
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
    const pitchRate = this.noseRate + prop.pitch;
    const yawRate = this.rates.yaw + this.beta * s.yawStability * this.aeroAuthority(speed) + prop.yaw;
    this.yawRateTotal = yawRate;
    const rollRate = this.rates.roll + prop.roll;

    // Local angular velocity: +X pitches up, +Y yaws left, +Z rolls left.
    _omega.set(pitchRate, -yawRate, -rollRate);
    const angle = _omega.length() * dt;
    if (angle > 1e-9) {
      _dq.setFromAxisAngle(_omega.normalize(), angle);
      this.orientation.multiply(_dq).normalize();
    }
  }
}
