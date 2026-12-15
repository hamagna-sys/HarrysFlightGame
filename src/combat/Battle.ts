import { type Scene, Vector3 } from 'three';
import type { AircraftSpec } from '../aircraft/types';
import { applyLivery, ENEMY_LIVERIES } from '../aircraft/livery';
import type { GroundProvider } from '../flight/FlightModel';
import { BombSystem } from './Bombs';
import { BulletSystem } from './Bullets';
import { Combatant } from './Combatant';
import { DebrisSystem } from './Debris';
import { Effects } from './Effects';
import { EnemyPilot } from './EnemyPilot';
import { type BalloonSite, GroundTargetSystem } from './GroundTargets';

/** Seconds a wreck stays before the next enemy turns up. */
const WRECK_TIME = 5;
/** How far away (m) a new enemy appears. */
const SPAWN_DISTANCE = 1500;

interface Enemy {
  combatant: Combatant;
  pilot: EnemyPilot;
  counted: boolean;
  exploded: boolean;
  wreckTimer: number;
}

export interface BattleEvents {
  /** The player's rounds hit something. */
  onPlayerHit?: (target?: Combatant) => void;
  /** The player was hit (by gunfire or AA flak). */
  onPlayerDamaged?: () => void;
  /** An enemy went down (shot down or flew into the ground). */
  onKill?: () => void;
  /** An enemy observation balloon was destroyed. */
  onBalloonDestroyed?: () => void;
  /** An enemy AA gun pit was destroyed. */
  onAADestroyed?: () => void;
}

const _p = new Vector3();
const _fwd = new Vector3();
const _drift = new Vector3();

/** The fight: the player, the enemies, ground targets, bombs, gunners, rounds, debris and smoke. */
export class Battle {
  readonly bullets = new BulletSystem();
  readonly bombs = new BombSystem();
  readonly effects = new Effects();
  readonly debris = new DebrisSystem();
  readonly groundTargets: GroundTargetSystem;
  readonly enemies: Enemy[] = [];
  kills = 0;
  private readonly all: Combatant[] = [];
  private emitClock = 0;
  private playerExploded = false;
  private emitTick = 0;

  constructor(
    private readonly scene: Scene,
    private readonly ground: GroundProvider,
    readonly player: Combatant,
    private readonly enemySpec: AircraftSpec,
    private readonly enemyCount: number,
    readonly events: BattleEvents = {},
    private readonly balloonSites: readonly BalloonSite[] = [],
  ) {
    this.groundTargets = new GroundTargetSystem(ground);
    scene.add(this.bullets.mesh, this.bombs.mesh, this.effects.mesh, this.debris.group, this.groundTargets.group);
  }

  /** Living enemies, for markers and the minimap. */
  get targets(): Combatant[] {
    return this.enemies.filter((e) => !e.exploded).map((e) => e.combatant);
  }

  /** Position of the player's physical wreck after a crash (null while flying). */
  playerWreckPosition(): Vector3 | null {
    return this.debris.playerWreckPosition();
  }

  /** Start over: player repaired, enemies & mission targets replaced, sky cleared. */
  reset(): void {
    this.player.repair();
    this.playerExploded = false;
    for (const e of this.enemies) this.scene.remove(e.combatant.aircraft.model.root);
    this.enemies.length = 0;
    this.bullets.clear();
    this.bombs.clear();
    this.effects.clear();
    this.debris.clear();
    if (this.balloonSites.length > 0) this.groundTargets.spawnBalloonSites(this.balloonSites);
    else this.groundTargets.clear();
    for (let i = 0; i < this.enemyCount; i++) this.spawnEnemy(i === 0 ? 0.15 : (Math.random() - 0.5) * 2);
    this.refreshList();
  }

  /** A new enemy ahead of the player (bearing in radians off the player's heading), coming at them. */
  spawnEnemy(bearing = (Math.random() - 0.5) * 2): Combatant {
    const c = new Combatant(this.enemySpec, 'enemy');
    applyLivery(c.aircraft.model.root, ENEMY_LIVERIES[this.enemySpec.modelId] ?? {});
    const pfm = this.player.fm;
    pfm.forward(_fwd);
    const heading = Math.atan2(_fwd.x, -_fwd.z) + bearing;
    const x = pfm.position.x + Math.sin(heading) * SPAWN_DISTANCE;
    const z = pfm.position.z - Math.cos(heading) * SPAWN_DISTANCE;
    const groundY = this.ground.heightAt(x, z);
    const y = Math.max(pfm.position.y + 40 + Math.random() * 100, groundY + 250);
    c.fm.ground = this.ground;
    c.fm.reset(_p.set(x, y, z), heading + Math.PI, c.spec.cruiseSpeed, 1);
    c.aircraft.savePrevious();
    c.aircraft.syncVisual(0);
    this.scene.add(c.aircraft.model.root);
    this.enemies.push({ combatant: c, pilot: new EnemyPilot(c, 0.5), counted: false, exploded: false, wreckTimer: 0 });
    this.refreshList();
    return c;
  }

  /** Before the physics step: enemy pilots decide, damage takes over the controls of the shot-down. */
  think(dt: number): void {
    for (const e of this.enemies) {
      if (!e.combatant.fm.crashReason) e.pilot.update(dt, this.player, this.ground);
      e.combatant.applyDamageToControls();
    }
    this.player.applyDamageToControls();
  }

  /** Step the enemies' flight models (the game steps the player itself). */
  fly(dt: number): void {
    for (const e of this.enemies) {
      const fm = e.combatant.fm;
      e.combatant.aircraft.savePrevious();
      if (!fm.crashReason && !e.exploded) fm.step(dt, e.combatant.aircraft.controls);
    }
  }

  /** After the physics step: guns fire, gunners engage, bombs fall, hits land. */
  fight(
    dt: number,
    playerTrigger: boolean,
    playerGunnerSeat = -1,
    playerGunnerAim?: Vector3,
  ): void {
    const player = this.player;
    const inGunnerSeat = playerGunnerSeat >= 0;
    // Fixed forward guns only fire when in pilot view (in a gunner seat, the trigger fires that turret).
    player.firing = !inGunnerSeat && playerTrigger && player.alive;

    for (const c of this.all) {
      if (c.bombCooldown > 0) c.bombCooldown = Math.max(0, c.bombCooldown - dt);
      c.damage.update(dt, c.fm);
      c.guns?.update(dt, c.firing && c.alive, c, this.bullets, Math.random);
      if (c.gunners) {
        const seat = c === player ? playerGunnerSeat : -1;
        const trig = c === player && inGunnerSeat && playerTrigger;
        c.gunners.update(dt, c, this.all, this.bullets, Math.random, seat, trig, c === player ? playerGunnerAim : undefined);
      }
    }

    const hits = this.bullets.step(dt, this.all, this.ground, (p) => {
      if (Math.random() < 0.3) this.effects.emit('dust', p);
    });
    for (const h of hits) {
      const target = h.target;
      const wasAlive = !target.damage.destroyed;
      const beforeHealth = target.damage.zone(h.zone);
      target.damage.hit(h.zone, h.bullet.damage, target.fm, Math.random, target.guns, h.engineIndex ?? 0);

      // Visible battle damage: bullet holes, engine oil streaks, and shot-off parts.
      target.visualDamage.addBulletHole(h.point, h.zone, target.hitBoxes, target.fm.position, target.fm.orientation);
      if (h.zone === 'engine') {
        const eIdx = h.engineIndex ?? 0;
        const eHealth = target.damage.engines[eIdx]?.health ?? target.damage.engine;
        if (eHealth < 0.65) {
          target.visualDamage.addOilStreaks(target.enginePoints[eIdx] ?? target.enginePoint);
        }
      }
      const afterHealth = target.damage.zone(h.zone);
      for (const part of target.visualDamage.checkZoneBreak(h.zone, afterHealth)) {
        const kick = new Vector3(part.side * 5 + (Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4);
        this.debris.spawn({
          mesh: part.mesh,
          position: part.worldPosition,
          velocity: target.fm.velocity.clone().multiplyScalar(0.85).add(kick),
          orientation: part.worldQuaternion,
          angularVelocity: new Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12),
          radius: 0.22,
          life: 8,
        });
      }
      if ((h.zone === 'wing_L' || h.zone === 'wing_R') && beforeHealth > 0 && afterHealth <= 0) {
        this.debris.spawnWingBreak(target.aircraft, h.zone === 'wing_L' ? -1 : 1);
      }

      for (let i = 0; i < 3; i++) this.effects.emit('spark', h.point, target.fm.velocity);
      if (h.bullet.owner === player && target !== player) this.events.onPlayerHit?.(target);
      if (target === player) this.events.onPlayerDamaged?.();
      if (wasAlive && target.damage.destroyed) this.countKill(target);
    }
    for (const e of this.enemies) {
      if (e.combatant.fm.crashReason) this.countKill(e.combatant); // flew into the ground counts too
    }

    // Step falling bombs & apply splash damage on ground impact.
    if (this.bombs.bombs.length > 0) {
      const impacts = this.bombs.step(dt, this.ground, this.groundTargets, this.effects);
      for (const imp of impacts) {
        if (imp.owner === player && imp.hits > 0) this.events.onPlayerHit?.();
        for (let k = 0; k < imp.aaDestroyed; k++) this.events.onAADestroyed?.();
        for (let k = 0; k < imp.balloonsDestroyed; k++) this.events.onBalloonDestroyed?.();
      }
    }

    // Check remaining player rounds against observation balloons & AA gun pits.
    if (this.groundTargets.balloonsTotal > 0 || this.groundTargets.aaTotal > 0) {
      for (let i = this.bullets.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets.bullets[i];
        if (b.owner !== player) continue;
        const gHit = this.groundTargets.testBullet(b.previous, b.position, b.damage, this.effects);
        if (gHit) {
          this.bullets.bullets.splice(i, 1);
          this.events.onPlayerHit?.();
          if (gHit.destroyed) {
            if (gHit.kind === 'balloon') this.events.onBalloonDestroyed?.();
            else this.events.onAADestroyed?.();
          }
        }
      }
      this.groundTargets.step(dt, player, this.effects, (zone, dmg, burstPoint) => {
        const eIdx = zone === 'engine' ? Math.floor(Math.random() * player.damage.engines.length) : 0;
        player.damage.hit(zone, dmg, player.fm, Math.random, player.guns, eIdx);
        player.visualDamage.addBulletHole(burstPoint, zone, player.hitBoxes, player.fm.position, player.fm.orientation);
        this.events.onPlayerDamaged?.();
      });
    }
  }

  /** Once per frame: smoke, fire, wrecks, debris, replacements, and the visuals. */
  update(dt: number, blend: number, running: boolean, camera?: Vector3): void {
    for (const e of this.enemies) {
      e.combatant.aircraft.syncVisual(running ? dt : 0, blend, e.combatant.damage.enginePowers());
    }

    if (running) {
      this.emitClock += dt;
      const ticks = Math.floor(this.emitClock * 30); // emit at 30 Hz
      this.emitClock -= ticks / 30;
      for (let i = 0; i < ticks; i++) {
        this.emitTick = (this.emitTick + 1) % 2;
        for (const c of this.all) this.emitDamage(c);
      }

      for (const e of [...this.enemies]) {
        const fm = e.combatant.fm;
        // A wreck gliding about for ages: let it go up in flames where it is.
        const stale = e.combatant.damage.destroyed && e.combatant.damage.destroyedTime > 20;
        if ((fm.crashReason || stale) && !e.exploded) {
          e.exploded = true;
          this.debris.shatterAircraft(e.combatant.aircraft, false, this.effects);
          this.refreshList(); // wrecks can't be hit
        }
        if (e.exploded) {
          e.wreckTimer += dt;
          if (e.wreckTimer > WRECK_TIME) {
            this.scene.remove(e.combatant.aircraft.model.root);
            this.enemies.splice(this.enemies.indexOf(e), 1);
            this.spawnEnemy();
          }
        }
      }
      if (this.player.fm.crashReason && !this.playerExploded) {
        this.playerExploded = true;
        this.debris.shatterAircraft(this.player.aircraft, true, this.effects);
      }
      this.debris.update(dt, this.ground, this.effects);
      this.effects.update(dt, camera);
    }
    this.bullets.sync();
    this.bombs.sync();
  }


  private countKill(c: Combatant): void {
    const e = this.enemies.find((x) => x.combatant === c);
    if (!e || e.counted) return;
    e.counted = true;
    this.kills++;
    this.events.onKill?.();
  }

  private emitDamage(c: Combatant): void {
    const fm = c.fm;
    if (fm.crashReason) return;
    const d = c.damage;
    const a = c.aircraft;
    // Puffs keep a little of the aircraft's speed so the trail starts smoothly.
    _drift.copy(fm.velocity).multiplyScalar(0.15);

    if (d.onFire) {
      _p.copy(c.enginePoint).applyQuaternion(a.renderOrientation).add(a.renderPosition);
      this.effects.emit('fire', _p, _drift);
      this.effects.emit('fire', _p, _drift);
      if (this.emitTick) this.effects.emit('blackSmoke', _p, _drift);
    } else if (d.destroyed) {
      _p.copy(c.enginePoint).applyQuaternion(a.renderOrientation).add(a.renderPosition);
      if (this.emitTick) this.effects.emit('blackSmoke', _p, _drift);
    } else {
      // Per-engine smoke & independent engine fires at each nacelle's own position.
      for (let i = 0; i < d.engines.length; i++) {
        const eng = d.engines[i];
        const pt = c.enginePoints[i] ?? c.enginePoint;
        if (eng.onFire) {
          _p.copy(pt).applyQuaternion(a.renderOrientation).add(a.renderPosition);
          this.effects.emit('fire', _p, _drift);
          if (this.emitTick) this.effects.emit('blackSmoke', _p, _drift);
        } else if (eng.health < 0.6 && Math.random() < 0.9 - eng.health) {
          _p.copy(pt).applyQuaternion(a.renderOrientation).add(a.renderPosition);
          this.effects.emit(eng.health < 0.25 ? 'blackSmoke' : 'smoke', _p, _drift);
        }
      }
    }
    if (d.fuelLeak && !d.destroyed && this.emitTick) {
      // A thin mist of fuel from the tank, streaming behind.
      _p.copy(c.fuelPoint).applyQuaternion(a.renderOrientation).add(a.renderPosition);
      this.effects.emit('vapour', _p, _drift);
    }
  }

  private refreshList(): void {
    this.all.length = 0;
    this.all.push(this.player, ...this.enemies.filter((e) => !e.exploded).map((e) => e.combatant));
  }
}
