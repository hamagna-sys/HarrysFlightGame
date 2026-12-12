import { Quaternion, Vector3 } from 'three';
import type { ControlInputs, FlightModel } from './FlightModel';
import { clamp, smoothstep } from './math';

const _qInv = new Quaternion();
const _d = new Vector3();
const _worldUp = new Vector3();

/**
 * The "instructor": a virtual pilot that turns the mouse-aim direction into
 * stick and rudder inputs, in the style of War Thunder's mouse aim.
 *
 * - Small offsets: keep the wings level, nudge with elevator and rudder.
 * - Large offsets: bank towards the target, then pull.
 * - It aims the *flight path* at the target (compensating for angle of attack)
 *   and refuses to pull past the stall.
 */
export class Instructor {
  /** Off-axis angle (rad) where banking towards the target starts / is fully engaged. */
  rollEngageStart = 0.03;
  rollEngageEnd = 0.2;

  rollGain = 2.4;
  rollDamping = 0.3;
  pitchGain = 4;
  pitchDamping = 0.35;
  yawGain = 3;
  yawDamping = 0.5;
  /** Fraction of the stall angle the instructor is allowed to use. */
  stallMargin = 0.9;

  update(fm: FlightModel, aimDir: Vector3, out: ControlInputs): void {
    const s = fm.spec;
    _qInv.copy(fm.orientation).invert();
    _d.copy(aimDir).normalize().applyQuaternion(_qInv);
    const angleOff = Math.acos(clamp(-_d.z, -1, 1));

    // ---- Roll: choose which way "up" the aircraft should be ----
    _worldUp.set(0, 1, 0).applyQuaternion(_qInv);
    let ax = _worldUp.x;
    let ay = _worldUp.y;
    const aLen = Math.hypot(ax, ay);
    if (aLen < 1e-3) {
      ax = 0;
      ay = 1;
    } else {
      ax /= aLen;
      ay /= aLen;
    }
    let bx = _d.x;
    let by = _d.y;
    const bLen = Math.hypot(bx, by);
    const w = bLen > 1e-4 ? smoothstep(this.rollEngageStart, this.rollEngageEnd, angleOff) : 0;
    if (bLen > 1e-4) {
      bx /= bLen;
      by /= bLen;
    }
    let ux = ax * (1 - w) + bx * w;
    let uy = ay * (1 - w) + by * w;
    if (Math.hypot(ux, uy) < 1e-3) {
      ux = bx;
      uy = by;
    }
    const rollErr = Math.atan2(ux, uy);
    out.roll = clamp(this.rollGain * rollErr - this.rollDamping * fm.rates.roll, -1, 1);

    // ---- Pitch: put the flight path on the target ----
    const eff = Math.max(fm.controlEffectiveness(), 0.05);
    const alphaHold = fm.alphaHoldRate();
    const feedForward = alphaHold / (s.maxPitchRate * eff);
    const pitchErr = Math.atan2(_d.y, -_d.z) + fm.alpha;
    // While banking towards a far-off target, only pull once the lift vector points at it.
    const alignment = Math.max(0, Math.cos(rollErr));
    const gate = 1 - w + w * alignment * alignment;
    const noseRate = fm.rates.pitch - alphaHold;
    let pitch = feedForward + this.pitchGain * pitchErr * gate - (this.pitchDamping * noseRate) / s.maxPitchRate;

    // Stall protection: never ask for more angle of attack than the wing can give.
    const limit = s.stallAlpha * this.stallMargin;
    const maxUp = feedForward + (limit - fm.alpha) * 10;
    const maxDown = feedForward + (-limit - fm.alpha) * 10;
    pitch = clamp(pitch, maxDown, maxUp);
    out.pitch = clamp(pitch, -1, 1);

    // ---- Yaw: rudder for fine aiming near the target ----
    const yawErr = Math.atan2(_d.x, -_d.z) - fm.beta;
    out.yaw = clamp((this.yawGain * yawErr * (1 - w)) - (this.yawDamping * fm.rates.yaw) / s.maxYawRate, -1, 1);
  }
}
