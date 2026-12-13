import { HIT_ZONES, type HitZone } from '../aircraft/model/contract';
import type { FlightModel } from '../flight/FlightModel';
import type { GunBattery } from './Guns';

/** Hit points per zone (a rifle-calibre round does 10). */
export const ZONE_HP: Record<HitZone, number> = {
  engine: 60,
  pilot: 50,
  fuel: 40,
  wing_L: 90,
  wing_R: 90,
  tail: 70,
  fuselage: 130,
};

export type DestroyCause = 'engine' | 'pilot' | 'fire' | 'wing' | 'tail' | 'airframe';

/** Below this health a part starts to matter (smoke, leaks, wounds). */
const HURT = 0.75;

/**
 * Arcade damage. Each zone has hit points and gets gradually worse as it is shot up:
 *
 *   engine    less power, then misfires; at zero it stops (you glide). Hits can jam a gun.
 *   wings     less lift on that side (the aircraft pulls towards it), weaker ailerons,
 *             earlier stall, more drag. At zero the wing folds.
 *   tail      weaker elevator and rudder; the elevator can jam. At zero: out of control.
 *   fuselage  more drag (slower). At zero it breaks up.
 *   fuel      leaks, and the more it's holed the likelier it catches fire.
 *   pilot     wounded: slow, shaky aim. At zero: killed.
 */
export class DamageModel {
  /** Remaining health of each zone, 0..1. */
  readonly health = new Map<HitZone, number>();
  destroyed = false;
  cause: DestroyCause | null = null;
  onFire = false;
  elevatorJammed = false;
  /** Seconds since the aircraft was destroyed. */
  destroyedTime = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    for (const z of HIT_ZONES) this.health.set(z, 1);
    this.destroyed = false;
    this.cause = null;
    this.onFire = false;
    this.elevatorJammed = false;
    this.destroyedTime = 0;
  }

  zone(z: HitZone): number {
    return this.health.get(z)!;
  }

  get engine(): number {
    return this.zone('engine');
  }

  /** 0 = fine, 1 = as badly wounded as you can be and still fly. */
  get pilotWound(): number {
    return Math.max(0, (HURT - this.zone('pilot')) / HURT);
  }

  get fuelLeak(): boolean {
    return this.zone('fuel') < HURT && !this.onFire;
  }

  /**
   * Apply one hit. `rng` (0..1) decides the luck of it: fires, jams.
   * `guns` is the aircraft's guns, which engine hits can jam.
   */
  hit(zone: HitZone, damage: number, fm: FlightModel, rng: () => number, guns?: GunBattery | null): void {
    const before = this.zone(zone);
    let after = before - damage / ZONE_HP[zone];
    if (after < 1e-6) after = 0; // 7 x 1/7 must reach exactly zero
    this.health.set(zone, after);

    if (zone === 'engine' && guns && rng() < 0.08) guns.jamOne();
    if (zone === 'fuel' && after < HURT && rng() < 0.3 * (1 - after)) this.ignite();
    if (zone === 'tail' && after < 0.4 && rng() < 0.15) this.elevatorJammed = true;
    this.applyTo(fm);

    if (after > 0 || before <= 0) return;
    switch (zone) {
      case 'engine':
        break; // glide home (or not)
      case 'pilot':
        this.destroy('pilot');
        break;
      case 'fuel':
        this.ignite();
        break;
      case 'wing_L':
        fm.failStructure(-1);
        this.destroy('wing');
        break;
      case 'wing_R':
        fm.failStructure(1);
        this.destroy('wing');
        break;
      case 'tail':
        this.destroy('tail');
        break;
      case 'fuselage':
        this.destroy('airframe');
        break;
    }
  }

  /** Push the current damage into the flight model. */
  applyTo(fm: FlightModel): void {
    const e = this.engine;
    fm.powerFactor = e <= 0 ? 0 : 0.35 + 0.65 * e;

    const wl = this.zone('wing_L');
    const wr = this.zone('wing_R');
    const tail = this.zone('tail');
    const body = this.zone('fuselage');
    const d = fm.damage;
    d.liftLeft = 0.72 + 0.28 * wl;
    d.liftRight = 0.72 + 0.28 * wr;
    d.rollAuthority = 0.45 + 0.55 * Math.min(wl, wr);
    d.stallLoss = 0.25 * (1 - Math.min(wl, wr));
    d.pitchAuthority = (0.45 + 0.55 * tail) * (this.elevatorJammed ? 0.35 : 1);
    d.yawAuthority = 0.4 + 0.6 * tail;
    d.extraDrag = 0.008 * (2 - wl - wr) + 0.005 * (1 - tail) + 0.014 * (1 - body);
    d.engineRough = e > 0 && e < HURT ? 0.6 * (1 - e / HURT) : 0;
  }

  update(dt: number): void {
    if (this.destroyed) this.destroyedTime += dt;
  }

  /** Damaged zones worth showing to the player, worst first. */
  damagedZones(threshold = 0.75): [HitZone, number][] {
    return [...this.health].filter(([, h]) => h < threshold).sort((a, b) => a[1] - b[1]);
  }

  /** Short status lines for the HUD, most serious first. */
  statusLines(guns?: GunBattery | null): string[] {
    const out: string[] = [];
    if (this.onFire) out.push('ON FIRE');
    if (this.engine <= 0) out.push('ENGINE DEAD');
    else if (this.engine < HURT) out.push('ENGINE ROUGH');
    if (this.elevatorJammed) out.push('ELEVATOR JAMMED');
    if (this.pilotWound > 0) out.push('PILOT WOUNDED');
    if (this.fuelLeak) out.push('FUEL LEAK');
    if (guns && guns.jammedCount > 0) out.push(guns.jammedCount >= guns.muzzles.length ? 'GUNS JAMMED' : 'GUN JAMMED');
    return out;
  }

  private ignite(): void {
    this.onFire = true;
    this.destroy('fire');
  }

  private destroy(cause: DestroyCause): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cause = cause;
  }
}
