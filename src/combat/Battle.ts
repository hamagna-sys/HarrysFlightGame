import { type Scene, Vector3 } from 'three';
import type { AircraftSpec } from '../aircraft/types';
import { applyLivery, ENEMY_LIVERIES } from '../aircraft/livery';
import type { GroundProvider } from '../flight/FlightModel';
import { BulletSystem } from './Bullets';
import { Combatant } from './Combatant';
import { Effects } from './Effects';
import { EnemyPilot } from './EnemyPilot';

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
  onPlayerHit?: (target: Combatant) => void;
  /** The player was hit. */
  onPlayerDamaged?: () => void;
  /** An enemy went down (shot down or flew into the ground). */
  onKill?: () => void;
}

const _p = new Vector3();
const _fwd = new Vector3();
const _drift = new Vector3();

/** The fight: the player, the enemies, every round in the air and the smoke. */
export class Battle {
  readonly bullets = new BulletSystem();
  readonly effects = new Effects();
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
  ) {
    scene.add(this.bullets.mesh, this.effects.mesh);
  }

  /** Living enemies, for markers and the minimap. */
  get targets(): Combatant[] {
    return this.enemies.filter((e) => !e.exploded).map((e) => e.combatant);
  }

  /** Start over: player repaired, enemies replaced, sky cleared. */
  reset(): void {
    this.player.repair();
    this.playerExploded = false;
    for (const e of this.enemies) this.scene.remove(e.combatant.aircraft.model.root);
    this.enemies.length = 0;
    this.bullets.clear();
    this.effects.clear();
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

  /** After the physics step: guns fire, rounds fly, hits land. */
  fight(dt: number, playerTrigger: boolean): void {
    const player = this.player;
    player.firing = playerTrigger && player.alive;
    for (const c of this.all) {
      c.damage.update(dt);
      c.guns?.update(dt, c.firing && c.alive, c, this.bullets, Math.random);
    }
    const hits = this.bullets.step(dt, this.all, this.ground, (p) => {
      if (Math.random() < 0.3) this.effects.emit('dust', p);
    });
    for (const h of hits) {
      const wasAlive = !h.target.damage.destroyed;
      h.target.damage.hit(h.zone, h.bullet.damage, h.target.fm, Math.random, h.target.guns);
      for (let i = 0; i < 3; i++) this.effects.emit('spark', h.point, h.target.fm.velocity);
      if (h.bullet.owner === player && h.target !== player) this.events.onPlayerHit?.(h.target);
      if (h.target === player) this.events.onPlayerDamaged?.();
      if (wasAlive && h.target.damage.destroyed) this.countKill(h.target);
    }
    for (const e of this.enemies) {
      if (e.combatant.fm.crashReason) this.countKill(e.combatant); // flew into the ground counts too
    }
  }

  /** Once per frame: smoke, fire, wrecks, replacements, and the visuals. */
  update(dt: number, blend: number, running: boolean, camera?: Vector3): void {
    for (const e of this.enemies) e.combatant.aircraft.syncVisual(running ? dt : 0, blend);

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
          this.effects.explode(fm.position);
          e.combatant.aircraft.model.root.visible = false;
          this.refreshList(); // wrecks can't be hit
        }
        if (e.exploded) {
          e.wreckTimer += dt;
          if (e.wreckTimer < 3 && Math.random() < dt * 20) this.effects.emit('blackSmoke', fm.position);
          if (e.wreckTimer > WRECK_TIME) {
            this.scene.remove(e.combatant.aircraft.model.root);
            this.enemies.splice(this.enemies.indexOf(e), 1);
            this.spawnEnemy();
          }
        }
      }
      if (this.player.fm.crashReason && this.player.damage.destroyed && !this.playerExploded) {
        this.playerExploded = true;
        this.effects.explode(this.player.fm.position);
      }
      this.effects.update(dt, camera);
    }
    this.bullets.sync();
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
    _p.copy(c.enginePoint).applyQuaternion(a.renderOrientation).add(a.renderPosition);
    // Puffs keep a little of the aircraft's speed so the trail starts smoothly.
    _drift.copy(fm.velocity).multiplyScalar(0.15);
    if (d.onFire) {
      this.effects.emit('fire', _p, _drift);
      this.effects.emit('fire', _p, _drift);
      if (this.emitTick) this.effects.emit('blackSmoke', _p, _drift);
    } else if (d.destroyed) {
      if (this.emitTick) this.effects.emit('blackSmoke', _p, _drift);
    } else if (d.engine < 0.6 && Math.random() < 0.9 - d.engine) {
      this.effects.emit(d.engine < 0.25 ? 'blackSmoke' : 'smoke', _p, _drift);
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
