import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import type { AircraftSpec } from '../src/aircraft/types';
import { createInputs, FlightModel } from '../src/flight/FlightModel';
import { Instructor } from '../src/flight/Instructor';

const DT = 1 / 120;

/**
 * Fly under mouse aim, aiming `side` * 1.2 rad off the nose (after `turnAt` seconds) at
 * elevation `el` above the horizon. Returns the time to turn the flight path 180°, the
 * fastest spin rate seen and the lowest altitude.
 */
function turn(spec: AircraftSpec, kmh: number, side: number, el: number, opts: { alt?: number; turnAt?: number; secs?: number } = {}) {
  const alt = opts.alt ?? 1500;
  const fm = new FlightModel(spec);
  fm.reset(new Vector3(0, alt, 0), 0, kmh / 3.6, 1);
  const ins = new Instructor();
  const c = createInputs();
  let turned = 0;
  let prev = 0;
  let t180 = Infinity;
  let maxSpin = 0;
  let minAlt = alt;
  for (let i = 0; i < (opts.secs ?? 10) / DT; i++) {
    const t = i * DT;
    c.throttle = 1;
    const h = fm.heading() + (t >= (opts.turnAt ?? 0) ? side * 1.2 : 0);
    ins.update(fm, new Vector3(Math.sin(h) * Math.cos(el), Math.sin(el), -Math.cos(h) * Math.cos(el)), c, DT);
    fm.step(DT, c);
    const path = Math.atan2(fm.velocity.x, -fm.velocity.z);
    let d = path - prev;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    prev = path;
    turned += d * side;
    if (t180 === Infinity && turned > Math.PI) t180 = t;
    maxSpin = Math.max(maxSpin, Math.abs(fm.spinRate));
    minAlt = Math.min(minAlt, fm.position.y);
  }
  return { t180, maxSpin, minAlt };
}

describe('Sopwith Camel quirks', () => {
  it('turns right noticeably quicker than left', () => {
    for (const kmh of [130, 160]) {
      const right = turn(sopwithCamel, kmh, 1, 0).t180;
      const left = turn(sopwithCamel, kmh, -1, 0).t180;
      expect(right).toBeLessThan(left * 0.9);
    }
  });

  it('without the quirk it does not favour the right', () => {
    const plain: AircraftSpec = { ...sopwithCamel, snapSpin: undefined, propeller: { ...sopwithCamel.propeller!, turnBias: 0 } };
    expect(turn(plain, 160, 1, 0).t180).toBeGreaterThan(turn(plain, 160, -1, 0).t180 * 0.95);
  });

  it('snaps into a spin in a hard right turn just after take-off, but not to the left', () => {
    const right = turn(sopwithCamel, 92, 1, 0.25, { alt: 60, turnAt: 1, secs: 4 });
    const left = turn(sopwithCamel, 92, -1, 0.25, { alt: 60, turnAt: 1, secs: 4 });
    expect(right.maxSpin).toBeGreaterThan(1.2);
    expect(left.maxSpin).toBe(0);
  });

  it('does not snap in hard right turns at fighting speed', () => {
    expect(turn(sopwithCamel, 160, 1, 0).maxSpin).toBe(0);
    expect(turn(sopwithCamel, 140, 1, 0.1).maxSpin).toBe(0);
  });

  it('does not snap flying straight and slow', () => {
    expect(turn(sopwithCamel, 92, 0, 0.2, { alt: 60, secs: 6 }).maxSpin).toBe(0);
  });

  it('a snap at height is survivable: the spin unwinds and it flies on', () => {
    const fm = new FlightModel(sopwithCamel);
    fm.reset(new Vector3(0, 1500, 0), 0, 92 / 3.6, 1);
    const ins = new Instructor();
    const c = createInputs();
    let snapped = false;
    for (let i = 0; i < 12 / DT; i++) {
      const t = i * DT;
      c.throttle = fm.spinning ? 0 : 1;
      // Hard right turn until it snaps, then aim at the horizon straight ahead.
      const side = !snapped && t > 1 ? 1.2 : 0;
      const h = fm.heading() + side;
      const el = snapped ? 0 : 0.25;
      ins.update(fm, new Vector3(Math.sin(h) * Math.cos(el), Math.sin(el), -Math.cos(h) * Math.cos(el)), c, DT);
      fm.step(DT, c);
      if (fm.spinning) snapped = true;
    }
    expect(snapped).toBe(true);
    expect(fm.spinning).toBe(false);
    expect(fm.position.y).toBeGreaterThan(1300);
    expect(fm.structuralFailure).toBe(false);
  });
});
