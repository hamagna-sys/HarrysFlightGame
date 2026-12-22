import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { bindAircraftModel } from '../src/aircraft/model/bindModel';
import { ModelAnimator } from '../src/aircraft/model/ModelAnimator';
import { MODELS } from '../src/aircraft/models';
import { aircoDH2 } from '../src/aircraft/specs/aircoDH2';
import { bleriotXI } from '../src/aircraft/specs/bleriotXI';
import { breguet14 } from '../src/aircraft/specs/breguet14';
import { bristolF2b } from '../src/aircraft/specs/bristolF2b';
import { etrichTaube } from '../src/aircraft/specs/etrichTaube';
import { farmanMF7Longhorn } from '../src/aircraft/specs/farmanMF7Longhorn';
import { fokkerDr1 } from '../src/aircraft/specs/fokkerDr1';
import { halberstadtCLII } from '../src/aircraft/specs/halberstadtCLII';
import { hannoverCLIII } from '../src/aircraft/specs/hannoverCLIII';
import { junkersJI } from '../src/aircraft/specs/junkersJI';
import { rafBE2c } from '../src/aircraft/specs/rafBE2c';
import { rafFE2b } from '../src/aircraft/specs/rafFE2b';
import { rafRE8 } from '../src/aircraft/specs/rafRE8';
import { rolandCII } from '../src/aircraft/specs/rolandCII';
import { salmson2A2 } from '../src/aircraft/specs/salmson2A2';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import { sopwithStrutter } from '../src/aircraft/specs/sopwithStrutter';
import { BulletSystem } from '../src/combat/Bullets';
import { Combatant } from '../src/combat/Combatant';
import { EnemyPilot } from '../src/combat/EnemyPilot';
import { createInputs, FlightModel, type GroundProvider } from '../src/flight/FlightModel';
import { checkModel } from '../src/lab/checks';

const flatGround: GroundProvider = {
  heightAt: () => 0,
  isWater: () => false,
};

describe('Pusher aircraft (Airco DH.2, FE.2b & Farman MF.7 Longhorn)', () => {
  it('satisfies the model contract with zero errors and zero aft-propeller warnings', () => {
    for (const spec of [aircoDH2, rafFE2b, farmanMF7Longhorn]) {
      const { model, report } = bindAircraftModel(MODELS[spec.modelId]());
      expect(report.errors, spec.id).toEqual([]);
      expect(report.warnings, spec.id).toEqual([]);
      expect(model.propellers).toHaveLength(1);
      expect(model.propellers[0].pusher).toBe(true);
      // Pusher propeller sits behind the pilot's eye (greater Z, since nose is -Z).
      const propPos = model.propellers[0].node.getWorldPosition(new Vector3());
      expect(propPos.z, spec.id).toBeGreaterThan(model.eye.z);
      // Lab checklist reports no failures or warnings.
      const checks = checkModel(model, report, null);
      expect(checks.filter((c) => c.level === 'fail'), spec.id).toEqual([]);
    }
  });

  it('puts prop wash on tail surfaces (pitch & yaw) only, leaving wings/ailerons unaffected', () => {
    const pusher = new FlightModel(aircoDH2);
    const tractor = new FlightModel({
      ...aircoDH2,
      propeller: { ...aircoDH2.propeller!, pusher: false },
    });

    // Low airspeed, full throttle: pusher has positive tailPropWash while tractor has 0.
    pusher.reset(new Vector3(0, 500, 0), 0, 20, 1);
    tractor.reset(new Vector3(0, 500, 0), 0, 20, 1);
    expect(pusher.tailPropWash(20)).toBeGreaterThan(0.1);
    expect(tractor.tailPropWash(20)).toBe(0);

    // Pull full elevator and full roll for 0.3 s at low speed: pitch rate should be higher on
    // the pusher (tail in propwash), while roll rate should match (wings ahead of prop).
    const c = createInputs();
    c.throttle = 1;
    c.pitch = 1;
    for (let i = 0; i < 30; i++) {
      pusher.step(1 / 120, c);
      tractor.step(1 / 120, c);
    }
    expect(pusher.rates.pitch).toBeGreaterThan(tractor.rates.pitch * 1.15);

    pusher.reset(new Vector3(0, 500, 0), 0, 20, 1);
    tractor.reset(new Vector3(0, 500, 0), 0, 20, 1);
    const rollIn = createInputs();
    rollIn.throttle = 1;
    rollIn.roll = 1;
    for (let i = 0; i < 30; i++) {
      pusher.step(1 / 120, rollIn);
      tractor.step(1 / 120, rollIn);
    }
    expect(pusher.rates.roll).toBeCloseTo(tractor.rates.roll, 2);
  });

  it('lifts the tail earlier on the ground under pusher prop wash', () => {
    const pusher = new FlightModel(aircoDH2);
    const tractor = new FlightModel({
      ...aircoDH2,
      propeller: { ...aircoDH2.propeller!, pusher: false },
    });
    pusher.ground = flatGround;
    tractor.ground = flatGround;
    pusher.placeOnGround(0, 0, 0);
    tractor.placeOnGround(0, 0, 0);
    // Start rolling slowly at 8 m/s with full throttle and stick forward to lift the tail.
    pusher.velocity.set(0, 0, -8);
    tractor.velocity.set(0, 0, -8);
    pusher.throttle = tractor.throttle = 1;

    const c = createInputs();
    c.throttle = 1;
    c.pitch = -1;
    for (let i = 0; i < 60; i++) {
      pusher.step(1 / 120, c);
      tractor.step(1 / 120, c);
    }
    // Lower pitch angle = tail lifted higher off the grass.
    expect(pusher.pitchAngle()).toBeLessThan(tractor.pitchAngle() - 0.03);
  });

  it('unsynchronised pusher nose gun cannot be jammed by engine hits, unlike synchronised tractor guns', () => {
    const dh2 = new Combatant(aircoDH2, 'player');
    const camel = new Combatant(sopwithCamel, 'player');
    expect(dh2.guns?.spec.synchronised).toBe(false);

    // Hit engine repeatedly with rng() = 0 (always triggers the 8% synchroniser jam roll).
    for (let i = 0; i < 4; i++) {
      dh2.damage.hit('engine', 10, dh2.fm, () => 0, dh2.guns);
      camel.damage.hit('engine', 10, camel.fm, () => 0, camel.guns);
    }
    expect(dh2.guns!.jammedCount).toBe(0);
    expect(camel.guns!.jammedCount).toBeGreaterThan(0);
  });
});

describe('Two-seaters with animated gun rings, gunner damage zone, and AI tactics', () => {
  it('binds animated gun_ring, gun_pivot, hideInGunner, and hit_gunner cleanly on all new two-seaters', () => {
    for (const [spec, expectedStations, expectedFixedMuzzles] of [
      [bristolF2b, 1, 1],
      [halberstadtCLII, 1, 1],
      [rafFE2b, 2, 0],
      [sopwithStrutter, 1, 1],
      [rafRE8, 1, 1],
      [rafBE2c, 1, 0],
      [farmanMF7Longhorn, 1, 0],
      [bleriotXI, 1, 0],
      [etrichTaube, 1, 0],
      [hannoverCLIII, 1, 1],
      [rolandCII, 1, 1],
      [junkersJI, 1, 1],
      [salmson2A2, 1, 1],
      [breguet14, 1, 1],
    ] as const) {
      const { model, report } = bindAircraftModel(MODELS[spec.modelId]());
      expect(report.errors, spec.id).toEqual([]);
      expect(report.warnings, spec.id).toEqual([]);
      expect(model.gunners, spec.id).toHaveLength(expectedStations);
      expect(model.muzzles, spec.id).toHaveLength(expectedFixedMuzzles);
      expect(model.hitZones.has('gunner'), spec.id).toBe(true);
      expect(model.gunners[0].ring, spec.id).toBeDefined();
      expect(model.gunners[0].pivot, spec.id).toBeDefined();
      expect(model.hiddenInGunner.length, spec.id).toBeGreaterThan(0);
    }
  });

  it('rotates gun_ring (yaw) and gun_pivot (pitch) toward live aim and hides gunner figure in gunner view', () => {
    const { model } = bindAircraftModel(MODELS['bristol-f2b']());
    const animator = new ModelAnimator(model);

    // Gunner figure visible in chase view, hidden in gunner view.
    animator.setView('chase');
    expect(model.hiddenInGunner.every((n) => n.visible)).toBe(true);
    animator.setView('gunner');
    expect(model.hiddenInGunner.every((n) => !n.visible)).toBe(true);

    // Aim rear turret 45° right (+X, +Z) and 30° up (+Y).
    const aim = new Vector3(0.6, 0.5, 0.6).normalize();
    animator.animate(0.016, { controls: createInputs(), throttle: 0.8, gunnerAims: [aim] });
    const g = model.gunners[0];
    expect(g.ring!.rotation.y).toBeGreaterThan(0.5);
    // Rear-facing barrel tilts up (+Y) with a negative X rotation.
    expect(g.pivot!.rotation.x).toBeLessThan(-0.3);
  });

  it('gunner damage zone wounds and knocks out the gunner without destroying the aircraft', () => {
    const brisfit = new Combatant(bristolF2b, 'player');
    brisfit.fm.reset(new Vector3(0, 1000, 0), 0, 46, 0.8);
    expect(brisfit.damage.gunners).toHaveLength(1);
    expect(brisfit.damage.gunnerAlive(0)).toBe(true);

    // Wound the gunner (20 damage out of 50 HP -> 0.6 health -> wounded).
    brisfit.damage.hit('gunner', 20, brisfit.fm, () => 0.5, brisfit.guns, 0);
    expect(brisfit.damage.gunnerWound(0)).toBeGreaterThan(0);
    expect(brisfit.damage.gunnerAlive(0)).toBe(true);
    expect(brisfit.damage.destroyed).toBe(false);
    expect(brisfit.damage.statusLines(brisfit.guns)).toContain('GUNNER WOUNDED');

    // Kill the gunner (remaining 30+ damage -> 0 health -> knocked out, aircraft still flies!).
    brisfit.damage.hit('gunner', 40, brisfit.fm, () => 0.5, brisfit.guns, 0);
    expect(brisfit.damage.gunnerAlive(0)).toBe(false);
    expect(brisfit.damage.destroyed).toBe(false);
    expect(brisfit.alive).toBe(true);
    expect(brisfit.damage.statusLines(brisfit.guns)).toContain('GUNNER KILLED');

    // Knocked-out gunner cannot fire (neither AI nor player seat).
    const enemy = new Combatant(fokkerDr1, 'enemy');
    enemy.fm.reset(new Vector3(0, 1030, 200), 0, 40, 0.8);
    const bullets = new BulletSystem();
    brisfit.gunners!.update(0.3, brisfit, [enemy], bullets, () => 0.5);
    expect(bullets.bullets).toHaveLength(0);
    brisfit.gunners!.update(0.3, brisfit, [enemy], bullets, () => 0.5, 0, true, new Vector3(0, 0.2, 1));
    expect(bullets.bullets).toHaveLength(0);
  });

  it('shared unsuffixed hit_gunner on FE.2b knocks out both observer stations together', () => {
    const fe2 = new Combatant(rafFE2b, 'player');
    expect(fe2.guns).toBeNull();
    expect(fe2.gunners!.stations).toHaveLength(2);
    fe2.damage.hit('gunner', 60, fe2.fm, () => 0.5, null, -1);
    expect(fe2.damage.gunnerAlive(0)).toBe(false);
    expect(fe2.damage.gunnerAlive(1)).toBe(false);
    expect(fe2.alive).toBe(true);
  });

  it('two-seater AI holds a pursuing fighter in its rear gunner arc, and breaks hard once gunner is knocked out', () => {
    const twoSeater = new Combatant(halberstadtCLII, 'enemy');
    twoSeater.fm.reset(new Vector3(0, 1200, 0), 0, 42, 1);
    const pilot = new EnemyPilot(twoSeater, 0.7, () => 0.5);

    // Pursuing Allied scout 260 m directly astern (+Z), aiming at the two-seater (-Z).
    const pursuer = new Combatant(sopwithCamel, 'player');
    pursuer.fm.reset(new Vector3(0, 1220, 260), 0, 44, 1);

    // Step AI: should choose 'gunner' escape and keep flying away (-Z) so the pursuer stays in the rear arc!
    for (let i = 0; i < 60; i++) {
      pilot.update(1 / 60, pursuer, flatGround);
      twoSeater.fm.step(1 / 60, twoSeater.aircraft.controls);
    }
    expect(pilot.mode).toBe('evade');
    expect(pilot.escape).toBe('gunner');
    // Forward direction still broadly pointing away from the pursuer (-Z), keeping pursuer astern!
    expect(twoSeater.fm.forward().z).toBeLessThan(-0.7);

    // Once the rear gunner is knocked out, AI immediately abandons the gunner weave and breaks hard!
    twoSeater.damage.hit('gunner', 60, twoSeater.fm, () => 0.5, twoSeater.guns, 0);
    pilot.update(1 / 60, pursuer, flatGround);
    expect(pilot.escape).toBe('break');
  });

  it('FE.2b gunner-only AI engages an enemy ahead using its nose observer turret', () => {
    const fe2 = new Combatant(rafFE2b, 'enemy');
    fe2.fm.reset(new Vector3(0, 1000, 0), 0, 36, 1);
    const pilot = new EnemyPilot(fe2, 0.6, () => 0.5);

    const target = new Combatant(fokkerDr1, 'player');
    target.fm.reset(new Vector3(40, 1020, -240), Math.PI, 40, 0.8);

    const bullets = new BulletSystem();
    for (let i = 0; i < 120; i++) {
      pilot.update(1 / 60, target, flatGround);
      fe2.fm.step(1 / 60, fe2.aircraft.controls);
      fe2.gunners!.update(1 / 60, fe2, [target], bullets, () => 0.5);
    }
    expect(bullets.bullets.length).toBeGreaterThan(0);
  });
});
