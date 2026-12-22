import { type Scene, Vector3 } from 'three';
import { a6m2Zero } from '../aircraft/specs/a6m2Zero';
import { aircoDH5 } from '../aircraft/specs/aircoDH5';
import { albatrosDV } from '../aircraft/specs/albatrosDV';
import { ansaldoSVA } from '../aircraft/specs/ansaldoSVA';
import { bf109E } from '../aircraft/specs/bf109E';
import { breguet14 } from '../aircraft/specs/breguet14';
import { bristolF2b } from '../aircraft/specs/bristolF2b';
import { caproniCa3 } from '../aircraft/specs/caproniCa3';
import { fokkerDr1 } from '../aircraft/specs/fokkerDr1';
import { fokkerDVII } from '../aircraft/specs/fokkerDVII';
import { fokkerDVIII } from '../aircraft/specs/fokkerDVIII';
import { gothaGV } from '../aircraft/specs/gothaGV';
import { halberstadtCLII } from '../aircraft/specs/halberstadtCLII';
import { handleyPageO400 } from '../aircraft/specs/handleyPageO400';
import { hannoverCLIII } from '../aircraft/specs/hannoverCLIII';
import { ilyaMuromets } from '../aircraft/specs/ilyaMuromets';
import { junkersDI } from '../aircraft/specs/junkersDI';
import { junkersJI } from '../aircraft/specs/junkersJI';
import { nieuport17 } from '../aircraft/specs/nieuport17';
import { nieuport28 } from '../aircraft/specs/nieuport28';
import { p40Warhawk } from '../aircraft/specs/p40Warhawk';
import { pfalzDIII } from '../aircraft/specs/pfalzDIII';
import { pfalzDXII } from '../aircraft/specs/pfalzDXII';
import { rafFE2b } from '../aircraft/specs/rafFE2b';
import { rafRE8 } from '../aircraft/specs/rafRE8';
import { rolandCII } from '../aircraft/specs/rolandCII';
import { rolandDVI } from '../aircraft/specs/rolandDVI';
import { salmson2A2 } from '../aircraft/specs/salmson2A2';
import { se5a } from '../aircraft/specs/se5a';
import { sopwithCamel } from '../aircraft/specs/sopwithCamel';
import { sopwithDolphin } from '../aircraft/specs/sopwithDolphin';
import { sopwithSalamander } from '../aircraft/specs/sopwithSalamander';
import { sopwithSnipe } from '../aircraft/specs/sopwithSnipe';
import { sopwithStrutter } from '../aircraft/specs/sopwithStrutter';
import { sopwithTriplane } from '../aircraft/specs/sopwithTriplane';
import { spadXIII } from '../aircraft/specs/spadXIII';
import { spitfireMkIa } from '../aircraft/specs/spitfireMkIa';
import { zeppelinStaakenRVI } from '../aircraft/specs/zeppelinStaakenRVI';
import { findAircraft } from '../aircraft/specs';
import type { AircraftSpec } from '../aircraft/types';
import { AMMO_BELTS } from '../aircraft/loadouts';
import { applyLivery, ENEMY_LIVERIES } from '../aircraft/livery';
import type { GroundProvider } from '../flight/FlightModel';
import { DEFAULT_DIFFICULTY, type DifficultySettings } from '../world/difficulty';
import {
  type BalloonOptions,
  type BattleSizeConfig,
  BATTLE_SIZES,
  DEFAULT_BATTLE_SIZE,
  filterByFrontlineEra,
  findAaIntensity,
  type FrontlineOptions,
  frontlineRoleCounts,
  type InterceptOptions,
  type MissionKind,
  type RaidOptions,
} from '../world/modes';
import { AttackerPilot } from './AttackerPilot';
import { BomberPilot } from './BomberPilot';
import { BombSystem } from './Bombs';
import { BulletSystem } from './Bullets';
import { Combatant, type Team } from './Combatant';
import { DebrisSystem } from './Debris';
import { Effects } from './Effects';
import { EnemyPilot } from './EnemyPilot';
import {
  type BalloonSite,
  type BaseSite,
  type FrontlineLayout,
  type GroundUnitKind,
  GroundTargetSystem,
} from './GroundTargets';

/** Seconds a wreck stays before the next aircraft turns up in Dogfight / Balloon Busting. */
const WRECK_TIME = 5;
/** Seconds before a downed mission fighter/attacker scrambles a reserve replacement. */
const MISSION_FIGHTER_RESPAWN_TIME = 18;
/** Seconds before a downed Frontline fighter/attacker respawns while tickets remain. */
const FRONTLINE_FIGHTER_RESPAWN_TIME = 28;
/** Seconds before a downed Frontline heavy bomber respawns while its base & tickets remain. */
const FRONTLINE_BOMBER_RESPAWN_TIME = 75;
/** Distance (m) within which an escort fighter breaks formation to intercept threats to its bomber. */
const ESCORT_ENGAGE_RANGE = 1150;
/** Distance (m) within which a Bomber Hunter breaks off its bomber run to fend off an attacking fighter. */
const HUNTER_DEFEND_RANGE = 480;
/** Cruise altitudes (m AGL) for heavy bomber raids. */
const RAID_BOMBER_AGL = 460;
const INTERCEPT_BOMBER_AGL = 490;
const FRONTLINE_ALLIED_BOMBER_AGL = 460;
const FRONTLINE_ENEMY_BOMBER_AGL = 560;
const FRONTLINE_BOMBER_FLANK = 850;
/** Base HP values tuned for asymmetric raids & 3-base Frontline. */
const RAID_ENEMY_BASE_HP = 2500;
const DEFEND_ALLIED_BASE_HP = 2200;
const FRONTLINE_BASE_HP = 2600;
/** How far away (m) a new enemy appears in Dogfight / Balloon Busting. */
const SPAWN_DISTANCE = 1500;

/** Ticket loss table for Frontline (air kills are scaled by BattleSizeConfig.killBleedScale). */
export const FRONTLINE_TICKET_VALUES = {
  fighter: 30,
  attacker: 40,
  bomber: 65,
  baseHpPool: 450,
  baseDestroyed: 150,
  balloon: 60,
  depot: 35,
  artillery: 25,
  aa: 15,
  tank: 45,
  armoredCar: 28,
  infantry: 12,
  truck: 15,
  controlBleedPerSec: 0.75,
} as const;

/** Strictly WW1 aircraft pools for Frontline mode. */
const WW1_ALLIED_FIGHTERS: readonly AircraftSpec[] = [
  sopwithCamel, se5a, spadXIII, sopwithDolphin, sopwithTriplane, nieuport17, nieuport28, sopwithSnipe,
];
const WW1_ALLIED_ATTACKERS: readonly AircraftSpec[] = [
  bristolF2b, breguet14, sopwithSalamander, aircoDH5, sopwithStrutter, salmson2A2, rafRE8, ansaldoSVA, rafFE2b,
];
const WW1_ALLIED_BOMBERS: readonly AircraftSpec[] = [
  handleyPageO400, caproniCa3, ilyaMuromets,
];
const WW1_ENEMY_FIGHTERS: readonly AircraftSpec[] = [
  fokkerDVII, albatrosDV, fokkerDr1, fokkerDVIII, junkersDI, pfalzDIII, pfalzDXII, rolandDVI,
];
const WW1_ENEMY_ATTACKERS: readonly AircraftSpec[] = [
  halberstadtCLII, junkersJI, hannoverCLIII, rolandCII,
];
const WW1_ENEMY_BOMBERS: readonly AircraftSpec[] = [
  gothaGV, zeppelinStaakenRVI,
];

function frontlineSlotRole(spec: AircraftSpec): AiRole {
  const r = spec.ww1Role;
  if (r === 'Bomber' || spec.planeType === 'Bomber') return 'bomber';
  if (
    r === 'Fighter-Recon' ||
    r === 'Army Cooperation' ||
    r === 'Ground Attack' ||
    spec.planeType === 'Attack' ||
    spec.planeType === 'Recon'
  ) {
    return 'attacker';
  }
  return 'fighter';
}

function unitTicketValue(kind: GroundUnitKind): number {
  switch (kind) {
    case 'tank':
      return FRONTLINE_TICKET_VALUES.tank;
    case 'armored-car':
      return FRONTLINE_TICKET_VALUES.armoredCar;
    case 'infantry':
      return FRONTLINE_TICKET_VALUES.infantry;
    case 'truck':
      return FRONTLINE_TICKET_VALUES.truck;
  }
}

export interface MissionConfig {
  kind: MissionKind;
  friendly: BaseSite;
  enemy: BaseSite;
  frontline?: FrontlineLayout;
  battleSize?: BattleSizeConfig;
  frontlineOptions?: FrontlineOptions;
  balloonOptions?: BalloonOptions;
  raidOptions?: RaidOptions;
  interceptOptions?: InterceptOptions;
}

type AiRole = 'fighter' | 'attacker' | 'bomber';

interface AiUnit {
  combatant: Combatant;
  role: AiRole;
  escort?: boolean;
  escortSlot?: -1 | 1;
  escortIndex?: number;
  bomberHunter?: boolean;
  huntIndex?: number;
  formationLateral?: number;
  flankOffset?: number;
  cruiseAgl?: number;
  fighterPilot?: EnemyPilot;
  attackerPilot?: AttackerPilot;
  bomberPilot?: BomberPilot;
  currentTarget?: Combatant | null;
  counted: boolean;
  ticketCounted?: boolean;
  /** True once the player has landed gunfire damage on this aircraft (credits fire/crash kills to the player). */
  lastDamagedByPlayer?: boolean;
  exploded: boolean;
  wreckTimer: number;
}

export interface BattleEvents {
  /** The player's rounds hit something. */
  onPlayerHit?: (target?: Combatant) => void;
  /** The player's bomb damaged a target without triggering a higher-priority destruction banner. */
  onPlayerBombHit?: (info: {
    hits: number;
    maxDamage: number;
    tankHitDamage: number;
    tankCrippled: boolean;
  }) => void;
  /** The player was hit (by gunfire or AA flak). */
  onPlayerDamaged?: () => void;
  /** An enemy went down (`byPlayer` is true when the player scored the kill or damaged it before crashing). */
  onKill?: (byPlayer?: boolean) => void;
  /** An enemy observation balloon was destroyed (`byPlayer` is true when destroyed by the player). */
  onBalloonDestroyed?: (byPlayer?: boolean) => void;
  /** An enemy AA gun pit was destroyed (`byPlayer` is true when destroyed by the player). */
  onAADestroyed?: (byPlayer?: boolean) => void;
  /** A mission base was destroyed (`team` is the side whose base fell). */
  onBaseDestroyed?: (team: Team) => void;
  /** All Allied bombers were lost in Raid / Escort before the enemy base fell. */
  onAlliedBombersLost?: () => void;
  /** All incoming enemy bombers were shot down in Intercept / Defend before the Allied base fell. */
  onEnemyRaidStopped?: () => void;
  /** A Frontline side reached zero tickets. */
  onTicketsDepleted?: (loser: Team) => void;
  /** A Frontline artillery battery, supply depot, or advancing ground unit was destroyed. */
  onFrontlineTargetDestroyed?: (
    kind: 'artillery' | 'depot' | 'unit',
    team: Team,
    unitKind?: GroundUnitKind,
    byPlayer?: boolean,
  ) => void;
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
  alliedTickets = 0;
  enemyTickets = 0;
  maxTickets = 0;
  alliedGroundBleed = false;
  enemyGroundBleed = false;
  groundTargetsDestroyed = 0;
  private readonly all: Combatant[] = [];
  private emitClock = 0;
  private playerExploded = false;
  private emitTick = 0;
  private raidOutcomeFired = false;
  private frontlineOutcomeFired = false;
  private prevBaseHp: Record<Team, number> = { player: 0, enemy: 0 };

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
    private readonly balloonOptions?: BalloonOptions,
  ) {
    this.groundTargets = new GroundTargetSystem(ground);
    scene.add(this.bullets.mesh, this.bombs.mesh, this.effects.mesh, this.debris.group, this.groundTargets.group);
  }

  get isFrontline(): boolean {
    return this.mission?.kind === 'frontline';
  }

  private get battleSize(): BattleSizeConfig {
    return (
      this.mission?.battleSize ??
      BATTLE_SIZES.find((s) => s.id === DEFAULT_BATTLE_SIZE)!
    );
  }

  /** Reduce a side's Frontline tickets, firing `onTicketsDepleted` once if it hits 0. */
  bleedTickets(team: Team, amount: number): void {
    if (!this.isFrontline || this.frontlineOutcomeFired || amount <= 0) return;
    if (team === 'player') {
      this.alliedTickets = Math.max(0, this.alliedTickets - amount);
      if (this.alliedTickets <= 0) {
        this.frontlineOutcomeFired = true;
        this.events.onTicketsDepleted?.('player');
      }
    } else {
      this.enemyTickets = Math.max(0, this.enemyTickets - amount);
      if (this.enemyTickets <= 0) {
        this.frontlineOutcomeFired = true;
        this.events.onTicketsDepleted?.('enemy');
      }
    }
  }

  /** Charge Allied tickets when the player respawns in Frontline mode. */
  bleedPlayerDeath(): void {
    if (!this.isFrontline) return;
    const role = frontlineSlotRole(this.player.spec);
    const base =
      role === 'bomber'
        ? FRONTLINE_TICKET_VALUES.bomber
        : role === 'attacker'
          ? FRONTLINE_TICKET_VALUES.attacker
          : FRONTLINE_TICKET_VALUES.fighter;
    this.bleedTickets('player', Math.round(base * this.battleSize.killBleedScale));
  }

  /** Update difficulty settings and immediately sync existing AI pilot skills. */
  setDifficulty(difficulty: DifficultySettings): void {
    this.difficulty = difficulty;
    for (const u of this.enemies) {
      if (u.fighterPilot) u.fighterPilot.skill = difficulty.enemySkill;
      if (u.attackerPilot) u.attackerPilot.skill = difficulty.enemySkill;
    }
    for (const u of this.allies) {
      if (u.fighterPilot) u.fighterPilot.skill = difficulty.allySkill;
      if (u.attackerPilot) u.attackerPilot.skill = difficulty.allySkill;
    }
  }

  /** Living enemies, for markers and the minimap. */
  get targets(): Combatant[] {
    return this.enemies.filter((e) => !e.exploded).map((e) => e.combatant);
  }

  /** Living allied AI aircraft (Raid / Escort, Intercept / Defend, Frontline), for markers and the minimap. */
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

  /** Total Enemy bombers in the inbound raid (2/4/6, default 4 in Intercept / Defend). */
  get enemyBombersTotal(): number {
    return this.mission?.kind === 'intercept-defend' ? (this.mission.interceptOptions?.bomberCount ?? 4) : 0;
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
    this.frontlineOutcomeFired = false;
    this.alliedFighterReserves = 0;
    this.enemyFighterReserves = 0;
    this.alliedTickets = 0;
    this.enemyTickets = 0;
    this.maxTickets = 0;
    this.alliedGroundBleed = false;
    this.enemyGroundBleed = false;
    this.groundTargetsDestroyed = 0;
    this.prevBaseHp = { player: 0, enemy: 0 };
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
      const raidBomber = findAircraft(this.mission.raidOptions?.bomberId) ?? handleyPageO400;
      const interceptorCount = this.mission.raidOptions?.interceptorCount ?? 5;
      this.alliedFighterReserves = 2;
      this.enemyFighterReserves = 3;

      // Allied strike flight: 3 heavy bombers total (player leads + 2 AI wingmen if flying a bomber, else 3 AI bombers).
      if (!playerIsBomber) {
        this.spawnMissionUnit('player', 'bomber', raidBomber, 0, false, false, 1, 20, 0, 0);
      }
      this.spawnMissionUnit('player', 'bomber', raidBomber, -140, false, false, -1, -100, 0, -140);
      this.spawnMissionUnit('player', 'bomber', raidBomber, 140, false, false, 1, -100, 0, 140);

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

      // Enemy interceptors (3 / 5 / 7, default 5) + 3 finite reserves.
      if (interceptorCount === 5) {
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
          this.spawnMissionUnit('enemy', 'fighter', this.enemySpec, 360, false, false, 1, 260, 0, 0, true, 2);
        }
      } else {
        const wingPool: readonly AircraftSpec[] = ww2Match
          ? [bf109E, a6m2Zero]
          : [fokkerDVII, albatrosDV, fokkerDr1, fokkerDVIII];
        const half = (interceptorCount - 1) / 2;
        let huntIdx = 0;
        for (let i = 0; i < interceptorCount; i++) {
          const isLead = i === 0 || (interceptorCount >= 5 && i === interceptorCount - 1);
          const spec = isLead ? this.enemySpec : wingPool[(i - 1) % wingPool.length];
          const lat = (i - half) * (interceptorCount >= 7 ? 150 : 185);
          const fwd = 400 - Math.abs(i - half) * 60;
          const isHunter = i % 2 === 0;
          const slot: -1 | 1 = i <= half ? -1 : 1;
          this.spawnMissionUnit('enemy', 'fighter', spec, lat, false, false, slot, fwd, 0, 0, isHunter, isHunter ? huntIdx++ : 0);
        }
      }
    } else if (this.mission?.kind === 'intercept-defend') {
      this.groundTargets.spawnMissionBase('player', this.mission.friendly, DEFEND_ALLIED_BASE_HP, 2);
      const ww2Match = (this.player.spec.era ?? 'WW1') === 'WW2' || (this.enemySpec.era ?? 'WW1') === 'WW2';
      const interceptBomber = findAircraft(this.mission.interceptOptions?.bomberId) ?? gothaGV;
      const bomberCount = this.mission.interceptOptions?.bomberCount ?? 4;
      const escortCount = this.mission.interceptOptions?.escortCount ?? 5;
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

      // Enemy raid: 2 / 4 / 6 heavy bombers in tight formation offsets.
      const bomberOffsets: readonly [number, number][] =
        bomberCount === 2
          ? [
              [-90, 50],
              [90, -50],
            ]
          : bomberCount === 6
            ? [
                [0, 140],
                [-150, 30],
                [150, 30],
                [-280, -110],
                [0, -110],
                [280, -110],
              ]
            : [
                [0, 120],
                [-150, 0],
                [150, 0],
                [0, -140],
              ];
      bomberOffsets.forEach(([lat, fwd], idx) => {
        const slot: -1 | 1 = lat < 0 ? -1 : 1;
        this.spawnMissionUnit('enemy', 'bomber', interceptBomber, lat, false, false, slot, fwd, idx, lat);
      });

      // Enemy escorts (3 / 5 / 7, default 5).
      if (escortCount === 5) {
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
          this.spawnMissionUnit('enemy', 'fighter', this.enemySpec, 300, false, false, 1, 320);
        }
      } else {
        const wingPool: readonly AircraftSpec[] = ww2Match
          ? [bf109E, a6m2Zero]
          : [fokkerDVII, albatrosDV, fokkerDr1, junkersDI];
        const closeCount = Math.max(2, Math.round(escortCount * 0.6));
        const half = (escortCount - 1) / 2;
        for (let i = 0; i < escortCount; i++) {
          const isLead = i === 0 || (escortCount >= 5 && i === escortCount - 1);
          const spec = isLead ? this.enemySpec : wingPool[(i - 1) % wingPool.length];
          const isClose = i < closeCount;
          const lat = (i - half) * (escortCount >= 7 ? 155 : 210);
          const fwd = isClose ? (i % 2 === 0 ? 80 : -40) : 320;
          const slot: -1 | 1 = i % 2 === 0 ? -1 : 1;
          this.spawnMissionUnit('enemy', 'fighter', spec, lat, false, isClose, slot, fwd, isClose ? i : 0);
        }
      }
    } else if (this.mission?.kind === 'frontline' && this.mission.frontline) {
      const size = this.battleSize;
      const opts = this.mission.frontlineOptions;
      const side = opts?.side ?? 'allies';
      const era = opts?.era ?? 'all-ww1';
      const enemyCounts = frontlineRoleCounts(size, opts?.enemyComposition ?? 'balanced');
      this.maxTickets = size.tickets;
      this.alliedTickets = size.tickets;
      this.enemyTickets = size.tickets;
      const columnScale = size.id === 'large' ? 1.5 : 1;
      this.groundTargets.spawnFrontline(this.mission.frontline, FRONTLINE_BASE_HP, columnScale);
      this.prevBaseHp = {
        player: this.groundTargets.totalBaseHp('player'),
        enemy: this.groundTargets.totalBaseHp('enemy'),
      };

      const playerRole = frontlineSlotRole(this.player.spec);
      const alliedFighters = Math.max(0, size.fighters - (playerRole === 'fighter' ? 1 : 0));
      const alliedAttackers = Math.max(0, size.attackers - (playerRole === 'attacker' ? 1 : 0));
      const alliedBombers = Math.max(0, size.bombers - (playerRole === 'bomber' ? 1 : 0));

      const alliedFightersPool = filterByFrontlineEra(WW1_ALLIED_FIGHTERS, era);
      const alliedAttackersPool = filterByFrontlineEra(WW1_ALLIED_ATTACKERS, era);
      const alliedBombersPool = filterByFrontlineEra(WW1_ALLIED_BOMBERS, era);
      const centralFightersPool = filterByFrontlineEra(WW1_ENEMY_FIGHTERS, era);
      const centralAttackersPool = filterByFrontlineEra(WW1_ENEMY_ATTACKERS, era);
      const centralBombersPool = filterByFrontlineEra(WW1_ENEMY_BOMBERS, era);

      const playerFightersPool = side === 'central' ? centralFightersPool : alliedFightersPool;
      const playerAttackersPool = side === 'central' ? centralAttackersPool : alliedAttackersPool;
      const playerBombersPool = side === 'central' ? centralBombersPool : alliedBombersPool;
      const enemyFightersPool = side === 'central' ? alliedFightersPool : centralFightersPool;
      const enemyAttackersPool = side === 'central' ? alliedAttackersPool : centralAttackersPool;
      const enemyBombersPool = side === 'central' ? alliedBombersPool : centralBombersPool;

      // Optional custom enemy Flight Lead overrides slot 0 of its matching role (or fighter slot 0 if that role has 0).
      const leadSpec = opts?.flightLeadId ? findAircraft(opts.flightLeadId) : undefined;
      let leadRole: AiRole | null = null;
      if (leadSpec) {
        const desired = frontlineSlotRole(leadSpec);
        if (desired === 'bomber' && enemyCounts.bombers > 0) leadRole = 'bomber';
        else if (desired === 'attacker' && enemyCounts.attackers > 0) leadRole = 'attacker';
        else if (enemyCounts.fighters > 0) leadRole = 'fighter';
        else if (enemyCounts.attackers > 0) leadRole = 'attacker';
        else if (enemyCounts.bombers > 0) leadRole = 'bomber';
      }

      const spawnSide = (
        team: Team,
        fighterCount: number,
        attackerCount: number,
        bomberCount: number,
        fighterPool: readonly AircraftSpec[],
        attackerPool: readonly AircraftSpec[],
        bomberPool: readonly AircraftSpec[],
        bomberAgl: number,
        overrideRole: AiRole | null,
        overrideSpec: AircraftSpec | undefined,
      ) => {
        // Heavy bombers on opposing right-hand flanking corridors with altitude separation.
        for (let i = 0; i < bomberCount; i++) {
          const spec =
            i === 0 && overrideRole === 'bomber' && overrideSpec
              ? overrideSpec
              : bomberPool[i % bomberPool.length];
          const spread = (i - (bomberCount - 1) / 2) * 145;
          const fwdOff = -Math.abs(i - (bomberCount - 1) / 2) * 90;
          this.spawnMissionUnit(
            team,
            'bomber',
            spec,
            FRONTLINE_BOMBER_FLANK * 0.45 + spread,
            false,
            false,
            i % 2 === 0 ? -1 : 1,
            fwdOff,
            i,
            spread,
            false,
            0,
            FRONTLINE_BOMBER_FLANK,
            bomberAgl,
          );
        }
        // Two-seater ground attackers flying lower over the central sector.
        for (let i = 0; i < attackerCount; i++) {
          const spec =
            i === 0 && overrideRole === 'attacker' && overrideSpec
              ? overrideSpec
              : attackerPool[i % attackerPool.length];
          const spread = (i - (attackerCount - 1) / 2) * 230;
          this.spawnMissionUnit(
            team,
            'attacker',
            spec,
            spread,
            false,
            false,
            i % 2 === 0 ? -1 : 1,
            180 + (i % 2) * 80,
            i,
            0,
            false,
            0,
            0,
            260,
          );
        }
        // Fighters split across escorts (~25%), bomber hunters (~35%), and sweepers (~40%).
        const escortCount = Math.max(1, Math.round(fighterCount * 0.25));
        const hunterCount = Math.max(1, Math.round(fighterCount * 0.35));
        for (let i = 0; i < fighterCount; i++) {
          const spec =
            i === 0 && overrideRole === 'fighter' && overrideSpec
              ? overrideSpec
              : fighterPool[i % fighterPool.length];
          const spread = (i - (fighterCount - 1) / 2) * 170;
          const isEscort = i < escortCount;
          const isHunter = !isEscort && i < escortCount + hunterCount;
          const slot: -1 | 1 = i % 2 === 0 ? -1 : 1;
          const fwdOff = isEscort ? 80 : isHunter ? 260 : 360 + (i % 2) * 80;
          this.spawnMissionUnit(
            team,
            'fighter',
            spec,
            spread,
            false,
            isEscort,
            slot,
            fwdOff,
            i,
            0,
            isHunter,
            isHunter ? i - escortCount : 0,
            0,
            isHunter ? 640 : isEscort ? 530 : 580 + (i % 3) * 55,
          );
        }
      };

      spawnSide(
        'player',
        alliedFighters,
        alliedAttackers,
        alliedBombers,
        playerFightersPool,
        playerAttackersPool,
        playerBombersPool,
        FRONTLINE_ALLIED_BOMBER_AGL,
        null,
        undefined,
      );
      spawnSide(
        'enemy',
        enemyCounts.fighters,
        enemyCounts.attackers,
        enemyCounts.bombers,
        enemyFightersPool,
        enemyAttackersPool,
        enemyBombersPool,
        FRONTLINE_ENEMY_BOMBER_AGL,
        leadRole,
        leadSpec,
      );
    } else if (this.balloonSites.length > 0) {
      const balloonOpts = this.balloonOptions ?? this.mission?.balloonOptions;
      const aa = findAaIntensity(balloonOpts?.aaIntensity);
      this.groundTargets.spawnBalloonSites(this.balloonSites, aa.aaPerSite, aa.fireScale);
      const escortCount = balloonOpts?.escortCount ?? this.enemyCount;
      for (let i = 0; i < escortCount; i++) this.spawnEnemy(i === 0 ? 0.15 : (Math.random() - 0.5) * 2);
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
    role: AiRole,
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
    flankOffset = 0,
    cruiseAglOverride?: number,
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
    const forwardLead =
      reinforcement ? 80 : (role === 'bomber' ? 350 : role === 'attacker' ? 500 : 650) + forwardOffset;
    const lat = reinforcement ? Math.max(-220, Math.min(220, lateralOffset)) : lateralOffset;
    const x = homePos.x + fx * forwardLead + rx * lat;
    const z = homePos.z + fz * forwardLead + rz * lat;

    const bomberAgl =
      cruiseAglOverride ?? (m.kind === 'raid-escort' ? RAID_BOMBER_AGL : INTERCEPT_BOMBER_AGL);
    const gy = this.ground.heightAt(x, z);
    const agl = reinforcement
      ? role === 'bomber'
        ? 220
        : role === 'attacker'
          ? 120
          : 55
      : role === 'bomber'
        ? bomberAgl
        : (cruiseAglOverride ?? (role === 'attacker' ? 260 : 540));
    const y = gy + agl;
    const speed = reinforcement ? spec.cruiseSpeed * 0.78 : spec.cruiseSpeed;

    const c = new Combatant(spec, team);
    if (team === 'enemy' && this.isFriendlyModel(spec.modelId)) {
      applyLivery(c.aircraft.model.root, ENEMY_LIVERIES[spec.modelId] ?? {});
    }
    c.fm.ground = this.ground;

    const skill = team === 'enemy' ? this.difficulty.enemySkill : this.difficulty.allySkill;
    let bomberTargetPos = targetPos;
    if (role === 'bomber' && this.isFrontline) {
      const oppTeam: Team = team === 'player' ? 'enemy' : 'player';
      const oppBases = this.groundTargets.livingBasesFor(oppTeam);
      if (oppBases.length > 0) {
        bomberTargetPos = oppBases[escortIndex % oppBases.length].position.clone();
      }
    }
    const bomberPilot =
      role === 'bomber'
        ? new BomberPilot(c, homePos, bomberTargetPos, {
            flankOffset,
            formationLateral,
            cruiseAgl: bomberAgl,
          })
        : undefined;
    const attackerPilot = role === 'attacker' ? new AttackerPilot(c, skill) : undefined;

    c.fm.reset(_p.set(x, y, z), heading, speed, reinforcement ? 1 : 0.92);
    if (bomberPilot) c.fm.forward(bomberPilot.aim);
    else if (attackerPilot) c.fm.forward(attackerPilot.aim);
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
      flankOffset,
      cruiseAgl: cruiseAglOverride,
      fighterPilot: role === 'fighter' ? new EnemyPilot(c, skill) : undefined,
      attackerPilot,
      bomberPilot,
      counted: false,
      ticketCounted: false,
      exploded: false,
      wreckTimer: 0,
    };
    if (team === 'enemy') this.enemies.push(unit);
    else this.allies.push(unit);
    this.refreshList();
    return c;
  }

  /** Soft penalty multiplier when multiple teammates already target the same aircraft (prevents dogpiles at 20v20). */
  private dogpilePenalty(unit: AiUnit, candidate: Combatant): number {
    if (!this.isFrontline) return 1;
    const teammates = unit.combatant.team === 'player' ? this.allies : this.enemies;
    let count = 0;
    for (const mate of teammates) {
      if (mate !== unit && !mate.exploded && mate.currentTarget === candidate) count++;
    }
    return 1 + count * 0.45;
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
      if (attacker) {
        unit.currentTarget = attacker;
        return attacker;
      }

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
          const score = d * (i === assignedIdx ? 0.65 : 1.0) * this.dogpilePenalty(unit, b);
          if (score < bestScore) {
            bestScore = score;
            bestBomber = b;
          }
        }
        unit.currentTarget = bestBomber;
        return bestBomber;
      }
    }

    // Fighter sweepers (or hunters once all hostile bombers are down): prefer hostile fighters.
    let best: Combatant | null = null;
    let bestScore = Infinity;
    for (const c of this.all) {
      if (c.team === self.team || !c.alive) continue;
      const d = c.fm.position.distanceTo(self.fm.position);
      const roleBias = c.spec.planeType === 'Bomber' ? 1.8 : 1.0;
      const score = d * roleBias * this.dogpilePenalty(unit, c);
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    unit.currentTarget = best;
    return best;
  }

  /** Nearest living hostile fighter within `maxRange` (used by Frontline ground attackers for self-defense). */
  private nearestHostileFighter(self: Combatant, maxRange: number): Combatant | null {
    let best: Combatant | null = null;
    let bestDist = maxRange;
    for (const c of this.all) {
      if (c.team === self.team || !c.alive || c.spec.planeType === 'Bomber') continue;
      const d = c.fm.position.distanceTo(self.fm.position);
      if (d < bestDist) {
        bestDist = d;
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
            if (this.isFrontline) {
              const oppTeam: Team = u.combatant.team === 'player' ? 'enemy' : 'player';
              const living = this.groundTargets.livingBasesFor(oppTeam);
              if (living.length > 0) {
                const cur = u.bomberPilot.currentTarget;
                const stillAlive = living.some((b) => b.position.distanceToSquared(cur) < 100);
                if (!stillAlive) {
                  let best = living[0];
                  let bestD = best.position.distanceToSquared(u.combatant.fm.position);
                  for (let k = 1; k < living.length; k++) {
                    const d = living[k].position.distanceToSquared(u.combatant.fm.position);
                    if (d < bestD) {
                      best = living[k];
                      bestD = d;
                    }
                  }
                  u.bomberPilot.setTarget(best.position);
                }
              }
            }
            u.bomberPilot.update(dt, this.ground, this.bombs);
          } else if (u.attackerPilot) {
            const threat = this.nearestHostileFighter(u.combatant, 460);
            u.attackerPilot.update(dt, this.groundTargets, threat, this.ground, this.bombs);
          } else if (u.fighterPilot) {
            if (u.escort && this.mission) {
              const protectee = this.pickEscortProtectee(u.combatant.team, u.escortIndex ?? 0);
              const threat = protectee ? this.pickThreatNear(protectee) : null;
              if (threat) {
                u.currentTarget = threat;
                u.fighterPilot.update(dt, threat, this.ground);
              } else if (protectee) {
                u.currentTarget = null;
                u.fighterPilot.escort(dt, protectee, this.ground, u.escortSlot ?? 1);
              } else {
                u.fighterPilot.update(dt, this.pickTargetFor(u), this.ground);
              }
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

    const hasGroundTargets =
      this.groundTargets.balloonsTotal > 0 ||
      this.groundTargets.aaTotal > 0 ||
      this.groundTargets.bases.length > 0 ||
      this.groundTargets.artillery.length > 0 ||
      this.groundTargets.depots.length > 0 ||
      this.groundTargets.units.length > 0;

    // Test ground targets before terrain culling so steep diving rounds register on impact instead of disappearing into the dirt.
    const hits = this.bullets.step(
      dt,
      this.all,
      this.ground,
      (p) => {
        if (Math.random() < 0.3) this.effects.emit('dust', p);
      },
      hasGroundTargets
        ? (b) => {
            const gHit = this.groundTargets.testBullet(b.previous, b.position, b.damage, this.effects, b.owner.team, b.ammoBelt);
            if (!gHit) return false;
            if (b.owner === player && !gHit.ricochet) this.events.onPlayerHit?.();
            if (gHit.destroyed) {
              const byPlayer = b.owner === player;
              if (gHit.kind === 'balloon') {
                if (this.isFrontline && gHit.team) this.bleedTickets(gHit.team, FRONTLINE_TICKET_VALUES.balloon);
                if (!this.isFrontline || gHit.team === 'enemy') {
                  this.groundTargetsDestroyed++;
                  this.events.onBalloonDestroyed?.(byPlayer);
                }
              } else if (gHit.kind === 'aa' && gHit.team) {
                if (this.isFrontline) this.bleedTickets(gHit.team, FRONTLINE_TICKET_VALUES.aa);
                if (gHit.team === 'enemy') {
                  this.groundTargetsDestroyed++;
                  this.events.onAADestroyed?.(byPlayer);
                }
              } else if (gHit.kind === 'artillery' && gHit.team) {
                this.bleedTickets(gHit.team, FRONTLINE_TICKET_VALUES.artillery);
                if (gHit.team === 'enemy') this.groundTargetsDestroyed++;
                this.events.onFrontlineTargetDestroyed?.('artillery', gHit.team, undefined, byPlayer);
              } else if (gHit.kind === 'depot' && gHit.team) {
                this.bleedTickets(gHit.team, FRONTLINE_TICKET_VALUES.depot);
                if (gHit.team === 'enemy') this.groundTargetsDestroyed++;
                this.events.onFrontlineTargetDestroyed?.('depot', gHit.team, undefined, byPlayer);
              } else if (gHit.kind === 'unit' && gHit.team && gHit.unitKind) {
                this.bleedTickets(gHit.team, unitTicketValue(gHit.unitKind));
                if (gHit.team === 'enemy') this.groundTargetsDestroyed++;
                this.events.onFrontlineTargetDestroyed?.('unit', gHit.team, gHit.unitKind, byPlayer);
              } else if (gHit.kind === 'base' && gHit.team) {
                if (this.isFrontline) this.bleedTickets(gHit.team, FRONTLINE_TICKET_VALUES.baseDestroyed);
                this.events.onBaseDestroyed?.(gHit.team);
              }
            }
            return true;
          }
        : undefined,
    );
    for (const h of hits) {
      const target = h.target;
      const wasAlive = !target.damage.destroyed;
      const beforeHealth = target.damage.zone(h.zone);
      const partIdx = h.zone === 'gunner' ? (h.gunnerIndex ?? -1) : (h.engineIndex ?? 0);
      const belt = AMMO_BELTS[h.bullet.ammoBelt];
      const beltScale = h.zone === 'engine' || h.zone === 'fuel' ? belt.armorDamageScale : belt.airDamageScale;
      const scaledDmg = (target === player ? h.damage * this.difficulty.playerDamageScale : h.damage) * beltScale;
      const allowJamsAndFires = target === player ? this.difficulty.realism.jamsAndFires : true;
      target.damage.hit(h.zone, scaledDmg, target.fm, Math.random, target.guns, partIdx, allowJamsAndFires, belt.fireRiskScale);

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
      if (h.bullet.owner === player && target !== player) {
        this.events.onPlayerHit?.(target);
        const enemyUnit = this.enemies.find((x) => x.combatant === target);
        if (enemyUnit) enemyUnit.lastDamagedByPlayer = true;
      }
      if (target === player) this.events.onPlayerDamaged?.();
      if (wasAlive && target.damage.destroyed) this.countKill(target, h.bullet.owner === player);
    }
    for (const e of this.enemies) {
      if (e.combatant.damage.destroyed || e.combatant.fm.crashReason) {
        this.countKill(e.combatant, !!e.lastDamagedByPlayer); // fires, flak & ground crashes credit player if player damaged them
      }
    }
    if (this.isFrontline) {
      for (const a of this.allies) {
        if (a.combatant.damage.destroyed || a.combatant.fm.crashReason) this.chargeAircraftLoss(a);
      }
    }

    // Step falling bombs & apply splash damage on ground impact.
    if (this.bombs.bombs.length > 0) {
      const impacts = this.bombs.step(dt, this.ground, this.groundTargets, this.effects);
      for (const imp of impacts) {
        const byPlayer = imp.owner === player;
        if (byPlayer && imp.hits > 0) {
          this.events.onPlayerHit?.();
          const hasDestroyBanner =
            imp.aaDestroyed > 0 ||
            imp.balloonsDestroyed > 0 ||
            imp.artilleryDestroyed.length > 0 ||
            imp.depotsDestroyed.length > 0 ||
            imp.basesDestroyed.length > 0 ||
            imp.unitsDestroyed.some((u) => u.kind === 'tank');
          if (!hasDestroyBanner) {
            this.events.onPlayerBombHit?.({
              hits: imp.hits,
              maxDamage: imp.maxDamageDealt,
              tankHitDamage: imp.tankHitDamage,
              tankCrippled: imp.tankCrippled,
            });
          }
        }
        for (let k = 0; k < imp.aaDestroyed; k++) {
          if (this.isFrontline) {
            const victimTeam: Team = imp.owner.team === 'player' ? 'enemy' : 'player';
            this.bleedTickets(victimTeam, FRONTLINE_TICKET_VALUES.aa);
            if (victimTeam === 'enemy') {
              this.groundTargetsDestroyed++;
              this.events.onAADestroyed?.(byPlayer);
            }
          } else {
            this.events.onAADestroyed?.(byPlayer);
          }
        }
        for (let k = 0; k < imp.balloonsDestroyed; k++) {
          if (this.isFrontline) {
            const victimTeam: Team = imp.owner.team === 'player' ? 'enemy' : 'player';
            this.bleedTickets(victimTeam, FRONTLINE_TICKET_VALUES.balloon);
            if (victimTeam === 'enemy') {
              this.groundTargetsDestroyed++;
              this.events.onBalloonDestroyed?.(byPlayer);
            }
          } else {
            this.events.onBalloonDestroyed?.(byPlayer);
          }
        }
        for (const team of imp.artilleryDestroyed) {
          this.bleedTickets(team, FRONTLINE_TICKET_VALUES.artillery);
          if (team === 'enemy') this.groundTargetsDestroyed++;
          this.events.onFrontlineTargetDestroyed?.('artillery', team, undefined, byPlayer);
        }
        for (const team of imp.depotsDestroyed) {
          this.bleedTickets(team, FRONTLINE_TICKET_VALUES.depot);
          if (team === 'enemy') this.groundTargetsDestroyed++;
          this.events.onFrontlineTargetDestroyed?.('depot', team, undefined, byPlayer);
        }
        for (const u of imp.unitsDestroyed) {
          this.bleedTickets(u.team, unitTicketValue(u.kind));
          if (u.team === 'enemy') this.groundTargetsDestroyed++;
          this.events.onFrontlineTargetDestroyed?.('unit', u.team, u.kind, byPlayer);
        }
        for (const team of imp.basesDestroyed) {
          if (this.isFrontline) this.bleedTickets(team, FRONTLINE_TICKET_VALUES.baseDestroyed);
          this.events.onBaseDestroyed?.(team);
        }
      }
    }

    // Step AA flak, ambient artillery, ground columns, and wave respawns.
    if (hasGroundTargets) {
      const stepResult = this.groundTargets.step(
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
        player.fm.position,
      );
      if (this.isFrontline) {
        for (const loss of stepResult.groundLosses) {
          // Automatic ground-vs-ground attrition drains gently (25% ticket weight for units, 50% for artillery/depots)
          // so air combat, player strikes, and base bombing decide 15-20+ min matches.
          if (loss.kind === 'artillery') this.bleedTickets(loss.team, FRONTLINE_TICKET_VALUES.artillery * 0.5);
          else if (loss.kind === 'depot') this.bleedTickets(loss.team, FRONTLINE_TICKET_VALUES.depot * 0.5);
          else if (loss.kind === 'unit' && loss.unitKind) {
            this.bleedTickets(loss.team, unitTicketValue(loss.unitKind) * 0.25);
          }
          if (loss.team === 'enemy') this.groundTargetsDestroyed++;
          this.events.onFrontlineTargetDestroyed?.(loss.kind, loss.team, loss.unitKind, false);
        }
      }
    }

    if (this.isFrontline) {
      // Progressive ticket bleed proportional to combined rear base HP lost (covers bullets, bombs, and tank shelling).
      for (const team of ['player', 'enemy'] as const) {
        const totalMax = this.groundTargets.totalBaseMaxHp(team);
        if (totalMax <= 0) continue;
        const totalHp = this.groundTargets.totalBaseHp(team);
        const delta = this.prevBaseHp[team] - totalHp;
        if (delta > 0) {
          this.prevBaseHp[team] = totalHp;
          this.bleedTickets(team, (delta / Math.max(1, totalMax)) * FRONTLINE_TICKET_VALUES.baseHpPool);
        }
      }
      // Gentle ground-control bleed when a side loses all rear bases or >= 70% of static frontline targets.
      const aBasesLeft = this.groundTargets.basesFor('player').length === 0 || this.groundTargets.livingBasesFor('player').length > 0;
      const eBasesLeft = this.groundTargets.basesFor('enemy').length === 0 || this.groundTargets.livingBasesFor('enemy').length > 0;
      this.alliedGroundBleed = !aBasesLeft || this.groundTargets.frontlineLossRatio('player') >= 0.7;
      this.enemyGroundBleed = !eBasesLeft || this.groundTargets.frontlineLossRatio('enemy') >= 0.7;
      if (this.alliedGroundBleed) this.bleedTickets('player', FRONTLINE_TICKET_VALUES.controlBleedPerSec * dt);
      if (this.enemyGroundBleed) this.bleedTickets('enemy', FRONTLINE_TICKET_VALUES.controlBleedPerSec * dt);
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
            const respawnDelay = this.isFrontline
              ? u.role === 'bomber'
                ? FRONTLINE_BOMBER_RESPAWN_TIME
                : FRONTLINE_FIGHTER_RESPAWN_TIME
              : this.mission
                ? MISSION_FIGHTER_RESPAWN_TIME
                : WRECK_TIME;
            if (u.wreckTimer > respawnDelay) {
              this.scene.remove(u.combatant.aircraft.model.root);
              list.splice(list.indexOf(u), 1);
              if (this.isFrontline) {
                const side = u.combatant.team;
                const sideTickets = side === 'player' ? this.alliedTickets : this.enemyTickets;
                const homeBase = this.groundTargets.baseFor(side);
                const baseIntact = !homeBase || !homeBase.destroyed;
                const canRespawn = sideTickets > 0 && (u.role !== 'bomber' || baseIntact);
                if (canRespawn) {
                  this.spawnMissionUnit(
                    side,
                    u.role,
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
                    u.flankOffset ?? 0,
                    u.cruiseAgl,
                  );
                }
              } else if (this.mission) {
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

  private chargeAircraftLoss(u: AiUnit): void {
    if (!this.isFrontline || u.ticketCounted) return;
    u.ticketCounted = true;
    const base =
      u.role === 'bomber'
        ? FRONTLINE_TICKET_VALUES.bomber
        : u.role === 'attacker'
          ? FRONTLINE_TICKET_VALUES.attacker
          : FRONTLINE_TICKET_VALUES.fighter;
    this.bleedTickets(u.combatant.team, Math.round(base * this.battleSize.killBleedScale));
  }

  private countKill(c: Combatant, byPlayer = false): void {
    const e = this.enemies.find((x) => x.combatant === c);
    if (!e || e.counted) return;
    e.counted = true;
    const creditPlayer = byPlayer || !!e.lastDamagedByPlayer;
    if (creditPlayer || !this.isFrontline) this.kills++;
    this.chargeAircraftLoss(e);
    this.events.onKill?.(creditPlayer);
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
