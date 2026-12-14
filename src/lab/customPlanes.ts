import { registerCustomAircraft } from '../aircraft/specs';
import { MODELS } from '../aircraft/models';
import type { AircraftSpec } from '../aircraft/types';
import { compileModel, type GeminiData } from './geminiImport';
import { nameMatches, PLANNED } from './planeList';
import { autoBase, describePlane } from './specFromData';

/**
 * Planes made in the Model Lab, saved in this browser (localStorage), so the game can fly them.
 * They are only on this computer; "Download for Claude" in the Lab exports one to add to the game for good.
 */
export interface CustomPlane {
  id: string;
  name: string;
  /** The model code exactly as pasted. */
  code: string;
  data: GeminiData | null;
  /** Which base plane's handling it borrows ('auto' or a spec id). */
  base: string;
  spec: AircraftSpec;
  savedAt: number;
}

const KEY = 'hfg.custom';

/** True if a built-in plane now covers this Lab draft (e.g. Fokker D.VII after it joined the game). */
export function isBuiltInPlaneName(name: string): boolean {
  return PLANNED.some((p) => Boolean(p.builtIn) && nameMatches(p, name));
}

export function loadCustomPlanes(): CustomPlane[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(list)) return [];
    const kept = (list as CustomPlane[]).filter((p) => !isBuiltInPlaneName(p.name));
    if (kept.length !== list.length) {
      try {
        localStorage.setItem(KEY, JSON.stringify(kept));
      } catch {
        // Storage unavailable: still hide superseded drafts.
      }
    }
    return kept;
  } catch {
    return [];
  }
}

export function saveCustomPlane(plane: CustomPlane): void {
  const list = loadCustomPlanes().filter((p) => p.id !== plane.id);
  list.push(plane);
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function deleteCustomPlane(id: string): void {
  localStorage.setItem(KEY, JSON.stringify(loadCustomPlanes().filter((p) => p.id !== id)));
}

/** True if any Lab planes are saved (cheap: lets the game skip loading the compiler). */
export function hasCustomPlanes(): boolean {
  try {
    return (localStorage.getItem(KEY) ?? '[]') !== '[]';
  } catch {
    return false;
  }
}

/** Compile every saved Lab plane and make it flyable. Broken ones are skipped (and reported). */
export function registerCustomPlanes(): string[] {
  const problems: string[] = [];
  for (const plane of loadCustomPlanes()) {
    try {
      MODELS[plane.spec.modelId] = compileModel(plane.code);
      registerCustomAircraft(withDescription(plane));
    } catch (e) {
      problems.push(`${plane.name}: ${(e as Error).message}`);
    }
  }
  return problems;
}

/** Planes saved before descriptions described the plane said only "Made in the Model Lab.": describe them now. */
function withDescription(plane: CustomPlane): AircraftSpec {
  if (!plane.data || !/Made in the Model Lab\.$/.test(plane.spec.description)) return plane.spec;
  const baseId = plane.base === 'auto' ? autoBase(plane.data).id : plane.base;
  return { ...plane.spec, description: describePlane(plane.data, baseId) };
}
