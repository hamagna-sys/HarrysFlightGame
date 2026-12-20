import {
  Box3,
  BoxGeometry,
  CircleGeometry,
  Group,
  Matrix3,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Raycaster,
  Vector3,
} from 'three';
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
const _raycaster = new Raycaster();
const _rayOrigin = new Vector3();
const _rayDir = new Vector3();
const _invExt = new Matrix4();
const _extNormalMat = new Matrix3();
const _hitNormal = new Vector3();
const _hitPoint = new Vector3();
const _zAxis = new Vector3(0, 0, 1);
const _spinQ = new Quaternion();

export interface DetachedPart {
  mesh: Object3D;
  worldPosition: Vector3;
  worldQuaternion: Quaternion;
  side: number; // -1 left, +1 right, 0 centre
}

/**
 * Visible battle damage attached directly to an aircraft's 3D exterior:
 * - bullet holes & torn/scorched fabric patches raycast flush onto the actual airframe mesh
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

  /**
   * Place a bullet hole / scorch patch flush on the actual exterior mesh surface near the hit point.
   * Uses a local raycast against `model.exterior` so holes follow dihedral, taper, and multi-wing
   * geometry and never float in empty space.
   */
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

    const hb = hitBoxes.find((b) => b.zone === zone);
    const surface = this.findSurfacePoint(_local, zone, hb, rng);
    if (!surface) return; // Don't spawn a floating hole if no real exterior mesh was hit.

    const hole = new Group();
    const r = 0.048 + rng() * 0.042;
    const rim = new Mesh(new CircleGeometry(r * 1.45, 7), holeRimMat);
    const core = new Mesh(new CircleGeometry(r, 6), holeCoreMat);
    core.position.z = 0.0025;
    hole.add(rim, core);

    // Offset 6 mm along the surface normal so the patch sits flush without z-fighting.
    hole.position.copy(surface.point).addScaledVector(surface.normal, 0.006);
    hole.quaternion.setFromUnitVectors(_zAxis, surface.normal);
    _spinQ.setFromAxisAngle(_zAxis, rng() * Math.PI * 2);
    hole.quaternion.multiply(_spinQ);

    this.group.add(hole);
    this.holeCount++;
  }

  /** Raycast onto `model.exterior` (excluding existing damage patches) to find an exact surface point & normal. */
  private findSurfacePoint(
    localHint: Vector3,
    zone: HitZone,
    hb: HitBox | undefined,
    rng: () => number,
  ): { point: Vector3; normal: Vector3 } | null {
    const ext = this.model.exterior;
    ext.updateWorldMatrix(true, true);
    _invExt.copy(ext.matrixWorld).invert();

    // Collect solid skin meshes (skip our own visual_damage group and thin rigging wires / struts).
    const targets: Object3D[] = [];
    ext.traverse((obj) => {
      if (obj === this.group) return;
      if (obj instanceof Mesh && obj.visible && !this.isInsideDamageGroup(obj)) {
        const geo = obj.geometry;
        if (!geo.boundingBox) geo.computeBoundingBox();
        if (geo.boundingBox) {
          geo.boundingBox.getSize(_size);
          // Require at least two axes >= 0.14 m so thin wires/struts don't catch wing bullet holes.
          const wideAxes = (_size.x >= 0.14 ? 1 : 0) + (_size.y >= 0.14 ? 1 : 0) + (_size.z >= 0.14 ? 1 : 0);
          if (wideAxes < 2) return;
        }
        targets.push(obj);
      }
    });
    if (targets.length === 0) return null;

    const tryRay = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist: number) => {
      _rayOrigin.set(ox, oy, oz).applyMatrix4(ext.matrixWorld);
      _rayDir.set(dx, dy, dz).transformDirection(ext.matrixWorld).normalize();
      _raycaster.set(_rayOrigin, _rayDir);
      _raycaster.near = 0;
      _raycaster.far = maxDist;
      const hits = _raycaster.intersectObjects(targets, false);
      const h = hits[0];
      if (!h?.face) return null;
      _hitPoint.copy(h.point).applyMatrix4(_invExt);
      // Convert hit face normal from hit mesh local -> world -> exterior local.
      _extNormalMat.getNormalMatrix(h.object.matrixWorld);
      _hitNormal.copy(h.face.normal).applyMatrix3(_extNormalMat).normalize();
      _hitNormal.transformDirection(_invExt).normalize();
      // Ensure normal faces back toward the incoming ray.
      if (_hitNormal.x * dx + _hitNormal.y * dy + _hitNormal.z * dz > 0) _hitNormal.negate();
      return { point: _hitPoint.clone(), normal: _hitNormal.clone() };
    };

    if (zone === 'wing_L' || zone === 'wing_R') {
      const cx = hb ? (hb.box.min.x + hb.box.max.x) * 0.5 : localHint.x;
      const cz = hb ? (hb.box.min.z + hb.box.max.z) * 0.5 : localHint.z;
      const topY = (hb ? hb.box.max.y : localHint.y) + 0.8;
      const botY = (hb ? hb.box.min.y : localHint.y) - 0.8;
      const midY = hb ? (hb.box.min.y + hb.box.max.y) * 0.5 : 0;
      const spanY = Math.max(2.5, topY - botY);
      const preferTop = localHint.y >= midY;

      // Try clamped hit point first, then pull progressively toward wing centre so tapered tips still land on skin.
      const baseX = hb ? Math.max(hb.box.min.x + 0.15, Math.min(hb.box.max.x - 0.15, localHint.x)) : localHint.x;
      const baseZ = hb ? Math.max(hb.box.min.z + 0.15, Math.min(hb.box.max.z - 0.15, localHint.z)) : localHint.z;
      for (const blend of [0, 0.35, 0.7]) {
        const rx = baseX + (cx - baseX) * blend + (blend > 0 ? (rng() - 0.5) * 0.35 : 0);
        const rz = baseZ + (cz - baseZ) * blend + (blend > 0 ? (rng() - 0.5) * 0.25 : 0);
        const first = preferTop ? tryRay(rx, topY, rz, 0, -1, 0, spanY) : tryRay(rx, botY, rz, 0, 1, 0, spanY);
        if (first) return first;
        const second = preferTop ? tryRay(rx, botY, rz, 0, 1, 0, spanY) : tryRay(rx, topY, rz, 0, -1, 0, spanY);
        if (second) return second;
      }
      return null;
    }

    // Fuselage / engine / tail: cast inward from the hit side, falling back to top-down.
    const side = localHint.x >= 0 ? 1 : -1;
    const cy = hb ? (hb.box.min.y + hb.box.max.y) * 0.5 : localHint.y;
    const cz = hb ? (hb.box.min.z + hb.box.max.z) * 0.5 : localHint.z;
    const baseY = hb ? Math.max(hb.box.min.y + 0.08, Math.min(hb.box.max.y - 0.08, localHint.y)) : localHint.y;
    const baseZ = hb ? Math.max(hb.box.min.z + 0.08, Math.min(hb.box.max.z - 0.08, localHint.z)) : localHint.z;
    const outX = side * ((hb ? Math.max(Math.abs(hb.box.max.x), Math.abs(hb.box.min.x)) : 0.6) + 0.8);

    for (const blend of [0, 0.45]) {
      const ry = baseY + (cy - baseY) * blend;
      const rz = baseZ + (cz - baseZ) * blend;
      const hit = tryRay(outX, ry, rz, -side, 0, 0, Math.abs(outX) + 0.5);
      if (hit) return hit;
    }
    const topY = (hb ? hb.box.max.y : localHint.y) + 0.8;
    return tryRay(0, topY, baseZ, 0, -1, 0, 2.5);
  }

  private isInsideDamageGroup(obj: Object3D): boolean {
    let cur: Object3D | null = obj;
    while (cur) {
      if (cur === this.group) return true;
      cur = cur.parent;
    }
    return false;
  }

  /** Add dark oil/soot streaks down the fuselage/nacelle sides once the engine is badly damaged. */
  addOilStreaks(enginePoint: Vector3): void {
    if (this.hasOilStreaks) return;
    this.hasOilStreaks = true;
    // Pusher engines sit aft of the CG at the rear of the nacelle; streak only across the aft nacelle cowling.
    const pusher = enginePoint.z > 0.1;
    const len = pusher ? 0.55 : 1.35;
    const zOffset = pusher ? -0.15 : 0.95;
    for (const s of [-1, 1]) {
      const streak = new Mesh(new BoxGeometry(0.015, 0.22, len), oilStreakMat);
      streak.position.set(enginePoint.x + s * 0.42, enginePoint.y + 0.04, enginePoint.z + zOffset);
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
