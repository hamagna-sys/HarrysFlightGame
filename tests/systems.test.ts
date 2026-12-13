import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { prototypeFighter } from '../src/aircraft/specs/prototypeFighter';
import { createInputs, FlightModel, type ControlInputs } from '../src/flight/FlightModel';
import { Instructor } from '../src/flight/Instructor';
import { ThrottleLever, WEP_LEVER_MAX } from '../src/core/ThrottleLever';

const DT = 1 / 120;
const noExtras = { ...prototypeFighter, wep: undefined, airbrake: undefined };

/** Level flight under the instructor; `set` adjusts inputs each step. Returns the model. */
function fly(spec: typeof prototypeFighter, kmh: number, seconds: number, set: (c: ControlInputs, t: number) => void) {
  const fm = new FlightModel(spec);
  fm.reset(new Vector3(0, 1500, 0), 0, kmh / 3.6, 1);
  const ins = new Instructor();
  const c = createInputs();
  const aim = new Vector3(0, 0, -1);
  for (let i = 0; i < seconds / DT; i++) {
    c.throttle = 1;
    set(c, i * DT);
    ins.update(fm, aim, c, DT);
    fm.step(DT, c);
  }
  return fm;
}

describe('throttle lever', () => {
  it('stops at 100% until throttle-up is pressed again, then enters WEP', () => {
    const lever = new ThrottleLever(true);
    lever.set(0.9);
    for (let i = 0; i < 60; i++) lever.update(1 / 60, 1); // hold W for 1 s
    expect(lever.value).toBe(1);
    expect(lever.wep).toBe(false);
    lever.update(1 / 60, 0); // release
    for (let i = 0; i < 60; i++) lever.update(1 / 60, 1); // press again
    expect(lever.value).toBeCloseTo(WEP_LEVER_MAX);
    expect(lever.wep).toBe(true);
    expect(lever.throttle).toBe(1);
  });

  it('never goes above 100% on an aircraft without WEP', () => {
    const lever = new ThrottleLever(false);
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < 60; i++) lever.update(1 / 60, 1);
      lever.update(1 / 60, 0);
    }
    expect(lever.value).toBe(1);
    expect(lever.wep).toBe(false);
  });

  it('throttle-down leaves the WEP zone', () => {
    const lever = new ThrottleLever(true);
    lever.set(WEP_LEVER_MAX);
    for (let i = 0; i < 30; i++) lever.update(1 / 60, -1);
    expect(lever.wep).toBe(false);
  });
});

describe('WEP', () => {
  it('makes the aircraft faster than full throttle alone', () => {
    const normal = fly(prototypeFighter, 450, 30, () => {}).airspeed;
    const wep = fly(prototypeFighter, 450, 30, (c) => (c.wep = true)).airspeed;
    expect((wep - normal) * 3.6).toBeGreaterThan(10);
  });

  it('drains, locks when empty, and unlocks after recharging', () => {
    const w = prototypeFighter.wep!;
    const fm = fly(prototypeFighter, 450, w.duration + 1, (c) => (c.wep = true));
    expect(fm.wepCharge).toBeLessThan(0.02); // ran empty, now slowly recharging
    expect(fm.wepLocked).toBe(true);
    expect(fm.wepActive).toBe(false);
    // Recharge with WEP off.
    const c = createInputs();
    c.throttle = 1;
    for (let i = 0; i < (w.rechargeTime * w.unlockAt + 1) / DT; i++) fm.step(DT, c);
    expect(fm.wepLocked).toBe(false);
  });

  it('does nothing on an aircraft without WEP', () => {
    const a = fly(noExtras, 450, 20, () => {}).airspeed;
    const b = fly(noExtras, 450, 20, (c) => (c.wep = true)).airspeed;
    expect(Math.abs(a - b)).toBeLessThan(0.01);
  });
});

describe('airbrakes', () => {
  it('slow the aircraft much faster', () => {
    const idle = (c: ControlInputs) => (c.throttle = 0);
    const clean = fly(prototypeFighter, 500, 5, idle).airspeed;
    const braked = fly(prototypeFighter, 500, 5, (c) => {
      idle(c);
      c.airbrake = true;
    }).airspeed;
    expect((clean - braked) * 3.6).toBeGreaterThan(25);
  });

  it('take deployTime to open', () => {
    const fm = fly(prototypeFighter, 400, prototypeFighter.airbrake!.deployTime / 2, (c) => (c.airbrake = true));
    expect(fm.airbrakeDeploy).toBeGreaterThan(0.4);
    expect(fm.airbrakeDeploy).toBeLessThan(0.6);
  });

  it('do nothing on an aircraft without airbrakes', () => {
    const fm = fly(noExtras, 400, 3, (c) => (c.airbrake = true));
    expect(fm.airbrakeDeploy).toBe(0);
  });
});

describe('overspeed', () => {
  /** Dive under the instructor at `deg` degrees nose-down, full throttle. */
  function dive(spec: typeof prototypeFighter, deg: number, seconds: number, onStep?: (fm: FlightModel, t: number) => void) {
    const fm = new FlightModel(spec);
    fm.reset(new Vector3(0, 6000, 0), 0, 450 / 3.6, 1);
    const ins = new Instructor();
    const c = createInputs();
    const a = (deg * Math.PI) / 180;
    const aim = new Vector3(0, -Math.sin(a), -Math.cos(a));
    for (let i = 0; i < seconds / DT && fm.position.y > 100; i++) {
      c.throttle = 1;
      ins.update(fm, aim, c, DT);
      fm.step(DT, c);
      onStep?.(fm, i * DT);
    }
    return fm;
  }

  it('reads IAS lower than true airspeed at altitude', () => {
    const fm = fly(prototypeFighter, 450, 1, () => {});
    expect(fm.ias).toBeLessThan(fm.airspeed);
    expect(fm.ias).toBeGreaterThan(fm.airspeed * 0.85);
  });

  it('level flight at full power causes no buffet or stress', () => {
    const fm = fly(prototypeFighter, 500, 20, () => {});
    expect(fm.buffet).toBe(0);
    expect(fm.stress).toBe(0);
    expect(fm.structuralFailure).toBe(false);
  });

  it('a steep full-power dive reaches Vne and breaks the wings', () => {
    let warnT = -1;
    let vneT = -1;
    let failT = -1;
    const fm = dive(prototypeFighter, 60, 40, (f, t) => {
      if (warnT < 0 && f.buffet > 0) warnT = t;
      if (vneT < 0 && f.overspeedRatio >= 1) vneT = t;
      if (failT < 0 && f.structuralFailure) failT = t;
    });
    expect(warnT).toBeGreaterThan(0);
    expect(vneT).toBeGreaterThan(warnT);
    expect(failT).toBeGreaterThan(vneT);
    expect(failT - vneT).toBeLessThan(prototypeFighter.overspeed!.damageTime);
    expect(fm.structuralFailure).toBe(true);
  });

  it('a brief excursion past Vne recovers without failure', () => {
    const fm = new FlightModel(prototypeFighter);
    const vne = prototypeFighter.overspeed!.vne;
    fm.reset(new Vector3(0, 0, 0), 0, vne * 1.02, 1);
    const c = createInputs();
    for (let i = 0; i < 1 / DT; i++) fm.step(DT, c);
    expect(fm.stress).toBeGreaterThan(0);
    expect(fm.structuralFailure).toBe(false);
    fm.reset(fm.position.clone(), 0, vne * 0.8, 0.5);
    // reset clears state; simulate recovery from a stressed state instead
    fm.stress = 0.4;
    for (let i = 0; i < 4 / DT; i++) fm.step(DT, c);
    expect(fm.stress).toBeLessThan(0.4);
    expect(fm.structuralFailure).toBe(false);
  });

  it('planes without an overspeed spec never fail', () => {
    const fm = dive({ ...prototypeFighter, overspeed: undefined }, 60, 40);
    expect(fm.structuralFailure).toBe(false);
    expect(fm.buffet).toBe(0);
  });
});
