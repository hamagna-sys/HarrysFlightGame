import { describe, expect, it } from 'vitest';
import { Box3, Scene, Vector3 } from 'three';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import { fokkerDr1 } from '../src/aircraft/specs/fokkerDr1';
import { p40Warhawk } from '../src/aircraft/specs/p40Warhawk';
import { bf109E } from '../src/aircraft/specs/bf109E';
import { spitfireMkIa } from '../src/aircraft/specs/spitfireMkIa';
import { a6m2Zero } from '../src/aircraft/specs/a6m2Zero';
import type { AircraftSpec } from '../src/aircraft/types';
import { Instructor } from '../src/flight/Instructor';
import type { GroundProvider } from '../src/flight/FlightModel';
import { Battle } from '../src/combat/Battle';
import { BulletSystem } from '../src/combat/Bullets';
import { Combatant } from '../src/combat/Combatant';
import { EnemyPilot, matchup } from '../src/combat/EnemyPilot';
import { segmentHit } from '../src/combat/HitBoxes';
import { leadDirection } from '../src/combat/aiming';

const DT = 1 / 120;
const FLAT: GroundProvider = { heightAt: () => 5, isWater: () => false };

/** Deterministic random numbers. */
function rng(seed = 1) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function plane(team: 'player' | 'enemy', x: number, y: number, z: number, heading: number) {
  const c = new Combatant(sopwithCamel, team);
  c.fm.ground = FLAT;
  c.fm.reset(new Vector3(x, y, z), heading, 45, 0.8);
  return c;
}

describe('hit boxes', () => {
  it('finds the first box a segment enters', () => {
    const boxes = [
      { zone: 'engine' as const, box: new Box3(new Vector3(-1, -1, -3), new Vector3(1, 1, -1)) },
      { zone: 'tail' as const, box: new Box3(new Vector3(-1, -1, 1), new Vector3(1, 1, 3)) },
    ];
    const hit = segmentHit(boxes, new Vector3(0, 0, -10), new Vector3(0, 0, 10));
    expect(hit?.zone).toBe('engine');
    expect(hit!.t).toBeCloseTo(7 / 20);
    expect(segmentHit(boxes, new Vector3(5, 0, -10), new Vector3(5, 0, 10))).toBeNull();
  });

  it('a shot between a biplane\u2019s wings misses, one through either wing hits', () => {
    const c = plane('player', 0, 500, 0, 0);
    const wings = c.hitBoxes.filter((b) => b.zone === 'wing_L');
    expect(wings).toHaveLength(2);
    const [lower, upper] = wings.map((b) => b.box).sort((a, b) => a.min.y - b.min.y);
    expect(upper.min.y - lower.max.y).toBeGreaterThan(0.5);
    const x = (lower.min.x + lower.max.x) / 2;
    const through = (y: number) => segmentHit(c.hitBoxes, new Vector3(x, y, 10), new Vector3(x, y, -10));
    expect(through((lower.max.y + upper.min.y) / 2)).toBeNull();
    expect(through((lower.min.y + lower.max.y) / 2)?.zone).toBe('wing_L');
    expect(through((upper.min.y + upper.max.y) / 2)?.zone).toBe('wing_L');
  });

  it('the Camel has every damage zone and two guns', () => {
    const c = plane('player', 0, 500, 0, 0);
    expect([...new Set(c.hitBoxes.map((b) => b.zone))].sort()).toEqual(['engine', 'fuel', 'fuselage', 'pilot', 'tail', 'wing_L', 'wing_R']);
    expect(c.guns?.muzzles).toHaveLength(2);
    expect(c.radius).toBeGreaterThan(4);
    expect(c.radius).toBeLessThan(6);
  });
});

describe('guns', () => {
  it('fire at the Vickers rate and stop when the ammunition runs out', () => {
    const c = plane('player', 0, 500, 0, 0);
    const bullets = new BulletSystem();
    for (let i = 0; i < 120; i++) c.guns!.update(DT, true, c, bullets, rng());
    expect(c.guns!.maxAmmo - c.guns!.ammo).toBeGreaterThan(15); // 2 x 500 rpm = 16.7/s
    expect(c.guns!.maxAmmo - c.guns!.ammo).toBeLessThan(18.5);
    for (let i = 0; i < 120 * 70; i++) c.guns!.update(DT, true, c, bullets, rng());
    expect(c.guns!.ammo).toBe(0);
  });

  it('a chasing Camel shoots down one flying straight ahead', () => {
    const shooter = plane('player', 0, 500, 150, 0);
    const target = plane('enemy', 0, 505, 0, 0);
    const bullets = new BulletSystem();
    const ins = new Instructor();
    const aim = new Vector3();
    const r = rng(3);
    let t = 0;
    for (; t < 20 && !target.damage.destroyed; t += DT) {
      leadDirection(shooter.fm.position, shooter.fm.velocity, target.fm.position, target.fm.velocity, 745, aim);
      ins.update(shooter.fm, aim, shooter.aircraft.controls, DT);
      shooter.fm.step(DT, shooter.aircraft.controls);
      target.fm.step(DT, target.aircraft.controls);
      shooter.guns!.update(DT, shooter.fm.forward(new Vector3()).angleTo(aim) < 0.02, shooter, bullets, r);
      target.damage.update(DT, target.fm);
      for (const h of bullets.step(DT, [shooter, target], FLAT)) h.target.damage.hit(h.zone, h.damage, h.target.fm, r);
    }
    expect(target.damage.destroyed).toBe(true);
    expect(t).toBeLessThan(10);
  });

  it('rounds drop and hit the ground', () => {
    const c = plane('player', 0, 50, 0, 0);
    const bullets = new BulletSystem();
    bullets.spawn(new Vector3(0, 50, 0), new Vector3(0, -100, -700), c, 10);
    let dust = 0;
    for (let i = 0; i < 120; i++) bullets.step(DT, [c], FLAT, () => dust++);
    expect(dust).toBe(1);
    expect(bullets.bullets).toHaveLength(0);
  });
});

describe('damage', () => {
  it('shooting off a wing breaks the structure', () => {
    const c = plane('enemy', 0, 500, 0, 0);
    for (let i = 0; i < 9; i++) c.damage.hit('wing_L', 10, c.fm, () => 0.9);
    expect(c.damage.destroyed).toBe(true);
    expect(c.fm.structuralFailure).toBe(true);
  });

  it('a damaged engine loses power and a dead one stops', () => {
    const c = plane('enemy', 0, 500, 0, 0);
    c.damage.hit('engine', 30, c.fm, () => 0.9);
    expect(c.fm.powerFactor).toBeLessThan(0.8);
    expect(c.damage.destroyed).toBe(false);
    c.damage.hit('engine', 40, c.fm, () => 0.9);
    expect(c.fm.powerFactor).toBe(0);
    c.repair();
    expect(c.fm.powerFactor).toBe(1);
  });
});

describe('enemy pilot', () => {
  /** Enemy AI against a target the test flies; returns what happened. */
  function duel(seconds: number, targetPath: (t: number, fm: Combatant['fm']) => Vector3, startDist = 1200) {
    const player = plane('player', 0, 305, 0, 0);
    const enemy = plane('enemy', 200, 360, -startDist, Math.PI);
    const pilot = new EnemyPilot(enemy, 0.5, rng(7));
    const ins = new Instructor();
    const bullets = new BulletSystem();
    const r = rng(11);
    let minAgl = Infinity;
    let firedAt = -1;
    let t = 0;
    for (; t < seconds; t += DT) {
      ins.update(player.fm, targetPath(t, player.fm), player.aircraft.controls, DT);
      player.aircraft.controls.throttle = 1;
      pilot.update(DT, player, FLAT);
      enemy.applyDamageToControls();
      player.fm.step(DT, player.aircraft.controls);
      enemy.fm.step(DT, enemy.aircraft.controls);
      if (enemy.firing && firedAt < 0) firedAt = t;
      enemy.guns!.update(DT, enemy.firing, enemy, bullets, r);
      player.damage.update(DT, player.fm);
      for (const h of bullets.step(DT, [player, enemy], FLAT)) h.target.damage.hit(h.zone, h.damage, h.target.fm, r);
      minAgl = Math.min(minAgl, enemy.fm.position.y - 5);
      if (player.damage.destroyed || enemy.fm.crashReason) break;
    }
    return { player, enemy, minAgl, firedAt, t };
  }

  it('hunts down and shoots down a target flying straight', () => {
    const r = duel(90, () => new Vector3(0, 0.05, -1).normalize());
    expect(r.enemy.fm.crashReason).toBeNull();
    expect(r.firedAt).toBeGreaterThan(0);
    expect(r.player.damage.destroyed).toBe(true);
  });

  it('throttles back near its dive limit instead of breaking up chasing a diving target', () => {
    // A Dr.I (low dive limit) chasing a Camel diving away steeply below it.
    const enemy = new Combatant(fokkerDr1, 'enemy');
    enemy.fm.ground = FLAT;
    enemy.fm.reset(new Vector3(0, 2200, 0), 0, 45, 1);
    const target = plane('player', 0, 1900, -250, 0);
    const pilot = new EnemyPilot(enemy, 0.8, rng(5));
    const ins = new Instructor();
    const down = new Vector3(0, -Math.sin(0.9), -Math.cos(0.9));
    let worst = 0;
    for (let t = 0; t < 25 && !enemy.fm.crashReason; t += DT) {
      ins.update(target.fm, target.fm.position.y > 400 ? down : new Vector3(0, 0.2, -1).normalize(), target.aircraft.controls, DT);
      target.aircraft.controls.throttle = 1;
      pilot.update(DT, target, FLAT);
      target.fm.step(DT, target.aircraft.controls);
      enemy.fm.step(DT, enemy.aircraft.controls);
      worst = Math.max(worst, enemy.fm.overspeedRatio);
    }
    expect(enemy.fm.structuralFailure).toBe(false);
    expect(enemy.fm.crashReason).toBeNull();
    expect(worst).toBeLessThan(1);
  });

  it('keeps fighting a weaving target without flying into the ground', () => {
    const r = duel(90, (t) => {
      const h = Math.sin(t * 0.25) * 2.5;
      return new Vector3(Math.sin(h), -0.05, -Math.cos(h)).normalize();
    });
    expect(r.enemy.fm.crashReason).toBeNull();
    expect(r.minAgl).toBeGreaterThan(40);
    expect(r.firedAt).toBeGreaterThan(0);
  });
});

describe('enemy tactics', () => {
  function fighter(spec: AircraftSpec, team: 'player' | 'enemy', pos: Vector3, heading: number) {
    const c = new Combatant(spec, team);
    c.fm.ground = FLAT;
    c.fm.reset(pos, heading, spec.cruiseSpeed, 0.9);
    return c;
  }

  it('sizes up the matchup: a 109 fights a Spitfire with energy, not the other way round', () => {
    expect(matchup(bf109E, spitfireMkIa).energyFighter).toBe(true);
    expect(matchup(spitfireMkIa, bf109E).energyFighter).toBe(false);
    expect(matchup(spitfireMkIa, bf109E).turnsWell).toBe(true);
    // Two of a kind just turn-fight.
    expect(matchup(sopwithCamel, sopwithCamel).energyFighter).toBe(false);
    expect(matchup(p40Warhawk, a6m2Zero).divesBetter).toBe(true);
    // WW2 fighters have the power to fight in the vertical; WW1 ones don't.
    expect(matchup(bf109E, spitfireMkIa).verticalPower).toBe(true);
    expect(matchup(sopwithCamel, sopwithCamel).verticalPower).toBe(false);
  });

  it('an energy fighter climbs into the merge; a turner meets it level', () => {
    const climbIn = (spec: AircraftSpec, vs: AircraftSpec) => {
      const me = fighter(spec, 'enemy', new Vector3(0, 1200, 1500), 0);
      const them = fighter(vs, 'player', new Vector3(0, 1200, -1500), Math.PI);
      const pilot = new EnemyPilot(me, 0.6, rng(2));
      for (let t = 0; t < 4; t += DT) {
        pilot.update(DT, them, FLAT);
        me.fm.step(DT, me.aircraft.controls);
        them.fm.step(DT, them.aircraft.controls);
      }
      return { gained: me.fm.position.y - 1200, pilot };
    };
    const energy = climbIn(bf109E, spitfireMkIa);
    const turner = climbIn(spitfireMkIa, bf109E);
    expect(energy.pilot.energyPhase).toBe('gain');
    expect(energy.gained).toBeGreaterThan(30);
    expect(energy.gained).toBeGreaterThan(turner.gained + 20);
  });

  it('a 109 pulls up through its turn after a Spitfire; a Spitfire turns flat after a 109', () => {
    const climbInTurn = (spec: AircraftSpec, vs: AircraftSpec) => {
      const me = fighter(spec, 'enemy', new Vector3(0, 1500, 0), 0);
      // The target crosses 400 m away, well off to the right.
      const them = fighter(vs, 'player', new Vector3(400, 1500, -200), -Math.PI / 2);
      const pilot = new EnemyPilot(me, 0.6, rng(3));
      pilot.energyPhase = 'engage';
      for (let t = 0; t < 3; t += DT) {
        pilot.update(DT, them, FLAT);
        me.fm.step(DT, me.aircraft.controls);
        them.fm.step(DT, them.aircraft.controls);
      }
      return me.fm.position.y - 1500;
    };
    const vertical = climbInTurn(bf109E, spitfireMkIa);
    const flat = climbInTurn(spitfireMkIa, bf109E);
    expect(vertical).toBeGreaterThan(flat + 20);
  });

  it('breaks away from a better turner behind it instead of turning to face it', () => {
    // The other plane is 600 m behind and off to one side, flying the same way.
    const after = (spec: AircraftSpec, vs: AircraftSpec, seconds: number) => {
      const me = fighter(spec, 'enemy', new Vector3(0, 3000, 0), 0);
      const them = fighter(vs, 'player', new Vector3(250, 3000, 550), 0);
      const pilot = new EnemyPilot(me, 0.6, rng(5));
      pilot.energyPhase = 'engage';
      for (let t = 0; t < seconds; t += DT) {
        pilot.update(DT, them, FLAT);
        me.fm.step(DT, me.aircraft.controls);
        them.fm.step(DT, them.aircraft.controls);
      }
      return { pilot, turned: Math.abs(me.fm.heading()), sank: 3000 - me.fm.position.y };
    };
    // A P-40 can outrun a Zero: it runs straight and slightly downhill.
    const p40 = after(p40Warhawk, a6m2Zero, 6);
    expect(p40.pilot.energyPhase).toBe('extend');
    expect(p40.turned).toBeLessThan(0.6);
    expect(p40.sank).toBeGreaterThan(40);
    // A Zero turns better, so it turns round to fight.
    const zero = after(a6m2Zero, p40Warhawk, 6);
    expect(zero.pilot.energyPhase).not.toBe('extend');
    expect(zero.turned).toBeGreaterThan(1.2);
    // The matchup says who can: the P-40 outruns the Zero, never the other way round.
    expect(matchup(p40Warhawk, a6m2Zero).outruns).toBe(true);
    expect(matchup(a6m2Zero, p40Warhawk).outruns).toBe(false);
    expect(matchup(p40Warhawk, a6m2Zero).turnRoom).toBeGreaterThan(1200);
  });

  it('dives away from a fighter it out-dives, and breaks from one it does not', () => {
    const escapeFrom = (spec: AircraftSpec, vs: AircraftSpec) => {
      const me = fighter(spec, 'enemy', new Vector3(0, 2000, 0), 0);
      // The attacker sits 300 m dead astern, pointing at it.
      const them = fighter(vs, 'player', new Vector3(0, 2000, 300), 0);
      const pilot = new EnemyPilot(me, 0.6, rng(4));
      pilot.update(DT, them, FLAT);
      return pilot;
    };
    const p40 = escapeFrom(p40Warhawk, a6m2Zero);
    expect(p40.mode).toBe('evade');
    expect(p40.escape).toBe('dive');
    const camel = escapeFrom(sopwithCamel, sopwithCamel);
    expect(camel.mode).toBe('evade');
    expect(camel.escape).toBe('break');
  });

  it('the P-40 dives away from a Zero on its tail without breaking up', () => {
    const me = fighter(p40Warhawk, 'enemy', new Vector3(0, 2500, 0), 0);
    const them = fighter(a6m2Zero, 'player', new Vector3(0, 2500, 250), 0);
    const pilot = new EnemyPilot(me, 0.6, rng(6));
    const chaser = new EnemyPilot(them, 0.6, rng(7));
    for (let t = 0; t < 10; t += DT) {
      pilot.update(DT, them, FLAT);
      chaser.update(DT, me, FLAT);
      them.firing = false; // just the chase
      me.fm.step(DT, me.aircraft.controls);
      them.fm.step(DT, them.aircraft.controls);
    }
    expect(me.fm.structuralFailure).toBe(false);
    // It went down, fast, and the airframe held together.
    expect(me.fm.position.y).toBeLessThan(2500 - 150);
    expect(me.fm.overspeedRatio).toBeLessThan(1);
  });
});

describe('damage arithmetic', () => {
  it('seven hits on a 70 hp tail take it off', () => {
    const c = new Combatant(sopwithCamel, 'enemy');
    for (let i = 0; i < 7; i++) c.damage.hit('tail', 10, c.fm, () => 0.9);
    expect(c.damage.destroyed).toBe(true);
  });
});

describe('toughness', () => {
  it('a rugged airframe takes proportionally less damage per hit', () => {
    const normal = new Combatant(sopwithCamel, 'enemy');
    const rugged = new Combatant(p40Warhawk, 'enemy');
    normal.damage.hit('tail', 10, normal.fm, () => 0.9);
    rugged.damage.hit('tail', 10, rugged.fm, () => 0.9);
    const lostNormal = 1 - normal.damage.zone('tail');
    const lostRugged = 1 - rugged.damage.zone('tail');
    expect(lostRugged).toBeCloseTo(lostNormal / p40Warhawk.toughness!, 5);
  });
});

describe('enemy liveries', () => {
  function materialHexes(c: Combatant): Set<number> {
    const out = new Set<number>();
    c.aircraft.model.root.traverse((o) => {
      const m = (o as { material?: { color?: { getHex(): number } } | { color?: { getHex(): number } }[] }).material;
      for (const mat of Array.isArray(m) ? m : m ? [m] : []) if (mat.color) out.add(mat.color.getHex());
    });
    return out;
  }

  it('keeps default historical paint for different aircraft, and swaps only on mirror matches (preserving emblems)', () => {
    const player = new Combatant(sopwithCamel, 'player');
    const diffBattle = new Battle(new Scene(), FLAT, player, fokkerDr1, 1);
    const dr1 = diffBattle.spawnEnemy(0);
    const dr1Colors = materialHexes(dr1);
    expect(dr1Colors.has(0x5e6236)).toBe(true); // keeps default olive Dr.I paint
    expect(dr1Colors.has(0x9e1b17)).toBe(false); // not swapped to all-red enemy livery

    const mirrorBattle = new Battle(new Scene(), FLAT, player, sopwithCamel, 1);
    const mirrorCamel = mirrorBattle.spawnEnemy(0);
    const camelColors = materialHexes(mirrorCamel);
    expect(camelColors.has(0x6e1d18)).toBe(true); // mirror match gets dark red alternate paint
    expect(camelColors.has(0x1f3784)).toBe(true); // RFC roundel blue preserved
    expect(camelColors.has(0xb3242a)).toBe(true); // RFC roundel red preserved
  });
});
