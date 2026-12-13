import { Vector3 } from 'three';
import type { GunSpec } from '../aircraft/types';
import type { FlightModel } from '../flight/FlightModel';
import type { BulletSystem } from './Bullets';
import type { Combatant } from './Combatant';

const _dir = new Vector3();
const _pos = new Vector3();
const _vel = new Vector3();
const _right = new Vector3();
const _up = new Vector3();

/** All the fixed guns of one aircraft. They fire alternately so the stream is even. */
export class GunBattery {
  /** Rounds left, all guns together. */
  ammo: number;
  readonly maxAmmo: number;
  private cooldown = 0;
  private next = 0;

  constructor(
    readonly spec: GunSpec,
    /** Muzzle positions in the aircraft frame. */
    readonly muzzles: Vector3[],
  ) {
    this.maxAmmo = this.ammo = spec.ammo * muzzles.length;
  }

  reload(): void {
    this.ammo = this.maxAmmo;
    this.cooldown = 0;
  }

  /** Seconds between rounds from the whole battery. */
  get interval(): number {
    return 60 / this.spec.rpm / this.muzzles.length;
  }

  update(dt: number, trigger: boolean, owner: Combatant, bullets: BulletSystem, rng: () => number): void {
    this.cooldown -= dt;
    if (!trigger || this.ammo <= 0) {
      this.cooldown = Math.max(this.cooldown, 0);
      return;
    }
    const fm = owner.fm;
    while (this.cooldown <= 0 && this.ammo > 0) {
      // A round fired part-way through the step has already flown a little.
      const late = -this.cooldown;
      this.fireOne(fm, owner, bullets, rng, late);
      this.cooldown += this.interval;
    }
  }

  private fireOne(fm: FlightModel, owner: Combatant, bullets: BulletSystem, rng: () => number, late: number): void {
    const muzzle = this.muzzles[this.next];
    this.next = (this.next + 1) % this.muzzles.length;
    this.ammo--;

    fm.forward(_dir);
    fm.right(_right);
    fm.up(_up);
    // Random spread inside a cone.
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * this.spec.dispersion;
    _dir.addScaledVector(_right, Math.cos(a) * r).addScaledVector(_up, Math.sin(a) * r).normalize();

    _pos.copy(muzzle).applyQuaternion(fm.orientation).add(fm.position);
    _vel.copy(fm.velocity).addScaledVector(_dir, this.spec.muzzleVelocity);
    _pos.addScaledVector(_vel, Math.min(late, 0.02));
    bullets.spawn(_pos, _vel, owner, this.spec.damage);
  }
}
