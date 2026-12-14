import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { transform } from 'sucrase';
import type { AircraftModelFactory } from '../aircraft/model/contract';

/**
 * Turning a Gemini answer (see docs/GEMINI_MODEL_PROMPT.md) into a model the game can use:
 * find the code and the data block, translate the TypeScript to JavaScript, and run it.
 */

/** The data block the prompt asks Gemini for. Everything is optional: Gemini may leave things out. */
export interface GeminiData {
  name?: string;
  country?: string;
  year?: number;
  role?: string;
  crew?: number;
  engines?: number;
  engineType?: string;
  gearType?: string;
  wings?: number;
  length_m?: number;
  wingspan_m?: number;
  height_m?: number;
  wingArea_m2?: number;
  emptyMass_kg?: number;
  loadedMass_kg?: number;
  enginePowerPerEngine_kW?: number;
  jetThrustPerEngine_kN?: number;
  propRotationFromCockpit?: string;
  wep?: { available?: boolean; powerBoostPercent?: number; maxMinutes?: number };
  airbrakes?: { available?: boolean; type?: string };
  topSpeed_kmh?: number;
  topSpeedAltitude_m?: number;
  stallSpeed_kmh?: number;
  neverExceedSpeed_kmh_IAS?: number;
  climbRate_ms?: number;
  serviceCeiling_m?: number;
  rollRate_degs?: number;
  armament?: { weapon?: string; count?: number; calibre_mm?: number; roundsPerGun?: number }[];
  sources?: string;
}

export interface ParsedAnswer {
  code: string | null;
  data: GeminiData | null;
  /** Things that went wrong reading the answer, in plain words. */
  problems: string[];
}

/** Pull the model code and the JSON data block out of a pasted Gemini answer. */
export function parseAnswer(text: string): ParsedAnswer {
  const problems: string[] = [];
  // Fenced blocks; the last one may be cut off (no closing fence) if Gemini's answer was truncated.
  const blocks: { lang: string; body: string }[] = [];
  const fence = /```([\w+-]*)[^\n]*\n([\s\S]*?)(?:```|$(?![\s\S]))/g;
  for (let m; (m = fence.exec(text)); ) blocks.push({ lang: m[1].toLowerCase(), body: m[2] });

  const looksLikeCode = (s: string) => /createAircraftModel|THREE\./.test(s);
  const codeBlocks = blocks.filter((b) => b.lang !== 'json' && looksLikeCode(b.body));
  let code: string | null = codeBlocks.sort((a, b) => b.body.length - a.body.length)[0]?.body ?? null;
  if (!code && blocks.length === 0 && looksLikeCode(text)) code = text; // pasted the bare code
  if (!code) problems.push('No model code found. Paste the whole answer, including the ```typescript block.');

  let data: GeminiData | null = null;
  const jsonBlock = blocks.find((b) => b.lang === 'json') ?? blocks.find((b) => b.body.trim().startsWith('{') && !looksLikeCode(b.body));
  if (jsonBlock) {
    try {
      data = JSON.parse(relaxJson(jsonBlock.body)) as GeminiData;
    } catch (e) {
      problems.push(`The data block isn't valid JSON (${(e as Error).message}); the flight model will use estimates.`);
    }
  } else {
    problems.push('No data block (```json) found; the flight model will use estimates from the base plane.');
  }
  return { code, data, problems };
}

/** Accept the small JSON mistakes chatbots make: comments and trailing commas. */
function relaxJson(s: string): string {
  return s
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/,\s*([}\]])/g, '$1');
}

/** Modules the pasted code may import. */
const MODULES: Record<string, unknown> = {
  three: THREE,
  'three/addons/utils/BufferGeometryUtils.js': BufferGeometryUtils,
  'three/examples/jsm/utils/BufferGeometryUtils.js': BufferGeometryUtils,
  'three/examples/jsm/utils/BufferGeometryUtils': BufferGeometryUtils,
};

/**
 * Compile model code (TypeScript or JavaScript) into a model factory.
 * Throws an Error with a readable message if it can't.
 *
 * The code runs in this page like any other script, so only use code you asked Gemini for.
 */
export function compileModel(code: string): AircraftModelFactory {
  let js: string;
  try {
    js = transform(code, { transforms: ['typescript', 'imports'], production: true }).code;
  } catch (e) {
    throw new Error(`The code doesn't compile: ${(e as Error).message}`);
  }
  const exports: Record<string, unknown> = {};
  const module = { exports };
  const require = (name: string) => {
    const m = MODULES[name];
    if (!m) throw new Error(`The code imports "${name}", which isn't available. Only "three" can be imported.`);
    return m;
  };
  try {
    new Function('require', 'exports', 'module', js)(require, exports, module);
  } catch (e) {
    throw new Error(`The code crashed while loading: ${(e as Error).message}`);
  }
  const all = { ...exports, ...(module.exports as Record<string, unknown>) };
  const fn = [all.createAircraftModel, all.default, ...Object.values(all)].find((v) => typeof v === 'function') as
    | (() => unknown)
    | undefined;
  if (!fn) throw new Error('No createAircraftModel() function found in the code.');
  return () => {
    let out: unknown;
    try {
      out = fn();
    } catch (e) {
      throw new Error(`createAircraftModel() crashed: ${(e as Error).message}`);
    }
    if (out instanceof THREE.Group) return out;
    if (out instanceof THREE.Object3D) {
      const g = new THREE.Group();
      g.add(out);
      return g;
    }
    throw new Error('createAircraftModel() must return a THREE.Group.');
  };
}

/** A short id from a plane's name: "Supermarine Spitfire Mk IX" -> "supermarine-spitfire-mk-ix". */
export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'plane'
  );
}

/**
 * The prompt inside the ```text block of docs/GEMINI_MODEL_PROMPT.md. The prompt itself
 * mentions ```typescript and ```json, so the block ends only at a fence on a line of its own.
 */
export function extractPrompt(doc: string): string {
  const m = /^```text\r?\n([\s\S]*?)^```[ \t]*$/m.exec(doc);
  return m ? m[1].trimEnd() + '\n' : doc;
}
