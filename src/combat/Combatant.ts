import { Vector3 } from 'three';
import { Aircraft } from '../aircraft/Aircraft';
import type { AircraftSpec } from '../aircraft/types';
import type { BombSystem } from './Bombs';
import { DamageModel } from './Damage';
import { GunnerBattery } from './Gunners';
import { GunBattery } from './Guns';
import { boundingRadius, type HitBox, hitBoxesFromModel } from './HitBoxes';
import { VisualDamage } from './VisualDamage';

export type Team = 'player' | 'enemy';

const _bombPos = new Vector3();
const _down = new Vector3();

/** An aircraft that can shoot, drop bombs, defend with gunners, and be shot. */
export class Combatant {
  readonly aircraft: Aircraft;
  readonly damage: DamageModel;
  readonly visualDamage: VisualDamage;
  readonly guns: GunBattery | null;
  readonly gunners: GunnerBattery | null;
  readonly hitBoxes: HitBox[];
  readonly radius: number;
  /** Hold the triggers this step. */
  firing = false;
  /** Remaining bombs carried (0 if aircraft carries no bombs). */
  bombsRemaining: number;
  bombCooldown = 0;
  /** Primary engine position in the aircraft frame, where smoke comes from. */
  readonly enginePoint = new Vector3(0, 0, -1.5);
  /** Per-engine positions in the aircraft frame (matches damage.engines indices). */
  readonly enginePoints: Vector3[] = [];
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

    // Derive per-engine positions & lateral sides from hit_engine_N boxes (or propellers / single hit_engine).
    const engineBoxes = this.hitBoxes.filter((b) => b.zone === 'engine');
    const propCount = this.aircraft.model.propellers.length;
    if (engineBoxes.length > 1) {
      engineBoxes.sort((a, b) => (a.engineIndex ?? 0) - (b.engineIndex ?? 0));
      for (const eb of engineBoxes) this.enginePoints.push(eb.box.getCenter(new Vector3()));
    } else if (propCount > 1) {
      for (const p of this.aircraft.model.propellers) {
        p.node.updateWorldMatrix(true, false);
        this.enginePoints.push(p.node.getWorldPosition(new Vector3()).sub(this.aircraft.model.root.position));
      }
    } else {
      const center = engineBoxes[0] ? engineBoxes[0].box.getCenter(new Vector3()) : new Vector3(0, 0, -1.5);
      this.enginePoints.push(center);
    }
    this.enginePoint.copy(this.enginePoints[0]);

    const engineSides = this.enginePoints.map((pt) => (pt.x < -0.25 ? -1 : pt.x > 0.25 ? 1 : 0));
    this.damage = new DamageModel(engineSides, spec.toughness ?? 1, this.aircraft.model.gunners.length, spec.protection);

    const fuel = this.hitBoxes.find((b) => b.zone === 'fuel');
    if (fuel) fuel.box.getCenter(this.fuelPoint).setY(fuel.box.min.y);

    const muzzles = this.aircraft.model.muzzles.map((m) => {
      m.node.updateWorldMatrix(true, false);
      return m.node.getWorldPosition(new Vector3()).sub(this.aircraft.model.root.position);
    });
    this.guns = spec.guns && muzzles.length ? new GunBattery(spec.guns, muzzles) : null;
    const gunnerSpec = spec.gunnerGuns ?? spec.guns;
    this.gunners =
      gunnerSpec && this.aircraft.model.gunners.length > 0
        ? new GunnerBattery(gunnerSpec, this.aircraft.model.gunners, this.aircraft.model.root.position)
        : null;
    this.bombsRemaining = spec.bombs?.count ?? 0;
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

  /** Release one bomb if carrying bombs and off cooldown; reduces live aircraft mass. */
  dropBomb(bombs: BombSystem): boolean {
    const spec = this.spec.bombs;
    if (!spec || !this.alive || this.fm.onGround || this.bombsRemaining <= 0 || this.bombCooldown > 0) return false;
    this.bombsRemaining--;
    this.bombCooldown = spec.releaseCooldown;
    this.fm.droppedMass += spec.massKg;
    this.fm.up(_down).negate();
    _bombPos.copy(this.fm.position).addScaledVector(_down, 0.9);
    bombs.spawn(_bombPos, this.fm.velocity, this, spec);
    return true;
  }

  /** Back to new: full health, intact exterior, full bombs, and ammunition. */
  repair(): void {
    this.damage.reset();
    this.fm.droppedMass = 0;
    this.damage.applyTo(this.fm);
    this.visualDamage.reset();
    this.aircraft.model.root.visible = true;
    this.guns?.reload();
    this.gunners?.reload();
    this.bombsRemaining = this.spec.bombs?.count ?? 0;
    this.bombCooldown = 0;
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
