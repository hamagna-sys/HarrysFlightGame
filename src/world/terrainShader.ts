import {
  Color,
  DataTexture,
  LinearFilter,
  MeshStandardMaterial,
  RGBAFormat,
  UnsignedByteType,
} from 'three';
import type { FlatArea, TerrainShape } from './Terrain';
import { distanceToPolyline, frontLineOffset, SOMME_RIVER_PATH, ANCRE_RIVER_PATH } from './Somme';
import { WF_BROOK_PATH, WF_RIVER_PATH, wfFrontLineOffset } from './WesternFront';

/**
 * Per-pixel GLSL terrain detail shader (Option B) patched onto MeshStandardMaterial
 * so Three.js keeps full PBR sunlight, PCF shadows, fog, hemisphere fill, and ACES tone mapping.
 *
 * Adds razor-sharp world-space detail on top of the low-poly height grid:
 * - Slightly rotated rectangular French farmland plots with dark hedgerows & per-plot plowed furrows
 * - Distance-faded high-frequency grass/soil grain (crisp speed cues even at 5 m AGL)
 * - Limestone escarpment strata on steep slopes and high crests
 * - Two-scale Worley/cellular shell craters, chalk rims, mud streaks, & rainwater puddles in No Man's Land
 */

const MASK_RES = 256;
const MAX_FRONT_DIST = 2000;
const MAX_RIVER_DIST = 600;
const MAX_FIELD_DIST = 600;

/** Bake a compact 256×256 RGBA distance mask (R = front distance, G = river distance, B = airfield clearance). */
function bakeTerrainMask(shape: TerrainShape, size: number, flats: readonly FlatArea[]): DataTexture {
  const data = new Uint8Array(MASK_RES * MASK_RES * 4);
  const half = size / 2;
  const isWf = shape === 'western-front';
  const isSomme = shape === 'somme';

  for (let iz = 0; iz < MASK_RES; iz++) {
    const z = -half + ((iz + 0.5) / MASK_RES) * size;
    for (let ix = 0; ix < MASK_RES; ix++) {
      const x = -half + ((ix + 0.5) / MASK_RES) * size;

      let dFront = MAX_FRONT_DIST;
      let dRiver = MAX_RIVER_DIST;
      if (isWf) {
        dFront = Math.abs(wfFrontLineOffset(x, z));
        dRiver = Math.min(distanceToPolyline(x, z, WF_RIVER_PATH), distanceToPolyline(x, z, WF_BROOK_PATH));
      } else if (isSomme) {
        dFront = Math.abs(frontLineOffset(x, z));
        dRiver = Math.min(distanceToPolyline(x, z, SOMME_RIVER_PATH), distanceToPolyline(x, z, ANCRE_RIVER_PATH));
      }

      let dField = MAX_FIELD_DIST;
      for (const f of flats) {
        const dx = x - f.x;
        const dz = z - f.z;
        const along = dx * Math.sin(f.heading) - dz * Math.cos(f.heading);
        const across = dx * Math.cos(f.heading) + dz * Math.sin(f.heading);
        const out = Math.hypot(
          Math.max(0, Math.abs(along) - f.halfLength - 90),
          Math.max(0, Math.abs(across) - f.halfWidth - 90),
        );
        if (out < dField) dField = out;
      }

      const o = (iz * MASK_RES + ix) * 4;
      data[o] = Math.min(255, Math.round((Math.min(dFront, MAX_FRONT_DIST) / MAX_FRONT_DIST) * 255));
      data[o + 1] = Math.min(255, Math.round((Math.min(dRiver, MAX_RIVER_DIST) / MAX_RIVER_DIST) * 255));
      data[o + 2] = Math.min(255, Math.round((Math.min(dField, MAX_FIELD_DIST) / MAX_FIELD_DIST) * 255));
      data[o + 3] = 255;
    }
  }

  const tex = new DataTexture(data, MASK_RES, MASK_RES, RGBAFormat, UnsignedByteType);
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

const VERT_COMMON = /* glsl */ `
varying vec3 vTerrainWorldPos;
varying vec3 vTerrainWorldNormal;
`;

const VERT_PROJECT = /* glsl */ `
vec4 tWorldPos = modelMatrix * vec4(transformed, 1.0);
vTerrainWorldPos = tWorldPos.xyz;
vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
`;

const FRAG_COMMON = /* glsl */ `
uniform sampler2D uMaskTex;
uniform float uTerrainHalf;
uniform float uMode; // 0 = island, 1 = flat, 2 = somme, 3 = western-front
uniform vec3 uColMeadow;
uniform vec3 uColOlive;
uniform vec3 uColWheat;
uniform vec3 uColRusset;
uniform vec3 uColPlough;
uniform vec3 uColHedge;
uniform vec3 uColMud;
uniform vec3 uColSilt;
uniform vec3 uColChalk;
uniform vec3 uColStone;
uniform vec3 uColRockDark;
uniform vec3 uColTrench;
uniform vec3 uColPuddle;
uniform vec3 uColMarsh;
varying vec3 vTerrainWorldPos;
varying vec3 vTerrainWorldNormal;

float tHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float tNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = tHash21(i);
  float b = tHash21(i + vec2(1.0, 0.0));
  float c = tHash21(i + vec2(0.0, 1.0));
  float d = tHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// Fast cellular crater layer returning vec3(rimFactor, pitFactor, puddleFactor).
vec3 tCraterLayer(vec2 xz, float cellSize, float wetChance) {
  vec2 g = xz / cellSize;
  vec2 ip = floor(g);
  vec2 fp = fract(g);
  float rim = 0.0;
  float pit = 0.0;
  float pud = 0.0;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 off = vec2(float(dx), float(dy));
      vec2 cell = ip + off;
      float h1 = tHash21(cell + 17.3);
      if (h1 < 0.34) continue;
      vec2 center = off + vec2(tHash21(cell + 3.1), tHash21(cell + 9.7)) * 0.64 + 0.18;
      float rad = mix(0.18, 0.34, tHash21(cell + 29.4));
      float d = length(fp - center) / rad;
      if (d < 1.25) {
        float r = 1.0 - smoothstep(0.0, 0.32, abs(d - 0.90));
        float p = 1.0 - smoothstep(0.15, 0.72, d);
        float w = (tHash21(cell + 53.8) < wetChance) ? (1.0 - smoothstep(0.22, 0.46, d)) : 0.0;
        rim = max(rim, r);
        pit = max(pit, p);
        pud = max(pud, w);
      }
    }
  }
  return vec3(rim, pit, pud);
}
`;

const FRAG_COLOR = /* glsl */ `
{
  vec2 wxz = vTerrainWorldPos.xz;
  float wy = vTerrainWorldPos.y;
  float slope = 1.0 - clamp(abs(vTerrainWorldNormal.y), 0.0, 1.0);
  float camDist = length(vTerrainWorldPos - cameraPosition);
  float detailFade = 1.0 - smoothstep(1400.0, 6200.0, camDist);
  float microFade = 1.0 - smoothstep(260.0, 1450.0, camDist);

  if (wy > 1.5) {
    if (uMode < 0.5) {
      // Island: keep vertex colors, layer crisp world-space grass/rock micro-grain & strata.
      float grain = (tNoise(wxz * 0.08) - 0.5) * 0.18 * detailFade + (tNoise(wxz * 0.32) - 0.5) * 0.12 * microFade;
      diffuseColor.rgb *= (1.0 + grain);
      if (slope > 0.25) {
        float strata = sin(wy * 0.55 + tNoise(wxz * 0.03) * 3.0) * 0.5 + 0.5;
        vec3 rock = mix(uColRockDark, uColStone, strata);
        diffuseColor.rgb = mix(diffuseColor.rgb, rock, smoothstep(0.25, 0.45, slope) * 0.45);
      }
    } else {
      vec2 muv = clamp((wxz + uTerrainHalf) / (uTerrainHalf * 2.0), 0.0, 1.0);
      vec3 mask = texture2D(uMaskTex, muv).rgb;
      float dFront = mask.r * ${MAX_FRONT_DIST.toFixed(1)};
      float dRiver = mask.g * ${MAX_RIVER_DIST.toFixed(1)};
      float dField = mask.b * ${MAX_FIELD_DIST.toFixed(1)};

      // Slightly rotated Picardy/Flanders rectangular farmland plots.
      float ca = cos(0.24);
      float sa = sin(0.24);
      vec2 rxy = vec2(wxz.x * ca - wxz.y * sa, wxz.x * sa + wxz.y * ca);
      vec2 plotSize = (uMode > 2.5) ? vec2(215.0, 152.0) : vec2(230.0, 165.0);
      vec2 pid = floor(rxy / plotSize);
      vec2 puv = fract(rxy / plotSize);
      float ph = tHash21(pid + 7.13);

      vec3 col = uColMeadow;
      if (ph < 0.22) col = uColOlive;
      else if (ph < 0.40) col = uColWheat;
      else if (ph < 0.56) col = uColRusset;
      else if (ph < 0.72) col = uColPlough;

      // Subtle per-plot tonal variation.
      col *= mix(0.88, 1.14, tHash21(pid + 41.7));

      // Damp river meadow shading along valleys.
      if (uMode > 1.5 && dRiver < 240.0) {
        col = mix(col, uColMarsh, (1.0 - smoothstep(45.0, 240.0, dRiver)) * 0.62);
      }

      // Per-plot plowed furrow rows (faded smoothly with distance to prevent shimmering).
      if (ph >= 0.22 && ph < 0.72) {
        float dirAxis = (tHash21(pid + 83.2) > 0.5) ? rxy.x : rxy.y;
        float furrow = sin(dirAxis * 0.62) * 0.5 + 0.5;
        col *= mix(1.0, 0.88 + furrow * 0.22, detailFade * 0.9);
      }

      // Dark hedgerow borders framing plots outside No Man's Land & cleared airfield grounds.
      float edgeDist = min(min(puv.x, 1.0 - puv.x) * plotSize.x, min(puv.y, 1.0 - puv.y) * plotSize.y);
      float hedgeClear = smoothstep(320.0, 520.0, dFront) * smoothstep(20.0, 120.0, dField);
      if (edgeDist < 7.0 && hedgeClear > 0.01) {
        float ht = (1.0 - smoothstep(1.8, 7.0, edgeDist)) * hedgeClear * 0.82;
        col = mix(col, uColHedge, ht);
      }

      // Crisp world-space soil & grass micro-grain (great takeoff/low-level speed feel).
      float grain = (tNoise(wxz * 0.055) - 0.5) * 0.16
                  + (tNoise(wxz * 0.16) - 0.5) * 0.14 * detailFade
                  + (tNoise(wxz * 0.55) - 0.5) * 0.11 * microFade;
      col *= (1.0 + grain);

      // Horizontal limestone escarpment strata on steep slopes and high crests.
      if (uMode > 2.5 && (wy > 148.0 || slope > 0.14)) {
        float rockMask = clamp(smoothstep(148.0, 220.0, wy) * 0.52 + smoothstep(0.14, 0.34, slope) * 0.78, 0.0, 0.82);
        float strata = sin(wy * 0.65 + tNoise(wxz * 0.025) * 3.2) * 0.5 + 0.5;
        vec3 rockCol = mix(uColRockDark, uColStone, strata);
        col = mix(col, rockCol, rockMask);
      }

      // No Man's Land churned mud, chalk streaks, & dual-scale shell craters (Somme & Western Front).
      if (uMode > 1.5) {
        float scarWidth = (uMode > 2.5) ? 520.0 : 410.0;
        float coreWidth = (uMode > 2.5) ? 310.0 : 250.0;
        if (dFront < scarWidth) {
          float scar = 1.0 - smoothstep(coreWidth, scarWidth, dFront);
          float wetN = tNoise(wxz * 0.011 + 19.3);
          float chalkN = tNoise(wxz * 0.018 + 5.7);
          vec3 mudCol = mix(uColMud, uColSilt, smoothstep(0.36, 0.72, wetN));
          mudCol = mix(mudCol, uColChalk, smoothstep(0.56, 0.86, chalkN) * (uMode > 2.5 ? 0.64 : 0.72));
          mudCol *= (1.0 + (tNoise(wxz * 0.14) - 0.5) * 0.22 * detailFade);

          // Procedural per-pixel shell craters (two scales: heavy craters + dense artillery pitting).
          if (detailFade > 0.05 && dFront < coreWidth + 90.0) {
            float cFade = detailFade * (1.0 - smoothstep(coreWidth - 30.0, coreWidth + 90.0, dFront));
            vec3 cBig = tCraterLayer(wxz, 68.0, uMode > 2.5 ? 0.42 : 0.20);
            vec3 cMed = tCraterLayer(wxz + vec2(31.7, 19.4), 34.0, uMode > 2.5 ? 0.34 : 0.12);
            float rim = max(cBig.x, cMed.x * 0.85) * cFade;
            float pit = max(cBig.y, cMed.y * 0.9) * cFade;
            float pud = max(cBig.z, cMed.z * 0.75) * cFade;
            mudCol = mix(mudCol, uColChalk, rim * 0.68);
            mudCol = mix(mudCol, uColTrench, pit * 0.86);
            mudCol = mix(mudCol, uColPuddle, pud * 0.78);
          }

          col = mix(col, mudCol, scar);
        }
      }

      diffuseColor.rgb = col;
    }
  }
}
`;

export function createTerrainMaterial(
  shape: TerrainShape,
  size: number,
  flats: readonly FlatArea[],
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 1,
    metalness: 0,
  });

  const maskTex = bakeTerrainMask(shape, size, flats);
  const modeVal = shape === 'western-front' ? 3 : shape === 'somme' ? 2 : shape === 'flat' ? 1 : 0;
  const isWf = shape === 'western-front';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMaskTex = { value: maskTex };
    shader.uniforms.uTerrainHalf = { value: size / 2 };
    shader.uniforms.uMode = { value: modeVal };
    shader.uniforms.uColMeadow = { value: new Color(isWf ? 0x6e7b44 : 0x729342) };
    shader.uniforms.uColOlive = { value: new Color(isWf ? 0x4b5d33 : 0x446e31) };
    shader.uniforms.uColWheat = { value: new Color(isWf ? 0xa68f4a : 0xb5a658) };
    shader.uniforms.uColRusset = { value: new Color(isWf ? 0x7c5a37 : 0x826f4e) };
    shader.uniforms.uColPlough = { value: new Color(isWf ? 0x66543a : 0x6e5d45) };
    shader.uniforms.uColHedge = { value: new Color(isWf ? 0x2e3a1e : 0x2e4a22) };
    shader.uniforms.uColMud = { value: new Color(isWf ? 0x564838 : 0x705f48) };
    shader.uniforms.uColSilt = { value: new Color(isWf ? 0x423c32 : 0x5a4f3f) };
    shader.uniforms.uColChalk = { value: new Color(isWf ? 0xc2b8a0 : 0xd6d0bd) };
    shader.uniforms.uColStone = { value: new Color(0x9a9382) };
    shader.uniforms.uColRockDark = { value: new Color(0x6c665a) };
    shader.uniforms.uColTrench = { value: new Color(0x221c16) };
    shader.uniforms.uColPuddle = { value: new Color(0x4a6270) };
    shader.uniforms.uColMarsh = { value: new Color(isWf ? 0x546840 : 0x577e40) };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_COMMON}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_PROJECT}`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_COLOR}`);
  };
  material.customProgramCacheKey = () => `hfg-terrain-b-${modeVal}`;
  return material;
}
