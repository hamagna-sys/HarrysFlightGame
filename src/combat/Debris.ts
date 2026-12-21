import { BoxGeometry, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three';
import type { Aircraft } from '../aircraft/Aircraft';
import type { CrashReason, GroundProvider } from '../flight/FlightModel';
import type { Effects } from './Effects';

const GRAVITY = 9.81;
const MAX_PIECES = 140;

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
const _worldPos = new Vector3();
const _worldQ = new Quaternion();

/** Sample dominant primary & accent colours from an aircraft model so splinters match its paint. */
function sampleColours(root: Object3D): { primary: number; secondary: number } {
  const counts = new Map<number, number>();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (m instanceof MeshStandardMaterial && !m.transparent) {
        const hex = m.color.getHex();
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

/** Find and detach named children inside a cloned aircraft exterior, returning them for debris spawning. */
function detachNamed(root: Object3D, pattern: RegExp): Object3D[] {
  const found: Object3D[] = [];
  root.traverse((o) => {
    if (pattern.test(o.name)) found.push(o);
  });
  for (const o of found) o.parent?.remove(o);
  return found;
}

/**
 * Physical tumbling debris & cause-aware crash breakup system.
 * Uses the actual aircraft exterior as the sliding/nosing-over wreck and detaches
 * specific parts (propeller, wheels, control surfaces, wing panels) along the
 * aircraft's actual momentum vector according to how and how hard it crashed.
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

    const wingMesh = new Mesh(new BoxGeometry(halfSpan * 0.6, 0.09, 1.1), flatMat(primary));
    _offset.set(side * halfSpan * 0.6, 0.25, 0.1).applyQuaternion(ori).add(pos);
    const kick = new Vector3(side * (4 + rng() * 3), 2 + rng() * 3, (rng() - 0.5) * 2).applyQuaternion(ori);
    this.spawn({
      mesh: wingMesh,
      position: _offset,
      velocity: vel.clone().multiplyScalar(0.85).add(kick),
      orientation: ori,
      angularVelocity: new Vector3((rng() - 0.5) * 6, (rng() - 0.5) * 4, -side * (4 + rng() * 4)),
      radius: 0.45,
      life: 10,
      smoking: true,
    });

    for (let i = 0; i < 4; i++) {
      const shard = new Mesh(new BoxGeometry(0.12 + rng() * 0.3, 0.04, 0.18 + rng() * 0.4), flatMat(i % 2 ? primary : secondary));
      _offset.set(side * (1.2 + rng() * 2.0), (rng() - 0.5) * 0.5, (rng() - 0.5) * 0.6).applyQuaternion(ori).add(pos);
      this.spawn({
        mesh: shard,
        position: _offset,
        velocity: vel.clone().multiplyScalar(0.8).add(new Vector3((rng() - 0.5) * 8, rng() * 5, (rng() - 0.5) * 8)),
        angularVelocity: new Vector3((rng() - 0.5) * 14, (rng() - 0.5) * 14, (rng() - 0.5) * 14),
        radius: 0.15,
        life: 5,
      });
    }
  }

  /**
   * Break an aircraft apart according to *how* and *how hard* it crashed:
   * - Keeps the actual aircraft exterior as the sliding/nosing-over main wreck.
   * - Detaches specific real parts (propeller, wheels, control surfaces, wing panels)
   *   carrying the plane's forward momentum instead of exploding randomly.
   */
  shatterAircraft(
    aircraft: Aircraft,
    isPlayer: boolean,
    effects?: Effects,
    rng: () => number = Math.random,
  ): DebrisPiece {
    const fm = aircraft.fm;
    const reason: CrashReason = fm.crashReason ?? 'terrain';
    const { primary, secondary } = sampleColours(aircraft.model.root);
    const pos = fm.position.clone();
    const ori = fm.orientation.clone();
    const vel = fm.velocity.clone();
    const speed = vel.length();
    const span = aircraft.model.size.wingspan;
    const len = aircraft.model.size.length;
    const bank = fm.bankAngle(); // + = right wing down, - = left wing down

    // Hide original intact aircraft; the cloned real exterior becomes the physical wreck.
    aircraft.model.root.visible = false;

    const wreckExterior = aircraft.model.exterior.clone(true);
    wreckExterior.visible = true;
    // Ensure hidden-in-cockpit pilot is visible on the exterior wreck.
    wreckExterior.traverse((o) => {
      if (o.userData.hideInCockpit) o.visible = true;
    });

    const r = () => rng() - 0.5;
    const violent = reason === 'terrain' && speed > 34;
    const onWater = reason === 'water';

    // Forward-aligned skid velocity (preserves crash direction instead of bouncing randomly).
    const fwdVel = new Vector3(vel.x * 0.72, Math.max(0.4, Math.min(3.2, Math.abs(vel.y) * 0.18)), vel.z * 0.72);
    if (onWater) {
      fwdVel.multiplyScalar(0.55);
      fwdVel.y = 0.2;
    }

    // Choose realistic angular tumble for the main wreck based on crash cause.
    const wreckSpin = new Vector3();
    if (onWater) {
      // Nose dips into the sea, gentle roll settle.
      wreckSpin.set(-1.4, r() * 0.6, bank > 0 ? -0.6 : 0.6);
    } else if (reason === 'hard-landing') {
      // Gear collapses, nose drops forward onto the grass and skids.
      wreckSpin.set(-1.8, r() * 1.2, r() * 1.0);
    } else if (reason === 'strike' && Math.abs(bank) > 0.35) {
      // Wingtip strike -> ground-loop yaw toward the struck wing!
      const struckSide = bank > 0 ? 1 : -1;
      wreckSpin.set(-0.6, -struckSide * (2.6 + rng() * 1.4), -struckSide * 1.2);
    } else if (reason === 'strike') {
      // Prop strike / nose-over -> tips forward onto its nose.
      wreckSpin.set(-2.4, r() * 0.8, r() * 0.8);
    } else if (violent) {
      // High-speed terrain impact -> skids & cartwheels forward along the crash path.
      wreckSpin.set(-2.2 + r() * 2.0, r() * 3.5, (bank >= 0 ? -1 : 1) * (2.2 + rng() * 2.2));
    } else {
      // Moderate terrain belly crash -> skids and yaws slightly.
      wreckSpin.set(-1.2, r() * 1.8, r() * 1.2);
    }

    // Helper: spawn detached real parts from the wreck clone along the aircraft's forward path.
    const ejectRealParts = (pattern: RegExp, sideKick: number, upKick: number) => {
      const parts = detachNamed(wreckExterior, pattern);
      for (const part of parts) {
        part.updateWorldMatrix(true, false);
        _worldPos.copy(part.position).applyQuaternion(ori).add(pos);
        _worldQ.copy(ori).multiply(part.quaternion);
        const localSide = part.position.x === 0 ? (r() > 0 ? 1 : -1) : Math.sign(part.position.x);
        const kick = new Vector3(localSide * sideKick + r() * 2, upKick + rng() * 2, r() * 2);
        this.spawn({
          mesh: part,
          position: _worldPos,
          velocity: fwdVel.clone().multiplyScalar(0.9 + rng() * 0.25).add(kick),
          orientation: _worldQ,
          angularVelocity: new Vector3(r() * 9, r() * 8, r() * 9),
          radius: 0.25,
          life: isPlayer ? 25 : 9,
        });
      }
    };

    // 1. Propeller always snaps on a crash: remove the intact prop and fling 2 wooden blades forward.
    detachNamed(wreckExterior, /^propeller(_\d+)?$/);
    const woodMat = flatMat(0x7b5530);
    for (const s of [-1, 1]) {
      const blade = new Mesh(new BoxGeometry(0.15, 0.95, 0.04), woodMat);
      _offset.set(s * 0.25, 0.05, -len * 0.32).applyQuaternion(ori).add(pos);
      const bladeKick = new Vector3(s * (2.5 + rng() * 3), 2.5 + rng() * 3, -2 - rng() * 3).applyQuaternion(ori);
      this.spawn({
        mesh: blade,
        position: _offset,
        velocity: fwdVel.clone().multiplyScalar(0.95).add(bladeKick),
        angularVelocity: new Vector3(r() * 16, r() * 16, r() * 16),
        radius: 0.16,
        life: 8,
      });
    }

    // 2. Cause-specific structural breakup:
    if (reason === 'hard-landing' || reason === 'terrain') {
      // Undercarriage wheels break away and roll forward along the skid path.
      const tyreMat = flatMat(0x232323);
      for (const s of [-1, 1]) {
        const wheel = new Mesh(new CylinderGeometry(0.32, 0.32, 0.1, 10).rotateZ(Math.PI / 2), tyreMat);
        _offset.set(s * 0.72, -0.8, -0.5).applyQuaternion(ori).add(pos);
        const wheelKick = new Vector3(s * (1.8 + rng() * 2), 1.0 + rng() * 1.5, -1.5).applyQuaternion(ori);
        this.spawn({
          mesh: wheel,
          position: _offset,
          velocity: fwdVel.clone().multiplyScalar(1.05).add(wheelKick),
          angularVelocity: new Vector3(12 + rng() * 6, r() * 3, r() * 3),
          radius: 0.32,
          life: 14,
        });
      }
    }

    if (reason === 'strike' && Math.abs(bank) > 0.35) {
      // Wingtip strike: tear off the aileron(s) on the struck wing + small splinters on that side.
      const struckSide = bank > 0 ? 1 : -1;
      ejectRealParts(struckSide > 0 ? /^aileron_R/ : /^aileron_L/, 3.5, 2.0);
      for (let i = 0; i < 4; i++) {
        const shard = new Mesh(new BoxGeometry(0.18 + rng() * 0.3, 0.04, 0.22 + rng() * 0.35), flatMat(i % 2 ? primary : secondary));
        _offset.set(struckSide * (span * 0.35 + r() * 0.8), 0, r() * 0.5).applyQuaternion(ori).add(pos);
        this.spawn({
          mesh: shard,
          position: _offset,
          velocity: fwdVel.clone().add(new Vector3(struckSide * (2 + rng() * 3), 1.5 + rng() * 2.5, r() * 3)),
          angularVelocity: new Vector3(r() * 14, r() * 14, r() * 14),
          radius: 0.14,
          life: 6,
        });
      }
    }

    if (violent) {
      // High-speed terrain impact: shed real control surfaces + torn wing panel + wood/fabric splinters forward.
      ejectRealParts(/^(aileron_|rudder|elevator)/, 4.0, 3.0);
      const side = bank >= 0 ? 1 : -1;
      const wingChunk = new Mesh(new BoxGeometry(span * 0.36, 0.09, 1.15), flatMat(primary));
      _offset.set(side * span * 0.32, 0.2, 0).applyQuaternion(ori).add(pos);
      this.spawn({
        mesh: wingChunk,
        position: _offset,
        velocity: fwdVel.clone().multiplyScalar(0.9).add(new Vector3(side * (3.5 + rng() * 3), 3 + rng() * 3, r() * 3)),
        orientation: ori,
        angularVelocity: new Vector3(r() * 7, r() * 6, -side * (4 + rng() * 3)),
        radius: 0.4,
        life: isPlayer ? 30 : 10,
        smoking: true,
      });
      for (let i = 0; i < 6; i++) {
        const shard = new Mesh(
          new BoxGeometry(0.14 + rng() * 0.35, 0.04, 0.18 + rng() * 0.45),
          flatMat(i % 3 === 0 ? 0x7b5530 : i % 2 === 0 ? primary : secondary),
        );
        this.spawn({
          mesh: shard,
          position: pos.clone().add(new Vector3(r() * 1.2, 0.3 + rng() * 0.6, r() * 1.2)),
          velocity: fwdVel.clone().multiplyScalar(0.95).add(new Vector3(r() * 8, 2.5 + rng() * 5, r() * 8)),
          angularVelocity: new Vector3(r() * 16, r() * 16, r() * 16),
          radius: 0.14,
          life: 7,
        });
      }
    }

    // 3. Main wreck (the real aircraft exterior itself!) slides, noses over, and smokes/burns.
    const mainWreck = this.spawn({
      mesh: wreckExterior,
      position: pos,
      velocity: fwdVel,
      orientation: ori,
      angularVelocity: wreckSpin,
      radius: onWater ? 0.45 : 0.72,
      life: isPlayer ? 60 : 12,
      smoking: !onWater,
      burning: violent,
      isPlayerWreck: isPlayer,
    });

    // 4. Cause-appropriate impact effects.
    if (effects) {
      if (onWater) {
        for (let i = 0; i < 16; i++) effects.emit('vapour', pos, fwdVel.clone().multiplyScalar(0.3));
      } else if (violent) {
        effects.explode(pos);
      } else {
        for (let i = 0; i < 12; i++) effects.emit('dust', pos, fwdVel.clone().multiplyScalar(0.25));
        for (let i = 0; i < 5; i++) effects.emit('spark', pos, fwdVel.clone().multiplyScalar(0.3));
      }
    }

    return mainWreck;
  }

  /** Position of the player's sliding/cartwheeling main wreck (null if not crashed). */
  playerWreckPosition(): Vector3 | null {
    const w = this.pieces.find((p) => p.isPlayerWreck);
    return w ? w.position : null;
  }

  /** Detach the camera from the player's previous wreck when respawning mid-match. */
  clearPlayerWreck(): void {
    for (const p of this.pieces) p.isPlayerWreck = false;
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
        p.velocity.multiplyScalar(1 - Math.min(0.5, 0.16 * dt));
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
            p.velocity.multiplyScalar(0.55);
            p.velocity.y = Math.max(0, -p.velocity.y * 0.08);
            p.angularVelocity.multiplyScalar(0.6);
          } else {
            const impact = -p.velocity.y;
            if (impact > 3.0 && effects) effects.emit('dust', p.position);
            p.velocity.y = impact > 2.2 ? impact * 0.18 : 0;
            // Realistic grass sliding friction.
            const friction = Math.exp(-2.4 * dt);
            p.velocity.x *= friction;
            p.velocity.z *= friction;
            if (Math.hypot(p.velocity.x, p.velocity.z) > 2.0) {
              p.angularVelocity.multiplyScalar(Math.exp(-2.2 * dt));
              if (emitTick && effects && p.radius >= 0.35) effects.emit('dust', p.position);
            } else {
              p.angularVelocity.multiplyScalar(Math.exp(-5.5 * dt));
            }
          }
          if (p.velocity.lengthSq() < 0.06 && p.angularVelocity.lengthSq() < 0.06) {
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
        _v.set(0, 0.35, 0).add(p.position);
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
