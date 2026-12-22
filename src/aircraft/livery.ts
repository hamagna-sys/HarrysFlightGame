import { BufferAttribute, Color, Material, Mesh, MeshStandardMaterial, Object3D } from 'three';

/** Colour swaps, old hex -> new hex (sRGB). */
export type Livery = Record<number, number>;

/**
 * Alternate paint schemes, by model id, applied to enemies in mirror matches (when an enemy
 * flies the same aircraft model as you or a friendly wingman) so you can tell friend from foe
 * without altering national emblems. Keys must match the model's colours exactly.
 */
export const ENEMY_LIVERIES: Record<string, Livery> = {
  // Camel: dark red dope, pale blue undersides (keeping RFC markings intact).
  'sopwith-camel': {
    0x57553a: 0x6e1d18, // khaki-green -> dark red
    0xd8ccaa: 0xa9bccb, // linen -> pale blue
  },
  // SPAD: dark grey-blue camouflage (keeping French cocardes & rudder stripes intact).
  'spad-xiii': {
    0x6f6440: 0x34404f, // brown -> slate
    0x4f5733: 0x262f3a, // green -> dark slate
    0xcfc4a2: 0x9aa4ab, // buff underside -> grey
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
  // SE5a: dark slate-blue enemy scheme.
  'se5a': {
    0x534c34: 0x2d3b4e, // PC10 olive -> slate blue
    0xd8cca8: 0x9aa4ab, // linen underside -> grey
  },
  // Albatros D.V: Prussian blue & charcoal Jasta enemy scheme.
  'albatros-dv': {
    0x9e1f1f: 0x1e2c48, // crimson spinner & tail -> Prussian dark blue
    0x435434: 0x2a2a2e, // dark green wings -> charcoal
    0x6b5362: 0x9e7a24, // mauve wings -> ochre gold
  },
  // Nieuport 17: crimson-red enemy sesquiplane.
  'nieuport-17': {
    0xcfd3d6: 0x8c2320, // silver -> crimson
    0xbfc5ca: 0x751d1a, // silver underside -> dark red
  },
  // Fokker E.III Eindecker: dark olive-grey enemy monoplane.
  'fokker-eiii': {
    0xdfd3b4: 0x565c4a, // cream linen -> dark olive-grey
    0xcfc2a2: 0x8d9488, // shaded linen -> muted grey
  },
  // Sopwith Triplane: deep crimson enemy triplane.
  'sopwith-triplane': {
    0x565038: 0x7c1d1a, // PC10 olive -> deep crimson
    0xdad0b0: 0xa0abb5, // linen -> slate grey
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
  // Sopwith Dolphin: dark charcoal-blue enemy scheme.
  'sopwith-dolphin': {
    0x514c36: 0x293647, // PC10 olive -> charcoal blue
    0xd9ceb0: 0x98a2aa, // linen -> grey
  },
  // Sopwith Pup: deep crimson & pale slate-blue enemy scheme.
  'sopwith-pup': {
    0x585339: 0x6f221c, // PC10 olive -> deep crimson
    0xdcceaa: 0xa4b4c2, // linen -> pale slate-blue
  },
  // Sopwith Snipe: dark RAF slate-navy enemy scheme.
  'sopwith-snipe': {
    0x4c4a33: 0x283648, // PC10 olive -> dark slate-navy
    0xd6caa8: 0x9ba6b0, // linen -> cool grey
  },
  // Airco DH.5: deep crimson-maroon enemy scheme.
  'airco-dh5': {
    0x554f37: 0x6b201b, // PC10 olive -> deep crimson-maroon
    0xdcceaa: 0x9aa8b4, // linen -> pale blue-grey
  },
  // Bristol M.1C: crimson-red & gunmetal enemy monoplane scheme.
  'bristol-m1c': {
    0x524d34: 0x8c211d, // PC10 olive -> crimson-red
    0xd9cda9: 0xe6dec6, // linen -> warm cream
    0xb8bcc0: 0x2a2d34, // spun aluminium spinner/cowl -> gunmetal
  },
  // Martinsyde F.4 Buzzard: dark slate-blue enemy interceptor scheme.
  'martinsyde-buzzard': {
    0x4f4830: 0x2b394a, // PC10 olive-brown -> dark slate-blue
    0xdad0ae: 0x9aa4ad, // cream linen -> pale grey
  },
  // Sopwith Salamander: dark navy & rust disruption trench-attack enemy scheme.
  'sopwith-salamander': {
    0x525436: 0x2b3646, // PC10 olive -> dark slate navy
    0x9b8048: 0x7a332b, // ochre -> rust crimson
    0x3b483d: 0x1f252e, // dark slate-green -> charcoal
    0xd7cba6: 0x98a2aa, // linen -> pale grey
  },
  // Albatros D.III: Prussian blue & dark slate/mauve/ochre enemy scheme.
  'albatros-diii': {
    0xa61d1d: 0x1f365c, // Jasta 11 crimson -> Prussian dark blue
    0x3e5232: 0x2c3238, // dark green -> dark slate
    0x6f432b: 0x4d3c52, // rust-brown -> deep mauve
    0x6b7f48: 0x9e8232, // light green -> ochre gold
  },
  // Pfalz D.III: dark Prussian slate & gold/navy Jasta enemy scheme.
  'pfalz-diii': {
    0xb9c0c6: 0x3a4858, // Silbergrau -> dark Prussian slate
    0xa2abb2: 0x2d3845, // silver underside -> deep slate
    0xa82222: 0xd6a628, // crimson -> gold-yellow
    0xd6a628: 0x1e2c48, // gold band/rudder -> navy blue
  },
  // Pfalz D.XII: crimson & Prussian blue enemy scheme.
  'pfalz-dxii': {
    0x4b5c6b: 0x8c2420, // slate blue-grey -> crimson
    0xe2ddd0: 0x24304a, // off-white tail -> dark Prussian blue
    0x465839: 0x33383f, // green -> charcoal
    0x6c5464: 0x9c7b2c, // mauve -> ochre
  },
  // Roland D.VI: dark slate-navy hull & crimson rudder enemy scheme.
  'roland-dvi': {
    0xc99652: 0x3c4d5e, // clinker spruce -> dark slate-navy
    0xa87638: 0x2a3644, // darker spruce band -> deep navy
    0x8a5b24: 0x1e2833, // strake ribs -> charcoal-navy
    0x455a37: 0x2f353d, // green -> charcoal
    0x6d5466: 0x9e7d2a, // mauve -> ochre
    0xe4dfd2: 0x9e2420, // off-white rudder -> crimson
  },
  // Siemens-Schuckert D.III: ochre-yellow & charcoal Jasta enemy scheme.
  'siemens-schuckert-diii': {
    0xa32222: 0xd4a226, // crimson -> ochre yellow
    0x243b5e: 0x2c2e33, // Jasta blue -> charcoal black
    0x4b5c38: 0x323d4c, // olive -> dark slate blue
    0x6e5466: 0x8f7438, // mauve -> ochre gold
  },
  // Halberstadt D.II: warm 1916 red-brown & gunmetal enemy scheme.
  'halberstadt-dii': {
    0x8f9c84: 0x6e4f38, // pale grey-green -> 1916 warm red-brown
    0xd6cca8: 0x9fb2bf, // cream linen -> pale sky blue
    0xa8adb0: 0x3b444c, // aluminium nose -> dark gunmetal
  },
  // Nieuport 11 "Bébé": dark slate & blue-grey enemy sesquiplane scheme.
  'nieuport-11': {
    0xe0d2ae: 0x364352, // cream linen -> dark slate
    0xd2c39d: 0x9aa6b2, // underside linen -> cool grey
    0x9b8252: 0x364352, // tan camo -> dark slate
    0x52613b: 0x242e3b, // olive camo -> deep charcoal-blue
  },
  // Nieuport 28: night-slate & steel blue-grey enemy scheme.
  'nieuport-28': {
    0x4b5835: 0x283342, // olive -> dark slate
    0x9c824c: 0x465566, // tan -> steel blue-grey
    0x6c4c34: 0x202731, // brown -> charcoal
    0xd6caa4: 0x9aa4ad, // buff underside -> pale grey
  },
  // SPAD VII: dark slate-navy enemy scheme.
  'spad-vii': {
    0xe3d5b2: 0x364454, // cream CDL -> dark slate-navy
    0xd2c49e: 0x9aa4ab, // underside -> pale grey
  },
  // Hanriot HD.1: dark Prussian blue & crimson-band Belgian enemy scheme.
  'hanriot-hd1': {
    0xcfd4d9: 0x2f435a, // silver-grey -> dark slate-blue
    0xbbc2c9: 0x8a95a0, // underside silver -> muted steel
    0x263b5e: 0x9e2420, // dark-blue band -> crimson
  },
  // Morane-Saulnier N: olive-grey & charcoal-spinner enemy scheme.
  'morane-saulnier-n': {
    0xe0d2ae: 0x56604c, // cream linen -> olive-grey
    0xc9b994: 0x8b958c, // underside -> grey-green
    0xbac0c4: 0x32373e, // spun aluminium spinner -> charcoal
  },
  // Morane-Saulnier AI: dark slate-navy & charcoal parasol enemy scheme.
  'morane-saulnier-ai': {
    0x8e794a: 0x364454, // tan camo -> slate-navy
    0x4b5834: 0x242e3b, // olive -> deep slate
    0x6b4d35: 0x4a5562, // brown -> steel grey
    0xd5c9a4: 0x9aa6b0, // buff underside -> pale grey
    0xb0b5ba: 0x2c323b, // cowl -> dark gunmetal
  },
  // Ansaldo A.1 Balilla: dark slate-blue & navy Italian enemy scheme.
  'ansaldo-balilla': {
    0xc29356: 0x364352, // varnished birch -> dark slate
    0xa97b42: 0x28323e, // shaded birch -> deeper slate
    0xdfd4b4: 0x6e7366, // cream linen -> muted olive-grey
    0xd2c6a4: 0x969fa8, // underside -> cool grey
    0x7c181a: 0x1e2c48, // crimson trim -> navy
    0x244f2e: 0x2a3542, // racing green -> charcoal-blue
  },
  // Ansaldo SVA: dark slate-navy & crimson-trim Italian raider enemy scheme.
  'ansaldo-sva': {
    0xc69658: 0x344252, // birch plywood -> dark slate-navy
    0xaa7c42: 0x26313e, // shaded birch -> deep navy
    0xe0d5b5: 0x6a7264, // cream linen -> olive-grey
    0xd1c5a3: 0x959ea6, // underside -> pale grey
    0x264d30: 0x7a1c1c, // green nose accent -> deep crimson
  },
  // Phönix D.I: dark slate-blue & terracotta Austro-Hungarian enemy scheme.
  'phonix-di': {
    0x5d6238: 0x2b394a, // olive -> dark slate-blue
    0xa3894c: 0x7c362c, // ochre -> terracotta crimson
    0xb88446: 0x4b5866, // plywood -> steel blue-grey
    0xdad0b2: 0xa2adb8, // linen underside -> cool grey
  },
  // Aviatik D.I "Berg": midnight slate & plum-grey Austro-Hungarian enemy scheme.
  'aviatik-di': {
    0x56643a: 0x263547, // olive -> midnight slate
    0xb58f48: 0x627382, // ochre -> blue-grey
    0x8f4c30: 0x3b2c3d, // burnt sienna -> dark plum
    0xdcd1b2: 0xa0abb5, // linen underside -> cool grey
  },
  // Hansa-Brandenburg D.I: slate-blue hull & olive-green wings enemy scheme.
  'hansa-brandenburg-di': {
    0xc69352: 0x3b4d5e, // varnished plywood -> slate blue
    0xa9783e: 0x2a3744, // shaded plywood -> dark navy
    0xe2d5b2: 0x4d5b42, // cream wings -> olive green
    0xd2c49f: 0x9eb4c2, // underside -> pale sky blue
  },
  // Sikorsky S-16: dark slate-grey & crimson Imperial Russian enemy scheme.
  'sikorsky-s16': {
    0xe4d8b6: 0x475563, // cream linen -> slate grey
    0xd4c6a0: 0x98a8b5, // underside -> cool blue-grey
    0x3b4f34: 0x7a2622, // dark Russian green -> crimson
    0xb88446: 0x4a3d33, // wood cheeks -> dark walnut
  },
  // Airco DH.2: dark crimson-maroon enemy pusher scheme.
  'airco-dh2': {
    0x5c553b: 0x6f221d, // PC10 olive -> deep maroon
    0xdccfa9: 0xa2b0bc, // linen -> pale blue-grey
  },
  // Royal Aircraft Factory FE.2b: dark slate-navy enemy pusher scheme.
  'raf-fe2b': {
    0x57523a: 0x2c3b4c, // PC10 olive -> slate navy
    0xd9cda8: 0x9aa4ac, // linen -> pale grey
  },
  // Bristol F.2b Fighter: dark charcoal-green & steel enemy two-seater scheme.
  'bristol-f2b': {
    0x4f4b34: 0x2b3442, // PC10 olive -> dark steel blue
    0xd8cca8: 0x99a4ad, // linen -> muted grey
  },
  // Halberstadt CL.II: dark navy & ochre Schlachtstaffel enemy scheme.
  'halberstadt-clii': {
    0x465836: 0x253244, // olive green -> dark navy
    0x6b5263: 0x9b7a26, // mauve -> ochre gold
    0x9b2420: 0xd4a428, // red spinner -> yellow spinner
  },
  // Sopwith 1½ Strutter: deep crimson & pale slate enemy two-seater scheme.
  'sopwith-strutter': {
    0x565138: 0x6c211c, // PC10 olive -> deep crimson
    0xd9cda9: 0x9faeb8, // linen -> pale slate-blue
  },
  // Royal Aircraft Factory RE.8: dark slate-navy enemy recon scheme.
  'raf-re8': {
    0x514d36: 0x2c3b4c, // PC10 olive -> dark slate-navy
    0xd7cba6: 0x99a5ae, // linen -> muted grey
  },
  // Royal Aircraft Factory B.E.2c: dark slate-blue enemy recon scheme.
  'raf-be2c': {
    0x766e4c: 0x354454, // khaki-tan linen -> dark slate-blue
    0xd8ccb0: 0x9aa6af, // cream linen -> pale grey
  },
  // Farman MF.7 "Longhorn": muted olive-grey enemy pioneer pusher scheme.
  'farman-mf7-longhorn': {
    0xe3d8b8: 0x5c6452, // cream linen -> olive-grey
    0xd0c39f: 0x8e9688, // shaded linen -> muted grey-green
  },
  // Blériot XI-2: dark slate-grey enemy pioneer monoplane scheme.
  'bleriot-xi': {
    0xe7dcbf: 0x565e68, // cream linen -> dark slate-grey
    0xd2c4a0: 0x8b949e, // shaded linen -> cool grey
  },
  // Etrich Taube: dark Prussian slate enemy dove-wing scheme.
  'etrich-taube': {
    0xe8ddc0: 0x46515c, // translucent cream linen -> Prussian slate
    0xd3c6a4: 0x7e8a94, // shaded linen -> muted steel-grey
  },
  // Hannover CL.III: dark navy, ochre & yellow-spinner enemy scheme.
  'hannover-cliii': {
    0x475a38: 0x253345, // olive green -> dark navy
    0x6c5164: 0x997926, // mauve -> ochre gold
    0x8d7b48: 0x556474, // ochre -> blue-grey
    0x565e40: 0x323b48, // hull olive -> charcoal-slate
    0x9c2622: 0xd4a428, // red spinner -> yellow spinner
  },
  // LFG Roland C.II "Walfisch": dark slate & olive-green enemy whale scheme.
  'roland-cii': {
    0x9cb8c9: 0x3b4d5e, // sky blue -> dark slate
    0x85a1b3: 0x6d7c89, // shaded blue -> steel grey
    0xa9c3d1: 0x4c5d42, // pale blue wings -> olive green
  },
  // Junkers J.I: dark navy, ochre & charcoal-armour enemy scheme.
  'junkers-ji': {
    0x4a5b38: 0x243346, // olive green -> dark navy
    0x6b5365: 0x9b7926, // mauve -> ochre gold
    0x707982: 0x3b424a, // steel armour -> dark gunmetal
    0x535b63: 0x282e35, // shaded armour -> charcoal
  },
  // Salmson 2A2: dark slate-navy French 5-tone enemy scheme.
  'salmson-2a2': {
    0x4c5a35: 0x2a3646, // olive -> dark slate
    0xa1864e: 0x4e5f72, // tan -> steel blue-grey
    0x6c4b32: 0x222a34, // brown -> charcoal
    0x35462b: 0x1a222c, // dark green -> deep navy
    0xd7cba4: 0x9aa4ad, // buff underside -> cool grey
  },
  // Breguet 14: olive-drab & steel-nose enemy day-bomber scheme.
  'breguet-14': {
    0xdfd1a7: 0x4b5839, // cream linen -> olive drab
    0xcfc093: 0x7c8a96, // underside -> blue-grey
    0xb4bcc2: 0x3b444e, // duralumin nose -> dark gunmetal
  },
  // Gotha G.V: night-raider dark slate & charcoal enemy scheme.
  'gotha-gv': {
    0x99b3c2: 0x2f3b47, // sky blue upper -> dark slate
    0xb4cad6: 0x45505c, // pale blue underside -> muted charcoal
  },
  // Handley Page O/400: dark midnight-blue enemy night-bomber scheme.
  'handley-page-o400': {
    0x353e2c: 0x222c3c, // NIVO dark green -> midnight blue
    0x2b3324: 0x1a222f, // darker green trim -> deeper navy
  },
  // Zeppelin-Staaken R.VI: deep charcoal, rust-crimson & muted ochre night-giant enemy scheme.
  'zeppelin-staaken-rvi': {
    0x4c5d6e: 0x2a313b, // dark night slate -> deep charcoal
    0x6e5668: 0x853b34, // night mauve -> rust crimson
    0x546347: 0x76683e, // night olive -> muted ochre
    0xa8bcc6: 0x6c7a84, // pale blue-grey underside -> slate grey
  },
  // Caproni Ca.3: Alpine olive-slate & dark navy twin-boom enemy scheme.
  'caproni-ca3': {
    0xe2d5b0: 0x4c5846, // cream linen -> Alpine olive-slate
    0xd2c49e: 0x8e99a2, // shaded linen underside -> cool blue-grey
    0xc29052: 0x344250, // varnished wood nacelle & booms -> dark slate-navy
    0xa6763c: 0x26313d, // shaded wood -> deep navy
  },
  // Sikorsky Ilya Muromets: dark Russian olive-green & slate-steel cabin enemy scheme.
  'ilya-muromets': {
    0xe6dab8: 0x4c583c, // cream linen -> dark Russian olive-green
    0xd5c69e: 0x8d9ca6, // shaded underside -> cool blue-grey
    0x9b6232: 0x3a424d, // varnished mahogany cabin -> dark slate-steel
    0x7b4a22: 0x2a313a, // dark mahogany trim -> deep charcoal-slate
  },
  // A6M2 Zero: late-war IJN dark green upper over muted slate underside.
  'a6m2-zero': {
    0xb8beb2: 0x354834, // Ame-iro grey-green -> IJN dark green
    0x9ea69a: 0x7c8682, // underside -> darker slate
  },
  // Spitfire Mk Ia: dark slate-blue & charcoal enemy scheme (keeping RAF roundels, fin flash & gun patches intact).
  'spitfire-mk1a': {
    0x6b563c: 0x2e3b4e, // Dark Earth -> dark slate blue
    0x435036: 0x232930, // Dark Green -> charcoal
    0xbecdb4: 0x949ea6, // Sky Type S -> muted grey
  },
  // Bf 109 E: dark slate night-fighter scheme with crimson nose & rudder.
  'bf109-e': {
    0xd4a428: 0x9e1b17, // yellow nose & rudder -> crimson
    0x444e3a: 0x27303b, // RLM 71 -> dark slate
    0x6b7064: 0x3d4854, // RLM 02 -> steel blue-grey
    0x8eb0c2: 0x6c7c8c, // RLM 65 -> muted slate blue
  },
  // P-40E Warhawk: desert sand & azure Kittyhawk scheme (keeping USAAF stars, sharkmouth & red spinner intact).
  'p40-warhawk': {
    0x4b5338: 0xb89660, // Olive Drab -> desert sand
    0x8e969c: 0x7ca2bd, // Neutral Grey -> pale azure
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
