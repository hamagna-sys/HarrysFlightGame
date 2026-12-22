import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import { prototypeFighter } from '../src/aircraft/specs/prototypeFighter';
import { AIRCRAFT } from '../src/aircraft/specs';
import { estimatePerformance } from '../src/aircraft/performance';
import { createInputs, FlightModel, type GroundProvider } from '../src/flight/FlightModel';
import { Instructor } from '../src/flight/Instructor';
import { Terrain } from '../src/world/Terrain';
import { fieldPoint, HOME_FIELD } from '../src/world/Airfield';

const DT = 1 / 120;
const GROUND = 50;
const flat: GroundProvider = { heightAt: () => GROUND, isWater: () => false };
const sea: GroundProvider = { heightAt: () => 0, isWater: () => true };
const EAST = Math.PI / 2;

function onRunway() {
  const fm = new FlightModel(sopwithCamel);
  fm.ground = flat;
  fm.placeOnGround(0, 0, EAST);
  return fm;
}

/** Take-off run: full power, aim at the horizon, then raise the aim 10° once past 95 km/h. */
function takeOff(seconds: number) {
  const fm = onRunway();
  const ins = new Instructor();
  const c = createInputs();
  let liftOff: { t: number; distance: number; kmh: number } | null = null;
  let maxSwing = 0;
  for (let i = 0; i < seconds / DT && !fm.crashReason; i++) {
    const up = fm.airspeed * 3.6 > 95 ? 0.18 : 0;
    c.throttle = 1;
    ins.update(fm, new Vector3(Math.cos(up), Math.sin(up), 0), c, DT);
    fm.step(DT, c);
    maxSwing = Math.max(maxSwing, Math.abs(fm.heading() - EAST));
    if (!liftOff && !fm.onGround) liftOff = { t: i * DT, distance: fm.position.x, kmh: fm.airspeed * 3.6 };
  }
  return { fm, liftOff, maxSwing };
}

/** Approach from 30 m up and land, then let it roll. */
function land(ground: GroundProvider, aimDeg: number, kmh: number, throttle: number, seconds = 50) {
  const fm = new FlightModel(sopwithCamel);
  fm.ground = ground;
  fm.reset(new Vector3(0, ground.heightAt(0, 0) + 30, 0), EAST, kmh / 3.6, throttle);
  const ins = new Instructor();
  const c = createInputs();
  const a = (aimDeg * Math.PI) / 180;
  let touchdownSink = -1;
  for (let i = 0; i < seconds / DT && !fm.crashReason; i++) {
    const sink = -fm.velocity.y;
    c.throttle = fm.onGround ? 0 : throttle;
    ins.update(fm, fm.onGround ? new Vector3(1, 0, 0) : new Vector3(Math.cos(a), Math.sin(a), 0), c, DT);
    fm.step(DT, c);
    if (touchdownSink < 0 && fm.onGround) touchdownSink = sink;
  }
  return { fm, touchdownSink };
}

describe('on the ground', () => {
  it('parks nose-up on its wheels and tail skid, and stays put at idle', () => {
    const fm = onRunway();
    expect(fm.restPitch * (180 / Math.PI)).toBeGreaterThan(10);
    expect(fm.restPitch * (180 / Math.PI)).toBeLessThan(16);
    expect(fm.pitchAngle()).toBeCloseTo(fm.restPitch, 3);
    const start = fm.position.clone();
    const c = createInputs();
    for (let i = 0; i < 5 / DT; i++) fm.step(DT, c);
    expect(fm.onGround).toBe(true);
    expect(fm.crashReason).toBeNull();
    expect(fm.position.distanceTo(start)).toBeLessThan(0.05);
  });

  it('takes off like a Camel: short run, ~55-65 mph, the torque swing is caught', () => {
    const { fm, liftOff, maxSwing } = takeOff(30);
    expect(fm.crashReason).toBeNull();
    expect(liftOff).not.toBeNull();
    expect(liftOff!.distance).toBeLessThan(250); // well inside the 900 m strip
    expect(liftOff!.kmh).toBeGreaterThan(80);
    expect(liftOff!.kmh).toBeLessThan(110);
    expect(maxSwing).toBeGreaterThan(0.03); // you feel the rotary pull left...
    expect(maxSwing).toBeLessThan(0.2); // ...but stay on the strip
    expect(fm.position.y - GROUND).toBeGreaterThan(60); // climbing away
  });

  it('raises the tail during the take-off run when aiming at the horizon', () => {
    const fm = onRunway();
    const ins = new Instructor();
    const c = createInputs();
    let minPitch = 1;
    for (let i = 0; i < 10 / DT; i++) {
      c.throttle = 1;
      ins.update(fm, new Vector3(1, 0, 0), c, DT);
      fm.step(DT, c);
      if (fm.onGround) minPitch = Math.min(minPitch, fm.pitchAngle());
    }
    expect(minPitch).toBeLessThan(fm.restPitch * 0.5);
  });

  it('lands with a little power and rolls to a stop', () => {
    const { fm, touchdownSink } = land(flat, -3, 100, 0.3);
    expect(fm.crashReason).toBeNull();
    expect(touchdownSink).toBeLessThan(sopwithCamel.gear!.maxSinkRate);
    expect(fm.onGround).toBe(true);
    expect(fm.airspeed).toBeLessThan(0.5);
  });

  it('lands power-off from a steeper glide', () => {
    const { fm } = land(flat, -5, 110, 0);
    expect(fm.crashReason).toBeNull();
    expect(fm.onGround).toBe(true);
  });

  it('a dive into the ground is a crash, not a landing', () => {
    expect(land(flat, -15, 140, 0.3).fm.crashReason).not.toBeNull();
  });

  it('touching down on the sea ditches', () => {
    expect(land(sea, -3, 100, 0.3).fm.crashReason).toBe('water');
  });

  it('a wingtip in the ground is a crash', () => {
    const fm = new FlightModel(sopwithCamel);
    fm.ground = flat;
    fm.reset(new Vector3(0, GROUND + 2.2, 0), EAST, 30, 0.5);
    fm.orientation.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -0.7)); // 40° right bank
    fm.velocity.set(30, -1, 0);
    const c = createInputs();
    for (let i = 0; i < 1 / DT && !fm.crashReason; i++) fm.step(DT, c);
    expect(fm.crashReason).toBe('strike');
  });

  it('aircraft without landing gear crash on any ground contact', () => {
    const fm = new FlightModel(prototypeFighter);
    fm.ground = flat;
    fm.reset(new Vector3(0, GROUND + 5, 0), EAST, 60, 0);
    fm.velocity.y = -3;
    const c = createInputs();
    for (let i = 0; i < 3 / DT && !fm.crashReason; i++) fm.step(DT, c);
    expect(fm.crashReason).toBe('terrain');
  });
});

describe('home airfield', () => {
  const terrain = new Terrain(7, 32000, 220, [
    { x: HOME_FIELD.x, z: HOME_FIELD.z, heading: HOME_FIELD.heading, halfLength: HOME_FIELD.length / 2, halfWidth: HOME_FIELD.width / 2, blend: 350 },
  ]);
  const elevation = terrain.flatElevations[0];

  it('is level, on dry land, along its whole length', () => {
    expect(elevation).toBeGreaterThan(20);
    for (let d = -HOME_FIELD.length / 2; d <= HOME_FIELD.length / 2; d += 50) {
      for (const across of [-HOME_FIELD.width / 2, 0, HOME_FIELD.width / 2]) {
        const p = fieldPoint(HOME_FIELD, d, across);
        expect(Math.abs(terrain.heightAt(p.x, p.z) - elevation)).toBeLessThan(0.01);
      }
    }
  });

  it('has a clear climb-out: nothing within 2 km past the end rises above a 6% climb', () => {
    for (let d = 100; d <= 2000; d += 50) {
      const p = fieldPoint(HOME_FIELD, HOME_FIELD.length / 2 + d);
      expect(terrain.heightAt(p.x, p.z) - elevation).toBeLessThan(d * 0.06 + 40);
    }
  });
});

describe('maps', () => {
  it('the flat map is level everywhere you can fly and starts you at 1000 ft, 100 mph', async () => {
    const { findMap } = await import('../src/world/maps');
    const { FLAT_GROUND } = await import('../src/world/Terrain');
    const flat = findMap('flat')!;
    const terrain = new Terrain(7, 32000, 220, [], 'flat');
    for (let x = -14000; x <= 14000; x += 2000) {
      for (let z = -14000; z <= 14000; z += 2000) expect(terrain.heightAt(x, z)).toBeCloseTo(FLAT_GROUND, 3);
    }
    expect(flat.spawn.kind).toBe('air');
    if (flat.spawn.kind === 'air') {
      expect(flat.spawn.altitude / 0.3048).toBeCloseTo(1000, 0);
      expect(flat.spawn.speed / 0.44704).toBeCloseTo(100, 0);
    }
  });

  it('the island map still starts on the runway', async () => {
    const { findMap, MAPS } = await import('../src/world/maps');
    expect(MAPS[0].id).toBe('island');
    expect(findMap('island')!.spawn.kind).toBe('runway');
  });

  it('the Somme (Spring 1916) map uses real Picardy elevations, two level airfields, labels, and landmarks', async () => {
    const { findMap } = await import('../src/world/maps');
    const { createSommeLandmarks, sommeLatLonToXZ } = await import('../src/world/Somme');
    const somme = findMap('somme-1916')!;
    expect(somme).toBeDefined();
    expect(somme.airfields).toHaveLength(2);
    expect(somme.enemies).toBe(1);
    expect(somme.labels?.length).toBeGreaterThan(10);

    const terrain = new Terrain(
      7,
      32000,
      220,
      somme.airfields.map((f) => ({ x: f.x, z: f.z, heading: f.heading, halfLength: f.length / 2, halfWidth: f.width / 2, blend: 350 })),
      'somme',
    );
    // Both Allied and German grass airfields sit level on dry Picardy ground.
    somme.airfields.forEach((f, i) => {
      const elev = terrain.flatElevations[i];
      expect(elev).toBeGreaterThan(80);
      for (const d of [-f.length / 2, 0, f.length / 2]) {
        const p = fieldPoint(f, d);
        expect(Math.abs(terrain.heightAt(p.x, p.z) - elev)).toBeLessThan(0.05);
      }
    });
    // Real Picardy relief: Pozières / Delville ridge > Albert valley > Somme River valley at Bray.
    const [delX, delZ] = sommeLatLonToXZ(50.0267, 2.8125);
    const [albX, albZ] = sommeLatLonToXZ(50.0044, 2.6481);
    const [brayX, brayZ] = sommeLatLonToXZ(49.9403, 2.7181);
    expect(terrain.heightAt(delX, delZ)).toBeGreaterThan(terrain.heightAt(albX, albZ) + 50);
    expect(terrain.heightAt(albX, albZ)).toBeGreaterThan(terrain.heightAt(brayX, brayZ) + 10);

    const landmarks = createSommeLandmarks((x, z) => terrain.heightAt(x, z));
    expect(landmarks.children.length).toBeGreaterThan(10);
  });

  it('the Western Front (1917) map has 6 role-based level airfields, clear climb-outs, dramatic ridge relief, dry depots, atmosphere, and animated smoke', async () => {
    const { Scene } = await import('three');
    const { findMap } = await import('../src/world/maps');
    const { World } = await import('../src/world/World');
    const { createWesternFrontLandmarks, isWfWater, WF_FRONTLINE_LAYOUT } = await import('../src/world/WesternFront');
    const wf = findMap('western-front')!;
    expect(wf).toBeDefined();
    expect(wf.airfields).toHaveLength(6);
    expect(wf.atmosphere).toBeDefined();
    expect(wf.labels?.length).toBeGreaterThanOrEqual(20);

    const world = new World(new Scene(), wf, { includeGermanBalloons: false });
    const terrain = world.terrain;

    // Role-based friendly airfield selection maps every class to its matching runway.
    expect(world.friendlyAirfieldFor('Fighter')?.role).toBe('fighter');
    expect(world.friendlyAirfieldFor('Attack')?.role).toBe('attack');
    expect(world.friendlyAirfieldFor('Recon')?.role).toBe('attack');
    expect(world.friendlyAirfieldFor('Bomber')?.role).toBe('bomber');
    expect(world.friendlyAirfieldFor('Bomber')!.length).toBeGreaterThan(1200);
    expect(world.nearestFriendlyAirfield(-5300, 2900)?.role).toBe('attack');
    expect(world.nearestFriendlyAirfield(-6800, -1600)?.role).toBe('bomber');

    // All 6 airfields sit level on dry ground with clear climb-outs toward No Man's Land.
    wf.airfields.forEach((f, i) => {
      const elev = terrain.flatElevations[i];
      expect(elev, f.name).toBeGreaterThan(25);
      for (const d of [-f.length / 2, 0, f.length / 2]) {
        const p = fieldPoint(f, d);
        expect(Math.abs(terrain.heightAt(p.x, p.z) - elev), `${f.name}@${d}`).toBeLessThan(0.08);
      }
      for (let d = 100; d <= 1800; d += 100) {
        const p = fieldPoint(f, f.length / 2 + d);
        expect(terrain.heightAt(p.x, p.z) - elev, `${f.name} climb@${d}`).toBeLessThan(d * 0.08 + 55);
      }
    });

    // Dramatic relief: Mont Saint-Denis crest towers well above the flanking plain and Canal du Nord gorge.
    const peak = terrain.heightAt(-90, -640);
    const valley = terrain.heightAt(0, 1420);
    expect(peak - valley).toBeGreaterThan(100);
    expect(peak).toBeGreaterThan(terrain.heightAt(-1200, 300) + 60);

    // Every base, depot, artillery gun, and AA pit sits on dry ground above water level.
    for (const pt of [
      WF_FRONTLINE_LAYOUT.friendlyBase,
      WF_FRONTLINE_LAYOUT.enemyBase,
      ...(WF_FRONTLINE_LAYOUT.friendlyBases ?? []),
      ...(WF_FRONTLINE_LAYOUT.enemyBases ?? []),
      ...WF_FRONTLINE_LAYOUT.depots,
      ...WF_FRONTLINE_LAYOUT.artillery,
      ...WF_FRONTLINE_LAYOUT.aaPits,
    ]) {
      expect(isWfWater(pt.x, pt.z)).toBe(false);
      expect(terrain.heightAt(pt.x, pt.z)).toBeGreaterThan(25);
    }

    const landmarks = createWesternFrontLandmarks((x, z) => terrain.heightAt(x, z));
    expect(landmarks.group.children.length).toBeGreaterThan(30);
    landmarks.update(0.5);
  });

  it('every WW1 aircraft with landing gear accelerates and lifts off inside the 900 m grass strip', () => {
    const ww1 = AIRCRAFT.filter((s) => (s.era ?? 'WW1') === 'WW1' && s.gear);
    expect(ww1.length).toBe(56);
    const dt = 1 / 60;
    for (const spec of ww1) {
      const fm = new FlightModel(spec);
      fm.ground = flat;
      fm.placeOnGround(0, 0, EAST);
      const ins = new Instructor();
      const c = createInputs();
      const rotateKmh = estimatePerformance(spec, 0).stallSpeed * 3.6 * 1.18;
      let liftOffDist: number | null = null;
      for (let i = 0; i < 45 / dt && !fm.crashReason; i++) {
        const up = fm.airspeed * 3.6 > rotateKmh ? 0.18 : 0;
        c.throttle = 1;
        ins.update(fm, new Vector3(Math.cos(up), Math.sin(up), 0), c, dt);
        fm.step(dt, c);
        if (!fm.onGround) {
          liftOffDist = fm.position.x;
          break;
        }
      }
      expect(fm.crashReason, spec.id).toBeNull();
      expect(liftOffDist, `${spec.id} failed to lift off`).not.toBeNull();
      expect(liftOffDist!, `${spec.id} take-off run ${liftOffDist?.toFixed(0)} m`).toBeLessThan(650);
    }
  });
});
