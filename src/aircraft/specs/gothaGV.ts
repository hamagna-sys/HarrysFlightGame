import type { AircraftSpec } from '../types';

/**
 * Gotha G.V (1917), with twin 260 hp Mercedes D.IVa six-cylinder inline pusher engines.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 3,975 kg, wing area 89.5 m², span 23.70 m, length 12.36 m
 *   top speed ~140 km/h (at 3,000 m), stall ~72 km/h, ceiling ~6,500 m
 *   two 7.92 mm Parabellum MG 14 machine guns, 500 rounds each
 *
 * Character: Germany's heavy twin-engine pusher bomber that raided London in 1917.
 * Huge 23.7 m swept biplane wings, heavy and deliberate on the controls, slow to climb
 * and roll, but steady in flight with a gentle stall.
 */
export const gothaGV: AircraftSpec = {
  id: 'gotha-gv',
  name: 'Gotha G.V',
  shortName: 'Gotha G.V',
  description: 'German 1917 twin-engine heavy bomber with two 260 hp Mercedes pusher engines. Huge swept wings, steady and deliberate on the controls.',
  country: 'Germany',
  side: 'Central',
  year: 1917,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'A',
  niche: 'Heavy Bomber',
  planeType: 'Bomber',
  ww1Role: 'Bomber',

  toughness: 2.6, // twin-engine heavy airframe with multi-bay braced wings
  protection: { engine: 1.45, fuel: 2.0, fireRisk: 0.45 },

  mass: 3975,
  wingArea: 89.5,

  clAlpha: 4.5,
  stallAlpha: 0.38,
  cd0: 0.0760,
  inducedDragK: 0.05,
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 388_000, // 2 x 194 kW (520 hp total)
  staticThrust: 9_650,
  propEfficiency: 0.76,
  engineSpool: 1.6,
  propeller: {
    rotation: 1,
    torqueRoll: 0.04,
    slipstreamYaw: 0.03,
    pFactor: 0.25,
    gyroscopic: 0.02,
    referenceSpeed: 34,
    speedFade: 1.5,
    instructorCancel: 0.6,
    pusher: true,
  },

  overspeed: {
    vne: 200 / 3.6,
    warnAt: 0.9,
    damageTime: 3.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [2.45, -2.18, -0.35],
    tail: [0, -0.95, 7.01],
    rollingFriction: 0.055,
    tailFriction: 0.09,
    tailUpSpeed: 15,
    maxSinkRate: 2.8,
    strikePoints: [
      [11.82, 1.80, 0.95], [-11.82, 1.80, 0.95], // upper wingtips
      [10.95, -0.35, 1.10], [-10.95, -0.35, 1.10], // lower wingtips
      [0, 2.12, 7.20], // top of rudder
      [0, -0.25, -4.80], // nose
    ],
  },

  cruiseSpeed: 34, // ~122 km/h
  guns: { rpm: 600, muzzleVelocity: 780, ammo: 500, damage: 10, dispersion: 0.003 },
  bombs: { count: 10, massKg: 50, blastRadius: 38, blastDamage: 140, releaseCooldown: 0.45 },

  maxPitchRate: 0.95,
  maxRollRate: 0.85,
  maxYawRate: 0.55,
  controlResponse: 4.2,
  controlRefSpeed: 26,
  controlLockSpeed: 55,
  pitchStability: 2.2,
  yawStability: 2.2,
  stallWingDrop: 1.2,
  maxG: 4.5,

  modelId: 'gotha-gv',
};
