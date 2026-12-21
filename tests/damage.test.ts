import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import { createInputs, type FlightModel } from '../src/flight/FlightModel';
import { Instructor } from '../src/flight/Instructor';
import { Combatant } from '../src/combat/Combatant';
import { BulletSystem } from '../src/combat/Bullets';
import { DebrisSystem } from '../src/combat/Debris';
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

describe('visible battle damage & crash debris', () => {
  it('adds bullet holes, oil streaks, and detaches shot-off control surfaces (restored on repair)', () => {
    const c = new Combatant(sopwithCamel, 'player');
    c.visualDamage.addBulletHole(new Vector3(-2, 0.5, 0), 'wing_L', c.hitBoxes, c.fm.position, c.fm.orientation);
    c.visualDamage.addOilStreaks(c.enginePoint);
    expect(c.visualDamage.group.children.length).toBeGreaterThanOrEqual(3); // 1 hole + 2 oil streaks

    const detached = c.visualDamage.checkZoneBreak('wing_L', 0.3);
    expect(detached.length).toBeGreaterThan(0);
    expect(c.aircraft.model.surfaces.filter((s) => s.kind === 'aileronL').every((s) => !s.node.visible)).toBe(true);

    c.repair();
    expect(c.visualDamage.group.children.length).toBe(0);
    expect(c.aircraft.model.surfaces.filter((s) => s.kind === 'aileronL').every((s) => s.node.visible)).toBe(true);
  });

  it('breaks apart according to crash cause (gentle hard-landing vs high-speed terrain crash)', () => {
    const ground = { heightAt: () => 0, isWater: () => false, normalAt: () => new Vector3(0, 1, 0) };

    // 1. Gentle hard landing: keeps the real exterior wreck, drops prop & wheels, does not burst into flames.
    const c1 = new Combatant(sopwithCamel, 'player');
    c1.fm.reset(new Vector3(0, 2, 0), 0, 22, 0);
    c1.fm.crashReason = 'hard-landing';
    const d1 = new DebrisSystem();
    const w1 = d1.shatterAircraft(c1.aircraft, true);
    expect(c1.aircraft.model.root.visible).toBe(false);
    expect(w1.burning).toBe(false);
    expect(d1.pieces.length).toBe(5); // main exterior wreck + 2 prop blades + 2 wheels

    // 2. High-speed terrain crash: sheds real control surfaces + wing chunk + burns, sliding forward along -Z.
    const c2 = new Combatant(sopwithCamel, 'player');
    c2.fm.reset(new Vector3(0, 4, 0), 0, 45, 0);
    c2.fm.crashReason = 'terrain';
    const d2 = new DebrisSystem();
    const w2 = d2.shatterAircraft(c2.aircraft, true);
    expect(w2.burning).toBe(true);
    expect(d2.pieces.length).toBeGreaterThan(10);
    expect(d2.playerWreckPosition()).toBe(w2.position);

    const startZ = w2.position.z;
    for (let i = 0; i < 6 * 60; i++) d2.update(1 / 60, ground);
    expect(w2.position.z).toBeLessThan(startZ - 2);
    expect(w2.position.y).toBeGreaterThanOrEqual(0);

    d2.clear();
    expect(d2.pieces.length).toBe(0);
  });
});

describe('toughness, protection, progressive fires, and penetration', () => {
  it('gives heavy bombers tougher structural airframes without making open-cockpit crew bulletproof', async () => {
    const [{ gothaGV }, { handleyPageO400 }, { junkersDI }] = await Promise.all([
      import('../src/aircraft/specs/gothaGV'),
      import('../src/aircraft/specs/handleyPageO400'),
      import('../src/aircraft/specs/junkersDI'),
    ]);
    const gotha = new Combatant(gothaGV, 'enemy');
    const o400 = new Combatant(handleyPageO400, 'player');
    const junkers = new Combatant(junkersDI, 'enemy');

    // Heavy bombers easily survive 9 rifle hits to a wing (which snaps a standard fighter's wing).
    for (let i = 0; i < 9; i++) {
      gotha.damage.hit('wing_L', 10, gotha.fm, noLuck);
      o400.damage.hit('wing_L', 10, o400.fm, noLuck);
    }
    expect(gotha.damage.destroyed).toBe(false);
    expect(o400.damage.destroyed).toBe(false);
    expect(o400.damage.zone('wing_L')).toBeGreaterThan(gotha.damage.zone('wing_L'));

    // Structural toughness does NOT protect an unarmoured open-cockpit pilot (5 x 10 = 50 HP kills).
    for (let i = 0; i < 5; i++) {
      gotha.damage.hit('pilot', 10, gotha.fm, noLuck);
      junkers.damage.hit('pilot', 10, junkers.fm, noLuck);
    }
    expect(gotha.damage.destroyed).toBe(true);
    expect(gotha.damage.cause).toBe('pilot');
    expect(junkers.damage.destroyed).toBe(true);
    expect(junkers.damage.cause).toBe('pilot');
  });

  it('models pilot armour and self-sealing fuel tanks separately from fragile fire-prone planes', async () => {
    const [{ p40Warhawk }, { a6m2Zero }] = await Promise.all([
      import('../src/aircraft/specs/p40Warhawk'),
      import('../src/aircraft/specs/a6m2Zero'),
    ]);
    const p40 = new Combatant(p40Warhawk, 'player');
    const zero = new Combatant(a6m2Zero, 'enemy');

    // 50 damage kills an unarmoured pilot, but P-40 pilot armour keeps the pilot alive.
    for (let i = 0; i < 5; i++) {
      p40.damage.hit('pilot', 10, p40.fm, noLuck);
      zero.damage.hit('pilot', 10, zero.fm, noLuck);
    }
    expect(p40.damage.destroyed).toBe(false);
    expect(zero.damage.destroyed).toBe(true);

    // Same fuel-tank hit with a moderate RNG roll ignites the Zero but not the self-sealing P-40.
    const p40b = new Combatant(p40Warhawk, 'player');
    const zerob = new Combatant(a6m2Zero, 'enemy');
    for (let i = 0; i < 2; i++) {
      p40b.damage.hit('fuel', 10, p40b.fm, () => 0.12);
      zerob.damage.hit('fuel', 10, zerob.fm, () => 0.12);
    }
    expect(zerob.damage.onFire).toBe(true);
    expect(p40b.damage.onFire).toBe(false);
  });

  it('burns fuel fires progressively instead of instant-killing, and allows blowing them out in an idle dive', () => {
    // 1. Unchecked fire: alive immediately on ignition, then burns down to destroyed('fire').
    const burning = camel();
    burning.damage.hit('fuel', 20, burning.fm, () => 0.01);
    expect(burning.damage.onFire).toBe(true);
    expect(burning.damage.destroyed).toBe(false);
    expect(burning.damage.statusLines()).toContain('ON FIRE');
    expect(burning.damage.statusLines()).toContain('CUT THROTTLE & DIVE');

    for (let t = 0; t < 12 && !burning.damage.destroyed; t += 1 / 60) {
      burning.damage.update(1 / 60, burning.fm);
    }
    expect(burning.damage.destroyed).toBe(true);
    expect(burning.damage.cause).toBe('fire');

    // 2. Cutting throttle and diving above 1.15x cruise speed blows the fire out before destruction.
    const saved = camel();
    saved.damage.hit('fuel', 20, saved.fm, () => 0.01);
    expect(saved.damage.onFire).toBe(true);
    saved.fm.reset(new Vector3(0, 1500, 0), 0, sopwithCamel.cruiseSpeed * 1.45, 0);
    for (let t = 0; t < 4 && saved.damage.onFire; t += 1 / 60) {
      saved.damage.update(1 / 60, saved.fm);
    }
    expect(saved.damage.onFire).toBe(false);
    expect(saved.damage.destroyed).toBe(false);
  });

  it('pierces hollow fuselage skin to hit nested fuel tanks while solid engines block head-on penetration', () => {
    const target = camel();
    target.fm.reset(new Vector3(0, 1000, 0), 0, 0, 0);
    const shooter = new Combatant(sopwithCamel, 'enemy');
    const bullets = new BulletSystem();

    // Locate the Camel's nested fuel box centre in world coordinates and shoot sideways through the fuselage.
    const fuelBox = target.hitBoxes.find((b) => b.zone === 'fuel')!.box;
    const fuelCenter = fuelBox.getCenter(new Vector3());
    bullets.spawn(
      new Vector3(fuelCenter.x - 2.0, 1000 + fuelCenter.y, fuelCenter.z),
      new Vector3(700, 0, 0),
      shooter,
      10,
    );
    const sideHits = bullets.step(1 / 60, [shooter, target], null);
    const zones = sideHits.map((h) => h.zone);
    expect(zones).toEqual(['fuselage', 'fuel']);
    expect(sideHits[0].damage).toBeCloseTo(3.5, 4);
    expect(sideHits[1].damage).toBeCloseTo(7.5, 4);

    // Head-on shot straight into the nose engine block stops at the engine without hitting fuel/pilot behind it.
    const engineBox = target.hitBoxes.find((b) => b.zone === 'engine')!.box;
    const engineCenter = engineBox.getCenter(new Vector3());
    bullets.spawn(
      new Vector3(engineCenter.x, 1000 + engineCenter.y, engineCenter.z - 2.0),
      new Vector3(0, 0, 700),
      shooter,
      10,
    );
    const noseHits = bullets.step(1 / 60, [shooter, target], null);
    expect(noseHits.map((h) => h.zone)).toEqual(['engine']);
    expect(noseHits[0].damage).toBeCloseTo(10, 4);
  });
});
