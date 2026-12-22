import {
  CylinderGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { BombSpec } from '../aircraft/types';
import { GRAVITY, type GroundProvider } from '../flight/FlightModel';
import type { Combatant, Team } from './Combatant';
import type { Effects } from './Effects';
import type { DestroyedUnitInfo, GroundTargetSystem } from './GroundTargets';

/** Light aerodynamic drag on falling bombs (1/s). */
export const BOMB_DRAG = 0.04;
const MAX_BOMBS = 128;
const MAX_FLIGHT_TIME = 45;

export interface FallingBomb {
  position: Vector3;
  velocity: Vector3;
  age: number;
  owner: Combatant;
  blastRadius: number;
  blastDamage: number;
}

export interface BombImpact {
  point: Vector3;
  owner: Combatant;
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
}

const _m = new Matrix4();
const _q = new Quaternion();
const _s = new Vector3(1, 1, 1);
const _dir = new Vector3();
const _up = new Vector3(0, 1, 0);
const _p = new Vector3();
const _v = new Vector3();
const _prev = new Vector3();
const _drift = new Vector3();

/**
 * Predict where a bomb released at `origin` with `velocity` will hit the terrain.
 * Uses the same gravity + drag integration as `BombSystem.step` so the bomb sight matches reality.
 */
export function predictBombImpact(
  origin: Vector3,
  velocity: Vector3,
  ground: GroundProvider,
  out = new Vector3(),
): Vector3 | null {
  _p.copy(origin);
  _v.copy(velocity);
  const dt = 0.08;
  const maxSteps = Math.ceil(MAX_FLIGHT_TIME / dt);
  if (_p.y <= ground.heightAt(_p.x, _p.z) + 0.5) return null;

  for (let i = 0; i < maxSteps; i++) {
    _prev.copy(_p);
    _v.y -= GRAVITY * dt;
    _v.multiplyScalar(1 - BOMB_DRAG * dt);
    _p.addScaledVector(_v, dt);

    const h = ground.heightAt(_p.x, _p.z);
    if (_p.y <= h) {
      // Linearly interpolate the final crossing for a steady crosshair.
      const hPrev = ground.heightAt(_prev.x, _prev.z);
      const d0 = _prev.y - hPrev;
      const d1 = _p.y - h;
      const t = d0 - d1 > 1e-5 ? Math.max(0, Math.min(1, d0 / (d0 - d1))) : 1;
      out.lerpVectors(_prev, _p, t);
      out.y = ground.heightAt(out.x, out.z);
      return out;
    }
  }
  return null;
}

/** Falling bombs in the air: simple ballistics, terrain/target detonation, and 3D instanced rendering. */
export class BombSystem {
  readonly bombs: FallingBomb[] = [];
  readonly mesh: InstancedMesh;

  constructor() {
    // Elongated bomb casing aligned along +Y (we orient +Y opposite velocity so nose points down flight path).
    const geo = new CylinderGeometry(0.14, 0.24, 1.35, 7);
    const mat = new MeshStandardMaterial({ color: 0x353b38, roughness: 0.65, metalness: 0.35, flatShading: true });
    this.mesh = new InstancedMesh(geo, mat, MAX_BOMBS);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  spawn(position: Vector3, velocity: Vector3, owner: Combatant, spec: BombSpec): void {
    if (this.bombs.length >= MAX_BOMBS) return;
    this.bombs.push({
      position: position.clone(),
      velocity: velocity.clone(),
      age: 0,
      owner,
      blastRadius: spec.blastRadius,
      blastDamage: spec.blastDamage,
    });
  }

  clear(): void {
    this.bombs.length = 0;
    this.mesh.count = 0;
  }

  step(
    dt: number,
    ground: GroundProvider,
    groundTargets: GroundTargetSystem,
    effects: Effects,
  ): BombImpact[] {
    const impacts: BombImpact[] = [];
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      _prev.copy(b.position);
      b.velocity.y -= GRAVITY * dt;
      b.velocity.multiplyScalar(1 - BOMB_DRAG * dt);
      b.position.addScaledVector(b.velocity, dt);
      b.age += dt;

      const directHit = groundTargets.checkDirectBombHit(_prev, b.position, b.owner.team);
      const h = ground.heightAt(b.position.x, b.position.z);
      const hitGround = !directHit && b.position.y <= h;
      if (directHit || hitGround || b.age >= MAX_FLIGHT_TIME) {
        if (directHit || hitGround) {
          const impactPoint = directHit ? directHit.clone() : new Vector3(b.position.x, h, b.position.z);
          // Big bomb blast visual: fireball, dark smoke plume, and kicked-up dirt.
          effects.explode(impactPoint);
          for (let k = 0; k < 6; k++) {
            _drift.set((Math.random() - 0.5) * 18, 8 + Math.random() * 14, (Math.random() - 0.5) * 18);
            effects.emit('blackSmoke', impactPoint, _drift);
            effects.emit('dust', impactPoint, _drift);
          }
          const blast = groundTargets.applyBlast(impactPoint, b.blastRadius, b.blastDamage, effects, b.owner.team);
          impacts.push({
            point: impactPoint,
            owner: b.owner,
            ...blast,
          });
        }
        this.bombs[i] = this.bombs[this.bombs.length - 1];
        this.bombs.pop();
      }
    }
    return impacts;
  }

  sync(): void {
    const n = this.bombs.length;
    this.mesh.count = n;
    for (let i = 0; i < n; i++) {
      const b = this.bombs[i];
      if (b.velocity.lengthSq() > 1e-4) {
        _dir.copy(b.velocity).normalize().negate();
        _q.setFromUnitVectors(_up, _dir);
      } else {
        _q.identity();
      }
      _m.compose(b.position, _q, _s);
      this.mesh.setMatrixAt(i, _m);
    }
    if (n > 0) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
