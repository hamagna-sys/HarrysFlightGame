import type { AircraftSpec } from '../types';

/**
 * Handley Page O/400 (1918), with twin 360 hp Rolls-Royce Eagle VIII V12 engines.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 6,060 kg, wing area 153.1 m², span 30.48 m, length 19.16 m
 *   top speed ~157 km/h, stall ~68 km/h, ceiling ~2,600 m
 *   (timed climb and sources: see `historical` below)
 *   defensive .303 Lewis Mk II machine guns (388 rounds per gun)
 *
 * Character: Britain's giant twin-engine night bomber of 1918, with a 100-foot wingspan
 * and biplane box tail. Very heavy and slow-rolling, but remarkably stable with a low
 * wing loading and gentle stall.
 */
export const handleyPageO400: AircraftSpec = {
  id: 'handley-page-o400',
  name: 'Handley Page O/400',
  shortName: 'Handley Page O/400',
  description: 'British 1918 twin-engine heavy night bomber with two 360 hp Rolls-Royce Eagle V12s. Massive 30.5 m wingspan, rock-steady and slow to roll.',
  country: 'Britain',
  side: 'Allies',
  year: 1918,
  era: 'WW1',
  tier: 4,
  nicheGrade: 'S',
  niche: 'Heavy Bomber',
  planeType: 'Bomber',
  ww1Role: 'Bomber',

  toughness: 2.85, // massive 30.5 m multi-bay twin-engine heavy bomber airframe
  protection: { engine: 1.6, fuel: 2.1, fireRisk: 0.4 },

  historical: {
    topSpeed: [{ altitude: 0, kmh: 157 }],
    climb: { altitude: 1_524, seconds: 1_380 },
    source:
      '5,000 ft in 23 minutes is the commonly quoted figure; not checked against a primary source.',
  },
  mass: 6060,
  wingArea: 153.1,

  clAlpha: 4.6,
  stallAlpha: 0.36,
  cd0: 0.0369,
  inducedDragK: 0.089,
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 536_000, // 2 x 268 kW (720 hp total)
  staticThrust: 11_400,
  propEfficiency: 0.74,
  engineSpool: 1.5,
  propeller: {
    rotation: -1,
    torqueRoll: 0.04,
    slipstreamYaw: 0.03,
    pFactor: 0.25,
    gyroscopic: 0.02,
    referenceSpeed: 32,
    speedFade: 1.5,
    instructorCancel: 0.6,
  },

  overspeed: {
    vne: 210 / 3.6,
    warnAt: 0.9,
    damageTime: 3.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [3.65, -3.61, -0.55],
    tail: [0, -1.20, 11.89],
    rollingFriction: 0.055,
    tailFriction: 0.09,
    tailUpSpeed: 14,
    maxSinkRate: 2.6,
    strikePoints: [
      [15.24, 2.55, 0.80], [-15.24, 2.55, 0.80], // upper wingtips
      [10.67, -0.60, 0.80], [-10.67, -0.60, 0.80], // lower wingtips
      [0, 3.10, 12.20], // top of biplane tail
      [0, -0.30, -6.50], // nose
    ],
  },

  cruiseSpeed: 38, // ~137 km/h
  guns: { rpm: 550, muzzleVelocity: 745, ammo: 388, damage: 10, dispersion: 0.003 },
  bombs: { count: 16, massKg: 50, blastRadius: 42, blastDamage: 160, releaseCooldown: 0.4 },

  maxPitchRate: 0.90,
  maxRollRate: 0.80,
  maxYawRate: 0.50,
  controlResponse: 4.0,
  controlRefSpeed: 24,
  controlLockSpeed: 58,
  pitchStability: 2.2,
  yawStability: 2.2,
  stallWingDrop: 1.0,
  maxG: 4.2,

  modelId: 'handley-page-o400',
};
