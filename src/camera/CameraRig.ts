import { Euler, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { clamp, damp, smoothstep } from '../flight/math';

export type ViewMode = 'chase' | 'cockpit' | 'gunner';

const WORLD_UP = new Vector3(0, 1, 0);
const LOCAL_FORWARD = new Vector3(0, 0, -1);
const ZERO = new Vector3();

const _q = new Quaternion();
const _q2 = new Quaternion();
const _f = new Vector3();
const _v = new Vector3();
const _m = new Matrix4();
const _e = new Euler();
const _axisY = new Vector3(0, 1, 0);
const _axisX = new Vector3(1, 0, 0);

/**
 * Owns the mouse-aim direction and positions the camera.
 *
 * The mouse rotates the *aim*, not the aircraft. In chase view the camera
 * looks along the aim and orbits the aircraft; the instructor then flies the
 * aircraft towards wherever the aim points. In gunner mode, the mouse aims
 * the active defensive turret while the autopilot holds level flight.
 */
export class CameraRig {
  /** Mouse-aim orientation (looks down its local -Z). */
  readonly aim = new Quaternion();
  mode: ViewMode = 'chase';
  sensitivity = 0.0018;
  invertY = false;
  chaseDistance = 15;
  chaseHeight = 3.2;
  /** Camera shake 0..1 (e.g. overspeed buffeting). */
  shake = 0;

  private freeYaw = 0;
  private freePitch = 0;
  private gunnerYaw = Math.PI;
  private gunnerPitch = 0.08;
  private readonly head = new Quaternion();

  constructor(readonly camera: PerspectiveCamera) {}

  resetAim(orientation: Quaternion): void {
    this.aim.copy(orientation);
    this.freeYaw = this.freePitch = 0;
    this.head.identity();
  }

  enterGunner(facing: 'front' | 'rear'): void {
    this.mode = 'gunner';
    this.gunnerYaw = facing === 'rear' ? Math.PI : 0;
    this.gunnerPitch = 0.08;
  }

  toggleMode(): ViewMode {
    if (this.mode === 'gunner') this.mode = 'chase';
    else this.mode = this.mode === 'chase' ? 'cockpit' : 'chase';
    return this.mode;
  }

  zoom(wheelDelta: number): void {
    this.chaseDistance = clamp(this.chaseDistance * (1 + wheelDelta * 0.001), 7, 45);
  }

  handleMouse(dx: number, dy: number, freeLook: boolean): void {
    const ySign = this.invertY ? -1 : 1;
    if (this.mode === 'gunner') {
      this.gunnerYaw -= dx * this.sensitivity;
      this.gunnerPitch = clamp(this.gunnerPitch - dy * this.sensitivity * ySign, -1.2, 1.45);
      return;
    }
    if (freeLook) {
      this.freeYaw = clamp(this.freeYaw - dx * this.sensitivity, -2.8, 2.8);
      this.freePitch = clamp(this.freePitch - dy * this.sensitivity * ySign, -1.3, 1.3);
      return;
    }
    // Rotate about the aim's own axes so loops work without gimbal lock.
    this.aim.multiply(_q.setFromAxisAngle(_axisY, -dx * this.sensitivity));
    this.aim.multiply(_q.setFromAxisAngle(_axisX, -dy * this.sensitivity * ySign));
    this.aim.normalize();
  }

  aimDirection(out = new Vector3()): Vector3 {
    return out.copy(LOCAL_FORWARD).applyQuaternion(this.aim);
  }

  /** World-space direction the player gunner turret is currently aiming. */
  gunnerDirection(planeQuat: Quaternion, out = new Vector3()): Vector3 {
    _q.setFromEuler(_e.set(this.gunnerPitch, this.gunnerYaw, 0, 'YXZ'));
    return out.copy(LOCAL_FORWARD).applyQuaternion(_q).applyQuaternion(planeQuat).normalize();
  }

  update(
    dt: number,
    freeLookHeld: boolean,
    planePos: Vector3,
    planeQuat: Quaternion,
    eye: Vector3,
    gunnerPos?: Vector3,
  ): void {
    if (!freeLookHeld) {
      const k = damp(6, dt);
      this.freeYaw -= this.freeYaw * k;
      this.freePitch -= this.freePitch * k;
    }

    // Gently roll the aim back to "horizon level" unless looking straight up/down.
    this.aimDirection(_f);
    const levelWeight = 1 - smoothstep(0.8, 0.97, Math.abs(_f.y));
    if (levelWeight > 0) {
      _m.lookAt(ZERO, _f, WORLD_UP);
      _q.setFromRotationMatrix(_m);
      this.aim.slerp(_q, damp(3 * levelWeight, dt));
    }

    const freeLook = _q2.setFromEuler(_e.set(this.freePitch, this.freeYaw, 0, 'YXZ'));

    if (this.mode === 'gunner' && gunnerPos) {
      _q.setFromEuler(_e.set(this.gunnerPitch, this.gunnerYaw, 0, 'YXZ'));
      this.camera.quaternion.copy(planeQuat).multiply(_q);
      _v.copy(gunnerPos).add(_f.set(0, 0.25, 0)).applyQuaternion(planeQuat).add(planePos);
      this.camera.position.copy(_v);
    } else if (this.mode === 'chase') {
      this.camera.quaternion.copy(this.aim).multiply(freeLook);
      _v.set(0, this.chaseHeight, this.chaseDistance).applyQuaternion(this.camera.quaternion);
      this.camera.position.copy(planePos).add(_v);
    } else {
      // The pilot's head turns part of the way towards the aim point.
      _v.copy(_f).applyQuaternion(_q.copy(planeQuat).invert());
      _q.setFromUnitVectors(LOCAL_FORWARD, _v.normalize());
      _q.slerpQuaternions(new Quaternion(), _q, 0.45);
      this.head.slerp(_q, damp(8, dt));
      this.camera.quaternion.copy(planeQuat).multiply(this.head).multiply(freeLook);
      this.camera.position.copy(eye).applyQuaternion(planeQuat).add(planePos);
    }

    if (this.shake > 0) {
      const a = this.shake * (this.mode === 'cockpit' ? 0.012 : 0.006);
      _e.set((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a * 2, 'XYZ');
      this.camera.quaternion.multiply(_q.setFromEuler(_e));
    }
  }

  /**
   * Flattering three-quarter front-starboard orbit camera for the live 3D Hangar showcase.
   * Uses the aircraft's heading in the horizontal plane so nose-up taildraggers stay grounded.
   */
  updateShowcase(
    _dt: number,
    planePos: Vector3,
    planeQuat: Quaternion,
    planeSize: number,
    userYaw: number,
    userPitch: number,
    zoomScale: number,
  ): void {
    _f.copy(LOCAL_FORWARD).applyQuaternion(planeQuat);
    const heading = Math.atan2(_f.x, -_f.z);
    const dist = clamp(planeSize * 1.18 * zoomScale, 5.5, 48);
    const elev = clamp(0.2 + userPitch, -0.18, 0.85);
    const azim = heading + 0.62 + userYaw;
    const horiz = Math.cos(elev) * dist;
    const offsetX = Math.sin(azim) * horiz;
    const offsetZ = -Math.cos(azim) * horiz;
    const offsetY = Math.sin(elev) * dist;
    const targetY = planePos.y + planeSize * 0.015;
    this.camera.position.set(planePos.x + offsetX, targetY + offsetY, planePos.z + offsetZ);
    this.camera.lookAt(planePos.x, targetY, planePos.z);
  }
}
