import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type { AircraftSpec } from '../src/aircraft/types';
import { AIRCRAFT, choosePlane, DEFAULT_AIRCRAFT, DEFAULT_ENEMY } from '../src/aircraft/specs';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import { spadXIII } from '../src/aircraft/specs/spadXIII';
import { fokkerDr1 } from '../src/aircraft/specs/fokkerDr1';
import { ENEMY_LIVERIES } from '../src/aircraft/livery';
import { bindAircraftModel } from '../src/aircraft/model/bindModel';
import { MODELS } from '../src/aircraft/models';
import { createInputs, FlightModel } from '../src/flight/FlightModel';
import { Instructor } from '../src/flight/Instructor';

const DT = 1 / 120;

function fly(spec: AircraftSpec, alt: number, kmh: number, seconds: number, aimFn: (fm: FlightModel) => Vector3) {
  const fm = new FlightModel(spec);
  fm.reset(new Vector3(0, alt, 0), 0, kmh / 3.6, 1);
  const ins = new Instructor();
  const c = createInputs();
  let minAlt = alt;
  for (let i = 0; i < seconds / DT; i++) {
    c.throttle = 1;
    ins.update(fm, aimFn(fm), c, DT);
    fm.step(DT, c);
    minAlt = Math.min(minAlt, fm.position.y);
  }
  return { fm, minAlt };
}
const level = (fm: FlightModel) => new Vector3(0, Math.sin(fm.alpha), -Math.cos(fm.alpha));
const topSpeed = (spec: AircraftSpec) => fly(spec, 50, 150, 120, level).fm.airspeed * 3.6;
const stallSpeed = (spec: AircraftSpec) =>
  Math.sqrt((2 * spec.mass * 9.81) / (1.225 * spec.wingArea * spec.clAlpha * spec.stallAlpha)) * 3.6;
function climbRate(spec: AircraftSpec) {
  // Best climb: try a few pitch angles and keep the best.
  let best = -Infinity;
  for (const deg of [6, 9, 12, 15, 18, 21]) {
    const a = (deg * Math.PI) / 180;
    const { fm } = fly(spec, 100, 130, 60, () => new Vector3(0, Math.sin(a), -Math.cos(a)));
    best = Math.max(best, (fm.position.y - 100) / 60);
  }
  return best;
}
/** Seconds to turn through 180° at full throttle, aiming hard to one side. */
function halfTurn(spec: AircraftSpec, side: number, kmh = 150) {
  const fm = new FlightModel(spec);
  fm.reset(new Vector3(0, 1500, 0), 0, kmh / 3.6, 1);
  const ins = new Instructor();
  const c = createInputs();
  let turned = 0;
  let last = fm.heading();
  for (let i = 0; i < 20 / DT; i++) {
    c.throttle = 1;
    const h = fm.heading() + side * 1.2;
    ins.update(fm, new Vector3(Math.sin(h) * Math.cos(fm.alpha), Math.sin(fm.alpha), -Math.cos(h) * Math.cos(fm.alpha)), c, DT);
    fm.step(DT, c);
    let d = fm.heading() - last;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    turned += Math.abs(d);
    last = fm.heading();
    if (turned >= Math.PI) return { time: i * DT, fm };
  }
  return { time: Infinity, fm };
}

describe('plane line-up', () => {
  it('Camel for you, SPAD for the enemy by default', () => {
    expect(DEFAULT_AIRCRAFT.id).toBe('sopwith-camel');
    expect(DEFAULT_ENEMY.id).toBe('spad-xiii');
    expect(AIRCRAFT.map((a) => a.id)).toEqual(['sopwith-camel', 'spad-xiii', 'fokker-dr1']);
  });

  it('every plane has an enemy livery that actually changes its colours', () => {
    for (const spec of AIRCRAFT) expect(Object.keys(ENEMY_LIVERIES[spec.modelId] ?? {}).length, spec.id).toBeGreaterThan(0);
  });

  it('picks planes from the URL, ignoring unknown ids', () => {
    expect(choosePlane('player', new URLSearchParams('plane=fokker-dr1')).id).toBe('fokker-dr1');
    expect(choosePlane('enemy', new URLSearchParams('enemy=sopwith-camel')).id).toBe('sopwith-camel');
    expect(choosePlane('player', new URLSearchParams('plane=nope')).id).toBe('sopwith-camel');
  });
});

describe.each([
  ['SPAD XIII', spadXIII, { span: 8.25, length: [6.0, 6.5], ailerons: 2 }],
  ['Fokker Dr.I', fokkerDr1, { span: 7.19, length: [5.5, 6.0], ailerons: 2 }],
] as const)('%s', (_name, spec, dims) => {
  it('has a complete, valid model', () => {
    const { model, report } = bindAircraftModel(MODELS[spec.modelId]());
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(model.size.wingspan).toBeCloseTo(dims.span, 1);
    expect(model.size.length).toBeGreaterThan(dims.length[0]);
    expect(model.size.length).toBeLessThan(dims.length[1]);
    expect(model.surfaces.filter((s) => s.kind === 'aileronL' || s.kind === 'aileronR')).toHaveLength(dims.ailerons);
    expect(model.muzzles).toHaveLength(2);
    expect(model.hitZones.size).toBe(7);
  });

  it('flies straight and level without falling out of the sky', () => {
    const { minAlt, fm } = fly(spec, 1000, 150, 20, level);
    expect(minAlt).toBeGreaterThan(950);
    expect(fm.structuralFailure).toBe(false);
  });

  it('turns both ways under mouse aim', () => {
    for (const side of [1, -1]) {
      const { time, fm } = halfTurn(spec, side);
      expect(time).toBeLessThan(9);
      expect(fm.position.y).toBeGreaterThan(1350);
      expect(fm.structuralFailure).toBe(false);
    }
  });
});

describe('SPAD XIII', () => {
  it('matches the real top speed (~211-218 km/h)', () => {
    const kmh = topSpeed(spadXIII);
    expect(kmh).toBeGreaterThan(205);
    expect(kmh).toBeLessThan(225);
  });
  it('stalls faster than the Camel (~90 km/h)', () => {
    expect(stallSpeed(spadXIII)).toBeGreaterThan(stallSpeed(sopwithCamel));
    expect(stallSpeed(spadXIII)).toBeGreaterThan(82);
    expect(stallSpeed(spadXIII)).toBeLessThan(98);
  });
  it('climbs hard (~7-9 m/s at sea level), better than the Camel', () => {
    const rate = climbRate(spadXIII);
    expect(rate).toBeGreaterThan(climbRate(sopwithCamel));
    expect(rate).toBeLessThan(10);
  });
  it('out-runs and out-dives the Camel, but turns wider', () => {
    expect(topSpeed(spadXIII)).toBeGreaterThan(topSpeed(sopwithCamel) + 15);
    expect(spadXIII.overspeed!.vne).toBeGreaterThan(sopwithCamel.overspeed!.vne);
    expect(halfTurn(spadXIII, -1).time).toBeGreaterThan(halfTurn(sopwithCamel, -1).time);
  });
});

describe('Fokker Dr.I', () => {
  it('matches the real top speed (~165-185 km/h)', () => {
    const kmh = topSpeed(fokkerDr1);
    expect(kmh).toBeGreaterThan(163);
    expect(kmh).toBeLessThan(188);
  });
  it('stalls slower than the Camel', () => {
    expect(stallSpeed(fokkerDr1)).toBeLessThan(stallSpeed(sopwithCamel));
    expect(stallSpeed(fokkerDr1)).toBeGreaterThan(60);
  });
  it('out-climbs the Camel', () => {
    expect(climbRate(fokkerDr1)).toBeGreaterThan(climbRate(sopwithCamel));
  });
  it('turns tighter than the Camel to the left, and than the SPAD both ways', () => {
    expect(halfTurn(fokkerDr1, -1).time).toBeLessThan(halfTurn(sopwithCamel, -1).time - 0.5);
    for (const side of [1, -1]) expect(halfTurn(fokkerDr1, side).time).toBeLessThan(halfTurn(spadXIII, side).time);
  });
  it('is slower than the Camel', () => {
    expect(topSpeed(fokkerDr1)).toBeLessThan(topSpeed(sopwithCamel));
  });
});
