import { BoxGeometry, CircleGeometry, Group, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, type LoftStation, mat, slab, surface } from './parts';

/** Building blocks shared by the WW1 models (SPAD XIII, Fokker Dr.I). */

/** Fuselage cross-section: an octagon, anticlockwise seen from behind. Edges 0, 6 and 7 face down. */
export function station(z: number, hw: number, bottom: number, top: number): LoftStation {
  const h = top - bottom;
  return {
    z,
    points: [
      [0.75 * hw, bottom],
      [hw, bottom + 0.15 * h],
      [hw, top - 0.15 * h],
      [0.62 * hw, top],
      [-0.62 * hw, top],
      [-hw, top - 0.15 * h],
      [-hw, bottom + 0.15 * h],
      [-0.75 * hw, bottom],
    ],
  };
}

/** True for the outline edges of `station` that face the ground. */
export const undersideEdge = (edge: number) => edge === 0 || edge === 6 || edge === 7;

/** A wing panel: coloured slab plus a thin sheet of the underside colour beneath it. */
export function wingPanel(parent: Object3D, outline: [number, number][], thickness: number, top: MeshStandardMaterial, under: MeshStandardMaterial): void {
  parent.add(new Mesh(slab(outline, thickness), top));
  add(parent, new Mesh(slab(outline, 0.004), under), 0, -thickness / 2 - 0.003, 0);
}

/** A control surface (aileron, elevator) on its hinge, `depth` metres deep behind it. */
export function flap(
  name: string, length: number, depth: number, x: number, y: number, hingeZ: number,
  top: MeshStandardMaterial, under: MeshStandardMaterial, thickness = 0.05,
): Object3D {
  const body = new Mesh(new BoxGeometry(length, thickness, depth), top);
  body.position.z = depth / 2;
  const sheet = new Mesh(new BoxGeometry(length, 0.004, depth), under);
  sheet.position.set(0, -thickness / 2 - 0.003, depth / 2);
  return surface(name, [body, sheet], x, y, hingeZ);
}

/**
 * Slanted camouflage strips painted over a wing or tailplane, as planform outlines
 * ([x, forward], like `slab`). They run from `fore` to `aft` (forward coordinates),
 * are `width` wide, repeat every `period` metres and lean `slant` metres across the chord.
 */
export function camoStrips(x0: number, x1: number, fore: number, aft: number, width: number, period: number, slant: number, phase = 0): [number, number][][] {
  const out: [number, number][][] = [];
  for (let x = x0 - Math.abs(slant) - period + phase; x < x1 + Math.abs(slant); x += period) {
    const quad: [number, number][] = [[x, fore], [x + width, fore], [x + width + slant, aft], [x + slant, aft]];
    // clipX needs a convex outline in x order around it; a parallelogram is convex.
    const clipped = clipX(quad, x0, x1);
    if (clipped.length >= 3) out.push(clipped);
  }
  return out;
}

/** Lay camo strips on top of a wing panel of the given thickness. */
export function paintStrips(parent: Object3D, strips: [number, number][][], thickness: number, paint: MeshStandardMaterial): void {
  for (const s of strips) add(parent, new Mesh(slab(s, 0.002), paint), 0, thickness / 2 + 0.002, 0);
}

/**
 * Open-cockpit interior, built around the eye: the group's origin is 0.5 m ahead of the eye.
 * Instrument board, a few dials, the control column and side walls.
 */
export function buildCockpit(cockpit: Group, wood: MeshStandardMaterial, steel: MeshStandardMaterial, halfWidth: number, boardY = 0.3): void {
  add(cockpit, new Mesh(new BoxGeometry(halfWidth * 1.7, 0.3, 0.03), wood), 0, boardY, 0.24);
  const face = new MeshStandardMaterial({ color: 0x111111, roughness: 0.5 });
  const rimMat = new MeshStandardMaterial({ color: 0xb08d57, metalness: 0.7, roughness: 0.3 });
  const needle = new MeshStandardMaterial({ color: 0xf0f0f0, emissive: 0x777777 });
  for (const [x, y, r] of [[-0.2, 0.03, 0.05], [0, 0.06, 0.055], [0.2, 0.03, 0.05], [0.12, -0.08, 0.03]] as const) {
    const dial = new Group();
    dial.position.set(x, boardY + y, 0.257);
    dial.add(new Mesh(new CircleGeometry(r, 16), face));
    add(dial, new Mesh(new RingGeometry(r, r + 0.01, 16), rimMat), 0, 0, 0.001);
    add(dial, new Mesh(new BoxGeometry(0.005, r * 0.8, 0.002), needle), 0, r * 0.35, 0.002).rotation.z = x * 7 + 1;
    cockpit.add(dial);
  }
  cockpit.add(bar(new Vector3(0, -0.3, 0.45), new Vector3(0, boardY, 0.4), 0.018, steel));
  add(cockpit, new Mesh(new BoxGeometry(0.2, 0.04, 0.04), steel), 0, boardY + 0.01, 0.4);
  for (const s of [-1, 1]) add(cockpit, new Mesh(new BoxGeometry(0.02, 0.5, 1.0), wood), s * (halfWidth - 0.03), 0.2, 0.6);
}

/** Seated pilot (outside view only), centred on the eye position. */
export function buildPilot(eye: Vector3, jacket: number): Group {
  const pilot = new Group();
  pilot.userData.hideInCockpit = true;
  const leather = mat(0x3b2416, { roughness: 0.9 });
  add(pilot, new Mesh(new BoxGeometry(0.42, 0.3, 0.3), mat(jacket)), eye.x, eye.y - 0.22, eye.z + 0.18);
  add(pilot, new Mesh(new BoxGeometry(0.2, 0.2, 0.22), leather), eye.x, eye.y + 0.02, eye.z + 0.1);
  add(pilot, new Mesh(new BoxGeometry(0.2, 0.045, 0.05), mat(0x9fb7c0, { metalness: 0.6, roughness: 0.2 })), eye.x, eye.y + 0.04, eye.z - 0.01);
  return pilot;
}

/**
 * German straight-armed cross (Balkenkreuz): black bars on a white border, facing +Z.
 * `size` is the overall width.
 */
export function balkenkreuz(size: number): Group {
  const g = new Group();
  const layers: [length: number, width: number, color: number][] = [
    [size, size * 0.34, 0xf1efe8], // white border
    [size * 0.84, size * 0.18, 0x141414], // black cross
  ];
  layers.forEach(([length, width, color], i) => {
    const m = mat(color, { polygonOffset: true, polygonOffsetFactor: -1 - i, polygonOffsetUnits: -4 - i * 4 });
    for (const [a, b] of [[length, width], [width, length]]) {
      const arm = new Mesh(new PlaneGeometry(a, b), m);
      arm.position.z = 0.002 * (i + 1);
      g.add(arm);
    }
  });
  return g;
}

/**
 * Animated defensive ring mount (`gun_ring_N` + `gun_pivot_N` + gunner figure hidden in gunner view)
 * plus the `gunner_N` mount anchor node.
 * Built facing `facing`: `'rear'` points along +Z at rest; `'front'` points along -Z at rest.
 */
export function buildGunnerRing(opts: {
  index: number;
  position: Vector3;
  facing: 'front' | 'rear';
  label: string;
  yawHalfArc: number;
  pitchMin: number;
  pitchMax: number;
  ringRadius?: number;
  twin?: boolean;
  jacket?: number;
  steel: MeshStandardMaterial;
}): { visual: Group; anchor: Object3D } {
  const { index, position, facing, label, yawHalfArc, pitchMin, pitchMax, steel } = opts;
  const r = opts.ringRadius ?? 0.36;
  const dirZ = facing === 'front' ? -1 : 1;

  const visual = new Group();
  visual.position.copy(position);

  // Fixed Scarff / Parabellum steel ring rim on the cockpit coaming.
  const rim = new Mesh(new RingGeometry(r - 0.035, r + 0.02, 16), steel);
  rim.rotation.x = -Math.PI / 2;
  visual.add(rim);

  // Traversing turret ring (`gun_ring_N`) rotates about local Y.
  const ring = new Group();
  ring.name = `gun_ring_${index}`;
  // Twin curved yoke arms rising from the ring to carry the gun pivot.
  for (const s of [-1, 1]) {
    ring.add(bar(new Vector3(s * r * 0.72, 0.0, dirZ * r * 0.55), new Vector3(s * 0.14, 0.24, dirZ * r * 0.85), 0.016, steel, 5));
  }
  ring.add(bar(new Vector3(-0.14, 0.24, dirZ * r * 0.85), new Vector3(0.14, 0.24, dirZ * r * 0.85), 0.016, steel, 5));

  // Gunner figure standing inside the ring (rotates with ring, hidden when player enters gunner view).
  const gunner = new Group();
  gunner.userData.hideInGunner = true;
  const leather = mat(0x3b2416, { roughness: 0.9 });
  add(gunner, new Mesh(new BoxGeometry(0.38, 0.34, 0.26), mat(opts.jacket ?? 0x4b3a28)), 0, 0.02, -dirZ * 0.10);
  add(gunner, new Mesh(new BoxGeometry(0.19, 0.19, 0.21), leather), 0, 0.26, -dirZ * 0.06);
  add(gunner, new Mesh(new BoxGeometry(0.19, 0.042, 0.05), mat(0x9fb7c0, { metalness: 0.6, roughness: 0.2 })), 0, 0.28, dirZ * 0.05);
  ring.add(gunner);

  // Elevating gun mount (`gun_pivot_N`) rotates about local X.
  const pivot = new Group();
  pivot.name = `gun_pivot_${index}`;
  pivot.position.set(0, 0.24, dirZ * r * 0.85);
  const offsets = opts.twin ? [-0.085, 0.085] : [0];
  const brass = mat(0x9a7b42, { metalness: 0.6, roughness: 0.35 });
  for (const gx of offsets) {
    // Cooling jacket + barrel + spade grip + top pan drum magazine (Lewis / Parabellum).
    add(pivot, new Mesh(new BoxGeometry(0.065, 0.075, 0.34), steel), gx, 0, dirZ * 0.02);
    add(pivot, new Mesh(new BoxGeometry(0.055, 0.055, 0.62), steel), gx, 0.01, dirZ * 0.40);
    add(pivot, new Mesh(new BoxGeometry(0.03, 0.03, 0.18), steel), gx, 0.01, dirZ * 0.78);
    add(pivot, new Mesh(new CircleGeometry(0.105, 12).rotateX(-Math.PI / 2), brass), gx, 0.085, dirZ * 0.08);
    add(pivot, new Mesh(new BoxGeometry(0.09, 0.045, 0.18), steel), gx, 0.065, dirZ * 0.08);
  }
  ring.add(pivot);
  visual.add(ring);

  // Contract anchor node (`gunner_N`) at eye/gun height.
  const anchor = new Object3D();
  anchor.name = `gunner_${index}`;
  anchor.position.set(position.x, position.y + 0.34, position.z);
  anchor.userData = { label, facing, yawHalfArc, pitchMin, pitchMax };

  return { visual, anchor };
}
