import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import { DEFAULT_AIRCRAFT } from '../src/aircraft/specs';
import { bindAircraftModel } from '../src/aircraft/model/bindModel';
import { MODELS } from '../src/aircraft/models';
import { createInputs, FlightModel } from '../src/flight/FlightModel';
import { Instructor } from '../src/flight/Instructor';

const DT = 1 / 120;
const S = sopwithCamel;

/** Fly under the instructor towards aimFn(fm) at a fixed throttle. */
function fly(alt: number, kmh: number, seconds: number, aimFn: (fm: FlightModel) => Vector3, throttle = 1) {
  const fm = new FlightModel(S);
  fm.reset(new Vector3(0, alt, 0), 0, kmh / 3.6, throttle);
  const ins = new Instructor();
  const c = createInputs();
  let minAlt = alt;
  for (let i = 0; i < seconds / DT; i++) {
    c.throttle = throttle;
    ins.update(fm, aimFn(fm), c, DT);
    fm.step(DT, c);
    minAlt = Math.min(minAlt, fm.position.y);
  }
  return { fm, minAlt };
}
/** Level flight: the nose (where you aim) rides one angle of attack above the horizon. */
const level = (fm: FlightModel) => new Vector3(0, Math.sin(fm.alpha), -Math.cos(fm.alpha));

describe('Sopwith Camel', () => {
  it('is the aircraft you fly', () => {
    expect(DEFAULT_AIRCRAFT.id).toBe('sopwith-camel');
  });

  it('has a complete, valid model', () => {
    const { model, report } = bindAircraftModel(MODELS[S.modelId]());
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(model.size.wingspan).toBeCloseTo(8.53, 1);
    expect(model.size.length).toBeGreaterThan(5.5);
    expect(model.size.length).toBeLessThan(6);
    expect(model.surfaces.filter((s) => s.kind === 'aileronL' || s.kind === 'aileronR')).toHaveLength(4);
    expect(model.muzzles).toHaveLength(2);
  });

  it('matches the real top speed (~185 km/h at sea level)', () => {
    const kmh = fly(50, 150, 120, level).fm.airspeed * 3.6;
    expect(kmh).toBeGreaterThan(175);
    expect(kmh).toBeLessThan(195);
  });

  it('stalls around 77 km/h in level flight', () => {
    const v = Math.sqrt((2 * S.mass * 9.81) / (1.225 * S.wingArea * S.clAlpha * S.stallAlpha)) * 3.6;
    expect(v).toBeGreaterThan(70);
    expect(v).toBeLessThan(85);
  });

  it('climbs at roughly the real rate (~5 m/s)', () => {
    const a = (10 * Math.PI) / 180;
    const { fm } = fly(100, 140, 60, () => new Vector3(0, Math.sin(a), -Math.cos(a)));
    const rate = (fm.position.y - 100) / 60;
    expect(rate).toBeGreaterThan(3.5);
    expect(rate).toBeLessThan(7.5);
  });

  it('turns tightly both ways under mouse aim without falling out of the sky', () => {
    for (const side of [1, -1]) {
      const { fm, minAlt } = fly(1500, 160, 6, (f) => {
        const h = f.heading() + side * 1.2;
        return new Vector3(Math.sin(h) * Math.cos(f.alpha), Math.sin(f.alpha), -Math.cos(h) * Math.cos(f.alpha));
      });
      expect(Math.abs(fm.heading())).toBeGreaterThan(Math.PI * 0.8); // > ~145° in 6 s
      expect(minAlt).toBeGreaterThan(1400);
      expect(fm.structuralFailure).toBe(false);
    }
  });

  it('rotary gyroscopics: yawing right drops the nose, yawing left lifts it', () => {
    // Compare with the same plane minus gyroscopics, so torque and slipstream cancel out.
    const pitchAfterYaw = (yaw: number, gyroscopic: number) => {
      const fm = new FlightModel({ ...S, propeller: { ...S.propeller!, gyroscopic } });
      fm.reset(new Vector3(0, 1500, 0), 0, 120 / 3.6, 1);
      const c = createInputs();
      c.throttle = 1;
      c.yaw = yaw;
      for (let i = 0; i < 1 / DT; i++) fm.step(DT, c);
      return fm.pitchAngle();
    };
    const g = S.propeller!.gyroscopic;
    const right = pitchAfterYaw(1, g) - pitchAfterYaw(1, 0);
    const left = pitchAfterYaw(-1, g) - pitchAfterYaw(-1, 0);
    expect(right).toBeLessThan(-0.02); // nose down
    expect(left).toBeGreaterThan(0.02); // nose up
  });

  it('a rotary pulls far harder than an inline engine', () => {
    expect(S.propeller!.gyroscopic).toBeGreaterThan(0.15);
  });
});
