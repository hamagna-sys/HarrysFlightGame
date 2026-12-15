import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import { gothaGV } from '../src/aircraft/specs/gothaGV';
import { handleyPageO400 } from '../src/aircraft/specs/handleyPageO400';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import { Battle } from '../src/combat/Battle';
import { BombSystem, predictBombImpact } from '../src/combat/Bombs';
import { BulletSystem } from '../src/combat/Bullets';
import { Combatant } from '../src/combat/Combatant';
import { Effects } from '../src/combat/Effects';
import { GroundTargetSystem } from '../src/combat/GroundTargets';
import { isDirectionInGunnerArc } from '../src/combat/Gunners';
import { createInputs, type GroundProvider } from '../src/flight/FlightModel';

const flatGround: GroundProvider = {
  heightAt: () => 20,
  isWater: () => false,
};

describe('Bombs & Bomb Sight', () => {
  it('reduces live aircraft mass, inherits velocity, and matches predicted impact point', () => {
    const bomber = new Combatant(gothaGV, 'player');
    const bombs = new BombSystem();
    const groundTargets = new GroundTargetSystem(flatGround);
    const effects = new Effects();

    bomber.fm.reset(new Vector3(0, 320, 0), 0, 36, 0.8);
    const initialMass = bomber.fm.currentMass;
    const initialBombs = bomber.bombsRemaining;
    expect(initialBombs).toBe(gothaGV.bombs!.count);

    const predicted = predictBombImpact(
      bomber.fm.position.clone().add(new Vector3(0, -0.9, 0)),
      bomber.fm.velocity,
      flatGround,
    );
    expect(predicted).not.toBeNull();

    expect(bomber.dropBomb(bombs)).toBe(true);
    expect(bomber.bombsRemaining).toBe(initialBombs - 1);
    expect(bomber.fm.currentMass).toBeCloseTo(initialMass - gothaGV.bombs!.massKg, 5);
    // Respects release cooldown immediately after dropping.
    expect(bomber.dropBomb(bombs)).toBe(false);

    // Inherited forward velocity (-Z).
    expect(bombs.bombs).toHaveLength(1);
    expect(bombs.bombs[0].velocity.z).toBeCloseTo(bomber.fm.velocity.z, 3);

    let impactPoint: Vector3 | null = null;
    for (let i = 0; i < 1500 && !impactPoint; i++) {
      const hits = bombs.step(1 / 60, flatGround, groundTargets, effects);
      if (hits.length > 0) impactPoint = hits[0].point;
    }
    expect(impactPoint).not.toBeNull();
    expect(impactPoint!.distanceTo(predicted!)).toBeLessThan(2.5);
  });

  it('destroys nearby AA guns with splash damage on detonation', () => {
    const bomber = new Combatant(handleyPageO400, 'player');
    const bombs = new BombSystem();
    const groundTargets = new GroundTargetSystem(flatGround);
    const effects = new Effects();

    groundTargets.spawnBalloonSites([{ x: 0, z: -200, agl: 250 }]);
    expect(groundTargets.aaTotal).toBeGreaterThan(0);
    const aa = groundTargets.aaGuns[0];

    // Drop a bomb right above the AA gun pit.
    bombs.spawn(new Vector3(aa.position.x + 8, aa.position.y + 30, aa.position.z), new Vector3(0, -10, 0), bomber, handleyPageO400.bombs!);

    let destroyedCount = 0;
    for (let i = 0; i < 300; i++) {
      const impacts = bombs.step(1 / 60, flatGround, groundTargets, effects);
      for (const imp of impacts) destroyedCount += imp.aaDestroyed;
    }
    expect(destroyedCount).toBeGreaterThanOrEqual(1);
    expect(aa.destroyed).toBe(true);
  });
});

describe('Multi-Engine Damage & Asymmetric Thrust', () => {
  it('tracks two independent engines and pulls the nose toward the dead engine', () => {
    const bomber = new Combatant(gothaGV, 'player');
    expect(bomber.damage.engines).toHaveLength(2);
    expect(bomber.damage.engines[0].side).toBe(-1);
    expect(bomber.damage.engines[1].side).toBe(1);

    // Destroy the left engine (index 0) while keeping the right engine (index 1) healthy.
    bomber.damage.hit('engine', 100, bomber.fm, () => 0.99, null, 0);
    expect(bomber.damage.engines[0].health).toBe(0);
    expect(bomber.damage.engines[1].health).toBe(1);
    expect(bomber.fm.powerFactor).toBeCloseTo(0.5, 3);
    // Right engine still running => positive asymmetricThrust => pulls nose left (negative heading delta).
    expect(bomber.fm.damage.asymmetricThrust).toBeGreaterThan(0.5);
    expect(bomber.damage.statusLines()).toContain('ENG 1 (L) DEAD');

    // Verify flight physics pulls heading left (yaw left = negative heading change when heading starts at 0).
    bomber.fm.reset(new Vector3(0, 1000, 0), 0, 34, 1);
    bomber.damage.applyTo(bomber.fm);
    const c = createInputs();
    c.throttle = 1;
    for (let i = 0; i < 120; i++) bomber.fm.step(1 / 60, c);
    // Forward X becomes negative when nose yaws left from -Z.
    const fwd = bomber.fm.forward();
    expect(fwd.x).toBeLessThan(-0.15);
  });

  it('stops the dead engine propeller while keeping the healthy propeller spinning', () => {
    const bomber = new Combatant(handleyPageO400, 'player');
    bomber.fm.reset(new Vector3(0, 1000, 0), 0, 38, 1);
    bomber.damage.hit('engine', 100, bomber.fm, () => 0.99, null, 0);

    const p0Before = bomber.aircraft.model.propellers[0].node.rotation.z;
    const p1Before = bomber.aircraft.model.propellers[1].node.rotation.z;
    bomber.aircraft.syncVisual(0.1, 1, bomber.damage.enginePowers());
    const d0 = Math.abs(bomber.aircraft.model.propellers[0].node.rotation.z - p0Before);
    const d1 = Math.abs(bomber.aircraft.model.propellers[1].node.rotation.z - p1Before);

    expect(d1).toBeGreaterThan(d0 * 10);
  });

  it('burns down a single catching-fire engine independently without killing the airframe', () => {
    const bomber = new Combatant(gothaGV, 'player');
    // Force an engine fire on engine 1 (right) via rng = 0.0.
    bomber.damage.hit('engine', 40, bomber.fm, () => 0, null, 1);
    expect(bomber.damage.engines[1].onFire).toBe(true);
    expect(bomber.damage.engines[0].onFire).toBe(false);
    expect(bomber.damage.destroyed).toBe(false);

    const before = bomber.damage.engines[1].health;
    bomber.damage.update(2.0, bomber.fm);
    expect(bomber.damage.engines[1].health).toBeLessThan(before);
    expect(bomber.damage.engines[0].health).toBe(1);
  });
});

describe('Defensive Gunners (AI + Player Seat)', () => {
  it('checks fire arcs for front and rear gunners', () => {
    const rear = { facing: 'rear' as const, yawHalfArc: Math.PI / 2, pitchMin: -0.3, pitchMax: 1.2 };
    expect(isDirectionInGunnerArc(rear, new Vector3(0, 0.2, 1).normalize())).toBe(true);
    expect(isDirectionInGunnerArc(rear, new Vector3(0, 0.2, -1).normalize())).toBe(false);

    const front = { facing: 'front' as const, yawHalfArc: Math.PI / 2, pitchMin: -0.4, pitchMax: 1.0 };
    expect(isDirectionInGunnerArc(front, new Vector3(0, 0.1, -1).normalize())).toBe(true);
    expect(isDirectionInGunnerArc(front, new Vector3(0, 0.1, 1).normalize())).toBe(false);
  });

  it('AI gunners engage enemy fighters inside their fire arc', () => {
    const scene = new Scene();
    const bomber = new Combatant(gothaGV, 'player');
    bomber.fm.reset(new Vector3(0, 1000, 0), 0, 34, 0.8);
    expect(bomber.gunners).not.toBeNull();
    expect(bomber.gunners!.stations).toHaveLength(2);

    const enemy = new Combatant(sopwithCamel, 'enemy');
    // Place enemy fighter 250 m directly behind and slightly above the bomber (in dorsal gunner arc).
    enemy.fm.reset(new Vector3(0, 1040, 250), 0, 40, 0.8);

    const bullets = new BulletSystem();
    bomber.gunners!.update(0.2, bomber, [bomber, enemy], bullets, () => 0.5);
    expect(bullets.bullets.length).toBeGreaterThan(0);
    // Bullets fired rearward (+Z) toward the pursuing enemy.
    expect(bullets.bullets[0].velocity.z).toBeGreaterThan(200);
    expect(scene).toBeDefined();
  });

  it('player gunner seat fires along aim when inside arc and blocks outside arc', () => {
    const bomber = new Combatant(handleyPageO400, 'player');
    bomber.fm.reset(new Vector3(0, 1000, 0), 0, 38, 0.8);
    const bullets = new BulletSystem();

    // Seat 1 is Dorsal Gunner (facing rear: +Z). Aiming forward (-Z) is out of arc.
    bomber.gunners!.update(0.2, bomber, [bomber], bullets, () => 0.5, 1, true, new Vector3(0, 0.1, -1));
    expect(bullets.bullets).toHaveLength(0);

    // Aiming rearward (+Z) is in arc and fires!
    bomber.gunners!.update(0.2, bomber, [bomber], bullets, () => 0.5, 1, true, new Vector3(0, 0.2, 1));
    expect(bullets.bullets.length).toBeGreaterThan(0);
  });

  it('Battle steps bombs and gunners cleanly without errors', () => {
    const scene = new Scene();
    const player = new Combatant(gothaGV, 'player');
    player.fm.reset(new Vector3(0, 800, 0), 0, 34, 0.8);
    const battle = new Battle(scene, flatGround, player, sopwithCamel, 1, {}, [{ x: 0, z: -200, agl: 250 }]);
    battle.reset();
    expect(player.dropBomb(battle.bombs)).toBe(true);
    battle.fight(1 / 60, false, -1);
    battle.update(1 / 60, 1, true);
    expect(battle.bombs.bombs.length).toBe(1);
  });
});
