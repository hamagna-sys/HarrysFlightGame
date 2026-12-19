/**
 * Balance duels: two AI pilots of equal skill fly one plane each until one goes down or
 * time runs out. Run through `npm run balance`; see balance/README.md.
 */
import { Vector3 } from 'three';
import { AIRCRAFT } from '../src/aircraft/specs';
import type { AircraftEra, AircraftSpec, AircraftTier } from '../src/aircraft/types';
import { BulletSystem } from '../src/combat/Bullets';
import { Combatant } from '../src/combat/Combatant';
import { EnemyPilot } from '../src/combat/EnemyPilot';
import type { GroundProvider } from '../src/flight/FlightModel';

const DT = 1 / 60;
const TIME_LIMIT = 150;
/** Start heights in metres: low, where a dive soon meets the ground, and high, where there is room to use one. */
const START_ALTITUDES: Record<string, readonly [number, number]> = { WW1: [1200, 2500], WW2: [1200, 4000] };
const PILOT_SKILL = 0.6;
const FLAT: GroundProvider = { heightAt: () => 5, isWater: () => false };

/** Start positions as [ax, az, aHeading, bx, bz, bHeading]. Each is also flown with the planes swapped. */
const SETUPS: readonly (readonly [number, number, number, number, number, number])[] = [
  [0, 700, 0, 0, -700, Math.PI], // head-on from 1,400 m
  [-150, 0, 0, 150, 0, 0], // side by side
  [-600, 0, Math.PI / 2, 0, -600, Math.PI], // crossing
  [0, 300, Math.PI, 0, -300, 0], // back to back
];

/** How a plane was lost: to gunfire, or by its own flying (hit the ground, broke up in a dive). */
export type Loss = 'shot' | 'accident';

export interface PlaneTally {
  duels: number;
  wins: number;
  shot: number;
  accident: number;
}

export interface PairTally {
  a: string;
  b: string;
  aWins: number;
  bWins: number;
  draws: number;
}

export interface PoolResult {
  pool: string;
  seeds: number;
  planes: Record<string, PlaneTally>;
  pairs: PairTally[];
}

declare module 'vitest' {
  interface TaskMeta {
    balance?: PoolResult[];
  }
}

function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function lossOf(c: Combatant): Loss | null {
  if (c.alive && !c.fm.crashReason) return null;
  return c.damage.cause ? 'shot' : 'accident';
}

/** One duel. Returns how each plane was lost, or null if it survived. */
export function duel(specA: AircraftSpec, specB: AircraftSpec, setup: number, seed: number, altitude: number): [Loss | null, Loss | null] {
  const [ax, az, ah, bx, bz, bh] = SETUPS[setup];
  const a = new Combatant(specA, 'player');
  const b = new Combatant(specB, 'enemy');
  a.fm.ground = FLAT;
  b.fm.ground = FLAT;
  a.fm.reset(new Vector3(ax, altitude, az), ah, specA.cruiseSpeed, 0.9);
  b.fm.reset(new Vector3(bx, altitude, bz), bh, specB.cruiseSpeed, 0.9);
  const random = seededRandom(seed * 7919 + setup * 31 + 1);
  const pilotA = new EnemyPilot(a, PILOT_SKILL, random);
  const pilotB = new EnemyPilot(b, PILOT_SKILL, random);
  const bullets = new BulletSystem();
  const both = [a, b];
  for (let t = 0; t < TIME_LIMIT; t += DT) {
    if (a.alive) pilotA.update(DT, b, FLAT);
    if (b.alive) pilotB.update(DT, a, FLAT);
    a.applyDamageToControls();
    b.applyDamageToControls();
    for (const c of both) if (!c.fm.crashReason) c.fm.step(DT, c.aircraft.controls);
    for (const c of both) {
      c.damage.update(DT, c.fm);
      c.guns?.update(DT, c.firing && c.alive, c, bullets, random);
    }
    for (const h of bullets.step(DT, both, FLAT)) {
      h.target.damage.hit(h.zone, h.bullet.damage, h.target.fm, random, h.target.guns, h.engineIndex ?? 0);
    }
    const lossA = lossOf(a);
    const lossB = lossOf(b);
    if (lossA || lossB) return [lossA, lossB];
  }
  return [null, null];
}

/** The fighters that meet each other in a tier, e.g. pool('WW1', 3). */
export function pool(era: AircraftEra, tier: AircraftTier): AircraftSpec[] {
  return AIRCRAFT.filter((s) => s.era === era && s.tier === tier && s.planeType === 'Fighter');
}

/** Every pair in the pool fights from each start, both ways round, `seeds` times. */
export function runPool(name: string, planes: readonly AircraftSpec[], seeds: number, altitude: number): PoolResult {
  const result: PoolResult = { pool: name, seeds, planes: {}, pairs: [] };
  if (planes.length < 2) return result;
  for (const s of planes) result.planes[s.id] = { duels: 0, wins: 0, shot: 0, accident: 0 };
  for (let i = 0; i < planes.length; i++) {
    for (let j = i + 1; j < planes.length; j++) {
      const A = planes[i];
      const B = planes[j];
      const pair: PairTally = { a: A.id, b: B.id, aWins: 0, bWins: 0, draws: 0 };
      const record = (lossA: Loss | null, lossB: Loss | null): void => {
        const ta = result.planes[A.id];
        const tb = result.planes[B.id];
        ta.duels++;
        tb.duels++;
        if (lossA) ta[lossA]++;
        if (lossB) tb[lossB]++;
        if (lossB && !lossA) {
          pair.aWins++;
          ta.wins++;
        } else if (lossA && !lossB) {
          pair.bWins++;
          tb.wins++;
        } else pair.draws++;
      };
      for (let setup = 0; setup < SETUPS.length; setup++) {
        for (let seed = 0; seed < seeds; seed++) {
          record(...duel(A, B, setup, seed, altitude));
          const [lossB, lossA] = duel(B, A, setup, seed, altitude);
          record(lossA, lossB);
        }
      }
      result.pairs.push(pair);
    }
  }
  return result;
}

/** Body of a pool file: fly the pool from each start height and hand the results to the reporter. */
export function poolTest(era: AircraftEra, tier: AircraftTier, meta: { balance?: PoolResult[] }): void {
  const seeds = Number(import.meta.env.VITE_BALANCE_SEEDS ?? 30);
  const planes = pool(era, tier);
  meta.balance = (START_ALTITUDES[era] ?? [1200, 3000]).map((altitude) =>
    runPool(`${era} tier ${tier}, start at ${altitude.toLocaleString('en-US')} m`, planes, seeds, altitude),
  );
}
