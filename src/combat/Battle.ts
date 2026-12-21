import { type Scene, Vector3 } from 'three';
import { a6m2Zero } from '../aircraft/specs/a6m2Zero';
import { albatrosDV } from '../aircraft/specs/albatrosDV';
import { bf109E } from '../aircraft/specs/bf109E';
import { fokkerDr1 } from '../aircraft/specs/fokkerDr1';
import { fokkerDVII } from '../aircraft/specs/fokkerDVII';
import { fokkerDVIII } from '../aircraft/specs/fokkerDVIII';
import { gothaGV } from '../aircraft/specs/gothaGV';
import { handleyPageO400 } from '../aircraft/specs/handleyPageO400';
import { junkersDI } from '../aircraft/specs/junkersDI';
import { p40Warhawk } from '../aircraft/specs/p40Warhawk';
import { se5a } from '../aircraft/specs/se5a';
import { sopwithCamel } from '../aircraft/specs/sopwithCamel';
import { sopwithDolphin } from '../aircraft/specs/sopwithDolphin';
import { sopwithTriplane } from '../aircraft/specs/sopwithTriplane';
import { spadXIII } from '../aircraft/specs/spadXIII';
import { spitfireMkIa } from '../aircraft/specs/spitfireMkIa';
import type { AircraftSpec } from '../aircraft/types';
import { applyLivery, ENEMY_LIVERIES } from '../aircraft/livery';
import type { GroundProvider } from '../flight/FlightModel';
import { DEFAULT_DIFFICULTY, type DifficultySettings } from '../world/difficulty';
import type { MissionKind } from '../world/modes';
import { BomberPilot } from './BomberPilot';
import { BombSystem } from './Bombs';
import { BulletSystem } from './Bullets';
import { Combatant, type Team } from './Combatant';
import { DebrisSystem } from './Debris';
import { Effects } from './Effects';
import { EnemyPilot } from './EnemyPilot';
import { type BalloonSite, type BaseSite, GroundTargetSystem } from './GroundTargets';

/** Seconds a wreck stays before the next aircraft turns up in Dogfight / Balloon Busting. */
const WRECK_TIME = 5;
/** Seconds before a downed mission fighter scrambles a reserve replacement. */
const MISSION_FIGHTER_RESPAWN_TIME = 18;
/** Distance (m) within which an escort fighter breaks formation to intercept threats to its bomber. */
const ESCORT_ENGAGE_RANGE = 1150;
/** Distance (m) within which a Bomber Hunter breaks off its bomber run to fend off an attacking fighter. */
const HUNTER_DEFEND_RANGE = 480;
/** Cruise altitudes (m AGL) for heavy bomber raids. */
const RAID_BOMBER_AGL = 460;
const INTERCEPT_BOMBER_AGL = 490;
/** Base HP values tuned for asymmetric raids. */
const RAID_ENEMY_BASE_HP = 2500;
const DEFEND_ALLIED_BASE_HP = 2200;
/** How far away (m) a new enemy appears in Dogfight / Balloon Busting. */
const SPAWN_DISTANCE = 1500;

export interface MissionConfig {
  kind: MissionKind;
  friendly: BaseSite;
  enemy: BaseSite;
}

interface AiUnit {
  combatant: Combatant;
  role: 'fighter' | 'bomber';
  escort?: boolean;
  escortSlot?: -1 | 1;
  escortIndex?: number;
  bomberHunter?: boolean;
  huntIndex?: number;
  formationLateral?: number;
  fighterPilot?: EnemyPilot;
  bomberPilot?: BomberPilot;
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
  /** A mission base was destroyed (`team` is the side whose base fell). */
  onBaseDestroyed?: (team: Team) => void;
  /** All Allied bombers were lost in Raid / Escort before the enemy base fell. */
  onAlliedBombersLost?: () => void;
  /** All incoming enemy bombers were shot down in Intercept / Defend before the Allied base fell. */
  onEnemyRaidStopped?: () => void;
}

const _p = new Vector3();
const _fwd = new Vector3();
const _drift = new Vector3();

/** The fight: the player, allies, enemies, ground targets, bases, bombs, gunners, rounds, debris and smoke. */
export class Battle {
  readonly bullets = new BulletSystem();
  readonly bombs = new BombSystem();
  readonly effects = new Effects();
  readonly debris = new DebrisSystem();
  readonly groundTargets: GroundTargetSystem;
  readonly enemies: AiUnit[] = [];
  readonly allies: AiUnit[] = [];
  kills = 0;
  alliedFighterReserves = 0;
  enemyFighterReserves = 0;
  private readonly all: Combatant[] = [];
  private emitClock = 0;
  private playerExploded = false;
  private emitTick = 0;
  private raidOutcomeFired = false;

  constructor(
    private readonly scene: Scene,
    private readonly ground: GroundProvider,
    readonly player: Combatant,
    private readonly enemySpec: AircraftSpec,
    private readonly enemyCount: number,
    readonly events: BattleEvents = {},
    private readonly balloonSites: readonly BalloonSite[] = [],
    private readonly mission: MissionConfig | null = null,
    private difficulty: DifficultySettings = DEFAULT_DIFFICULTY,
  ) {
    this.groundTargets = new GroundTargetSystem(ground);
    scene.add(this.bullets.mesh, this.bombs.mesh, this.effects.mesh, this.debris.group, this.groundTargets.group);
  }

  /** Update difficulty settings and immediately sync existing AI fighter pilot skills. */
  setDifficulty(difficulty: DifficultySettings): void {
    this.difficulty = difficulty;
    for (const u of this.enemies) {
      if (u.fighterPilot) u.fighterPilot.skill = difficulty.enemySkill;
    }
    for (const u of this.allies) {
      if (u.fighterPilot) u.fighterPilot.skill = difficulty.allySkill;
    }
  }

  /** Living enemies, for markers and the minimap. */
  get targets(): Combatant[] {
    return this.enemies.filter((e) => !e.exploded).map((e) => e.combatant);
  }

  /** Living allied AI aircraft (Raid / Escort & Intercept / Defend), for markers and the minimap. */
  get friendlyUnits(): Combatant[] {
    return this.allies.filter((a) => !a.exploded).map((a) => a.combatant);
  }

  /** Total Allied bombers in the strike flight (3 in Raid / Escort, including player if flying a bomber). */
  get alliedBombersTotal(): number {
    return this.mission?.kind === 'raid-escort' ? 3 : 0;
  }

  /** Living Allied bombers remaining in Raid / Escort (includes living player bomber). */
  get alliedBombersAlive(): number {
    if (this.mission?.kind !== 'raid-escort') return 0;
    const aiAlive = this.allies.filter((a) => a.role === 'bomber' && !a.exploded && a.combatant.alive).length;
    const playerBomber = this.player.spec.planeType === 'Bomber' && this.player.alive ? 1 : 0;
    return aiAlive + playerBomber;
  }

  /** Total Enemy bombers in the inbound raid (4 in Intercept / Defend). */
  get enemyBombersTotal(): number {
    return this.mission?.kind === 'intercept-defend' ? 4 : 0;
  }

  /** Living Enemy bombers remaining in Intercept / Defend. */
  get enemyBombersAlive(): number {
    if (this.mission?.kind !== 'intercept-defend') return 0;
    return this.enemies.filter((e) => e.role === 'bomber' && !e.exploded && e.combatant.alive).length;
  }

  /** Position of the player's physical wreck after a crash (null while flying). */
  playerWreckPosition(): Vector3 | null {
    return this.debris.playerWreckPosition();
  }

  /** Respawn only the player mid-mission (when Respawn lives mode is active), keeping mission progress intact. */
  respawnPlayer(): void {
    this.player.repair();
    this.playerExploded = false;
    this.debris.clearPlayerWreck();
    this.refreshList();
  }

  /** Start over: player repaired, squadrons & mission targets replaced, sky cleared. */
  reset(): void {
    this.player.repair();
    this.playerExploded = false;
    this.raidOutcomeFired = false;
    this.alliedFighterReserves = 0;
    this.enemyFighterReserves = 0;
    for (const e of this.enemies) this.scene.remove(e.combatant.aircraft.model.root);
    for (const a of this.allies) this.scene.remove(a.combatant.aircraft.model.root);
    this.enemies.length = 0;
    this.allies.length = 0;
    this.bullets.clear();
    this.bombs.clear();
    this.effects.clear();
    this.debris.clear();

    if (this.mission?.kind === 'raid-escort') {
      this.groundTargets.spawnMissionBase('enemy', this.mission.enemy, RAID_ENEMY_BASE_HP, 3);
      const ww2Match = (this.player.spec.era ?? 'WW1') === 'WW2' || (this.enemySpec.era ?? 'WW1') === 'WW2';
      const playerIsBomber = this.player.spec.planeType === 'Bomber';
      this.alliedFighterReserves = 2;
      this.enemyFighterReserves = 3;

      // Allied strike flight: 3 heavy bombers total (player leads + 2 AI wingmen if flying a bomber, else 3 AI bombers).
      if (!playerIsBomber) {
        this.spawnMissionUnit('player', 'bomber', handleyPageO400, 0, false, false, 1, 20, 0, 0);
      }
      this.spawnMissionUnit('player', 'bomber', handleyPageO400, -140, false, false, -1, -100, 0, -140);
      this.spawnMissionUnit('player', 'bomber', handleyPageO400, 140, false, false, 1, -100, 0, 140);

      // 3 close Allied escorts spread across the strike formation.
      if (ww2Match) {
        this.spawnMissionUnit('player', 'fighter', spitfireMkIa, -220, false, true, -1, 60, 0);
        this.spawnMissionUnit('player', 'fighter', p40Warhawk, 220, false, true, 1, 60, 1);
        this.spawnMissionUnit('player', 'fighter', spitfireMkIa, 0, false, true, -1, 140, 2);
      } else {
        this.spawnMissionUnit('player', 'fighter', se5a, -220, false, true, -1, 60, 0);
        this.spawnMissionUnit('player', 'fighter', sopwithCamel, 220, false, true, 1, 60, 1);
        this.spawnMissionUnit('player', 'fighter', sopwithTriplane, 0, false, true, -1, 140, 2);
      }

      // 5 enemy interceptors (+3 finite reserves): 3 dedicated bomber hunters + 2 fighter sweepers.
      if (ww2Match) {
        this.spawnMissionUnit('enemy', 'fighter', this.enemySpec, -360, false, false, -1, 260, 0, 0, true, 0);
        this.spawnMissionUnit('enemy', 'fighter', bf109E, -160, false, false, -1, 340, 0, 0, false, 0);
        this.spawnMissionUnit('enemy', 'fighter', a6m2Zero, 0, false, false, 1, 400, 0, 0, true, 1);
        this.spawnMissionUnit('enemy', 'fighter', bf109E, 160, false, false, 1, 340, 0, 0, false, 0);
        this.spawnMissionUnit('enemy', 'fighter', this.enemySpec, 360, false, false, 1, 260, 0, 0, true, 2);
      } else {
        this.spawnMissionUnit('enemy', 'fighter', this.enemySpec, -360, false, false, -1, 260, 0, 0, true, 0);
        this.spawnMissionUnit('enemy', 'fighter', fokkerDVII, -160, false, false, -1, 340, 0, 0, false, 0);
        this.spawnMissionUnit('enemy', 'fighter', albatrosDV, 0, false, false, 1, 400, 0, 0, true, 1);
        this.spawnMissionUnit('enemy', 'fighter', fokkerDr1, 160, false, false, 1, 340, 0, 0, false, 0);
        this.spawnMissionUnit('enemy', 'fighter', fokkerDVIII, 360, false, false, 1, 260, 0, 0, true, 2);
      }
    } else if (this.mission?.kind === 'intercept-defend') {
      this.groundTargets.spawnMissionBase('player', this.mission.friendly, DEFEND_ALLIED_BASE_HP, 2);
      const ww2Match = (this.player.spec.era ?? 'WW1') === 'WW2' || (this.enemySpec.era ?? 'WW1') === 'WW2';
      this.alliedFighterReserves = 2;
      this.enemyFighterReserves = 0;

      // Allied defense: player + 3 friendly interceptors (2 bomber hunters + 1 escort sweeper).
      if (ww2Match) {
        this.spawnMissionUnit('player', 'fighter', spitfireMkIa, -260, false, false, -1, 220, 0, 0, true, 0);
        this.spawnMissionUnit('player', 'fighter', p40Warhawk, 0, false, false, 1, 300, 0, 0, false, 0);
        this.spawnMissionUnit('player', 'fighter', spitfireMkIa, 260, false, false, 1, 220, 0, 0, true, 1);
      } else {
        this.spawnMissionUnit('player', 'fighter', se5a, -260, false, false, -1, 220, 0, 0, true, 0);
        this.spawnMissionUnit('player', 'fighter', spadXIII, 0, false, false, 1, 300, 0, 0, false, 0);
        this.spawnMissionUnit('player', 'fighter', sopwithDolphin, 260, false, false, 1, 220, 0, 0, true, 1);
      }

      // Enemy raid: 4 heavy bombers in diamond box + 5 heavy escort fighters (3 close escorts + 2 forward sweep).
      this.spawnMissionUnit('enemy', 'bomber', gothaGV, 0, false, false, 1, 120, 0, 0);
      this.spawnMissionUnit('enemy', 'bomber', gothaGV, -150, false, false, -1, 0, 0, -150);
      this.spawnMissionUnit('enemy', 'bomber', gothaGV, 150, false, false, 1, 0, 0, 150);
      this.spawnMissionUnit('enemy', 'bomber', gothaGV, 0, false, false, 1, -140, 0, 0);

      if (ww2Match) {
        this.spawnMissionUnit('enemy', 'fighter', this.enemySpec, -240, false, true, -1, 80, 0);
        this.spawnMissionUnit('enemy', 'fighter', bf109E, 240, false, true, 1, 80, 1);
        this.spawnMissionUnit('enemy', 'fighter', a6m2Zero, 0, false, true, -1, -40, 2);
        this.spawnMissionUnit('enemy', 'fighter', bf109E, -300, false, false, -1, 320);
        this.spawnMissionUnit('enemy', 'fighter', this.enemySpec, 300, false, false, 1, 320);
      } else {
        this.spawnMissionUnit('enemy', 'fighter', this.enemySpec, -240, false, true, -1, 80, 0);
        this.spawnMissionUnit('enemy', 'fighter', fokkerDVII, 240, false, true, 1, 80, 1);
        this.spawnMissionUnit('enemy', 'fighter', albatrosDV, 0, false, true, -1, -40, 2);
        this.spawnMissionUnit('enemy', 'fighter', fokkerDr1, -300, false, false, -1, 320);
        this.spawnMissionUnit('enemy', 'fighter', junkersDI, 300, false, false, 1, 320);
      }
    } else if (this.balloonSites.length > 0) {
      this.groundTargets.spawnBalloonSites(this.balloonSites);
      for (let i = 0; i < this.enemyCount; i++) this.spawnEnemy(i === 0 ? 0.15 : (Math.random() - 0.5) * 2);
    } else {
      this.groundTargets.clear();
      for (let i = 0; i < this.enemyCount; i++) this.spawnEnemy(i === 0 ? 0.15 : (Math.random() - 0.5) * 2);
    }
    this.refreshList();
  }

  private isFriendlyModel(modelId: string): boolean {
    return this.player.spec.modelId === modelId || this.allies.some((a) => a.combatant.spec.modelId === modelId);
  }

  /** A new enemy ahead of the player (bearing in radians off the player's heading), coming at them. */
  spawnEnemy(bearing = (Math.random() - 0.5) * 2): Combatant {
    const c = new Combatant(this.enemySpec, 'enemy');
    if (this.enemySpec.modelId === this.player.spec.modelId) {
      applyLivery(c.aircraft.model.root, ENEMY_LIVERIES[this.enemySpec.modelId] ?? {});
    }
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
    this.enemies.push({
      combatant: c,
      role: 'fighter',
      fighterPilot: new EnemyPilot(c, this.difficulty.enemySkill),
      counted: false,
      exploded: false,
      wreckTimer: 0,
    });
    this.refreshList();
    return c;
  }

  /**
   * Spawn an Allied or Enemy fighter/bomber for Raid / Escort or Intercept / Defend.
   * Initial units launch near their sector at patrol height; fighter reserves scramble low
   * off their home sector at climb-out speed and have to climb to intercept.
   */
  private spawnMissionUnit(
    team: Team,
    role: 'fighter' | 'bomber',
    spec: AircraftSpec,
    lateralOffset: number,
    reinforcement = false,
    escort = false,
    escortSlot: -1 | 1 = 1,
    forwardOffset = 0,
    escortIndex = 0,
    formationLateral = 0,
    bomberHunter = false,
    huntIndex = 0,
  ): Combatant {
    const m = this.mission!;
    const homeSite = team === 'player' ? m.friendly : m.enemy;
    const enemySite = team === 'player' ? m.enemy : m.friendly;
    const homePos = new Vector3(homeSite.x, this.ground.heightAt(homeSite.x, homeSite.z), homeSite.z);
    const targetPos = new Vector3(enemySite.x, this.ground.heightAt(enemySite.x, enemySite.z), enemySite.z);

    const dx = targetPos.x - homePos.x;
    const dz = targetPos.z - homePos.z;
    const heading = Math.atan2(dx, -dz);
    const fx = Math.sin(heading);
    const fz = -Math.cos(heading);
    // Lateral right vector perpendicular to heading.
    const rx = Math.cos(heading);
    const rz = Math.sin(heading);
    const forwardLead = reinforcement ? 80 : (role === 'bomber' ? 350 : 650) + forwardOffset;
    const lat = reinforcement ? Math.max(-140, Math.min(140, lateralOffset)) : lateralOffset;
    const x = homePos.x + fx * forwardLead + rx * lat;
    const z = homePos.z + fz * forwardLead + rz * lat;

    const bomberAgl = m.kind === 'raid-escort' ? RAID_BOMBER_AGL : INTERCEPT_BOMBER_AGL;
    const gy = this.ground.heightAt(x, z);
    const agl = reinforcement ? 55 : role === 'bomber' ? bomberAgl : 540;
    const y = gy + agl;
    const speed = reinforcement ? spec.cruiseSpeed * 0.72 : spec.cruiseSpeed;

    const c = new Combatant(spec, team);
    if (team === 'enemy' && this.isFriendlyModel(spec.modelId)) {
      applyLivery(c.aircraft.model.root, ENEMY_LIVERIES[spec.modelId] ?? {});
    }
    c.fm.ground = this.ground;

    const bomberPilot =
      role === 'bomber'
        ? new BomberPilot(c, homePos, targetPos, {
            flankOffset: 0,
            formationLateral,
            cruiseAgl: bomberAgl,
          })
        : undefined;

    c.fm.reset(_p.set(x, y, z), heading, speed, reinforcement ? 1 : 0.92);
    if (bomberPilot) c.fm.forward(bomberPilot.aim);
    c.aircraft.savePrevious();
    c.aircraft.syncVisual(0);
    this.scene.add(c.aircraft.model.root);

    const unit: AiUnit = {
      combatant: c,
      role,
      escort,
      escortSlot,
      escortIndex,
      bomberHunter,
      huntIndex,
      formationLateral,
      fighterPilot:
        role === 'fighter'
          ? new EnemyPilot(c, team === 'enemy' ? this.difficulty.enemySkill : this.difficulty.allySkill)
          : undefined,
      bomberPilot,
      counted: false,
      exploded: false,
      wreckTimer: 0,
    };
    if (team === 'enemy') this.enemies.push(unit);
    else this.allies.push(unit);
    this.refreshList();
    return c;
  }

  /**
   * Pick the highest-priority living hostile for an AI fighter based on its mission role:
   * - Bomber Hunters stay locked on hostile bombers (spread across the formation) unless a hostile
   *   fighter closes inside HUNTER_DEFEND_RANGE pointing at them (peeling them off the bombers).
   * - Fighter Sweepers prioritize opposing fighters and escorts, mopping up bombers only if clear.
   */
  pickTargetFor(unit: AiUnit): Combatant | null {
    const self = unit.combatant;
    if (unit.bomberHunter) {
      // Self-defense: if a hostile fighter closes in pointing at us, break off to fight them.
      let attacker: Combatant | null = null;
      let attackerDist = HUNTER_DEFEND_RANGE;
      for (const c of this.all) {
        if (c.team === self.team || !c.alive || c.spec.planeType === 'Bomber') continue;
        const d = c.fm.position.distanceTo(self.fm.position);
        if (d >= attackerDist) continue;
        _drift.subVectors(self.fm.position, c.fm.position).divideScalar(Math.max(1e-4, d));
        c.fm.forward(_fwd);
        if (_fwd.dot(_drift) > 0.72) {
          attackerDist = d;
          attacker = c;
        }
      }
      if (attacker) return attacker;

      // Primary job: hunt hostile bombers, spread evenly across the formation via huntIndex.
      const hostileBombers = this.all.filter(
        (c) => c.team !== self.team && c.alive && c.spec.planeType === 'Bomber',
      );
      if (hostileBombers.length > 0) {
        const assignedIdx = (unit.huntIndex ?? 0) % hostileBombers.length;
        let bestBomber: Combatant | null = null;
        let bestScore = Infinity;
        for (let i = 0; i < hostileBombers.length; i++) {
          const b = hostileBombers[i];
          const d = b.fm.position.distanceTo(self.fm.position);
          const score = d * (i === assignedIdx ? 0.65 : 1.0);
          if (score < bestScore) {
            bestScore = score;
            bestBomber = b;
          }
        }
        return bestBomber;
      }
    }

    // Fighter sweepers (or hunters once all hostile bombers are down): prefer hostile fighters.
    let best: Combatant | null = null;
    let bestScore = Infinity;
    for (const c of this.all) {
      if (c.team === self.team || !c.alive) continue;
      const d = c.fm.position.distanceTo(self.fm.position);
      const score = c.spec.planeType === 'Bomber' ? d * 1.8 : d;
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  /** Pick the friendly bomber to escort for `team`, spreading escorts across the formation (and covering the player bomber). */
  private pickEscortProtectee(team: Team, escortIndex = 0): Combatant | null {
    if (team === 'player') {
      const playerIsBomber = this.player.alive && this.player.spec.planeType === 'Bomber';
      if (playerIsBomber && escortIndex === 0) return this.player;
      const living = this.allies.filter((a) => !a.exploded && a.role === 'bomber' && a.combatant.alive);
      if (living.length > 0) return living[escortIndex % living.length].combatant;
      return playerIsBomber ? this.player : null;
    }
    const living = this.enemies.filter((e) => !e.exploded && e.role === 'bomber' && e.combatant.alive);
    if (living.length === 0) return null;
    return living[escortIndex % living.length].combatant;
  }

  /** Closest living enemy fighter threatening `protectee` within ESCORT_ENGAGE_RANGE, or null. */
  private pickThreatNear(protectee: Combatant): Combatant | null {
    let best: Combatant | null = null;
    let bestDist = ESCORT_ENGAGE_RANGE;
    for (const c of this.all) {
      if (c.team === protectee.team || !c.alive || c.spec.planeType === 'Bomber') continue;
      const d = c.fm.position.distanceTo(protectee.fm.position);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  /** Before the physics step: AI pilots decide, damage takes over the controls of the shot-down. */
  think(dt: number): void {
    for (const list of [this.enemies, this.allies]) {
      for (const u of list) {
        if (!u.combatant.fm.crashReason) {
          if (u.bomberPilot) {
            u.bomberPilot.update(dt, this.ground, this.bombs);
          } else if (u.fighterPilot) {
            if (u.escort && this.mission) {
              const protectee = this.pickEscortProtectee(u.combatant.team, u.escortIndex ?? 0);
              const threat = protectee ? this.pickThreatNear(protectee) : null;
              if (threat) u.fighterPilot.update(dt, threat, this.ground);
              else if (protectee) u.fighterPilot.escort(dt, protectee, this.ground, u.escortSlot ?? 1);
              else u.fighterPilot.update(dt, this.pickTargetFor(u), this.ground);
            } else {
              u.fighterPilot.update(dt, this.mission ? this.pickTargetFor(u) : this.player, this.ground);
            }
          }
        }
        u.combatant.applyDamageToControls();
      }
    }
    this.player.applyDamageToControls();
  }

  /** Step the AI aircraft flight models (the game steps the player itself). */
  fly(dt: number): void {
    for (const list of [this.enemies, this.allies]) {
      for (const u of list) {
        const fm = u.combatant.fm;
        u.combatant.aircraft.savePrevious();
        if (!fm.crashReason && !u.exploded) fm.step(dt, u.combatant.aircraft.controls);
      }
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
      const infiniteAmmo = c === player && this.difficulty.realism.infiniteAmmo;
      c.guns?.update(dt, c.firing && c.alive, c, this.bullets, Math.random, infiniteAmmo);
      if (c.gunners) {
        const seat = c === player ? playerGunnerSeat : -1;
        const trig = c === player && inGunnerSeat && playerTrigger;
        const aiGunnerSkill = c.team === 'enemy' ? this.difficulty.gunnerSkill : 1;
        c.gunners.update(
          dt,
          c,
          this.all,
          this.bullets,
          Math.random,
          seat,
          trig,
          c === player ? playerGunnerAim : undefined,
          aiGunnerSkill,
          infiniteAmmo,
        );
      }
    }

    const hits = this.bullets.step(dt, this.all, this.ground, (p) => {
      if (Math.random() < 0.3) this.effects.emit('dust', p);
    });
    for (const h of hits) {
      const target = h.target;
      const wasAlive = !target.damage.destroyed;
      const beforeHealth = target.damage.zone(h.zone);
      const partIdx = h.zone === 'gunner' ? (h.gunnerIndex ?? -1) : (h.engineIndex ?? 0);
      const scaledDmg = target === player ? h.damage * this.difficulty.playerDamageScale : h.damage;
      const allowJamsAndFires = target === player ? this.difficulty.realism.jamsAndFires : true;
      target.damage.hit(h.zone, scaledDmg, target.fm, Math.random, target.guns, partIdx, allowJamsAndFires);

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
      if (e.combatant.damage.destroyed || e.combatant.fm.crashReason) this.countKill(e.combatant); // fires, flak & ground crashes count too
    }

    // Step falling bombs & apply splash damage on ground impact.
    if (this.bombs.bombs.length > 0) {
      const impacts = this.bombs.step(dt, this.ground, this.groundTargets, this.effects);
      for (const imp of impacts) {
        if (imp.owner === player && imp.hits > 0) this.events.onPlayerHit?.();
        for (let k = 0; k < imp.aaDestroyed; k++) this.events.onAADestroyed?.();
        for (let k = 0; k < imp.balloonsDestroyed; k++) this.events.onBalloonDestroyed?.();
        for (const team of imp.basesDestroyed) this.events.onBaseDestroyed?.(team);
      }
    }

    // Check remaining rounds against balloons, AA gun pits, and opposing bases.
    if (this.groundTargets.balloonsTotal > 0 || this.groundTargets.aaTotal > 0 || this.groundTargets.bases.length > 0) {
      for (let i = this.bullets.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets.bullets[i];
        const gHit = this.groundTargets.testBullet(b.previous, b.position, b.damage, this.effects, b.owner.team);
        if (gHit) {
          this.bullets.bullets.splice(i, 1);
          if (b.owner === player) this.events.onPlayerHit?.();
          if (gHit.destroyed) {
            if (gHit.kind === 'balloon') this.events.onBalloonDestroyed?.();
            else if (gHit.kind === 'aa' && gHit.team === 'enemy') this.events.onAADestroyed?.();
            else if (gHit.kind === 'base' && gHit.team) this.events.onBaseDestroyed?.(gHit.team);
          }
        }
      }
      this.groundTargets.step(
        dt,
        this.all,
        this.effects,
        (zone, dmg, burstPoint, victim) => {
          const eIdx = zone === 'engine' ? Math.floor(Math.random() * victim.damage.engines.length) : 0;
          const scaledDmg = victim === player ? dmg * this.difficulty.playerDamageScale : dmg;
          const allowJamsAndFires = victim === player ? this.difficulty.realism.jamsAndFires : true;
          victim.damage.hit(zone, scaledDmg, victim.fm, Math.random, victim.guns, eIdx, allowJamsAndFires);
          victim.visualDamage.addBulletHole(burstPoint, zone, victim.hitBoxes, victim.fm.position, victim.fm.orientation);
          if (victim === player) this.events.onPlayerDamaged?.();
        },
        this.difficulty.aaScale,
      );
    }
    this.checkMissionOutcome();
  }

  /** Once per frame: smoke, fire, wrecks, debris, replacements, and the visuals. */
  update(dt: number, blend: number, running: boolean, camera?: Vector3): void {
    for (const list of [this.enemies, this.allies]) {
      for (const u of list) {
        u.combatant.aircraft.syncVisual(
          running ? dt : 0,
          blend,
          u.combatant.damage.enginePowers(),
          u.combatant.gunners?.localAims(),
        );
      }
    }

    if (running) {
      this.emitClock += dt;
      const ticks = Math.floor(this.emitClock * 30); // emit at 30 Hz
      this.emitClock -= ticks / 30;
      for (let i = 0; i < ticks; i++) {
        this.emitTick = (this.emitTick + 1) % 2;
        for (const c of this.all) this.emitDamage(c);
      }

      for (const list of [this.enemies, this.allies]) {
        for (const u of [...list]) {
          const fm = u.combatant.fm;
          const stale = u.combatant.damage.destroyed && u.combatant.damage.destroyedTime > 20;
          if ((fm.crashReason || stale) && !u.exploded) {
            u.exploded = true;
            this.debris.shatterAircraft(u.combatant.aircraft, false, this.effects);
            this.refreshList(); // wrecks can't be hit
          }
          if (u.exploded) {
            u.wreckTimer += dt;
            const respawnDelay = this.mission ? MISSION_FIGHTER_RESPAWN_TIME : WRECK_TIME;
            if (u.wreckTimer > respawnDelay) {
              this.scene.remove(u.combatant.aircraft.model.root);
              list.splice(list.indexOf(u), 1);
              if (this.mission) {
                // Bombers never respawn in Raid/Escort or Intercept/Defend; fighters draw from finite reserves.
                if (u.role === 'fighter') {
                  const side = u.combatant.team;
                  const homeBase = this.groundTargets.baseFor(side);
                  const baseIntact = !homeBase || !homeBase.destroyed;
                  const reserves = side === 'player' ? this.alliedFighterReserves : this.enemyFighterReserves;
                  if (baseIntact && reserves > 0) {
                    if (side === 'player') this.alliedFighterReserves--;
                    else this.enemyFighterReserves--;
                    this.spawnMissionUnit(
                      side,
                      'fighter',
                      u.combatant.spec,
                      (Math.random() - 0.5) * 400,
                      true,
                      !!u.escort,
                      u.escortSlot ?? 1,
                      0,
                      u.escortIndex ?? 0,
                      u.formationLateral ?? 0,
                      !!u.bomberHunter,
                      u.huntIndex ?? 0,
                    );
                  }
                }
              } else if (list === this.enemies) {
                this.spawnEnemy();
              }
            }
          }
        }
      }

      if (this.player.fm.crashReason && !this.playerExploded) {
        this.playerExploded = true;
        this.debris.shatterAircraft(this.player.aircraft, true, this.effects);
      }
      this.checkMissionOutcome();
      this.debris.update(dt, this.ground, this.effects);
      this.effects.update(dt, camera);
    }
    this.bullets.sync();
    this.bombs.sync();
  }

  private checkMissionOutcome(): void {
    if (!this.mission || this.raidOutcomeFired) return;
    if (this.mission.kind === 'raid-escort') {
      const enemyBase = this.groundTargets.baseFor('enemy');
      if (enemyBase && !enemyBase.destroyed && this.alliedBombersAlive === 0) {
        this.raidOutcomeFired = true;
        this.events.onAlliedBombersLost?.();
      }
    } else if (this.mission.kind === 'intercept-defend') {
      const friendlyBase = this.groundTargets.baseFor('player');
      if (friendlyBase && !friendlyBase.destroyed && this.enemyBombersAlive === 0) {
        this.raidOutcomeFired = true;
        this.events.onEnemyRaidStopped?.();
      }
    }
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
      _p.copy(c.fuelPoint).applyQuaternion(a.renderOrientation).add(a.renderPosition);
      this.effects.emit('vapour', _p, _drift);
    }
  }

  private refreshList(): void {
    this.all.length = 0;
    this.all.push(
      this.player,
      ...this.allies.filter((a) => !a.exploded).map((a) => a.combatant),
      ...this.enemies.filter((e) => !e.exploded).map((e) => e.combatant),
    );
  }
}
