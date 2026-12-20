import { Box3, Camera, Group, InstancedMesh, Light, Material, Mesh, Object3D, Scene, Texture, Vector3 } from 'three';
import {
  HIT_ZONES,
  PART_PATTERNS,
  type AircraftModel,
  type ControlSurface,
  type HitZone,
  type ModelReport,
  type SurfaceKind,
} from './contract';

const TRIANGLE_WARN = 40_000;
const TRIANGLE_MAX = 200_000;
const MIN_SIZE = 3;
const MAX_SIZE = 80;

const SURFACE_PATTERNS: [SurfaceKind, RegExp][] = [
  ['aileronL', PART_PATTERNS.aileronL],
  ['aileronR', PART_PATTERNS.aileronR],
  ['elevator', PART_PATTERNS.elevator],
  ['rudder', PART_PATTERNS.rudder],
  ['flapL', PART_PATTERNS.flapL],
  ['flapR', PART_PATTERNS.flapR],
  ['airbrake', PART_PATTERNS.airbrake],
];

/**
 * Find a model's named parts, check it against the contract, and return the
 * bound model plus a report. Fixes what it safely can (removes lights/cameras).
 */
export function bindAircraftModel(root: Group): { model: AircraftModel; report: ModelReport } {
  const errors: string[] = [];
  const warnings: string[] = [];

  if ((root as Object3D) instanceof Scene) {
    errors.push('Model is a THREE.Scene; return a THREE.Group instead.');
  }

  // Strip things a model must not contain.
  const strip: Object3D[] = [];
  root.traverse((o) => {
    if (o !== root && (o instanceof Light || o instanceof Camera)) strip.push(o);
  });
  for (const o of strip) {
    o.removeFromParent();
    warnings.push(`Removed ${o.type} "${o.name || '(unnamed)'}": models must not contain lights or cameras.`);
  }

  // Measure in model space.
  const savedPos = root.position.clone();
  const savedQuat = root.quaternion.clone();
  const savedScale = root.scale.clone();
  root.position.set(0, 0, 0);
  root.quaternion.identity();
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);

  const find = (re: RegExp) => {
    const out: Object3D[] = [];
    root.traverse((o) => {
      if (o.name && re.test(o.name)) out.push(o);
    });
    return out;
  };
  const one = (re: RegExp, label: string): Object3D | null => {
    const found = find(re);
    if (found.length > 1) warnings.push(`More than one "${label}" node; using the first.`);
    return found[0] ?? null;
  };
  const worldPos = (o: Object3D) => o.getWorldPosition(new Vector3());

  // --- Required ---
  const eyeNode = one(PART_PATTERNS.eye, 'eye');
  if (!eyeNode) errors.push('Missing "eye" node (pilot eye position for cockpit view).');
  const eye = eyeNode ? worldPos(eyeNode) : new Vector3();

  // --- Groups ---
  const exteriorNode = one(PART_PATTERNS.exterior, 'exterior');
  if (!exteriorNode) warnings.push('No "exterior" group; the whole model is treated as the exterior.');
  const exterior = exteriorNode ?? root;

  const cockpit = one(PART_PATTERNS.cockpit, 'cockpit');
  if (!cockpit) warnings.push('No "cockpit" group; cockpit view will show no interior.');
  else if (exteriorNode && isDescendant(cockpit, exteriorNode)) {
    errors.push('"cockpit" must not be inside "exterior" (it is toggled separately).');
  }

  const hiddenInCockpit = find(PART_PATTERNS.canopy);
  const hiddenInGunner: Object3D[] = [];
  root.traverse((o) => {
    if (o.userData?.hideInCockpit && !hiddenInCockpit.includes(o)) hiddenInCockpit.push(o);
    if (o.userData?.hideInGunner && !hiddenInGunner.includes(o)) hiddenInGunner.push(o);
  });

  // --- Moving parts ---
  const rootPusher = root.userData?.pusher === true;
  const propellers = find(PART_PATTERNS.propeller).map((node) => ({
    node,
    spin: node.userData?.spin === -1 ? -1 : node.userData?.spin === 1 ? 1 : 0,
    pusher: rootPusher || node.userData?.pusher === true,
  }));

  const surfaces: ControlSurface[] = [];
  for (const [kind, re] of SURFACE_PATTERNS) {
    for (const node of find(re)) surfaces.push({ node, kind, rest: node.quaternion.clone() });
  }
  const has = (kind: SurfaceKind) => surfaces.some((s) => s.kind === kind);
  for (const [kind, label] of [
    ['aileronL', 'aileron_L'],
    ['aileronR', 'aileron_R'],
    ['elevator', 'elevator'],
    ['rudder', 'rudder'],
  ] as const) {
    if (!has(kind)) warnings.push(`No "${label}" node; that control surface won't animate.`);
  }

  const gear = one(PART_PATTERNS.gear, 'gear');

  const muzzles = find(PART_PATTERNS.muzzle).map((node) => ({
    node,
    weapon: PART_PATTERNS.muzzle.exec(node.name)![1].toLowerCase(),
  }));

  const exhausts = find(PART_PATTERNS.exhaust);

  const hitZones = new Map<HitZone, Object3D>();
  const engineHitEntries: { idx: number; node: Object3D }[] = [];
  const gunnerHitEntries: { idx: number; node: Object3D }[] = [];
  for (const node of find(PART_PATTERNS.hit)) {
    const engineMatch = PART_PATTERNS.hitEngine.exec(node.name);
    if (engineMatch) {
      engineHitEntries.push({ idx: Number(engineMatch[1]), node });
      node.visible = false;
      continue;
    }
    const gunnerMatch = PART_PATTERNS.hitGunner.exec(node.name);
    if (gunnerMatch) {
      gunnerHitEntries.push({ idx: Number(gunnerMatch[1]), node });
      node.visible = false;
      continue;
    }
    const zone = PART_PATTERNS.hit.exec(node.name)![1] as HitZone;
    if ((HIT_ZONES as readonly string[]).includes(zone)) hitZones.set(zone, node);
    else warnings.push(`Unknown hit zone "${node.name}". Known zones: ${HIT_ZONES.join(', ')}.`);
  }
  engineHitEntries.sort((a, b) => a.idx - b.idx);
  const engineHitZones = engineHitEntries.map((e) => e.node);
  if (engineHitZones.length > 0 && !hitZones.has('engine')) {
    hitZones.set('engine', engineHitZones[0]);
  }
  gunnerHitEntries.sort((a, b) => a.idx - b.idx);
  const gunnerHitZones = gunnerHitEntries.map((e) => e.node);
  if (gunnerHitZones.length > 0 && !hitZones.has('gunner')) {
    hitZones.set('gunner', gunnerHitZones[0]);
  }
  for (const node of hitZones.values()) node.visible = false;

  const gunRings = new Map<number, Object3D>();
  for (const node of find(PART_PATTERNS.gunRing)) {
    const m = PART_PATTERNS.gunRing.exec(node.name)!;
    gunRings.set(m[2] ? Number(m[2]) : 1, node);
  }
  const gunPivots = new Map<number, Object3D>();
  for (const node of find(PART_PATTERNS.gunPivot)) {
    const m = PART_PATTERNS.gunPivot.exec(node.name)!;
    gunPivots.set(m[2] ? Number(m[2]) : 1, node);
  }

  const DEG = Math.PI / 180;
  const gunners = find(PART_PATTERNS.gunner)
    .map((node) => ({ idx: Number(PART_PATTERNS.gunner.exec(node.name)![1]), node }))
    .sort((a, b) => a.idx - b.idx)
    .map(({ idx, node }) => {
      const ud = node.userData ?? {};
      const facing: 'front' | 'rear' = ud.facing === 'front' ? 'front' : 'rear';
      const ring = gunRings.get(idx);
      const pivot = gunPivots.get(idx);
      return {
        node,
        label: typeof ud.label === 'string' && ud.label.trim() ? ud.label.trim() : `Gunner ${idx}`,
        facing,
        yawHalfArc: (typeof ud.yawHalfArc === 'number' ? ud.yawHalfArc : 80) * DEG,
        pitchMin: (typeof ud.pitchMin === 'number' ? ud.pitchMin : -20) * DEG,
        pitchMax: (typeof ud.pitchMax === 'number' ? ud.pitchMax : 75) * DEG,
        ring,
        ringRest: ring?.quaternion.clone(),
        pivot,
        pivotRest: pivot?.quaternion.clone(),
      };
    });

  if (muzzles.length === 0 && gunners.length === 0) {
    warnings.push('No "muzzle_<weapon>_N" nodes; the aircraft will have no guns in combat.');
  }

  // --- Size & orientation sanity checks ---
  const box = boxOfVisible(exterior);
  const size = box.isEmpty()
    ? { length: 0, wingspan: 0, height: 0 }
    : { length: box.max.z - box.min.z, wingspan: box.max.x - box.min.x, height: box.max.y - box.min.y };

  if (box.isEmpty()) {
    errors.push('Model has no visible meshes.');
  } else {
    for (const [label, value] of [
      ['length', size.length],
      ['wingspan', size.wingspan],
    ] as const) {
      if (value < MIN_SIZE || value > MAX_SIZE) {
        errors.push(
          `${label} is ${value.toFixed(2)} m; expected ${MIN_SIZE}-${MAX_SIZE} m. Is 1 unit = 1 metre?`,
        );
      }
    }
    if (size.length > size.wingspan * 2.5) {
      warnings.push('Model is much longer than it is wide: is it rotated (nose should point -Z)?');
    }
    if (size.height > Math.max(size.length, size.wingspan)) {
      warnings.push('Model is taller than it is long or wide: is it rotated (top should be +Y)?');
    }
    const centre = box.getCenter(new Vector3());
    if (centre.length() > Math.max(size.length, size.wingspan) * 0.35) {
      warnings.push(`Origin is far from the middle of the aircraft (${fmt(centre)}); it should be near the CG.`);
    }
    if (eyeNode && !box.clone().expandByScalar(0.5).containsPoint(eye)) {
      errors.push(`"eye" at ${fmt(eye)} is outside the aircraft.`);
    }
  }

  // Facing check: tail surfaces behind the eye, tractor propellers in front (pushers sit aft of the pilot).
  const tail = surfaces.filter((s) => s.kind === 'rudder' || s.kind === 'elevator').map((s) => worldPos(s.node).z);
  if (eyeNode && tail.length && tail.every((z) => z < eye.z)) {
    errors.push('Tail surfaces are in front of the pilot: the model seems to face +Z. The nose must point -Z.');
  }
  for (const p of propellers) {
    if (eyeNode && !p.pusher && worldPos(p.node).z > eye.z) {
      warnings.push(`"${p.node.name}" is behind the pilot (set userData.pusher = true for a pusher, otherwise the model may face +Z).`);
    }
  }

  // --- Cost ---
  const triangles = countTriangles(root);
  if (triangles > TRIANGLE_MAX) errors.push(`${triangles} triangles; the limit is ${TRIANGLE_MAX}.`);
  else if (triangles > TRIANGLE_WARN) warnings.push(`${triangles} triangles; aim for under ${TRIANGLE_WARN}.`);

  const external = externalTextures(root);
  if (external.length) {
    warnings.push(`Textures loaded from files/URLs (${external.length}); generate textures in code instead.`);
  }

  // Shadows: opaque meshes cast and receive.
  root.traverse((o) => {
    if (o instanceof Mesh && !materials(o).some((m) => m.transparent)) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  root.position.copy(savedPos);
  root.quaternion.copy(savedQuat);
  root.scale.copy(savedScale);
  root.updateMatrixWorld(true);

  return {
    model: {
      root,
      exterior,
      cockpit,
      eye,
      hiddenInCockpit,
      hiddenInGunner,
      propellers,
      surfaces,
      gear,
      muzzles,
      exhausts,
      hitZones,
      engineHitZones,
      gunnerHitZones,
      gunners,
      size,
      triangles,
    },
    report: { errors, warnings },
  };
}

/** Bind a model and throw if it has errors. */
export function bindAircraftModelOrThrow(root: Group, label = root.name || 'model'): AircraftModel {
  const { model, report } = bindAircraftModel(root);
  for (const w of report.warnings) console.warn(`[${label}] ${w}`);
  if (report.errors.length) {
    throw new Error(`Aircraft model "${label}" is invalid:\n- ${report.errors.join('\n- ')}`);
  }
  return model;
}

function isDescendant(node: Object3D, ancestor: Object3D): boolean {
  for (let p = node.parent; p; p = p.parent) if (p === ancestor) return true;
  return false;
}

function materials(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

/** Bounding box of visible meshes only (skips hidden hit boxes and empties). */
function boxOfVisible(root: Object3D): Box3 {
  const box = new Box3();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    if (PART_PATTERNS.hit.test(o.name)) return;
    for (let p: Object3D | null = o; p; p = p.parent) if (!p.visible) return;
    box.expandByObject(o);
  });
  return box;
}

function countTriangles(root: Object3D): number {
  let total = 0;
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const g = o.geometry;
    const tris = g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
    total += tris * (o instanceof InstancedMesh ? o.count : 1);
  });
  return Math.round(total);
}

function externalTextures(root: Object3D): Texture[] {
  const found: Texture[] = [];
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    for (const m of materials(o)) {
      for (const value of Object.values(m)) {
        if (value instanceof Texture) {
          const src = (value.image as { src?: string } | undefined)?.src;
          if (typeof src === 'string' && !src.startsWith('data:') && !src.startsWith('blob:')) found.push(value);
        }
      }
    }
  });
  return found;
}

function fmt(v: Vector3): string {
  return `(${v.x.toFixed(2)}, ${v.y.toFixed(2)}, ${v.z.toFixed(2)})`;
}
