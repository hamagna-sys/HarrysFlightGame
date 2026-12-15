import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import { gothaGV } from '../src/aircraft/specs/gothaGV';
import { handleyPageO400 } from '../src/aircraft/specs/handleyPageO400';
import { se5a } from '../src/aircraft/specs/se5a';
import { spadXIII } from '../src/aircraft/specs/spadXIII';
import { Battle } from '../src/combat/Battle';
import { Combatant, type Team } from '../src/combat/Combatant';

const flatGround = { heightAt: () => 20, isWater: () => false };

describe('Base Assault game mode', () => {
  it('spawns two opposing bases, defending AA, and Allied & Enemy fighter+bomber squadrons', () => {
    const scene = new Scene();
    const player = new Combatant(se5a, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 500, 2600), 0, 45, 0.8);

    const battle = new Battle(
      scene,
      flatGround,
      player,
      spadXIII,
      2,
      {},
      [],
      {
        friendly: { x: 0, z: 3000, name: 'Allied Base' },
        enemy: { x: 0, z: -3000, name: 'Enemy Base' },
      },
    );
    battle.reset();

    expect(battle.groundTargets.bases).toHaveLength(2);
    expect(battle.groundTargets.baseFor('player')).toBeDefined();
    expect(battle.groundTargets.baseFor('enemy')).toBeDefined();
    expect(battle.groundTargets.aaGuns.filter((g) => g.team === 'player')).toHaveLength(2);
    expect(battle.groundTargets.aaGuns.filter((g) => g.team === 'enemy')).toHaveLength(2);

    // Allied AI: 2 fighters + 1 heavy bomber. Enemy AI: 2 fighters + 1 heavy bomber.
    expect(battle.allies).toHaveLength(3);
    expect(battle.allies.some((a) => a.role === 'bomber')).toBe(true);
    expect(battle.enemies).toHaveLength(3);
    expect(battle.enemies.some((e) => e.role === 'bomber')).toBe(true);

    // Step AI thinking, flight, and combat without error.
    for (let i = 0; i < 30; i++) {
      battle.think(1 / 60);
      battle.fly(1 / 60);
      battle.fight(1 / 60, false);
    }
    battle.update(1 / 60, 1, true);
  });

  it('destroys an opposing base via bombs without friendly-firing own base and fires onBaseDestroyed', () => {
    const scene = new Scene();
    const player = new Combatant(handleyPageO400, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 500, 2600), 0, 38, 0.8);

    const destroyedBases: Team[] = [];
    const battle = new Battle(
      scene,
      flatGround,
      player,
      spadXIII,
      2,
      { onBaseDestroyed: (team) => destroyedBases.push(team) },
      [],
      {
        friendly: { x: 0, z: 3000, name: 'Allied Base' },
        enemy: { x: 0, z: -3000, name: 'Enemy Base' },
      },
    );
    battle.reset();

    const friendlyBase = battle.groundTargets.baseFor('player')!;
    const enemyBase = battle.groundTargets.baseFor('enemy')!;

    // Allied bomb dropped on friendly base must NOT damage friendly base.
    const friendlyHpBefore = friendlyBase.hp;
    battle.bombs.spawn(
      new Vector3(friendlyBase.position.x, friendlyBase.position.y + 15, friendlyBase.position.z),
      new Vector3(0, -15, 0),
      player,
      handleyPageO400.bombs!,
    );
    for (let i = 0; i < 120; i++) battle.fight(1 / 60, false);
    expect(friendlyBase.hp).toBe(friendlyHpBefore);

    // Drop a salvo of allied bombs directly onto the enemy base until it is destroyed.
    for (let k = 0; k < 8; k++) {
      battle.bombs.spawn(
        new Vector3(enemyBase.position.x + (k - 4) * 3, enemyBase.position.y + 15, enemyBase.position.z),
        new Vector3(0, -20, 0),
        player,
        handleyPageO400.bombs!,
      );
    }
    for (let i = 0; i < 180; i++) battle.fight(1 / 60, false);

    expect(enemyBase.destroyed).toBe(true);
    expect(enemyBase.hp).toBe(0);
    expect(destroyedBases).toEqual(['enemy']);

    // Enemy bomber bomb dropped on Allied base damages Allied base.
    const enemyBomber = battle.enemies.find((e) => e.combatant.spec.id === gothaGV.id)!.combatant;
    battle.bombs.spawn(
      new Vector3(friendlyBase.position.x, friendlyBase.position.y + 15, friendlyBase.position.z),
      new Vector3(0, -20, 0),
      enemyBomber,
      gothaGV.bombs!,
    );
    for (let i = 0; i < 120; i++) battle.fight(1 / 60, false);
    expect(friendlyBase.hp).toBeLessThan(friendlyHpBefore);
  });

  it('scrambles enemy fighter reinforcements behind their base and well clear of a bombing player', () => {
    const scene = new Scene();
    const player = new Combatant(handleyPageO400, 'player');
    player.fm.ground = flatGround;
    const battle = new Battle(
      scene,
      flatGround,
      player,
      spadXIII,
      2,
      {},
      [],
      {
        friendly: { x: 0, z: 3000, name: 'Allied Base' },
        enemy: { x: 0, z: -3000, name: 'Enemy Base' },
      },
    );
    battle.reset();

    // Place the player bomber right over the enemy base during a bombing run.
    player.fm.reset(new Vector3(0, 500, -3000), 0, 38, 0.9);
    const enemyFighter = battle.enemies.find((e) => e.role === 'fighter')!;
    enemyFighter.combatant.fm.crashReason = 'terrain';

    // After 10 s, it should NOT have respawned yet (cooldown is 18 s).
    battle.update(0.1, 1, true);
    battle.update(10, 1, true);
    expect(battle.enemies.filter((e) => e.role === 'fighter' && !e.exploded)).toHaveLength(1);

    // After another 10 s (total > 18 s), a reinforcement scrambles from behind the enemy base & >= 1200 m away.
    battle.update(10, 1, true);
    const spawned = battle.enemies[battle.enemies.length - 1].combatant;
    const horizDistToPlayer = Math.hypot(
      spawned.fm.position.x - player.fm.position.x,
      spawned.fm.position.z - player.fm.position.z,
    );
    expect(horizDistToPlayer).toBeGreaterThanOrEqual(1190);
    // Behind enemy base (-Z direction, z < -3000) and climbing from low altitude (~220 m AGL).
    expect(spawned.fm.position.z).toBeLessThan(-3800);
    expect(spawned.fm.position.y).toBeLessThan(300);
  });
});
