import { IcosahedronGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { createRng } from './noise';

export interface CloudStyle {
  color?: number;
  emissive?: number;
  emissiveIntensity?: number;
  baseHeight?: number;
}

/** Low-poly cumulus clusters drawn with a single instanced mesh. */
export function createClouds(seed = 42, clusters = 90, spread = 15000, style: CloudStyle = {}): InstancedMesh {
  const rng = createRng(seed);
  const puffs: Matrix4[] = [];
  const m = new Matrix4();
  const q = new Quaternion();
  const s = new Vector3();
  const p = new Vector3();
  const baseY = style.baseHeight ?? 1700;

  for (let i = 0; i < clusters; i++) {
    const cx = (rng() * 2 - 1) * spread;
    const cz = (rng() * 2 - 1) * spread;
    const cy = baseY + rng() * 900;
    const size = 120 + rng() * 220;
    const count = 5 + Math.floor(rng() * 6);
    for (let j = 0; j < count; j++) {
      const r = size * (0.5 + rng() * 0.6);
      p.set(cx + (rng() * 2 - 1) * size * 1.6, cy + rng() * size * 0.5, cz + (rng() * 2 - 1) * size);
      s.set(r, r * (0.55 + rng() * 0.25), r);
      q.setFromAxisAngle(new Vector3(0, 1, 0), rng() * Math.PI);
      puffs.push(m.compose(p, q, s).clone());
    }
  }

  const mesh = new InstancedMesh(
    new IcosahedronGeometry(1, 1),
    new MeshStandardMaterial({
      color: style.color ?? 0xffffff,
      flatShading: true,
      roughness: 1,
      emissive: style.emissive ?? 0x9fb4c8,
      emissiveIntensity: style.emissiveIntensity ?? 0.45,
    }),
    puffs.length,
  );
  puffs.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}
