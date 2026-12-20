import { Box3, Matrix4, Mesh, Vector3 } from 'three';
import { CORE_HIT_ZONES, type AircraftModel, type ModelReport } from '../aircraft/model/contract';
import type { GeminiData } from './geminiImport';

/** One line of the Model Lab checklist. */
export interface Check {
  level: 'pass' | 'warn' | 'fail';
  text: string;
}

/**
 * The Model Lab checklist: the validator's errors and warnings, plus checks against the real
 * aircraft's data and a few things the validator doesn't look at (hinges, hit zones).
 */
export function checkModel(model: AircraftModel, report: ModelReport, data: GeminiData | null): Check[] {
  const out: Check[] = [];
  for (const e of report.errors) out.push({ level: 'fail', text: e });
  for (const w of report.warnings) out.push({ level: 'warn', text: w });

  // Size against the real aircraft.
  const size = (label: string, got: number, real: number | undefined) => {
    if (!real || real <= 0) return;
    const off = Math.abs(got - real) / real;
    const text = `${label} ${got.toFixed(2)} m (real: ${real.toFixed(2)} m)`;
    out.push({ level: off < 0.1 ? 'pass' : off < 0.25 ? 'warn' : 'fail', text: off < 0.1 ? text : `${text}: ${off < 0.25 ? 'a bit off' : 'wrong size'}` });
  };
  size('Wingspan', model.size.wingspan, data?.wingspan_m);
  size('Length', model.size.length, data?.length_m);

  // Parts that are there.
  if (!report.errors.some((e) => /eye/.test(e))) out.push({ level: 'pass', text: 'Pilot eye position for the cockpit view' });
  if (model.cockpit) out.push({ level: 'pass', text: 'Cockpit interior' });
  const jet = (data?.jetThrustPerEngine_kN ?? 0) > 0;
  const engines = data?.engines ?? 1;
  if (!jet) {
    if (model.propellers.length === 0) out.push({ level: 'warn', text: 'No "propeller" node: the propeller won\'t spin.' });
    else if (model.propellers.length !== engines) out.push({ level: 'warn', text: `${model.propellers.length} propeller(s) for ${engines} engine(s).` });
    else out.push({ level: 'pass', text: `${model.propellers.length} propeller${model.propellers.length > 1 ? 's' : ''}` });
  }
  const kinds = new Set(model.surfaces.map((s) => s.kind));
  if (kinds.has('aileronL') && kinds.has('aileronR') && kinds.has('elevator') && kinds.has('rudder')) {
    out.push({ level: 'pass', text: `Control surfaces: ${model.surfaces.length} moving parts` });
  }
  const realGuns = (data?.armament ?? []).reduce((t, a) => t + (a.count ?? 0), 0);
  if (model.muzzles.length > 0) {
    if (realGuns > 0 && realGuns !== model.muzzles.length && model.gunners.length === 0) {
      out.push({ level: 'warn', text: `${model.muzzles.length} gun muzzles, but the real one had ${realGuns} guns.` });
    } else {
      out.push({ level: 'pass', text: `${model.muzzles.length} fixed gun${model.muzzles.length > 1 ? 's' : ''}` });
    }
  }
  if (model.gunners.length > 0) {
    out.push({
      level: 'pass',
      text: `${model.gunners.length} gunner station${model.gunners.length > 1 ? 's' : ''}`,
    });
  }
  const missingZones = CORE_HIT_ZONES.filter((z) => !model.hitZones.has(z));
  out.push(
    missingZones.length === 0
      ? { level: 'pass', text: 'All 7 core damage zones' }
      : { level: 'warn', text: `Missing damage zones: ${missingZones.join(', ')} (hits there do nothing).` },
  );
  if (model.gunners.length > 0 && !model.hitZones.has('gunner')) {
    out.push({ level: 'warn', text: 'Missing "hit_gunner" damage zone (defensive gunner cannot be hit).' });
  }

  // Hinges: each control surface should hang BEHIND its pivot (the pivot sits on the hinge line).
  for (const s of model.surfaces) {
    if (s.kind === 'airbrake') continue;
    const box = localBox(s.node);
    if (box.isEmpty()) continue;
    const centre = box.getCenter(new Vector3());
    if (centre.z < -0.02) {
      out.push({ level: 'warn', text: `"${s.node.name}" sits in front of its pivot: the pivot should be on the hinge, with the surface behind it.` });
    } else if (Math.abs(centre.z) > 1.0) {
      out.push({ level: 'warn', text: `"${s.node.name}" is far from its pivot: it will swing in a wide arc.` });
    }
  }

  out.push({
    level: model.triangles > 40_000 ? 'warn' : 'pass',
    text: `${model.triangles.toLocaleString('en-GB')} triangles`,
  });
  const order = { fail: 0, warn: 1, pass: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

/** Bounding box of a node's meshes in the node's own coordinates. */
function localBox(node: import('three').Object3D): Box3 {
  node.updateMatrixWorld(true);
  const inv = new Matrix4().copy(node.matrixWorld).invert();
  const box = new Box3();
  const m = new Matrix4();
  node.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.computeBoundingBox();
    if (!o.geometry.boundingBox) return;
    m.multiplyMatrices(inv, o.matrixWorld);
    box.union(o.geometry.boundingBox.clone().applyMatrix4(m));
  });
  return box;
}
