import { BoxGeometry, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three';
import type { Aircraft } from '../aircraft/Aircraft';
import type { GroundProvider } from '../flight/FlightModel';
import type { Effects } from './Effects';

const GRAVITY = 9.81;
const MAX_PIECES = 80;

export interface DebrisPiece {
  mesh: Object3D;
  position: Vector3;
  velocity: Vector3;
  orientation: Quaternion;
  angularVelocity: Vector3;
  radius: number;
  age: number;
  life: number;
  smoking: boolean;
  burning: boolean;
  /** True for the main fuselage wreck of the player, so the camera can follow it. */
  isPlayerWreck: boolean;
  rested: boolean;
}

const _dq = new Quaternion();
const _axis = new Vector3();
const _v = new Vector3();
const _offset = new Vector3();

/** Sample dominant primary & accent colours from an aircraft model so its debris matches its paint. */
function sampleColours(root: Object3D): { primary: number; secondary: number } {
  const counts = new Map<number, number>();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m instanceof MeshStandardMaterial && !m.transparent) {
        const hex = m.color.getHex();
        // Skip pure white (vertex-colour carrier) and near-black steel/tyres.
        if (hex === 0xffffff || hex < 0x262626) continue;
        counts.set(hex, (counts.get(hex) ?? 0) + 1);
      }
    }
  });
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return {
    primary: sorted[0]?.[0] ?? 0x57553a,
    secondary: sorted[1]?.[0] ?? 0x7b5530,
  };
}

function flatMat(hex: number, extra: { roughness?: number; metalness?: number } = {}): MeshStandardMaterial {
  return new MeshStandardMaterial({ color: new Color(hex), flatShading: true, roughness: 0.85, metalness: 0.08, ...extra });
}

/**
 * Physical tumbling debris & crash-breakup system.
 * Handles both shot-off combat parts (ailerons, wingtips, rudder) and full airframe
 * breakups on crash (snapped wings, crumpled fuselage wreck sliding/cartwheeling along
 * the ground, detached tail, shattered prop blades, rolling wheels, and wood/fabric shards).
 */
export class DebrisSystem {
  readonly group = new Group();
  readonly pieces: DebrisPiece[] = [];
  private emitClock = 0;

  constructor() {
    this.group.name = 'debris';
  }

  /** Spawn one tumbling rigid-body debris piece. */
  spawn(opts: {
    mesh: Object3D;
    position: Vector3;
    velocity: Vector3;
    orientation?: Quaternion;
    angularVelocity: Vector3;
    radius?: number;
    life?: number;
    smoking?: boolean;
    burning?: boolean;
    isPlayerWreck?: boolean;
  }): DebrisPiece {
    // Cap active pieces by evicting the oldest non-player-wreck piece.
    if (this.pieces.length >= MAX_PIECES) {
      const idx = this.pieces.findIndex((p) => !p.isPlayerWreck);
      if (idx >= 0) {
        this.group.remove(this.pieces[idx].mesh);
        this.pieces.splice(idx, 1);
      }
    }
    const piece: DebrisPiece = {
      mesh: opts.mesh,
      position: opts.position.clone(),
      velocity: opts.velocity.clone(),
      orientation: (opts.orientation ?? new Quaternion()).clone(),
      angularVelocity: opts.angularVelocity.clone(),
      radius: opts.radius ?? 0.35,
      age: 0,
      life: opts.life ?? 9,
      smoking: opts.smoking ?? false,
      burning: opts.burning ?? false,
      isPlayerWreck: opts.isPlayerWreck ?? false,
      rested: false,
    };
    piece.mesh.position.copy(piece.position);
    piece.mesh.quaternion.copy(piece.orientation);
    this.group.add(piece.mesh);
    this.pieces.push(piece);
    return piece;
  }

  /** Spawn a broken wingtip / wing-panel chunk + splinters when a wing is shot off in mid-air. */
  spawnWingBreak(aircraft: Aircraft, side: number, rng: () => number = Math.random): void {
    const { primary, secondary } = sampleColours(aircraft.model.root);
    const pos = aircraft.renderPosition;
    const ori = aircraft.renderOrientation;
    const vel = aircraft.fm.velocity;
    const halfSpan = aircraft.model.size.wingspan * 0.5;

    // Broken outer wing section tumbling outward and upward.
    const wingMesh = new Mesh(new BoxGeometry(halfSpan * 0.65, 0.09, 1.15), flatMat(primary));
    _offset.set(side * halfSpan * 0.6, 0.25, 0.1).applyQuaternion(ori).add(pos);
    const kick = new Vector3(side * (6 + rng() * 5), 3 + rng() * 4, (rng() - 0.5) * 4).applyQuaternion(ori);
    this.spawn({
      mesh: wingMesh,
      position: _offset,
      velocity: vel.clone().multiplyScalar(0.8).add(kick),
      orientation: ori,
      angularVelocity: new Vector3((rng() - 0.5) * 8, (rng() - 0.5) * 6, -side * (5 + rng() * 5)),
      radius: 0.45,
      life: 10,
      smoking: true,
    });

    // Wood/fabric splinters.
    for (let i = 0; i < 4; i++) {
      const shard = new Mesh(new BoxGeometry(0.12 + rng() * 0.35, 0.04, 0.18 + rng() * 0.45), flatMat(i % 2 ? primary : secondary));
      _offset.set(side * (1.2 + rng() * 2.2), (rng() - 0.5) * 0.6, (rng() - 0.5) * 0.8).applyQuaternion(ori).add(pos);
      this.spawn({
        mesh: shard,
        position: _offset,
        velocity: vel.clone().multiplyScalar(0.75).add(new Vector3((rng() - 0.5) * 14, rng() * 8, (rng() - 0.5) * 14)),
        angularVelocity: new Vector3((rng() - 0.5) * 16, (rng() - 0.5) * 16, (rng() - 0.5) * 16),
        radius: 0.15,
        life: 5,
      });
    }
  }

  /**
   * Break an aircraft apart on ground/water impact with physical sliding, cartwheeling,
   * snapped wings, detached tail, shattered prop blades, collapsing wheels, and fire/smoke.
   */
  shatterAircraft(
    aircraft: Aircraft,
    isPlayer: boolean,
    effects?: Effects,
    rng: () => number = Math.random,
  ): DebrisPiece {
    const { primary, secondary } = sampleColours(aircraft.model.root);
    const pos = aircraft.fm.position.clone();
    const ori = aircraft.fm.orientation.clone();
    const vel = aircraft.fm.velocity.clone();
    const speed = vel.length();
    const span = aircraft.model.size.wingspan;
    const len = aircraft.model.size.length;

    // Hide intact aircraft model; the physical wreck replaces it.
    aircraft.model.root.visible = false;

    const r = () => rng() - 0.5;
    const highSpeed = speed > 26;
    // Keep horizontal momentum so the wreck slides & cartwheels along the ground; pop upward slightly on impact.
    const baseVel = new Vector3(vel.x * 0.65, Math.max(2.5, Math.abs(vel.y) * 0.35 + 2.5), vel.z * 0.65);

    // 1. Main crumpled fuselage wreck (slides, cartwheels, burns & smokes).
    const fuseGroup = new Group();
    const hull = new Mesh(new BoxGeometry(0.85, 0.85, len * 0.55), flatMat(primary));
    const nose = new Mesh(new CylinderGeometry(0.38, 0.44, 0.65, 8).rotateX(Math.PI / 2), flatMat(0x3a3a3a, { metalness: 0.5 }));
    nose.position.z = -len * 0.28;
    const scorch = new Mesh(new BoxGeometry(0.9, 0.3, len * 0.3), flatMat(0x1f1c19));
    scorch.position.y = 0.32;
    fuseGroup.add(hull, nose, scorch);

    const mainWreck = this.spawn({
      mesh: fuseGroup,
      position: pos.clone().add(new Vector3(0, 0.45, 0)),
      velocity: baseVel.clone(),
      orientation: ori,
      angularVelocity: new Vector3(r() * 5, r() * 6, (r() > 0 ? 1 : -1) * (3 + rng() * 4)),
      radius: 0.55,
      life: isPlayer ? 60 : 12,
      smoking: true,
      burning: highSpeed || rng() < 0.65,
      isPlayerWreck: isPlayer,
    });

    // 2. Left & right snapped wing sections.
    for (const s of [-1, 1]) {
      const wing = new Mesh(new BoxGeometry(span * 0.44, 0.1, 1.25), flatMat(primary));
      _offset.set(s * span * 0.28, 0.35, 0).applyQuaternion(ori).add(pos);
      const wingVel = baseVel.clone().add(new Vector3(s * (4 + rng() * 6) + r() * 4, 3 + rng() * 5, r() * 6));
      this.spawn({
        mesh: wing,
        position: _offset,
        velocity: wingVel,
        orientation: ori,
        angularVelocity: new Vector3(r() * 8, r() * 7, -s * (4 + rng() * 5)),
        radius: 0.4,
        life: isPlayer ? 40 : 10,
        smoking: highSpeed && s > 0,
      });
    }

    // 3. Detached tail section.
    const tailGroup = new Group();
    tailGroup.add(new Mesh(new BoxGeometry(2.4, 0.06, 0.75), flatMat(primary)));
    const fin = new Mesh(new BoxGeometry(0.06, 0.85, 0.7), flatMat(secondary));
    fin.position.y = 0.42;
    tailGroup.add(fin);
    _offset.set(0, 0.2, len * 0.42).applyQuaternion(ori).add(pos);
    this.spawn({
      mesh: tailGroup,
      position: _offset,
      velocity: baseVel.clone().multiplyScalar(0.8).add(new Vector3(r() * 7, 3 + rng() * 5, r() * 7)),
      orientation: ori,
      angularVelocity: new Vector3(r() * 9, r() * 9, r() * 9),
      radius: 0.38,
      life: isPlayer ? 35 : 9,
    });

    // 4. Two shattered wooden propeller blades.
    const woodMat = flatMat(0x7b5530);
    for (const s of [-1, 1]) {
      const blade = new Mesh(new BoxGeometry(0.16, 1.05, 0.045), woodMat);
      _offset.set(s * 0.3, 0.1, -len * 0.32).applyQuaternion(ori).add(pos);
      this.spawn({
        mesh: blade,
        position: _offset,
        velocity: baseVel.clone().add(new Vector3(s * (5 + rng() * 8), 5 + rng() * 7, r() * 8)),
        angularVelocity: new Vector3(r() * 20, r() * 20, r() * 20),
        radius: 0.18,
        life: 8,
      });
    }

    // 5. Two collapsed undercarriage wheels rolling away.
    const tyreMat = flatMat(0x232323);
    for (const s of [-1, 1]) {
      const wheel = new Mesh(new CylinderGeometry(0.32, 0.32, 0.1, 10).rotateZ(Math.PI / 2), tyreMat);
      _offset.set(s * 0.75, -0.5, -0.5).applyQuaternion(ori).add(pos);
      this.spawn({
        mesh: wheel,
        position: _offset,
        velocity: baseVel.clone().add(new Vector3(s * (3 + rng() * 5), 2 + rng() * 4, r() * 5)),
        angularVelocity: new Vector3(12 + rng() * 8, r() * 4, r() * 4),
        radius: 0.32,
        life: 12,
      });
    }

    // 6. Splintered wood & fabric shards.
    for (let i = 0; i < 8; i++) {
      const shard = new Mesh(
        new BoxGeometry(0.15 + rng() * 0.45, 0.05, 0.2 + rng() * 0.55),
        flatMat(i % 3 === 0 ? 0x7b5530 : i % 2 === 0 ? primary : secondary),
      );
      this.spawn({
        mesh: shard,
        position: pos.clone().add(new Vector3(r() * 1.5, 0.4 + rng() * 0.8, r() * 1.5)),
        velocity: baseVel.clone().add(new Vector3(r() * 16, 4 + rng() * 9, r() * 16)),
        angularVelocity: new Vector3(r() * 18, r() * 18, r() * 18),
        radius: 0.14,
        life: 7,
      });
    }

    // Impact effects: fireball on hard crash, dust + sparks on gentler crash.
    if (effects) {
      if (highSpeed) {
        effects.explode(pos);
      } else {
        for (let i = 0; i < 14; i++) effects.emit('dust', pos);
        for (let i = 0; i < 8; i++) effects.emit('spark', pos);
        for (let i = 0; i < 6; i++) effects.emit('blackSmoke', pos);
      }
    }

    return mainWreck;
  }

  /** Position of the player's sliding/cartwheeling main wreck (null if not crashed). */
  playerWreckPosition(): Vector3 | null {
    const w = this.pieces.find((p) => p.isPlayerWreck);
    return w ? w.position : null;
  }

  /** Step rigid-body physics, ground bounce/sliding, and wreck smoke/fire. */
  update(dt: number, ground: GroundProvider, effects?: Effects): void {
    this.emitClock += dt;
    const emitTick = this.emitClock >= 1 / 18;
    if (emitTick) this.emitClock %= 1 / 18;

    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.group.remove(p.mesh);
        this.pieces.splice(i, 1);
        continue;
      }

      if (!p.rested) {
        p.velocity.y -= GRAVITY * dt;
        // Mild aerodynamic drag.
        p.velocity.multiplyScalar(1 - Math.min(0.5, 0.18 * dt));
        p.position.addScaledVector(p.velocity, dt);

        const omega = p.angularVelocity.length();
        if (omega > 1e-4) {
          _axis.copy(p.angularVelocity).divideScalar(omega);
          _dq.setFromAxisAngle(_axis, omega * dt);
          p.orientation.premultiply(_dq).normalize();
        }

        const gy = ground.heightAt(p.position.x, p.position.z) + p.radius;
        if (p.position.y <= gy) {
          p.position.y = gy;
          const onWater = ground.isWater(p.position.x, p.position.z);
          if (onWater) {
            if (Math.abs(p.velocity.y) > 2 && effects) effects.emit('vapour', p.position);
            p.velocity.multiplyScalar(0.45);
            p.velocity.y = Math.max(0, -p.velocity.y * 0.1);
            p.angularVelocity.multiplyScalar(0.5);
          } else {
            const impact = -p.velocity.y;
            if (impact > 3.5 && effects) effects.emit('dust', p.position);
            p.velocity.y = impact > 1.8 ? impact * 0.24 : 0;
            // Ground sliding friction + cartwheel tumble torque.
            const friction = Math.exp(-3.2 * dt);
            p.velocity.x *= friction;
            p.velocity.z *= friction;
            if (Math.hypot(p.velocity.x, p.velocity.z) > 2.5) {
              p.angularVelocity.multiplyScalar(Math.exp(-1.8 * dt));
              if (emitTick && effects && p.radius >= 0.35) effects.emit('dust', p.position);
            } else {
              p.angularVelocity.multiplyScalar(Math.exp(-5.0 * dt));
            }
          }
          if (p.velocity.lengthSq() < 0.08 && p.angularVelocity.lengthSq() < 0.08) {
            p.velocity.set(0, 0, 0);
            p.angularVelocity.set(0, 0, 0);
            p.rested = true;
          }
        }
        p.mesh.position.copy(p.position);
        p.mesh.quaternion.copy(p.orientation);
      }

      // Wreck smoke & fire trail.
      if (emitTick && effects && p.age < Math.min(p.life - 1, 20)) {
        _v.set(0, 0.3, 0).add(p.position);
        if (p.burning) {
          effects.emit('fire', _v);
          effects.emit('blackSmoke', _v);
        } else if (p.smoking) {
          effects.emit('blackSmoke', _v);
        }
      }
    }
  }

  clear(): void {
    for (const p of this.pieces) this.group.remove(p.mesh);
    this.pieces.length = 0;
  }
}
