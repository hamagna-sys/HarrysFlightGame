import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import { bf109E } from '../src/aircraft/specs/bf109E';
import { gothaGV } from '../src/aircraft/specs/gothaGV';
import { handleyPageO400 } from '../src/aircraft/specs/handleyPageO400';
import { se5a } from '../src/aircraft/specs/se5a';
import { spadXIII } from '../src/aircraft/specs/spadXIII';
import { spitfireMkIa } from '../src/aircraft/specs/spitfireMkIa';
import { Battle, type MissionConfig } from '../src/combat/Battle';
import { Combatant, type Team } from '../src/combat/Combatant';

const flatGround = { heightAt: () => 20, isWater: () => false };

function missionCfg(kind: MissionConfig['kind']): MissionConfig {
  return {
    kind,
    friendly: { x: 0, z: 3000, name: 'Allied Base' },
    enemy: { x: 0, z: -3000, name: 'Enemy Base' },
  };
}

describe('Raid / Escort mission', () => {
  it('spawns a defended enemy base, 3 Allied bombers + 3 escorts, and 5 enemy interceptors (fighter player)', () => {
    const scene = new Scene();
    const player = new Combatant(se5a, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 540, 2550), 0, se5a.cruiseSpeed, 0.8);

    const battle = new Battle(scene, flatGround, player, spadXIII, 5, {}, [], missionCfg('raid-escort'));
    battle.reset();

    expect(battle.groundTargets.bases).toHaveLength(1);
    expect(battle.groundTargets.baseFor('enemy')).toBeDefined();
    expect(battle.groundTargets.baseFor('player')).toBeUndefined();
    expect(battle.groundTargets.aaGuns.filter((g) => g.team === 'enemy')).toHaveLength(3);

    expect(battle.alliedBombersTotal).toBe(3);
    expect(battle.alliedBombersAlive).toBe(3);
    expect(battle.allies.filter((a) => a.role === 'bomber')).toHaveLength(3);
    expect(battle.allies.filter((a) => a.role === 'fighter' && a.escort)).toHaveLength(3);
    expect(battle.enemies.filter((e) => e.role === 'fighter')).toHaveLength(5);
    expect(battle.enemies.filter((e) => e.role === 'bomber')).toHaveLength(0);
    expect(battle.enemyFighterReserves).toBe(3);

    for (let i = 0; i < 30; i++) {
      battle.think(1 / 60);
      battle.fly(1 / 60);
      battle.fight(1 / 60, false);
    }
    battle.update(1 / 60, 1, true);
  });

  it('spawns 2 AI wingmen bombers + 3 escorts when the player flies a heavy bomber (3 bombers total)', () => {
    const scene = new Scene();
    const player = new Combatant(handleyPageO400, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 480, 2630), 0, 38, 0.8);

    const battle = new Battle(scene, flatGround, player, spadXIII, 5, {}, [], missionCfg('raid-escort'));
    battle.reset();

    expect(battle.alliedBombersTotal).toBe(3);
    expect(battle.alliedBombersAlive).toBe(3);
    expect(battle.allies.filter((a) => a.role === 'bomber')).toHaveLength(2);

    const allyEscorts = battle.allies.filter((a) => a.role === 'fighter' && a.escort);
    expect(allyEscorts).toHaveLength(3);
    // Escort 0 covers the player lead bomber when no enemy is close.
    allyEscorts[0].combatant.fm.reset(new Vector3(-120, 540, 2580), 0, 40, 0.7);
    for (let i = 0; i < 60; i++) {
      battle.think(1 / 60);
      battle.fly(1 / 60);
    }
    expect(allyEscorts[0].combatant.aircraft.controls.throttle).toBeLessThan(0.95);
    expect(allyEscorts[0].combatant.fm.position.distanceTo(player.fm.position)).toBeLessThan(400);
  });

  it('destroys the enemy base via bombs, fires onBaseDestroyed, and triggers onAlliedBombersLost if all bombers fall', () => {
    const scene = new Scene();
    const player = new Combatant(handleyPageO400, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 480, 2630), 0, 38, 0.8);

    const destroyedBases: Team[] = [];
    let bombersLost = 0;
    const battle = new Battle(
      scene,
      flatGround,
      player,
      spadXIII,
      5,
      {
        onBaseDestroyed: (team) => destroyedBases.push(team),
        onAlliedBombersLost: () => bombersLost++,
      },
      [],
      missionCfg('raid-escort'),
    );
    battle.reset();

    // If all 3 Allied bombers (player + 2 AI wingmen) are destroyed, onAlliedBombersLost fires once.
    player.damage.hit('pilot', 100, player.fm, () => 0.5);
    for (const a of battle.allies) {
      if (a.role === 'bomber') a.combatant.damage.hit('pilot', 100, a.combatant.fm, () => 0.5);
    }
    battle.fight(1 / 60, false);
    expect(battle.alliedBombersAlive).toBe(0);
    expect(bombersLost).toBe(1);

    // Fresh reset: bombing the enemy base destroys it and fires onBaseDestroyed('enemy').
    battle.reset();
    const enemyBase = battle.groundTargets.baseFor('enemy')!;
    for (let k = 0; k < 20; k++) {
      battle.bombs.spawn(
        new Vector3(enemyBase.position.x + (k - 10) * 1.2, enemyBase.position.y + 15, enemyBase.position.z),
        new Vector3(0, -20, 0),
        player,
        handleyPageO400.bombs!,
      );
    }
    for (let i = 0; i < 180; i++) battle.fight(1 / 60, false);
    expect(enemyBase.destroyed).toBe(true);
    expect(destroyedBases).toEqual(['enemy']);
  });

  it('scrambles finite enemy fighter reserves low from their base and never respawns bombers', () => {
    const scene = new Scene();
    const player = new Combatant(se5a, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 540, 2550), 0, se5a.cruiseSpeed, 0.8);

    const battle = new Battle(scene, flatGround, player, spadXIII, 5, {}, [], missionCfg('raid-escort'));
    battle.reset();

    const initialReserves = battle.enemyFighterReserves;
    const enemyFighter = battle.enemies.find((e) => e.role === 'fighter')!;
    enemyFighter.combatant.fm.crashReason = 'terrain';

    battle.update(0.1, 1, true);
    battle.update(10, 1, true);
    expect(battle.enemyFighterReserves).toBe(initialReserves);

    // After > 18 s, 1 reserve fighter scrambles low (~55 m AGL) from enemy base and decrements reserve pool.
    battle.update(10, 1, true);
    expect(battle.enemyFighterReserves).toBe(initialReserves - 1);
    const spawned = battle.enemies[battle.enemies.length - 1].combatant;
    expect(spawned.fm.position.y).toBeCloseTo(flatGround.heightAt() + 55, 0);
    expect(Math.hypot(spawned.fm.position.x, spawned.fm.position.z - -3000)).toBeLessThan(250);

    // Downed Allied bombers never respawn.
    const allyBomber = battle.allies.find((a) => a.role === 'bomber')!;
    allyBomber.combatant.fm.crashReason = 'terrain';
    battle.update(0.1, 1, true);
    battle.update(30, 1, true);
    expect(battle.allies.filter((a) => a.role === 'bomber')).toHaveLength(2);
  });

  it('respawns only the player mid-mission while preserving base HP, kills, and squadrons', () => {
    const scene = new Scene();
    const player = new Combatant(se5a, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 540, 2550), 0, se5a.cruiseSpeed, 0.8);

    const battle = new Battle(scene, flatGround, player, spadXIII, 5, {}, [], missionCfg('raid-escort'));
    battle.reset();

    const enemyBase = battle.groundTargets.baseFor('enemy')!;
    enemyBase.hp = 640;
    battle.kills = 3;
    player.damage.hit('pilot', 100, player.fm, () => 0.5);
    player.fm.crashReason = 'terrain';
    battle.update(0.05, 1, true);
    expect(battle.playerWreckPosition()).not.toBeNull();

    player.fm.reset(new Vector3(0, 540, 2550), 0, se5a.cruiseSpeed, 0.8);
    battle.respawnPlayer();

    expect(player.alive).toBe(true);
    expect(battle.playerWreckPosition()).toBeNull();
    expect(enemyBase.hp).toBe(640);
    expect(battle.kills).toBe(3);
    expect(battle.allies.filter((a) => a.role === 'bomber')).toHaveLength(3);
  });
});

describe('Intercept / Defend mission', () => {
  it('spawns an Allied base defended by player + 3 interceptors against a 4-bomber + 5-escort enemy raid', () => {
    const scene = new Scene();
    const player = new Combatant(spitfireMkIa, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 540, 2550), 0, spitfireMkIa.cruiseSpeed, 0.8);

    const battle = new Battle(scene, flatGround, player, bf109E, 5, {}, [], missionCfg('intercept-defend'));
    battle.reset();

    expect(battle.groundTargets.bases).toHaveLength(1);
    expect(battle.groundTargets.baseFor('player')).toBeDefined();
    expect(battle.groundTargets.baseFor('enemy')).toBeUndefined();
    expect(battle.groundTargets.aaGuns.filter((g) => g.team === 'player')).toHaveLength(2);

    expect(battle.enemyBombersTotal).toBe(4);
    expect(battle.enemyBombersAlive).toBe(4);
    expect(battle.enemies.filter((e) => e.role === 'bomber')).toHaveLength(4);
    expect(battle.enemies.filter((e) => e.role === 'fighter')).toHaveLength(5);
    expect(battle.enemies.filter((e) => e.role === 'fighter').every((e) => e.combatant.spec.era === 'WW2')).toBe(true);
    expect(battle.allies.filter((a) => a.role === 'fighter')).toHaveLength(3);
    expect(battle.allies.filter((a) => a.role === 'fighter').every((a) => a.combatant.spec.era === 'WW2')).toBe(true);
    expect(battle.enemyFighterReserves).toBe(0);
  });

  it('fires onEnemyRaidStopped when all 4 enemy bombers are shot down, and onBaseDestroyed if the Allied base falls', () => {
    const scene = new Scene();
    const player = new Combatant(se5a, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 540, 2550), 0, se5a.cruiseSpeed, 0.8);

    let raidStopped = 0;
    const destroyedBases: Team[] = [];
    const battle = new Battle(
      scene,
      flatGround,
      player,
      spadXIII,
      5,
      {
        onEnemyRaidStopped: () => raidStopped++,
        onBaseDestroyed: (team) => destroyedBases.push(team),
      },
      [],
      missionCfg('intercept-defend'),
    );
    battle.reset();

    // Shoot down all 4 enemy bombers -> victory!
    for (const e of battle.enemies) {
      if (e.role === 'bomber') e.combatant.damage.hit('pilot', 100, e.combatant.fm, () => 0.5);
    }
    battle.fight(1 / 60, false);
    expect(battle.enemyBombersAlive).toBe(0);
    expect(raidStopped).toBe(1);

    // Fresh reset: enemy bombers bomb the Allied base -> defeat!
    battle.reset();
    const allyBase = battle.groundTargets.baseFor('player')!;
    const enemyBomber = battle.enemies.find((e) => e.role === 'bomber')!.combatant;
    for (let k = 0; k < 20; k++) {
      battle.bombs.spawn(
        new Vector3(allyBase.position.x + (k - 10) * 1.2, allyBase.position.y + 15, allyBase.position.z),
        new Vector3(0, -20, 0),
        enemyBomber,
        gothaGV.bombs!,
      );
    }
    for (let i = 0; i < 180; i++) battle.fight(1 / 60, false);
    expect(allyBase.destroyed).toBe(true);
    expect(destroyedBases).toEqual(['player']);
  });

  it('heavy bomber AI gunners ignore distant opposing heavy bombers while still engaging fighters', () => {
    const alliedBomber = new Combatant(handleyPageO400, 'player');
    alliedBomber.fm.reset(new Vector3(0, 500, 0), 0, 38, 0.8);

    const enemyBomber = new Combatant(gothaGV, 'enemy');
    enemyBomber.fm.reset(new Vector3(0, 530, 320), 0, 34, 0.8);

    const bullets = new Battle(new Scene(), flatGround, alliedBomber, spadXIII, 0).bullets;
    for (let i = 0; i < 60; i++) {
      alliedBomber.gunners!.update(1 / 30, alliedBomber, [enemyBomber], bullets, () => 0.5);
    }
    expect(bullets.bullets).toHaveLength(0);

    const enemyFighter = new Combatant(spadXIII, 'enemy');
    enemyFighter.fm.reset(new Vector3(0, 530, 320), 0, 45, 0.8);
    for (let i = 0; i < 60; i++) {
      alliedBomber.gunners!.update(1 / 30, alliedBomber, [enemyBomber, enemyFighter], bullets, () => 0.5);
    }
    expect(bullets.bullets.length).toBeGreaterThan(0);
  });

  it('splits Raid / Escort enemy interceptors into 3 bomber hunters and 2 fighter sweepers, and peels hunters when threatened', () => {
    const scene = new Scene();
    const player = new Combatant(se5a, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 540, 2550), 0, se5a.cruiseSpeed, 0.8);

    const battle = new Battle(scene, flatGround, player, spadXIII, 5, {}, [], missionCfg('raid-escort'));
    battle.reset();

    const hunters = battle.enemies.filter((u) => u.bomberHunter);
    const sweepers = battle.enemies.filter((u) => !u.bomberHunter);
    expect(hunters).toHaveLength(3);
    expect(sweepers).toHaveLength(2);

    // Park player fighter well ahead of the 3 Allied bombers (much closer to the enemy interceptors, but outside 480 m).
    const enemyPos = hunters[0].combatant.fm.position;
    player.fm.reset(new Vector3(enemyPos.x, enemyPos.y, enemyPos.z + 900), 0, se5a.cruiseSpeed, 0.8);

    // All 3 bomber hunters still commit to the 3 Allied bombers (spread via huntIndex).
    const hunterTargets = hunters.map((h) => battle.pickTargetFor(h));
    expect(hunterTargets.every((t) => t && t.spec.planeType === 'Bomber')).toBe(true);
    expect(new Set(hunterTargets).size).toBe(3);

    // Sweepers still go after fighters/player instead of bombers.
    for (const s of sweepers) {
      const target = battle.pickTargetFor(s);
      expect(target?.spec.planeType).not.toBe('Bomber');
    }

    // Move player within 320 m behind hunter[0], nose pointed straight at it -> hunter breaks off to defend itself!
    const h0 = hunters[0];
    const h0Pos = h0.combatant.fm.position;
    player.fm.reset(new Vector3(h0Pos.x, h0Pos.y, h0Pos.z + 320), 0, se5a.cruiseSpeed, 0.8);
    expect(battle.pickTargetFor(h0)).toBe(player);
  });

  it('splits Intercept / Defend Allied AI interceptors into 2 bomber hunters and 1 fighter sweeper', () => {
    const scene = new Scene();
    const player = new Combatant(se5a, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 540, 2550), 0, se5a.cruiseSpeed, 0.8);

    const battle = new Battle(scene, flatGround, player, spadXIII, 5, {}, [], missionCfg('intercept-defend'));
    battle.reset();

    const hunters = battle.allies.filter((u) => u.bomberHunter);
    const sweepers = battle.allies.filter((u) => !u.bomberHunter);
    expect(hunters).toHaveLength(2);
    expect(sweepers).toHaveLength(1);

    // Place forward enemy sweepers closer to the Allied interceptors (outside 480 m) than the enemy bombers.
    const aPos = hunters[0].combatant.fm.position;
    for (const e of battle.enemies) {
      if (e.role !== 'bomber') {
        e.combatant.fm.reset(new Vector3(aPos.x, aPos.y, aPos.z - 900), Math.PI, spadXIII.cruiseSpeed, 0.8);
      }
    }

    // Allied bomber hunters still prioritize the inbound enemy bombers; the Allied sweeper targets an enemy fighter.
    for (const h of hunters) expect(battle.pickTargetFor(h)?.spec.planeType).toBe('Bomber');
    expect(battle.pickTargetFor(sweepers[0])?.spec.planeType).not.toBe('Bomber');
  });
});

describe('Mission-specific configuration options', () => {
  it('applies custom Raid bomber wing and interceptor count', () => {
    const scene = new Scene();
    const player = new Combatant(se5a, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 540, 2550), 0, se5a.cruiseSpeed, 0.8);

    const cfg: MissionConfig = {
      ...missionCfg('raid-escort'),
      raidOptions: { bomberId: 'caproni-ca3', interceptorCount: 7 },
    };
    const battle = new Battle(scene, flatGround, player, spadXIII, 5, {}, [], cfg);
    battle.reset();

    const bombers = battle.allies.filter((u) => u.role === 'bomber');
    expect(bombers).toHaveLength(3);
    expect(bombers.every((b) => b.combatant.spec.id === 'caproni-ca3')).toBe(true);
    expect(battle.enemies.filter((u) => u.role === 'fighter')).toHaveLength(7);
  });

  it('applies custom Intercept bomber type, bomber count, and escort count', () => {
    const scene = new Scene();
    const player = new Combatant(se5a, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 540, 2550), 0, se5a.cruiseSpeed, 0.8);

    const cfg: MissionConfig = {
      ...missionCfg('intercept-defend'),
      interceptOptions: { bomberId: 'zeppelin-staaken-rvi', bomberCount: 6, escortCount: 3 },
    };
    const battle = new Battle(scene, flatGround, player, spadXIII, 5, {}, [], cfg);
    battle.reset();

    const bombers = battle.enemies.filter((u) => u.role === 'bomber');
    expect(battle.enemyBombersTotal).toBe(6);
    expect(bombers).toHaveLength(6);
    expect(bombers.every((b) => b.combatant.spec.id === 'zeppelin-staaken-rvi')).toBe(true);
    expect(battle.enemies.filter((u) => u.role === 'fighter')).toHaveLength(3);
  });

  it('applies custom Balloon Busting scout count and AA intensity', () => {
    const scene = new Scene();
    const player = new Combatant(se5a, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 540, 2550), 0, se5a.cruiseSpeed, 0.8);

    const sites = [
      { x: -1000, z: 0, agl: 360, name: 'B1' },
      { x: 0, z: 0, agl: 360, name: 'B2' },
      { x: 1000, z: 0, agl: 360, name: 'B3' },
      { x: 2000, z: 0, agl: 360, name: 'B4' },
      { x: 3000, z: 0, agl: 360, name: 'B5' },
    ];
    const battle = new Battle(
      scene,
      flatGround,
      player,
      spadXIII,
      2,
      {},
      sites,
      null,
      undefined,
      { balloonCount: 5, escortCount: 0, aaIntensity: 'heavy' },
    );
    battle.reset();

    expect(battle.groundTargets.balloonsTotal).toBe(5);
    expect(battle.groundTargets.aaTotal).toBe(15); // 5 sites * 3 heavy AA
    expect(battle.enemies).toHaveLength(0);
  });
});
