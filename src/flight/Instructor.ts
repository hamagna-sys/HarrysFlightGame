import { Quaternion, Vector3 } from 'three';
import { airDensity, type ControlInputs, type FlightModel, GRAVITY, liftCoefficient } from './FlightModel';
import { clamp, smoothstep } from './math';

const _qInv = new Quaternion();
const _d = new Vector3();
const _worldUp = new Vector3();

/** Wrap an angle to [-PI, PI]. */
function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * The "instructor": a virtual pilot that turns the mouse-aim direction into
 * stick and rudder inputs, in the style of War Thunder's mouse aim.
 *
 * It works as a rate controller: each angle error is turned into a desired
 * rotation rate, and the stick input is the exact input the flight model
 * needs to produce that rate. That makes it smooth and free of overshoot.
 *
 * - Small offsets: mostly elevator and rudder, with only a gentle, smoothed bank.
 * - Large offsets: snap-roll at full rate so the lift points at the target, then pull.
 * - Like War Thunder, it points the *nose* (the guns) at the target, so the nose marker settles
 *   on the aim circle. Near the ground it blends to aiming the *flight path* instead, so take-offs
 *   and landings go where the circle is. It refuses to pull past the stall.
 */
export class Instructor {
  /** Off-axis angle (rad) where "point the lift at the target" mode starts / is fully engaged. */
  bigTurnStart = 0.15;
  bigTurnEnd = 0.75;
  /** Bank (rad) per radian of sideways error in small-correction mode, and its limit. */
  smallBankGain = 5;
  smallBankMax = 0.45;

  /** Desired rate (1/s) per radian of error. Tuned by simulated tracking runs. */
  rollRateGain = 2.2;
  pitchRateGain = 3.8;
  yawRateGain = 8;
  /** Damping on the difference between actual and desired rate. */
  rollDamping = 0.05;
  pitchDamping = 2;
  /**
   * Fraction of the aircraft's roll rate the instructor uses for small corrections. Big turns
   * (beyond bigTurnStart) blend up to the full roll rate. Manual roll always gets 100%.
   */
  rollRateLimit = 0.6;
  /** Height above ground (m) below which the instructor aims the flight path instead of the nose. */
  pathAimHeight = 40;
  /** Height above ground (m) where it is fully back to aiming the nose. */
  noseAimHeight = 90;
  /** Time constant (s) for smoothing hand jitter out of the small-correction bank. */
  bankSmoothing = 0.3;
  /** Fraction of the stall angle the instructor is allowed to use. */
  stallMargin = 0.9;

  /** Damping: bank / rudder taken off per rad/s of flight-path turn rate. Stops heading overshoot. */
  bankRateDamping = 1.5;
  yawRateDamping = 0.5;
  /** How much of the sideslip the rudder actively holds (0 = let it wash out, 1 = hold it all). */
  slipHold = 0.3;

  /**
   * How much of the propeller's pull the instructor cancels instantly (0..1).
   * Below 1, the nose visibly gets pulled aside when power changes, like a real pilot
   * feeding in rudder a moment late; the rest is trimmed out over propTrimTime.
   */
  propCompensation = 0.4;
  /** Seconds the instructor takes to "trim out" the rest of the propeller's pull. */
  propTrimTime = 1.5;

  /** Height above the ground (m, wheels) where the landing flare starts. */
  flareHeight = 10;

  private smoothYawErr = 0;
  private trimPropYaw = 0;
  private trimPropRoll = 0;
  private prevPathHeading: number | null = null;

  /** 0 = aim the nose at the target (gunnery), 1 = aim the flight path (close to the ground). */
  private pathAim(fm: FlightModel): number {
    if (!fm.ground) return 0;
    const agl = fm.position.y - fm.ground.heightAt(fm.position.x, fm.position.z);
    return 1 - smoothstep(this.pathAimHeight, this.noseAimHeight, agl);
  }

  /**
   * Landing flare: in the last few metres above the ground, ease the flight path up so the
   * sink rate drops towards a gentle touchdown, like a pilot raising the nose. Returns extra
   * climb angle (rad) to add to the pitch error.
   */
  private flare(fm: FlightModel): number {
    if (!fm.ground || !fm.spec.gear || fm.velocity.y > -0.8) return 0;
    const agl = fm.position.y - fm.ground.heightAt(fm.position.x, fm.position.z) - fm.gearHeight(fm.restPitch);
    if (agl > this.flareHeight) return 0;
    const sink = -fm.velocity.y;
    const extra = (sink - 0.8) / Math.max(fm.airspeed, 10);
    return clamp(extra, 0, 0.25) * smoothstep(this.flareHeight, this.flareHeight * 0.3, agl);
  }

  /**
   * On the ground: steer with the rudder towards the aim's heading, and treat the aim's
   * height as the attitude to hold: aim at the horizon to raise the tail and build speed,
   * aim above the nose to hold the tail down until the wings lift you off.
   */
  private groundUpdate(fm: FlightModel, aimDir: Vector3, out: ControlInputs): void {
    _d.copy(aimDir).normalize();
    const aimHeading = Math.atan2(_d.x, -_d.z);
    const aimElevation = Math.asin(clamp(_d.y, -1, 1));
    const headingErr = wrap(aimHeading - fm.heading());
    out.yaw = clamp(headingErr * 6 - fm.rates.yaw * 0.8, -1, 1);
    out.pitch = clamp((aimElevation - fm.pitchAngle()) * 10, -1, 1);
    // Power off (landing roll, taxiing): keep it on the ground. While it's still fast enough to fly
    // with the tail down, hold the tail up; once slower, stick back so the tail skid digs in and brakes.
    if (fm.throttle < 0.3) {
      const s = fm.spec;
      const liftTailDown =
        0.5 * airDensity(fm.position.y) * fm.airspeed ** 2 * s.wingArea * liftCoefficient(fm.restPitch, s.clAlpha, s.stallAlpha);
      out.pitch = liftTailDown < 0.7 * s.mass * GRAVITY ? 0.5 : -0.6;
    }
    out.roll = 0;
    // Start flying with a clean slate, already trimmed for the propeller.
    this.smoothYawErr = 0;
    this.prevPathHeading = null;
    this.trimPropYaw = fm.propEffect.yaw;
    this.trimPropRoll = fm.propEffect.roll;
  }

  reset(): void {
    this.smoothYawErr = 0;
    this.prevPathHeading = null;
    this.trimPropYaw = this.trimPropRoll = 0;
  }

  update(fm: FlightModel, aimDir: Vector3, out: ControlInputs, dt = 1 / 120): void {
    if (fm.onGround) {
      this.groundUpdate(fm, aimDir, out);
      return;
    }
    const s = fm.spec;
    _qInv.copy(fm.orientation).invert();
    _d.copy(aimDir).normalize().applyQuaternion(_qInv);
    const angleOff = Math.acos(clamp(-_d.z, -1, 1));
    const eff = Math.max(fm.controlEffectiveness(), 0.05);
    const auth = fm.aeroAuthority();

    // Errors of the target relative to the nose (or, near the ground, the flight path), in the body frame.
    const path = this.pathAim(fm);
    const pitchErr = Math.atan2(_d.y, -_d.z) + fm.alpha * path + this.flare(fm);
    const yawErr = Math.atan2(_d.x, -_d.z) - fm.beta * path;

    // ---- Roll ----
    _worldUp.set(0, 1, 0).applyQuaternion(_qInv);
    const levelRoll = Math.hypot(_worldUp.x, _worldUp.y) > 1e-3 ? Math.atan2(_worldUp.x, _worldUp.y) : 0;
    // Small mode: bank gently towards the target, proportional to how far off it is.
    // How fast the flight path is turning (rad/s, + = right), used to damp the lateral corrections.
    const pathHeading = Math.atan2(fm.velocity.x, -fm.velocity.z);
    const pathTurnRate = this.prevPathHeading === null ? 0 : wrap(pathHeading - this.prevPathHeading) / dt;
    this.prevPathHeading = pathHeading;

    this.smoothYawErr += (yawErr - this.smoothYawErr) * Math.min(1, dt / this.bankSmoothing);
    const smallBank = clamp(
      this.smoothYawErr * this.smallBankGain - pathTurnRate * this.bankRateDamping,
      -this.smallBankMax,
      this.smallBankMax,
    );
    const smallRollErr = wrap(levelRoll + smallBank);
    // Big mode: roll until the lift vector points at the target.
    const hasLateral = Math.hypot(_d.x, _d.y) > 1e-4;
    const bigRollErr = hasLateral ? Math.atan2(_d.x, _d.y) : smallRollErr;
    const w = hasLateral ? smoothstep(this.bigTurnStart, this.bigTurnEnd, angleOff) : 0;
    const rollErr = wrap(smallRollErr + wrap(bigRollErr - smallRollErr) * w);

    const maxRoll = s.maxRollRate * eff;
    const rollCap = maxRoll * (this.rollRateLimit + (1 - this.rollRateLimit) * w);
    const wantRoll = clamp(rollErr * this.rollRateGain, -rollCap, rollCap);
    // Feed-forward: cancel the propeller's torque roll, like a pilot holding a bit of opposite stick.
    // The instructor cancels part of the propeller's pull at once and trims out the rest over
    // propTrimTime, so a sudden power change visibly drags the nose before it is caught.
    const trimK = Math.min(1, dt / this.propTrimTime);
    this.trimPropYaw += (fm.propEffect.yaw - this.trimPropYaw) * trimK;
    this.trimPropRoll += (fm.propEffect.roll - this.trimPropRoll) * trimK;
    const c = s.propeller?.instructorCancel ?? this.propCompensation;
    const cancelRoll = fm.propEffect.roll * c + this.trimPropRoll * (1 - c);
    const cancelYaw = fm.propEffect.yaw * c + this.trimPropYaw * (1 - c);
    const holdRoll = wantRoll - cancelRoll;
    out.roll = clamp((holdRoll - this.rollDamping * (fm.rates.roll - holdRoll)) / maxRoll, -1, 1);

    // ---- Pitch ----
    const maxPitch = s.maxPitchRate * eff;
    const alphaHold = fm.alphaHoldRate();
    // While rolling towards a far-off target, only pull once the lift points at it.
    const alignment = Math.max(0, Math.cos(rollErr));
    const gate = 1 - w + w * alignment * alignment;
    const wantPitch = clamp(pitchErr * this.pitchRateGain, -maxPitch, maxPitch) * gate;
    const noseRate = fm.rates.pitch - alphaHold;
    let pitch = (alphaHold + wantPitch - this.pitchDamping * (noseRate - wantPitch)) / maxPitch;

    // Stall protection: never ask for more angle of attack than the wing can give.
    const limit = s.stallAlpha * this.stallMargin;
    const feedForward = alphaHold / maxPitch;
    pitch = clamp(pitch, feedForward + (-limit - fm.alpha) * 10, feedForward + (limit - fm.alpha) * 10);
    out.pitch = clamp(pitch, -1, 1);

    // ---- Yaw: rudder for fine aiming near the target ----
    const maxYaw = s.maxYawRate * eff;
    const wantYaw = clamp(yawErr * this.yawRateGain - pathTurnRate * this.yawRateDamping, -maxYaw, maxYaw) * (1 - w);
    const slipRate = fm.beta * s.yawStability * auth * this.slipHold;
    // Feed-forward: cancel the propeller's yaw with rudder.
    out.yaw = clamp((wantYaw - slipRate - cancelYaw) / maxYaw, -1, 1);
  }
}
