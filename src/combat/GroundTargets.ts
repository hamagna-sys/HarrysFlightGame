import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { AMMO_BELTS, type AmmoBeltId } from '../aircraft/loadouts';
import type { HitZone } from '../aircraft/model/contract';
import type { GroundProvider } from '../flight/FlightModel';
import type { Combatant, Team } from './Combatant';
import type { Effects } from './Effects';

export interface BalloonSite {
  x: number;
  z: number;
  agl: number;
  name?: string;
  team?: Team;
}

export interface BaseSite {
  x: number;
  z: number;
  name: string;
}

export interface ArtillerySite {
  x: number;
  z: number;
  team: Team;
  name: string;
  targetX: number;
  targetZ: number;
}

export interface DepotSite {
  x: number;
  z: number;
  team: Team;
  name: string;
}

export interface AASite {
  x: number;
  z: number;
  team: Team;
}

export type GroundUnitKind = 'tank' | 'armored-car' | 'infantry' | 'truck';

export interface GroundLaneSpec {
  id: string;
  name: string;
  /** Waypoints ordered from Allied side (index 0) to Enemy side (last index). */
  waypoints: readonly [number, number][];
  /** Assault lanes spawn tanks/armored cars/infantry; convoy lanes spawn supply trucks to depots. */
  kind: 'assault' | 'convoy';
  /** Optional No Man's Land crossing point so assault columns spawn in the opposing front/support trenches. */
  frontCenter?: readonly [number, number];
}

export interface FrontlineLayout {
  friendlyBase: BaseSite;
  enemyBase: BaseSite;
  /** Optional multi-base rear targets per side (e.g. HQ + Ammo Dump + Fuel Depot). Falls back to single base. */
  friendlyBases?: readonly BaseSite[];
  enemyBases?: readonly BaseSite[];
  balloons: readonly BalloonSite[];
  artillery: readonly ArtillerySite[];
  depots: readonly DepotSite[];
  aaPits: readonly AASite[];
  lanes: readonly GroundLaneSpec[];
}

export interface DestroyedUnitInfo {
  team: Team;
  kind: GroundUnitKind;
}

export interface TargetHitResult {
  kind: 'balloon' | 'aa' | 'base' | 'artillery' | 'depot' | 'unit';
  team?: Team;
  unitKind?: GroundUnitKind;
  destroyed: boolean;
  ricochet?: boolean;
  point: Vector3;
}

export interface ObservationBalloon {
  readonly id: number;
  readonly team: Team;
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

export interface ArtilleryGun {
  readonly id: number;
  readonly team: Team;
  readonly name: string;
  readonly position: Vector3;
  readonly targetPoint: Vector3;
  readonly root: Group;
  readonly barrel: Mesh;
  hp: number;
  readonly maxHp: number;
  destroyed: boolean;
  cooldown: number;
  smokeTimer: number;
}

export interface SupplyDepot {
  readonly id: number;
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

export interface GroundUnit {
  readonly id: number;
  readonly team: Team;
  readonly kind: GroundUnitKind;
  readonly laneId: string;
  readonly position: Vector3;
  readonly root: Group;
  readonly body: Group;
  readonly waypoints: readonly [number, number][];
  waypointIndex: number;
  speed: number;
  hp: number;
  readonly maxHp: number;
  readonly hitRadius: number;
  readonly engageRange: number;
  readonly dps: number;
  engaged: boolean;
  fireCooldown: number;
  destroyed: boolean;
  smokeTimer: number;
  marchPhase: number;
  heading: number;
}

const BALLOON_HP = 120;
const BALLOON_HIT_RADIUS = 19;
const AA_HP = 55;
const AA_HIT_RADIUS = 9.5;
const BASE_HP = 2100;
const BASE_HIT_RADIUS = 38;
const ARTILLERY_HP = 85;
const ARTILLERY_HIT_RADIUS = 11.5;
const DEPOT_HP = 260;
const DEPOT_HIT_RADIUS = 22;
const AA_RANGE = 1750;
const FLAK_SPLASH_RADIUS = 32;
const FLAK_BASE_SCATTER_H = 140;
const FLAK_BASE_SCATTER_V = 90;
const FLAK_DAMAGE_MIN = 6;
const FLAK_DAMAGE_SPAN = 12;
const FLAK_SHELL_SPEED = 850;
const FLAK_ZONES: readonly HitZone[] = ['wing_L', 'wing_R', 'fuselage', 'tail', 'engine'];

const CONVOY_WAVE_INTERVAL = 150;
const ASSAULT_WAVE_INTERVAL = 220;
/** Scales automatic ground-vs-ground skirmish DPS so columns fight visibly without wiping lanes too fast. */
const GROUND_SKIRMISH_DPS_SCALE = 0.18;

const _seg = new Vector3();
const _toCenter = new Vector3();
const _closest = new Vector3();
const _burstPos = new Vector3();
const _drift = new Vector3();

const mat = (color: number, extra: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) =>
  new MeshStandardMaterial({ color, flatShading: true, roughness: 0.88, metalness: 0.06, ...extra });

/** Fraction of blast radius that deals full peak damage before tapering to 0 at the rim. */
export const BLAST_LETHAL_CORE = 0.35;

/** Damage multiplier in [0, 1] for effective distance `dist` within `radius`. */
export function blastFalloff(dist: number, radius: number): number {
  if (radius <= 0 || dist >= radius) return 0;
  const core = radius * BLAST_LETHAL_CORE;
  if (dist <= core) return 1;
  return 1 - (dist - core) / (radius - core);
}

function horizontalDist(a: Vector3, b: Vector3): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/**
 * Checks whether segment [a, b] intersects a vertical cylinder centered at (cx, cz)
 * spanning [baseY, baseY + height] with horizontal radius `radius`.
 * Writes the closest intersection point to `out` and returns true on hit.
 */
function segmentHitsCylinder(
  a: Vector3,
  b: Vector3,
  cx: number,
  cz: number,
  baseY: number,
  height: number,
  radius: number,
  out: Vector3,
): boolean {
  const minY = baseY - 0.5;
  const maxY = baseY + height;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  if (Math.abs(dy) < 1e-6) {
    if (a.y < minY || a.y > maxY) return false;
  } else {
    const ty0 = (minY - a.y) / dy;
    const ty1 = (maxY - a.y) / dy;
    t0 = Math.max(t0, Math.min(ty0, ty1));
    t1 = Math.min(t1, Math.max(ty0, ty1));
    if (t0 > t1) return false;
  }
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lenSq = dx * dx + dz * dz;
  let t = t0;
  if (lenSq > 1e-6) {
    const tProj = ((cx - a.x) * dx + (cz - a.z) * dz) / lenSq;
    t = Math.max(t0, Math.min(t1, tProj));
  }
  const px = a.x + dx * t;
  const pz = a.z + dz * t;
  const rx = px - cx;
  const rz = pz - cz;
  if (rx * rx + rz * rz > radius * radius) return false;
  out.set(px, Math.max(baseY, a.y + dy * t), pz);
  return true;
}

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
  readonly artillery: ArtilleryGun[] = [];
  readonly depots: SupplyDepot[] = [];
  readonly units: GroundUnit[] = [];
  private emitClock = 0;
  private frontlineLayout: FrontlineLayout | null = null;
  private convoyTimer = CONVOY_WAVE_INTERVAL;
  private assaultTimer = ASSAULT_WAVE_INTERVAL;
  private nextUnitId = 0;
  private unitScale = 1;
  private aaFireScale = 1;
  private pendingFlak: { pos: Vector3; timer: number; team: Team }[] = [];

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

  get livingArtillery(): ArtilleryGun[] {
    return this.artillery.filter((a) => !a.destroyed);
  }

  get livingDepots(): SupplyDepot[] {
    return this.depots.filter((d) => !d.destroyed);
  }

  get livingUnits(): GroundUnit[] {
    return this.units.filter((u) => !u.destroyed);
  }

  /** Fraction (0..1) of a team's static frontline targets (artillery, depots, balloons) that have been destroyed. */
  frontlineLossRatio(team: Team): number {
    const art = this.artillery.filter((a) => a.team === team);
    const dep = this.depots.filter((d) => d.team === team);
    const bal = this.balloons.filter((b) => b.team === team);
    const total = art.length + dep.length + bal.length;
    if (total === 0) return 0;
    const lost =
      art.filter((a) => a.destroyed).length +
      dep.filter((d) => d.destroyed).length +
      bal.filter((b) => b.destroyed).length;
    return lost / total;
  }

  basesFor(team: Team): BaseTarget[] {
    return this.bases.filter((b) => b.team === team);
  }

  livingBasesFor(team: Team): BaseTarget[] {
    return this.bases.filter((b) => b.team === team && !b.destroyed);
  }

  totalBaseHp(team: Team): number {
    return this.bases.filter((b) => b.team === team).reduce((sum, b) => sum + Math.max(0, b.hp), 0);
  }

  totalBaseMaxHp(team: Team): number {
    return this.bases.filter((b) => b.team === team).reduce((sum, b) => sum + b.maxHp, 0);
  }

  baseFor(team: Team): BaseTarget | undefined {
    return this.bases.find((b) => b.team === team && !b.destroyed) ?? this.bases.find((b) => b.team === team);
  }

  clear(): void {
    while (this.group.children.length > 0) this.group.remove(this.group.children[0]);
    this.balloons.length = 0;
    this.aaGuns.length = 0;
    this.bases.length = 0;
    this.artillery.length = 0;
    this.depots.length = 0;
    this.units.length = 0;
    this.frontlineLayout = null;
    this.nextUnitId = 0;
    this.aaFireScale = 1;
    this.pendingFlak.length = 0;
  }

  /** Populate tethered enemy balloons and defending AA gun pits at each site. */
  spawnBalloonSites(sites: readonly BalloonSite[], aaPerSite = 2, aaFireScale = 1): void {
    this.clear();
    this.aaFireScale = Math.max(0.25, aaFireScale);
    const offsets: [number, number][] =
      aaPerSite <= 1
        ? [[85, 55]]
        : aaPerSite === 2
          ? [
              [85, 55],
              [-75, -65],
            ]
          : [
              [85, 55],
              [-75, -65],
              [0, 95],
            ];
    const activeOffsets = offsets.slice(0, Math.max(0, Math.round(aaPerSite)));
    let aaId = 0;
    sites.forEach((site, idx) => {
      this.addBalloon(idx, site, site.team ?? 'enemy');
      for (const [ox, oz] of activeOffsets) {
        const gx = site.x + ox;
        const gz = site.z + oz;
        if (this.ground.heightAt(gx, gz) <= 1) continue;
        this.addAAGun(aaId++, gx, gz, site.team ?? 'enemy');
      }
    });
  }

  private addBalloon(id: number, site: BalloonSite, team: Team): void {
    const balloonMat = mat(team === 'player' ? 0xbec8d0 : 0xc9a964);
    const finMat = mat(team === 'player' ? 0x62809b : 0xb28f4a);
    const cableMat = mat(0x262626);
    const winchMat = mat(0x4b4a3e);
    const woodMat = mat(0x6e5334);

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
    const basket = new Mesh(new BoxGeometry(2.4, 2.2, 2.4), woodMat);
    basket.position.set(0, -15, 0);
    envelope.add(basket);
    root.add(envelope);

    const cable = new Mesh(new CylinderGeometry(0.22, 0.22, site.agl, 4), cableMat);
    cable.position.set(site.x, gy + site.agl / 2, site.z);
    root.add(cable);

    const winch = new Mesh(new BoxGeometry(7, 3.2, 10), winchMat);
    winch.position.set(site.x, gy + 1.6, site.z);
    root.add(winch);

    this.group.add(root);
    this.balloons.push({
      id,
      team,
      name: site.name ?? `${team === 'player' ? 'Allied' : 'Enemy'} Balloon ${id + 1}`,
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
  }

  private addAAGun(id: number, gx: number, gz: number, team: Team): void {
    const sandbagMat = mat(0xb8a98a);
    const steelMat = mat(0x3b4046, { metalness: 0.45, roughness: 0.55 });
    const woodMat = mat(0x6e5334);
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
    const crate = new Mesh(new BoxGeometry(2.2, 1.4, 1.6), woodMat);
    crate.position.set(2.4, 0.9, -1.6);
    aaRoot.add(crate);

    const turret = new Group();
    turret.position.y = 1.6;
    turret.add(new Mesh(new CylinderGeometry(0.9, 1.2, 1.6, 6), steelMat));
    const barrel = new Mesh(new CylinderGeometry(0.28, 0.42, 6.2, 6).translate(0, 3.1, 0), steelMat);
    barrel.rotation.x = 0.55;
    turret.add(barrel);
    aaRoot.add(turret);

    this.group.add(aaRoot);
    this.aaGuns.push({
      id,
      team,
      position: new Vector3(gx, gElev + 1.8, gz),
      root: aaRoot,
      turret,
      barrel,
      hp: AA_HP,
      maxHp: AA_HP,
      destroyed: false,
      cooldown: 1.5 + ((id * 1.37) % 2.4),
      smokeTimer: 0,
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

  /**
   * Populate a full two-sided WW1 Frontline battlefield:
   * opposing rear bases, observation balloons, artillery batteries, supply depots,
   * forward AA pits, advancing assault columns (tanks, armored cars, infantry), and supply convoys.
   */
  spawnFrontline(layout: FrontlineLayout, baseHp = 2600, columnScale = 1): void {
    const friendlyBases = layout.friendlyBases && layout.friendlyBases.length > 0 ? layout.friendlyBases : [layout.friendlyBase];
    const enemyBases = layout.enemyBases && layout.enemyBases.length > 0 ? layout.enemyBases : [layout.enemyBase];
    this.spawnBaseSpecs([
      ...friendlyBases.map((site, i) => ({ team: 'player' as const, site, hp: baseHp, aaCount: i === 0 ? 3 : 2 })),
      ...enemyBases.map((site, i) => ({ team: 'enemy' as const, site, hp: baseHp, aaCount: i === 0 ? 3 : 2 })),
    ]);
    this.frontlineLayout = layout;
    this.unitScale = columnScale;
    this.convoyTimer = CONVOY_WAVE_INTERVAL;
    this.assaultTimer = ASSAULT_WAVE_INTERVAL;

    layout.balloons.forEach((site, idx) => this.addBalloon(idx, site, site.team ?? 'enemy'));
    let aaId = this.aaGuns.length;
    for (const pit of layout.aaPits) {
      if (this.ground.heightAt(pit.x, pit.z) <= 1) continue;
      this.addAAGun(aaId++, pit.x, pit.z, pit.team);
    }
    layout.artillery.forEach((site, idx) => this.addArtillery(idx, site));
    layout.depots.forEach((site, idx) => this.addDepot(idx, site));

    for (const lane of layout.lanes) {
      this.spawnLaneWave(lane, 'player', true);
      this.spawnLaneWave(lane, 'enemy', true);
    }
  }

  private addArtillery(id: number, site: ArtillerySite): void {
    const sandbagMat = mat(0xb8a98a);
    const woodMat = mat(0x6e5334);
    const steelMat = mat(site.team === 'player' ? 0x455056 : 0x4e4640, { metalness: 0.4, roughness: 0.6 });
    const gElev = Math.max(1, this.ground.heightAt(site.x, site.z));
    const yaw = Math.atan2(site.targetX - site.x, site.targetZ - site.z);

    const root = new Group();
    root.position.set(site.x, gElev, site.z);
    root.rotation.y = yaw;

    // Crescent sandbag parapet facing across No Man's Land.
    for (let k = -2; k <= 2; k++) {
      const ang = k * 0.48;
      const wall = new Mesh(new BoxGeometry(4.2, 2.0, 1.8), sandbagMat);
      wall.position.set(Math.sin(ang) * 5.6, 1.0, Math.cos(ang) * 5.6);
      wall.rotation.y = ang;
      root.add(wall);
    }
    // Timber platform & ammunition stack.
    root.add(new Mesh(new CylinderGeometry(4.5, 4.8, 0.35, 8), woodMat).translateY(0.18));
    root.add(new Mesh(new BoxGeometry(2.6, 1.4, 1.6), woodMat).translateX(-2.5).translateY(0.9).translateZ(-2.2));
    // Wheeled field howitzer.
    for (const sx of [-1.5, 1.5]) {
      const wheel = new Mesh(new CylinderGeometry(1.15, 1.15, 0.45, 8).rotateZ(Math.PI / 2), woodMat);
      wheel.position.set(sx, 1.15, 0);
      root.add(wheel);
    }
    root.add(new Mesh(new BoxGeometry(2.6, 1.5, 2.2), steelMat).translateY(1.4));
    const barrel = new Mesh(new CylinderGeometry(0.32, 0.48, 6.8, 6).rotateX(Math.PI / 2).translate(0, 0, 2.8), steelMat);
    barrel.position.set(0, 1.9, 0.2);
    barrel.rotation.x = -0.35;
    root.add(barrel);

    this.group.add(root);
    const ty = Math.max(1, this.ground.heightAt(site.targetX, site.targetZ));
    this.artillery.push({
      id,
      team: site.team,
      name: site.name,
      position: new Vector3(site.x, gElev + 1.8, site.z),
      targetPoint: new Vector3(site.targetX, ty, site.targetZ),
      root,
      barrel,
      hp: ARTILLERY_HP,
      maxHp: ARTILLERY_HP,
      destroyed: false,
      cooldown: 2 + ((id * 2.1) % 6),
      smokeTimer: 0,
    });
  }

  private addDepot(id: number, site: DepotSite): void {
    const canvasMat = mat(site.team === 'player' ? 0x6c7c66 : 0x7f715d);
    const roofMat = mat(site.team === 'player' ? 0x3a6486 : 0x883530);
    const woodMat = mat(0x7c5d3a);
    const fuelMat = mat(0x4b514c, { metalness: 0.35, roughness: 0.65 });
    const gElev = Math.max(1, this.ground.heightAt(site.x, site.z));

    const root = new Group();
    root.position.set(site.x, gElev, site.z);
    const pad = new Mesh(new BoxGeometry(36, 0.4, 28), mat(0x6e6655));
    pad.position.y = 0.2;
    root.add(pad);

    const structures = new Group();
    // Two canvas supply tents/sheds.
    for (const sx of [-9, 9]) {
      structures.add(new Mesh(new BoxGeometry(10, 4.8, 16), canvasMat).translateX(sx).translateY(2.4).translateZ(-2));
      structures.add(new Mesh(new BoxGeometry(11, 1.0, 17), roofMat).translateX(sx).translateY(5.1).translateZ(-2));
    }
    // Crate stacks & fuel drums.
    for (let i = 0; i < 4; i++) {
      structures.add(
        new Mesh(new BoxGeometry(3.2, 2.2, 2.8), woodMat)
          .translateX(-7 + i * 4.5)
          .translateY(1.1)
          .translateZ(9),
      );
    }
    for (const fx of [-2.5, 0, 2.5]) {
      structures.add(new Mesh(new CylinderGeometry(1.1, 1.1, 2.6, 8), fuelMat).translateX(fx).translateY(1.3).translateZ(-11));
    }
    root.add(structures);
    this.group.add(root);

    this.depots.push({
      id,
      team: site.team,
      name: site.name,
      position: new Vector3(site.x, gElev + 3.2, site.z),
      root,
      structures,
      hp: DEPOT_HP,
      maxHp: DEPOT_HP,
      destroyed: false,
      smokeTimer: 0,
    });
  }

  private buildGroundUnitBody(kind: GroundUnitKind, team: Team): Group {
    const body = new Group();
    const hullColor = team === 'player' ? 0x5c694a : 0x565c58;
    const accentColor = team === 'player' ? 0x3b6e9e : 0x8e3330;
    const darkMetal = mat(0x2d302f, { roughness: 0.75, metalness: 0.35 });
    const hullMat = mat(hullColor);
    const accentMat = mat(accentColor);

    if (kind === 'tank') {
      // WW1 rhomboid/box tank (Mk IV / A7V silhouette) scaled slightly generously for air spotting.
      const chassis = new Mesh(new BoxGeometry(4.4, 2.5, 8.6), hullMat);
      chassis.position.y = 1.6;
      body.add(chassis);
      for (const sx of [-2.4, 2.4]) {
        const track = new Mesh(new BoxGeometry(1.25, 2.8, 9.6), darkMetal);
        track.position.set(sx, 1.4, 0);
        body.add(track);
      }
      const cupola = new Mesh(new BoxGeometry(2.8, 1.1, 3.2), accentMat);
      cupola.position.set(0, 3.3, 0.3);
      body.add(cupola);
      const gun = new Mesh(new CylinderGeometry(0.24, 0.3, 3.4, 6).rotateX(Math.PI / 2), darkMetal);
      gun.position.set(0, 2.4, 5.2);
      body.add(gun);
    } else if (kind === 'armored-car') {
      // Boxy WW1 armored car with turret & 4 wheels.
      body.add(new Mesh(new BoxGeometry(3.0, 2.1, 6.2), hullMat).translateY(1.8));
      body.add(new Mesh(new CylinderGeometry(1.0, 1.2, 1.1, 7), accentMat).translateY(3.3));
      body.add(new Mesh(new CylinderGeometry(0.18, 0.22, 2.6, 5).rotateX(Math.PI / 2), darkMetal).translateY(3.3).translateZ(1.4));
      for (const [wx, wz] of [
        [-1.6, 2.0],
        [1.6, 2.0],
        [-1.6, -2.0],
        [1.6, -2.0],
      ]) {
        const wheel = new Mesh(new CylinderGeometry(0.85, 0.85, 0.5, 7).rotateZ(Math.PI / 2), darkMetal);
        wheel.position.set(wx, 0.85, wz);
        body.add(wheel);
      }
    } else if (kind === 'infantry') {
      // Readable platoon column: 6 low-poly soldiers in 2 ranks of 3 with helmets & shouldered rifles.
      const coatMat = mat(team === 'player' ? 0x726444 : 0x5c665f);
      const helmMat = mat(team === 'player' ? 0x4f4936 : 0x3b4042);
      const rifleMat = mat(0x3a2a1c);
      for (let row = -1; row <= 1; row++) {
        for (const side of [-1.8, 1.8]) {
          const soldier = new Group();
          soldier.position.set(side, 0, row * 3.0);
          soldier.add(new Mesh(new BoxGeometry(0.95, 1.9, 0.65), coatMat).translateY(1.05));
          soldier.add(new Mesh(new SphereGeometry(0.45, 6, 5), mat(0xd8b89a)).translateY(2.25));
          soldier.add(new Mesh(new CylinderGeometry(0.58, 0.68, 0.35, 6), helmMat).translateY(2.5));
          soldier.add(new Mesh(new BoxGeometry(0.14, 1.7, 0.14), rifleMat).translateX(0.48).translateY(1.75).translateZ(0.25));
          body.add(soldier);
        }
      }
      // Subtle team pennant so the platoon is easy to identify from 300 m up.
      body.add(new Mesh(new CylinderGeometry(0.08, 0.08, 4.4, 4), darkMetal).translateX(0).translateY(2.2));
      body.add(new Mesh(new BoxGeometry(1.7, 0.9, 0.12), accentMat).translateX(0.85).translateY(3.9));
    } else {
      // Flatbed WW1 supply truck with arched canvas canopy.
      body.add(new Mesh(new BoxGeometry(2.8, 1.4, 2.2), hullMat).translateY(1.6).translateZ(2.2));
      body.add(new Mesh(new BoxGeometry(3.0, 2.2, 4.6), mat(0xb8aa8e)).translateY(2.3).translateZ(-1.1));
      body.add(new Mesh(new BoxGeometry(3.1, 0.5, 4.7), accentMat).translateY(3.5).translateZ(-1.1));
      for (const [wx, wz] of [
        [-1.55, 2.2],
        [1.55, 2.2],
        [-1.55, -2.0],
        [1.55, -2.0],
      ]) {
        const wheel = new Mesh(new CylinderGeometry(0.75, 0.75, 0.45, 7).rotateZ(Math.PI / 2), darkMetal);
        wheel.position.set(wx, 0.75, wz);
        body.add(wheel);
      }
    }
    return body;
  }

  private spawnLaneWave(lane: GroundLaneSpec, team: Team, initial = false): void {
    const ordered: readonly [number, number][] =
      team === 'player' ? lane.waypoints : [...lane.waypoints].reverse();
    if (ordered.length < 2) return;

    const specs: { kind: GroundUnitKind; speed: number; hp: number; radius: number; range: number; dps: number }[] =
      lane.kind === 'assault'
        ? this.unitScale >= 1.4
          ? [
              { kind: 'tank', speed: 8.5, hp: 140, radius: 10.5, range: 360, dps: 16 },
              { kind: 'tank', speed: 8.5, hp: 140, radius: 10.5, range: 360, dps: 16 },
              { kind: 'armored-car', speed: 12.0, hp: 85, radius: 8.5, range: 320, dps: 11 },
              { kind: 'infantry', speed: 5.8, hp: 65, radius: 10.0, range: 230, dps: 9 },
              { kind: 'tank', speed: 8.5, hp: 140, radius: 10.5, range: 360, dps: 16 },
              { kind: 'armored-car', speed: 12.0, hp: 85, radius: 8.5, range: 320, dps: 11 },
              { kind: 'infantry', speed: 5.8, hp: 65, radius: 10.0, range: 230, dps: 9 },
              { kind: 'infantry', speed: 5.8, hp: 65, radius: 10.0, range: 230, dps: 9 },
            ]
          : [
              { kind: 'tank', speed: 8.5, hp: 140, radius: 10.5, range: 360, dps: 16 },
              { kind: 'armored-car', speed: 12.0, hp: 85, radius: 8.5, range: 320, dps: 11 },
              { kind: 'infantry', speed: 5.8, hp: 65, radius: 10.0, range: 230, dps: 9 },
              { kind: 'tank', speed: 8.5, hp: 140, radius: 10.5, range: 360, dps: 16 },
              { kind: 'infantry', speed: 5.8, hp: 65, radius: 10.0, range: 230, dps: 9 },
            ]
        : this.unitScale >= 1.4
          ? [
              { kind: 'truck', speed: 13.5, hp: 50, radius: 8.5, range: 0, dps: 0 },
              { kind: 'truck', speed: 13.5, hp: 50, radius: 8.5, range: 0, dps: 0 },
              { kind: 'truck', speed: 13.5, hp: 50, radius: 8.5, range: 0, dps: 0 },
              { kind: 'truck', speed: 13.5, hp: 50, radius: 8.5, range: 0, dps: 0 },
              { kind: 'truck', speed: 13.5, hp: 50, radius: 8.5, range: 0, dps: 0 },
              { kind: 'truck', speed: 13.5, hp: 50, radius: 8.5, range: 0, dps: 0 },
            ]
          : [
              { kind: 'truck', speed: 13.5, hp: 50, radius: 8.5, range: 0, dps: 0 },
              { kind: 'truck', speed: 13.5, hp: 50, radius: 8.5, range: 0, dps: 0 },
              { kind: 'truck', speed: 13.5, hp: 50, radius: 8.5, range: 0, dps: 0 },
              { kind: 'truck', speed: 13.5, hp: 50, radius: 8.5, range: 0, dps: 0 },
              { kind: 'truck', speed: 13.5, hp: 50, radius: 8.5, range: 0, dps: 0 },
            ];

    // Measure total polyline arc-length so assault columns can spawn directly in the opposing trenches.
    const segLens: number[] = [];
    let totalLen = 0;
    for (let i = 0; i < ordered.length - 1; i++) {
      const l = Math.hypot(ordered[i + 1][0] - ordered[i][0], ordered[i + 1][1] - ordered[i][1]);
      segLens.push(l);
      totalLen += l;
    }

    const sampleAt = (dist: number): { x: number; z: number; heading: number; waypointIndex: number } => {
      const clamped = Math.max(0, Math.min(totalLen, dist));
      let acc = 0;
      for (let i = 0; i < segLens.length; i++) {
        const len = segLens[i];
        if (clamped <= acc + len || i === segLens.length - 1) {
          const t = len > 0 ? Math.max(0, Math.min(1, (clamped - acc) / len)) : 0;
          const ax = ordered[i][0];
          const az = ordered[i][1];
          const dx = ordered[i + 1][0] - ax;
          const dz = ordered[i + 1][1] - az;
          return {
            x: ax + dx * t,
            z: az + dz * t,
            heading: Math.atan2(dx, dz),
            waypointIndex: i + 1,
          };
        }
        acc += len;
      }
      const last = ordered[ordered.length - 1];
      return { x: last[0], z: last[1], heading: 0, waypointIndex: ordered.length - 1 };
    };

    const distToPoint = (pt: readonly [number, number]): number => {
      let bestDistSq = Infinity;
      let bestArc = totalLen * 0.5;
      let acc = 0;
      for (let i = 0; i < segLens.length; i++) {
        const ax = ordered[i][0];
        const az = ordered[i][1];
        const dx = ordered[i + 1][0] - ax;
        const dz = ordered[i + 1][1] - az;
        const l2 = dx * dx + dz * dz;
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((pt[0] - ax) * dx + (pt[1] - az) * dz) / l2)) : 0;
        const px = ax + dx * t;
        const pz = az + dz * t;
        const dSq = (pt[0] - px) * (pt[0] - px) + (pt[1] - pz) * (pt[1] - pz);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestArc = acc + t * segLens[i];
        }
        acc += segLens[i];
      }
      return bestArc;
    };

    // Assault waves spawn in the opposing front/support trenches near No Man's Land;
    // convoy trucks keep spawning from the rear HQ bases so they run the full supply roads.
    const spacing = 52;
    let leadDist: number;
    if (lane.kind === 'assault' && totalLen > 900) {
      const centerDist = lane.frontCenter ? distToPoint(lane.frontCenter) : totalLen * 0.5;
      const setback = initial ? 245 : 460;
      leadDist = Math.max((specs.length - 1) * spacing, Math.min(totalLen - 80, centerDist - setback));
    } else {
      const startOffset = initial ? 420 : 0;
      leadDist = Math.min(startOffset + (specs.length - 1) * spacing, Math.max(0, totalLen - 40));
    }

    specs.forEach((s, idx) => {
      const dist = Math.max(0, leadDist - idx * spacing);
      const { x, z, heading, waypointIndex } = sampleAt(dist);
      const gy = Math.max(1, this.ground.heightAt(x, z));

      const root = new Group();
      root.position.set(x, gy, z);
      root.rotation.y = heading;
      const body = this.buildGroundUnitBody(s.kind, team);
      root.add(body);
      this.group.add(root);

      this.units.push({
        id: this.nextUnitId++,
        team,
        kind: s.kind,
        laneId: lane.id,
        position: new Vector3(x, gy + 1.8, z),
        root,
        body,
        waypoints: ordered,
        waypointIndex,
        speed: s.speed,
        hp: s.hp,
        maxHp: s.hp,
        hitRadius: s.radius,
        engageRange: s.range,
        dps: s.dps,
        engaged: false,
        fireCooldown: 0.4 + Math.random() * 1.4,
        destroyed: false,
        smokeTimer: 0,
        marchPhase: Math.random() * Math.PI * 2,
        heading,
      });
    });
  }

  /** Test a bullet segment against opposing-team balloons, AA gun pits, artillery, depots, ground units, and bases. */
  testBullet(
    prev: Vector3,
    curr: Vector3,
    damage: number,
    effects: Effects,
    attackerTeam: Team = 'player',
    ammoBelt: AmmoBeltId = 'universal',
  ): TargetHitResult | null {
    const belt = AMMO_BELTS[ammoBelt];

    for (const b of this.balloons) {
      if (b.destroyed || b.team === attackerTeam) continue;
      if (pointToSegmentDistSq(prev, curr, b.position, _closest) <= BALLOON_HIT_RADIUS * BALLOON_HIT_RADIUS) {
        b.hp -= damage * belt.balloonDamageScale;
        effects.emit('spark', _closest);
        if (b.hp <= 0) {
          b.destroyed = true;
          b.burnTimer = 4.2;
          b.cable.visible = false;
          effects.explode(b.position);
          for (let k = 0; k < 14; k++) effects.emit('fire', b.position);
          return { kind: 'balloon', team: b.team, destroyed: true, point: _closest.clone() };
        }
        effects.emit('smoke', _closest);
        return { kind: 'balloon', team: b.team, destroyed: false, point: _closest.clone() };
      }
    }

    for (const g of this.aaGuns) {
      if (g.destroyed || g.team === attackerTeam) continue;
      if (pointToSegmentDistSq(prev, curr, g.position, _closest) <= AA_HIT_RADIUS * AA_HIT_RADIUS) {
        g.hp -= damage * belt.armorDamageScale;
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

    for (const a of this.artillery) {
      if (a.destroyed || a.team === attackerTeam) continue;
      if (pointToSegmentDistSq(prev, curr, a.position, _closest) <= ARTILLERY_HIT_RADIUS * ARTILLERY_HIT_RADIUS) {
        a.hp -= damage * belt.armorDamageScale;
        effects.emit('spark', _closest);
        if (a.hp <= 0) {
          this.destroyArtillery(a, effects);
          return { kind: 'artillery', team: a.team, destroyed: true, point: _closest.clone() };
        }
        effects.emit('dust', _closest);
        return { kind: 'artillery', team: a.team, destroyed: false, point: _closest.clone() };
      }
    }

    for (const d of this.depots) {
      if (d.destroyed || d.team === attackerTeam) continue;
      if (pointToSegmentDistSq(prev, curr, d.position, _closest) <= DEPOT_HIT_RADIUS * DEPOT_HIT_RADIUS) {
        d.hp -= damage * belt.armorDamageScale;
        effects.emit('spark', _closest);
        if (d.hp <= 0) {
          this.destroyDepot(d, effects);
          return { kind: 'depot', team: d.team, destroyed: true, point: _closest.clone() };
        }
        effects.emit('dust', _closest);
        return { kind: 'depot', team: d.team, destroyed: false, point: _closest.clone() };
      }
    }

    for (const u of this.units) {
      if (u.destroyed || u.team === attackerTeam) continue;
      if (pointToSegmentDistSq(prev, curr, u.position, _closest) <= u.hitRadius * u.hitRadius) {
        if (u.kind === 'tank') {
          effects.emit('spark', _closest);
          if (ammoBelt === 'ap') {
            u.hp -= damage * 0.1;
            if (u.hp <= 0) {
              this.destroyUnit(u, effects);
              return { kind: 'unit', team: u.team, unitKind: u.kind, destroyed: true, point: _closest.clone() };
            }
            return { kind: 'unit', team: u.team, unitKind: u.kind, destroyed: false, point: _closest.clone() };
          }
          return { kind: 'unit', team: u.team, unitKind: u.kind, destroyed: false, ricochet: true, point: _closest.clone() };
        }
        const effectiveDamage = u.kind === 'armored-car' ? damage * 0.5 * belt.armorDamageScale : damage;
        u.hp -= effectiveDamage;
        effects.emit('spark', _closest);
        if (u.hp <= 0) {
          this.destroyUnit(u, effects);
          return { kind: 'unit', team: u.team, unitKind: u.kind, destroyed: true, point: _closest.clone() };
        }
        effects.emit('dust', _closest);
        return { kind: 'unit', team: u.team, unitKind: u.kind, destroyed: false, point: _closest.clone() };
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

  /**
   * Tests a falling bomb segment [prevPos, currPos] against opposing ground target hulls
   * so shallow-angle bombs detonate on direct hits instead of passing through to the terrain.
   */
  checkDirectBombHit(prevPos: Vector3, currPos: Vector3, attackerTeam: Team = 'player'): Vector3 | null {
    const out = new Vector3();
    for (const u of this.units) {
      if (u.destroyed || u.team === attackerTeam) continue;
      const r = u.kind === 'tank' ? 5.4 : u.kind === 'truck' ? 4.2 : 3.8;
      const h = u.kind === 'tank' ? 4.5 : u.kind === 'infantry' ? 3.0 : 4.2;
      if (segmentHitsCylinder(prevPos, currPos, u.position.x, u.position.z, u.position.y - 1.8, h, r, out)) {
        return out;
      }
    }
    for (const a of this.artillery) {
      if (a.destroyed || a.team === attackerTeam) continue;
      if (segmentHitsCylinder(prevPos, currPos, a.position.x, a.position.z, a.position.y - 1.8, 3.5, 5.0, out)) {
        return out;
      }
    }
    for (const g of this.aaGuns) {
      if (g.destroyed || g.team === attackerTeam) continue;
      if (segmentHitsCylinder(prevPos, currPos, g.position.x, g.position.z, g.position.y - 1.8, 3.5, 4.5, out)) {
        return out;
      }
    }
    for (const d of this.depots) {
      if (d.destroyed || d.team === attackerTeam) continue;
      if (segmentHitsCylinder(prevPos, currPos, d.position.x, d.position.z, d.position.y - 3.2, 6.2, 14.0, out)) {
        return out;
      }
    }
    return null;
  }

  /** Apply bomb blast splash damage to all living opposing AA guns, balloons, artillery, depots, units, and bases within radius. */
  applyBlast(
    center: Vector3,
    radius: number,
    maxDamage: number,
    effects: Effects,
    attackerTeam: Team = 'player',
  ): {
    hits: number;
    aaDestroyed: number;
    balloonsDestroyed: number;
    basesDestroyed: Team[];
    artilleryDestroyed: Team[];
    depotsDestroyed: Team[];
    unitsDestroyed: DestroyedUnitInfo[];
    maxDamageDealt: number;
    tankHitDamage: number;
    tankCrippled: boolean;
  } {
    let hits = 0;
    let aaDestroyed = 0;
    let balloonsDestroyed = 0;
    let maxDamageDealt = 0;
    let tankHitDamage = 0;
    let tankCrippled = false;
    const basesDestroyed: Team[] = [];
    const artilleryDestroyed: Team[] = [];
    const depotsDestroyed: Team[] = [];
    const unitsDestroyed: DestroyedUnitInfo[] = [];
    if (radius <= 0 || maxDamage <= 0) {
      return {
        hits,
        aaDestroyed,
        balloonsDestroyed,
        basesDestroyed,
        artilleryDestroyed,
        depotsDestroyed,
        unitsDestroyed,
        maxDamageDealt,
        tankHitDamage,
        tankCrippled,
      };
    }

    for (const g of this.aaGuns) {
      if (g.destroyed || g.team === attackerTeam) continue;
      const dist = Math.max(0, horizontalDist(g.position, center) - AA_HIT_RADIUS * 0.65);
      const dmg = maxDamage * blastFalloff(dist, radius);
      if (dmg <= 0) continue;
      g.hp -= dmg;
      hits++;
      if (dmg > maxDamageDealt) maxDamageDealt = dmg;
      if (g.hp <= 0) {
        g.destroyed = true;
        g.smokeTimer = 28;
        g.barrel.visible = false;
        effects.explode(g.position);
        aaDestroyed++;
      } else {
        effects.emit(g.hp <= g.maxHp * 0.5 ? 'blackSmoke' : 'dust', g.position);
      }
    }

    for (const b of this.balloons) {
      if (b.destroyed || b.team === attackerTeam) continue;
      const dist = Math.min(b.position.distanceTo(center), b.basePosition.distanceTo(center));
      const dmg = maxDamage * blastFalloff(dist, radius);
      if (dmg <= 0) continue;
      b.hp -= dmg;
      hits++;
      if (dmg > maxDamageDealt) maxDamageDealt = dmg;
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

    for (const a of this.artillery) {
      if (a.destroyed || a.team === attackerTeam) continue;
      const dist = Math.max(0, horizontalDist(a.position, center) - ARTILLERY_HIT_RADIUS * 0.65);
      const dmg = maxDamage * blastFalloff(dist, radius);
      if (dmg <= 0) continue;
      a.hp -= dmg;
      hits++;
      if (dmg > maxDamageDealt) maxDamageDealt = dmg;
      if (a.hp <= 0) {
        this.destroyArtillery(a, effects);
        artilleryDestroyed.push(a.team);
      } else {
        effects.emit(a.hp <= a.maxHp * 0.5 ? 'blackSmoke' : 'dust', a.position);
      }
    }

    for (const d of this.depots) {
      if (d.destroyed || d.team === attackerTeam) continue;
      const dist = Math.max(0, horizontalDist(d.position, center) - DEPOT_HIT_RADIUS * 0.65);
      const dmg = maxDamage * blastFalloff(dist, radius);
      if (dmg <= 0) continue;
      d.hp -= dmg;
      hits++;
      if (dmg > maxDamageDealt) maxDamageDealt = dmg;
      if (d.hp <= 0) {
        this.destroyDepot(d, effects);
        depotsDestroyed.push(d.team);
      } else {
        effects.emit('blackSmoke', d.position);
      }
    }

    for (const u of this.units) {
      if (u.destroyed || u.team === attackerTeam) continue;
      // Measure horizontally to the unit's hull edge so direct hits deal full peak damage.
      const dist = Math.max(0, horizontalDist(u.position, center) - u.hitRadius * 0.65);
      const dmg = maxDamage * blastFalloff(dist, radius);
      if (dmg <= 0) continue;
      u.hp -= dmg;
      hits++;
      if (dmg > maxDamageDealt) maxDamageDealt = dmg;
      if (u.hp <= 0) {
        this.destroyUnit(u, effects);
        unitsDestroyed.push({ team: u.team, kind: u.kind });
      } else if (u.hp <= u.maxHp * 0.5) {
        if (u.kind === 'tank') {
          if (dmg > tankHitDamage) tankHitDamage = dmg;
          tankCrippled = true;
        }
        effects.emit('blackSmoke', u.position);
        effects.emit('fire', u.position);
        effects.emit('dust', u.position);
      } else {
        if (u.kind === 'tank' && dmg > tankHitDamage) tankHitDamage = dmg;
        effects.emit(u.hp <= u.maxHp * 0.75 ? 'blackSmoke' : 'dust', u.position);
      }
    }

    for (const base of this.bases) {
      if (base.destroyed || base.team === attackerTeam) continue;
      // Measure distance to the edge of the base compound so bombs inside the compound deal full damage.
      const dist = Math.max(0, horizontalDist(base.position, center) - BASE_HIT_RADIUS * 0.75);
      const dmg = maxDamage * blastFalloff(dist, radius);
      if (dmg <= 0) continue;
      base.hp = Math.max(0, base.hp - dmg);
      hits++;
      if (dmg > maxDamageDealt) maxDamageDealt = dmg;
      if (base.hp <= 0) {
        this.destroyBase(base, effects);
        basesDestroyed.push(base.team);
      } else {
        effects.emit('blackSmoke', base.position);
      }
    }

    return {
      hits,
      aaDestroyed,
      balloonsDestroyed,
      basesDestroyed,
      artilleryDestroyed,
      depotsDestroyed,
      unitsDestroyed,
      maxDamageDealt: Math.round(maxDamageDealt),
      tankHitDamage: Math.round(tankHitDamage),
      tankCrippled,
    };
  }

  private destroyArtillery(a: ArtilleryGun, effects: Effects): void {
    a.destroyed = true;
    a.smokeTimer = 32;
    a.barrel.visible = false;
    effects.explode(a.position);
    for (let k = 0; k < 6; k++) {
      _drift.set((Math.random() - 0.5) * 14, 4 + Math.random() * 10, (Math.random() - 0.5) * 14);
      effects.emit('fire', a.position, _drift);
      effects.emit('blackSmoke', a.position, _drift);
    }
  }

  private destroyDepot(d: SupplyDepot, effects: Effects): void {
    d.destroyed = true;
    d.smokeTimer = 48;
    d.structures.scale.y = 0.25;
    effects.explode(d.position);
    for (let k = 0; k < 10; k++) {
      _drift.set((Math.random() - 0.5) * 20, 5 + Math.random() * 14, (Math.random() - 0.5) * 20);
      effects.emit('fire', d.position, _drift);
      effects.emit('blackSmoke', d.position, _drift);
    }
  }

  private destroyUnit(u: GroundUnit, effects: Effects): void {
    u.destroyed = true;
    u.engaged = false;
    u.smokeTimer = u.kind === 'infantry' ? 6 : 26;
    u.body.rotation.z = 0.14;
    u.body.position.y = -0.35;
    u.body.traverse((obj) => {
      if (obj instanceof Mesh && obj.material instanceof MeshStandardMaterial) {
        obj.material.color.multiplyScalar(0.32);
      }
    });
    effects.explode(u.position);
    for (let k = 0; k < (u.kind === 'infantry' ? 3 : 6); k++) {
      _drift.set((Math.random() - 0.5) * 10, 3 + Math.random() * 8, (Math.random() - 0.5) * 10);
      effects.emit('fire', u.position, _drift);
      effects.emit('blackSmoke', u.position, _drift);
    }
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

  /** Step burning balloons, smoking bases/depots/artillery, ambient artillery fire, advancing ground units, AA guns, and frontline wave respawns. */
  step(
    dt: number,
    targets: Combatant | readonly Combatant[],
    effects: Effects,
    onFlakDamage?: (zone: HitZone, damage: number, burstPoint: Vector3, victim: Combatant) => void,
    aaScale = 1,
    focusPos?: Vector3,
  ): { groundLosses: { kind: 'artillery' | 'depot' | 'unit'; team: Team; unitKind?: GroundUnitKind }[] } {
    const combatants = Array.isArray(targets) ? targets : [targets];
    const groundLosses: { kind: 'artillery' | 'depot' | 'unit'; team: Team; unitKind?: GroundUnitKind }[] = [];
    this.emitClock += dt;
    const emitNow = this.emitClock >= 0.08;
    if (emitNow) this.emitClock = 0;

    const focusDistSq = 5500 * 5500;
    const inFocus = (p: Vector3): boolean => !focusPos || p.distanceToSquared(focusPos) <= focusDistSq;

    // 1. Update balloons (damaged smoke & burning collapse).
    for (const b of this.balloons) {
      if (b.destroyed) {
        if (b.burnTimer > 0) {
          b.burnTimer -= dt;
          b.envelope.position.y = Math.max(b.basePosition.y + 4, b.envelope.position.y - 26 * dt);
          b.envelope.scale.multiplyScalar(Math.max(0.25, 1 - 0.35 * dt));
          b.envelope.rotation.z += 0.9 * dt;
          if (emitNow && (inFocus(b.envelope.position) || Math.random() < 0.15)) {
            effects.emit('fire', b.envelope.position);
            effects.emit('blackSmoke', b.envelope.position);
          }
          if (b.burnTimer <= 0) b.envelope.visible = false;
        }
      } else if (b.hp < b.maxHp * 0.65 && emitNow && (inFocus(b.position) || Math.random() < 0.15)) {
        effects.emit('blackSmoke', b.position);
      }
    }

    // 2. Update bases (smoke when damaged or burning ruins when destroyed).
    for (const base of this.bases) {
      if (base.destroyed) {
        if (base.smokeTimer > 0) {
          base.smokeTimer -= dt;
          if (emitNow && (inFocus(base.position) || Math.random() < 0.15)) {
            effects.emit('blackSmoke', base.position);
            if (Math.random() < 0.35) effects.emit('fire', base.position);
          }
        }
      } else if (base.hp < base.maxHp * 0.7 && emitNow && Math.random() < 0.5 && inFocus(base.position)) {
        effects.emit('blackSmoke', base.position);
      }
    }

    // 3. Update depots (smoke when damaged or burning ruins when destroyed).
    for (const d of this.depots) {
      if (d.destroyed) {
        if (d.smokeTimer > 0) {
          d.smokeTimer -= dt;
          if (emitNow && (inFocus(d.position) || Math.random() < 0.12)) {
            effects.emit('blackSmoke', d.position);
            if (Math.random() < 0.25) effects.emit('fire', d.position);
          }
        }
      } else if (d.hp < d.maxHp * 0.7 && emitNow && Math.random() < 0.45 && inFocus(d.position)) {
        effects.emit('blackSmoke', d.position);
      }
    }

    // 4. Update artillery batteries (wreck smoke + ambient barrage fire across No Man's Land).
    for (const a of this.artillery) {
      if (a.destroyed) {
        if (a.smokeTimer > 0) {
          a.smokeTimer -= dt;
          if (emitNow && (inFocus(a.position) || Math.random() < 0.12)) {
            effects.emit('blackSmoke', a.position);
            if (a.smokeTimer > 20 && Math.random() < 0.25) effects.emit('fire', a.position);
          }
        }
        continue;
      }

      if (a.hp < a.maxHp * 0.7 && emitNow && Math.random() < 0.35 && inFocus(a.position)) {
        effects.emit('blackSmoke', a.position);
      }

      a.cooldown -= dt;
      if (a.cooldown <= 0) {
        a.cooldown = 5.5 + Math.random() * 5.5;
        if (inFocus(a.position)) {
          _drift.set((Math.random() - 0.5) * 6, 3 + Math.random() * 5, (Math.random() - 0.5) * 6);
          effects.emit('fire', a.position, _drift);
          effects.emit('smoke', a.position, _drift);
        }
        const ix = a.targetPoint.x + (Math.random() - 0.5) * 280;
        const iz = a.targetPoint.z + (Math.random() - 0.5) * 280;
        const iy = Math.max(1, this.ground.heightAt(ix, iz));
        _burstPos.set(ix, iy + 1.5, iz);
        if (inFocus(_burstPos)) {
          effects.emit('fire', _burstPos);
          for (let k = 0; k < 3; k++) {
            _drift.set((Math.random() - 0.5) * 16, 6 + Math.random() * 14, (Math.random() - 0.5) * 16);
            effects.emit('dust', _burstPos, _drift);
            effects.emit('blackSmoke', _burstPos, _drift);
          }
        }
      }
    }

    // 5. Update advancing ground units (assault columns & supply convoys).
    const finishedTrucks: GroundUnit[] = [];
    for (const u of this.units) {
      if (u.destroyed) {
        if (u.smokeTimer > 0) {
          u.smokeTimer -= dt;
          if (emitNow && (inFocus(u.position) || Math.random() < 0.1)) {
            effects.emit('blackSmoke', u.position);
            if (u.smokeTimer > 16 && Math.random() < 0.25) effects.emit('fire', u.position);
          }
        }
        continue;
      }

      if (u.hp < u.maxHp * 0.65 && emitNow && Math.random() < 0.3 && inFocus(u.position)) {
        effects.emit('blackSmoke', u.position);
      }

      if (u.dps > 0 && u.engageRange > 0) {
        const rangeSq = u.engageRange * u.engageRange;
        let targetUnit: GroundUnit | null = null;
        let bestDistSq = rangeSq;
        for (const other of this.units) {
          if (other.destroyed || other.team === u.team) continue;
          const dSq = u.position.distanceToSquared(other.position);
          if (dSq <= bestDistSq) {
            bestDistSq = dSq;
            targetUnit = other;
          }
        }

        let targetArtillery: ArtilleryGun | null = null;
        let targetDepot: SupplyDepot | null = null;
        let targetBase: BaseTarget | null = null;
        let targetPos: Vector3 | null = targetUnit ? targetUnit.position : null;

        if (!targetUnit) {
          bestDistSq = rangeSq;
          for (const a of this.artillery) {
            if (a.destroyed || a.team === u.team) continue;
            const dSq = u.position.distanceToSquared(a.position);
            if (dSq <= bestDistSq) {
              bestDistSq = dSq;
              targetArtillery = a;
              targetDepot = null;
              targetBase = null;
              targetPos = a.position;
            }
          }
          for (const d of this.depots) {
            if (d.destroyed || d.team === u.team) continue;
            const dSq = u.position.distanceToSquared(d.position);
            if (dSq <= bestDistSq) {
              bestDistSq = dSq;
              targetArtillery = null;
              targetDepot = d;
              targetBase = null;
              targetPos = d.position;
            }
          }
          for (const base of this.bases) {
            if (base.destroyed || base.team === u.team) continue;
            const dist = Math.max(0, u.position.distanceTo(base.position) - BASE_HIT_RADIUS * 0.6);
            const dSq = dist * dist;
            if (dSq <= bestDistSq) {
              bestDistSq = dSq;
              targetArtillery = null;
              targetDepot = null;
              targetBase = base;
              targetPos = base.position;
            }
          }
        }

        if (targetPos) {
          u.engaged = true;
          const targetYaw = Math.atan2(targetPos.x - u.position.x, targetPos.z - u.position.z);
          const delta = Math.atan2(Math.sin(targetYaw - u.heading), Math.cos(targetYaw - u.heading));
          u.heading += Math.sign(delta) * Math.min(Math.abs(delta), 3.0 * dt);
          u.root.rotation.y = u.heading;
          u.body.position.y = 0;

          u.fireCooldown -= dt;
          if (u.fireCooldown <= 0) {
            u.fireCooldown =
              u.kind === 'tank'
                ? 2.1 + Math.random() * 1.1
                : u.kind === 'armored-car'
                  ? 1.1 + Math.random() * 0.8
                  : 0.8 + Math.random() * 0.6;
            if (inFocus(u.position)) {
              effects.emit('fire', u.position);
              effects.emit('smoke', u.position);
            }
            if (inFocus(targetPos)) {
              _burstPos.set(
                targetPos.x + (Math.random() - 0.5) * 6,
                targetPos.y + Math.random() * 2,
                targetPos.z + (Math.random() - 0.5) * 6,
              );
              effects.emit('dust', _burstPos);
              if (u.kind === 'tank') effects.emit('fire', _burstPos);
            }
          }

          const dmg = u.dps * dt * GROUND_SKIRMISH_DPS_SCALE;
          if (targetUnit) {
            targetUnit.hp -= dmg;
            if (targetUnit.hp <= 0) {
              this.destroyUnit(targetUnit, effects);
              groundLosses.push({ kind: 'unit', team: targetUnit.team, unitKind: targetUnit.kind });
            }
          } else if (targetArtillery) {
            targetArtillery.hp -= dmg;
            if (targetArtillery.hp <= 0) {
              this.destroyArtillery(targetArtillery, effects);
              groundLosses.push({ kind: 'artillery', team: targetArtillery.team });
            }
          } else if (targetDepot) {
            targetDepot.hp -= dmg;
            if (targetDepot.hp <= 0) {
              this.destroyDepot(targetDepot, effects);
              groundLosses.push({ kind: 'depot', team: targetDepot.team });
            }
          } else if (targetBase) {
            targetBase.hp = Math.max(0, targetBase.hp - dmg);
            if (targetBase.hp <= 0) {
              this.destroyBase(targetBase, effects);
            }
          }
          continue;
        }
      }

      u.engaged = false;
      if (u.waypointIndex < u.waypoints.length) {
        const [wx, wz] = u.waypoints[u.waypointIndex];
        const dx = wx - u.position.x;
        const dz = wz - u.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 12) {
          u.waypointIndex++;
        } else {
          const stepDist = Math.min(dist, u.speed * dt);
          const nx = u.position.x + (dx / dist) * stepDist;
          const nz = u.position.z + (dz / dist) * stepDist;
          const gy = Math.max(1, this.ground.heightAt(nx, nz));
          u.position.set(nx, gy + 1.8, nz);
          u.root.position.set(nx, gy, nz);

          const targetYaw = Math.atan2(dx, dz);
          const delta = Math.atan2(Math.sin(targetYaw - u.heading), Math.cos(targetYaw - u.heading));
          u.heading += Math.sign(delta) * Math.min(Math.abs(delta), 2.8 * dt);
          u.root.rotation.y = u.heading;

          if (u.kind === 'infantry') {
            u.marchPhase += dt * 7.5;
            u.body.position.y = Math.abs(Math.sin(u.marchPhase)) * 0.28;
          }
        }
      }
      if (u.waypointIndex >= u.waypoints.length && u.kind === 'truck') {
        u.root.visible = false;
        u.destroyed = true;
        u.smokeTimer = 0;
        finishedTrucks.push(u);
      }
    }

    if (finishedTrucks.length > 0) {
      const removeSet = new Set(finishedTrucks);
      for (const u of finishedTrucks) this.group.remove(u.root);
      for (let i = this.units.length - 1; i >= 0; i--) {
        if (removeSet.has(this.units[i])) this.units.splice(i, 1);
      }
    }

    // 6. Update AA gun pits (each gun tracks & fires flak at the nearest opposing airborne aircraft).
    for (const g of this.aaGuns) {
      if (g.destroyed) {
        if (g.smokeTimer > 0) {
          g.smokeTimer -= dt;
          if (emitNow && (inFocus(g.position) || Math.random() < 0.15)) effects.emit('blackSmoke', g.position);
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
        const s = g.team === 'enemy' ? Math.max(0.25, aaScale * this.aaFireScale) : 1;
        const scatterScale = 1 / Math.sqrt(s);
        g.cooldown = (2.6 + Math.random() * 1.4) / s;
        if (inFocus(g.position)) {
          effects.emit('fire', g.position);
          effects.emit('smoke', g.position);
        }

        const slantDist = Math.hypot(dx, dy, dz);
        const flightTime = Math.max(0.55, Math.min(1.4, slantDist / FLAK_SHELL_SPEED));
        const rangeFactor = 0.7 + Math.min(1, slantDist / AA_RANGE) * 0.9;
        const burstPos = new Vector3(
          pPos.x + pVel.x * flightTime + (Math.random() - 0.5) * FLAK_BASE_SCATTER_H * rangeFactor * scatterScale,
          Math.max(
            this.ground.heightAt(pPos.x, pPos.z) + 35,
            pPos.y + pVel.y * flightTime + (Math.random() - 0.5) * FLAK_BASE_SCATTER_V * rangeFactor * scatterScale,
          ),
          pPos.z + pVel.z * flightTime + (Math.random() - 0.5) * FLAK_BASE_SCATTER_H * rangeFactor * scatterScale,
        );
        this.pendingFlak.push({ pos: burstPos, timer: flightTime, team: g.team });
      }
    }

    // 6b. Detonate airborne timed-fuse flak bursts against live opposing aircraft positions.
    for (let i = this.pendingFlak.length - 1; i >= 0; i--) {
      const shell = this.pendingFlak[i];
      shell.timer -= dt;
      if (shell.timer > 0) continue;
      this.pendingFlak.splice(i, 1);

      if (inFocus(shell.pos)) {
        effects.emit('fire', shell.pos);
        for (let k = 0; k < 4; k++) {
          _drift.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 14);
          effects.emit('blackSmoke', shell.pos, _drift);
        }
      }

      for (const c of combatants) {
        if (c.team === shell.team || !c.alive || c.fm.onGround) continue;
        const dist = shell.pos.distanceTo(c.fm.position);
        if (dist < FLAK_SPLASH_RADIUS) {
          const severity = 1 - dist / FLAK_SPLASH_RADIUS;
          const dmg = FLAK_DAMAGE_MIN + severity * FLAK_DAMAGE_SPAN;
          const zone = FLAK_ZONES[Math.floor(Math.random() * FLAK_ZONES.length)];
          onFlakDamage?.(zone, dmg, shell.pos.clone(), c);
        }
      }
    }

    // 7. Periodic wave respawns in Frontline mode.
    if (this.frontlineLayout) {
      this.convoyTimer -= dt;
      if (this.convoyTimer <= 0) {
        this.convoyTimer = CONVOY_WAVE_INTERVAL;
        for (const lane of this.frontlineLayout.lanes) {
          if (lane.kind !== 'convoy') continue;
          for (const team of ['player', 'enemy'] as const) {
            const base = this.baseFor(team);
            if (base && base.destroyed) continue;
            let living = 0;
            for (const u of this.units) {
              if (!u.destroyed && u.team === team && u.laneId === lane.id) living++;
            }
            if (living < 4) this.spawnLaneWave(lane, team, false);
          }
        }
      }

      this.assaultTimer -= dt;
      if (this.assaultTimer <= 0) {
        this.assaultTimer = ASSAULT_WAVE_INTERVAL;
        for (const lane of this.frontlineLayout.lanes) {
          if (lane.kind !== 'assault') continue;
          for (const team of ['player', 'enemy'] as const) {
            const base = this.baseFor(team);
            if (base && base.destroyed) continue;
            let living = 0;
            for (const u of this.units) {
              if (!u.destroyed && u.team === team && u.laneId === lane.id) living++;
            }
            if (living < 5) this.spawnLaneWave(lane, team, false);
          }
        }
      }
    }

    return { groundLosses };
  }
}
