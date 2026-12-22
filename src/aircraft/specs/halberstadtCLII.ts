import type { AircraftSpec } from '../types';

/**
 * Halberstadt CL.II (1917), with the 160 hp Mercedes D.III six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 1,133 kg, wing area 27.5 m², span 10.77 m, length 7.30 m
 *   top speed ~165 km/h (103 mph), stall ~86 km/h, ceiling ~5,090 m
 *   climb to 3,000 m in ~19 minutes (1,140 s)
 *   one forward synchronised 7.92 mm Spandau + one rear Parabellum MG 14 on raised ring + light bombs
 *
 * Character: Germany's nimble two-seat escort and trench-attack Schlachtflieger. Smaller and
 * handier than conventional observation two-seaters, with a raised rear pulpit giving its
 * Parabellum gunner an exceptional field of fire while the pilot strafes or drops light bombs.
 */
export const halberstadtCLII: AircraftSpec = {
  id: 'halberstadt-clii',
  name: 'Halberstadt CL.II',
  shortName: 'Halb. CL.II',
  description: 'German 1917 two-seat escort and ground-attack biplane with a 160 hp Mercedes inline. Agile for a two-seater, with a forward Spandau, raised rear Parabellum turret, and light bombs.',
  country: 'Germany',
  side: 'Central',
  year: 1917,
  era: 'WW1',
  tier: 2,
  nicheGrade: 'A',
  niche: 'Two-Seat Attack',
  planeType: 'Attack',
  ww1Role: 'Ground Attack',
  engineType: 'Inline',
  toughness: 1.15,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 165 }],
    climb: { altitude: 3_000, seconds: 1_140 },
    source: '160 hp Mercedes D.III: 165 km/h (103 mph) at low altitude, 3,000 m in 19 min (5,000 m in 39.5 min).',
  },
  mass: 1133,
  wingArea: 27.5,

  clAlpha: 4.2,
  stallAlpha: 0.27,
  cd0: 0.0530,
  inducedDragK: 0.072,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 119_300, // 160 hp Mercedes D.III
  staticThrust: 3_750,
  propEfficiency: 0.84,
  engineSpool: 2.5,
  propeller: {
    rotation: -1,
    torqueRoll: 0.11,
    slipstreamYaw: 0.07,
    pFactor: 0.42,
    gyroscopic: 0.04,
    referenceSpeed: 37,
    speedFade: 1.8,
    instructorCancel: 0.5,
  },

  overspeed: {
    vne: 280 / 3.6, // 280 km/h indicated
    warnAt: 0.9,
    damageTime: 3.2,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.84, -1.48, -0.70],
    tail: [0, -0.56, 4.22],
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 16,
    maxSinkRate: 3.4,
    strikePoints: [
      [5.385, 1.00, -0.05], [-5.385, 1.00, -0.05], // upper wingtips
      [4.70, -0.44, 0.15], [-4.70, -0.44, 0.15], // lower wingtips
      [0, -1.20, -2.30], // propeller tip
      [0, 1.06, 4.55], // top of rudder
      [0, 1.00, -0.25], // top of upper wing
    ],
  },

  cruiseSpeed: 40, // ~144 km/h
  // Forward synchronised 7.92 mm LMG 08/15 Spandau.
  guns: { rpm: 500, muzzleVelocity: 780, ammo: 500, damage: 10, dispersion: 0.0026, synchronised: true },
  // Rear raised-pulpit 7.92 mm Parabellum MG 14.
  gunnerGuns: { rpm: 650, muzzleVelocity: 780, ammo: 500, damage: 10, dispersion: 0.003, synchronised: false },
  bombs: { count: 4, massKg: 25, blastRadius: 30, blastDamage: 100, releaseCooldown: 0.35 },

  maxPitchRate: 1.18,
  maxRollRate: 1.25,
  maxYawRate: 0.72,
  controlResponse: 5.2,
  controlRefSpeed: 36,
  controlLockSpeed: 68,
  pitchStability: 1.8,
  yawStability: 1.9,
  stallWingDrop: 2.3,
  maxG: 5.4,

  modelId: 'halberstadt-clii',
};
