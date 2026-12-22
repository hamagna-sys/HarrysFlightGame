import { ACESFilmicToneMapping, PCFSoftShadowMap, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three';
import { fieldPoint } from '../world/Airfield';
import { bindControlSettings } from '../ui/controlSettings';
import { loadUnitSystem, saveUnitSystem, UNIT_SETS, type UnitSystem } from '../ui/units';
import { Aircraft } from '../aircraft/Aircraft';
import { applyLivery, ENEMY_LIVERIES } from '../aircraft/livery';
import { resolveLoadout, type LoadoutSelection } from '../aircraft/loadouts';
import { DEFAULT_AIRCRAFT, DEFAULT_ENEMY, findAircraft } from '../aircraft/specs';
import type { AircraftSpec } from '../aircraft/types';
import { CameraRig } from '../camera/CameraRig';
import { Instructor } from '../flight/Instructor';
import { HUD, type ScreenPoint } from '../ui/HUD';
import { Minimap } from '../ui/Minimap';
import { type MapDef, MAPS } from '../world/maps';
import { DEFAULT_DIFFICULTY, type DifficultySettings } from '../world/difficulty';
import {
  type BattleSizeConfig,
  DEFAULT_BATTLE_SIZE,
  findBattleSize,
  formatTime,
  type GameModeDef,
  type LivesMode,
  loadBestTime,
  type MissionConfigBundle,
  MODES,
  saveBestTime,
  type StartMode,
} from '../world/modes';
import { World } from '../world/World';
import { Battle } from '../combat/Battle';
import { predictBombImpact } from '../combat/Bombs';
import { Combatant } from '../combat/Combatant';
import { leadDirection } from '../combat/aiming';
import type { CombatHud, TargetMarker } from '../ui/HUD';
import { Input } from './Input';
import { ThrottleLever } from './ThrottleLever';

const PHYSICS_DT = 1 / 120;
/** Throttle change per second while Shift / Ctrl is held. */
const THROTTLE_RATE = 1.0;
/** Throttle for an air start: about what holds 100 mph level in the Camel. */
const AIR_START_THROTTLE = 0.75;

const _aim = new Vector3();
const _tmp = new Vector3();
const _level = new Quaternion();
const _yAxis = new Vector3(0, 1, 0);
const _lead = new Vector3();
const _bombImpact = new Vector3();
const _gunnerAim = new Vector3();
/** Show the aim-ahead marker inside this range (m). */
const LEAD_RANGE = 800;

export interface GameOptions {
  /** Run the simulation without pointer lock (for automated testing / demos). */
  autoplay?: boolean;
  /** The map to fly on (defaults to the first one). */
  map?: MapDef;
  /** Game mode (Free Flight, Quick Dogfight, Balloon Busting, Raid/Escort, Intercept/Defend, Frontline). */
  mode?: GameModeDef;
  /** Spawn on the runway or in the air. */
  startMode?: StartMode;
  /** Whether the player can respawn mid-mission or has a single life per sortie. */
  livesMode?: LivesMode;
  /** Frontline battle size preset (8v8 / 12v12 / 20v20). */
  battleSize?: BattleSizeConfig;
  /** Difficulty preset and realism toggles (defaults to Veteran). */
  difficulty?: DifficultySettings;
  /** Per-mode mission configuration bundle (side, composition, era, balloon/raid/intercept counts, etc.). */
  missionConfig?: MissionConfigBundle;
  /** Number of active enemy fighters (for modes with enemies). */
  enemyCount?: number;
  /** The plane you fly, and the one you fight. */
  aircraft?: AircraftSpec;
  enemy?: AircraftSpec;
}

export class Game {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly input: Input;
  private readonly world: World;
  private readonly mode: GameModeDef;
  private readonly startMode: StartMode;
  private readonly livesMode: LivesMode;
  private readonly battleSize: BattleSizeConfig;
  private readonly isCentralFrontline: boolean;
  private difficulty: DifficultySettings;
  private readonly player: Aircraft;
  private readonly fighter: Combatant;
  private readonly battle: Battle;
  private hitMarker = 0;
  private hurt = 0;
  private message: { text: string; time: number } | null = null;
  private missionComplete: { title: string; detail: string } | null = null;
  private sortieTime = 0;
  private rearmCooldown = 0;
  /** What the instructor actually gets when the pilot is wounded: a lagging, shaky aim. */
  private readonly heldAim = new Vector3(0, 0, -1);
  private woundClock = 0;
  private readonly rig: CameraRig;
  private readonly instructor = new Instructor();
  private readonly hud: HUD;
  private readonly minimap: Minimap;

  private readonly throttle: ThrottleLever;
  private airbrakeOn = false;
  /** Active player-controlled gunner seat index (-1 = pilot). */
  private gunnerSeat = -1;
  private units: UnitSystem = 'imperial';
  private crashed = false;
  private accumulator = 0;
  private lastTime = 0;
  private overrides: string[] = [];
  private hasLaunched = false;
  private wasRunning = false;
  private paused = false;
  private lastPausedAt = 0;
  private overlayMode: 'hangar' | 'pause' = 'hangar';
  private showcaseRole: 'player' | 'enemy' = 'player';
  private showcaseYaw = 0;
  private showcasePitch = 0.04;
  private showcaseZoom = 1;
  private showcaseDragging = false;
  private showcaseLastX = 0;
  private showcaseLastY = 0;
  private readonly planeSize: number;
  private readonly enemyPreview: Aircraft | null;
  private readonly enemyPreviewSize: number;
  private readonly flyBtn: HTMLButtonElement | null;
  private readonly pauseContext: HTMLElement | null;

  constructor(
    container: HTMLElement,
    private readonly hudRoot: HTMLElement,
    private readonly overlay: HTMLElement,
    private readonly options: GameOptions = {},
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.camera = new PerspectiveCamera(70, 1, 0.1, 60000);
    this.input = new Input(this.renderer.domElement);

    this.flyBtn = overlay.querySelector<HTMLButtonElement>('.fly-btn');
    this.pauseContext = overlay.querySelector<HTMLElement>('.pause-context');
    this.wireOverlay();

    const map = options.map ?? MAPS[0];
    this.mode = options.mode ?? (map.enemies > 0 ? MODES[1] : MODES[0]);
    this.startMode = map.airfields.length === 0 ? 'air' : (options.startMode ?? this.mode.defaultStart);
    this.livesMode = this.mode.configurableLives ? (options.livesMode ?? 'respawn') : 'respawn';
    this.battleSize = options.battleSize ?? findBattleSize(DEFAULT_BATTLE_SIZE)!;
    this.difficulty = options.difficulty ?? DEFAULT_DIFFICULTY;
    const isFrontline = this.mode.missionKind === 'frontline';
    const mc = options.missionConfig;
    this.isCentralFrontline = isFrontline && mc?.frontline.side === 'central';
    const baseEnemyCount = options.enemyCount ?? (this.mode.hasEnemies ? this.mode.defaultEnemies : 0);
    const enemyCount = this.mode.balloons > 0 && mc?.balloon ? mc.balloon.escortCount : baseEnemyCount;

    this.world = new World(this.scene, map, {
      includeGermanBalloons: this.mode.balloons === 0 && !isFrontline,
      playerSide: isFrontline ? mc?.frontline.side : undefined,
    });
    const spec: AircraftSpec = { ...(options.aircraft ?? DEFAULT_AIRCRAFT) };
    const enemySpec = options.enemy ?? DEFAULT_ENEMY;
    this.player = new Aircraft(spec);
    this.player.fm.ground = this.world;
    this.player.fm.allowFailuresAndSpins = this.difficulty.realism.failuresAndSpins;
    this.throttle = new ThrottleLever(!!spec.wep, THROTTLE_RATE);
    this.scene.add(this.player.model.root);
    this.fighter = new Combatant(spec, 'player', this.player);
    const balloonSites = this.mode.balloons > 0 ? this.world.balloonSites(mc?.balloon.balloonCount) : [];
    const mission = this.mode.missionKind
      ? isFrontline
        ? (() => {
            const frontline = this.world.frontlineLayout();
            return {
              kind: 'frontline' as const,
              friendly: frontline.friendlyBase,
              enemy: frontline.enemyBase,
              frontline,
              battleSize: this.battleSize,
              frontlineOptions: mc?.frontline,
            };
          })()
        : this.mode.missionKind === 'raid-escort'
          ? { kind: 'raid-escort' as const, ...this.world.baseSites(), raidOptions: mc?.raid }
          : { kind: 'intercept-defend' as const, ...this.world.baseSites(), interceptOptions: mc?.intercept }
      : null;
    this.battle = new Battle(
      this.scene,
      this.world,
      this.fighter,
      enemySpec,
      enemyCount,
      {
        onPlayerHit: () => (this.hitMarker = 1),
        onPlayerBombHit: ({ maxDamage, tankHitDamage, tankCrippled }) => {
          if (tankHitDamage > 0) {
            this.message = {
              text: `${tankCrippled ? 'TANK CRIPPLED' : 'TANK HIT'} · ${tankHitDamage} DMG`,
              time: 1.8,
            };
          } else if (maxDamage >= 10) {
            this.message = { text: `BOMB HIT · ${maxDamage} DMG`, time: 1.4 };
          }
        },
        onPlayerDamaged: () => (this.hurt = Math.min(1, this.hurt + 0.35)),
        onKill: (byPlayer = true) => {
          if (byPlayer) this.message = { text: 'ENEMY SHOT DOWN', time: 3 };
        },
        onBalloonDestroyed: (byPlayer = true) => this.handleBalloonDestroyed(byPlayer),
        onAADestroyed: (byPlayer = true) => {
          if (byPlayer) this.message = { text: 'AA GUN DESTROYED', time: 2.8 };
        },
        onBaseDestroyed: (team) => this.handleBaseDestroyed(team),
        onAlliedBombersLost: () => this.finishMission(false, 'DEFEAT · ALL BOMBERS LOST'),
        onEnemyRaidStopped: () => this.finishMission(true, 'VICTORY · ENEMY RAID STOPPED'),
        onTicketsDepleted: (loser) => this.handleTicketsDepleted(loser),
        onFrontlineTargetDestroyed: (kind, team, unitKind, byPlayer = true) => {
          if (!byPlayer || team !== 'enemy') return;
          if (kind === 'depot') this.message = { text: 'SUPPLY DEPOT DESTROYED', time: 2.8 };
          else if (kind === 'artillery') this.message = { text: 'ARTILLERY DESTROYED', time: 2.6 };
          else if (kind === 'unit' && unitKind === 'tank') this.message = { text: 'TANK DESTROYED', time: 2.4 };
        },
      },
      balloonSites,
      mission,
      this.difficulty,
      mc?.balloon,
    );
    this.rig = new CameraRig(this.camera);
    // Frame the chase camera to the aircraft's size (tuned on an ~11 m wingspan).
    const size = Math.max(this.player.model.size.wingspan, this.player.model.size.length);
    this.planeSize = size;
    const previewSpec = (() => {
      if (!this.mode.hasEnemies) return null;
      if (isFrontline) {
        const leadId = mc?.frontline.flightLeadId;
        return leadId ? (findAircraft(leadId) ?? null) : null;
      }
      if (this.mode.balloons > 0 && mc?.balloon.escortCount === 0) return null;
      return enemySpec;
    })();
    if (previewSpec) {
      const preview = new Aircraft(previewSpec);
      preview.fm.ground = this.world;
      if (previewSpec.modelId === spec.modelId) {
        applyLivery(preview.model.root, ENEMY_LIVERIES[previewSpec.modelId] ?? {});
      }
      preview.model.root.visible = false;
      this.scene.add(preview.model.root);
      this.enemyPreview = preview;
      this.enemyPreviewSize = Math.max(preview.model.size.wingspan, preview.model.size.length);
    } else {
      this.enemyPreview = null;
      this.enemyPreviewSize = size;
    }
    this.rig.chaseDistance = size * 1.35;
    this.rig.chaseHeight = size * 0.29;
    const baseSensitivity = this.rig.sensitivity;
    bindControlSettings(overlay, (c) => {
      this.rig.sensitivity = baseSensitivity * c.sensitivity;
      this.rig.invertY = c.invertY;
    });
    this.hud = new HUD(hudRoot);
    this.minimap = new Minimap(hudRoot, this.world.terrain);
    this.minimap.airfields = this.world.airfields;
    this.minimap.labels = this.world.map.labels ?? [];
    this.minimap.mapName = `${this.world.map.name} · ${this.mode.name}`;
    this.setUnits(loadUnitSystem());

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.respawn();
    this.syncOverlayState();
  }

  private wireOverlay(): void {
    this.overlay.querySelector('.fly-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.paused = false;
      this.hasLaunched = true;
      this.input.requestLock();
    });
    this.overlay.querySelector('.resume-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.paused = false;
      if (!this.options.autoplay) this.input.requestLock();
    });
    this.overlay.querySelector('.pause-restart-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.paused = false;
      this.respawn();
      this.hasLaunched = true;
      if (!this.options.autoplay) this.input.requestLock();
    });
    this.overlay.querySelector('.pause-hangar-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.paused = true;
      this.overlayMode = 'hangar';
      if (this.showcaseRole === 'enemy') this.syncEnemyPreviewPose();
      this.syncOverlayState();
    });
    this.overlay.querySelector('.pause-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget && this.overlayMode === 'pause') {
        this.paused = false;
        if (!this.options.autoplay) this.input.requestLock();
      }
    });
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-unit]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const u = btn.dataset.unit === 'metric' ? 'metric' : 'imperial';
        this.setUnits(u);
      });
    });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code !== 'Escape' || e.repeat) return;
        const modalOpen = Array.from(this.overlay.querySelectorAll<HTMLElement>('.popover-modal')).some(
          (m) => !m.classList.contains('hidden'),
        );
        if (modalOpen) return;
        if (this.running) {
          this.paused = true;
          this.lastPausedAt = performance.now();
          this.overlayMode = 'pause';
          if (document.pointerLockElement) document.exitPointerLock?.();
          this.syncOverlayState();
        } else if (this.overlayMode === 'pause' && performance.now() - this.lastPausedAt > 250) {
          this.paused = false;
          if (!this.options.autoplay) this.input.requestLock();
          this.syncOverlayState();
        }
      },
      true,
    );

    const stage = this.overlay.querySelector<HTMLElement>('.hangar-stage');
    if (stage) {
      stage.addEventListener('pointerdown', (e) => {
        this.showcaseDragging = true;
        this.showcaseLastX = e.clientX;
        this.showcaseLastY = e.clientY;
        stage.dataset.dragging = 'true';
        stage.setPointerCapture?.(e.pointerId);
      });
      stage.addEventListener('pointermove', (e) => {
        if (!this.showcaseDragging) return;
        const dx = e.clientX - this.showcaseLastX;
        const dy = e.clientY - this.showcaseLastY;
        this.showcaseLastX = e.clientX;
        this.showcaseLastY = e.clientY;
        this.showcaseYaw -= dx * 0.007;
        this.showcasePitch = Math.max(-0.32, Math.min(0.62, this.showcasePitch + dy * 0.005));
      });
      const endDrag = () => {
        this.showcaseDragging = false;
        delete stage.dataset.dragging;
      };
      stage.addEventListener('pointerup', endDrag);
      stage.addEventListener('pointercancel', endDrag);
      stage.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          this.showcaseZoom = Math.max(0.7, Math.min(1.55, this.showcaseZoom * (1 + e.deltaY * 0.0008)));
        },
        { passive: false },
      );
    }
  }

  /** Switch which aircraft the live 3D Hangar showcases ('player' or 'enemy'). */
  setShowcaseRole(role: 'player' | 'enemy'): void {
    const next = role === 'enemy' && this.enemyPreview ? 'enemy' : 'player';
    this.showcaseRole = next;
    if (next === 'enemy') this.syncEnemyPreviewPose();
    this.syncShowcaseVisibility();
  }

  /** Apply updated difficulty preset or realism toggles live. */
  setDifficulty(settings: DifficultySettings): void {
    this.difficulty = settings;
    this.player.fm.allowFailuresAndSpins = settings.realism.failuresAndSpins;
    this.battle.setDifficulty(settings);
  }

  /** Apply a player ordnance/ammo belt loadout live without mutating base AIRCRAFT entries. */
  setPlayerLoadout(baseSpec: AircraftSpec, sel: LoadoutSelection): void {
    const next = resolveLoadout(baseSpec, sel);
    Object.assign(this.player.spec, next);
    this.player.spec.bombs = next.bombs;
    this.player.spec.ammoBelt = next.ammoBelt;
    this.fighter.bombsRemaining = next.bombs?.count ?? 0;
    this.fighter.bombCooldown = 0;
    this.player.fm.droppedMass = 0;
  }

  private showingEnemyInHangar(): boolean {
    return !this.running && this.overlayMode === 'hangar' && this.showcaseRole === 'enemy' && this.enemyPreview !== null;
  }

  private syncEnemyPreviewPose(): void {
    const preview = this.enemyPreview;
    if (!preview) return;
    const { fm } = this.player;
    if (fm.onGround && preview.spec.gear) {
      preview.fm.placeOnGround(fm.position.x, fm.position.z, fm.heading());
    } else {
      preview.fm.reset(fm.position, fm.heading(), preview.spec.cruiseSpeed, AIR_START_THROTTLE);
      preview.fm.orientation.copy(fm.orientation);
    }
    preview.savePrevious();
    preview.syncVisual(0, 1);
  }

  private syncShowcaseVisibility(): void {
    const showEnemy = this.showingEnemyInHangar();
    this.player.model.root.visible = !showEnemy && !this.crashed;
    if (this.enemyPreview) this.enemyPreview.model.root.visible = showEnemy;
  }

  private syncOverlayState(): void {
    const running = this.running;
    this.overlay.classList.toggle('hidden', running);
    this.overlay.dataset.view = this.overlayMode;
    this.hudRoot.classList.toggle('hud-hidden', !running && this.overlayMode === 'hangar');
    this.syncShowcaseVisibility();
    if (this.flyBtn) {
      this.flyBtn.textContent = this.hasLaunched
        ? 'Resume Flight'
        : this.startMode === 'runway' && this.player.spec.gear
        ? 'Take Off'
        : 'Fly Sortie';
    }
    if (this.pauseContext) {
      this.pauseContext.textContent = `${this.player.spec.name} · ${this.world.map.name} · ${this.mode.name}`;
    }
  }

  private finishMission(won: boolean, title: string): void {
    if (this.missionComplete) return;
    const isBest = won && saveBestTime(this.world.map.id, this.mode.id, this.sortieTime);
    const best = won ? loadBestTime(this.world.map.id, this.mode.id) : null;
    const bestTag = isBest ? 'NEW BEST!' : best ? `Best ${formatTime(best)}` : '';
    const parts = [
      `Time ${formatTime(this.sortieTime)}`,
      `Air kills ${this.battle.kills}`,
      ...(bestTag ? [bestTag] : []),
    ];
    this.missionComplete = {
      title,
      detail: parts.join('  ·  '),
    };
    this.message = null;
  }

  private handleTicketsDepleted(loser: 'player' | 'enemy'): void {
    const won = loser === 'enemy';
    if (this.missionComplete) return;
    const isBest = won && saveBestTime(this.world.map.id, this.mode.id, this.sortieTime);
    const best = won ? loadBestTime(this.world.map.id, this.mode.id) : null;
    const bestTag = isBest ? 'NEW BEST!' : best ? `Best ${formatTime(best)}` : '';
    const left = Math.round(won ? this.battle.alliedTickets : this.battle.enemyTickets);
    const friendlyLabel = this.isCentralFrontline ? 'Central' : 'Allied';
    const enemyLabel = this.isCentralFrontline ? 'Allied' : 'Enemy';
    const parts = [
      `Time ${formatTime(this.sortieTime)}`,
      `Air kills ${this.battle.kills}`,
      `Ground ${this.battle.groundTargetsDestroyed}`,
      `${won ? friendlyLabel : enemyLabel} tickets ${left}`,
      ...(bestTag ? [bestTag] : []),
    ];
    this.missionComplete = {
      title: won
        ? `VICTORY · ${enemyLabel.toUpperCase()} TICKETS DEPLETED`
        : `DEFEAT · ${friendlyLabel.toUpperCase()} TICKETS DEPLETED`,
      detail: parts.join('  ·  '),
    };
    this.message = null;
  }

  private handleBaseDestroyed(team: 'player' | 'enemy'): void {
    if (this.mode.missionKind === 'frontline') {
      const friendlyBaseLabel = this.isCentralFrontline ? 'CENTRAL BASE' : 'ALLIED BASE';
      const enemyBaseLabel = this.isCentralFrontline ? 'ALLIED BASE' : 'ENEMY BASE';
      this.message = {
        text: team === 'enemy' ? `${enemyBaseLabel} DESTROYED (-150)` : `${friendlyBaseLabel} DESTROYED (-150)`,
        time: 4,
      };
      return;
    }
    const won = team === 'enemy';
    this.finishMission(won, won ? 'VICTORY · ENEMY BASE DESTROYED' : 'DEFEAT · ALLIED BASE DESTROYED');
  }

  private handleBalloonDestroyed(byPlayer = true): void {
    if (this.mode.missionKind === 'frontline') {
      if (byPlayer) this.message = { text: 'BALLOON DESTROYED (-60)', time: 3 };
      return;
    }
    const done = this.battle.groundTargets.balloonsDestroyed;
    const total = this.battle.groundTargets.balloonsTotal;
    if (total > 0 && done >= total && !this.missionComplete) {
      const isBest = saveBestTime(this.world.map.id, this.mode.id, this.sortieTime);
      const best = loadBestTime(this.world.map.id, this.mode.id);
      const bestTag = isBest ? 'NEW BEST!' : best ? `Best ${formatTime(best)}` : '';
      const aaDown = this.battle.groundTargets.aaDestroyed;
      const parts = [
        `Time ${formatTime(this.sortieTime)}`,
        `Balloons ${done}/${total}`,
        `Air kills ${this.battle.kills}`,
        ...(aaDown > 0 ? [`AA silenced ${aaDown}`] : []),
        ...(bestTag ? [bestTag] : []),
      ];
      this.missionComplete = { title: 'MISSION COMPLETE', detail: parts.join('  ·  ') };
      this.message = null;
    } else if (byPlayer) {
      this.message = { text: `BALLOON DESTROYED (${done}/${total})`, time: 3 };
    }
  }

  start(): void {
    this.lastTime = performance.now();
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  private get running(): boolean {
    return (this.input.locked || !!this.options.autoplay) && !this.paused;
  }

  private setUnits(system: UnitSystem): void {
    this.units = system;
    this.hud.setUnits(system);
    this.minimap.units = UNIT_SETS[system];
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-unit]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.unit === system);
    });
    saveUnitSystem(system);
  }

  /** Place the player at their starting position and reset aircraft controls & camera. */
  private placePlayerAtSpawn(): void {
    const spawn = this.world.map.spawn;
    let heading: number;
    if (this.startMode === 'runway' && this.world.airfields.length > 0 && this.player.spec.gear) {
      // Start on the friendly strip matching aircraft role (scout strip, corps/support field, or heavy bomber aerodrome).
      const field =
        this.world.friendlyAirfieldFor(this.player.spec.planeType, this.player.spec.ww1Role) ??
        this.world.airfields[0];
      const start = fieldPoint(field, -field.length / 2 + 40);
      heading = field.heading;
      this.player.fm.placeOnGround(start.x, start.z, heading);
      this.throttle.set(0);
    } else if (this.mode.missionKind) {
      // Air start for Raid/Escort, Intercept/Defend & Frontline: above the friendly sector, heading toward enemy sector.
      const { friendly, enemy } = this.world.baseSites();
      heading = Math.atan2(enemy.x - friendly.x, -(enemy.z - friendly.z));
      const pType = this.player.spec.planeType ?? 'Fighter';
      const ww1Role = this.player.spec.ww1Role;
      const isSupport =
        ww1Role === 'Fighter-Recon' ||
        ww1Role === 'Army Cooperation' ||
        ww1Role === 'Ground Attack' ||
        pType === 'Attack' ||
        pType === 'Recon';
      const isFrontline = this.mode.missionKind === 'frontline';
      const leadBomber = this.mode.missionKind === 'raid-escort' && pType === 'Bomber';
      const forwardLead = leadBomber ? 370 : isFrontline && isSupport ? 500 : 450;
      const agl =
        leadBomber || (isFrontline && pType === 'Bomber')
          ? 460
          : isFrontline && isSupport
            ? 280
            : 540;
      const sx = friendly.x + Math.sin(heading) * forwardLead;
      const sz = friendly.z - Math.cos(heading) * forwardLead;
      const sy = this.world.heightAt(sx, sz) + agl;
      this.player.fm.reset(_tmp.set(sx, sy, sz), heading, this.player.spec.cruiseSpeed, AIR_START_THROTTLE);
      this.throttle.set(AIR_START_THROTTLE);
    } else if (this.mode.balloons > 0) {
      // Air start for Balloon Busting: 2.1 km out on the Allied approach, lined up on the balloon line.
      const sites = this.world.balloonSites(this.options.missionConfig?.balloon.balloonCount);
      const target = sites[Math.floor(sites.length / 2)] ?? sites[0];
      // Approach from the west on Somme / Western Front (Allied side), or from the south on Island/Flat.
      heading = this.world.map.terrain === 'somme' || this.world.map.terrain === 'western-front' ? Math.PI / 2 : 0;
      const approachDist = 2100;
      const sx = target.x - Math.sin(heading) * approachDist;
      const sz = target.z + Math.cos(heading) * approachDist;
      const sy = this.world.heightAt(sx, sz) + 520;
      this.player.fm.reset(_tmp.set(sx, sy, sz), heading, this.player.spec.cruiseSpeed, AIR_START_THROTTLE);
      this.throttle.set(AIR_START_THROTTLE);
    } else if (spawn.kind === 'air') {
      // In the air, flying level at cruise power.
      heading = spawn.heading;
      const y = this.world.heightAt(spawn.x, spawn.z) + spawn.altitude;
      this.player.fm.reset(_tmp.set(spawn.x, y, spawn.z), heading, Math.max(spawn.speed, this.player.spec.cruiseSpeed), AIR_START_THROTTLE);
      this.throttle.set(AIR_START_THROTTLE);
    } else {
      // Air start on a runway-default map (e.g. Island) or aircraft without landing gear.
      const field = this.world.airfields[0];
      const start = fieldPoint(field, -field.length / 2);
      heading = field.heading;
      const y = this.world.heightAt(start.x, start.z) + 450;
      this.player.fm.reset(_tmp.set(start.x, y, start.z), heading, this.player.spec.cruiseSpeed, AIR_START_THROTTLE);
      this.throttle.set(AIR_START_THROTTLE);
    }
    this.player.savePrevious();
    this.airbrakeOn = false;
    this.gunnerSeat = -1;
    if (this.rig.mode === 'gunner') {
      this.player.animator.setView(this.rig.toggleMode());
    }
    this.instructor.reset();
    // Aim level along the heading (on the ground, not up at the sky the nose is pointing at).
    this.rig.resetAim(_level.setFromAxisAngle(_yAxis, -heading));
    this.crashed = false;
    this.accumulator = 0;
    this.hitMarker = this.hurt = 0;
    this.player.fm.forward(this.heldAim);
    this.syncEnemyPreviewPose();
    this.syncShowcaseVisibility();
  }

  /** Full match restart. */
  private respawn(): void {
    this.placePlayerAtSpawn();
    this.message = null;
    this.missionComplete = null;
    this.sortieTime = 0;
    this.rearmCooldown = 0;
    this.battle.kills = 0;
    this.battle.reset();
  }

  /** Mid-mission respawn (when Respawn lives mode is active): relaunches only the player while the sortie continues. */
  private respawnPlayerOnly(): void {
    if (this.mode.missionKind === 'frontline') this.battle.bleedPlayerDeath();
    this.placePlayerAtSpawn();
    this.battle.respawnPlayer();
    this.rearmCooldown = 0;
    this.message = { text: 'NEW AIRCRAFT LAUNCHED', time: 2.5 };
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame(time: number): void {
    const dt = Math.min((time - this.lastTime) / 1000, 0.1);
    this.lastTime = time;
    const input = this.input;
    const running = this.running;

    if (running) {
      this.hasLaunched = true;
    } else if (this.wasRunning) {
      this.paused = true;
      this.lastPausedAt = performance.now();
      this.overlayMode = 'pause';
    }
    this.wasRunning = running;
    this.syncOverlayState();

    if (running) {
      if (input.wasPressed('toggleView')) {
        this.gunnerSeat = -1;
        this.player.animator.setView(this.rig.toggleMode());
      }
      if (input.wasPressed('toggleGunner') && this.fighter.gunners && this.fighter.gunners.stations.length > 0) {
        const count = this.fighter.gunners.stations.length;
        this.gunnerSeat = this.gunnerSeat + 1 >= count ? -1 : this.gunnerSeat + 1;
        if (this.gunnerSeat >= 0) {
          const station = this.fighter.gunners.stations[this.gunnerSeat];
          this.rig.enterGunner(station.facing);
          this.player.animator.setView('gunner');
        } else {
          this.player.animator.setView(this.rig.toggleMode());
        }
      }
      if (input.wasPressed('respawn')) {
        if (this.mode.missionKind && this.livesMode === 'respawn' && !this.missionComplete) this.respawnPlayerOnly();
        else this.respawn();
      }
      if (input.wasPressed('toggleHelp')) document.body.classList.toggle('show-help');
      if (input.wasPressed('minimapZoom')) this.minimap.cycleZoom();
      if (input.wasPressed('toggleMap')) this.minimap.toggleFullMap();
      if (input.wasPressed('airbrake') && this.player.spec.airbrake) this.airbrakeOn = !this.airbrakeOn;
      if (input.wasPressed('dropBomb') && !this.crashed) {
        this.fighter.dropBomb(this.battle.bombs);
      }
    }
    if (input.wasPressed('toggleUnits')) this.setUnits(this.units === 'imperial' ? 'metric' : 'imperial');

    const freeLook = input.isDown('freeLook') || input.rightMouse;
    if (running && !this.crashed) {
      if (!this.missionComplete) this.sortieTime += dt;
      if (this.rearmCooldown > 0) this.rearmCooldown = Math.max(0, this.rearmCooldown - dt);
      this.rig.handleMouse(input.mouseDX, input.mouseDY, freeLook);
      if (input.wheel) this.rig.zoom(input.wheel);
      this.throttle.update(dt, input.axis('throttleDown', 'throttleUp'));

      this.accumulator += dt;
      while (this.accumulator >= PHYSICS_DT) {
        this.stepPhysics(PHYSICS_DT);
        this.accumulator -= PHYSICS_DT;
        if (this.crashed) break;
      }
      this.checkAirfieldService();
    }

    if (
      this.mode.missionKind &&
      this.livesMode === 'single' &&
      !this.missionComplete &&
      (this.crashed || this.fighter.damage.destroyed)
    ) {
      this.finishMission(false, 'DEFEAT · PILOT LOST');
    }

    const player = this.player;
    const inHangar = !running && this.overlayMode === 'hangar';
    const showEnemy = this.showingEnemyInHangar();
    if (inHangar && !this.showcaseDragging) {
      this.showcaseYaw += dt * 0.16;
    }
    player.syncVisual(
      inHangar && !showEnemy ? dt * (this.player.fm.onGround ? 0.08 : 0.18) : running && !this.crashed ? dt : 0,
      this.accumulator / PHYSICS_DT,
      this.fighter.damage.enginePowers(),
      this.fighter.gunners?.localAims(),
    );
    if (showEnemy && this.enemyPreview) {
      this.enemyPreview.syncVisual(dt * (this.enemyPreview.fm.onGround ? 0.08 : 0.18), 1);
    }
    this.battle.update(dt, this.accumulator / PHYSICS_DT, running, this.camera.position);
    const wreckPos = this.crashed ? this.battle.playerWreckPosition() : null;
    if (this.crashed && this.rig.mode !== 'chase') {
      this.gunnerSeat = -1;
      this.player.animator.setView(this.rig.toggleMode());
    }
    const camTarget = wreckPos ?? player.renderPosition;
    const showcaseTarget = showEnemy && this.enemyPreview ? this.enemyPreview.renderPosition : camTarget;
    const showcaseOrientation =
      showEnemy && this.enemyPreview ? this.enemyPreview.renderOrientation : player.renderOrientation;
    const showcaseSize = showEnemy && this.enemyPreview ? this.enemyPreviewSize : this.planeSize;
    const gunnerStation = this.gunnerSeat >= 0 ? this.fighter.gunners?.stations[this.gunnerSeat] : undefined;
    if (inHangar) {
      this.rig.updateShowcase(
        dt,
        showcaseTarget,
        showcaseOrientation,
        showcaseSize,
        this.showcaseYaw,
        this.showcasePitch,
        this.showcaseZoom,
      );
    } else {
      this.rig.update(dt, freeLook, camTarget, player.renderOrientation, player.model.eye, gunnerStation?.localPos);
    }
    this.world.update(this.camera.position, inHangar ? showcaseTarget : camTarget, running ? dt : 0);
    this.rig.shake = running && !this.crashed ? player.fm.buffet : 0;
    if (running) {
      this.hitMarker = Math.max(0, this.hitMarker - dt * 4);
      this.hurt = Math.max(0, this.hurt - dt * 1.5);
      if (this.message && (this.message.time -= dt) <= 0) this.message = null;
    }
    // The HUD projects through the camera: use where it is this frame, not last frame.
    this.camera.updateMatrixWorld();
    this.updateHud();
    this.updateMinimap();

    this.renderer.render(this.scene, this.camera);
    input.endFrame();
  }

  private stepPhysics(dt: number): void {
    const { fm, controls } = this.player;
    const input = this.input;

    if (this.gunnerSeat >= 0) {
      // Autopilot holds level flight along the aircraft's current heading while you man a gunner seat.
      const h = fm.heading();
      _aim.set(Math.sin(h), 0, -Math.cos(h));
    } else {
      this.rig.aimDirection(_aim);
    }
    this.instructor.update(fm, this.woundedAim(_aim, dt), controls, dt);

    // Keyboard overrides replace the instructor on their axis.
    this.overrides.length = 0;
    const roll = input.axis('rollLeft', 'rollRight');
    const pitch = input.axis('pitchDown', 'pitchUp');
    const yaw = input.axis('yawLeft', 'yawRight');
    if (roll) {
      controls.roll = roll;
      this.overrides.push('ROLL');
    }
    if (pitch) {
      controls.pitch = pitch;
      this.overrides.push('PITCH');
    }
    if (yaw) {
      controls.yaw = yaw;
      this.overrides.push('YAW');
    }
    controls.throttle = this.throttle.throttle;
    controls.wep = this.throttle.wep;
    controls.airbrake = this.airbrakeOn;

    this.battle.think(dt);
    this.player.savePrevious();
    fm.step(dt, controls);
    this.battle.fly(dt);
    if (this.gunnerSeat >= 0) this.rig.gunnerDirection(fm.orientation, _gunnerAim);
    this.battle.fight(
      dt,
      input.leftMouse || input.isDown('fire'),
      this.gunnerSeat,
      this.gunnerSeat >= 0 ? _gunnerAim : undefined,
    );

    if (fm.crashReason) this.crashed = true;
  }

  private updateHud(): void {
    const fm = this.player.fm;
    const ground = this.world.groundHeight(fm.position.x, fm.position.z);
    const agl = fm.position.y - ground;
    const sink = -fm.velocity.y;

    let bombSight: (ScreenPoint & { onTarget: boolean }) | null = null;
    const bombSpec = fm.spec.bombs;
    if (bombSpec && this.fighter.bombsRemaining > 0 && !fm.onGround && !this.crashed && this.gunnerSeat < 0) {
      const impact = predictBombImpact(this.player.renderPosition, fm.velocity, this.world, _bombImpact);
      if (impact) {
        const proj = this.project(impact);
        if (proj.visible) {
          const r = bombSpec.blastRadius;
          const gt = this.battle.groundTargets;
          const onTarget =
            gt.livingAAGuns.some((g) => g.team === 'enemy' && g.position.distanceTo(impact) <= r) ||
            gt.livingBalloons.some((b) => b.team === 'enemy' && b.basePosition.distanceTo(impact) <= r) ||
            gt.livingArtillery.some((a) => a.team === 'enemy' && a.position.distanceTo(impact) <= r + 10) ||
            gt.livingDepots.some((d) => d.team === 'enemy' && d.position.distanceTo(impact) <= r + 18) ||
            gt.livingUnits.some((u) => u.team === 'enemy' && u.position.distanceTo(impact) <= r + u.hitRadius) ||
            gt.bases.some((b) => !b.destroyed && b.team === 'enemy' && b.position.distanceTo(impact) <= r + 32);
          bombSight = { ...proj, onTarget };
        }
      }
    }

    let gunner: { label: string; inArc: boolean; alive: boolean } | null = null;
    if (this.gunnerSeat >= 0 && this.fighter.gunners) {
      const station = this.fighter.gunners.stations[this.gunnerSeat];
      if (station) {
        this.rig.gunnerDirection(this.player.renderOrientation, _gunnerAim);
        gunner = {
          label: station.label,
          inArc: this.fighter.gunners.isWorldDirInArc(this.gunnerSeat, _gunnerAim, this.fighter),
          alive: this.fighter.damage.gunnerAlive(this.gunnerSeat),
        };
      }
    }

    _tmp.set(0, 0, -1).applyQuaternion(this.player.renderOrientation);
    const headingDeg = ((Math.atan2(_tmp.x, -_tmp.z) * 180) / Math.PI + 360) % 360;

    this.rig.aimDirection(_aim);
    this.hud.update({
      speedKmh: fm.ias * 3.6,
      overspeed: fm.spec.overspeed ? { ratio: fm.overspeedRatio, warnAt: fm.spec.overspeed.warnAt, stress: fm.stress } : null,
      structuralFailure: fm.structuralFailure,
      altitude: fm.position.y,
      headingDeg,
      throttle: this.throttle.value,
      wep: fm.spec.wep
        ? { charge: fm.wepCharge, active: fm.wepActive, locked: fm.wepLocked, requested: this.throttle.wep }
        : null,
      airbrake: fm.spec.airbrake ? fm.airbrakeDeploy : null,
      bombs: bombSpec ? { remaining: this.fighter.bombsRemaining, total: bombSpec.count } : null,
      bombSight,
      gunner,
      gLoad: fm.gLoad,
      aoaDeg: (fm.alpha * 180) / Math.PI,
      stallWarning: !fm.onGround && Math.abs(fm.alpha) > fm.stallAngle * 0.92,
      spinning: fm.spinning,
      pullUp: !this.crashed && !fm.onGround && sink > 5 && agl / sink < 5,
      crashed: this.crashed,
      crashReason: fm.crashReason,
      hint: this.groundHint(),
      view: this.rig.mode,
      overrides: this.overrides,
      aim: this.project(_tmp.copy(this.player.renderPosition).addScaledVector(_aim, 1500)),
      nose: this.project(
        _tmp.set(0, 0, -1500).applyQuaternion(this.player.renderOrientation).add(this.player.renderPosition),
      ),
      shotDown: this.fighter.damage.destroyed,
      combat: this.combatHud(),
    });
  }

  /**
   * A wounded pilot reacts slowly and can't hold the aim steady. The circle stays where
   * you put it; the plane just gets there late and wobbles around it.
   */
  private woundedAim(aim: Vector3, dt: number): Vector3 {
    const w = this.fighter.damage.pilotWound;
    if (w <= 0) return this.heldAim.copy(aim);
    this.woundClock += dt;
    const t = this.woundClock;
    const rate = 14 - 11 * w; // 1/s: how fast the held aim catches up
    this.heldAim.lerp(aim, Math.min(1, rate * dt));
    const shake = 0.025 * w;
    this.heldAim.x += Math.sin(t * 2.3) * Math.sin(t * 0.7) * shake;
    this.heldAim.y += Math.sin(t * 1.9 + 1) * Math.sin(t * 0.9) * shake;
    return this.heldAim.normalize();
  }

  /** Auto-rearm and repair when stopped on the friendly airfield. */
  private checkAirfieldService(): void {
    if (this.rearmCooldown > 0 || this.crashed || this.world.airfields.length === 0) return;
    const fm = this.player.fm;
    if (!fm.onGround || fm.airspeed > 3) return;
    const home = this.world.nearestFriendlyAirfield(fm.position.x, fm.position.z);
    if (!home) return;
    const dist = Math.hypot(fm.position.x - home.x, fm.position.z - home.z);
    if (dist > home.length * 0.65) return;

    let needsService = false;
    for (const h of this.fighter.damage.health.values()) {
      if (h < 0.99) needsService = true;
    }
    if (this.fighter.guns && this.fighter.guns.ammo < this.fighter.guns.maxAmmo) needsService = true;
    if (this.fighter.gunners && this.fighter.gunners.ammo < this.fighter.gunners.maxAmmo) needsService = true;
    if (this.player.spec.bombs && this.fighter.bombsRemaining < this.player.spec.bombs.count) needsService = true;
    if (!needsService) return;

    this.fighter.repair();
    this.rearmCooldown = 5;
    this.message = { text: 'REARMED & REPAIRED', time: 3 };
  }

  private combatHud(): CombatHud | null {
    if (!this.mode.hasEnemies && this.mode.balloons === 0 && !this.mode.missionKind) return null;
    const me = this.player;
    const targets: TargetMarker[] = [];
    let nearest: Combatant | null = null;
    let nearestDist = Infinity;
    for (const t of this.battle.targets) {
      const pos = t.aircraft.renderPosition;
      const distance = pos.distanceTo(me.renderPosition);
      const isBomber = t.spec.planeType === 'Bomber';
      targets.push({ ...this.edgeProject(pos), distance, kind: 'enemy', label: isBomber ? 'ENEMY BOMBER' : undefined });
      if (t.alive && distance < nearestDist) {
        nearest = t;
        nearestDist = distance;
      }
    }
    const isFrontline = this.mode.missionKind === 'frontline';
    for (const a of this.battle.friendlyUnits) {
      const pos = a.aircraft.renderPosition;
      const distance = pos.distanceTo(me.renderPosition);
      const isBomber = a.spec.planeType === 'Bomber';
      if (isFrontline && !isBomber && distance > 2800) continue;
      targets.push({ ...this.edgeProject(pos), distance, kind: 'ally', label: isBomber ? 'ALLY BOMBER' : 'ALLY' });
    }
    for (const b of this.battle.groundTargets.livingBalloons) {
      const distance = b.position.distanceTo(me.renderPosition);
      if (b.team === 'player') {
        if (distance <= 3200) {
          targets.push({ ...this.edgeProject(b.position), distance, kind: 'balloon-friendly', label: 'ALLY BALLOON' });
        }
      } else {
        targets.push({ ...this.edgeProject(b.position), distance, kind: 'balloon', label: 'BALLOON' });
      }
    }
    for (const base of this.battle.groundTargets.bases) {
      if (base.destroyed) continue;
      const distance = base.position.distanceTo(me.renderPosition);
      const pct = Math.ceil((base.hp / base.maxHp) * 100);
      targets.push({
        ...this.edgeProject(base.position),
        distance,
        kind: base.team === 'player' ? 'base-friendly' : 'base-enemy',
        label: `${base.name.toUpperCase()} ${pct}%`,
      });
    }
    for (const g of this.battle.groundTargets.livingAAGuns) {
      if (g.team === 'player') continue;
      const distance = g.position.distanceTo(me.renderPosition);
      if (distance <= (isFrontline ? 1800 : 2100)) {
        targets.push({ ...this.edgeProject(g.position), distance, kind: 'aa', label: 'AA' });
      }
    }
    if (isFrontline) {
      for (const art of this.battle.groundTargets.livingArtillery) {
        if (art.team === 'player') continue;
        const distance = art.position.distanceTo(me.renderPosition);
        if (distance <= 2600) {
          targets.push({ ...this.edgeProject(art.position), distance, kind: 'artillery', label: 'ARTILLERY' });
        }
      }
      for (const dep of this.battle.groundTargets.livingDepots) {
        if (dep.team === 'player') continue;
        const distance = dep.position.distanceTo(me.renderPosition);
        if (distance <= 3200) {
          targets.push({ ...this.edgeProject(dep.position), distance, kind: 'depot', label: 'DEPOT' });
        }
      }
      for (const u of this.battle.groundTargets.livingUnits) {
        if (u.team === 'player') continue;
        const distance = u.position.distanceTo(me.renderPosition);
        if (distance <= 2400) {
          const kind =
            u.kind === 'truck' ? 'convoy' : u.kind === 'infantry' ? 'infantry' : 'armor';
          const label =
            u.kind === 'tank'
              ? 'TANK'
              : u.kind === 'armored-car'
                ? 'ARMORED CAR'
                : u.kind === 'infantry'
                  ? 'INFANTRY'
                  : 'CONVOY';
          targets.push({ ...this.edgeProject(u.position), distance, kind, label });
        }
      }
    }
    let lead = null;
    const inGunner = this.gunnerSeat >= 0 && !!this.fighter.gunners;
    const activeGunSpec = inGunner ? this.fighter.gunners!.spec : this.fighter.guns?.spec;
    const canShootLead = inGunner
      ? this.fighter.damage.gunnerAlive(this.gunnerSeat)
      : !!this.fighter.guns;
    if (
      this.difficulty.realism.leadIndicator &&
      nearest &&
      nearestDist < LEAD_RANGE &&
      activeGunSpec &&
      canShootLead &&
      this.fighter.alive
    ) {
      leadDirection(
        me.renderPosition,
        me.fm.velocity,
        nearest.aircraft.renderPosition,
        nearest.fm.velocity,
        activeGunSpec.muzzleVelocity,
        _lead,
      );
      lead = this.project(_tmp.copy(me.renderPosition).addScaledVector(_lead, nearestDist));
    }
    const gt = this.battle.groundTargets;
    const friendlyBase = gt.baseFor('player');
    const enemyBase = gt.baseFor('enemy');
    let baseStatus: CombatHud['baseStatus'] = null;
    if (this.mode.missionKind === 'frontline') {
      const maxT = Math.max(1, this.battle.maxTickets);
      const aT = Math.ceil(this.battle.alliedTickets);
      const eT = Math.ceil(this.battle.enemyTickets);
      const aBases = gt.livingBasesFor('player').length;
      const eBases = gt.livingBasesFor('enemy').length;
      const aTotal = gt.basesFor('player').length;
      const eTotal = gt.basesFor('enemy').length;
      const aSuffix = aTotal > 1 ? ` · ${aBases}B` : '';
      const eSuffix = eTotal > 1 ? ` · ${eBases}B` : '';
      baseStatus = {
        friendlyName: this.isCentralFrontline ? 'Central Tickets' : 'Allied Tickets',
        friendlyPct: Math.max(0, Math.min(100, (this.battle.alliedTickets / maxT) * 100)),
        friendlyText: `${aT} / ${this.battle.maxTickets}${aSuffix}`,
        friendlyBleed: this.battle.alliedGroundBleed,
        enemyName: this.isCentralFrontline ? 'Allied Tickets' : 'Enemy Tickets',
        enemyPct: Math.max(0, Math.min(100, (this.battle.enemyTickets / maxT) * 100)),
        enemyText: `${eT} / ${this.battle.maxTickets}${eSuffix}`,
        enemyBleed: this.battle.enemyGroundBleed,
      };
    } else if (this.mode.missionKind === 'raid-escort' && enemyBase) {
      const alive = this.battle.alliedBombersAlive;
      const total = Math.max(1, this.battle.alliedBombersTotal);
      baseStatus = {
        friendlyName: 'Allied Bombers',
        friendlyPct: Math.round((alive / total) * 100),
        friendlyText: `${alive} / ${total}`,
        enemyName: enemyBase.name,
        enemyPct: Math.max(0, Math.ceil((enemyBase.hp / enemyBase.maxHp) * 100)),
      };
    } else if (this.mode.missionKind === 'intercept-defend' && friendlyBase) {
      const alive = this.battle.enemyBombersAlive;
      const total = Math.max(1, this.battle.enemyBombersTotal);
      baseStatus = {
        friendlyName: friendlyBase.name,
        friendlyPct: Math.max(0, Math.ceil((friendlyBase.hp / friendlyBase.maxHp) * 100)),
        enemyName: 'Enemy Bombers',
        enemyPct: Math.round((alive / total) * 100),
        enemyText: `${alive} / ${total}`,
      };
    } else if (friendlyBase && enemyBase) {
      baseStatus = {
        friendlyName: friendlyBase.name,
        friendlyPct: Math.max(0, Math.ceil((friendlyBase.hp / friendlyBase.maxHp) * 100)),
        enemyName: enemyBase.name,
        enemyPct: Math.max(0, Math.ceil((enemyBase.hp / enemyBase.maxHp) * 100)),
      };
    }
    const ammo =
      inGunner || (!this.fighter.guns && this.fighter.gunners)
        ? (this.fighter.gunners?.ammo ?? null)
        : (this.fighter.guns?.ammo ?? null);
    return {
      ammo,
      infiniteAmmo: this.difficulty.realism.infiniteAmmo,
      kills: this.battle.kills,
      objective: !isFrontline && gt.balloonsTotal > 0 ? `${gt.balloonsDestroyed} / ${gt.balloonsTotal}` : null,
      baseStatus,
      missionComplete: this.missionComplete,
      targets,
      lead,
      hitMarker: this.hitMarker,
      hurt: this.hurt,
      health: this.fighter.damage.health,
      hasGunner: !!this.fighter.gunners,
      jammedGuns: this.fighter.guns?.jammedCount ?? 0,
      onFire: this.fighter.damage.onFire,
      status: this.fighter.damage.statusLines(this.fighter.guns),
      message: this.message?.text ?? null,
    };
  }

  /** Screen position for a marker: on screen, or pinned to the edge pointing the way to turn. */
  private edgeProject(world: Vector3): Omit<TargetMarker, 'distance'> {
    const p = _tmp.copy(world).project(this.camera);
    const behind = p.z > 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (!behind && Math.abs(p.x) <= 0.94 && Math.abs(p.y) <= 0.9) {
      return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h, onScreen: true, angle: 0 };
    }
    let dx = behind ? -p.x : p.x;
    let dy = behind ? -p.y : p.y;
    if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) dy = -1; // dead astern: point down
    const k = 1 / Math.max(Math.abs(dx) / 0.9, Math.abs(dy) / 0.84);
    dx *= k;
    dy *= k;
    return { x: ((dx + 1) / 2) * w, y: ((1 - dy) / 2) * h, onScreen: false, angle: Math.atan2(-dy * h, dx * w) };
  }

  /** Take-off help while sitting on the ground. */
  private groundHint(): string | null {
    const fm = this.player.fm;
    if (!fm.onGround || this.crashed) return null;
    if (this.throttle.value < 0.5 && fm.airspeed < 8) return 'Throttle up with Shift to start your take-off run';
    if (fm.airspeed < fm.liftOffSpeed() * 0.95) return 'Keep the aim on the horizon: the tail comes up as you gain speed';
    return 'Raise the aim above the horizon to lift off';
  }

  private updateMinimap(): void {
    const pos = this.player.renderPosition;
    _tmp.set(0, 0, -1).applyQuaternion(this.player.renderOrientation);
    const heading = Math.atan2(_tmp.x, -_tmp.z);
    this.rig.aimDirection(_aim);
    const aimFlat = Math.hypot(_aim.x, _aim.z) > 0.05;
    const gt = this.battle.groundTargets;
    this.minimap.update({
      x: pos.x,
      z: pos.z,
      heading,
      aimHeading: aimFlat ? Math.atan2(_aim.x, -_aim.z) : null,
      contacts: this.battle.targets.map((t) => {
        t.aircraft.fm.forward(_tmp);
        return {
          x: t.aircraft.renderPosition.x,
          z: t.aircraft.renderPosition.z,
          heading: Math.atan2(_tmp.x, -_tmp.z),
          bomber: t.spec.planeType === 'Bomber',
        };
      }),
      allies: this.battle.friendlyUnits.map((a) => {
        a.aircraft.fm.forward(_tmp);
        return {
          x: a.aircraft.renderPosition.x,
          z: a.aircraft.renderPosition.z,
          heading: Math.atan2(_tmp.x, -_tmp.z),
          bomber: a.spec.planeType === 'Bomber',
        };
      }),
      bases: gt.bases.map((b) => ({
        x: b.position.x,
        z: b.position.z,
        friendly: b.team === 'player',
        hpRatio: b.hp / b.maxHp,
      })),
      balloons: gt.livingBalloons.map((b) => ({
        x: b.position.x,
        z: b.position.z,
        friendly: b.team === 'player',
      })),
      artillery: gt.livingArtillery.map((a) => ({
        x: a.position.x,
        z: a.position.z,
        friendly: a.team === 'player',
      })),
      depots: gt.livingDepots.map((d) => ({
        x: d.position.x,
        z: d.position.z,
        friendly: d.team === 'player',
      })),
      units: gt.livingUnits.map((u) => ({
        x: u.position.x,
        z: u.position.z,
        heading: u.heading,
        friendly: u.team === 'player',
        kind: u.kind,
      })),
      aaGuns: gt.livingAAGuns.map((g) => ({
        x: g.position.x,
        z: g.position.z,
        friendly: g.team === 'player',
      })),
    });
  }

  private project(world: Vector3): ScreenPoint {
    const p = world.project(this.camera);
    const visible = p.z < 1 && Math.abs(p.x) <= 1.05 && Math.abs(p.y) <= 1.05;
    return {
      x: ((p.x + 1) / 2) * window.innerWidth,
      y: ((1 - p.y) / 2) * window.innerHeight,
      visible,
    };
  }
}
