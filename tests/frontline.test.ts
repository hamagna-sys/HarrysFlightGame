import { Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { aircoDH5 } from '../src/aircraft/specs/aircoDH5';
import { breguet14 } from '../src/aircraft/specs/breguet14';
import { bristolF2b } from '../src/aircraft/specs/bristolF2b';
import { fokkerDVII } from '../src/aircraft/specs/fokkerDVII';
import { handleyPageO400 } from '../src/aircraft/specs/handleyPageO400';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import { sopwithSalamander } from '../src/aircraft/specs/sopwithSalamander';
import { sopwithStrutter } from '../src/aircraft/specs/sopwithStrutter';
import { resolveLoadout } from '../src/aircraft/loadouts';
import { AttackerPilot } from '../src/combat/AttackerPilot';
import { Battle, FRONTLINE_TICKET_VALUES } from '../src/combat/Battle';
import { BombSystem } from '../src/combat/Bombs';
import { Combatant } from '../src/combat/Combatant';
import { Effects } from '../src/combat/Effects';
import { blastFalloff, type FrontlineLayout, GroundTargetSystem } from '../src/combat/GroundTargets';
import { findBattleSize } from '../src/world/modes';
import { MAPS } from '../src/world/maps';
import { World } from '../src/world/World';

const flatGround = { heightAt: () => 50, isWater: () => false };

function makeFrontlineMission(sizeId: 'small' | 'medium' | 'large') {
  const size = findBattleSize(sizeId)!;
  const frontline: FrontlineLayout = {
    friendlyBase: { x: -3000, z: 0, name: 'Allied Base' },
    enemyBase: { x: 3000, z: 0, name: 'German Base' },
    balloons: [
      { x: -1600, z: -700, agl: 380, name: 'Allied North Balloon', team: 'player' as const },
      { x: -1600, z: 700, agl: 380, name: 'Allied South Balloon', team: 'player' as const },
      { x: 1600, z: -700, agl: 380, name: 'German North Balloon', team: 'enemy' as const },
      { x: 1600, z: 700, agl: 380, name: 'German South Balloon', team: 'enemy' as const },
    ],
    artillery: [
      { x: -1000, z: -500, team: 'player' as const, name: 'Allied Gun 1', targetX: 600, targetZ: -500 },
      { x: -1000, z: 0, team: 'player' as const, name: 'Allied Gun 2', targetX: 600, targetZ: 0 },
      { x: -1000, z: 500, team: 'player' as const, name: 'Allied Gun 3', targetX: 600, targetZ: 500 },
      { x: 1000, z: -500, team: 'enemy' as const, name: 'German Gun 1', targetX: -600, targetZ: -500 },
      { x: 1000, z: 0, team: 'enemy' as const, name: 'German Gun 2', targetX: -600, targetZ: 0 },
      { x: 1000, z: 500, team: 'enemy' as const, name: 'German Gun 3', targetX: -600, targetZ: 500 },
    ],
    depots: [
      { x: -1900, z: -300, team: 'player' as const, name: 'Allied Depot N' },
      { x: -1900, z: 300, team: 'player' as const, name: 'Allied Depot S' },
      { x: 1900, z: -300, team: 'enemy' as const, name: 'German Depot N' },
      { x: 1900, z: 300, team: 'enemy' as const, name: 'German Depot S' },
    ],
    aaPits: [
      { x: -1200, z: -200, team: 'player' as const },
      { x: 1200, z: 200, team: 'enemy' as const },
    ],
    lanes: [
      {
        id: 'center-assault',
        name: 'Center Assault',
        kind: 'assault' as const,
        waypoints: [
          [-2600, 0],
          [0, 0],
          [2600, 0],
        ] as [number, number][],
      },
      {
        id: 'south-convoy',
        name: 'South Convoy',
        kind: 'convoy' as const,
        waypoints: [
          [-2600, 500],
          [0, 500],
          [2600, 500],
        ] as [number, number][],
      },
    ],
  };
  return {
    kind: 'frontline' as const,
    friendly: frontline.friendlyBase,
    enemy: frontline.enemyBase,
    frontline,
    battleSize: size,
  };
}

describe('Frontline (WW1) mode', () => {
  it('spawns exact 8v8 / 12v12 / 20v20 WW1 squadrons with player slot replacement and flanking bomber corridors', () => {
    for (const [sizeId, perSide] of [
      ['small', 8],
      ['medium', 12],
      ['large', 20],
    ] as const) {
      const scene = new Scene();
      const player = new Combatant(sopwithCamel, 'player');
      player.fm.ground = flatGround;
      player.fm.reset(new Vector3(-2550, 590, 0), Math.PI / 2, 45, 0.8);
      const battle = new Battle(scene, flatGround, player, fokkerDVII, 0, {}, [], makeFrontlineMission(sizeId));
      battle.reset();

      expect(battle.allies).toHaveLength(perSide - 1); // player fills 1 slot
      expect(battle.enemies).toHaveLength(perSide);
      expect(battle.maxTickets).toBe(findBattleSize(sizeId)!.tickets);
      expect(battle.alliedTickets).toBe(battle.maxTickets);
      expect(battle.enemyTickets).toBe(battle.maxTickets);

      // Strictly WW1 aircraft only.
      for (const u of [...battle.allies, ...battle.enemies]) {
        expect(u.combatant.spec.era ?? 'WW1').toBe('WW1');
      }

      // Opposing heavy bombers use flanking corridors + vertical separation.
      const alliedBomber = battle.allies.find((u) => u.role === 'bomber')!.bomberPilot!;
      const enemyBomber = battle.enemies.find((u) => u.role === 'bomber')!.bomberPilot!;
      expect(Math.abs(alliedBomber.ingressPoint.z - enemyBomber.ingressPoint.z)).toBeGreaterThan(1000);
      expect(Math.abs(alliedBomber.cruiseAgl - enemyBomber.cruiseAgl)).toBeGreaterThanOrEqual(80);
    }

    // Attack/Recon two-seater player replaces an attacker slot; bomber player replaces a bomber slot.
    const s2 = new Scene();
    const pAtt = new Combatant(breguet14, 'player');
    pAtt.fm.ground = flatGround;
    pAtt.fm.reset(new Vector3(-2550, 320, 0), Math.PI / 2, 42, 0.8);
    const bAtt = new Battle(s2, flatGround, pAtt, fokkerDVII, 0, {}, [], makeFrontlineMission('small'));
    bAtt.reset();
    expect(bAtt.allies.filter((u) => u.role === 'attacker')).toHaveLength(1);
    expect(bAtt.allies.filter((u) => u.role === 'fighter')).toHaveLength(4);
    expect(bAtt.allies.filter((u) => u.role === 'bomber')).toHaveLength(2);

    const s3 = new Scene();
    const pBom = new Combatant(handleyPageO400, 'player');
    pBom.fm.ground = flatGround;
    pBom.fm.reset(new Vector3(-2550, 510, 0), Math.PI / 2, 36, 0.8);
    const bBom = new Battle(s3, flatGround, pBom, fokkerDVII, 0, {}, [], makeFrontlineMission('small'));
    bBom.reset();
    expect(bBom.allies.filter((u) => u.role === 'bomber')).toHaveLength(1);
  });

  it('spawns tanks, armored cars, infantry columns, supply trucks, depots, artillery, and team balloons on all maps', () => {
    for (const map of MAPS) {
      const scene = new Scene();
      const world = new World(scene, map, { includeGermanBalloons: false });
      const layout = world.frontlineLayout();
      const gt = new GroundTargetSystem(world);
      gt.spawnFrontline(layout);

      if (map.terrain === 'western-front') {
        expect(gt.basesFor('player')).toHaveLength(3);
        expect(gt.basesFor('enemy')).toHaveLength(3);
        expect(gt.balloons.filter((b) => b.team === 'player')).toHaveLength(4);
        expect(gt.balloons.filter((b) => b.team === 'enemy')).toHaveLength(4);
        expect(gt.artillery.filter((a) => a.team === 'player')).toHaveLength(6);
        expect(gt.artillery.filter((a) => a.team === 'enemy')).toHaveLength(6);
        expect(gt.depots.filter((d) => d.team === 'player')).toHaveLength(4);
        expect(gt.depots.filter((d) => d.team === 'enemy')).toHaveLength(4);
        expect(layout.lanes).toHaveLength(6);
      } else {
        expect(gt.basesFor('player').length).toBeGreaterThanOrEqual(1);
        expect(gt.basesFor('enemy').length).toBeGreaterThanOrEqual(1);
        expect(gt.balloons.filter((b) => b.team === 'player')).toHaveLength(2);
        expect(gt.balloons.filter((b) => b.team === 'enemy')).toHaveLength(2);
        expect(gt.artillery.filter((a) => a.team === 'player')).toHaveLength(3);
        expect(gt.artillery.filter((a) => a.team === 'enemy')).toHaveLength(3);
        expect(gt.depots.filter((d) => d.team === 'player')).toHaveLength(2);
        expect(gt.depots.filter((d) => d.team === 'enemy')).toHaveLength(2);
      }
      expect(gt.units.some((u) => u.kind === 'tank')).toBe(true);
      expect(gt.units.some((u) => u.kind === 'armored-car')).toBe(true);
      expect(gt.units.some((u) => u.kind === 'infantry')).toBe(true);
      expect(gt.units.some((u) => u.kind === 'truck')).toBe(true);
    }
  });

  it('makes balloons team-aware, advances & skirmishes ground columns, and bleeds tickets cleanly', () => {
    const gt = new GroundTargetSystem(flatGround);
    const effects = new Effects();
    const mission = makeFrontlineMission('small');
    gt.spawnFrontline(mission.frontline);

    // Friendly rounds ignore friendly balloons and hit enemy balloons.
    const allyBalloon = gt.balloons.find((b) => b.team === 'player')!;
    const enemyBalloon = gt.balloons.find((b) => b.team === 'enemy')!;
    expect(
      gt.testBullet(
        allyBalloon.position.clone().add(new Vector3(-30, 0, 0)),
        allyBalloon.position.clone().add(new Vector3(30, 0, 0)),
        200,
        effects,
        'player',
      ),
    ).toBeNull();
    const hit = gt.testBullet(
      enemyBalloon.position.clone().add(new Vector3(-30, 0, 0)),
      enemyBalloon.position.clone().add(new Vector3(30, 0, 0)),
      200,
      effects,
      'player',
    );
    expect(hit?.kind).toBe('balloon');
    expect(hit?.team).toBe('enemy');
    expect(hit?.destroyed).toBe(true);

    // Assault columns spawn directly in the opposing trenches near No Man's Land, while supply convoys start near HQ.
    const allyTank = gt.units.find((u) => u.team === 'player' && u.kind === 'tank')!;
    const enemyTank = gt.units.find((u) => u.team === 'enemy' && u.kind === 'tank')!;
    const allyTruck = gt.units.find((u) => u.team === 'player' && u.kind === 'truck')!;
    expect(allyTank.position.x).toBeCloseTo(-245, 0);
    expect(enemyTank.position.x).toBeCloseTo(245, 0);
    expect(allyTruck.position.x).toBeLessThan(-1800);

    // Advancing assault units move forward out of the trenches and meet in No Man's Land within seconds.
    const startX = allyTank.position.x;
    const dummy = new Combatant(sopwithCamel, 'player');
    dummy.fm.ground = flatGround;
    dummy.fm.reset(new Vector3(0, 600, 0), 0, 45, 0.8);
    gt.step(5, dummy, effects);
    expect(allyTank.position.x).toBeGreaterThan(startX + 10);

    // Continuing for ~6 more seconds brings both columns into engagement range naturally.
    for (let i = 0; i < 6; i++) gt.step(1, dummy, effects);
    expect(allyTank.engaged).toBe(true);
    expect(enemyTank.hp).toBeLessThan(enemyTank.maxHp);

    // Ticket depletion triggers onTicketsDepleted once and ground-control bleed engages at >= 60% loss.
    const scene = new Scene();
    const onTicketsDepleted = vi.fn();
    const battle = new Battle(scene, flatGround, dummy, fokkerDVII, 0, { onTicketsDepleted }, [], mission);
    battle.reset();
    for (const a of battle.groundTargets.artillery.filter((x) => x.team === 'enemy')) a.destroyed = true;
    for (const d of battle.groundTargets.depots.filter((x) => x.team === 'enemy')) d.destroyed = true;
    const beforeTickets = battle.enemyTickets;
    battle.fight(1.0, false);
    expect(battle.enemyGroundBleed).toBe(true);
    expect(battle.enemyTickets).toBeCloseTo(beforeTickets - FRONTLINE_TICKET_VALUES.controlBleedPerSec, 1);

    battle.bleedTickets('enemy', battle.enemyTickets + 50);
    expect(battle.enemyTickets).toBe(0);
    expect(onTicketsDepleted).toHaveBeenCalledTimes(1);
    expect(onTicketsDepleted).toHaveBeenCalledWith('enemy');
    battle.bleedTickets('enemy', 100);
    expect(onTicketsDepleted).toHaveBeenCalledTimes(1);
  });

  it('AttackerPilot engages ground targets, pulls up when low, and switches to defend against close fighters', () => {
    const gt = new GroundTargetSystem(flatGround);
    const bombs = new BombSystem();
    gt.spawnFrontline(makeFrontlineMission('small').frontline);

    const self = new Combatant(bristolF2b, 'player');
    self.fm.ground = flatGround;
    self.fm.reset(new Vector3(1000, 300, 0), Math.PI / 2, 42, 0.9);
    const pilot = new AttackerPilot(self, 0.6);

    pilot.update(0.05, gt, null, flatGround, bombs);
    expect(['approach', 'strafe']).toContain(pilot.mode);

    // Too low -> must pull up.
    self.fm.reset(new Vector3(1000, 110, 0), Math.PI / 2, 42, 0.9); // 60 m AGL
    pilot.update(0.05, gt, null, flatGround, bombs);
    expect(pilot.mode).toBe('pullup');

    // Close hostile fighter -> switch to defend.
    const threat = new Combatant(fokkerDVII, 'enemy');
    threat.fm.ground = flatGround;
    threat.fm.reset(new Vector3(850, 260, 0), Math.PI / 2, 46, 0.9);
    pilot.update(0.05, gt, threat, flatGround, bombs);
    expect(pilot.mode).toBe('defend');
  });

  it('runs a 20v20 Large Frontline battle cleanly with unthrottled AI and no NaNs', () => {
    const scene = new Scene();
    const player = new Combatant(sopwithCamel, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(-2550, 590, 0), Math.PI / 2, 45, 0.8);
    const battle = new Battle(scene, flatGround, player, fokkerDVII, 0, {}, [], makeFrontlineMission('large'));
    battle.reset();

    expect(battle.allies).toHaveLength(19);
    expect(battle.enemies).toHaveLength(20);

    const dt = 1 / 60;
    for (let i = 0; i < 60; i++) {
      battle.think(dt);
      battle.fly(dt);
      battle.fight(dt, false);
      battle.update(dt, 1, true);
    }

    for (const u of [...battle.allies, ...battle.enemies]) {
      expect(Number.isFinite(u.combatant.fm.position.x)).toBe(true);
      expect(Number.isFinite(u.combatant.fm.position.y)).toBe(true);
      expect(Number.isFinite(u.combatant.fm.position.z)).toBe(true);
    }
    expect(Number.isFinite(battle.alliedTickets)).toBe(true);
    expect(Number.isFinite(battle.enemyTickets)).toBe(true);
  });

  it('makes tanks bomb-only, armored cars take 50% MG damage, bumps ticket values, and skips tanks without bombs', () => {
    const gt = new GroundTargetSystem(flatGround);
    const effects = new Effects();
    const mission = makeFrontlineMission('small');
    gt.spawnFrontline(mission.frontline);

    const enemyTank = gt.units.find((u) => u.team === 'enemy' && u.kind === 'tank')!;
    const enemyCar = gt.units.find((u) => u.team === 'enemy' && u.kind === 'armored-car')!;
    const tankStartHp = enemyTank.hp;
    const carStartHp = enemyCar.hp;

    // MG rounds ricochet off tanks with zero damage.
    const tankHit = gt.testBullet(
      enemyTank.position.clone().add(new Vector3(-20, 0, 0)),
      enemyTank.position.clone().add(new Vector3(20, 0, 0)),
      200,
      effects,
      'player',
    );
    expect(tankHit?.ricochet).toBe(true);
    expect(tankHit?.destroyed).toBe(false);
    expect(enemyTank.hp).toBe(tankStartHp);

    // Armored cars take 50% damage from MG rounds.
    const carHit = gt.testBullet(
      enemyCar.position.clone().add(new Vector3(-20, 0, 0)),
      enemyCar.position.clone().add(new Vector3(20, 0, 0)),
      40,
      effects,
      'player',
    );
    expect(carHit?.ricochet).toBeUndefined();
    expect(enemyCar.hp).toBe(carStartHp - 20);

    // Bomb blast destroys tanks normally.
    const blast = gt.applyBlast(enemyTank.position, 40, 220, effects, 'player');
    expect(blast.unitsDestroyed.some((u) => u.team === 'enemy' && u.kind === 'tank')).toBe(true);
    expect(enemyTank.destroyed).toBe(true);

    // Updated ticket costs reflect armor toughness.
    expect(FRONTLINE_TICKET_VALUES.tank).toBe(45);
    expect(FRONTLINE_TICKET_VALUES.armoredCar).toBe(28);
    expect(FRONTLINE_TICKET_VALUES.tank).toBeGreaterThan(FRONTLINE_TICKET_VALUES.armoredCar);
    expect(FRONTLINE_TICKET_VALUES.armoredCar).toBeGreaterThan(FRONTLINE_TICKET_VALUES.artillery);

    // Battle suppresses player hit markers on tank ricochets.
    const onPlayerHit = vi.fn();
    const player = new Combatant(sopwithCamel, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(-2550, 590, 0), Math.PI / 2, 45, 0.8);
    const battle = new Battle(new Scene(), flatGround, player, fokkerDVII, 0, { onPlayerHit }, [], mission);
    battle.reset();
    const bTank = battle.groundTargets.units.find((u) => u.team === 'enemy' && u.kind === 'tank')!;
    battle.bullets.spawn(
      bTank.position.clone().add(new Vector3(-5, 0, 0)),
      new Vector3(400, 0, 0),
      player,
      20,
    );
    battle.fight(0.05, false);
    expect(onPlayerHit).not.toHaveBeenCalled();

    // AttackerPilot with no bombs skips tanks and targets non-tank units.
    const onlyTankGt = new GroundTargetSystem(flatGround);
    onlyTankGt.spawnFrontline(mission.frontline);
    for (const u of onlyTankGt.units) {
      if (u.team === 'enemy' && u.kind !== 'tank') u.destroyed = true;
    }
    for (const a of onlyTankGt.artillery) if (a.team === 'enemy') a.destroyed = true;
    for (const d of onlyTankGt.depots) if (d.team === 'enemy') d.destroyed = true;
    for (const g of onlyTankGt.aaGuns) if (g.team === 'enemy') g.destroyed = true;
    for (const b of onlyTankGt.balloons) if (b.team === 'enemy') b.destroyed = true;

    const bomberAttacker = new Combatant(breguet14, 'player');
    bomberAttacker.fm.ground = flatGround;
    const tPos = onlyTankGt.units.find((u) => u.team === 'enemy' && u.kind === 'tank')!.position;
    bomberAttacker.fm.reset(tPos.clone().add(new Vector3(-400, 220, 0)), Math.PI / 2, 42, 0.9);
    bomberAttacker.bombsRemaining = 0;
    const pilot = new AttackerPilot(bomberAttacker, 0.7);
    pilot.update(0.05, onlyTankGt, null, flatGround, new BombSystem());
    expect(bomberAttacker.firing).toBe(false);
    expect(pilot.mode).toBe('approach');
  });

  it('supports 3 rear bases per side with bomber retargeting, combined HP bleed, and 15-20 min ticket pools', () => {
    expect(findBattleSize('small')!.tickets).toBe(2000);
    expect(findBattleSize('medium')!.tickets).toBe(3000);
    expect(findBattleSize('large')!.tickets).toBe(4500);
    expect(FRONTLINE_TICKET_VALUES.controlBleedPerSec).toBe(0.75);

    const mission = makeFrontlineMission('medium');
    mission.frontline.friendlyBases = [
      mission.frontline.friendlyBase,
      { x: -3400, z: -1500, name: 'Allied North Ammo Dump' },
      { x: -3400, z: 1500, name: 'Allied South Fuel Depot' },
    ];
    mission.frontline.enemyBases = [
      mission.frontline.enemyBase,
      { x: 3400, z: -1500, name: 'German North Ammo Dump' },
      { x: 3400, z: 1500, name: 'German South Fuel Depot' },
    ];

    const player = new Combatant(sopwithCamel, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(-2550, 590, 0), Math.PI / 2, 45, 0.8);
    const battle = new Battle(new Scene(), flatGround, player, fokkerDVII, 0, {}, [], mission);
    battle.reset();

    const enemyBases = battle.groundTargets.basesFor('enemy');
    expect(enemyBases).toHaveLength(3);

    // Chipping one base bleeds proportional fraction of combined 3-base HP pool.
    const startTickets = battle.enemyTickets;
    const totalMax = battle.groundTargets.totalBaseMaxHp('enemy');
    enemyBases[0].hp -= 600;
    battle.fight(0.05, false);
    const expectedBleed = (600 / totalMax) * FRONTLINE_TICKET_VALUES.baseHpPool;
    expect(startTickets - battle.enemyTickets).toBeCloseTo(expectedBleed, 1);

    // Destroying a bomber's assigned target base redirects it to a surviving rear base.
    const alliedBomber = battle.allies.find((u) => u.role === 'bomber')!;
    const assigned = alliedBomber.bomberPilot!.currentTarget.clone();
    const doomed = enemyBases.find((b) => b.position.distanceTo(assigned) < 20) ?? enemyBases[0];
    alliedBomber.bomberPilot!.setTarget(doomed.position);
    doomed.destroyed = true;
    doomed.hp = 0;
    battle.think(0.05);
    const retargeted = alliedBomber.bomberPilot!.currentTarget;
    expect(retargeted.distanceTo(doomed.position)).toBeGreaterThan(200);
    expect(battle.groundTargets.livingBasesFor('enemy').some((b) => b.position.distanceTo(retargeted) < 5)).toBe(true);
  });

  it('registers steep diving bullets that pass through a ground unit and finish below terrain on the same step', () => {
    const onPlayerHit = vi.fn();
    const player = new Combatant(sopwithCamel, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(-2550, 590, 0), Math.PI / 2, 45, 0.8);
    const battle = new Battle(new Scene(), flatGround, player, fokkerDVII, 0, { onPlayerHit }, [], makeFrontlineMission('small'));
    battle.reset();

    const truck = battle.groundTargets.units.find((u) => u.team === 'enemy' && u.kind === 'truck')!;
    const startHp = truck.hp;
    const groundY = flatGround.heightAt();

    // Start just above the truck and dive straight down so the bullet ends below groundY in one step.
    battle.bullets.spawn(
      new Vector3(truck.position.x, groundY + 4, truck.position.z),
      new Vector3(0, -760, 0),
      player,
      20,
    );
    battle.fight(1 / 60, false);

    expect(truck.hp).toBeLessThan(startHp);
    expect(onPlayerHit).toHaveBeenCalledTimes(1);
    expect(battle.bullets.bullets).toHaveLength(0);
  });

  it('supports Central Powers side flip, enemy air composition presets, era filtering, and custom Enemy Flight Lead', () => {
    const wf = MAPS.find((m) => m.id === 'western-front')!;
    const alliedWorld = new World(new Scene(), wf, { includeGermanBalloons: false, playerSide: 'allies' });
    const centralWorld = new World(new Scene(), wf, { includeGermanBalloons: false, playerSide: 'central' });

    expect(centralWorld.baseSites().friendly.name).toBe(alliedWorld.baseSites().enemy.name);
    expect(centralWorld.baseSites().enemy.name).toBe(alliedWorld.baseSites().friendly.name);
    expect(centralWorld.friendlyAirfieldFor('Fighter')?.team).toBe('player');
    expect(centralWorld.friendlyAirfieldFor('Fighter')?.x).toBeGreaterThan(0);

    const centralLayout = centralWorld.frontlineLayout();
    const alliedLayout = alliedWorld.frontlineLayout();
    expect(centralLayout.lanes[0].waypoints[0]).toEqual(
      alliedLayout.lanes[0].waypoints[alliedLayout.lanes[0].waypoints.length - 1],
    );
    expect(centralLayout.lanes[0].frontCenter).toEqual(alliedLayout.lanes[0].frontCenter);

    // Central side + Bomber Raid composition + 1916-17 Mid-War era + custom Flight Lead (sopwith-snipe).
    const mission = {
      ...makeFrontlineMission('medium'),
      frontline: centralLayout,
      frontlineOptions: {
        side: 'central' as const,
        enemyComposition: 'bomber-raid' as const,
        era: 'mid-war' as const,
        flightLeadId: 'sopwith-snipe',
      },
    };
    const player = new Combatant(fokkerDVII, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(2550, 590, 0), -Math.PI / 2, 45, 0.8);
    const battle = new Battle(new Scene(), flatGround, player, sopwithCamel, 0, {}, [], mission);
    battle.reset();

    // Bomber Raid medium enemy side: 4 fighters, 2 attackers, 6 bombers.
    expect(battle.enemies.filter((u) => u.role === 'fighter')).toHaveLength(4);
    expect(battle.enemies.filter((u) => u.role === 'attacker')).toHaveLength(2);
    expect(battle.enemies.filter((u) => u.role === 'bomber')).toHaveLength(6);

    // Player's friendly AI flies Central Powers aircraft; opposing side flies Allied aircraft.
    expect(battle.allies.every((u) => u.combatant.spec.side === 'Central')).toBe(true);
    expect(battle.enemies.every((u) => u.combatant.spec.side === 'Allies')).toBe(true);

    // Custom Flight Lead spawns as opposing fighter slot 0.
    const enemyFighters = battle.enemies.filter((u) => u.role === 'fighter');
    expect(enemyFighters[0].combatant.spec.id).toBe('sopwith-snipe');

    // Remaining opposing fighters obey 1916-17 mid-war cap (year <= 1917).
    for (const f of enemyFighters.slice(1)) {
      expect(f.combatant.spec.year ?? 1917).toBeLessThanOrEqual(1917);
    }

    // Fighter-Recon (Bristol F.2b) spawns at the Corps/Support airfield and replaces an attacker slot.
    expect(alliedWorld.friendlyAirfieldFor(bristolF2b.planeType, bristolF2b.ww1Role)?.role).toBe('attack');
    const bristolPlayer = new Combatant(bristolF2b, 'player');
    bristolPlayer.fm.ground = flatGround;
    bristolPlayer.fm.reset(new Vector3(-2550, 320, 0), Math.PI / 2, 42, 0.8);
    const bristolBattle = new Battle(new Scene(), flatGround, bristolPlayer, fokkerDVII, 0, {}, [], makeFrontlineMission('small'));
    bristolBattle.reset();
    expect(bristolBattle.allies.filter((u) => u.role === 'attacker')).toHaveLength(1);
    expect(bristolBattle.allies.filter((u) => u.role === 'fighter')).toHaveLength(4);
  });

  it('credits kill popups strictly to player actions (never AI or ground-vs-ground kills)', () => {
    const onKill = vi.fn();
    const onFrontlineTargetDestroyed = vi.fn();
    const player = new Combatant(sopwithCamel, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(-2550, 590, 0), Math.PI / 2, 45, 0.8);
    const battle = new Battle(
      new Scene(),
      flatGround,
      player,
      fokkerDVII,
      0,
      { onKill, onFrontlineTargetDestroyed },
      [],
      makeFrontlineMission('small'),
    );
    battle.reset();

    // 1. Untouched enemy crashing on its own -> byPlayer = false, kills stays 0.
    const e0 = battle.enemies[0];
    e0.combatant.fm.crashReason = 'terrain';
    battle.fight(1 / 60, false);
    expect(onKill).toHaveBeenCalledWith(false);
    expect(battle.kills).toBe(0);

    // 2. Enemy hit by player then crashing -> byPlayer = true, kills becomes 1.
    onKill.mockClear();
    const e1 = battle.enemies[1];
    battle.bullets.spawn(
      e1.combatant.fm.position.clone().add(new Vector3(-5, 0, 0)),
      new Vector3(400, 0, 0),
      player,
      10,
    );
    battle.fight(1 / 60, false);
    e1.combatant.fm.crashReason = 'terrain';
    battle.fight(1 / 60, false);
    expect(onKill).toHaveBeenCalledWith(true);
    expect(battle.kills).toBe(1);

    // 3. Player bomb destroying enemy tank -> byPlayer = true.
    const enemyTank = battle.groundTargets.units.find((u) => u.team === 'enemy' && u.kind === 'tank')!;
    battle.bombs.spawn(
      enemyTank.position.clone().add(new Vector3(0, 2, 0)),
      new Vector3(0, -20, 0),
      player,
      handleyPageO400.bombs!,
    );
    for (let i = 0; i < 30; i++) battle.fight(1 / 60, false);
    expect(onFrontlineTargetDestroyed).toHaveBeenCalledWith('unit', 'enemy', 'tank', true);

    // 4. AI bomb destroying enemy depot -> byPlayer = false.
    onFrontlineTargetDestroyed.mockClear();
    const allyBomber = battle.allies.find((u) => u.role === 'bomber')!.combatant;
    const depot = battle.groundTargets.depots.find((d) => d.team === 'enemy')!;
    depot.hp = 10;
    battle.bombs.spawn(
      depot.position.clone().add(new Vector3(0, 2, 0)),
      new Vector3(0, -20, 0),
      allyBomber,
      handleyPageO400.bombs!,
    );
    for (let i = 0; i < 30; i++) battle.fight(1 / 60, false);
    expect(onFrontlineTargetDestroyed).toHaveBeenCalledWith('depot', 'enemy', undefined, false);
  });

  it('applies lethal-core horizontal splash, direct-hit hull detonation, tuned Cooper/25 kg damage, and partial-hit readouts', () => {
    // 1. Falloff helper: 100% inside 35% core, tapers linearly to 0 at rim.
    expect(blastFalloff(0, 20)).toBe(1);
    expect(blastFalloff(7, 20)).toBeCloseTo(1, 5);
    expect(blastFalloff(13.5, 20)).toBeCloseTo(0.5, 5);
    expect(blastFalloff(20, 20)).toBe(0);
    expect(blastFalloff(25, 20)).toBe(0);

    // 2. Cooper (11 kg) & 25 kg HE specs.
    const cooper = resolveLoadout(sopwithCamel, { bombId: 'light-bombs', beltId: 'universal' }).bombs!;
    const he25 = resolveLoadout(sopwithCamel, { bombId: 'heavy-bombs', beltId: 'universal' }).bombs!;
    expect(cooper.blastDamage).toBe(80);
    expect(aircoDH5.bombs!.blastDamage).toBe(80);
    expect(sopwithSalamander.bombs!.blastDamage).toBe(80);
    expect(he25.blastDamage).toBe(150);
    expect(sopwithStrutter.bombs!.blastDamage).toBe(145);

    // 3. Tank splash ignores the 1.8 m vertical gap & subtracts 65% of tank hull radius (6.825 m).
    const onPlayerBombHit = vi.fn();
    const player = new Combatant(sopwithCamel, 'player');
    player.fm.ground = flatGround;
    player.fm.reset(new Vector3(-2550, 590, 0), Math.PI / 2, 45, 0.8);
    const battle = new Battle(new Scene(), flatGround, player, fokkerDVII, 0, { onPlayerBombHit }, [], makeFrontlineMission('small'));
    battle.reset();

    const tank = battle.groundTargets.units.find((u) => u.team === 'enemy' && u.kind === 'tank')!;
    const groundY = flatGround.heightAt();
    // 12 m off-center horizontally -> 12 - 10.5 * 0.65 = 5.175 m effective dist <= 7 m lethal core!
    const nearGroundImpact = new Vector3(tank.position.x + 12, groundY, tank.position.z);
    const first = battle.groundTargets.applyBlast(nearGroundImpact, cooper.blastRadius, cooper.blastDamage, battle.effects, 'player');
    expect(first.hits).toBeGreaterThanOrEqual(1);
    expect(first.tankHitDamage).toBe(80);
    expect(first.tankCrippled).toBe(true);
    expect(tank.hp).toBeCloseTo(60, 3);
    expect(tank.destroyed).toBe(false);

    // Second Cooper bomb destroys the crippled tank.
    const second = battle.groundTargets.applyBlast(nearGroundImpact, cooper.blastRadius, cooper.blastDamage, battle.effects, 'player');
    expect(second.unitsDestroyed.some((u) => u.kind === 'tank')).toBe(true);
    expect(tank.destroyed).toBe(true);

    // 4. Fresh tank is one-shot by a direct 25 kg HE fighter bomb (150 dmg vs 140 HP).
    const gtSingle = new GroundTargetSystem(flatGround);
    gtSingle.spawnFrontline(makeFrontlineMission('small').frontline);
    const freshTank = gtSingle.units.find((u) => u.team === 'enemy' && u.kind === 'tank')!;
    const oneShot = gtSingle.applyBlast(
      new Vector3(freshTank.position.x, groundY, freshTank.position.z),
      he25.blastRadius,
      he25.blastDamage,
      new Effects(),
      'player',
    );
    expect(oneShot.unitsDestroyed.some((u) => u.kind === 'tank')).toBe(true);
    expect(freshTank.destroyed).toBe(true);

    // 5. Direct-hit hull collision detonates a shallow-angle bomb passing across a tank before terrain.
    const gtHull = new GroundTargetSystem(flatGround);
    gtHull.spawnFrontline(makeFrontlineMission('small').frontline);
    const hullTank = gtHull.units.find((u) => u.team === 'enemy' && u.kind === 'tank')!;
    const hitPt = gtHull.checkDirectBombHit(
      new Vector3(hullTank.position.x - 10, groundY + 3.0, hullTank.position.z),
      new Vector3(hullTank.position.x + 10, groundY + 2.0, hullTank.position.z),
      'player',
    );
    expect(hitPt).not.toBeNull();
    expect(Math.hypot(hitPt!.x - hullTank.position.x, hitPt!.z - hullTank.position.z)).toBeLessThanOrEqual(5.4);

    // 6. Battle emits onPlayerBombHit when a shallow-angle player Cooper bomb hits a tank without killing it.
    const battle2 = new Battle(new Scene(), flatGround, player, fokkerDVII, 0, { onPlayerBombHit }, [], makeFrontlineMission('small'));
    battle2.reset();
    const battleTank = battle2.groundTargets.units.find((u) => u.team === 'enemy' && u.kind === 'tank')!;
    battle2.bombs.spawn(
      new Vector3(battleTank.position.x - 2, groundY + 3.0, battleTank.position.z),
      new Vector3(40, -1, 0),
      player,
      cooper,
    );
    battle2.fight(0.1, false);
    expect(battleTank.hp).toBeCloseTo(60, 3);
    expect(onPlayerBombHit).toHaveBeenCalledWith(
      expect.objectContaining({ tankHitDamage: 80, tankCrippled: true }),
    );
  });
});
