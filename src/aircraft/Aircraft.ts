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

  constructor(readonly spec: AircraftSpec) {
    this.fm = new FlightModel(spec);
    const factory = MODELS[spec.modelId];
    if (!factory) throw new Error(`Aircraft "${spec.id}" uses unknown model "${spec.modelId}".`);
    this.model = bindAircraftModelOrThrow(factory(), spec.modelId);
    this.animator = new ModelAnimator(this.model);
  }

  /** Copy the physics state onto the 3D model and animate its moving parts. */
  syncVisual(dt: number): void {
    this.model.root.position.copy(this.fm.position);
    this.model.root.quaternion.copy(this.fm.orientation);
    this.animator.animate(dt, { controls: this.controls, throttle: this.fm.throttle });
  }
}
