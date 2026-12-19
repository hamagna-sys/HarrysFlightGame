import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { estimatePerformance, serviceCeiling, timeToAltitude } from '../src/aircraft/performance';
import { powerLapse } from '../src/aircraft/powerplant';
import { AIRCRAFT } from '../src/aircraft/specs';
import { bf109E } from '../src/aircraft/specs/bf109E';
import { p40Warhawk } from '../src/aircraft/specs/p40Warhawk';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import type { AircraftSpec } from '../src/aircraft/types';
import { createInputs, FlightModel } from '../src/flight/FlightModel';
import { Instructor } from '../src/flight/Instructor';

const DT = 1 / 60;

/** Fly at full throttle holding a pitch angle (0 = level flight). */
function fly(spec: AircraftSpec, altitude: number, speed: number, seconds: number, pitch: number | null): FlightModel {
  const fm = new FlightModel(spec);
  fm.reset(new Vector3(0, altitude, 0), 0, speed, 1);
  const ins = new Instructor();
  const c = createInputs();
  for (let i = 0; i < seconds / DT; i++) {
    c.throttle = 1;
    const a = pitch ?? fm.alpha; // null: hold level flight
    ins.update(fm, new Vector3(0, Math.sin(a), -Math.cos(a)), c, DT);
    fm.step(DT, c);
  }
  return fm;
}

describe('specs reproduce the real aircraft', () => {
  const planes = AIRCRAFT.filter((s) => s.historical);

  it('covers every fighter', () => {
    for (const s of AIRCRAFT) if (s.planeType === 'Fighter') expect(s.historical, s.id).toBeDefined();
  });

  for (const spec of planes) {
    const h = spec.historical!;
    it(`${spec.name}: top speed within 3%`, () => {
      for (const { altitude, kmh } of h.topSpeed) {
        const got = estimatePerformance(spec, altitude).topSpeed * 3.6;
        expect(got / kmh, `${got.toFixed(0)} km/h at ${altitude} m, real ${kmh}`).toBeGreaterThan(0.97);
        expect(got / kmh, `${got.toFixed(0)} km/h at ${altitude} m, real ${kmh}`).toBeLessThan(1.03);
      }
    });
    it(`${spec.name}: timed climb within 8%`, () => {
      const got = timeToAltitude(spec, h.climb.altitude);
      expect(got / h.climb.seconds, `${got.toFixed(0)} s to ${h.climb.altitude} m, real ${h.climb.seconds}`).toBeGreaterThan(0.92);
      expect(got / h.climb.seconds, `${got.toFixed(0)} s to ${h.climb.altitude} m, real ${h.climb.seconds}`).toBeLessThan(1.08);
    });
  }
});

describe('the performance estimate matches the flight model', () => {
  for (const spec of AIRCRAFT) {
    it(`${spec.name}: level top speed`, () => {
      const est = estimatePerformance(spec, 300).topSpeed;
      const fm = fly(spec, 300, est * 0.9, 120, null);
      expect(Math.abs(fm.position.y - 300)).toBeLessThan(60);
      expect(fm.airspeed / estimatePerformance(spec, fm.position.y).topSpeed).toBeGreaterThan(0.98);
      expect(fm.airspeed / estimatePerformance(spec, fm.position.y).topSpeed).toBeLessThan(1.02);
    });
    it(`${spec.name}: best climb rate`, () => {
      let best = 0;
      let at = 0;
      for (const deg of [4, 6, 8, 10, 12, 14, 17, 20]) {
        // Settle into the climb for 20 s, then time the next 20 s.
        const start = estimatePerformance(spec).stallSpeed * 1.5;
        const y0 = fly(spec, 200, start, 20, (deg * Math.PI) / 180).position.y;
        const y1 = fly(spec, 200, start, 40, (deg * Math.PI) / 180).position.y;
        if ((y1 - y0) / 20 > best) {
          best = (y1 - y0) / 20;
          at = (y0 + y1) / 2;
        }
      }
      const est = estimatePerformance(spec, at).climbRate;
      expect(best / est, `flown ${best.toFixed(1)} m/s, estimate ${est.toFixed(1)}`).toBeGreaterThan(0.88);
      expect(best / est, `flown ${best.toFixed(1)} m/s, estimate ${est.toFixed(1)}`).toBeLessThan(1.05);
    });
  }
});

describe('engine power with altitude', () => {
  it('an unsupercharged engine fades from the ground up; a supercharged one holds to its critical altitude', () => {
    expect(powerLapse(sopwithCamel, 0)).toBe(1);
    expect(powerLapse(sopwithCamel, 3000)).toBeLessThan(0.72);
    expect(powerLapse(bf109E, 3000)).toBe(1);
    expect(powerLapse(bf109E, bf109E.criticalAltitude! + 2000)).toBeLessThan(0.82);
  });
  it('the WW2 fighters are fastest at their critical altitude, not on the deck', () => {
    for (const s of AIRCRAFT.filter((a) => a.criticalAltitude && a.era === 'WW2')) {
      const deck = estimatePerformance(s, 0).topSpeed;
      const high = estimatePerformance(s, s.criticalAltitude!).topSpeed;
      expect(high, s.id).toBeGreaterThan(deck * 1.12);
      expect(estimatePerformance(s, s.criticalAltitude! + 3000).topSpeed, s.id).toBeLessThan(high);
    }
  });
  it('WW1 fighters run out of climb near their real ceilings; the P-40 fades before the 109', () => {
    expect(serviceCeiling(sopwithCamel)).toBeGreaterThan(5000);
    expect(serviceCeiling(sopwithCamel)).toBeLessThan(7000);
    expect(serviceCeiling(p40Warhawk)).toBeLessThan(serviceCeiling(bf109E) - 1000);
  });
});
