import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { DEFAULT_AIRCRAFT } from '../src/aircraft/specs';
import { Combatant } from '../src/combat/Combatant';
import { Effects } from '../src/combat/Effects';
import { GroundTargetSystem } from '../src/combat/GroundTargets';
import { findMap } from '../src/world/maps';
import { BATTLE_SIZES, chooseBattleSize, chooseEnemyCount, chooseLives, chooseMode, chooseStart, formatTime, MODES } from '../src/world/modes';

const flatGround = { heightAt: () => 50, isWater: () => false };

describe('game modes', () => {
  it('selects independent modes, start positions, sortie lives, and enemy counts cleanly', () => {
    const island = findMap('island')!;
    const flat = findMap('flat')!;
    const somme = findMap('somme-1916')!;

    expect(MODES.map((m) => m.id)).toEqual(['free-flight', 'dogfight', 'balloon-busting', 'raid-escort', 'intercept-defend', 'frontline']);
    expect(chooseMode(new URLSearchParams('mode=balloon-busting'), island).id).toBe('balloon-busting');
    expect(chooseMode(new URLSearchParams('mode=raid-escort'), somme).id).toBe('raid-escort');
    expect(chooseMode(new URLSearchParams('mode=intercept-defend'), somme).id).toBe('intercept-defend');
    expect(chooseMode(new URLSearchParams('mode=frontline'), somme).id).toBe('frontline');
    expect(chooseMode(new URLSearchParams('mode=base-assault'), somme).id).toBe('raid-escort'); // legacy redirect
    expect(BATTLE_SIZES.map((s) => s.perSide)).toEqual([8, 12, 20]);
    expect(chooseBattleSize(new URLSearchParams('size=small')).perSide).toBe(8);
    expect(chooseBattleSize(new URLSearchParams('size=medium')).perSide).toBe(12);
    expect(chooseBattleSize(new URLSearchParams('size=large')).perSide).toBe(20);
    expect(chooseStart(new URLSearchParams('start=runway'), MODES[1], flat)).toBe('air'); // Flat has no runway
    expect(chooseStart(new URLSearchParams('start=runway'), MODES[2], somme)).toBe('runway');
    expect(chooseLives(new URLSearchParams('lives=single'), MODES[3])).toBe('single');
    expect(chooseLives(new URLSearchParams('lives=respawn'), MODES[4])).toBe('respawn');
    expect(chooseLives(new URLSearchParams('lives=single'), MODES[5])).toBe('single');
    expect(chooseLives(new URLSearchParams('lives=single'), MODES[1])).toBe('respawn'); // non-mission modes ignore lives
    expect(chooseEnemyCount(new URLSearchParams('enemies=3'), MODES[1])).toBe(3);
    expect(chooseEnemyCount(new URLSearchParams('enemies=3'), MODES[0])).toBe(0);
    expect(chooseEnemyCount(new URLSearchParams(), MODES[2])).toBe(2);
    expect(formatTime(125.4)).toBe('2:05');
  });

  it('spawns destructible observation balloons and AA gun pits that can be destroyed', () => {
    const gt = new GroundTargetSystem(flatGround);
    const effects = new Effects();
    gt.spawnBalloonSites([
      { x: 0, z: 0, agl: 300, name: 'Test Balloon' },
    ]);
    expect(gt.balloonsTotal).toBe(1);
    expect(gt.aaTotal).toBe(2);

    // Shoot the balloon until it explodes in flames.
    const b = gt.balloons[0];
    const prev = b.position.clone().add(new Vector3(-30, 0, 0));
    const curr = b.position.clone().add(new Vector3(30, 0, 0));
    let destroyed = false;
    for (let i = 0; i < 10 && !destroyed; i++) {
      const hit = gt.testBullet(prev, curr, 25, effects);
      expect(hit?.kind).toBe('balloon');
      if (hit?.destroyed) destroyed = true;
    }
    expect(destroyed).toBe(true);
    expect(gt.balloonsDestroyed).toBe(1);
    expect(gt.livingBalloons).toHaveLength(0);

    // Strafe an AA gun pit until it is silenced.
    const aa = gt.aaGuns[0];
    const aaPrev = aa.position.clone().add(new Vector3(-15, 0, 0));
    const aaCurr = aa.position.clone().add(new Vector3(15, 0, 0));
    let aaDestroyed = false;
    for (let i = 0; i < 6 && !aaDestroyed; i++) {
      const hit = gt.testBullet(aaPrev, aaCurr, 15, effects);
      expect(hit?.kind).toBe('aa');
      if (hit?.destroyed) aaDestroyed = true;
    }
    expect(aaDestroyed).toBe(true);
    expect(gt.aaDestroyed).toBe(1);
    expect(gt.livingAAGuns).toHaveLength(1);
  });

  it('living AA guns track and fire flak bursts at an approaching player, and stop once destroyed', () => {
    const gt = new GroundTargetSystem(flatGround);
    const effects = new Effects();
    gt.spawnBalloonSites([{ x: 0, z: 0, agl: 300 }]);
    const player = new Combatant(DEFAULT_AIRCRAFT, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(200, 350, 200), 0, 45, 0.8);

    // Force an AA gun to fire on the next step.
    const aa = gt.aaGuns[0];
    aa.cooldown = 0.05;
    const beforePuffs = effects.mesh.count;
    gt.step(0.1, player, effects);
    effects.update(0.01);
    expect(effects.mesh.count).toBeGreaterThan(beforePuffs);

    // Destroy all AA guns and confirm cooldown no longer triggers flak.
    for (const g of gt.aaGuns) {
      g.destroyed = true;
      g.smokeTimer = 0;
    }
    const prevCooldown = aa.cooldown;
    gt.step(0.5, player, effects);
    expect(aa.cooldown).toBe(prevCooldown);
  });

  it('assigns valid Combat Tiers and Niche Grades to all built-in aircraft and sorts by Tier cleanly', async () => {
    const { allAircraft } = await import('../src/aircraft/specs');
    const { groupAircraft, matchupSummary, nicheGradeOf, tierOf } = await import('../src/ui/planePicker');
    const planes = allAircraft();
    for (const p of planes) {
      expect([1, 2, 3, 4]).toContain(tierOf(p));
      expect(['S', 'A', 'B', 'C']).toContain(nicheGradeOf(p));
      expect(p.niche?.length).toBeGreaterThan(2);
    }
    const grouped = groupAircraft(planes, 'tier');
    expect(grouped.map((g) => g.heading)).toEqual(['Tier I', 'Tier II', 'Tier III', 'Tier IV']);

    const e3 = planes.find((p) => p.id === 'fokker-eiii')!;
    const camel = planes.find((p) => p.id === 'sopwith-camel')!;
    const spad = planes.find((p) => p.id === 'spad-xiii')!;
    const d7 = planes.find((p) => p.id === 'fokker-dvii')!;
    const spitfire = planes.find((p) => p.id === 'spitfire-mk1a')!;
    const bf109 = planes.find((p) => p.id === 'bf109-e')!;
    expect(matchupSummary(camel, spad).tone).toBe('fair');
    expect(matchupSummary(e3, d7).tone).toBe('hard');
    expect(matchupSummary(d7, e3).tone).toBe('easy');
    expect(matchupSummary(spitfire, camel).tone).toBe('easy');
    expect(matchupSummary(camel, spitfire).tone).toBe('hard');
    expect(matchupSummary(spitfire, bf109).tone).toBe('fair');

    const byEra = groupAircraft(planes, 'era');
    expect(byEra.map((g) => g.heading)).toContain('WW1');
    expect(byEra.map((g) => g.heading)).toContain('WW2');
  });

  it('filters aircraft by era and formats compass headings and target distances cleanly', async () => {
    const { allAircraft } = await import('../src/aircraft/specs');
    const { filterAircraftByEra, eraOf } = await import('../src/ui/planePicker');
    const { formatDistance, formatHeading } = await import('../src/ui/HUD');
    const planes = allAircraft();

    expect(filterAircraftByEra(planes, 'all')).toHaveLength(planes.length);
    const ww2 = filterAircraftByEra(planes, 'WW2');
    expect(ww2.length).toBeGreaterThanOrEqual(4);
    expect(ww2.every((p) => eraOf(p) === 'WW2')).toBe(true);
    const ww1 = filterAircraftByEra(planes, 'WW1');
    expect(ww1.length).toBeGreaterThanOrEqual(10);
    expect(ww1.every((p) => eraOf(p) === 'WW1')).toBe(true);

    expect(formatHeading(0)).toBe('000');
    expect(formatHeading(90)).toBe('090');
    expect(formatHeading(359.6)).toBe('000');
    expect(formatHeading(-10)).toBe('350');
    expect(formatHeading(360)).toBe('000');

    expect(formatDistance(420, 'metric')).toBe('420 m');
    expect(formatDistance(3485, 'metric')).toBe('3.5 km');
    expect(formatDistance(300, 'imperial')).toBe('984 ft');
    expect(formatDistance(1609.344, 'imperial')).toBe('1.0 mi');
  });
});
