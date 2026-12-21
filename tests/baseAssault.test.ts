import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import { bf109E } from '../src/aircraft/specs/bf109E';
import { gothaGV } from '../src/aircraft/specs/gothaGV';
import { handleyPageO400 } from '../src/aircraft/specs/handleyPageO400';
import { se5a } from '../src/aircraft/specs/se5a';
import { spadXIII } from '../src/aircraft/specs/spadXIII';
import { spitfireMkIa } from '../src/aircraft/specs/spitfireMkIa';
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

    // 10v10 air battle (including player):
    // Allied AI: 3 bombers + 6 fighters (9 AI). Enemy AI: 3 bombers + 7 fighters (10 AI).
    expect(battle.allies).toHaveLength(9);
    expect(battle.allies.filter((a) => a.role === 'bomber')).toHaveLength(3);
    expect(battle.enemies).toHaveLength(10);
    expect(battle.enemies.filter((e) => e.role === 'bomber')).toHaveLength(3);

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
    for (let k = 0; k < 18; k++) {
      battle.bombs.spawn(
        new Vector3(enemyBase.position.x + (k - 9) * 1.5, enemyBase.position.y + 15, enemyBase.position.z),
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

  it('scrambles enemy fighter reinforcements low from their home base at climb-out speed', () => {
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

    // Place the player bomber at bombing altitude over the enemy base.
    player.fm.reset(new Vector3(0, 500, -3000), 0, 38, 0.9);
    const initialEnemyFighters = battle.enemies.filter((e) => e.role === 'fighter').length;
    const enemyFighter = battle.enemies.find((e) => e.role === 'fighter')!;
    enemyFighter.combatant.fm.crashReason = 'terrain';

    // After 10 s, it should NOT have respawned yet (cooldown is 18 s).
    battle.update(0.1, 1, true);
    battle.update(10, 1, true);
    expect(battle.enemies.filter((e) => e.role === 'fighter' && !e.exploded)).toHaveLength(initialEnemyFighters - 1);

    // After another 10 s (total > 18 s), replacement scrambles low (~55 m AGL) at climb-out speed from its base.
    battle.update(10, 1, true);
    const spawned = battle.enemies[battle.enemies.length - 1].combatant;
    expect(spawned.fm.position.y).toBeCloseTo(flatGround.heightAt() + 55, 0);
    expect(spawned.fm.airspeed).toBeLessThan(spawned.spec.cruiseSpeed * 0.85);
    expect(Math.hypot(spawned.fm.position.x, spawned.fm.position.z - -3000)).toBeLessThan(250);
  });

  it('assigns fighters on both sides to escort their bombers when no enemy is close', () => {
    const scene = new Scene();
    const player = new Combatant(handleyPageO400, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 500, 2600), 0, 38, 0.9);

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

    const allyEscorts = battle.allies.filter((a) => a.role === 'fighter' && a.escort);
    const enemyEscorts = battle.enemies.filter((e) => e.role === 'fighter' && e.escort);
    expect(allyEscorts).toHaveLength(3);
    expect(enemyEscorts).toHaveLength(3);

    // Place an Allied escort near the player bomber with enemies far away (> 4 km).
    allyEscorts[0].combatant.fm.reset(new Vector3(-120, 560, 2550), 0, 40, 0.7);
    for (let i = 0; i < 60; i++) {
      battle.think(1 / 60);
      battle.fly(1 / 60);
    }
    expect(allyEscorts[0].combatant.aircraft.controls.throttle).toBeLessThan(0.95);
    expect(allyEscorts[0].combatant.fm.position.distanceTo(player.fm.position)).toBeLessThan(400);
  });

  it('respawns only the player mid-match without resetting base health, kills, or AI squadrons', () => {
    const scene = new Scene();
    const player = new Combatant(handleyPageO400, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 500, 2600), 0, 38, 0.9);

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

    // Simulate match progress: enemy base damaged, 2 kills, player shot down & crashed.
    const enemyBase = battle.groundTargets.baseFor('enemy')!;
    enemyBase.hp = 420;
    battle.kills = 2;
    player.bombsRemaining = 3;
    player.damage.hit('pilot', 100, player.fm, () => 0.5);
    player.fm.crashReason = 'terrain';
    battle.update(0.05, 1, true);
    expect(battle.playerWreckPosition()).not.toBeNull();

    // Mid-match respawn repairs player and detaches wreck while preserving match state.
    player.fm.reset(new Vector3(0, 520, 2600), 0, 38, 0.8);
    battle.respawnPlayer();

    expect(player.alive).toBe(true);
    expect(player.bombsRemaining).toBe(handleyPageO400.bombs!.count);
    expect(battle.playerWreckPosition()).toBeNull();
    expect(enemyBase.hp).toBe(420);
    expect(battle.kills).toBe(2);
    expect(battle.enemies).toHaveLength(10);
    expect(battle.allies).toHaveLength(9);
  });

  it('spawns WW2 fighter squadrons when either player or enemy is WW2 era', () => {
    const scene = new Scene();
    const player = new Combatant(spitfireMkIa, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 500, 2600), 0, spitfireMkIa.cruiseSpeed, 0.8);

    const battle = new Battle(
      scene,
      flatGround,
      player,
      bf109E,
      2,
      {},
      [],
      {
        friendly: { x: 0, z: 3000, name: 'Allied Base' },
        enemy: { x: 0, z: -3000, name: 'Enemy Base' },
      },
    );
    battle.reset();

    expect(battle.allies).toHaveLength(9);
    expect(battle.allies.filter((a) => a.role === 'bomber')).toHaveLength(3);
    expect(battle.allies.filter((a) => a.role === 'fighter').every((a) => a.combatant.spec.era === 'WW2')).toBe(true);
    expect(battle.enemies).toHaveLength(10);
    expect(battle.enemies.filter((e) => e.role === 'bomber')).toHaveLength(3);
    expect(battle.enemies.filter((e) => e.role === 'fighter').every((e) => e.combatant.spec.era === 'WW2')).toBe(true);

    for (let i = 0; i < 30; i++) {
      battle.think(1 / 60);
      battle.fly(1 / 60);
      battle.fight(1 / 60, false);
    }
    battle.update(1 / 60, 1, true);
  });

  it('flies Allied and Enemy bomber streams along separated corridors so bombers do not shoot each other down', () => {
    const scene = new Scene();
    const player = new Combatant(se5a, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(0, 500, 2600), 0, se5a.cruiseSpeed, 0.8);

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

    // Remove fighters so this test isolates bomber flight corridors, gunner behaviour, and bombing runs.
    for (const list of [battle.allies, battle.enemies]) {
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].role === 'fighter') list.splice(i, 1);
      }
    }
    // Keep player parked out of combat so only the two bomber formations interact.
    player.fm.reset(new Vector3(4000, 1000, 4000), 0, se5a.cruiseSpeed, 0.8);
    battle.respawnPlayer();

    const allyBase = battle.groundTargets.baseFor('player')!;
    const enemyBase = battle.groundTargets.baseFor('enemy')!;
    const initialAllyHp = allyBase.hp;
    const initialEnemyHp = enemyBase.hp;

    let minBomberSeparation = Infinity;
    let bomberVsBomberHits = 0;
    const dt = 1 / 30;

    // Simulate 160 s (~6 km cruise at 34–38 m/s = full ingress, bombing run, and egress).
    for (let step = 0; step < 160 * 30; step++) {
      battle.think(dt);
      battle.fly(dt);
      // Track any bullet fired by a bomber that gets close to an opposing bomber.
      const prevBullets = battle.bullets.bullets.length;
      battle.fight(dt, false);
      if (battle.bullets.bullets.length > prevBullets) {
        for (const b of battle.bullets.bullets) {
          if (b.owner.spec.planeType === 'Bomber') bomberVsBomberHits++;
        }
      }
      battle.update(dt, 1, true);

      for (const a of battle.allies) {
        if (!a.combatant.alive) continue;
        for (const e of battle.enemies) {
          if (!e.combatant.alive) continue;
          const d = a.combatant.fm.position.distanceTo(e.combatant.fm.position);
          if (d < minBomberSeparation) minBomberSeparation = d;
        }
      }
    }

    // Opposing bomber formations must never pass within gunner broadside range of each other.
    expect(minBomberSeparation).toBeGreaterThan(1000);
    expect(bomberVsBomberHits).toBe(0);
    // Both bomber formations must actually reach and bomb the opposing base.
    expect(enemyBase.hp).toBeLessThan(initialEnemyHp);
    expect(allyBase.hp).toBeLessThan(initialAllyHp);
  });

  it('heavy bomber AI gunners ignore distant opposing heavy bombers while still engaging fighters', () => {
    const alliedBomber = new Combatant(handleyPageO400, 'player');
    alliedBomber.fm.reset(new Vector3(0, 500, 0), 0, 38, 0.8);

    const enemyBomber = new Combatant(gothaGV, 'enemy');
    // 320 m behind: inside normal 450 m gunner range, but outside 180 m bomber-vs-bomber range.
    enemyBomber.fm.reset(new Vector3(0, 530, 320), 0, 34, 0.8);

    const bullets = new Battle(new Scene(), flatGround, alliedBomber, spadXIII, 0).bullets;
    for (let i = 0; i < 60; i++) {
      alliedBomber.gunners!.update(1 / 30, alliedBomber, [enemyBomber], bullets, () => 0.5);
    }
    expect(bullets.bullets).toHaveLength(0);

    // An enemy fighter at the same 320 m distance IS engaged.
    const enemyFighter = new Combatant(spadXIII, 'enemy');
    enemyFighter.fm.reset(new Vector3(0, 530, 320), 0, 45, 0.8);
    for (let i = 0; i < 60; i++) {
      alliedBomber.gunners!.update(1 / 30, alliedBomber, [enemyBomber, enemyFighter], bullets, () => 0.5);
    }
    expect(bullets.bullets.length).toBeGreaterThan(0);
  });
});
