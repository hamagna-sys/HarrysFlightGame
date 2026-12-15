import { Quaternion, Vector3 } from 'three';
import type { GunnerMount } from '../aircraft/model/contract';
import type { GunSpec } from '../aircraft/types';
import { leadDirection } from './aiming';
import type { BulletSystem } from './Bullets';
import type { Combatant } from './Combatant';

/** Maximum range (m) at which AI defensive gunners engage hostile fighters. */
const AI_GUNNER_RANGE = 680;
/** Extra dispersion (rad) for AI gunners so they are dangerous without being laser-accurate. */
const AI_GUNNER_SPREAD = 0.022;

const _qInv = new Quaternion();
const _localDir = new Vector3();
const _worldPos = new Vector3();
const _aimDir = new Vector3();
const _vel = new Vector3();
const _right = new Vector3();
const _up = new Vector3();
const _worldUp = new Vector3(0, 1, 0);
const _fallbackUp = new Vector3(1, 0, 0);

export interface GunnerStation {
  readonly index: number;
  readonly label: string;
  /** Local position in the aircraft frame (m). */
  readonly localPos: Vector3;
  readonly facing: 'front' | 'rear';
  readonly yawHalfArc: number;
  readonly pitchMin: number;
  readonly pitchMax: number;
  cooldown: number;
}

/**
 * Test whether a unit direction in the aircraft's local frame (nose -Z, up +Y, right +X)
 * falls inside a gunner station's traverse and elevation arc.
 */
export function isDirectionInGunnerArc(station: Pick<GunnerStation, 'facing' | 'yawHalfArc' | 'pitchMin' | 'pitchMax'>, localDir: Vector3): boolean {
  const pitch = Math.asin(Math.max(-1, Math.min(1, localDir.y)));
  if (pitch < station.pitchMin || pitch > station.pitchMax) return false;
  // Forward (-Z) is 0 rad for 'front', rear (+Z) is 0 rad for 'rear'.
  const fwdComponent = station.facing === 'front' ? -localDir.z : localDir.z;
  const yaw = Math.atan2(localDir.x, fwdComponent);
  return Math.abs(yaw) <= station.yawHalfArc;
}

/**
 * Defensive turret gunners for multi-crew aircraft (bombers and two-seaters).
 * Supports AI gunners engaging enemy aircraft in their arc AND a player-controlled gunner seat.
 */
export class GunnerBattery {
  readonly stations: GunnerStation[];
  ammo: number;
  readonly maxAmmo: number;

  constructor(
    readonly spec: GunSpec,
    mounts: readonly GunnerMount[],
    rootPos: Vector3,
  ) {
    this.stations = mounts.map((m, i) => {
      m.node.updateWorldMatrix(true, false);
      const localPos = m.node.getWorldPosition(new Vector3()).sub(rootPos);
      return {
        index: i,
        label: m.label,
        localPos,
        facing: m.facing,
        yawHalfArc: m.yawHalfArc,
        pitchMin: m.pitchMin,
        pitchMax: m.pitchMax,
        cooldown: 0,
      };
    });
    this.maxAmmo = this.ammo = spec.ammo * Math.max(1, this.stations.length);
  }

  reload(): void {
    this.ammo = this.maxAmmo;
    for (const s of this.stations) s.cooldown = 0;
  }

  /** Seconds between rounds for a single turret gun. */
  get interval(): number {
    return 60 / this.spec.rpm;
  }

  /** Check whether a world-space aim direction is inside the given station's fire arc. */
  isWorldDirInArc(stationIndex: number, worldDir: Vector3, owner: Combatant): boolean {
    const station = this.stations[stationIndex];
    if (!station) return false;
    _qInv.copy(owner.fm.orientation).invert();
    _localDir.copy(worldDir).normalize().applyQuaternion(_qInv);
    return isDirectionInGunnerArc(station, _localDir);
  }

  /**
   * Step all defensive gunners:
   * - If `playerSeat >= 0`, that station is controlled by the player along `playerAimWorld` when `playerTrigger` is held.
   * - All other stations run AI target acquisition and fire at hostile aircraft inside their arc.
   */
  update(
    dt: number,
    owner: Combatant,
    hostiles: readonly Combatant[],
    bullets: BulletSystem,
    rng: () => number,
    playerSeat = -1,
    playerTrigger = false,
    playerAimWorld?: Vector3,
  ): void {
    if (!owner.alive || this.ammo <= 0) {
      for (const s of this.stations) s.cooldown = Math.max(0, s.cooldown - dt);
      return;
    }

    const fm = owner.fm;
    _qInv.copy(fm.orientation).invert();

    for (const s of this.stations) {
      s.cooldown -= dt;

      if (s.index === playerSeat) {
        if (!playerTrigger || !playerAimWorld) {
          s.cooldown = Math.max(0, s.cooldown);
          continue;
        }
        _localDir.copy(playerAimWorld).normalize().applyQuaternion(_qInv);
        if (!isDirectionInGunnerArc(s, _localDir)) {
          s.cooldown = Math.max(0, s.cooldown);
          continue;
        }
        _aimDir.copy(playerAimWorld).normalize();
        while (s.cooldown <= 0 && this.ammo > 0) {
          this.fireRound(s, _aimDir, owner, bullets, rng, this.spec.dispersion, -s.cooldown);
          s.cooldown += this.interval;
        }
        continue;
      }

      // AI gunner: find closest living hostile inside this turret's fire arc & range.
      _worldPos.copy(s.localPos).applyQuaternion(fm.orientation).add(fm.position);
      let bestTarget: Combatant | null = null;
      let bestDist = AI_GUNNER_RANGE;
      for (const h of hostiles) {
        if (!h.alive || h.team === owner.team) continue;
        const d = _worldPos.distanceTo(h.fm.position);
        if (d > bestDist) continue;
        leadDirection(_worldPos, fm.velocity, h.fm.position, h.fm.velocity, this.spec.muzzleVelocity, _aimDir);
        _localDir.copy(_aimDir).applyQuaternion(_qInv);
        if (!isDirectionInGunnerArc(s, _localDir)) continue;
        bestTarget = h;
        bestDist = d;
      }

      if (!bestTarget) {
        s.cooldown = Math.max(0, s.cooldown);
        continue;
      }

      leadDirection(_worldPos, fm.velocity, bestTarget.fm.position, bestTarget.fm.velocity, this.spec.muzzleVelocity, _aimDir);
      while (s.cooldown <= 0 && this.ammo > 0) {
        this.fireRound(s, _aimDir, owner, bullets, rng, this.spec.dispersion + AI_GUNNER_SPREAD, -s.cooldown);
        s.cooldown += this.interval;
      }
    }
  }

  private fireRound(
    station: GunnerStation,
    worldDir: Vector3,
    owner: Combatant,
    bullets: BulletSystem,
    rng: () => number,
    spread: number,
    late: number,
  ): void {
    const fm = owner.fm;
    this.ammo--;

    // Orthonormal basis around worldDir for conical dispersion.
    const ref = Math.abs(worldDir.y) > 0.95 ? _fallbackUp : _worldUp;
    _right.crossVectors(worldDir, ref).normalize();
    _up.crossVectors(_right, worldDir).normalize();

    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * spread;
    const dir = _aimDir.copy(worldDir).addScaledVector(_right, Math.cos(a) * r).addScaledVector(_up, Math.sin(a) * r).normalize();

    _worldPos.copy(station.localPos).applyQuaternion(fm.orientation).add(fm.position);
    _vel.copy(fm.velocity).addScaledVector(dir, this.spec.muzzleVelocity);
    _worldPos.addScaledVector(_vel, Math.min(late, 0.02));
    bullets.spawn(_worldPos, _vel, owner, this.spec.damage);
  }
}
