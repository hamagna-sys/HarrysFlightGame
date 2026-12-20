import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import type { HitZone } from '../aircraft/model/contract';
import { GRAVITY, type GroundProvider } from '../flight/FlightModel';
import type { Combatant } from './Combatant';
import { segmentHit } from './HitBoxes';

/** How long a round flies before it's dropped (about 1.2 km). */
const LIFETIME = 2.2;
/** Simple air drag on rounds, 1/s. */
const DRAG = 0.25;
/** Drawn length of a tracer streak, seconds of flight. */
const STREAK = 0.022;
const MAX_BULLETS = 2400;

export interface Bullet {
  position: Vector3;
  velocity: Vector3;
  previous: Vector3;
  age: number;
  owner: Combatant;
  damage: number;
}

export interface BulletHit {
  target: Combatant;
  zone: HitZone;
  engineIndex?: number;
  gunnerIndex?: number;
  point: Vector3;
  bullet: Bullet;
}

const _a = new Vector3();
const _b = new Vector3();
const _targetPrev = new Vector3();
const _qInv = new Quaternion();
const _m = new Matrix4();
const _q = new Quaternion();
const _s = new Vector3();
const _fwd = new Vector3(0, 0, -1);
const _dir = new Vector3();

/** Every round in the air: simple ballistics, hits against aircraft boxes, drawn as tracers. */
export class BulletSystem {
  readonly bullets: Bullet[] = [];
  private readonly pool: Bullet[] = [];
  readonly mesh: InstancedMesh;
  private readonly playerColor = new Color(0xffd23a);
  private readonly enemyColor = new Color(0xff4a2a);

  constructor() {
    const material = new MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false });
    this.mesh = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0, 0.5), material, MAX_BULLETS);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, this.playerColor);
  }

  spawn(position: Vector3, velocity: Vector3, owner: Combatant, damage: number): void {
    if (this.bullets.length >= MAX_BULLETS) return;
    const b = this.pool.pop() ?? {
      position: new Vector3(),
      velocity: new Vector3(),
      previous: new Vector3(),
      age: 0,
      owner,
      damage,
    };
    b.position.copy(position);
    b.previous.copy(position);
    b.velocity.copy(velocity);
    b.age = 0;
    b.owner = owner;
    b.damage = damage;
    this.bullets.push(b);
  }

  clear(): void {
    this.pool.push(...this.bullets);
    this.bullets.length = 0;
  }

  /**
   * Move every round one step and test it against the aircraft.
   * Returns the hits this step (rounds that hit are removed); `onGround` is told where rounds hit the ground.
   */
  step(dt: number, targets: readonly Combatant[], ground: GroundProvider | null, onGround?: (p: Vector3) => void): BulletHit[] {
    const hits: BulletHit[] = [];
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.previous.copy(b.position);
      b.velocity.y -= GRAVITY * dt;
      b.velocity.multiplyScalar(1 - DRAG * dt);
      b.position.addScaledVector(b.velocity, dt);
      b.age += dt;

      let gone = b.age > LIFETIME;
      const hit = gone ? null : this.testTargets(b, targets, dt);
      if (hit) {
        hits.push(hit);
        gone = true;
      } else if (!gone && ground) {
        const h = ground.heightAt(b.position.x, b.position.z);
        if (b.position.y < h) {
          onGround?.(_a.set(b.position.x, h, b.position.z));
          gone = true;
        }
      }
      if (gone) {
        this.bullets[i] = this.bullets[this.bullets.length - 1];
        this.bullets.pop();
        this.pool.push(b);
      }
    }
    return hits;
  }

  private testTargets(b: Bullet, targets: readonly Combatant[], dt: number): BulletHit | null {
    const segLen = b.velocity.length() * dt;
    for (const t of targets) {
      if (t === b.owner || t.team === b.owner.team || t.fm.crashReason) continue;
      const fm = t.fm;
      // Broad phase: is the segment anywhere near the aircraft?
      if (b.position.distanceTo(fm.position) > t.radius + segLen + 2) continue;
      // Into the target's frame, allowing for how far it moved this step.
      _targetPrev.copy(fm.position).addScaledVector(fm.velocity, -dt);
      _qInv.copy(fm.orientation).invert();
      _a.copy(b.previous).sub(_targetPrev).applyQuaternion(_qInv);
      _b.copy(b.position).sub(fm.position).applyQuaternion(_qInv);
      const hit = segmentHit(t.hitBoxes, _a, _b);
      if (hit) {
        const point = new Vector3().lerpVectors(b.previous, b.position, hit.t);
        return { target: t, zone: hit.zone, engineIndex: hit.engineIndex, gunnerIndex: hit.gunnerIndex, point, bullet: b };
      }
    }
    return null;
  }

  /** Update the tracer instances (call once per frame). */
  sync(): void {
    const n = this.bullets.length;
    for (let i = 0; i < n; i++) {
      const b = this.bullets[i];
      const speed = b.velocity.length();
      _dir.copy(b.velocity).divideScalar(-speed); // streak trails behind the round
      _q.setFromUnitVectors(_fwd.set(0, 0, 1), _dir);
      // Thin at the muzzle so it doesn't fill the cockpit view, fattening with range so it stays visible.
      const w = 0.08 + Math.min(b.age, 1.5) * 1.1;
      _s.set(w, w, Math.min(speed * STREAK, speed * b.age + 0.5));
      _m.compose(b.position, _q, _s);
      this.mesh.setMatrixAt(i, _m);
      this.mesh.setColorAt(i, b.owner.team === 'player' ? this.playerColor : this.enemyColor);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
