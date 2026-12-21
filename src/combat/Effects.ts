import { Color, DynamicDrawUsage, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';

const MAX_PUFFS = 4500;

interface Puff {
  position: Vector3;
  velocity: Vector3;
  age: number;
  life: number;
  size0: number;
  size1: number;
  color: Color;
  /** Darkens towards this colour as it ages (fire turning to smoke). */
  fade: Color | null;
}

export type PuffKind = 'smoke' | 'blackSmoke' | 'fire' | 'spark' | 'dust' | 'explosion' | 'vapour';

const COLORS = {
  smoke: new Color(0x8a8a88),
  blackSmoke: new Color(0x45403b),
  fire: new Color(0xffa23a),
  spark: new Color(0xfff0a0),
  dust: new Color(0x8a7a58),
  vapour: new Color(0xe8ecef),
};

const _m = new Matrix4();
const _q = new Quaternion();
const _s = new Vector3();
const _c = new Color();
const _v = new Vector3();

/** Smoke, fire, sparks and dust: little low-poly blobs that grow, drift and vanish. */
export class Effects {
  readonly mesh: InstancedMesh;
  private readonly puffs: Puff[] = [];
  private readonly pool: Puff[] = [];
  private seed = 1;

  constructor() {
    const material = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
    this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 0), material, MAX_PUFFS);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, COLORS.smoke);
  }

  private rand(): number {
    // Cheap deterministic noise so effects don't need Math.random.
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** One puff at `p`, drifting with `drift` (m/s). */
  emit(kind: PuffKind, p: Vector3, drift?: Vector3): void {
    if (this.puffs.length >= MAX_PUFFS) return;
    const puff = this.pool.pop() ?? {
      position: new Vector3(),
      velocity: new Vector3(),
      age: 0,
      life: 1,
      size0: 1,
      size1: 1,
      color: new Color(),
      fade: null,
    };
    const r = () => this.rand() - 0.5;
    puff.position.copy(p);
    puff.velocity.set(r(), r(), r());
    puff.age = 0;
    puff.fade = null;
    switch (kind) {
      case 'smoke':
        puff.life = 1.8;
        puff.size0 = 0.3;
        puff.size1 = 1.6;
        puff.color.copy(COLORS.smoke);
        puff.velocity.multiplyScalar(2).y += 1.5;
        break;
      case 'blackSmoke':
        puff.life = 3.5;
        puff.size0 = 0.6;
        puff.size1 = 3.2;
        puff.color.copy(COLORS.blackSmoke);
        puff.velocity.multiplyScalar(2).y += 2;
        break;
      case 'fire':
        puff.life = 0.6;
        puff.size0 = 1.5;
        puff.size1 = 0.5;
        puff.color.copy(COLORS.fire);
        puff.fade = COLORS.blackSmoke;
        puff.velocity.multiplyScalar(3);
        break;
      case 'spark':
        puff.life = 0.18;
        puff.size0 = 0.35;
        puff.size1 = 0.05;
        puff.color.copy(COLORS.spark);
        puff.velocity.multiplyScalar(20);
        break;
      case 'dust':
        puff.life = 1.2;
        puff.size0 = 0.4;
        puff.size1 = 1.8;
        puff.color.copy(COLORS.dust);
        puff.velocity.multiplyScalar(3).y += 3;
        break;
      case 'vapour':
        puff.life = 1.1;
        puff.size0 = 0.15;
        puff.size1 = 0.9;
        puff.color.copy(COLORS.vapour);
        puff.velocity.multiplyScalar(0.6);
        break;
      case 'explosion':
        puff.life = 1.4;
        puff.size0 = 2;
        puff.size1 = 7;
        puff.color.copy(COLORS.fire);
        puff.fade = COLORS.blackSmoke;
        puff.velocity.multiplyScalar(18).y += 4;
        break;
    }
    if (drift) puff.velocity.add(drift);
    this.puffs.push(puff);
  }

  /** A fireball where an aircraft hit the ground. */
  explode(p: Vector3): void {
    for (let i = 0; i < 26; i++) this.emit('explosion', p);
    for (let i = 0; i < 14; i++) this.emit('blackSmoke', _v.copy(p).add(_v.set(0, 2, 0)));
  }

  clear(): void {
    this.pool.push(...this.puffs);
    this.puffs.length = 0;
  }

  /** @param camera puffs right next to it shrink away, so your own smoke doesn't blind the chase view. */
  update(dt: number, camera?: Vector3): void {
    let n = 0;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.puffs[i] = this.puffs[this.puffs.length - 1];
        this.puffs.pop();
        this.pool.push(p);
        continue;
      }
      p.velocity.multiplyScalar(1 - Math.min(1, 1.5 * dt));
      p.position.addScaledVector(p.velocity, dt);
    }
    for (const p of this.puffs) {
      const t = p.age / p.life;
      // Grow, then shrink away at the very end instead of popping out.
      let size = (p.size0 + (p.size1 - p.size0) * t) * Math.min(1, (1 - t) * 4);
      if (camera) size *= Math.min(1, Math.max(0, (p.position.distanceTo(camera) - 3) / 12));
      _s.setScalar(Math.max(size, 0.001));
      _q.set(0, 0, 0, 1);
      _m.compose(p.position, _q, _s);
      this.mesh.setMatrixAt(n, _m);
      _c.copy(p.color);
      if (p.fade) _c.lerp(p.fade, t);
      this.mesh.setColorAt(n, _c);
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
