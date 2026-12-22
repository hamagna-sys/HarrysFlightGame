import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Scene, Vector3 } from 'three';
import {
  AMMO_BELTS,
  AMMO_BELT_ORDER,
  bombLoadoutsFor,
  defaultBombLoadoutId,
  defaultLoadout,
  hasCustomLoadout,
  loadLoadout,
  resolveLoadout,
  saveLoadout,
} from '../src/aircraft/loadouts';
import { AIRCRAFT } from '../src/aircraft/specs';
import { ansaldoSVA } from '../src/aircraft/specs/ansaldoSVA';
import { breguet14 } from '../src/aircraft/specs/breguet14';
import { fokkerDVII } from '../src/aircraft/specs/fokkerDVII';
import { gothaGV } from '../src/aircraft/specs/gothaGV';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import { spitfireMkIa } from '../src/aircraft/specs/spitfireMkIa';
import type { AircraftSpec } from '../src/aircraft/types';
import { Battle, type MissionConfig } from '../src/combat/Battle';
import { BulletSystem } from '../src/combat/Bullets';
import { Combatant } from '../src/combat/Combatant';
import { DamageModel, ZONE_HP } from '../src/combat/Damage';
import { Effects } from '../src/combat/Effects';
import { GroundTargetSystem, type FrontlineLayout } from '../src/combat/GroundTargets';
import { FlightModel } from '../src/flight/FlightModel';

const FLAT = { heightAt: () => 50, isWater: () => false };

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mock = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
  Object.defineProperty(globalThis, 'localStorage', { value: mock, configurable: true });
  return mock;
}

function makeTestFrontline(): FrontlineLayout {
  return {
    friendlyBase: { x: -3000, z: 0, name: 'Allied Base' },
    enemyBase: { x: 3000, z: 0, name: 'Enemy Base' },
    balloons: [
      { x: -1600, z: -700, agl: 380, name: 'Allied Balloon', team: 'player' },
      { x: 1600, z: -700, agl: 380, name: 'Enemy Balloon', team: 'enemy' },
    ],
    artillery: [
      { x: 1000, z: 0, team: 'enemy', name: 'Enemy Gun', targetX: -600, targetZ: 0 },
    ],
    depots: [
      { x: 1900, z: -300, team: 'enemy', name: 'Enemy Depot' },
    ],
    aaPits: [
      { x: 1200, z: 200, team: 'enemy' },
    ],
    lanes: [
      {
        id: 'assault',
        name: 'Assault',
        kind: 'assault',
        waypoints: [
          [-2600, 0],
          [0, 0],
          [2600, 0],
        ],
      },
      {
        id: 'convoy',
        name: 'Convoy',
        kind: 'convoy',
        waypoints: [
          [-2600, 500],
          [0, 500],
          [2600, 500],
        ],
      },
    ],
  };
}

function makeFrontlineTargets(): GroundTargetSystem {
  const gt = new GroundTargetSystem(FLAT);
  gt.spawnFrontline(makeTestFrontline(), 2400, 1);
  return gt;
}

function shootPoint(gt: GroundTargetSystem, targetPos: Vector3, damage: number, effects: Effects, ammoBelt?: 'universal' | 'ap' | 'incendiary') {
  const prev = targetPos.clone().add(new Vector3(0, 10, 0));
  const curr = targetPos.clone().add(new Vector3(0, -10, 0));
  return ammoBelt === undefined
    ? gt.testBullet(prev, curr, damage, effects, 'player')
    : gt.testBullet(prev, curr, damage, effects, 'player', ammoBelt);
}

describe('Tier 1 bomb/ordnance loadouts', () => {
  it('every aircraft in AIRCRAFT (60 planes) has valid loadouts, exact default mass parity, and no mutation', () => {
    expect(AIRCRAFT).toHaveLength(60);

    for (const spec of AIRCRAFT) {
      const snapshot = structuredClone(spec);
      const options = bombLoadoutsFor(spec);
      expect(options.length, spec.id).toBeGreaterThanOrEqual(2);

      const ids = options.map((o) => o.id);
      expect(new Set(ids).size, `${spec.id} duplicate loadout ids`).toBe(ids.length);

      const defId = defaultBombLoadoutId(spec);
      expect(ids, `${spec.id} missing default id ${defId}`).toContain(defId);

      const defSel = defaultLoadout(spec);
      expect(defSel).toEqual({ bombId: defId, beltId: 'universal' });
      expect(hasCustomLoadout(spec, defSel)).toBe(false);

      const resolvedDef = resolveLoadout(spec, defSel);
      expect(resolvedDef.mass, `${spec.id} default mass mismatch`).toBe(spec.mass);
      expect(resolvedDef.ammoBelt).toBe('universal');
      expect(resolvedDef.bombs).toEqual(spec.bombs);
      if (spec.bombs) {
        expect(resolvedDef.bombs).not.toBe(spec.bombs);
      }
      expect(resolvedDef).not.toBe(spec);

      for (const opt of options) {
        const resolved = resolveLoadout(spec, { bombId: opt.id, beltId: 'ap' });
        expect(Number.isFinite(resolved.mass) && resolved.mass > 0, `${spec.id}:${opt.id} mass`).toBe(true);
        expect(resolved.ammoBelt).toBe('ap');
        if (opt.bombs) {
          expect(resolved.bombs).toEqual(opt.bombs);
          expect(resolved.bombs).not.toBe(opt.bombs);
          expect(resolved.bombs!.count).toBeGreaterThan(0);
          expect(resolved.bombs!.massKg).toBeGreaterThan(0);
          expect(resolved.bombs!.blastRadius).toBeGreaterThan(0);
          expect(resolved.bombs!.blastDamage).toBeGreaterThan(0);
          expect(resolved.bombs!.releaseCooldown).toBeGreaterThan(0);
        } else {
          expect(resolved.bombs).toBeUndefined();
        }
      }

      // Base spec must remain completely untouched.
      expect(spec).toEqual(snapshot);
    }
  });

  it('WW1 unbombed fighters get 4 x 11 kg Cooper and 2 x 25 kg HE racks with rack mass', () => {
    expect(sopwithCamel.era).toBe('WW1');
    expect(sopwithCamel.bombs).toBeUndefined();

    const opts = bombLoadoutsFor(sopwithCamel);
    expect(opts.map((o) => o.id)).toEqual(['clean', 'light-bombs', 'heavy-bombs']);

    const cooper = resolveLoadout(sopwithCamel, { bombId: 'light-bombs', beltId: 'universal' });
    expect(cooper.bombs).toMatchObject({ count: 4, massKg: 11 });
    expect(cooper.mass).toBe(sopwithCamel.mass + 4 * 11 + 8); // +52 kg

    const he25 = resolveLoadout(sopwithCamel, { bombId: 'heavy-bombs', beltId: 'universal' });
    expect(he25.bombs).toMatchObject({ count: 2, massKg: 25 });
    expect(he25.mass).toBe(sopwithCamel.mass + 2 * 25 + 10); // +60 kg

    const clean = resolveLoadout(sopwithCamel, { bombId: 'clean', beltId: 'universal' });
    expect(clean.bombs).toBeUndefined();
    expect(clean.mass).toBe(sopwithCamel.mass);
  });

  it('WW2 unbombed fighters get 2 x 50 kg and 2 x 110 kg GP racks with rack mass', () => {
    expect(spitfireMkIa.era).toBe('WW2');
    expect(spitfireMkIa.bombs).toBeUndefined();

    const opts = bombLoadoutsFor(spitfireMkIa);
    expect(opts.map((o) => o.id)).toEqual(['clean', 'light-bombs', 'heavy-bombs']);

    const light = resolveLoadout(spitfireMkIa, { bombId: 'light-bombs', beltId: 'universal' });
    expect(light.bombs).toMatchObject({ count: 2, massKg: 50 });
    expect(light.mass).toBe(spitfireMkIa.mass + 2 * 50 + 14); // +114 kg

    const heavy = resolveLoadout(spitfireMkIa, { bombId: 'heavy-bombs', beltId: 'universal' });
    expect(heavy.bombs).toMatchObject({ count: 2, massKg: 110 });
    expect(heavy.mass).toBe(spitfireMkIa.mass + 2 * 110 + 18); // +238 kg
  });

  it('bombed attackers and two-seaters offer Clean (strips bomb mass) plus alternate rack', () => {
    // Breguet 14: 8 x 25 kg -> offers Standard, Clean (-200 kg), Heavy (4 x 50 kg)
    const bregOpts = bombLoadoutsFor(breguet14);
    expect(bregOpts.map((o) => o.id)).toEqual(['default', 'clean', 'heavy']);
    const bregClean = resolveLoadout(breguet14, { bombId: 'clean', beltId: 'universal' });
    expect(bregClean.bombs).toBeUndefined();
    expect(bregClean.mass).toBe(breguet14.mass - 8 * 25);
    const bregHeavy = resolveLoadout(breguet14, { bombId: 'heavy', beltId: 'universal' });
    expect(bregHeavy.bombs).toMatchObject({ count: 4, massKg: 50 });
    expect(bregHeavy.bombs!.blastDamage).toBeGreaterThan(breguet14.bombs!.blastDamage);
    expect(bregHeavy.bombs!.blastRadius).toBeGreaterThan(breguet14.bombs!.blastRadius);
    expect(bregHeavy.mass).toBe(breguet14.mass);

    // Ansaldo SVA: 2 x 25 kg (count < 4) -> offers Standard, Clean (-50 kg), Light (4 x 12.5 kg)
    const svaOpts = bombLoadoutsFor(ansaldoSVA);
    expect(svaOpts.map((o) => o.id)).toEqual(['default', 'clean', 'light']);
    const svaClean = resolveLoadout(ansaldoSVA, { bombId: 'clean', beltId: 'universal' });
    expect(svaClean.bombs).toBeUndefined();
    expect(svaClean.mass).toBe(ansaldoSVA.mass - 2 * 25);
    const svaLight = resolveLoadout(ansaldoSVA, { bombId: 'light', beltId: 'universal' });
    expect(svaLight.bombs).toMatchObject({ count: 4, massKg: 12.5 });
    expect(svaLight.mass).toBe(ansaldoSVA.mass);
  });

  it('heavy bombers offer Standard, Cluster, and Heavy HE without a Clean option', () => {
    expect(gothaGV.planeType).toBe('Bomber');
    const opts = bombLoadoutsFor(gothaGV);
    expect(opts.map((o) => o.id)).toEqual(['default', 'cluster', 'heavy']);
    expect(opts[0].name).toMatch(/^Standard /);
    expect(opts[1].name).toMatch(/^Cluster /);
    expect(opts[2].name).toMatch(/^Heavy HE /);

    const cluster = resolveLoadout(gothaGV, { bombId: 'cluster', beltId: 'universal' });
    expect(cluster.bombs!.count).toBe(gothaGV.bombs!.count * 2);
    expect(cluster.bombs!.massKg).toBe(gothaGV.bombs!.massKg * 0.5);
    expect(cluster.bombs!.blastDamage).toBeLessThan(gothaGV.bombs!.blastDamage);
    expect(cluster.mass).toBe(gothaGV.mass);

    const heavy = resolveLoadout(gothaGV, { bombId: 'heavy', beltId: 'universal' });
    expect(heavy.bombs!.count).toBe(Math.floor(gothaGV.bombs!.count / 2));
    expect(heavy.bombs!.massKg).toBe(gothaGV.bombs!.massKg * 2);
    expect(heavy.bombs!.blastDamage).toBeGreaterThan(gothaGV.bombs!.blastDamage);
    expect(heavy.bombs!.blastRadius).toBeGreaterThan(gothaGV.bombs!.blastRadius);
    expect(heavy.mass).toBe(gothaGV.mass);
  });
});

describe('Tier 2 ammo belts & loadout persistence', () => {
  beforeEach(() => {
    installMemoryLocalStorage();
  });

  it('persists universal, ap, and incendiary selections per aircraft via saveLoadout/loadLoadout', () => {
    expect(AMMO_BELT_ORDER).toEqual(['universal', 'ap', 'incendiary']);
    expect(loadLoadout(sopwithCamel)).toEqual({ bombId: 'clean', beltId: 'universal' });

    for (const beltId of AMMO_BELT_ORDER) {
      const sel = { bombId: 'light-bombs', beltId };
      saveLoadout(sopwithCamel.id, sel);
      expect(loadLoadout(sopwithCamel)).toEqual(sel);
      expect(hasCustomLoadout(sopwithCamel, sel)).toBe(true);
    }

    // Separate plane id stays isolated.
    expect(loadLoadout(spitfireMkIa)).toEqual({ bombId: 'clean', beltId: 'universal' });
    expect(hasCustomLoadout(sopwithCamel, { bombId: 'clean', beltId: 'ap' })).toBe(true);
    expect(hasCustomLoadout(sopwithCamel, { bombId: 'clean', beltId: 'universal' })).toBe(false);
  });

  it('falls back safely on corrupt or invalid localStorage entries and partial/invalid resolveLoadout inputs', () => {
    const key = `hfg.loadout.${sopwithCamel.id}`;

    localStorage.setItem(key, '{not-json');
    expect(loadLoadout(sopwithCamel)).toEqual(defaultLoadout(sopwithCamel));

    localStorage.setItem(key, 'null');
    expect(loadLoadout(sopwithCamel)).toEqual(defaultLoadout(sopwithCamel));

    localStorage.setItem(key, '42');
    expect(loadLoadout(sopwithCamel)).toEqual(defaultLoadout(sopwithCamel));

    localStorage.setItem(key, JSON.stringify({ bombId: 'nonexistent', beltId: 'plasma' }));
    expect(loadLoadout(sopwithCamel)).toEqual(defaultLoadout(sopwithCamel));

    // Preserves valid field while falling back only the invalid one.
    localStorage.setItem(key, JSON.stringify({ bombId: 'nonexistent', beltId: 'incendiary' }));
    expect(loadLoadout(sopwithCamel)).toEqual({ bombId: 'clean', beltId: 'incendiary' });

    localStorage.setItem(key, JSON.stringify({ bombId: 'heavy-bombs', beltId: 'explosive' }));
    expect(loadLoadout(sopwithCamel)).toEqual({ bombId: 'heavy-bombs', beltId: 'universal' });

    // resolveLoadout gracefully handles null/undefined/invalid values.
    const fromNull = resolveLoadout(sopwithCamel, null);
    expect(fromNull.mass).toBe(sopwithCamel.mass);
    expect(fromNull.ammoBelt).toBe('universal');
    expect(fromNull.bombs).toBeUndefined();

    const fromBad = resolveLoadout(sopwithCamel, {
      bombId: 'bogus',
      beltId: 'bogus' as 'universal',
    });
    expect(fromBad.mass).toBe(sopwithCamel.mass);
    expect(fromBad.ammoBelt).toBe('universal');
    expect(fromBad.bombs).toBeUndefined();
  });
});

describe('GroundTargets.testBullet with ammo belts', () => {
  it('applies AP 1.45x to aa/artillery/depot and 0.5 * 1.45 to armored-car, universal baseline matches omitted arg', () => {
    const gt = makeFrontlineTargets();
    const effects = new Effects();
    const baseDmg = 10;

    const aa = gt.aaGuns.find((g) => g.team === 'enemy')!;
    const art = gt.artillery.find((a) => a.team === 'enemy')!;
    const depot = gt.depots.find((d) => d.team === 'enemy')!;
    const car = gt.units.find((u) => u.team === 'enemy' && u.kind === 'armored-car')!;

    // Default (omitted belt) behaves identically to 'universal'.
    const aaBeforeDef = aa.hp;
    shootPoint(gt, aa.position, baseDmg, effects);
    expect(aaBeforeDef - aa.hp).toBeCloseTo(baseDmg, 6);

    const aaBeforeUniv = aa.hp;
    shootPoint(gt, aa.position, baseDmg, effects, 'universal');
    expect(aaBeforeUniv - aa.hp).toBeCloseTo(baseDmg, 6);

    // AP = 1.45x on AA, artillery, depot.
    const aaBeforeAp = aa.hp;
    expect(shootPoint(gt, aa.position, baseDmg, effects, 'ap')?.kind).toBe('aa');
    expect(aaBeforeAp - aa.hp).toBeCloseTo(baseDmg * AMMO_BELTS.ap.armorDamageScale, 6);
    expect(aaBeforeAp - aa.hp).toBeCloseTo(14.5, 6);

    const artBeforeAp = art.hp;
    expect(shootPoint(gt, art.position, baseDmg, effects, 'ap')?.kind).toBe('artillery');
    expect(artBeforeAp - art.hp).toBeCloseTo(baseDmg * 1.45, 6);

    const depotBeforeAp = depot.hp;
    expect(shootPoint(gt, depot.position, baseDmg, effects, 'ap')?.kind).toBe('depot');
    expect(depotBeforeAp - depot.hp).toBeCloseTo(baseDmg * 1.45, 6);

    // Armored car = 0.5 * armorDamageScale.
    const carBeforeUniv = car.hp;
    expect(shootPoint(gt, car.position, baseDmg, effects, 'universal')?.unitKind).toBe('armored-car');
    expect(carBeforeUniv - car.hp).toBeCloseTo(baseDmg * 0.5, 6);

    const carBeforeAp = car.hp;
    expect(shootPoint(gt, car.position, baseDmg, effects, 'ap')?.unitKind).toBe('armored-car');
    expect(carBeforeAp - car.hp).toBeCloseTo(baseDmg * 0.5 * 1.45, 6);

    // Incendiary = 0.9x on armor targets.
    const depotBeforeInc = depot.hp;
    shootPoint(gt, depot.position, baseDmg, effects, 'incendiary');
    expect(depotBeforeInc - depot.hp).toBeCloseTo(baseDmg * 0.9, 6);

    const carBeforeInc = car.hp;
    shootPoint(gt, car.position, baseDmg, effects, 'incendiary');
    expect(carBeforeInc - car.hp).toBeCloseTo(baseDmg * 0.5 * 0.9, 6);
  });

  it('AP deals 10% chip damage to WW1 tanks while Universal and Incendiary ricochet with 0 damage', () => {
    const gt = makeFrontlineTargets();
    const effects = new Effects();
    const tank = gt.units.find((u) => u.team === 'enemy' && u.kind === 'tank')!;
    const hpBefore = tank.hp;

    for (const belt of ['universal', 'incendiary'] as const) {
      const hit = shootPoint(gt, tank.position, 50, effects, belt);
      expect(hit).not.toBeNull();
      expect(hit!.kind).toBe('unit');
      expect(hit!.unitKind).toBe('tank');
      expect(hit!.ricochet).toBe(true);
      expect(hit!.destroyed).toBe(false);
      expect(tank.hp).toBe(hpBefore);
    }

    const apHit = shootPoint(gt, tank.position, 50, effects, 'ap');
    expect(apHit).not.toBeNull();
    expect(apHit!.ricochet).toBeUndefined();
    expect(apHit!.destroyed).toBe(false);
    expect(hpBefore - tank.hp).toBeCloseTo(5, 6);

    // AP can finish off a heavily wounded tank.
    tank.hp = 2;
    const killHit = shootPoint(gt, tank.position, 50, effects, 'ap');
    expect(killHit?.destroyed).toBe(true);
    expect(tank.destroyed).toBe(true);
  });

  it('incendiary deals 1.8x to observation balloons and AP deals 0.85x', () => {
    const gt = makeFrontlineTargets();
    const effects = new Effects();
    const balloon = gt.balloons.find((b) => b.team === 'enemy')!;
    const baseDmg = 10;

    const beforeInc = balloon.hp;
    expect(shootPoint(gt, balloon.position, baseDmg, effects, 'incendiary')?.kind).toBe('balloon');
    expect(beforeInc - balloon.hp).toBeCloseTo(baseDmg * 1.8, 6);

    const beforeAp = balloon.hp;
    expect(shootPoint(gt, balloon.position, baseDmg, effects, 'ap')?.kind).toBe('balloon');
    expect(beforeAp - balloon.hp).toBeCloseTo(baseDmg * 0.85, 6);

    const beforeUniv = balloon.hp;
    expect(shootPoint(gt, balloon.position, baseDmg, effects, 'universal')?.kind).toBe('balloon');
    expect(beforeUniv - balloon.hp).toBeCloseTo(baseDmg, 6);
  });

  it('leaves soft targets (infantry, truck, base) unscaled by ammo belt', () => {
    const gt = makeFrontlineTargets();
    const effects = new Effects();
    const baseDmg = 10;

    const inf = gt.units.find((u) => u.team === 'enemy' && u.kind === 'infantry')!;
    const truck = gt.units.find((u) => u.team === 'enemy' && u.kind === 'truck')!;
    const base = gt.bases.find((b) => b.team === 'enemy')!;

    for (const belt of AMMO_BELT_ORDER) {
      const infBefore = inf.hp;
      shootPoint(gt, inf.position, baseDmg, effects, belt);
      expect(infBefore - inf.hp).toBeCloseTo(baseDmg, 6);

      const truckBefore = truck.hp;
      shootPoint(gt, truck.position, baseDmg, effects, belt);
      expect(truckBefore - truck.hp).toBeCloseTo(baseDmg, 6);

      const baseBefore = base.hp;
      shootPoint(gt, base.position, baseDmg, effects, belt);
      expect(baseBefore - base.hp).toBeCloseTo(baseDmg * 0.65, 6);
    }
  });
});

describe('DamageModel.hit fireRiskScale', () => {
  const makeFm = () => {
    const fm = new FlightModel(sopwithCamel);
    fm.reset(new Vector3(0, 1000, 0), 0, 45, 1);
    return fm;
  };

  it('fuel fire chance scales with AP (0.8x) < Universal (1.0x) < Incendiary (1.75x)', () => {
    // Hit fuel for 50% HP -> after = 0.5 (< HURT 0.75).
    // Base chance = 0.25 * (1 - 0.5) * 1.0 = 0.125
    // AP (0.8) = 0.100 | UNIV (1.0) = 0.125 | INC (1.75) = 0.21875
    const hitFuel = (rngVal: number, scale: number, allowFires = true) => {
      const dm = new DamageModel([0], 1, 0, {});
      dm.hit('fuel', ZONE_HP.fuel * 0.5, makeFm(), () => rngVal, null, 0, allowFires, scale);
      return dm.onFire;
    };

    // Boundary between AP (0.100) and Universal (0.125)
    expect(hitFuel(0.11, AMMO_BELTS.ap.fireRiskScale)).toBe(false);
    expect(hitFuel(0.11, AMMO_BELTS.universal.fireRiskScale)).toBe(true);
    expect(hitFuel(0.11, AMMO_BELTS.incendiary.fireRiskScale)).toBe(true);

    // Boundary between Universal (0.125) and Incendiary (0.21875)
    expect(hitFuel(0.18, AMMO_BELTS.ap.fireRiskScale)).toBe(false);
    expect(hitFuel(0.18, AMMO_BELTS.universal.fireRiskScale)).toBe(false);
    expect(hitFuel(0.18, AMMO_BELTS.incendiary.fireRiskScale)).toBe(true);

    // Above Incendiary ceiling does not ignite; disabled fires never ignite.
    expect(hitFuel(0.25, AMMO_BELTS.incendiary.fireRiskScale)).toBe(false);
    expect(hitFuel(0.0, AMMO_BELTS.incendiary.fireRiskScale, false)).toBe(false);
  });

  it('multi-engine nacelle fire chance scales with fireRiskScale', () => {
    // Hit engine 0 for 50% HP -> after = 0.5 (< 0.55).
    // Base chance = 0.18 * (1 - 0.5) = 0.09
    // AP (0.8) = 0.072 | UNIV (1.0) = 0.09 | INC (1.75) = 0.1575
    const hitNacelle = (rngVal: number, scale: number) => {
      const dm = new DamageModel([-1, 1], 1, 0, {});
      dm.hit('engine', ZONE_HP.engine * 0.5, makeFm(), () => rngVal, null, 0, true, scale);
      return dm.engines[0].onFire;
    };

    // Between AP (0.072) and Universal (0.09)
    expect(hitNacelle(0.08, AMMO_BELTS.ap.fireRiskScale)).toBe(false);
    expect(hitNacelle(0.08, AMMO_BELTS.universal.fireRiskScale)).toBe(true);

    // Between Universal (0.09) and Incendiary (0.1575)
    expect(hitNacelle(0.12, AMMO_BELTS.universal.fireRiskScale)).toBe(false);
    expect(hitNacelle(0.12, AMMO_BELTS.incendiary.fireRiskScale)).toBe(true);

    // Above Incendiary threshold
    expect(hitNacelle(0.18, AMMO_BELTS.incendiary.fireRiskScale)).toBe(false);
  });
});

describe('Battle integration with ammo belts', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('carries ammoBelt from Guns through Bullets', () => {
    const bullets = new BulletSystem();
    const cases: { belt: 'universal' | 'ap' | 'incendiary' | undefined; expected: 'universal' | 'ap' | 'incendiary' }[] = [
      { belt: undefined, expected: 'universal' },
      { belt: 'universal', expected: 'universal' },
      { belt: 'ap', expected: 'ap' },
      { belt: 'incendiary', expected: 'incendiary' },
    ];

    for (const c of cases) {
      const spec: AircraftSpec = c.belt === undefined ? sopwithCamel : resolveLoadout(sopwithCamel, { bombId: 'clean', beltId: c.belt });
      const shooter = new Combatant(spec, 'player');
      shooter.fm.ground = FLAT;
      shooter.fm.reset(new Vector3(0, 500, 0), 0, 45, 0.8);
      bullets.clear();
      shooter.guns!.update(1 / 120, true, shooter, bullets, () => 0.5);
      expect(bullets.bullets.length).toBeGreaterThan(0);
      for (const b of bullets.bullets) {
        expect(b.ammoBelt).toBe(c.expected);
      }
    }
  });

  it('scales airframe vs engine/fuel damage and passes fireRiskScale through Battle.fight', () => {
    const fireIntoZone = (
      belt: 'universal' | 'ap' | 'incendiary',
      zone: 'wing_L' | 'engine' | 'fuel',
      rngValue = 0.99,
    ) => {
      vi.spyOn(Math, 'random').mockReturnValue(rngValue);
      const scene = new Scene();
      const playerSpec = resolveLoadout(sopwithCamel, { bombId: 'clean', beltId: belt });
      const player = new Combatant(playerSpec, 'player');
      player.fm.ground = FLAT;
      player.fm.reset(new Vector3(0, 500, 120), 0, 45, 0.8);

      const battle = new Battle(scene, FLAT, player, fokkerDVII, 1, {}, []);
      battle.reset();
      const target = battle.enemies[0].combatant;
      target.fm.reset(new Vector3(0, 500, 0), 0, 0, 0);
      const hitSpy = vi.spyOn(target.damage, 'hit');

      const zoneBox = target.hitBoxes.find((hb) => hb.zone === zone)!.box;
      const worldCenter = zoneBox.getCenter(new Vector3()).applyQuaternion(target.fm.orientation).add(target.fm.position);
      // Spawn just behind the target center moving +Z across it in one tick (velocity=0 keeps box steady).
      // For wing_L, ray hits wing directly; for engine/fuel it may pierce fuselage first, scaling proportionally.
      battle.bullets.spawn(
        worldCenter.clone().add(new Vector3(0, 0, -0.5)),
        new Vector3(0, 0, 700),
        player,
        10,
        belt,
      );
      battle.fight(1 / 120, false);

      const zoneCall = hitSpy.mock.calls.find((args) => args[0] === zone);
      expect(zoneCall, `expected hit on ${zone} with ${belt}`).toBeDefined();

      return {
        hpLoss: 1 - target.damage.zone(zone),
        passedDamage: zoneCall![1],
        passedFireRiskScale: zoneCall![7],
      };
    };

    // Airframe hit (wing_L) uses airDamageScale: AP 0.9, INC 0.95, UNIV 1.0
    const wingUniv = fireIntoZone('universal', 'wing_L');
    const wingAp = fireIntoZone('ap', 'wing_L');
    const wingInc = fireIntoZone('incendiary', 'wing_L');
    expect(wingAp.hpLoss / wingUniv.hpLoss).toBeCloseTo(AMMO_BELTS.ap.airDamageScale, 4);
    expect(wingInc.hpLoss / wingUniv.hpLoss).toBeCloseTo(AMMO_BELTS.incendiary.airDamageScale, 4);
    expect(wingUniv.passedFireRiskScale).toBe(AMMO_BELTS.universal.fireRiskScale);
    expect(wingAp.passedFireRiskScale).toBe(AMMO_BELTS.ap.fireRiskScale);
    expect(wingInc.passedFireRiskScale).toBe(AMMO_BELTS.incendiary.fireRiskScale);

    // Engine hit uses armorDamageScale: AP 1.45, INC 0.9, UNIV 1.0
    const engUniv = fireIntoZone('universal', 'engine');
    const engAp = fireIntoZone('ap', 'engine');
    const engInc = fireIntoZone('incendiary', 'engine');
    expect(engAp.hpLoss / engUniv.hpLoss).toBeCloseTo(AMMO_BELTS.ap.armorDamageScale, 4);
    expect(engInc.hpLoss / engUniv.hpLoss).toBeCloseTo(AMMO_BELTS.incendiary.armorDamageScale, 4);
    expect(engAp.passedFireRiskScale).toBe(AMMO_BELTS.ap.fireRiskScale);
    expect(engInc.passedFireRiskScale).toBe(AMMO_BELTS.incendiary.fireRiskScale);

    // Fuel hit uses armorDamageScale and passes fireRiskScale through to DamageModel.hit
    const fuelUniv = fireIntoZone('universal', 'fuel');
    const fuelAp = fireIntoZone('ap', 'fuel');
    const fuelInc = fireIntoZone('incendiary', 'fuel');
    expect(fuelAp.passedDamage / fuelUniv.passedDamage).toBeCloseTo(AMMO_BELTS.ap.armorDamageScale, 4);
    expect(fuelInc.passedDamage / fuelUniv.passedDamage).toBeCloseTo(AMMO_BELTS.incendiary.armorDamageScale, 4);
    expect(fuelAp.passedFireRiskScale).toBe(AMMO_BELTS.ap.fireRiskScale);
    expect(fuelInc.passedFireRiskScale).toBe(AMMO_BELTS.incendiary.fireRiskScale);
  });

  it('carries ammoBelt from player Guns through Battle.fight into GroundTargets (AA, balloon, tank ricochet)', () => {
    const frontline = makeTestFrontline();
    const mission: MissionConfig = {
      kind: 'frontline',
      friendly: frontline.friendlyBase,
      enemy: frontline.enemyBase,
      frontline,
    };

    const runGroundShot = (belt: 'universal' | 'ap' | 'incendiary', targetPick: (gt: GroundTargetSystem) => { pos: Vector3; hp: () => number }) => {
      const scene = new Scene();
      const onPlayerHit = vi.fn();
      const playerSpec = resolveLoadout(sopwithCamel, { bombId: 'clean', beltId: belt });
      const player = new Combatant(playerSpec, 'player');
      player.fm.ground = FLAT;
      player.fm.reset(new Vector3(-2500, 900, 0), Math.PI / 2, 45, 0.8);

      const battle = new Battle(scene, FLAT, player, fokkerDVII, 0, { onPlayerHit }, [], mission);
      battle.reset();
      const target = targetPick(battle.groundTargets);
      const hpBefore = target.hp();

      // Position slightly south (+Z) and 4 m above ground level shooting horizontally north (-Z)
      // so Bullets.step does not cull the round against the terrain before GroundTargets.testBullet runs.
      player.fm.reset(target.pos.clone().add(new Vector3(0, 4, 8)), 0, 1, 0.5);
      player.fm.velocity.set(0, 0, 0);

      // Step once with trigger held to emit bullet(s) via Guns -> Bullets, then step until hit.
      battle.fight(1 / 120, true);
      if (battle.bullets.bullets.length > 0) {
        expect(battle.bullets.bullets.every((b) => b.ammoBelt === belt)).toBe(true);
      }
      for (let i = 0; i < 6 && target.hp() === hpBefore && onPlayerHit.mock.calls.length === 0; i++) {
        battle.fight(1 / 120, false);
      }

      return { hpLost: hpBefore - target.hp(), onPlayerHitCalls: onPlayerHit.mock.calls.length };
    };

    const gunDmg = sopwithCamel.guns!.damage;

    // Enemy AA pit hit by AP takes 1.45x gun damage and fires onPlayerHit.
    const aaRes = runGroundShot('ap', (gt) => {
      const aa = gt.aaGuns.find((g) => g.team === 'enemy')!;
      return { pos: aa.position, hp: () => aa.hp };
    });
    expect(aaRes.hpLost).toBeCloseTo(gunDmg * AMMO_BELTS.ap.armorDamageScale, 4);
    expect(aaRes.onPlayerHitCalls).toBeGreaterThanOrEqual(1);

    // Enemy balloon hit by Incendiary takes 1.8x gun damage and fires onPlayerHit.
    const balloonRes = runGroundShot('incendiary', (gt) => {
      const b = gt.balloons.find((x) => x.team === 'enemy')!;
      return { pos: b.position, hp: () => b.hp };
    });
    expect(balloonRes.hpLost).toBeCloseTo(gunDmg * AMMO_BELTS.incendiary.balloonDamageScale, 4);
    expect(balloonRes.onPlayerHitCalls).toBeGreaterThanOrEqual(1);

    // Enemy tank hit by AP deals 10% chip damage and fires onPlayerHit.
    const tankApRes = runGroundShot('ap', (gt) => {
      const t = gt.units.find((u) => u.team === 'enemy' && u.kind === 'tank')!;
      return { pos: t.position, hp: () => t.hp };
    });
    expect(tankApRes.hpLost).toBeCloseTo(gunDmg * 0.1, 4);
    expect(tankApRes.onPlayerHitCalls).toBeGreaterThanOrEqual(1);

    // Enemy tank hit by Universal still ricochets with 0 damage and suppresses onPlayerHit.
    const tankUnivRes = runGroundShot('universal', (gt) => {
      const t = gt.units.find((u) => u.team === 'enemy' && u.kind === 'tank')!;
      return { pos: t.position, hp: () => t.hp };
    });
    expect(tankUnivRes.hpLost).toBe(0);
    expect(tankUnivRes.onPlayerHitCalls).toBe(0);
  });
});
