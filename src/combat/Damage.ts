import { HIT_ZONES, type HitZone } from '../aircraft/model/contract';
import type { FlightModel } from '../flight/FlightModel';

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

/**
 * Arcade damage: each zone has hit points. Losing one has a consequence:
 * engine -> no power, pilot -> out of control, fuel -> fire, wing -> it folds,
 * tail -> no pitch control, fuselage -> breaks up. Any of these but the engine
 * shoots the aircraft down; a dead engine leaves you gliding.
 */
export class DamageModel {
  /** Remaining health of each zone, 0..1. */
  readonly health = new Map<HitZone, number>();
  destroyed = false;
  cause: DestroyCause | null = null;
  onFire = false;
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
    this.destroyedTime = 0;
  }

  get engine(): number {
    return this.health.get('engine')!;
  }

  /** Apply one hit. `rng` in 0..1 decides lucky shots (e.g. a fuel tank catching fire early). */
  hit(zone: HitZone, damage: number, fm: FlightModel, rng: () => number): void {
    const before = this.health.get(zone)!;
    let after = before - damage / ZONE_HP[zone];
    if (after < 1e-6) after = 0; // 7 x 1/7 must reach exactly zero
    this.health.set(zone, after);

    // Engine: power fades with damage and stops at zero.
    fm.powerFactor = this.engine <= 0 ? 0 : 0.35 + 0.65 * this.engine;

    if (zone === 'fuel' && after < 0.6 && rng() < 0.12) this.ignite();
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

  update(dt: number): void {
    if (this.destroyed) this.destroyedTime += dt;
  }

  /** Damaged zones worth showing to the player, worst first. */
  damagedZones(threshold = 0.75): [HitZone, number][] {
    return [...this.health].filter(([, h]) => h < threshold).sort((a, b) => a[1] - b[1]);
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
