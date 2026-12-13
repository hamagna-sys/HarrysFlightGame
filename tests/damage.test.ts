import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import { createInputs, type FlightModel } from '../src/flight/FlightModel';
import { Instructor } from '../src/flight/Instructor';
import { Combatant } from '../src/combat/Combatant';
import { BulletSystem } from '../src/combat/Bullets';
import { EnemyPilot } from '../src/combat/EnemyPilot';
import type { HitZone } from '../src/aircraft/model/contract';

const DT = 1 / 120;
const noLuck = () => 0.99; // no fires or jams unless a test wants them

function camel(hits: [HitZone, number][] = []) {
  const c = new Combatant(sopwithCamel, 'player');
  c.fm.reset(new Vector3(0, 1500, 0), 0, 45, 1);
  for (const [zone, n] of hits) for (let i = 0; i < n; i++) c.damage.hit(zone, 10, c.fm, noLuck, c.guns);
  return c;
}

/** Instructor flies level (nose one AoA above the horizon), full throttle. */
function flyLevel(c: Combatant, seconds: number, aim?: (fm: FlightModel) => Vector3) {
  const ins = new Instructor();
  const ctl = c.aircraft.controls;
  let bank = 0;
  for (let i = 0; i < seconds / DT; i++) {
    const fm = c.fm;
    ins.update(fm, aim ? aim(fm) : new Vector3(0, Math.sin(fm.alpha), -Math.cos(fm.alpha)), ctl, DT);
    ctl.throttle = 1;
    fm.step(DT, ctl);
    bank = (fm.bankAngle() * 180) / Math.PI;
  }
  return { fm: c.fm, bank };
}

const kmh = (fm: FlightModel) => fm.airspeed * 3.6;

describe('performance damage', () => {
  it('a shot-up left wing pulls the plane over to the left when nobody holds it', () => {
    const fine = camel();
    const holed = camel([['wing_L', 6]]);
    for (const c of [fine, holed]) for (let i = 0; i < 2 / DT; i++) c.fm.step(DT, createInputs());
    // Compare with the undamaged plane so propeller torque cancels out.
    expect(holed.fm.bankAngle() - fine.fm.bankAngle()).toBeLessThan(-0.15);
  });

  it('the instructor still flies a plane with a holed wing, holding a little bank', () => {
    const { fm, bank } = flyLevel(camel([['wing_L', 6]]), 20);
    expect(Math.abs(fm.heading())).toBeLessThan(0.1);
    expect(Math.abs(bank)).toBeLessThan(15);
    expect(fm.position.y).toBeGreaterThan(1400);
  });

  it('wing damage makes the wing stall earlier and rolls slower', () => {
    const c = camel([['wing_R', 5]]);
    expect(c.fm.stallAngle).toBeLessThan(sopwithCamel.stallAlpha * 0.9);
    expect(c.fm.damage.rollAuthority).toBeLessThan(0.8);
  });

  it('a shot-up fuselage and wings cost top speed', () => {
    const top = (c: Combatant) => kmh(flyLevel(c, 90).fm);
    const fine = top(camel());
    const holed = top(camel([['fuselage', 10], ['wing_L', 4], ['wing_R', 4]]));
    expect(fine - holed).toBeGreaterThan(8);
  });

  it('a rough engine misfires: less speed, and power that comes and goes', () => {
    const c = camel([['engine', 3]]);
    expect(c.fm.damage.engineRough).toBeGreaterThan(0.1);
    const fine = kmh(flyLevel(camel(), 60).fm);
    expect(fine - kmh(flyLevel(c, 60).fm)).toBeGreaterThan(10);
  });

  it('tail damage weakens the elevator, and a jammed elevator barely moves', () => {
    const pitchRate = (c: Combatant) => {
      const ctl = createInputs();
      ctl.pitch = 1;
      ctl.throttle = 1;
      let max = 0;
      for (let i = 0; i < 1 / DT; i++) {
        c.fm.step(DT, ctl);
        max = Math.max(max, c.fm.rates.pitch);
      }
      return max;
    };
    const fine = pitchRate(camel());
    const shot = pitchRate(camel([['tail', 4]]));
    const jammed = camel([['tail', 4]]);
    jammed.damage.elevatorJammed = true;
    jammed.damage.applyTo(jammed.fm);
    expect(shot).toBeLessThan(fine * 0.85);
    expect(pitchRate(jammed)).toBeLessThan(fine * 0.4);
  });

  it('a jammed gun halves the rate of fire', () => {
    const c = camel();
    const bullets = new BulletSystem();
    c.guns!.jamOne();
    for (let i = 0; i < 120; i++) c.guns!.update(DT, true, c, bullets, Math.random);
    const fired = c.guns!.maxAmmo - c.guns!.ammo;
    expect(fired).toBeGreaterThan(7);
    expect(fired).toBeLessThan(9.5);
    expect(c.damage.statusLines(c.guns)).toContain('GUN JAMMED');
    c.repair();
    expect(c.guns!.jammedCount).toBe(0);
  });

  it('a wounded pilot is not dead, but the AI flies worse', () => {
    const c = new Combatant(sopwithCamel, 'enemy');
    const pilot = new EnemyPilot(c, 0.5);
    c.damage.hit('pilot', 10, c.fm, noLuck);
    c.damage.hit('pilot', 10, c.fm, noLuck);
    expect(c.damage.destroyed).toBe(false);
    expect(c.damage.pilotWound).toBeGreaterThan(0);
    expect(pilot.effectiveSkill).toBeLessThan(0.5);
    expect(c.damage.statusLines()).toContain('PILOT WOUNDED');
  });

  it('a holed fuel tank leaks, and repairs put everything back', () => {
    const c = camel([['fuel', 2]]);
    expect(c.damage.fuelLeak).toBe(true);
    c.repair();
    expect(c.fm.damage.liftLeft).toBe(1);
    expect(c.damage.statusLines()).toEqual([]);
  });
});
