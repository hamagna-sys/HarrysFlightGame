import { Box3, BoxGeometry, CircleGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three';
import type { AircraftModel, HitZone, SurfaceKind } from '../aircraft/model/contract';
import type { HitBox } from './HitBoxes';

const MAX_HOLES = 64;

const holeCoreMat = new MeshStandardMaterial({
  color: 0x11100e,
  roughness: 0.95,
  metalness: 0.1,
  polygonOffset: true,
  polygonOffsetFactor: -3,
  polygonOffsetUnits: -8,
});
const holeRimMat = new MeshStandardMaterial({
  color: 0x4b4235,
  roughness: 0.9,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -5,
});
const oilStreakMat = new MeshStandardMaterial({
  color: 0x1a1714,
  roughness: 0.7,
  metalness: 0.2,
  transparent: true,
  opacity: 0.72,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -4,
});

const _local = new Vector3();
const _invQ = new Quaternion();
const _worldPos = new Vector3();
const _worldQ = new Quaternion();
const _box = new Box3();
const _size = new Vector3();

export interface DetachedPart {
  mesh: Object3D;
  worldPosition: Vector3;
  worldQuaternion: Quaternion;
  side: number; // -1 left, +1 right, 0 centre
}

/**
 * Visible battle damage attached directly to an aircraft's 3D exterior:
 * - bullet holes & torn/scorched fabric patches where rounds hit
 * - engine oil/soot streaks when the engine takes heavy damage
 * - shot-off control surfaces (ailerons, rudder, elevators) hidden on the plane
 *   and returned as detached parts so the debris system can tumble them away
 */
export class VisualDamage {
  readonly group = new Group();
  private readonly hiddenParts: Object3D[] = [];
  private readonly broken = new Set<string>();
  private holeCount = 0;
  private hasOilStreaks = false;

  constructor(private readonly model: AircraftModel) {
    this.group.name = 'visual_damage';
    this.model.exterior.add(this.group);
  }

  /** Place a bullet hole / scorch patch on the airframe near the hit point. */
  addBulletHole(
    worldPoint: Vector3,
    zone: HitZone,
    hitBoxes: HitBox[],
    aircraftPos: Vector3,
    aircraftQuat: Quaternion,
    rng: () => number = Math.random,
  ): void {
    if (this.holeCount >= MAX_HOLES) return;
    _invQ.copy(aircraftQuat).invert();
    _local.copy(worldPoint).sub(aircraftPos).applyQuaternion(_invQ);

    // Clamp onto the hit zone's surface so the patch sits on the airframe rather than in empty space.
    const hb = hitBoxes.find((b) => b.zone === zone);
    const hole = new Group();
    const r = 0.055 + rng() * 0.05;
    const rim = new Mesh(new CircleGeometry(r * 1.45, 7), holeRimMat);
    const core = new Mesh(new CircleGeometry(r, 6), holeCoreMat);
    core.position.z = 0.003;
    hole.add(rim, core);

    if (zone === 'wing_L' || zone === 'wing_R') {
      // Lay flat on top or underside of the wing.
      if (hb) {
        _local.x = Math.max(hb.box.min.x + 0.15, Math.min(hb.box.max.x - 0.15, _local.x));
        _local.z = Math.max(hb.box.min.z + 0.15, Math.min(hb.box.max.z - 0.15, _local.z));
        // Place near upper wing height if hit is upper half, else lower wing.
        const midY = (hb.box.min.y + hb.box.max.y) * 0.5;
        _local.y = _local.y >= midY ? hb.box.max.y - 0.18 : hb.box.min.y + 0.18;
      }
      hole.rotation.x = _local.y >= 0 ? -Math.PI / 2 : Math.PI / 2;
      hole.rotation.z = rng() * Math.PI * 2;
    } else {
      // Side of fuselage / engine / tail.
      const side = _local.x >= 0 ? 1 : -1;
      if (hb) {
        _local.y = Math.max(hb.box.min.y + 0.1, Math.min(hb.box.max.y - 0.1, _local.y));
        _local.z = Math.max(hb.box.min.z + 0.1, Math.min(hb.box.max.z - 0.1, _local.z));
        _local.x = side * Math.min(Math.abs(hb.box.max.x), 0.36);
      }
      hole.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      hole.rotation.z = rng() * Math.PI * 2;
    }

    hole.position.copy(_local);
    this.group.add(hole);
    this.holeCount++;
  }

  /** Add dark oil/soot streaks down the fuselage sides once the engine is badly damaged. */
  addOilStreaks(enginePoint: Vector3): void {
    if (this.hasOilStreaks) return;
    this.hasOilStreaks = true;
    for (const s of [-1, 1]) {
      const streak = new Mesh(new BoxGeometry(0.015, 0.22, 1.35), oilStreakMat);
      streak.position.set(s * 0.42, enginePoint.y + 0.04, enginePoint.z + 0.95);
      this.group.add(streak);
    }
  }

  /**
   * Check whether a damaged zone should visibly lose control surfaces (ailerons, rudder, elevators).
   * Returns any newly detached part descriptors so the caller can spawn tumbling debris.
   */
  checkZoneBreak(zone: HitZone, health: number): DetachedPart[] {
    const out: DetachedPart[] = [];
    const detachKind = (key: string, kind: SurfaceKind, side: number) => {
      if (this.broken.has(key)) return;
      this.broken.add(key);
      for (const s of this.model.surfaces) {
        if (s.kind !== kind || !s.node.visible) continue;
        s.node.updateWorldMatrix(true, false);
        s.node.getWorldPosition(_worldPos);
        s.node.getWorldQuaternion(_worldQ);
        // Build a lightweight visual clone sized to the detached surface.
        _box.setFromObject(s.node);
        _box.getSize(_size);
        const clone = s.node.clone(true);
        clone.position.set(0, 0, 0);
        clone.rotation.set(0, 0, 0);
        s.node.visible = false;
        this.hiddenParts.push(s.node);
        out.push({
          mesh: clone,
          worldPosition: _worldPos.clone(),
          worldQuaternion: _worldQ.clone(),
          side,
        });
      }
    };

    if (zone === 'wing_L' && health <= 0.45) detachKind('aileronL', 'aileronL', -1);
    if (zone === 'wing_R' && health <= 0.45) detachKind('aileronR', 'aileronR', 1);
    if (zone === 'tail' && health <= 0.45) detachKind('rudder', 'rudder', 0);
    if (zone === 'tail' && health <= 0) detachKind('elevator', 'elevator', 0);

    return out;
  }

  /** Remove all holes/streaks and restore every hidden control surface (on respawn). */
  reset(): void {
    while (this.group.children.length > 0) this.group.remove(this.group.children[0]);
    for (const part of this.hiddenParts) part.visible = true;
    this.hiddenParts.length = 0;
    this.broken.clear();
    this.holeCount = 0;
    this.hasOilStreaks = false;
  }
}
