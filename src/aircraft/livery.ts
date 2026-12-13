import { BufferAttribute, Color, Material, Mesh, MeshStandardMaterial, Object3D } from 'three';

/** Colour swaps, old hex -> new hex (sRGB). */
export type Livery = Record<number, number>;

/** Enemy colours for the Camel: dark red dope, pale blue undersides, black-and-white markings. */
export const ENEMY_LIVERY: Livery = {
  0x57553a: 0x6e1d18, // khaki-green -> dark red
  0xd8ccaa: 0xa9bccb, // linen -> pale blue
  0x1f3784: 0x141414, // roundel blue -> black
  0xb3242a: 0x141414, // roundel red -> black
};

const _a = new Color();
const _b = new Color();

function close(a: Color, b: Color): boolean {
  return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 0.02;
}

/**
 * Repaint a model: material colours and baked vertex colours that match a key are
 * replaced. Materials are cloned first, so other copies of the model are untouched.
 */
export function applyLivery(root: Object3D, livery: Livery): void {
  const swaps = Object.entries(livery).map(([from, to]) => [new Color(Number(from)), new Color(to)] as const);
  const done = new Map<Material, Material>();
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const recolour = (m: Material): Material => {
      if (done.has(m)) return done.get(m)!;
      let out = m;
      if (m instanceof MeshStandardMaterial) {
        const hit = swaps.find(([from]) => close(m.color, from));
        if (hit) {
          out = m.clone();
          (out as MeshStandardMaterial).color.copy(hit[1]);
        }
      }
      done.set(m, out);
      return out;
    };
    o.material = Array.isArray(o.material) ? o.material.map(recolour) : recolour(o.material);

    const col = o.geometry.getAttribute('color') as BufferAttribute | undefined;
    if (col) {
      o.geometry = o.geometry.clone();
      const c = o.geometry.getAttribute('color') as BufferAttribute;
      for (let i = 0; i < c.count; i++) {
        _a.fromBufferAttribute(c, i);
        const hit = swaps.find(([from]) => close(_a, from));
        if (hit) {
          _b.copy(hit[1]);
          c.setXYZ(i, _b.r, _b.g, _b.b);
        }
      }
      c.needsUpdate = true;
    }
  });
}
