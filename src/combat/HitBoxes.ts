import { Box3, Matrix4, Mesh, Vector3 } from 'three';
import type { AircraftModel, HitZone } from '../aircraft/model/contract';

/** A damage zone as an axis-aligned box in the aircraft's own frame (nose -Z, up +Y). */
export interface HitBox {
  zone: HitZone;
  /** For multi-engine aircraft: 0-based engine index (matches propeller_1/hit_engine_1, etc.). */
  engineIndex?: number;
  /** For multi-gunner aircraft: 0-based gunner index (matches gunner_1/hit_gunner_1, etc.). */
  gunnerIndex?: number;
  box: Box3;
}

const _inv = new Matrix4();
const _rel = new Matrix4();

function nodeBox(node: AircraftModel['root'] | import('three').Object3D): Box3 {
  const box = new Box3();
  if (node instanceof Mesh) {
    node.geometry.computeBoundingBox();
    box.copy(node.geometry.boundingBox!);
    box.applyMatrix4(_rel.multiplyMatrices(_inv, node.matrixWorld));
  } else {
    box.setFromObject(node).applyMatrix4(_inv);
  }
  return box;
}

/** Read the model's hit_<zone> boxes (and per-engine / per-gunner boxes) into the aircraft frame. */
export function hitBoxesFromModel(model: AircraftModel): HitBox[] {
  model.root.updateWorldMatrix(true, true);
  _inv.copy(model.root.matrixWorld).invert();
  const boxes: HitBox[] = [];
  const hasPerEngine = model.engineHitZones.length > 0;
  if (hasPerEngine) {
    for (let i = 0; i < model.engineHitZones.length; i++) {
      boxes.push({ zone: 'engine', engineIndex: i, box: nodeBox(model.engineHitZones[i]) });
    }
  }
  const hasPerGunner = model.gunnerHitZones.length > 0;
  if (hasPerGunner) {
    for (let i = 0; i < model.gunnerHitZones.length; i++) {
      boxes.push({ zone: 'gunner', gunnerIndex: i, box: nodeBox(model.gunnerHitZones[i]) });
    }
  }
  for (const [zone, node] of model.hitZones) {
    if (zone === 'engine' && hasPerEngine) continue;
    if (zone === 'gunner' && hasPerGunner) continue;
    // A zone may be a group of boxes (the stacked wings of a biplane): one hit box per mesh,
    // so shots through the gaps between them miss.
    const parts = node instanceof Mesh ? [] : node.children.filter((c) => c instanceof Mesh);
    if (parts.length > 0) for (const part of parts) boxes.push({ zone, box: nodeBox(part) });
    else boxes.push({ zone, box: nodeBox(node) });
  }
  return boxes;
}

/** Radius of a sphere around the origin that holds every box. */
export function boundingRadius(boxes: HitBox[]): number {
  let r = 0;
  for (const { box } of boxes) {
    for (const x of [box.min.x, box.max.x])
      for (const y of [box.min.y, box.max.y])
        for (const z of [box.min.z, box.max.z]) r = Math.max(r, Math.hypot(x, y, z));
  }
  return r;
}

export interface SegmentHit {
  zone: HitZone;
  engineIndex?: number;
  gunnerIndex?: number;
  /** Entry fraction along segment [a, b], 0..1. */
  t: number;
}

/**
 * Every box a segment passes through in the aircraft frame, sorted by entry order (earliest first)
 * and deduplicated per zone / engine / gunner so multi-box biplane wings are only counted once.
 */
export function segmentHits(boxes: HitBox[], a: Vector3, b: Vector3): SegmentHit[] {
  const hits: SegmentHit[] = [];
  const d = [b.x - a.x, b.y - a.y, b.z - a.z];
  const o = [a.x, a.y, a.z];
  for (const { zone, engineIndex, gunnerIndex, box } of boxes) {
    const min = [box.min.x, box.min.y, box.min.z];
    const max = [box.max.x, box.max.y, box.max.z];
    let t0 = 0;
    let t1 = 1;
    let hit = true;
    for (let k = 0; k < 3 && hit; k++) {
      if (Math.abs(d[k]) < 1e-9) {
        if (o[k] < min[k] || o[k] > max[k]) hit = false;
        continue;
      }
      let ta = (min[k] - o[k]) / d[k];
      let tb = (max[k] - o[k]) / d[k];
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta);
      t1 = Math.min(t1, tb);
      if (t0 > t1) hit = false;
    }
    if (!hit) continue;
    const existing = hits.find(
      (h) => h.zone === zone && h.engineIndex === engineIndex && h.gunnerIndex === gunnerIndex,
    );
    if (existing) {
      if (t0 < existing.t) existing.t = t0;
    } else {
      hits.push({ zone, engineIndex, gunnerIndex, t: t0 });
    }
  }
  hits.sort((u, v) => u.t - v.t);
  return hits;
}

/**
 * First box a segment passes through, in the aircraft frame.
 * Returns the zone, optional engineIndex / gunnerIndex, and how far along the segment (0..1) it entered, or null.
 */
export function segmentHit(boxes: HitBox[], a: Vector3, b: Vector3): SegmentHit | null {
  return segmentHits(boxes, a, b)[0] ?? null;
}
