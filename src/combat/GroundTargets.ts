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
import type { Combatant, Team } from './Combatant';
import type { Effects } from './Effects';

export interface BalloonSite {
  x: number;
  z: number;
  agl: number;
  name?: string;
}

export interface BaseSite {
  x: number;
  z: number;
  name: string;
}

export interface TargetHitResult {
  kind: 'balloon' | 'aa' | 'base';
  team?: Team;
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
  readonly team: Team;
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

export interface BaseTarget {
  readonly team: Team;
  readonly name: string;
  readonly position: Vector3;
  readonly root: Group;
  readonly structures: Group;
  hp: number;
  readonly maxHp: number;
  destroyed: boolean;
  smokeTimer: number;
}

const BALLOON_HP = 120;
const BALLOON_HIT_RADIUS = 19;
const AA_HP = 55;
const AA_HIT_RADIUS = 9.5;
const BASE_HP = 2100;
const BASE_HIT_RADIUS = 38;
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
 * - Sandbagged AA gun pits (team-affiliated; fire leading flak bursts at hostile aircraft)
 * - Opposing Base Assault compounds (hangars, command bunker, fuel depot, defended by AA)
 */
export class GroundTargetSystem {
  readonly group = new Group();
  readonly balloons: ObservationBalloon[] = [];
  readonly aaGuns: AAGun[] = [];
  readonly bases: BaseTarget[] = [];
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

  baseFor(team: Team): BaseTarget | undefined {
    return this.bases.find((b) => b.team === team);
  }

  clear(): void {
    while (this.group.children.length > 0) this.group.remove(this.group.children[0]);
    this.balloons.length = 0;
    this.aaGuns.length = 0;
    this.bases.length = 0;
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
          team: 'enemy',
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

  /** Spawn a single defended base compound for asymmetric Raid/Escort or Intercept/Defend missions. */
  spawnMissionBase(team: Team, site: BaseSite, hp = BASE_HP, aaCount = 2): void {
    this.spawnBaseSpecs([{ team, site, hp, aaCount }]);
  }

  /** Spawn opposing Allied and Enemy base compounds with defending AA gun pits. */
  spawnBases(friendly: BaseSite, enemy: BaseSite, hp = BASE_HP, aaCount = 2): void {
    this.spawnBaseSpecs([
      { team: 'player', site: friendly, hp, aaCount },
      { team: 'enemy', site: enemy, hp, aaCount },
    ]);
  }

  private spawnBaseSpecs(specs: readonly { team: Team; site: BaseSite; hp: number; aaCount: number }[]): void {
    this.clear();
    const concreteMat = mat(0x7c7b72);
    const roofAllied = mat(0x3a6486);
    const roofEnemy = mat(0x883530);
    const hangarWall = mat(0x9a917e);
    const fuelMat = mat(0x565c52, { metalness: 0.35, roughness: 0.6 });
    const sandbagMat = mat(0xb8a98a);
    const steelMat = mat(0x3b4046, { metalness: 0.45, roughness: 0.55 });
    const woodMat = mat(0x6e5334);

    let aaId = 0;

    for (const { team, site, hp, aaCount } of specs) {
      const roofMat = team === 'player' ? roofAllied : roofEnemy;
      const gy = Math.max(1, this.ground.heightAt(site.x, site.z));
      const root = new Group();
      root.position.set(site.x, gy, site.z);

      // Ground apron pad.
      const pad = new Mesh(new CylinderGeometry(46, 48, 0.5, 12), mat(0x6c6555));
      pad.position.y = 0.25;
      root.add(pad);

      const structures = new Group();
      // Main command bunker.
      const bunker = new Mesh(new BoxGeometry(22, 8.5, 18), concreteMat);
      bunker.position.set(0, 4.25, 0);
      structures.add(bunker);
      const bunkerRoof = new Mesh(new BoxGeometry(23.5, 1.4, 19.5), roofMat);
      bunkerRoof.position.set(0, 9.1, 0);
      structures.add(bunkerRoof);

      // Two supply hangars flanking the bunker.
      for (const sx of [-24, 24]) {
        const hangar = new Mesh(new BoxGeometry(16, 9, 26), hangarWall);
        hangar.position.set(sx, 4.5, 4);
        structures.add(hangar);
        const hRoof = new Mesh(new BoxGeometry(17.5, 1.5, 27.5), roofMat);
        hRoof.position.set(sx, 9.6, 4);
        structures.add(hRoof);
      }

      // Fuel depot tanks.
      for (const tx of [-9, 0, 9]) {
        const tank = new Mesh(new CylinderGeometry(3.4, 3.4, 7.5, 10), fuelMat);
        tank.position.set(tx, 3.75, -20);
        structures.add(tank);
      }

      root.add(structures);
      this.group.add(root);
      this.bases.push({
        team,
        name: site.name,
        position: new Vector3(site.x, gy + 5, site.z),
        root,
        structures,
        hp,
        maxHp: hp,
        destroyed: false,
        smokeTimer: 0,
      });

      // Defending AA gun pits spaced evenly around the base perimeter.
      const offsets: [number, number][] =
        aaCount >= 3
          ? [
              [80, 50],
              [-80, 50],
              [0, -85],
            ]
          : [
              [75, 55],
              [-75, -55],
            ];
      for (const [ox, oz] of offsets.slice(0, aaCount)) {
        const gx = site.x + ox;
        const gz = site.z + oz;
        const gElev = Math.max(1, this.ground.heightAt(gx, gz));
        const aaRoot = new Group();
        aaRoot.position.set(gx, gElev, gz);
        for (let s = 0; s < 8; s++) {
          const ang = (s / 8) * Math.PI * 2;
          const wall = new Mesh(new BoxGeometry(4.4, 2.1, 1.8), sandbagMat);
          wall.position.set(Math.cos(ang) * 5.2, 1.05, Math.sin(ang) * 5.2);
          wall.rotation.y = -ang + Math.PI / 2;
          aaRoot.add(wall);
        }
        const deck = new Mesh(new CylinderGeometry(4.6, 4.8, 0.4, 8), woodMat);
        deck.position.y = 0.2;
        aaRoot.add(deck);
        const turret = new Group();
        turret.position.y = 1.6;
        turret.add(new Mesh(new CylinderGeometry(0.9, 1.2, 1.6, 6), steelMat));
        const barrel = new Mesh(new CylinderGeometry(0.28, 0.42, 6.2, 6).translate(0, 3.1, 0), steelMat);
        barrel.rotation.x = 0.55;
        turret.add(barrel);
        aaRoot.add(turret);
        this.group.add(aaRoot);

        this.aaGuns.push({
          id: aaId++,
          team,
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
    }
  }

  /** Test a bullet segment against opposing-team balloons, AA gun pits, and bases. */
  testBullet(
    prev: Vector3,
    curr: Vector3,
    damage: number,
    effects: Effects,
    attackerTeam: Team = 'player',
  ): TargetHitResult | null {
    if (attackerTeam === 'player') {
      for (const b of this.balloons) {
        if (b.destroyed) continue;
        if (pointToSegmentDistSq(prev, curr, b.position, _closest) <= BALLOON_HIT_RADIUS * BALLOON_HIT_RADIUS) {
          b.hp -= damage;
          effects.emit('spark', _closest);
          if (b.hp <= 0) {
            b.destroyed = true;
            b.burnTimer = 4.2;
            b.cable.visible = false;
            effects.explode(b.position);
            for (let k = 0; k < 14; k++) effects.emit('fire', b.position);
            return { kind: 'balloon', team: 'enemy', destroyed: true, point: _closest.clone() };
          }
          effects.emit('smoke', _closest);
          return { kind: 'balloon', team: 'enemy', destroyed: false, point: _closest.clone() };
        }
      }
    }

    for (const g of this.aaGuns) {
      if (g.destroyed || g.team === attackerTeam) continue;
      if (pointToSegmentDistSq(prev, curr, g.position, _closest) <= AA_HIT_RADIUS * AA_HIT_RADIUS) {
        g.hp -= damage;
        effects.emit('spark', _closest);
        if (g.hp <= 0) {
          g.destroyed = true;
          g.smokeTimer = 28;
          g.barrel.visible = false;
          effects.explode(g.position);
          return { kind: 'aa', team: g.team, destroyed: true, point: _closest.clone() };
        }
        effects.emit('dust', _closest);
        return { kind: 'aa', team: g.team, destroyed: false, point: _closest.clone() };
      }
    }

    for (const base of this.bases) {
      if (base.destroyed || base.team === attackerTeam) continue;
      if (pointToSegmentDistSq(prev, curr, base.position, _closest) <= BASE_HIT_RADIUS * BASE_HIT_RADIUS) {
        base.hp = Math.max(0, base.hp - damage * 0.65);
        effects.emit('spark', _closest);
        if (base.hp <= 0) {
          this.destroyBase(base, effects);
          return { kind: 'base', team: base.team, destroyed: true, point: _closest.clone() };
        }
        effects.emit('dust', _closest);
        return { kind: 'base', team: base.team, destroyed: false, point: _closest.clone() };
      }
    }
    return null;
  }

  /** Apply bomb blast splash damage to all living opposing AA guns, balloons, and bases within radius. */
  applyBlast(
    center: Vector3,
    radius: number,
    maxDamage: number,
    effects: Effects,
    attackerTeam: Team = 'player',
  ): { hits: number; aaDestroyed: number; balloonsDestroyed: number; basesDestroyed: Team[] } {
    let hits = 0;
    let aaDestroyed = 0;
    let balloonsDestroyed = 0;
    const basesDestroyed: Team[] = [];
    if (radius <= 0 || maxDamage <= 0) return { hits, aaDestroyed, balloonsDestroyed, basesDestroyed };

    for (const g of this.aaGuns) {
      if (g.destroyed || g.team === attackerTeam) continue;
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

    if (attackerTeam === 'player') {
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
    }

    for (const base of this.bases) {
      if (base.destroyed || base.team === attackerTeam) continue;
      // Measure distance to the edge of the base compound so bombs inside the compound deal full damage.
      const dist = Math.max(0, base.position.distanceTo(center) - BASE_HIT_RADIUS * 0.75);
      if (dist > radius) continue;
      const dmg = maxDamage * (1 - dist / radius);
      base.hp = Math.max(0, base.hp - dmg);
      hits++;
      if (base.hp <= 0) {
        this.destroyBase(base, effects);
        basesDestroyed.push(base.team);
      } else {
        effects.emit('blackSmoke', base.position);
      }
    }

    return { hits, aaDestroyed, balloonsDestroyed, basesDestroyed };
  }

  private destroyBase(base: BaseTarget, effects: Effects): void {
    base.destroyed = true;
    base.smokeTimer = 60;
    base.structures.scale.y = 0.22;
    effects.explode(base.position);
    for (let k = 0; k < 16; k++) {
      _drift.set((Math.random() - 0.5) * 26, 6 + Math.random() * 18, (Math.random() - 0.5) * 26);
      effects.emit('fire', base.position, _drift);
      effects.emit('blackSmoke', base.position, _drift);
    }
  }

  /** Step burning balloons, smoking bases, AA gun tracking/firing, and flak shrapnel hits. */
  step(
    dt: number,
    targets: Combatant | readonly Combatant[],
    effects: Effects,
    onFlakDamage?: (zone: HitZone, damage: number, burstPoint: Vector3, victim: Combatant) => void,
    aaScale = 1,
  ): void {
    const combatants = Array.isArray(targets) ? targets : [targets];
    this.emitClock += dt;
    const emitNow = this.emitClock >= 0.08;
    if (emitNow) this.emitClock = 0;

    // 1. Update balloons (damaged smoke & burning collapse).
    for (const b of this.balloons) {
      if (b.destroyed) {
        if (b.burnTimer > 0) {
          b.burnTimer -= dt;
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

    // 2. Update bases (smoke when damaged or burning ruins when destroyed).
    for (const base of this.bases) {
      if (base.destroyed) {
        if (base.smokeTimer > 0) {
          base.smokeTimer -= dt;
          if (emitNow) {
            effects.emit('blackSmoke', base.position);
            if (Math.random() < 0.35) effects.emit('fire', base.position);
          }
        }
      } else if (base.hp < base.maxHp * 0.7 && emitNow && Math.random() < 0.5) {
        effects.emit('blackSmoke', base.position);
      }
    }

    // 3. Update AA gun pits (each gun tracks & fires flak at the nearest opposing airborne aircraft).
    for (const g of this.aaGuns) {
      if (g.destroyed) {
        if (g.smokeTimer > 0) {
          g.smokeTimer -= dt;
          if (emitNow) effects.emit('blackSmoke', g.position);
        }
        continue;
      }

      let best: Combatant | null = null;
      let bestHoriz = AA_RANGE;
      for (const c of combatants) {
        if (c.team === g.team || !c.alive || c.fm.onGround) continue;
        const dy = c.fm.position.y - g.position.y;
        if (dy <= 35) continue;
        const horiz = Math.hypot(c.fm.position.x - g.position.x, c.fm.position.z - g.position.z);
        if (horiz < bestHoriz) {
          bestHoriz = horiz;
          best = c;
        }
      }
      if (!best) continue;

      const pPos = best.fm.position;
      const pVel = best.fm.velocity;
      const dx = pPos.x - g.position.x;
      const dy = pPos.y - g.position.y;
      const dz = pPos.z - g.position.z;

      g.turret.rotation.y = Math.atan2(dx, dz);
      g.barrel.rotation.x = Math.max(0.15, Math.min(1.25, Math.PI / 2 - Math.atan2(dy, bestHoriz)));

      g.cooldown -= dt;
      if (g.cooldown <= 0) {
        const s = g.team === 'enemy' ? Math.max(0.25, aaScale) : 1;
        const scatterScale = 1 / Math.sqrt(s);
        g.cooldown = (2.6 + Math.random() * 1.4) / s;
        effects.emit('fire', g.position);
        effects.emit('smoke', g.position);

        const leadTime = 1.15;
        _burstPos.set(
          pPos.x + pVel.x * leadTime + (Math.random() - 0.5) * 68 * scatterScale,
          Math.max(
            this.ground.heightAt(pPos.x, pPos.z) + 35,
            pPos.y + pVel.y * leadTime + (Math.random() - 0.5) * 44 * scatterScale,
          ),
          pPos.z + pVel.z * leadTime + (Math.random() - 0.5) * 68 * scatterScale,
        );

        effects.emit('fire', _burstPos);
        for (let k = 0; k < 4; k++) {
          _drift.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 14);
          effects.emit('blackSmoke', _burstPos, _drift);
        }

        const dist = _burstPos.distanceTo(pPos);
        if (dist < FLAK_SPLASH_RADIUS) {
          const severity = 1 - dist / FLAK_SPLASH_RADIUS;
          const dmg = 10 + severity * 18;
          const zone = FLAK_ZONES[Math.floor(Math.random() * FLAK_ZONES.length)];
          onFlakDamage?.(zone, dmg, _burstPos.clone(), best);
        }
      }
    }
  }
}
