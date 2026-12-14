import { Matrix4, Mesh, type Object3D, Vector3 } from 'three';
import type { AircraftModel } from '../aircraft/model/contract';
import { fokkerDr1 } from '../aircraft/specs/fokkerDr1';
import { prototypeFighter } from '../aircraft/specs/prototypeFighter';
import { sopwithCamel } from '../aircraft/specs/sopwithCamel';
import { spadXIII } from '../aircraft/specs/spadXIII';
import type { AircraftSpec, GearSpec, GunSpec } from '../aircraft/types';
import { createInputs, FlightModel } from '../flight/FlightModel';
import { Instructor } from '../flight/Instructor';
import type { GeminiData } from './geminiImport';

/**
 * Build a flight spec for a Model Lab plane from Gemini's data block.
 *
 * A "base plane" supplies the feel (how the controls respond, propeller habits); the real figures
 * set mass, wing, power, stall and top speed; the landing gear and crash points are measured from
 * the model itself. Finally a quick simulated flight adjusts the drag until the top speed matches.
 */

/** Planes whose handling a Lab plane can borrow. */
export const BASE_PLANES: { id: string; label: string; spec: AircraftSpec }[] = [
  { id: 'auto', label: 'Automatic', spec: spadXIII },
  { id: 'sopwith-camel', label: 'Camel (WW1 rotary)', spec: sopwithCamel },
  { id: 'spad-xiii', label: 'SPAD XIII (WW1 inline)', spec: spadXIII },
  { id: 'fokker-dr1', label: 'Fokker Dr.I (WW1 light, agile)', spec: fokkerDr1 },
  { id: 'prototype-fighter', label: 'WW2-style fighter', spec: prototypeFighter },
];

/** Pick a base plane from the data: era, speed and engine type. */
export function autoBase(data: GeminiData | null): AircraftSpec {
  const top = data?.topSpeed_kmh ?? 0;
  const engine = (data?.engineType ?? '').toLowerCase();
  if (top > 300 || (data?.year ?? 0) >= 1930 || (data?.jetThrustPerEngine_kN ?? 0) > 0) return prototypeFighter;
  if (engine.includes('rotary')) return (data?.wings ?? 2) >= 3 ? fokkerDr1 : sopwithCamel;
  return spadXIII;
}

export interface BuiltSpec {
  spec: AircraftSpec;
  /** What was estimated or couldn't be done, in plain words. */
  notes: string[];
}

const RHO = 1.225;
const G = 9.81;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const positive = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

export function buildSpec(opts: {
  data: GeminiData | null;
  model: AircraftModel;
  id: string;
  name: string;
  base?: AircraftSpec;
  /** Run the test flights that tune the drag (slow-ish: leave off in quick previews). */
  calibrate?: boolean;
}): BuiltSpec {
  const data = opts.data ?? {};
  const base = opts.base ?? autoBase(opts.data);
  const notes: string[] = [];
  const baseTop = topSpeedOf(base);
  const baseStall = Math.sqrt((2 * base.mass * G) / (RHO * base.wingArea * base.clAlpha * base.stallAlpha));

  // --- Mass and wing ---
  const mass = positive(data.loadedMass_kg) ? data.loadedMass_kg : positive(data.emptyMass_kg) ? data.emptyMass_kg * 1.3 : base.mass;
  if (!positive(data.loadedMass_kg)) notes.push(positive(data.emptyMass_kg) ? 'Loaded mass estimated from the empty mass.' : `No mass given: using the ${base.name}'s.`);
  let wingArea = data.wingArea_m2;
  if (!positive(wingArea)) {
    wingArea = (opts.model.size.wingspan ** 2) / 5.5;
    notes.push('No wing area given: estimated from the wingspan.');
  }

  // --- Engine ---
  const engines = positive(data.engines) ? data.engines : 1;
  const jetThrust = positive(data.jetThrustPerEngine_kN) ? data.jetThrustPerEngine_kN * 1000 * engines : 0;
  const power = positive(data.enginePowerPerEngine_kW) ? data.enginePowerPerEngine_kW * 1000 * engines : base.enginePower * (mass / base.mass);
  if (!jetThrust && !positive(data.enginePowerPerEngine_kW)) notes.push('No engine power given: scaled from the base plane by weight.');
  const rotation = (data.propRotationFromCockpit ?? '').toLowerCase().startsWith('anti') ? -1 : 1;

  // --- Speeds ---
  // Top speeds are usually quoted high up; the game's figure is at sea level, a bit slower.
  const altFactor = 1 - 0.15 * clamp((data.topSpeedAltitude_m ?? 0) / 6000, 0, 1);
  const top = positive(data.topSpeed_kmh) ? (data.topSpeed_kmh / 3.6) * altFactor : baseTop * Math.cbrt(power / base.enginePower / (wingArea / base.wingArea));
  if (!positive(data.topSpeed_kmh)) notes.push('No top speed given: estimated from power and wing size.');
  const stall = positive(data.stallSpeed_kmh) ? data.stallSpeed_kmh / 3.6 : baseStall * Math.sqrt((mass / wingArea) / (base.mass / base.wingArea));
  const clMax = (2 * mass * G) / (RHO * stall * stall * wingArea);
  const stallAlpha = clamp(clMax / base.clAlpha, 0.18, 0.38);

  // Drag so that thrust and drag balance at the top speed (refined by test flights below).
  const eta = base.propEfficiency;
  const k = base.inducedDragK;
  const clTop = (2 * mass * G) / (RHO * top * top * wingArea);
  const thrustAtTop = jetThrust || (power * eta) / top;
  const cd0 = clamp((2 * thrustAtTop) / (RHO * top * top * wingArea) - k * clTop * clTop, 0.012, 0.09);

  const speedScale = top / baseTop;
  const spec: AircraftSpec = {
    ...base,
    snapSpin: undefined, // the Camel's snap spin is its own
    id: opts.id,
    name: opts.name,
    shortName: shortName(opts.name),
    description: describePlane(data, base.id),
    year: data.year,
    era: data.year
      ? data.year <= 1918 ? 'WW1' : data.year <= 1938 ? 'Interwar' : data.year <= 1945 ? 'WW2' : data.year <= 1991 ? 'Cold War' : 'Modern'
      : base.era,
    planeType: /bomber/i.test(data.role ?? '')
      ? 'Bomber'
      : /attack|ground|strike|trench/i.test(data.role ?? '')
        ? 'Attack'
        : /seaplane|float|flying boat/i.test(data.role ?? '')
          ? 'Seaplane'
          : /recon|observ/i.test(data.role ?? '')
            ? 'Recon'
            : 'Fighter',
    modelId: `custom:${opts.id}`,
    mass,
    wingArea,
    stallAlpha,
    cd0,
    enginePower: jetThrust ? (jetThrust * 400) / eta : power,
    staticThrust: jetThrust || clamp((power * eta) / Math.max(stall * 0.55, 10), base.staticThrust * 0.3, base.staticThrust * 4 * (power / base.enginePower)),
    engineSpool: jetThrust ? 0.6 : base.engineSpool,
    propeller: jetThrust ? undefined : base.propeller ? { ...base.propeller, rotation, turnBias: (data.engineType ?? '').toLowerCase().includes('rotary') ? base.propeller.turnBias : undefined } : undefined,
    idleDrag: jetThrust ? 0.004 : base.idleDrag,
    wep: data.wep?.available
      ? { powerBoost: clamp((data.wep.powerBoostPercent ?? 15) / 100, 0.05, 0.4), duration: clamp((data.wep.maxMinutes ?? 5) * 20, 30, 120), rechargeTime: 180, unlockAt: 0.3 }
      : undefined,
    airbrake: data.airbrakes?.available ? { dragCoef: 0.06, deployTime: 1.5 } : undefined,
    overspeed: {
      ...(base.overspeed ?? { warnAt: 0.92, damageTime: 3, recoveryRate: 0.15 }),
      vne: positive(data.neverExceedSpeed_kmh_IAS) ? data.neverExceedSpeed_kmh_IAS / 3.6 : top * 1.45,
    },
    cruiseSpeed: base.cruiseSpeed * speedScale,
    maxRollRate: positive(data.rollRate_degs) ? clamp((data.rollRate_degs * Math.PI) / 180, 0.8, 4) : base.maxRollRate,
    controlRefSpeed: base.controlRefSpeed * (stall / baseStall),
    controlLockSpeed: base.controlLockSpeed * speedScale,
    guns: guns(data, base, opts.model),
  };
  if (jetThrust) notes.push('Jet: constant thrust, slow throttle response.');

  // --- Measured from the model ---
  const shape = measure(opts.model);
  spec.gear = shape.gear ? { ...(base.gear ?? (spadXIII.gear as GearSpec)), ...shape.gear, strikePoints: shape.strikePoints } : undefined;
  if (!shape.gear) notes.push(shape.gearProblem);
  if (opts.model.muzzles.length === 0) notes.push('No guns (no muzzle_ points on the model).');

  if (opts.calibrate) {
    // Drag (cd0) sets the top speed; induced drag (lost in climbs and turns) sets the climb.
    // Quoted climb rates are usually averages up to some height: sea level is a little better.
    const climbTarget = positive(data.climbRate_ms) ? data.climbRate_ms * 1.1 : 0;
    for (let round = 0; round < (climbTarget ? 3 : 1); round++) {
      for (let i = 0; i < 4; i++) {
        const got = topSpeedOf(spec);
        if (Math.abs(got - top) * 3.6 < 3) break;
        spec.cd0 = clamp(spec.cd0 * Math.pow(got / top, 2.5), 0.008, 0.12);
      }
      if (!climbTarget) break;
      const climb = climbRateOf(spec);
      if (Math.abs(climb - climbTarget) < 0.4) break;
      spec.inducedDragK = clamp(spec.inducedDragK * Math.pow(Math.max(climb, 0.5) / climbTarget, 1.3), 0.03, 0.4);
    }
  }
  return { spec, notes };
}

/** A name short enough for a button: drop leading words ("Supermarine Spitfire Mk IX" -> "Spitfire Mk IX"). */
export function shortName(name: string): string {
  const words = name.trim().split(/\s+/);
  while (words.length > 1 && words.join(' ').length > 20) words.shift();
  return words.join(' ');
}

const NATIONALITY: Record<string, string> = {
  germany: 'German', 'united kingdom': 'British', uk: 'British', britain: 'British', 'great britain': 'British',
  england: 'British', france: 'French', italy: 'Italian', 'united states': 'American', usa: 'American',
  austria: 'Austrian', 'austria-hungary': 'Austro-Hungarian', russia: 'Russian', belgium: 'Belgian',
  netherlands: 'Dutch', japan: 'Japanese', 'soviet union': 'Soviet', ussr: 'Soviet',
};

/** How each base plane's handling feels, for the description. */
const FEEL: Record<string, string> = {
  'sopwith-camel': 'twitchy, with strong engine torque',
  'spad-xiii': 'steady',
  'fokker-dr1': 'nimble',
};

/**
 * A short description of what the plane is like, for the start screen: what it is, then how it flies,
 * from the real figures ("German biplane fighter (1918) with a 180 hp inline engine. Steady and quick...").
 */
export function describePlane(data: GeminiData, baseId: string): string {
  const country = (data.country ?? '').trim();
  const nationality = NATIONALITY[country.toLowerCase()] ?? '';
  const wings = ({ 1: 'monoplane', 2: 'biplane', 3: 'triplane' } as Record<number, string>)[data.wings ?? 0] ?? '';
  const role = (data.role ?? '').trim().toLowerCase().split(/[,;/(]/)[0].trim();
  let what = [nationality, wings, role].filter(Boolean).join(' ') || 'Plane';
  what = what[0].toUpperCase() + what.slice(1);
  if (!nationality && country) what += ` from ${country}`;
  if (data.year) what += ` (${data.year})`;
  const engines = positive(data.engines) ? data.engines : 1;
  // Lower-case ordinary words ("Inline" -> "inline") but keep codes like V8 or BMW.
  const engineType = (data.engineType ?? '')
    .trim()
    .split(/\s+/)
    .map((w) => (/\d/.test(w) ? w.toUpperCase() : /^[A-Z]{2,}$/.test(w) ? w : w.toLowerCase()))
    .join(' ');
  if (positive(data.jetThrustPerEngine_kN)) what += ` with ${engines > 1 ? `${engines} jets` : 'a jet engine'}`;
  else if (positive(data.enginePowerPerEngine_kW)) {
    const hp = Math.round((data.enginePowerPerEngine_kW * 1.341) / 5) * 5;
    const engine = engineType && !/engine/i.test(engineType) ? `${engineType} engine` : engineType || 'engine';
    what += engines > 1 ? ` with ${engines} ${hp} hp ${engine}s` : ` with a ${hp} hp ${engine}`;
  }

  // How it flies, compared with the other WW1 fighters in the game.
  const top = data.topSpeed_kmh ?? 0;
  const climb = data.climbRate_ms ?? 0;
  const stall = data.stallSpeed_kmh ?? 0;
  const traits: string[] = [];
  if (FEEL[baseId]) traits.push(FEEL[baseId]);
  if (top > 0 && top < 300) {
    if (top >= 210) traits.push('fast');
    else if (top <= 175) traits.push('slow');
  }
  if (climb >= 8) traits.push('climbs hard');
  else if (climb > 0 && climb <= 4.5) traits.push('slow to climb');
  if (stall > 0 && stall <= 75) traits.push('gentle at low speed');
  else if (stall >= 95) traits.push('lands fast');
  const figures = [top > 0 ? `${Math.round(top)} km/h top speed` : '', climb > 0 ? `${climb.toFixed(1).replace(/\.0$/, '')} m/s climb` : '']
    .filter(Boolean)
    .join(', ');
  let how = '';
  if (traits.length) {
    const list = traits.length > 1 ? `${traits.slice(0, -1).join(', ')} and ${traits[traits.length - 1]}` : traits[0];
    how = list[0].toUpperCase() + list.slice(1);
    if (figures) how += `: ${figures}`;
  } else if (figures) how = figures[0].toUpperCase() + figures.slice(1);
  return `${what}.${how ? ` ${how}.` : ''}`;
}

/** One gun spec for all the guns, weighted by how many of each there are. */
function guns(data: GeminiData, base: AircraftSpec, model: AircraftModel): GunSpec | undefined {
  if (model.muzzles.length === 0) return undefined;
  const list = (data.armament ?? []).filter((a) => positive(a.count));
  if (list.length === 0) return base.guns;
  const total = list.reduce((t, a) => t + a.count!, 0);
  const avg = (f: (a: (typeof list)[number]) => number) => list.reduce((t, a) => t + f(a) * a.count!, 0) / total;
  const cal = (a: (typeof list)[number]) => a.calibre_mm ?? 7.7;
  const ww1 = (data.year ?? 1918) < 1925;
  return {
    rpm: avg((a) => (cal(a) >= 20 ? 600 : cal(a) >= 12 ? 800 : ww1 ? 500 : 1000)),
    muzzleVelocity: avg((a) => (cal(a) >= 20 ? 800 : cal(a) >= 12 ? 870 : 760)),
    ammo: Math.round(avg((a) => a.roundsPerGun ?? base.guns?.ammo ?? 400)),
    damage: avg((a) => (cal(a) >= 30 ? 80 : cal(a) >= 20 ? 45 : cal(a) >= 12 ? 18 : 10)),
    dispersion: base.guns?.dispersion ?? 0.0025,
  };
}

/** Level-flight top speed at sea level (m/s), from a short simulated flight under the instructor. */
export function topSpeedOf(spec: AircraftSpec, seconds = 70): number {
  const fm = new FlightModel(spec);
  fm.reset(new Vector3(0, 50, 0), 0, spec.cruiseSpeed, 1);
  const ins = new Instructor();
  const c = createInputs();
  const dt = 1 / 60;
  const aim = new Vector3();
  for (let i = 0; i < seconds / dt; i++) {
    c.throttle = 1;
    ins.update(fm, aim.set(0, Math.sin(fm.alpha), -Math.cos(fm.alpha)), c, dt);
    fm.step(dt, c);
  }
  return fm.airspeed;
}

/** Best sustained climb rate (m/s) over a minute, trying a few climb angles. */
export function climbRateOf(spec: AircraftSpec): number {
  let best = -Infinity;
  for (const deg of [6, 10, 14, 18]) {
    const fm = new FlightModel(spec);
    fm.reset(new Vector3(0, 100, 0), 0, spec.cruiseSpeed * 0.8, 1);
    const ins = new Instructor();
    const c = createInputs();
    const a = (deg * Math.PI) / 180;
    const aim = new Vector3(0, Math.sin(a), -Math.cos(a));
    const dt = 1 / 60;
    for (let i = 0; i < 40 / dt; i++) {
      c.throttle = 1;
      ins.update(fm, aim, c, dt);
      fm.step(dt, c);
    }
    best = Math.max(best, (fm.position.y - 100) / 40);
  }
  return best;
}

export function stallSpeedOf(spec: AircraftSpec): number {
  return Math.sqrt((2 * spec.mass * G) / (RHO * spec.wingArea * spec.clAlpha * spec.stallAlpha));
}

type Vec = [number, number, number];

/** Landing gear and crash points measured from the model's own vertices. */
export function measure(model: AircraftModel): {
  gear: Pick<GearSpec, 'mainWheel' | 'tail'> | null;
  gearProblem: string;
  strikePoints: Vec[];
} {
  const root = model.root;
  root.updateMatrixWorld(true);
  const toModel = new Matrix4().copy(root.matrixWorld).invert();
  const props = new Set<Object3D>();
  for (const p of model.propellers) p.node.traverse((o) => props.add(o));

  const body: Vector3[] = [];
  const prop: Vector3[] = [];
  const v = new Vector3();
  const m = new Matrix4();
  model.exterior.traverse((o) => {
    if (!(o instanceof Mesh) || /^hit_/.test(o.name)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.every((x) => !x.visible)) return;
    const pos = o.geometry.getAttribute('position');
    if (!pos) return;
    m.multiplyMatrices(toModel, o.matrixWorld);
    const into = props.has(o) ? prop : body;
    // Thin out huge meshes: every vertex isn't needed to find the extremes.
    const step = Math.max(1, Math.floor(pos.count / 4000));
    for (let i = 0; i < pos.count; i += step) into.push(v.fromBufferAttribute(pos, i).applyMatrix4(m).clone());
  });
  if (body.length === 0) return { gear: null, gearProblem: 'Model has no visible parts.', strikePoints: [] };

  const pick = (pts: Vector3[], score: (p: Vector3) => number) => pts.reduce((best, p) => (score(p) > score(best) ? p : best));
  const arr = (p: Vector3): Vec => [round(p.x), round(p.y), round(p.z)];
  const minZ = Math.min(...body.map((p) => p.z));
  const maxZ = Math.max(...body.map((p) => p.z));

  const strike: Vec[] = [
    arr(pick(body, (p) => p.x)),
    arr(pick(body, (p) => -p.x)),
    arr(pick(body, (p) => p.y)),
    arr(pick(body.filter((p) => p.z > maxZ * 0.6), (p) => p.y)),
  ];
  if (prop.length) strike.push(arr(pick(prop, (p) => -p.y)));

  // Main wheels: the lowest points ahead of (or just behind) the centre of gravity.
  const front = body.filter((p) => p.z < 0.3 && Math.abs(p.x) > 0.15);
  const rear = body.filter((p) => p.z > (maxZ - minZ) * 0.15);
  if (front.length === 0 || rear.length === 0) return { gear: null, gearProblem: "Couldn't find the landing gear: it starts in the air only.", strikePoints: strike };
  const yMain = Math.min(...front.map((p) => p.y));
  const contacts = front.filter((p) => p.y < yMain + 0.03);
  const wheelX = contacts.reduce((t, p) => t + Math.abs(p.x), 0) / contacts.length;
  const wheelZ = contacts.reduce((t, p) => t + p.z, 0) / contacts.length;
  const centreLow = Math.min(...body.filter((p) => p.z < 0 && Math.abs(p.x) < 0.15).map((p) => p.y));
  if (centreLow < yMain - 0.05 || wheelZ > 0.1) {
    return { gear: null, gearProblem: 'Looks like a nose-wheel (tricycle) plane: the game only does tail-draggers on the ground yet, so it starts in the air.', strikePoints: strike };
  }
  const tailPt = pick(rear, (p) => -p.y);
  if (tailPt.y < yMain) return { gear: null, gearProblem: "The tail sits lower than the wheels: it starts in the air only.", strikePoints: strike };
  return {
    gear: { mainWheel: [round(wheelX), round(yMain), round(wheelZ)], tail: [0, round(tailPt.y), round(tailPt.z)] },
    gearProblem: '',
    strikePoints: strike,
  };
}

const round = (n: number) => Math.round(n * 100) / 100;
