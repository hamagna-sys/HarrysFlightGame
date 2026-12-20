import { BufferAttribute, Color, Material, Mesh, MeshStandardMaterial, Object3D } from 'three';

/** Colour swaps, old hex -> new hex (sRGB). */
export type Livery = Record<number, number>;

/**
 * Enemy colours, by model id, so an enemy never looks like your own plane even when it's
 * the same type. Keys must match the model's colours exactly.
 */
export const ENEMY_LIVERIES: Record<string, Livery> = {
  // Camel: dark red dope, pale blue undersides, black-and-white markings.
  'sopwith-camel': {
    0x57553a: 0x6e1d18, // khaki-green -> dark red
    0xd8ccaa: 0xa9bccb, // linen -> pale blue
    0x1f3784: 0x141414, // roundel blue -> black
    0xb3242a: 0x141414, // roundel red -> black
  },
  // SPAD: dark grey-blue camouflage, black-and-white cocardes.
  'spad-xiii': {
    0x6f6440: 0x34404f, // brown -> slate
    0x4f5733: 0x262f3a, // green -> dark slate
    0xcfc4a2: 0x9aa4ab, // buff underside -> grey
    0x1f3a8a: 0x141414, // cocarde blue -> black
    0xb42a2a: 0x141414, // cocarde red -> black
  },
  // Fokker Dr.I: the famous all-red triplane look.
  'fokker-dr1': {
    0x5e6236: 0x9e1b17, // streaky olive -> red
    0x4b4f2b: 0x86140f, // darker olive streaks -> darker red
    0x9cb5c4: 0x9e1b17, // pale blue underside -> red
  },
  // Fokker D.VII: Jasta 18's red nose and white tail become a yellow nose and a dark blue tail.
  'fokker-dvii': {
    0xa82020: 0xd1a21f, // red -> yellow
    0xe8e4d8: 0x24304a, // white -> dark blue
  },
  // SE5a: dark slate-blue enemy scheme with black markings.
  'se5a': {
    0x534c34: 0x2d3b4e, // PC10 olive -> slate blue
    0xd8cca8: 0x9aa4ab, // linen underside -> grey
    0x1b3a7a: 0x141414, // roundel blue -> black
    0xa82424: 0x141414, // roundel red -> black
  },
  // Albatros D.V: Prussian blue & charcoal Jasta enemy scheme.
  'albatros-dv': {
    0x9e1f1f: 0x1e2c48, // crimson spinner & tail -> Prussian dark blue
    0x435434: 0x2a2a2e, // dark green wings -> charcoal
    0x6b5362: 0x9e7a24, // mauve wings -> ochre gold
  },
  // Nieuport 17: crimson-red enemy sesquiplane with black markings.
  'nieuport-17': {
    0xcfd3d6: 0x8c2320, // silver -> crimson
    0xbfc5ca: 0x751d1a, // silver underside -> dark red
    0x1f3a8a: 0x141414, // cocarde blue -> black
    0xb42a2a: 0x141414, // cocarde red -> black
  },
  // Fokker E.III Eindecker: dark olive-grey enemy monoplane.
  'fokker-eiii': {
    0xdfd3b4: 0x565c4a, // cream linen -> dark olive-grey
    0xcfc2a2: 0x8d9488, // shaded linen -> muted grey
  },
  // Sopwith Triplane: deep crimson enemy triplane with black markings.
  'sopwith-triplane': {
    0x565038: 0x7c1d1a, // PC10 olive -> deep crimson
    0xdad0b0: 0xa0abb5, // linen -> slate grey
    0x1b3a7a: 0x141414, // roundel blue -> black
    0xa82424: 0x141414, // roundel red -> black
  },
  // Fokker D.VIII: crimson cowling & slate-blue parasol wing enemy scheme.
  'fokker-dviii': {
    0xd4a428: 0x9e1b17, // yellow nose & rudder -> crimson
    0x5b6438: 0x313c4a, // olive parasol wing -> dark slate
    0x4b5332: 0x262d36, // dark olive tail -> charcoal
  },
  // Junkers D.I: dark navy & ochre corrugated metal enemy scheme.
  'junkers-di': {
    0x4d5a3b: 0x233144, // green -> dark navy
    0x6c5664: 0x9c7b28, // mauve -> ochre gold
  },
  // Sopwith Dolphin: dark charcoal-blue enemy scheme with black markings.
  'sopwith-dolphin': {
    0x514c36: 0x293647, // PC10 olive -> charcoal blue
    0xd9ceb0: 0x98a2aa, // linen -> grey
    0x1b3a7a: 0x141414, // roundel blue -> black
    0xa82424: 0x141414, // roundel red -> black
  },
  // Airco DH.2: dark crimson-maroon enemy pusher scheme with black markings.
  'airco-dh2': {
    0x5c553b: 0x6f221d, // PC10 olive -> deep maroon
    0xdccfa9: 0xa2b0bc, // linen -> pale blue-grey
    0x1b3a7a: 0x141414, // roundel blue -> black
    0xa82424: 0x141414, // roundel red -> black
  },
  // Royal Aircraft Factory FE.2b: dark slate-navy enemy pusher scheme.
  'raf-fe2b': {
    0x57523a: 0x2c3b4c, // PC10 olive -> slate navy
    0xd9cda8: 0x9aa4ac, // linen -> pale grey
    0x1b3a7a: 0x141414, // roundel blue -> black
    0xa82424: 0x141414, // roundel red -> black
  },
  // Bristol F.2b Fighter: dark charcoal-green & steel enemy two-seater scheme.
  'bristol-f2b': {
    0x4f4b34: 0x2b3442, // PC10 olive -> dark steel blue
    0xd8cca8: 0x99a4ad, // linen -> muted grey
    0x1b3a7a: 0x141414, // roundel blue -> black
    0xa82424: 0x141414, // roundel red -> black
  },
  // Halberstadt CL.II: dark navy & ochre Schlachtstaffel enemy scheme.
  'halberstadt-clii': {
    0x465836: 0x253244, // olive green -> dark navy
    0x6b5263: 0x9b7a26, // mauve -> ochre gold
    0x9b2420: 0xd4a428, // red spinner -> yellow spinner
  },
  // Gotha G.V: night-raider dark slate & charcoal enemy scheme.
  'gotha-gv': {
    0x99b3c2: 0x2f3b47, // sky blue upper -> dark slate
    0xb4cad6: 0x45505c, // pale blue underside -> muted charcoal
  },
  // Handley Page O/400: dark midnight-blue enemy night-bomber scheme with black markings.
  'handley-page-o400': {
    0x353e2c: 0x222c3c, // NIVO dark green -> midnight blue
    0x2b3324: 0x1a222f, // darker green trim -> deeper navy
    0x1c3054: 0x141414, // roundel blue -> black
    0x992424: 0x141414, // roundel red -> black
  },
  // A6M2 Zero: late-war IJN dark green upper over muted slate underside.
  'a6m2-zero': {
    0xb8beb2: 0x354834, // Ame-iro grey-green -> IJN dark green
    0x9ea69a: 0x7c8682, // underside -> darker slate
  },
  // Spitfire Mk Ia: dark slate-blue & charcoal enemy scheme with black roundels.
  'spitfire-mk1a': {
    0x6b563c: 0x2e3b4e, // Dark Earth -> dark slate blue
    0x435036: 0x232930, // Dark Green -> charcoal
    0xbecdb4: 0x949ea6, // Sky Type S -> muted grey
    0x1b3466: 0x141414, // roundel blue -> black
    0xa82424: 0x141414, // roundel red -> black
  },
  // Bf 109 E: dark slate night-fighter scheme with crimson nose & rudder.
  'bf109-e': {
    0xd4a428: 0x9e1b17, // yellow nose & rudder -> crimson
    0x444e3a: 0x27303b, // RLM 71 -> dark slate
    0x6b7064: 0x3d4854, // RLM 02 -> steel blue-grey
    0x8eb0c2: 0x6c7c8c, // RLM 65 -> muted slate blue
  },
  // P-40E Warhawk: desert sand & azure Kittyhawk scheme with dark charcoal roundels.
  'p40-warhawk': {
    0x4b5338: 0xb89660, // Olive Drab -> desert sand
    0x8e969c: 0x7ca2bd, // Neutral Grey -> pale azure
    0x1b3466: 0x1c1c1c, // star blue -> charcoal
    0xb82226: 0x222222, // spinner & jaw red -> dark charcoal
  },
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
