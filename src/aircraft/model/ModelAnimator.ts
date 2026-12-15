import { Quaternion, Vector3 } from 'three';
import type { ControlInputs } from '../../flight/FlightModel';
import type { AircraftModel, SurfaceKind } from './contract';

const AXIS_X = new Vector3(1, 0, 0);
const AXIS_Y = new Vector3(0, 1, 0);
const _q = new Quaternion();

export interface AnimationState {
  controls: ControlInputs;
  /** Engine throttle 0..1. */
  throttle: number;
  /** Optional per-engine power multiplier (0..1) so dead propellers stop spinning independently. */
  enginePower?: readonly number[];
  /** Flap setting 0..1. */
  flaps?: number;
  /** Landing gear down? */
  gearDown?: boolean;
  /** Airbrake position 0..1. */
  airbrake?: number;
}

/** Drives any contract-conforming model: view mode, propellers, control surfaces, gear. */
export class ModelAnimator {
  /** Maximum control surface deflection in radians. */
  maxDeflection = 0.4;
  maxFlap = 0.7;
  /** Default airbrake opening angle (rad); a part's userData.openAngle overrides it. */
  maxAirbrake = 1.2;

  /**
   * @param defaultSpin spin direction for propellers that don't set their own:
   *   1 = clockwise seen from the cockpit, -1 = anticlockwise.
   */
  constructor(
    readonly model: AircraftModel,
    private readonly defaultSpin: 1 | -1 = 1,
  ) {
    this.setView('chase');
  }

  setView(mode: 'chase' | 'cockpit' | 'gunner'): void {
    const inCockpit = mode === 'cockpit';
    if (this.model.cockpit) this.model.cockpit.visible = inCockpit;
    for (const node of this.model.hiddenInCockpit) node.visible = !inCockpit;
  }

  animate(dt: number, state: AnimationState): void {
    const baseSpinRate = 20 + state.throttle * 45;
    for (let i = 0; i < this.model.propellers.length; i++) {
      const p = this.model.propellers[i];
      const power = state.enginePower ? (state.enginePower[i] ?? 1) : 1;
      // Dead engine windmills very slowly; healthy engine spins at full rate.
      const spinRate = power <= 0 ? 1.5 : baseSpinRate * (0.25 + 0.75 * power);
      // Looking forward from the cockpit (down -Z), a negative Z rotation is clockwise.
      const spin = p.spin || this.defaultSpin;
      p.node.rotation.z -= spin * spinRate * dt;
    }

    const c = state.controls;
    const d = this.maxDeflection;
    for (const s of this.model.surfaces) {
      const [axis, angle] =
        s.kind === 'airbrake'
          ? [AXIS_X, (state.airbrake ?? 0) * (s.node.userData?.openAngle ?? this.maxAirbrake)]
          : this.deflection(s.kind, c, d, state.flaps ?? 0);
      s.node.quaternion.copy(s.rest).multiply(_q.setFromAxisAngle(axis, angle));
    }

    if (this.model.gear) this.model.gear.visible = state.gearDown ?? false;
  }

  private deflection(kind: SurfaceKind, c: ControlInputs, d: number, flaps: number): [Vector3, number] {
    switch (kind) {
      // Roll right: left aileron down (+), right aileron up (-).
      case 'aileronL':
        return [AXIS_X, c.roll * d];
      case 'aileronR':
        return [AXIS_X, -c.roll * d];
      // Pull up: elevator trailing edge up (-).
      case 'elevator':
        return [AXIS_X, -c.pitch * d];
      // Yaw right: rudder trailing edge to the right (+).
      case 'rudder':
        return [AXIS_Y, c.yaw * d];
      case 'flapL':
      case 'flapR':
        return [AXIS_X, flaps * this.maxFlap];
      case 'airbrake':
        return [AXIS_X, 0];
    }
  }
}
