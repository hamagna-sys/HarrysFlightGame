import { createInputs, FlightModel, type ControlInputs } from '../flight/FlightModel';
import { LowPolyAircraft } from './LowPolyAircraft';
import type { AircraftSpec } from './types';

/** An aircraft in the world: physics + visual model + its current control inputs. */
export class Aircraft {
  readonly fm: FlightModel;
  readonly model: LowPolyAircraft;
  readonly controls: ControlInputs = createInputs();

  constructor(readonly spec: AircraftSpec) {
    this.fm = new FlightModel(spec);
    this.model = new LowPolyAircraft(spec);
  }

  /** Copy the physics state onto the 3D model. */
  syncVisual(dt: number): void {
    this.model.root.position.copy(this.fm.position);
    this.model.root.quaternion.copy(this.fm.orientation);
    this.model.animate(dt, this.controls, this.fm.throttle);
  }
}
