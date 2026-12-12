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
function fly(fm: FlightModel, aim: Vector3, seconds: number, throttle = 0.8, onStep?: () => void) {
  const instructor = new Instructor();
  const inputs = createInputs();
  inputs.throttle = throttle;
  for (let i = 0; i < seconds / DT; i++) {
    instructor.update(fm, aim, inputs);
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
  it('holds level flight when aiming at the horizon', () => {
    const fm = makePlane();
    const aim = new Vector3(0, 0, -1);
    fly(fm, aim, 30);
    expect(Math.abs(fm.position.y - 1500)).toBeLessThan(60);
    expect(angleBetween(fm, aim)).toBeLessThan(0.1);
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
