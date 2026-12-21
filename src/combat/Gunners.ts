import { Quaternion, Vector3 } from 'three';
import type { GunnerMount } from '../aircraft/model/contract';
import type { GunSpec } from '../aircraft/types';
import { leadDirection } from './aiming';
import type { BulletSystem } from './Bullets';
import type { Combatant } from './Combatant';

/** Maximum range (m) at which AI defensive gunners engage hostile fighters. */
const AI_GUNNER_RANGE = 450;
/** Heavy bomber AI gunners only engage opposing heavy bombers at close self-defense range (m). */
const AI_GUNNER_BOMBER_RANGE = 180;
/** Extra dispersion (rad) for AI gunners at full range; half that up close. */
const AI_GUNNER_SPREAD = 0.03;
/** How fast (rad/s) an AI gunner can swing a hand-held gun on its ring onto a target. */
const AI_GUNNER_SLEW = 1.0;
/** It only fires once the gun is this close (rad) to where it wants to aim. */
const AI_GUNNER_ON_TARGET = 0.06;
/** How long (s) a gunner takes to read a change in the target's flight path. */
const AI_GUNNER_READ_TIME = 0.8;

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
  /** Where an AI gunner is pointing its gun (world, unit), or null before it has a target. */
  aim: Vector3 | null;
  /** Aircraft-local aim direction (unit) used to animate `gun_ring` / `gun_pivot`, or null at rest. */
  localAim: Vector3 | null;
  /** Seconds left of the current burst, and of the pause before the next. */
  burst: number;
  pause: number;
  /** The target it is tracking, and its velocity as the gunner reads it: by eye, so it lags. */
  tracking: Combatant | null;
  readonly seenVel: Vector3;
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
 * AI gunners handle their guns like WW1 gunners on a ring mount: they open up at 450 m, swing
 * the gun onto a target at a limited rate, judge the lead by eye (so a jinking fighter throws
 * them off), fire in bursts and grow less accurate with range. A formation is dangerous to
 * approach from astern, but not a wall of lead.
 */
export class GunnerBattery {
  readonly stations: GunnerStation[];
  ammo: number;
  readonly maxAmmo: number;
  private readonly aimList: (Vector3 | null)[];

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
        aim: null,
        localAim: null,
        burst: 0,
        pause: 0,
        tracking: null,
        seenVel: new Vector3(),
      };
    });
    this.aimList = this.stations.map(() => null);
    this.maxAmmo = this.ammo = spec.ammo * Math.max(1, this.stations.length);
  }

  reload(): void {
    this.ammo = this.maxAmmo;
    for (const s of this.stations) {
      s.cooldown = 0;
      s.aim = null;
      s.localAim = null;
    }
  }

  /** Current aircraft-local aim unit vectors for each station (used by ModelAnimator for gun rings). */
  localAims(): readonly (Vector3 | null)[] {
    for (let i = 0; i < this.stations.length; i++) this.aimList[i] = this.stations[i].localAim;
    return this.aimList;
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
      for (const s of this.stations) {
        s.cooldown = Math.max(0, s.cooldown - dt);
        s.localAim = null;
      }
      return;
    }

    const fm = owner.fm;
    _qInv.copy(fm.orientation).invert();

    for (const s of this.stations) {
      s.cooldown -= dt;

      // Knocked-out gunner cannot traverse or fire their gun.
      if (!owner.damage.gunnerAlive(s.index)) {
        s.cooldown = Math.max(0, s.cooldown);
        s.burst = 0;
        s.tracking = null;
        s.localAim = null;
        continue;
      }

      if (s.index === playerSeat) {
        if (playerAimWorld) {
          _localDir.copy(playerAimWorld).normalize().applyQuaternion(_qInv);
          if (!s.localAim) s.localAim = new Vector3();
          s.localAim.copy(_localDir);
        } else {
          s.localAim = null;
        }
        if (!playerTrigger || !playerAimWorld) {
          s.cooldown = Math.max(0, s.cooldown);
          continue;
        }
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

      // AI gunner: find highest-priority living hostile inside this turret's fire arc & range.
      // Prioritize intercepting fighters over heavy bombers; heavy bombers ignore distant opposing bombers.
      _worldPos.copy(s.localPos).applyQuaternion(fm.orientation).add(fm.position);
      const ownerIsBomber = owner.spec.planeType === 'Bomber';
      let bestTarget: Combatant | null = null;
      let bestDist = AI_GUNNER_RANGE;
      let bestScore = Infinity;
      for (const h of hostiles) {
        if (!h.alive || h.team === owner.team) continue;
        const targetIsBomber = h.spec.planeType === 'Bomber';
        const maxRange = ownerIsBomber && targetIsBomber ? AI_GUNNER_BOMBER_RANGE : AI_GUNNER_RANGE;
        const d = _worldPos.distanceTo(h.fm.position);
        if (d > maxRange) continue;
        const score = targetIsBomber ? d * 2.5 : d;
        if (score >= bestScore) continue;
        leadDirection(_worldPos, fm.velocity, h.fm.position, h.fm.velocity, this.spec.muzzleVelocity, _aimDir);
        _localDir.copy(_aimDir).applyQuaternion(_qInv);
        if (!isDirectionInGunnerArc(s, _localDir)) continue;
        bestTarget = h;
        bestDist = d;
        bestScore = score;
      }

      s.pause = Math.max(0, s.pause - dt);
      if (!bestTarget) {
        s.cooldown = Math.max(0, s.cooldown);
        s.burst = 0;
        s.tracking = null;
        s.localAim = null;
        continue;
      }

      // Judge the lead from how the target has been moving over the last second or so, as a gunner
      // would by eye: a fighter that jinks throws the aim off.
      if (s.tracking !== bestTarget) {
        s.tracking = bestTarget;
        s.seenVel.copy(bestTarget.fm.velocity);
      } else s.seenVel.lerp(bestTarget.fm.velocity, Math.min(1, dt / AI_GUNNER_READ_TIME));
      leadDirection(_worldPos, fm.velocity, bestTarget.fm.position, s.seenVel, this.spec.muzzleVelocity, _aimDir);
      // Swing the gun onto the target at a hand-held gun's pace (slower when wounded).
      const wound = owner.damage.gunnerWound(s.index);
      const slew = AI_GUNNER_SLEW * (1 - 0.55 * wound);
      if (!s.aim) s.aim = new Vector3(0, 0, s.facing === 'front' ? -1 : 1).applyQuaternion(fm.orientation);
      const gap = s.aim.angleTo(_aimDir);
      if (gap > 1e-4) s.aim.lerp(_aimDir, Math.min(1, (slew * dt) / gap)).normalize();
      if (!s.localAim) s.localAim = new Vector3();
      s.localAim.copy(s.aim).applyQuaternion(_qInv).normalize();
      if (s.pause > 0 || s.aim.angleTo(_aimDir) > AI_GUNNER_ON_TARGET) {
        s.cooldown = Math.max(0, s.cooldown);
        continue;
      }
      // Fire in bursts, with pauses to re-aim and (on a drum-fed gun) change drums.
      if (s.burst <= 0) s.burst = 1.2 + rng() * 1.6;
      s.burst -= dt;
      if (s.burst <= 0) s.pause = 0.8 + rng() * 1.2;
      // Worse at long range and when wounded: a ring-mounted gun with iron sights, firing from a moving aircraft.
      const spread = this.spec.dispersion + AI_GUNNER_SPREAD * (0.5 + 0.5 * (bestDist / AI_GUNNER_RANGE)) + wound * 0.03;
      while (s.cooldown <= 0 && this.ammo > 0) {
        this.fireRound(s, s.aim, owner, bullets, rng, spread, -s.cooldown);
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
