import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { prototypeFighter } from '../src/aircraft/specs/prototypeFighter';
import { createInputs, FlightModel, liftCoefficient } from '../src/flight/FlightModel';
import { Instructor } from '../src/flight/Instructor';

const DT = 1 / 120;

function makePlane(speed = 120, altitude = 1500) {
  const fm = new FlightModel(prototypeFighter);
  fm.reset(new Vector3(0, altitude, 0), 0, speed, 0.8);
  return fm;
}

/** Fly with the instructor chasing a fixed world-space aim direction. */
function fly(fm: FlightModel, aim: Vector3 | ((fm: FlightModel) => Vector3), seconds: number, throttle = 0.8, onStep?: () => void) {
  const instructor = new Instructor();
  const inputs = createInputs();
  inputs.throttle = throttle;
  for (let i = 0; i < seconds / DT; i++) {
    instructor.update(fm, typeof aim === 'function' ? aim(fm) : aim, inputs);
    fm.step(DT, inputs);
    onStep?.();
  }
}

function angleBetween(fm: FlightModel, dir: Vector3): number {
  return fm.forward().angleTo(dir);
}

describe('lift curve', () => {
  it('is linear before the stall and drops after it', () => {
    const s = prototypeFighter;
    expect(liftCoefficient(0.1, s.clAlpha, s.stallAlpha)).toBeCloseTo(0.5);
    const atStall = liftCoefficient(s.stallAlpha, s.clAlpha, s.stallAlpha);
    expect(liftCoefficient(s.stallAlpha + 0.2, s.clAlpha, s.stallAlpha)).toBeLessThan(atStall);
    expect(liftCoefficient(-0.1, s.clAlpha, s.stallAlpha)).toBeCloseTo(-0.5);
  });
});

describe('instructor + flight model', () => {
  it('puts the nose on the circle (the guns point where you aim)', () => {
    const fm = makePlane();
    const aim = new Vector3(0, 0, -1);
    fly(fm, aim, 30);
    expect(angleBetween(fm, aim)).toBeLessThan(0.01);
  });

  it('holds level flight when the circle sits just above the horizon', () => {
    // Like War Thunder: the nose rides a little above the flight path, so level
    // flight means holding the circle about one angle of attack up.
    const fm = makePlane();
    fly(fm, (f) => new Vector3(0, Math.sin(f.alpha), -Math.cos(f.alpha)), 30);
    expect(Math.abs(fm.position.y - 1500)).toBeLessThan(60);
  });

  it('turns to a target 90 degrees to the right within 10 s', () => {
    const fm = makePlane();
    const aim = new Vector3(1, 0, 0);
    fly(fm, aim, 10);
    expect(angleBetween(fm, aim)).toBeLessThan(0.15);
    expect(fm.position.y).toBeGreaterThan(1300);
  });

  it('turns to a target behind the aircraft', () => {
    const fm = makePlane(140);
    const aim = new Vector3(0.05, 0, 1).normalize();
    fly(fm, aim, 16);
    expect(angleBetween(fm, aim)).toBeLessThan(0.2);
  });

  it('can pull into a vertical climb', () => {
    const fm = makePlane(150);
    const aim = new Vector3(0, 1, -0.05).normalize();
    let maxPitch = 0;
    fly(fm, aim, 6, 1, () => (maxPitch = Math.max(maxPitch, fm.pitchAngle())));
    expect(maxPitch).toBeGreaterThan(1.2);
  });

  it('never stalls under instructor control, and respects the g limit', () => {
    const fm = makePlane(160);
    const aim = new Vector3(0, -0.3, 1).normalize();
    let stalledSteps = 0;
    let maxG = 0;
    fly(fm, aim, 12, 1, () => {
      if (fm.stalled) stalledSteps++;
      maxG = Math.max(maxG, fm.gLoad);
    });
    expect(stalledSteps).toBe(0);
    expect(maxG).toBeLessThan(prototypeFighter.maxG + 0.6);
  });

  it('has a sensible top speed at low level', () => {
    const fm = makePlane(120, 500);
    fly(fm, new Vector3(0, 0, -1), 150, 1);
    const kmh = fm.airspeed * 3.6;
    expect(kmh).toBeGreaterThan(450);
    expect(kmh).toBeLessThan(650);
  });

  it('stalls when flown too slowly with the stick held back', () => {
    const fm = makePlane(60);
    const inputs = createInputs();
    inputs.pitch = 1;
    inputs.throttle = 0;
    let stalled = false;
    for (let i = 0; i < 8 / DT; i++) {
      fm.step(DT, inputs);
      stalled ||= fm.stalled;
    }
    expect(stalled).toBe(true);
  });
});

/** Aim direction `yawDeg` right and `pitchDeg` up of north. */
function aimDir(yawDeg: number, pitchDeg: number): Vector3 {
  const yaw = (-yawDeg * Math.PI) / 180;
  const right = new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), yaw);
  return new Vector3(0, 0, -1).applyAxisAngle(new Vector3(0, 1, 0), yaw).applyAxisAngle(right, (pitchDeg * Math.PI) / 180);
}

/** The steering-feel tests measure the instructor itself, so they fly without propeller torque. */
const noTorque = { ...prototypeFighter, propeller: undefined };

/** Nose error (deg) and max bank (deg) over a run. */
function track(aimAt: (t: number) => Vector3, seconds: number) {
  const fm = new FlightModel(noTorque);
  fm.reset(new Vector3(0, 1500, 0), 0, 130, 0.8);
  const instructor = new Instructor();
  const inputs = createInputs();
  inputs.throttle = 0.8;
  const errors: number[] = [];
  let maxBank = 0;
  for (let i = 0; i < seconds / DT; i++) {
    const aim = aimAt(i * DT);
    instructor.update(fm, aim, inputs);
    fm.step(DT, inputs);
    errors.push((fm.forward().angleTo(aim) * 180) / Math.PI); // the nose (guns) on the circle
    maxBank = Math.max(maxBank, Math.abs((Math.asin(fm.right().y) * 180) / Math.PI));
  }
  const after = (t: number) => errors.slice(Math.round(t / DT));
  return { errors, maxBank, maxAfter: (t: number) => Math.max(...after(t)) };
}

describe('mouse-aim feel', () => {
  it('settles small corrections quickly with barely any bank', () => {
    const r = track(() => aimDir(3, 0), 6);
    expect(r.maxAfter(2)).toBeLessThan(1);
    expect(r.maxBank).toBeLessThan(8);
  });

  it('does not over-bank on medium corrections', () => {
    const r = track(() => aimDir(8, 0), 6);
    expect(r.maxBank).toBeLessThan(18);
    // No overshoot / sway: once settled it stays settled.
    expect(r.maxAfter(3)).toBeLessThan(1);
  });

  it('does not bounce when aiming slightly up', () => {
    const r = track(() => aimDir(0, 5), 6);
    expect(r.maxAfter(1.5)).toBeLessThan(2.5);
    expect(r.maxAfter(3.5)).toBeLessThan(1);
  });

  it('follows a moving target without rocking the wings', () => {
    const r = track((t) => aimDir(15 * Math.sin(t * 0.8), 4 * Math.sin(t * 1.3)), 10);
    expect(r.maxBank).toBeLessThan(35);
    expect(Math.max(...r.errors)).toBeLessThan(16);
  });

  it('ignores a shaky hand instead of rocking the wings', () => {
    const r = track((t) => aimDir(10 + 1.2 * Math.sin(t * 9), Math.sin(t * 11)), 8);
    expect(r.maxBank).toBeLessThan(20);
  });
});

describe('throttle authority', () => {
  /** Level flight from 450 km/h for `seconds` at a fixed throttle; returns final km/h. */
  function speedAfter(throttle: number, seconds: number): number {
    const fm = makePlane(450 / 3.6);
    fly(fm, new Vector3(0, 0, -1), seconds, throttle);
    return fm.airspeed * 3.6;
  }

  it('cutting the throttle slows the aircraft noticeably', () => {
    expect(speedAfter(0, 5)).toBeLessThan(415);
  });

  it('full throttle accelerates noticeably from cruise', () => {
    expect(speedAfter(1, 5)).toBeGreaterThan(465);
  });

  it('different throttle settings give clearly different cruise speeds', () => {
    const half = speedAfter(0.5, 60);
    const full = speedAfter(1, 60);
    expect(full - half).toBeGreaterThan(100);
  });
});

describe('propeller effects', () => {
  /** Hands-off at full throttle for 2 s; returns heading and bank change in degrees (+ = right). */
  function handsOff(spec: typeof prototypeFighter, kmh: number) {
    const fm = new FlightModel(spec);
    fm.reset(new Vector3(0, 1500, 0), 0, kmh / 3.6, 1);
    const inputs = createInputs();
    inputs.throttle = 1;
    for (let i = 0; i < 2 / DT; i++) fm.step(DT, inputs);
    return { heading: (fm.heading() * 180) / Math.PI, bank: (-Math.asin(fm.right().y) * 180) / Math.PI };
  }
  const anticlockwise = { ...prototypeFighter, propeller: { ...prototypeFighter.propeller!, rotation: -1 as const } };
  const jet = { ...prototypeFighter, propeller: undefined };

  it('a clockwise prop pulls the nose and rolls the aircraft left at low speed', () => {
    const r = handsOff(prototypeFighter, 200);
    expect(r.heading).toBeLessThan(-2);
    expect(r.bank).toBeLessThan(-5);
  });

  it('an anticlockwise prop pulls the other way', () => {
    const r = handsOff(anticlockwise, 200);
    expect(r.heading).toBeGreaterThan(2);
    expect(r.bank).toBeGreaterThan(5);
  });

  it('is weaker at cruise speed than at low speed', () => {
    expect(Math.abs(handsOff(prototypeFighter, 470).bank)).toBeLessThan(Math.abs(handsOff(prototypeFighter, 200).bank) * 0.7);
  });

  it('fades much faster with the default speedFade', () => {
    const fast = { ...prototypeFighter, propeller: { ...prototypeFighter.propeller!, speedFade: undefined } };
    expect(Math.abs(handsOff(fast, 470).bank)).toBeLessThan(Math.abs(handsOff(prototypeFighter, 470).bank) * 0.75);
  });

  it('this fighter pulls strongly even at cruise when flown by hand', () => {
    const r = handsOff(prototypeFighter, 470);
    expect(r.heading).toBeLessThan(-3);
    expect(r.bank).toBeLessThan(-15);
  });

  it('does nothing on an aircraft without a propeller', () => {
    const r = handsOff(jet, 200);
    expect(Math.abs(r.heading)).toBeLessThan(0.1);
    expect(Math.abs(r.bank)).toBeLessThan(0.1);
  });

  it('slamming the throttle open at low speed visibly pulls the nose, then the instructor recovers', () => {
    const fm = makePlane(200 / 3.6);
    fm.throttle = 0;
    const instructor = new Instructor();
    const inputs = createInputs();
    const aim = new Vector3(0, 0, -1);
    let maxDrift = 0;
    for (let i = 0; i < 7 / DT; i++) {
      inputs.throttle = i * DT > 1 ? 1 : 0;
      instructor.update(fm, aim, inputs, DT);
      fm.step(DT, inputs);
      maxDrift = Math.max(maxDrift, Math.abs((fm.heading() * 180) / Math.PI));
    }
    expect(maxDrift).toBeGreaterThan(3); // you can see it happen (the nose-aim instructor catches it fast)
    expect(maxDrift).toBeLessThan(15); // but it stays controllable
    expect(Math.abs((fm.heading() * 180) / Math.PI)).toBeLessThan(2.5); // and it recovers
  });
});
