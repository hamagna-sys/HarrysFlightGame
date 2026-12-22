import type { AircraftSpec } from '../types';

/**
 * Hannover CL.IIIa (1918), with the 180 hp Argus As.III six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 1,081 kg, wing area 32.7 m², span 11.70 m, length 7.58 m
 *   top speed ~165 km/h (103 mph) at SL, climb to 3,000 m in ~15 minutes (900 s)
 *   1 forward synchronised 7.92 mm Spandau + 1 rear Parabellum MG 14 on raised pulpit ring + 4×25 kg light bombs
 *
 * Character: Famous for its compact biplane tail (Doppeldecker-Leitwerk), which cut tail span
 * down to give the rear Parabellum gunner a remarkably wide firing arc and lent the CL.III
 * fighter-like agility for escort and trench-attack Schlachtstaffel work.
 */
export const hannoverCLIII: AircraftSpec = {
  id: 'hannover-cliii',
  name: 'Hannover CL.III',
  shortName: 'Hannover CL.III',
  description: 'German 1918 two-seat escort and ground-attack biplane with a 180 hp Argus As.III inline and signature biplane tail. Nimble as a fighter, with a clear rear firing arc for its Parabellum gunner and light bombs.',
  country: 'Germany',
  side: 'Central',
  year: 1918,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'A',
  niche: 'Two-Seat Escort / Attack',
  planeType: 'Attack',
  ww1Role: 'Ground Attack',
  engineType: 'Inline',
  toughness: 1.2,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 165 }],
    climb: { altitude: 3_000, seconds: 900 },
    source: '180 hp Argus As.III (CL.IIIa): 165 km/h (103 mph) at sea level, 3,000 m in 15 min (5,000 m in 34 min).',
  },
  mass: 1081,
  wingArea: 32.7,

  clAlpha: 4.3,
  stallAlpha: 0.27,
  cd0: 0.0480,
  inducedDragK: 0.078,
  sideForceCoef: 1.05,
  idleDrag: 0.015,

  enginePower: 134_200, // 180 hp (134 kW) Argus As.III
  staticThrust: 3_900,
  propEfficiency: 0.785,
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
    vne: 285 / 3.6, // 285 km/h indicated
    warnAt: 0.9,
    damageTime: 3.2,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.86, -1.50, -0.74],
    tail: [0, -0.56, 4.30],
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 15,
    maxSinkRate: 3.5,
    strikePoints: [
      [5.85, 1.04, -0.05], [-5.85, 1.04, -0.05], // upper wingtips
      [5.10, -0.34, 0.24], [-5.10, -0.34, 0.24], // lower wingtips
      [0, -1.20, -2.26], // propeller tip
      [0, 1.12, 4.78], // top of rudder
      [0, 1.04, -0.30], // top of upper wing
    ],
  },

  cruiseSpeed: 40, // ~144 km/h
  // Forward synchronised 7.92 mm LMG 08/15 Spandau.
  guns: { rpm: 500, muzzleVelocity: 780, ammo: 500, damage: 10, dispersion: 0.0026, synchronised: true },
  // Rear raised-pulpit 7.92 mm Parabellum MG 14 with wide biplane-tail field of fire.
  gunnerGuns: { rpm: 650, muzzleVelocity: 780, ammo: 500, damage: 10, dispersion: 0.003, synchronised: false },
  bombs: { count: 4, massKg: 25, blastRadius: 30, blastDamage: 100, releaseCooldown: 0.35 },

  maxPitchRate: 1.24,
  maxRollRate: 1.30,
  maxYawRate: 0.78,
  controlResponse: 5.4,
  controlRefSpeed: 35,
  controlLockSpeed: 68,
  pitchStability: 1.85,
  yawStability: 1.95,
  stallWingDrop: 2.2,
  maxG: 5.5,

  modelId: 'hannover-cliii',
};
