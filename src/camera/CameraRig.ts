import { Euler, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { clamp, damp, smoothstep } from '../flight/math';

export type ViewMode = 'chase' | 'cockpit';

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
 * aircraft towards wherever the aim points.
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
  private readonly head = new Quaternion();

  constructor(readonly camera: PerspectiveCamera) {}

  resetAim(orientation: Quaternion): void {
    this.aim.copy(orientation);
    this.freeYaw = this.freePitch = 0;
    this.head.identity();
  }

  toggleMode(): ViewMode {
    this.mode = this.mode === 'chase' ? 'cockpit' : 'chase';
    return this.mode;
  }

  zoom(wheelDelta: number): void {
    this.chaseDistance = clamp(this.chaseDistance * (1 + wheelDelta * 0.001), 7, 45);
  }

  handleMouse(dx: number, dy: number, freeLook: boolean): void {
    const ySign = this.invertY ? -1 : 1;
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

  update(dt: number, freeLookHeld: boolean, planePos: Vector3, planeQuat: Quaternion, eye: Vector3): void {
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

    if (this.mode === 'chase') {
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
}
