import { Vector3 } from 'three';
import { Aircraft } from '../aircraft/Aircraft';
import type { AircraftSpec } from '../aircraft/types';
import { DamageModel } from './Damage';
import { GunBattery } from './Guns';
import { boundingRadius, type HitBox, hitBoxesFromModel } from './HitBoxes';
import { VisualDamage } from './VisualDamage';

export type Team = 'player' | 'enemy';

/** An aircraft that can shoot and be shot. */
export class Combatant {
  readonly aircraft: Aircraft;
  readonly damage = new DamageModel();
  readonly visualDamage: VisualDamage;
  readonly guns: GunBattery | null;
  readonly hitBoxes: HitBox[];
  readonly radius: number;
  /** Hold the triggers this step. */
  firing = false;
  /** Engine position in the aircraft frame, where smoke comes from. */
  readonly enginePoint = new Vector3(0, 0, -1.5);
  /** Fuel tank position in the aircraft frame, where leaks come from. */
  readonly fuelPoint = new Vector3(0, 0, 1);

  constructor(
    spec: AircraftSpec,
    readonly team: Team,
    aircraft?: Aircraft,
  ) {
    this.aircraft = aircraft ?? new Aircraft(spec);
    this.visualDamage = new VisualDamage(this.aircraft.model);
    this.hitBoxes = hitBoxesFromModel(this.aircraft.model);
    this.radius = boundingRadius(this.hitBoxes);
    const engine = this.hitBoxes.find((b) => b.zone === 'engine');
    if (engine) engine.box.getCenter(this.enginePoint);
    const fuel = this.hitBoxes.find((b) => b.zone === 'fuel');
    if (fuel) fuel.box.getCenter(this.fuelPoint).setY(fuel.box.min.y);
    const muzzles = this.aircraft.model.muzzles.map((m) => {
      m.node.updateWorldMatrix(true, false);
      return m.node.getWorldPosition(new Vector3()).sub(this.aircraft.model.root.position);
    });
    this.guns = spec.guns && muzzles.length ? new GunBattery(spec.guns, muzzles) : null;
  }

  get spec(): AircraftSpec {
    return this.aircraft.spec;
  }

  get fm() {
    return this.aircraft.fm;
  }

  /** Still in the fight: not shot down and not crashed. */
  get alive(): boolean {
    return !this.damage.destroyed && !this.fm.crashReason;
  }

  /** Back to new: full health, intact exterior, and ammunition. */
  repair(): void {
    this.damage.reset();
    this.damage.applyTo(this.fm);
    this.visualDamage.reset();
    this.aircraft.model.root.visible = true;
    this.guns?.reload();
    this.firing = false;
  }

  /**
   * Once shot down, nobody is flying it: take over the controls.
   * Call after the pilot (human or AI) has set them, before the physics step.
   */
  applyDamageToControls(): void {
    const c = this.aircraft.controls;
    const d = this.damage;
    if (d.engine <= 0) c.throttle = 0;
    if (!d.destroyed) return;
    this.firing = false;
    c.wep = false;
    c.airbrake = false;
    if (d.cause !== 'engine' && d.cause !== 'fire') c.throttle = 0;
    switch (d.cause) {
      case 'tail':
        c.pitch = -0.6;
        c.roll = 0.4;
        c.yaw = 0.8;
        break;
      case 'pilot':
        c.pitch = -0.25;
        c.roll = 0.15;
        c.yaw = 0;
        break;
      default:
        c.pitch = -0.15;
        c.roll = 0.35;
        c.yaw = 0.2;
    }
  }
}
