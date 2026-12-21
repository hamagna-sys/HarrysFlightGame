import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { AMMO_BELTS, type AmmoBeltId } from '../aircraft/loadouts';
import type { HitZone } from '../aircraft/model/contract';
import { GRAVITY, type GroundProvider } from '../flight/FlightModel';
import type { Combatant } from './Combatant';
import { segmentHits } from './HitBoxes';

/** How long a round flies before it's dropped (about 1.2 km). */
const LIFETIME = 2.2;
/** Simple air drag on rounds, 1/s. */
const DRAG = 0.25;
/** Drawn length of a tracer streak, seconds of flight. */
const STREAK = 0.022;
const MAX_BULLETS = 4800;
/** Max distance (m) a round can travel inside a hollow fuselage to hit a nested vital component. */
const MAX_FUSELAGE_PENETRATION = 2.2;
/** Damage split when a round pierces the fuselage skin into a nested fuel/pilot/gunner/engine box. */
const FUSELAGE_PIERCE_SKIN_SCALE = 0.35;
const FUSELAGE_PIERCE_INNER_SCALE = 0.75;
const INTERNAL_ZONES: ReadonlySet<HitZone> = new Set(['fuel', 'pilot', 'gunner', 'engine']);

export interface Bullet {
  position: Vector3;
  velocity: Vector3;
  previous: Vector3;
  age: number;
  owner: Combatant;
  damage: number;
  ammoBelt: AmmoBeltId;
}

export interface BulletHit {
  target: Combatant;
  zone: HitZone;
  engineIndex?: number;
  gunnerIndex?: number;
  point: Vector3;
  bullet: Bullet;
  /** Effective damage dealt to this zone (may be attenuated when penetrating fuselage skin). */
  damage: number;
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
  private readonly beltColors: Record<AmmoBeltId, Color>;

  constructor() {
    this.beltColors = {
      universal: this.playerColor,
      ap: AMMO_BELTS.ap.tracerColor !== undefined ? new Color(AMMO_BELTS.ap.tracerColor) : this.playerColor,
      incendiary:
        AMMO_BELTS.incendiary.tracerColor !== undefined
          ? new Color(AMMO_BELTS.incendiary.tracerColor)
          : this.playerColor,
    };
    const material = new MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false });
    this.mesh = new InstancedMesh(new BoxGeometry(1, 1, 1).translate(0, 0, 0.5), material, MAX_BULLETS);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, this.playerColor);
  }

  spawn(
    position: Vector3,
    velocity: Vector3,
    owner: Combatant,
    damage: number,
    ammoBelt: AmmoBeltId = 'universal',
  ): void {
    if (this.bullets.length >= MAX_BULLETS) return;
    const b = this.pool.pop() ?? {
      position: new Vector3(),
      velocity: new Vector3(),
      previous: new Vector3(),
      age: 0,
      owner,
      damage,
      ammoBelt,
    };
    b.position.copy(position);
    b.previous.copy(position);
    b.velocity.copy(velocity);
    b.age = 0;
    b.owner = owner;
    b.damage = damage;
    b.ammoBelt = ammoBelt;
    this.bullets.push(b);
  }

  clear(): void {
    this.pool.push(...this.bullets);
    this.bullets.length = 0;
  }

  /**
   * Move every round one step and test it against the aircraft, optional ground targets, and terrain.
   * Returns the aircraft hits this step (rounds that hit anything are removed); `onGround` is told where rounds hit the ground.
   */
  step(
    dt: number,
    targets: readonly Combatant[],
    ground: GroundProvider | null,
    onGround?: (p: Vector3) => void,
    testGroundTarget?: (bullet: Bullet) => boolean,
  ): BulletHit[] {
    const hits: BulletHit[] = [];
    const playerTargets: Combatant[] = [];
    const enemyTargets: Combatant[] = [];
    for (let j = 0; j < targets.length; j++) {
      const t = targets[j];
      if (t.fm.crashReason) continue;
      if (t.team === 'player') playerTargets.push(t);
      else enemyTargets.push(t);
    }
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.previous.copy(b.position);
      b.velocity.y -= GRAVITY * dt;
      b.velocity.multiplyScalar(1 - DRAG * dt);
      b.position.addScaledVector(b.velocity, dt);
      b.age += dt;

      const opposing = b.owner.team === 'player' ? enemyTargets : playerTargets;
      let gone = b.age > LIFETIME;
      if (!gone && this.testTargets(b, opposing, dt, hits)) {
        gone = true;
      } else if (!gone && testGroundTarget?.(b)) {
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

  private testTargets(b: Bullet, targets: readonly Combatant[], dt: number, out: BulletHit[]): boolean {
    const segLen = b.velocity.length() * dt;
    for (const t of targets) {
      if (t === b.owner) continue;
      const fm = t.fm;
      // Broad phase: is the segment anywhere near the aircraft?
      if (b.position.distanceTo(fm.position) > t.radius + segLen + 2) continue;
      // Into the target's frame, allowing for how far it moved this step.
      _targetPrev.copy(fm.position).addScaledVector(fm.velocity, -dt);
      _qInv.copy(fm.orientation).invert();
      _a.copy(b.previous).sub(_targetPrev).applyQuaternion(_qInv);
      _b.copy(b.position).sub(fm.position).applyQuaternion(_qInv);
      const rayHits = segmentHits(t.hitBoxes, _a, _b);
      if (rayHits.length === 0) continue;

      const first = rayHits[0];
      const localSegLen = _a.distanceTo(_b);
      // Hollow fuselage skin does not stop rifle rounds from reaching internal fuel, crew, or engine boxes.
      const inner =
        first.zone === 'fuselage'
          ? rayHits.find(
              (h, idx) =>
                idx > 0 &&
                INTERNAL_ZONES.has(h.zone) &&
                (h.t - first.t) * localSegLen <= MAX_FUSELAGE_PENETRATION,
            )
          : undefined;

      if (inner) {
        out.push({
          target: t,
          zone: first.zone,
          engineIndex: first.engineIndex,
          gunnerIndex: first.gunnerIndex,
          point: new Vector3().lerpVectors(b.previous, b.position, first.t),
          bullet: b,
          damage: b.damage * FUSELAGE_PIERCE_SKIN_SCALE,
        });
        out.push({
          target: t,
          zone: inner.zone,
          engineIndex: inner.engineIndex,
          gunnerIndex: inner.gunnerIndex,
          point: new Vector3().lerpVectors(b.previous, b.position, inner.t),
          bullet: b,
          damage: b.damage * FUSELAGE_PIERCE_INNER_SCALE,
        });
      } else {
        out.push({
          target: t,
          zone: first.zone,
          engineIndex: first.engineIndex,
          gunnerIndex: first.gunnerIndex,
          point: new Vector3().lerpVectors(b.previous, b.position, first.t),
          bullet: b,
          damage: b.damage,
        });
      }
      return true;
    }
    return false;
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
      this.mesh.setColorAt(i, b.owner.team === 'player' ? this.beltColors[b.ammoBelt] : this.enemyColor);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
