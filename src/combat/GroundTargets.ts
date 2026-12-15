import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import type { HitZone } from '../aircraft/model/contract';
import type { GroundProvider } from '../flight/FlightModel';
import type { Combatant } from './Combatant';
import type { Effects } from './Effects';

export interface BalloonSite {
  x: number;
  z: number;
  agl: number;
  name?: string;
}

export interface TargetHitResult {
  kind: 'balloon' | 'aa';
  destroyed: boolean;
  point: Vector3;
}

export interface ObservationBalloon {
  readonly id: number;
  readonly name: string;
  readonly position: Vector3;
  readonly basePosition: Vector3;
  readonly root: Group;
  readonly envelope: Group;
  readonly cable: Mesh;
  hp: number;
  readonly maxHp: number;
  destroyed: boolean;
  burnTimer: number;
}

export interface AAGun {
  readonly id: number;
  readonly position: Vector3;
  readonly root: Group;
  readonly turret: Group;
  readonly barrel: Mesh;
  hp: number;
  readonly maxHp: number;
  destroyed: boolean;
  cooldown: number;
  smokeTimer: number;
}

const BALLOON_HP = 120;
const BALLOON_HIT_RADIUS = 19;
const AA_HP = 55;
const AA_HIT_RADIUS = 9.5;
const AA_RANGE = 1750;
const FLAK_SPLASH_RADIUS = 42;
const FLAK_ZONES: readonly HitZone[] = ['wing_L', 'wing_R', 'fuselage', 'tail', 'engine'];

const _seg = new Vector3();
const _toCenter = new Vector3();
const _closest = new Vector3();
const _burstPos = new Vector3();
const _drift = new Vector3();

const mat = (color: number, extra: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) =>
  new MeshStandardMaterial({ color, flatShading: true, roughness: 0.88, metalness: 0.06, ...extra });

/** Distance from a point to a line segment [a, b]. */
function pointToSegmentDistSq(a: Vector3, b: Vector3, c: Vector3, outClosest: Vector3): number {
  _seg.subVectors(b, a);
  const lenSq = _seg.lengthSq();
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, _toCenter.subVectors(c, a).dot(_seg) / lenSq)) : 0;
  outClosest.copy(a).addScaledVector(_seg, t);
  return outClosest.distanceToSquared(c);
}

/**
 * Destructible mission ground/tethered targets:
 * - Enemy observation balloons (hydrogen-filled Drachen/Caquot with tether cable & winch)
 * - Sandbagged AA gun pits defending each balloon (fire leading flak bursts
 *   that damage the player on proximity, and can be strafed and destroyed to silence them)
 */
export class GroundTargetSystem {
  readonly group = new Group();
  readonly balloons: ObservationBalloon[] = [];
  readonly aaGuns: AAGun[] = [];
  private emitClock = 0;

  constructor(private readonly ground: GroundProvider) {
    this.group.name = 'ground-targets';
  }

  get balloonsTotal(): number {
    return this.balloons.length;
  }

  get balloonsDestroyed(): number {
    return this.balloons.filter((b) => b.destroyed).length;
  }

  get aaTotal(): number {
    return this.aaGuns.length;
  }

  get aaDestroyed(): number {
    return this.aaGuns.filter((g) => g.destroyed).length;
  }

  get livingBalloons(): ObservationBalloon[] {
    return this.balloons.filter((b) => !b.destroyed);
  }

  get livingAAGuns(): AAGun[] {
    return this.aaGuns.filter((g) => !g.destroyed);
  }

  clear(): void {
    while (this.group.children.length > 0) this.group.remove(this.group.children[0]);
    this.balloons.length = 0;
    this.aaGuns.length = 0;
  }

  /** Populate tethered enemy balloons and defending AA gun pits at each site. */
  spawnBalloonSites(sites: readonly BalloonSite[]): void {
    this.clear();
    const balloonMat = mat(0xc9a964);
    const finMat = mat(0xb28f4a);
    const cableMat = mat(0x262626);
    const winchMat = mat(0x4b4a3e);
    const sandbagMat = mat(0xb8a98a);
    const steelMat = mat(0x3b4046, { metalness: 0.45, roughness: 0.55 });
    const woodMat = mat(0x6e5334);

    let aaId = 0;
    sites.forEach((site, idx) => {
      const gy = Math.max(0, this.ground.heightAt(site.x, site.z));
      const pos = new Vector3(site.x, gy + site.agl, site.z);
      const basePos = new Vector3(site.x, gy, site.z);

      const root = new Group();
      const envelope = new Group();
      envelope.position.copy(pos);

      const body = new Mesh(new SphereGeometry(11.5, 10, 8), balloonMat);
      body.scale.set(0.95, 0.95, 2.4);
      envelope.add(body);

      for (let k = 0; k < 3; k++) {
        const fin = new Mesh(new BoxGeometry(1.6, 9.5, 11.5), finMat);
        const a = (k * Math.PI * 2) / 3;
        fin.position.set(Math.sin(a) * 8.2, Math.cos(a) * 8.2, 17.5);
        fin.rotation.z = -a;
        envelope.add(fin);
      }
      // Observer wicker basket hanging below envelope.
      const basket = new Mesh(new BoxGeometry(2.4, 2.2, 2.4), woodMat);
      basket.position.set(0, -15, 0);
      envelope.add(basket);
      root.add(envelope);

      // Tether cable + ground winch block.
      const cable = new Mesh(new CylinderGeometry(0.22, 0.22, site.agl, 4), cableMat);
      cable.position.set(site.x, gy + site.agl / 2, site.z);
      root.add(cable);

      const winch = new Mesh(new BoxGeometry(7, 3.2, 10), winchMat);
      winch.position.set(site.x, gy + 1.6, site.z);
      root.add(winch);

      this.group.add(root);
      this.balloons.push({
        id: idx,
        name: site.name ?? `Balloon ${idx + 1}`,
        position: pos,
        basePosition: basePos,
        root,
        envelope,
        cable,
        hp: BALLOON_HP,
        maxHp: BALLOON_HP,
        destroyed: false,
        burnTimer: 0,
      });

      // Spawn 2 sandbagged AA gun pits defending each balloon site.
      const offsets: [number, number][] = [
        [85, 55],
        [-75, -65],
      ];
      for (const [ox, oz] of offsets) {
        const gx = site.x + ox;
        const gz = site.z + oz;
        const gElev = this.ground.heightAt(gx, gz);
        if (gElev <= 1) continue;

        const aaRoot = new Group();
        aaRoot.position.set(gx, gElev, gz);

        // Octagonal sandbag berm (open-topped pit).
        for (let s = 0; s < 8; s++) {
          const ang = (s / 8) * Math.PI * 2;
          const wall = new Mesh(new BoxGeometry(4.4, 2.1, 1.8), sandbagMat);
          wall.position.set(Math.cos(ang) * 5.2, 1.05, Math.sin(ang) * 5.2);
          wall.rotation.y = -ang + Math.PI / 2;
          aaRoot.add(wall);
        }
        // Timber gun deck + ammo crate.
        const deck = new Mesh(new CylinderGeometry(4.6, 4.8, 0.4, 8), woodMat);
        deck.position.y = 0.2;
        aaRoot.add(deck);
        const crate = new Mesh(new BoxGeometry(2.2, 1.4, 1.6), woodMat);
        crate.position.set(2.4, 0.9, -1.6);
        aaRoot.add(crate);

        // Rotating turret + elevated AA gun barrel.
        const turret = new Group();
        turret.position.y = 1.6;
        const pedestal = new Mesh(new CylinderGeometry(0.9, 1.2, 1.6, 6), steelMat);
        turret.add(pedestal);
        const barrel = new Mesh(new CylinderGeometry(0.28, 0.42, 6.2, 6).translate(0, 3.1, 0), steelMat);
        barrel.rotation.x = 0.55;
        turret.add(barrel);
        aaRoot.add(turret);

        this.group.add(aaRoot);
        this.aaGuns.push({
          id: aaId++,
          position: new Vector3(gx, gElev + 1.8, gz),
          root: aaRoot,
          turret,
          barrel,
          hp: AA_HP,
          maxHp: AA_HP,
          destroyed: false,
          cooldown: 1.5 + ((aaId * 1.37) % 2.4),
          smokeTimer: 0,
        });
      }
    });
  }

  /** Test a player bullet segment against living balloons and AA gun pits. */
  testBullet(prev: Vector3, curr: Vector3, damage: number, effects: Effects): TargetHitResult | null {
    for (const b of this.balloons) {
      if (b.destroyed) continue;
      if (pointToSegmentDistSq(prev, curr, b.position, _closest) <= BALLOON_HIT_RADIUS * BALLOON_HIT_RADIUS) {
        b.hp -= damage;
        effects.emit('spark', _closest);
        if (b.hp <= 0) {
          b.destroyed = true;
          b.burnTimer = 4.2;
          b.cable.visible = false;
          // Hydrogen fireball!
          effects.explode(b.position);
          for (let k = 0; k < 14; k++) effects.emit('fire', b.position);
          return { kind: 'balloon', destroyed: true, point: _closest.clone() };
        }
        effects.emit('smoke', _closest);
        return { kind: 'balloon', destroyed: false, point: _closest.clone() };
      }
    }

    for (const g of this.aaGuns) {
      if (g.destroyed) continue;
      if (pointToSegmentDistSq(prev, curr, g.position, _closest) <= AA_HIT_RADIUS * AA_HIT_RADIUS) {
        g.hp -= damage;
        effects.emit('spark', _closest);
        if (g.hp <= 0) {
          g.destroyed = true;
          g.smokeTimer = 28;
          g.barrel.visible = false;
          effects.explode(g.position);
          return { kind: 'aa', destroyed: true, point: _closest.clone() };
        }
        effects.emit('dust', _closest);
        return { kind: 'aa', destroyed: false, point: _closest.clone() };
      }
    }
    return null;
  }

  /** Apply bomb blast splash damage to all living AA guns and balloons within radius. */
  applyBlast(
    center: Vector3,
    radius: number,
    maxDamage: number,
    effects: Effects,
  ): { hits: number; aaDestroyed: number; balloonsDestroyed: number } {
    let hits = 0;
    let aaDestroyed = 0;
    let balloonsDestroyed = 0;
    if (radius <= 0 || maxDamage <= 0) return { hits, aaDestroyed, balloonsDestroyed };

    for (const g of this.aaGuns) {
      if (g.destroyed) continue;
      const dist = g.position.distanceTo(center);
      if (dist > radius) continue;
      const dmg = maxDamage * (1 - dist / radius);
      g.hp -= dmg;
      hits++;
      if (g.hp <= 0) {
        g.destroyed = true;
        g.smokeTimer = 28;
        g.barrel.visible = false;
        effects.explode(g.position);
        aaDestroyed++;
      } else {
        effects.emit('dust', g.position);
      }
    }

    for (const b of this.balloons) {
      if (b.destroyed) continue;
      const dist = Math.min(b.position.distanceTo(center), b.basePosition.distanceTo(center));
      if (dist > radius) continue;
      const dmg = maxDamage * (1 - dist / radius);
      b.hp -= dmg;
      hits++;
      if (b.hp <= 0) {
        b.destroyed = true;
        b.burnTimer = 4.2;
        b.cable.visible = false;
        effects.explode(b.position);
        for (let k = 0; k < 14; k++) effects.emit('fire', b.position);
        balloonsDestroyed++;
      } else {
        effects.emit('smoke', b.position);
      }
    }

    return { hits, aaDestroyed, balloonsDestroyed };
  }

  /** Step burning balloons, AA gun tracking/firing, and flak shrapnel hits on the player. */
  step(
    dt: number,
    player: Combatant,
    effects: Effects,
    onFlakDamage?: (zone: HitZone, damage: number, burstPoint: Vector3) => void,
  ): void {
    this.emitClock += dt;
    const emitNow = this.emitClock >= 0.08;
    if (emitNow) this.emitClock = 0;

    // 1. Update balloons (damaged smoke & burning collapse).
    for (const b of this.balloons) {
      if (b.destroyed) {
        if (b.burnTimer > 0) {
          b.burnTimer -= dt;
          // Deflate and plunge in flames.
          b.envelope.position.y = Math.max(b.basePosition.y + 4, b.envelope.position.y - 26 * dt);
          b.envelope.scale.multiplyScalar(Math.max(0.25, 1 - 0.35 * dt));
          b.envelope.rotation.z += 0.9 * dt;
          if (emitNow) {
            effects.emit('fire', b.envelope.position);
            effects.emit('blackSmoke', b.envelope.position);
          }
          if (b.burnTimer <= 0) b.envelope.visible = false;
        }
      } else if (b.hp < b.maxHp * 0.65 && emitNow) {
        effects.emit('blackSmoke', b.position);
      }
    }

    // 2. Update AA gun pits (smoke if destroyed, track & fire flak if alive).
    const pPos = player.fm.position;
    const pVel = player.fm.velocity;
    const playerAlive = player.alive && !player.fm.onGround;

    for (const g of this.aaGuns) {
      if (g.destroyed) {
        if (g.smokeTimer > 0) {
          g.smokeTimer -= dt;
          if (emitNow) effects.emit('blackSmoke', g.position);
        }
        continue;
      }

      const dx = pPos.x - g.position.x;
      const dy = pPos.y - g.position.y;
      const dz = pPos.z - g.position.z;
      const horiz = Math.hypot(dx, dz);

      if (horiz < AA_RANGE && dy > 35 && playerAlive) {
        // Rotate turret to track the player.
        g.turret.rotation.y = Math.atan2(dx, dz);
        g.barrel.rotation.x = Math.max(0.15, Math.min(1.25, Math.PI / 2 - Math.atan2(dy, horiz)));

        g.cooldown -= dt;
        if (g.cooldown <= 0) {
          g.cooldown = 2.6 + Math.random() * 1.4;
          // Muzzle flash on the ground pit so sharp-eyed pilots can spot the gun!
          effects.emit('fire', g.position);
          effects.emit('smoke', g.position);

          // Lead the player's current trajectory with realistic AA gunnery spread.
          const leadTime = 1.15;
          _burstPos.set(
            pPos.x + pVel.x * leadTime + (Math.random() - 0.5) * 68,
            Math.max(this.ground.heightAt(pPos.x, pPos.z) + 35, pPos.y + pVel.y * leadTime + (Math.random() - 0.5) * 44),
            pPos.z + pVel.z * leadTime + (Math.random() - 0.5) * 68,
          );

          // Dark AA flak puff cluster (orange flash + lingering black smoke cloud).
          effects.emit('fire', _burstPos);
          for (let k = 0; k < 4; k++) {
            _drift.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 14);
            effects.emit('blackSmoke', _burstPos, _drift);
          }

          // Proximity shrapnel check: if the player is right inside the burst radius, take light shrapnel damage!
          const dist = _burstPos.distanceTo(pPos);
          if (dist < FLAK_SPLASH_RADIUS) {
            const severity = 1 - dist / FLAK_SPLASH_RADIUS;
            const dmg = 10 + severity * 18;
            const zone = FLAK_ZONES[Math.floor(Math.random() * FLAK_ZONES.length)];
            onFlakDamage?.(zone, dmg, _burstPos.clone());
          }
        }
      }
    }
  }
}
