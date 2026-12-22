import type { AircraftSpec } from '../types';

/**
 * Sopwith 1½ Strutter (1916), with the 130 hp Clerget 9B nine-cylinder rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 975 kg, wing area 32.1 m², span 10.21 m, length 7.70 m
 *   top speed ~161 km/h (100 mph) at sea level, stall ~72 km/h, ceiling ~4,700 m
 *   climb to 6,500 ft (1,981 m) in 9 min 10 s (550 s)
 *   one forward synchronised .303 Vickers (500 rds) + one rear Scarff-ring .303 Lewis (485 rds) + 4×25 kg bombs
 *
 * Character: the first British aircraft built with a synchronised forward-firing machine gun
 * and a versatile two-seat fighter, reconnaissance, and light bomber workhorse. Lightly loaded
 * and pleasant to fly for a two-seater, with classic Clerget rotary torque and a signature
 * W-shaped "1½" centre-section strut arrangement.
 */
export const sopwithStrutter: AircraftSpec = {
  id: 'sopwith-strutter',
  name: 'Sopwith 1½ Strutter',
  shortName: '1½ Strutter',
  description: 'British 1916 two-seat recon and light bomber with a 130 hp Clerget rotary. Britain\'s first synchronised-gun aircraft, named for its signature W-shaped centre-section struts.',
  country: 'Britain',
  side: 'Allies',
  year: 1916,
  era: 'WW1',
  tier: 2,
  nicheGrade: 'A',
  niche: 'Two-Seat Recon / Bomber',
  planeType: 'Recon',
  ww1Role: 'Fighter-Recon',
  engineType: 'Rotary',
  toughness: 1.1,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 161 }],
    climb: { altitude: 1_981, seconds: 550 },
    source: '130 hp Clerget 9B: 100 mph (161 km/h) at sea level, 6,500 ft (1,981 m) in 9 min 10 s.',
  },
  mass: 975,
  wingArea: 32.1,

  clAlpha: 4.25,
  stallAlpha: 0.275,
  cd0: 0.0398,
  inducedDragK: 0.078,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 97_000, // 130 hp Clerget 9B rotary
  staticThrust: 3_550,
  propEfficiency: 0.825,
  engineSpool: 3.0,
  propeller: {
    // Clerget 9B rotary turns clockwise seen from the cockpit; longer airframe tames the precession compared to the Camel.
    rotation: 1,
    torqueRoll: 0.18,
    slipstreamYaw: 0.10,
    pFactor: 0.56,
    gyroscopic: 0.15,
    referenceSpeed: 36,
    speedFade: 1.3,
    instructorCancel: 0.42,
    turnBias: 0.16,
  },

  overspeed: {
    vne: 265 / 3.6, // 265 km/h indicated
    warnAt: 0.9,
    damageTime: 3.2,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.84, -1.52, -0.82],
    tail: [0, -0.58, 4.55],
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 15,
    maxSinkRate: 3.4,
    strikePoints: [
      [5.105, 1.35, -0.40], [-5.105, 1.35, -0.40], // upper wingtips
      [5.105, -0.22, 0.16], [-5.105, -0.22, 0.16], // lower wingtips
      [0, -1.20, -2.42], // propeller tip
      [0, 0.96, 5.20], // top of rudder
      [0, 1.20, -0.40], // top of upper wing centre section
    ],
  },

  cruiseSpeed: 39, // ~140 km/h
  // Forward synchronised .303 Vickers (500 rounds).
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0025, synchronised: true },
  // Rear Scarff-ring .303 Lewis (550 rpm, 485 rounds / five 97-round drums).
  gunnerGuns: { rpm: 550, muzzleVelocity: 745, ammo: 485, damage: 10, dispersion: 0.0032, synchronised: false },
  bombs: { count: 4, massKg: 25, blastRadius: 30, blastDamage: 100, releaseCooldown: 0.35 },

  maxPitchRate: 1.18,
  maxRollRate: 1.22,
  maxYawRate: 0.72,
  controlResponse: 5.0,
  controlRefSpeed: 33,
  controlLockSpeed: 64,
  pitchStability: 1.85,
  yawStability: 1.9,
  stallWingDrop: 2.0,
  maxG: 5.2,

  modelId: 'sopwith-strutter',
};
