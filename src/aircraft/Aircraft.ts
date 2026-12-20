import { Quaternion, Vector3 } from 'three';
import { createInputs, FlightModel, type ControlInputs } from '../flight/FlightModel';
import { bindAircraftModelOrThrow } from './model/bindModel';
import type { AircraftModel } from './model/contract';
import { ModelAnimator } from './model/ModelAnimator';
import { MODELS } from './models';
import type { AircraftSpec } from './types';

/** An aircraft in the world: physics + visual model + its current control inputs. */
export class Aircraft {
  readonly fm: FlightModel;
  readonly model: AircraftModel;
  readonly animator: ModelAnimator;
  readonly controls: ControlInputs = createInputs();
  /** Pose drawn on screen: blended between the last two physics steps for smooth motion. */
  readonly renderPosition = new Vector3();
  readonly renderOrientation = new Quaternion();
  private readonly prevPosition = new Vector3();
  private readonly prevOrientation = new Quaternion();

  constructor(readonly spec: AircraftSpec) {
    this.fm = new FlightModel(spec);
    const factory = MODELS[spec.modelId];
    if (!factory) throw new Error(`Aircraft "${spec.id}" uses unknown model "${spec.modelId}".`);
    this.model = bindAircraftModelOrThrow(factory(), spec.modelId);
    this.animator = new ModelAnimator(this.model, spec.propeller?.rotation ?? 1);
  }

  /** Call before every physics step (and after a reset) so rendering can blend between steps. */
  savePrevious(): void {
    this.prevPosition.copy(this.fm.position);
    this.prevOrientation.copy(this.fm.orientation);
  }

  /**
   * Place the 3D model and animate its moving parts.
   * @param blend 0..1: how far we are between the previous and the latest physics step.
   */
  syncVisual(
    dt: number,
    blend = 1,
    enginePower?: readonly number[],
    gunnerAims?: readonly (Vector3 | null)[],
  ): void {
    this.renderPosition.lerpVectors(this.prevPosition, this.fm.position, blend);
    this.renderOrientation.slerpQuaternions(this.prevOrientation, this.fm.orientation, blend);
    this.model.root.position.copy(this.renderPosition);
    this.model.root.quaternion.copy(this.renderOrientation);
    const agl = this.fm.ground
      ? this.fm.position.y - this.fm.ground.heightAt(this.fm.position.x, this.fm.position.z)
      : Infinity;
    const gearDown = this.fm.onGround || (agl < 45 && this.fm.airspeed < this.spec.cruiseSpeed * 0.65);
    this.animator.animate(dt, {
      controls: this.controls,
      throttle: this.fm.throttle,
      enginePower,
      airbrake: this.fm.airbrakeDeploy,
      gearDown,
      gunnerAims,
    });
  }
}
