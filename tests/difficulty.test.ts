import { beforeEach, describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import { albatrosDV } from '../src/aircraft/specs/albatrosDV';
import { gothaGV } from '../src/aircraft/specs/gothaGV';
import { se5a } from '../src/aircraft/specs/se5a';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import { Battle, type MissionConfig } from '../src/combat/Battle';
import { BulletSystem } from '../src/combat/Bullets';
import { Combatant } from '../src/combat/Combatant';
import { FlightModel } from '../src/flight/FlightModel';
import {
  buildDifficultySettings,
  chooseDifficulty,
  DEFAULT_DIFFICULTY,
  DIFFICULTY_PRESETS,
  hasCustomRealism,
  saveDifficulty,
  saveRealism,
} from '../src/world/difficulty';

const flatGround = { heightAt: () => 20, isWater: () => false };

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

describe('Difficulty presets and realism toggles', () => {
  beforeEach(() => {
    installMemoryLocalStorage();
  });

  it('keeps Veteran exactly equal to the baseline balance and defaults', () => {
    const vet = DIFFICULTY_PRESETS.veteran;
    expect(DEFAULT_DIFFICULTY.preset).toBe('veteran');
    expect(vet.enemySkill).toBe(0.5);
    expect(vet.allySkill).toBe(0.5);
    expect(vet.gunnerSkill).toBe(1.0);
    expect(vet.playerDamageScale).toBe(1.0);
    expect(vet.aaScale).toBe(1.0);
    expect(vet.defaultRealism).toEqual({
      infiniteAmmo: false,
      leadIndicator: true,
      failuresAndSpins: true,
      jamsAndFires: true,
    });
  });

  it('scales presets cleanly from Rookie to Veteran to Ace', () => {
    const { rookie, veteran, ace } = DIFFICULTY_PRESETS;
    expect(rookie.enemySkill).toBeLessThan(veteran.enemySkill);
    expect(veteran.enemySkill).toBeLessThan(ace.enemySkill);
    expect(rookie.gunnerSkill).toBeLessThan(veteran.gunnerSkill);
    expect(veteran.gunnerSkill).toBeLessThan(ace.gunnerSkill);
    expect(rookie.playerDamageScale).toBeLessThan(veteran.playerDamageScale);
    expect(veteran.playerDamageScale).toBeLessThan(ace.playerDamageScale);
    expect(rookie.aaScale).toBeLessThan(veteran.aaScale);
    expect(veteran.aaScale).toBeLessThan(ace.aaScale);
    expect(rookie.defaultRealism.infiniteAmmo).toBe(true);
    expect(rookie.defaultRealism.failuresAndSpins).toBe(false);
    expect(rookie.defaultRealism.jamsAndFires).toBe(false);
    expect(ace.defaultRealism.leadIndicator).toBe(false);
  });

  it('persists preset and custom realism overrides, with URL param overriding storage', () => {
    expect(chooseDifficulty(new URLSearchParams())).toEqual(DEFAULT_DIFFICULTY);

    saveDifficulty('rookie');
    saveRealism({
      infiniteAmmo: false,
      leadIndicator: true,
      failuresAndSpins: false,
      jamsAndFires: false,
    });
    const loaded = chooseDifficulty(new URLSearchParams());
    expect(loaded.preset).toBe('rookie');
    expect(loaded.realism.infiniteAmmo).toBe(false);
    expect(hasCustomRealism(loaded)).toBe(true);

    const urlOverride = chooseDifficulty(new URLSearchParams('difficulty=ace'));
    expect(urlOverride.preset).toBe('ace');
    expect(urlOverride.realism).toEqual(DIFFICULTY_PRESETS.ace.defaultRealism);
    expect(hasCustomRealism(urlOverride)).toBe(false);
  });

  it('supports infinite ammo on fixed forward guns and defensive turrets', () => {
    const shooter = new Combatant(se5a, 'player');
    shooter.fm.ground = flatGround;
    shooter.fm.reset(new Vector3(0, 500, 0), 0, se5a.cruiseSpeed, 0.8);
    const bullets = new BulletSystem();
    const startAmmo = shooter.guns!.ammo;

    shooter.guns!.update(0.2, true, shooter, bullets, () => 0.5, true);
    expect(bullets.bullets.length).toBeGreaterThan(0);
    expect(shooter.guns!.ammo).toBe(startAmmo);

    const finiteCount = bullets.bullets.length;
    shooter.guns!.update(0.2, true, shooter, bullets, () => 0.5, false);
    expect(bullets.bullets.length).toBeGreaterThan(finiteCount);
    expect(shooter.guns!.ammo).toBeLessThan(startAmmo);

    const bomber = new Combatant(gothaGV, 'player');
    bomber.fm.ground = flatGround;
    bomber.fm.reset(new Vector3(0, 500, 0), 0, 35, 0.8);
    const gStart = bomber.gunners!.ammo;
    const rearAim = new Vector3(0, 0, 1);
    bomber.gunners!.update(0.25, bomber, [], bullets, () => 0.5, 0, true, rearAim, 1, true);
    expect(bomber.gunners!.ammo).toBe(gStart);
  });

  it('suppresses synchroniser jams and fires when jamsAndFires is disabled', () => {
    const c = new Combatant(sopwithCamel, 'player');
    c.fm.ground = flatGround;
    c.fm.reset(new Vector3(0, 500, 0), 0, sopwithCamel.cruiseSpeed, 0.8);

    // Engine hits with rng=0 would normally jam a synchronised gun immediately.
    c.damage.hit('engine', 15, c.fm, () => 0, c.guns, 0, false);
    expect(c.guns!.jammedCount).toBe(0);

    // Fuel hits with rng=0 would normally ignite a fire immediately.
    c.damage.hit('fuel', 20, c.fm, () => 0, c.guns, 0, false);
    expect(c.damage.onFire).toBe(false);

    // Even a lethal fuel hit destroys the airframe without igniting a fire.
    c.damage.hit('fuel', 100, c.fm, () => 0, c.guns, 0, false);
    expect(c.damage.onFire).toBe(false);
    expect(c.damage.destroyed).toBe(true);

    // With default Veteran behavior (allowJamsAndFires = true), rng=0 jams the gun and ignites fuel.
    const vet = new Combatant(sopwithCamel, 'player');
    vet.fm.ground = flatGround;
    vet.fm.reset(new Vector3(0, 500, 0), 0, sopwithCamel.cruiseSpeed, 0.8);
    vet.damage.hit('engine', 15, vet.fm, () => 0, vet.guns, 0, true);
    expect(vet.guns!.jammedCount).toBe(1);
    vet.damage.hit('fuel', 20, vet.fm, () => 0, vet.guns, 0, true);
    expect(vet.damage.onFire).toBe(true);
  });

  it('suppresses overspeed structural failure and snap-spin when allowFailuresAndSpins is false', () => {
    const vne = sopwithCamel.overspeed!.vne;
    const fmSafe = new FlightModel(sopwithCamel);
    fmSafe.ground = flatGround;
    fmSafe.allowFailuresAndSpins = false;
    fmSafe.reset(new Vector3(0, 100, 0), 0, vne * 1.4, 1);

    for (let i = 0; i < 60; i++) {
      fmSafe.step(1 / 120, { pitch: 0, roll: 0, yaw: 0, throttle: 1, wep: false, airbrake: false });
    }
    expect(fmSafe.overspeedRatio).toBeGreaterThan(1);
    expect(fmSafe.structuralFailure).toBe(false);
    expect(fmSafe.stress).toBe(0);

    // Positive control: with allowFailuresAndSpins = true, overspeed stress accumulates.
    const fmReal = new FlightModel(sopwithCamel);
    fmReal.ground = flatGround;
    fmReal.allowFailuresAndSpins = true;
    fmReal.reset(new Vector3(0, 100, 0), 0, vne * 1.4, 1);
    for (let i = 0; i < 60; i++) {
      fmReal.step(1 / 120, { pitch: 0, roll: 0, yaw: 0, throttle: 1, wep: false, airbrake: false });
    }
    expect(fmReal.stress).toBeGreaterThan(0);

    // Slow banked turn with power on should not enter a snap-spin.
    fmSafe.reset(new Vector3(0, 1200, 0), 0, (sopwithCamel.snapSpin?.belowSpeed ?? 28) - 4, 1);
    for (let i = 0; i < 180; i++) {
      fmSafe.step(1 / 120, { pitch: 1, roll: 1, yaw: 0.5, throttle: 1, wep: false, airbrake: false });
    }
    expect(fmSafe.spinning).toBe(false);
    expect(fmSafe.spinRate).toBe(0);
  });

  it('scales AI gunner engagement range between Rookie and Ace', () => {
    const bullets = new BulletSystem();
    const targetPos = new Vector3(0, 500, 340); // Inside Veteran (360 m) & Ace (396 m), outside Rookie (324 m)

    const run = (skill: number) => {
      const bomber = new Combatant(gothaGV, 'enemy');
      bomber.fm.ground = flatGround;
      bomber.fm.reset(new Vector3(0, 500, 0), 0, 0, 0);
      const target = new Combatant(se5a, 'player');
      target.fm.ground = flatGround;
      target.fm.reset(targetPos.clone(), 0, 0, 0);
      const before = bomber.gunners!.ammo;
      for (let i = 0; i < 30; i++) {
        bomber.gunners!.update(1 / 30, bomber, [target], bullets, () => 0.5, -1, false, undefined, skill);
      }
      return bomber.gunners!.stations.some((s) => s.tracking !== null) || bomber.gunners!.ammo < before;
    };

    expect(run(DIFFICULTY_PRESETS.rookie.gunnerSkill)).toBe(false);
    expect(run(DIFFICULTY_PRESETS.ace.gunnerSkill)).toBe(true);
  });

  it('wires enemySkill, allySkill, playerDamageScale, and live setDifficulty() in Battle', () => {
    const scene = new Scene();
    const player = new Combatant(se5a, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 540, 2550), 0, se5a.cruiseSpeed, 0.8);
    const mission: MissionConfig = {
      kind: 'raid-escort',
      friendly: { x: 0, z: 3000, name: 'Allied Base' },
      enemy: { x: 0, z: -3000, name: 'Enemy Base' },
    };

    const rookie = buildDifficultySettings('rookie');
    const battle = new Battle(scene, flatGround, player, albatrosDV, 5, {}, [], mission, rookie);
    battle.reset();

    for (const e of battle.enemies) {
      if (e.fighterPilot) expect(e.fighterPilot.skill).toBe(DIFFICULTY_PRESETS.rookie.enemySkill);
    }
    for (const a of battle.allies) {
      if (a.fighterPilot) expect(a.fighterPilot.skill).toBe(DIFFICULTY_PRESETS.rookie.allySkill);
    }

    const ace = buildDifficultySettings('ace');
    battle.setDifficulty(ace);
    for (const e of battle.enemies) {
      if (e.fighterPilot) expect(e.fighterPilot.skill).toBe(DIFFICULTY_PRESETS.ace.enemySkill);
    }
    for (const a of battle.allies) {
      if (a.fighterPilot) expect(a.fighterPilot.skill).toBe(DIFFICULTY_PRESETS.ace.allySkill);
    }

    // Verify playerDamageScale on incoming bullet hits.
    const checkDamage = (settings = rookie) => {
      const p = new Combatant(se5a, 'player');
      p.fm.ground = flatGround;
      p.fm.reset(new Vector3(0, 500, 0), 0, 0, 0);
      const b = new Battle(new Scene(), flatGround, p, albatrosDV, 1, {}, [], null, settings);
      const e = b.spawnEnemy(0);
      b.bullets.spawn(new Vector3(0, 500, -4), new Vector3(0, 0, 800), e, 20);
      b.fight(0.02, false);
      let totalLost = 0;
      for (const h of p.damage.health.values()) totalLost += 1 - h;
      return totalLost;
    };
    const rookieDmg = checkDamage(rookie);
    const aceDmg = checkDamage(ace);
    expect(rookieDmg).toBeGreaterThan(0);
    expect(aceDmg).toBeGreaterThan(rookieDmg * 2);
  });
});
