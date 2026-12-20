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
  /** Optional aircraft-local aim unit directions per gunner station (null = rest pose). */
  gunnerAims?: readonly (Vector3 | null)[];
}

/** Drives any contract-conforming model: view mode, propellers, control surfaces, gear, gun rings. */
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
    const inGunner = mode === 'gunner';
    if (this.model.cockpit) this.model.cockpit.visible = inCockpit;
    for (const node of this.model.hiddenInCockpit) node.visible = !inCockpit;
    for (const node of this.model.hiddenInGunner) node.visible = !inGunner;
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

    const aims = state.gunnerAims;
    if (this.model.gunners.length > 0) {
      for (let i = 0; i < this.model.gunners.length; i++) {
        const g = this.model.gunners[i];
        const aim = aims?.[i] ?? null;
        if (!g.ring && !g.pivot) continue;
        if (!aim) {
          if (g.ring && g.ringRest) g.ring.quaternion.copy(g.ringRest);
          if (g.pivot && g.pivotRest) g.pivot.quaternion.copy(g.pivotRest);
          continue;
        }
        const pitch = Math.max(g.pitchMin, Math.min(g.pitchMax, Math.asin(Math.max(-1, Math.min(1, aim.y)))));
        const rawYaw = g.facing === 'front' ? Math.atan2(-aim.x, -aim.z) : Math.atan2(aim.x, aim.z);
        const yaw = Math.max(-g.yawHalfArc, Math.min(g.yawHalfArc, rawYaw));
        if (g.ring && g.ringRest) {
          g.ring.quaternion.copy(g.ringRest).multiply(_q.setFromAxisAngle(AXIS_Y, yaw));
        }
        if (g.pivot && g.pivotRest) {
          // For 'front' (-Z) a +X rotation pitches the barrel up (+Y); for 'rear' (+Z) a -X rotation pitches it up.
          const elevAngle = g.facing === 'front' ? pitch : -pitch;
          g.pivot.quaternion.copy(g.pivotRest).multiply(_q.setFromAxisAngle(AXIS_X, elevAngle));
        }
      }
    }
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
