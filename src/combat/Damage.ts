import { HIT_ZONES, type HitZone } from '../aircraft/model/contract';
import type { DamageProtection } from '../aircraft/types';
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
  gunner: 50,
};

export type DestroyCause = 'engine' | 'pilot' | 'fire' | 'wing' | 'tail' | 'airframe';

/** Below this health a part starts to matter (smoke, leaks, wounds). */
const HURT = 0.75;

export interface EngineState {
  /** Remaining health 0..1. */
  health: number;
  /** Independent engine fire (burns down this engine's health over time). */
  onFire: boolean;
  /** Lateral side in aircraft frame: -1 = left (-X), +1 = right (+X), 0 = centre. */
  side: number;
}

export interface GunnerDamageState {
  /** Remaining health 0..1 (0 = gunner knocked out). */
  health: number;
}

/**
 * Arcade damage. Each zone has hit points and gets gradually worse as it is shot up:
 *
 *   engine    less power, then misfires; at zero it stops (you glide). Multi-engine aircraft
 *             track each engine independently so one can smoke, burn, or fail while pulling
 *             the nose toward the dead side (asymmetric thrust). Hits can jam a synchronised gun.
 *   wings     less lift on that side (the aircraft pulls towards it), weaker ailerons,
 *             earlier stall, more drag. At zero the wing folds.
 *   tail      weaker elevator and rudder; the elevator can jam. At zero: out of control.
 *   fuselage  more drag (slower). At zero it breaks up.
 *   fuel      leaks, and the more it's holed the likelier it catches fire. A fuel fire burns
 *             through the airframe over several seconds unless the pilot cuts throttle and dives
 *             fast enough to blow it out.
 *   pilot     wounded: slow, shaky aim. At zero: killed.
 *   gunner    wounded: slow, wild defensive fire. At zero: gunner knocked out (plane flies on).
 */
export class DamageModel {
  /** Remaining health of each zone, 0..1. */
  readonly health = new Map<HitZone, number>();
  /** Per-engine state (length 1 for single-engine planes, 2+ for multi-engine bombers). */
  readonly engines: EngineState[] = [];
  /** Per-gunner state (empty for single-seaters, 1+ for two-seaters and bombers). */
  readonly gunners: GunnerDamageState[] = [];
  /** Resolved per-system protection multipliers (crew, engine, fuel, fireRisk). */
  readonly protection: Required<DamageProtection>;
  destroyed = false;
  cause: DestroyCause | null = null;
  onFire = false;
  /** Progress (0..1) toward blowing out a fuel fire by diving with throttle cut. */
  fireExtinguish = 0;
  elevatorJammed = false;
  /** Seconds since the aircraft was destroyed. */
  destroyedTime = 0;

  /**
   * @param engineSides lateral side of each engine (-1 left, 0 centre, 1 right).
   * @param toughness structural airframe toughness (wings, tail, fuselage; default 1).
   * @param gunnerCount number of defensive gunner stations (0 for single-seaters).
   * @param protection optional per-system protection (crew armour, engine, fuel, fireRisk).
   */
  constructor(
    engineSides: readonly number[] = [0],
    readonly toughness = 1,
    gunnerCount = 0,
    protection: DamageProtection = {},
  ) {
    this.protection = {
      crew: protection.crew ?? 1,
      engine: protection.engine ?? Math.max(0.85, Math.min(1.4, 1 + (toughness - 1) * 0.5)),
      fuel: protection.fuel ?? 1,
      fireRisk: protection.fireRisk ?? 1,
    };
    const sides = engineSides.length > 0 ? engineSides : [0];
    for (const side of sides) this.engines.push({ health: 1, onFire: false, side });
    for (let i = 0; i < gunnerCount; i++) this.gunners.push({ health: 1 });
    this.reset();
  }

  reset(): void {
    for (const z of HIT_ZONES) this.health.set(z, 1);
    for (const eng of this.engines) {
      eng.health = 1;
      eng.onFire = false;
    }
    for (const g of this.gunners) g.health = 1;
    this.destroyed = false;
    this.cause = null;
    this.onFire = false;
    this.fireExtinguish = 0;
    this.elevatorJammed = false;
    this.destroyedTime = 0;
  }

  /** Effective damage divisor for a specific hit zone. */
  zoneToughness(zone: HitZone): number {
    switch (zone) {
      case 'pilot':
      case 'gunner':
        return this.protection.crew;
      case 'engine':
        return this.protection.engine;
      case 'fuel':
        return this.protection.fuel;
      default:
        return this.toughness;
    }
  }

  zone(z: HitZone): number {
    return this.health.get(z)!;
  }

  get engine(): number {
    return this.zone('engine');
  }

  /** Effective power factor (0..1) of a single engine. */
  enginePower(index: number): number {
    const e = this.engines[index]?.health ?? this.engine;
    return e <= 0 ? 0 : 0.35 + 0.65 * e;
  }

  /** Effective power factors for every engine (used by ModelAnimator to stop dead propellers). */
  enginePowers(): number[] {
    return this.engines.map((_, i) => this.enginePower(i));
  }

  /** 0 = fine, 1 = as badly wounded as you can be and still fly. */
  get pilotWound(): number {
    return Math.max(0, (HURT - this.zone('pilot')) / HURT);
  }

  /** Remaining health (0..1) of a specific defensive gunner station. */
  gunnerHealth(index = 0): number {
    if (this.gunners.length === 0) return this.zone('gunner');
    const idx = Math.max(0, Math.min(this.gunners.length - 1, index));
    return this.gunners[idx].health;
  }

  /** True when the gunner at `index` is still able to operate their gun. */
  gunnerAlive(index = 0): boolean {
    return this.gunnerHealth(index) > 0;
  }

  /** 0 = fine, 1 = badly wounded or knocked out. */
  gunnerWound(index = 0): number {
    const h = this.gunnerHealth(index);
    return Math.max(0, (HURT - h) / HURT);
  }

  /** True if at least one defensive gunner is still alive. */
  get anyGunnerAlive(): boolean {
    return this.gunners.length > 0 ? this.gunners.some((g) => g.health > 0) : this.zone('gunner') > 0;
  }

  get fuelLeak(): boolean {
    return this.zone('fuel') < HURT && !this.onFire;
  }

  /**
   * Apply one hit. `rng` (0..1) decides the luck of it: fires, jams.
   * `guns` is the aircraft's guns, which engine hits can jam (for synchronised tractor guns).
   * `partIndex` targets a specific engine or gunner station on multi-engine / multi-gunner aircraft (defaults to 0).
   */
  hit(
    zone: HitZone,
    damage: number,
    fm: FlightModel,
    rng: () => number,
    guns?: GunBattery | null,
    partIndex = 0,
    allowJamsAndFires = true,
    fireRiskScale = 1,
  ): void {
    damage /= this.zoneToughness(zone);
    if (zone === 'engine') {
      const idx = Math.max(0, Math.min(this.engines.length - 1, partIndex));
      const eng = this.engines[idx];
      let after = eng.health - damage / ZONE_HP.engine;
      if (after < 1e-6) after = 0;
      eng.health = after;
      // Multi-engine nacelles can catch fire independently without instantly killing the whole airframe.
      if (allowJamsAndFires && this.engines.length > 1 && after > 0 && after < 0.55 && rng() < 0.18 * (1 - after) * fireRiskScale) {
        eng.onFire = true;
      }
      // Only synchronised guns (firing through the propeller via interrupter gear) jam on engine hits.
      if (allowJamsAndFires && guns && guns.spec.synchronised !== false && rng() < 0.08) guns.jamOne();
      this.syncAggregateEngine();
      this.applyTo(fm);
      return;
    }

    if (zone === 'gunner') {
      if (this.gunners.length > 0) {
        if (partIndex < 0) {
          for (const g of this.gunners) {
            let after = g.health - damage / ZONE_HP.gunner;
            if (after < 1e-6) after = 0;
            g.health = after;
          }
        } else {
          const idx = Math.max(0, Math.min(this.gunners.length - 1, partIndex));
          let after = this.gunners[idx].health - damage / ZONE_HP.gunner;
          if (after < 1e-6) after = 0;
          this.gunners[idx].health = after;
        }
        this.syncAggregateGunner();
      } else {
        let after = this.zone('gunner') - damage / ZONE_HP.gunner;
        if (after < 1e-6) after = 0;
        this.health.set('gunner', after);
      }
      return;
    }

    const before = this.zone(zone);
    let after = before - damage / ZONE_HP[zone];
    if (after < 1e-6) after = 0; // 7 x 1/7 must reach exactly zero
    this.health.set(zone, after);

    if (allowJamsAndFires && zone === 'fuel' && after < HURT && !this.onFire) {
      const fireChance = Math.min(0.85, 0.25 * (1 - after) * this.protection.fireRisk * fireRiskScale);
      if (rng() < fireChance) this.ignite();
    }
    if (zone === 'tail' && after < 0.4 && rng() < 0.15) this.elevatorJammed = true;
    this.applyTo(fm);

    if (after > 0 || before <= 0) return;
    switch (zone) {
      case 'pilot':
        this.destroy('pilot');
        break;
      case 'fuel':
        if (allowJamsAndFires) this.ignite();
        else this.destroy('airframe');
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

  private syncAggregateEngine(): void {
    const avg = this.engines.reduce((sum, e) => sum + e.health, 0) / this.engines.length;
    this.health.set('engine', avg < 1e-6 ? 0 : avg);
  }

  private syncAggregateGunner(): void {
    if (this.gunners.length === 0) return;
    const avg = this.gunners.reduce((sum, g) => sum + g.health, 0) / this.gunners.length;
    this.health.set('gunner', avg < 1e-6 ? 0 : avg);
  }

  /** Push the current damage into the flight model. */
  applyTo(fm: FlightModel): void {
    const n = this.engines.length;
    let powerSum = 0;
    let asymSum = 0;
    let maxRough = 0;
    for (let i = 0; i < n; i++) {
      const p = this.enginePower(i);
      const h = this.engines[i].health;
      powerSum += p;
      asymSum += this.engines[i].side * p;
      if (h > 0 && h < HURT) {
        maxRough = Math.max(maxRough, 0.6 * (1 - h / HURT));
      }
    }
    fm.powerFactor = powerSum / n;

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
    d.engineRough = maxRough;
    // On a twin (sides -1, +1), losing the left engine gives asymSum = +1 -> asymmetricThrust = +1 (nose pulls left).
    d.asymmetricThrust = n > 1 ? asymSum / (n * 0.5) : 0;
  }

  update(dt: number, fm?: FlightModel): void {
    if (this.destroyed) this.destroyedTime += dt;
    let burned = false;

    for (const eng of this.engines) {
      if (eng.onFire && eng.health > 0) {
        eng.health = Math.max(0, eng.health - dt * 0.06);
        burned = true;
      }
    }

    if (this.onFire && !this.destroyed) {
      // Cutting throttle and diving fast can blow out a fuel fire before it destroys the airframe.
      if (fm) {
        const engineOff = fm.throttle <= 0.15 || fm.powerFactor <= 0;
        const diveRef = fm.spec.cruiseSpeed * 1.15;
        if (engineOff && fm.ias >= diveRef) {
          const speedBonus = Math.min(2.0, fm.ias / diveRef);
          const extinguishTime = Math.max(1.8, 3.5 * Math.sqrt(this.protection.fireRisk));
          this.fireExtinguish += (dt * speedBonus) / extinguishTime;
          if (this.fireExtinguish >= 1) {
            this.onFire = false;
            this.fireExtinguish = 0;
          }
        } else {
          this.fireExtinguish = Math.max(0, this.fireExtinguish - dt * 0.25);
        }
      }

      if (this.onFire) {
        const intensity = this.zone('fuel') <= 0 ? 1.35 : 1.0;
        const structScale = intensity / Math.sqrt(this.toughness);
        const body = Math.max(0, this.zone('fuselage') - 0.125 * structScale * dt);
        const fuel = Math.max(0, this.zone('fuel') - 0.08 * dt);
        const wl = Math.max(0, this.zone('wing_L') - 0.035 * structScale * dt);
        const wr = Math.max(0, this.zone('wing_R') - 0.035 * structScale * dt);
        this.health.set('fuselage', body);
        this.health.set('fuel', fuel);
        this.health.set('wing_L', wl);
        this.health.set('wing_R', wr);
        if (this.engines.length === 1 && this.engines[0].health > 0) {
          this.engines[0].health = Math.max(0, this.engines[0].health - 0.07 * dt);
        }
        burned = true;

        if (body <= 0 || wl <= 0 || wr <= 0) {
          if (wl <= 0) fm?.failStructure(-1);
          else if (wr <= 0) fm?.failStructure(1);
          this.destroy('fire');
        }
      }
    }

    if (burned) {
      this.syncAggregateEngine();
      if (fm) this.applyTo(fm);
    }
  }

  /** Damaged zones worth showing to the player, worst first. */
  damagedZones(threshold = 0.75): [HitZone, number][] {
    return [...this.health].filter(([, h]) => h < threshold).sort((a, b) => a[1] - b[1]);
  }

  /** Short status lines for the HUD, most serious first. */
  statusLines(guns?: GunBattery | null): string[] {
    const out: string[] = [];
    if (this.onFire) {
      out.push('ON FIRE');
      if (!this.destroyed) out.push('CUT THROTTLE & DIVE');
    }
    if (this.engines.length > 1) {
      this.engines.forEach((eng, i) => {
        const tag = eng.side < 0 ? `ENG ${i + 1} (L)` : eng.side > 0 ? `ENG ${i + 1} (R)` : `ENG ${i + 1}`;
        if (eng.onFire) out.push(`${tag} FIRE`);
        if (eng.health <= 0) out.push(`${tag} DEAD`);
        else if (eng.health < HURT) out.push(`${tag} ROUGH`);
      });
    } else {
      if (this.engine <= 0) out.push('ENGINE DEAD');
      else if (this.engine < HURT) out.push('ENGINE ROUGH');
    }
    if (this.elevatorJammed) out.push('ELEVATOR JAMMED');
    if (this.pilotWound > 0) out.push('PILOT WOUNDED');
    if (this.gunners.length === 1) {
      if (!this.gunnerAlive(0)) out.push('GUNNER KILLED');
      else if (this.gunnerWound(0) > 0) out.push('GUNNER WOUNDED');
    } else if (this.gunners.length > 1) {
      this.gunners.forEach((g, i) => {
        if (g.health <= 0) out.push(`GUNNER ${i + 1} KILLED`);
        else if (g.health < HURT) out.push(`GUNNER ${i + 1} WOUNDED`);
      });
    }
    if (this.fuelLeak) out.push('FUEL LEAK');
    if (guns && guns.jammedCount > 0) out.push(guns.jammedCount >= guns.muzzles.length ? 'GUNS JAMMED' : 'GUN JAMMED');
    return out;
  }

  private ignite(): void {
    this.onFire = true;
    this.fireExtinguish = 0;
  }

  private destroy(cause: DestroyCause): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cause = cause;
  }
}
