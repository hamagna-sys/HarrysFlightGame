import { ACESFilmicToneMapping, PCFSoftShadowMap, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three';
import { fieldPoint } from '../world/Airfield';
import { bindControlSettings } from '../ui/controlSettings';
import { loadUnitSystem, saveUnitSystem, UNIT_SETS, type UnitSystem } from '../ui/units';
import { Aircraft } from '../aircraft/Aircraft';
import { DEFAULT_AIRCRAFT } from '../aircraft/specs';
import { CameraRig } from '../camera/CameraRig';
import { Instructor } from '../flight/Instructor';
import { HUD, type ScreenPoint } from '../ui/HUD';
import { Minimap } from '../ui/Minimap';
import { type MapDef, MAPS } from '../world/maps';
import { World } from '../world/World';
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

export interface GameOptions {
  /** Run the simulation without pointer lock (for automated testing / demos). */
  autoplay?: boolean;
  /** The map to fly on (defaults to the first one). */
  map?: MapDef;
}

export class Game {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly input: Input;
  private readonly world: World;
  private readonly player: Aircraft;
  private readonly rig: CameraRig;
  private readonly instructor = new Instructor();
  private readonly hud: HUD;
  private readonly minimap: Minimap;

  private readonly throttle: ThrottleLever;
  private airbrakeOn = false;
  private units: UnitSystem = 'imperial';
  private crashed = false;
  private accumulator = 0;
  private lastTime = 0;
  private overrides: string[] = [];

  constructor(
    container: HTMLElement,
    hudRoot: HTMLElement,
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
    overlay.addEventListener('click', () => this.input.requestLock());

    this.world = new World(this.scene, options.map ?? MAPS[0]);
    this.player = new Aircraft(DEFAULT_AIRCRAFT);
    this.player.fm.ground = this.world;
    this.throttle = new ThrottleLever(!!DEFAULT_AIRCRAFT.wep, THROTTLE_RATE);
    this.scene.add(this.player.model.root);
    this.rig = new CameraRig(this.camera);
    // Frame the chase camera to the aircraft's size (tuned on an ~11 m wingspan).
    const size = Math.max(this.player.model.size.wingspan, this.player.model.size.length);
    this.rig.chaseDistance = size * 1.35;
    this.rig.chaseHeight = size * 0.29;
    const baseSensitivity = this.rig.sensitivity;
    const panel = overlay.querySelector<HTMLElement>('.settings');
    if (panel) {
      bindControlSettings(panel, (c) => {
        this.rig.sensitivity = baseSensitivity * c.sensitivity;
        this.rig.invertY = c.invertY;
      });
    }
    this.hud = new HUD(hudRoot);
    this.minimap = new Minimap(hudRoot, this.world.terrain);
    this.minimap.airfields = this.world.airfields;
    this.setUnits(loadUnitSystem());

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.respawn();
  }

  start(): void {
    this.lastTime = performance.now();
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  private get running(): boolean {
    return this.input.locked || !!this.options.autoplay;
  }

  private setUnits(system: UnitSystem): void {
    this.units = system;
    this.hud.setUnits(system);
    this.minimap.units = UNIT_SETS[system];
    saveUnitSystem(system);
  }

  private respawn(): void {
    const spawn = this.world.map.spawn;
    let heading: number;
    if (spawn.kind === 'air') {
      // In the air, flying level at cruise power.
      heading = spawn.heading;
      const y = this.world.heightAt(spawn.x, spawn.z) + spawn.altitude;
      this.player.fm.reset(_tmp.set(spawn.x, y, spawn.z), heading, spawn.speed, AIR_START_THROTTLE);
      this.throttle.set(AIR_START_THROTTLE);
    } else {
      // At the beginning of the home strip, engine idling, pointing down the runway.
      const field = this.world.airfields[0];
      const start = fieldPoint(field, -field.length / 2 + 40);
      heading = field.heading;
      this.player.fm.placeOnGround(start.x, start.z, heading);
      this.throttle.set(0);
    }
    this.player.savePrevious();
    this.airbrakeOn = false;
    this.instructor.reset();
    // Aim level along the heading (on the ground, not up at the sky the nose is pointing at).
    this.rig.resetAim(_level.setFromAxisAngle(_yAxis, -heading));
    this.crashed = false;
    this.accumulator = 0;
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

    this.overlay.classList.toggle('hidden', this.running);

    if (input.wasPressed('toggleView')) {
      this.player.animator.setView(this.rig.toggleMode());
    }
    if (input.wasPressed('respawn')) this.respawn();
    if (input.wasPressed('toggleHelp')) document.body.classList.toggle('show-help');
    if (input.wasPressed('minimapZoom')) this.minimap.cycleZoom();
    if (input.wasPressed('toggleUnits')) this.setUnits(this.units === 'imperial' ? 'metric' : 'imperial');
    if (input.wasPressed('airbrake') && this.player.spec.airbrake) this.airbrakeOn = !this.airbrakeOn;

    const freeLook = input.isDown('freeLook') || input.rightMouse;
    if (this.running && !this.crashed) {
      this.rig.handleMouse(input.mouseDX, input.mouseDY, freeLook);
      if (input.wheel) this.rig.zoom(input.wheel);
      this.throttle.update(dt, input.axis('throttleDown', 'throttleUp'));

      this.accumulator += dt;
      while (this.accumulator >= PHYSICS_DT) {
        this.stepPhysics(PHYSICS_DT);
        this.accumulator -= PHYSICS_DT;
        if (this.crashed) break;
      }
    }

    const player = this.player;
    player.syncVisual(this.running && !this.crashed ? dt : 0, this.accumulator / PHYSICS_DT);
    this.rig.update(dt, freeLook, player.renderPosition, player.renderOrientation, player.model.eye);
    this.world.update(this.camera.position, player.renderPosition);
    this.rig.shake = this.running && !this.crashed ? player.fm.buffet : 0;
    this.updateHud();
    this.updateMinimap();

    this.renderer.render(this.scene, this.camera);
    input.endFrame();
  }

  private stepPhysics(dt: number): void {
    const { fm, controls } = this.player;
    const input = this.input;

    this.rig.aimDirection(_aim);
    this.instructor.update(fm, _aim, controls, dt);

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

    this.player.savePrevious();
    fm.step(dt, controls);

    if (fm.crashReason) this.crashed = true;
  }

  private updateHud(): void {
    const fm = this.player.fm;
    const ground = this.world.groundHeight(fm.position.x, fm.position.z);
    const agl = fm.position.y - ground;
    const sink = -fm.velocity.y;

    this.rig.aimDirection(_aim);
    this.hud.update({
      speedKmh: fm.ias * 3.6,
      overspeed: fm.spec.overspeed ? { ratio: fm.overspeedRatio, warnAt: fm.spec.overspeed.warnAt, stress: fm.stress } : null,
      structuralFailure: fm.structuralFailure,
      altitude: fm.position.y,
      throttle: this.throttle.value,
      wep: fm.spec.wep
        ? { charge: fm.wepCharge, active: fm.wepActive, locked: fm.wepLocked, requested: this.throttle.wep }
        : null,
      airbrake: fm.spec.airbrake ? fm.airbrakeDeploy : null,
      gLoad: fm.gLoad,
      aoaDeg: (fm.alpha * 180) / Math.PI,
      stallWarning: !fm.onGround && Math.abs(fm.alpha) > fm.spec.stallAlpha * 0.92,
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
    });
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
    this.minimap.update({
      x: pos.x,
      z: pos.z,
      heading,
      aimHeading: aimFlat ? Math.atan2(_aim.x, -_aim.z) : null,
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
