import type { AircraftSpec } from '../types';

/**
 * Salmson 2A2 (1917), with the 260 hp Salmson 9Z water-cooled 9-cylinder radial engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 1,290 kg, wing area 37.27 m², span 11.75 m, length 8.50 m
 *   top speed ~188 km/h at sea level, stall ~77 km/h, ceiling ~6,250 m
 *   climb to 3,000 m in ~11 min 30 s (690 s)
 *   one forward synchronised .303 Vickers + twin .303 Lewis on rear Scarff ring + 4×25 kg bombs
 *
 * Character: France's premier late-war reconnaissance workhorse, flown widely by both the
 * Aéronautique Militaire and the US Air Service. Fast, rugged, and nimble for a two-seater,
 * its water-cooled 9-cylinder radial gave it brisk climb and high-altitude stamina while a
 * twin-Lewis rear turret deterred enemy scouts.
 */
export const salmson2A2: AircraftSpec = {
  id: 'salmson-2a2',
  name: 'Salmson 2A2',
  shortName: 'Salmson 2A2',
  description: 'French 1917 armed reconnaissance biplane with a 260 hp Salmson 9Z water-cooled radial. Fast and steady at altitude, pairing a forward Vickers and light bombs with a twin-Lewis rear turret.',
  country: 'France',
  side: 'Allies',
  year: 1917,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'A',
  niche: 'Fast Armed Recon',
  planeType: 'Recon',
  ww1Role: 'Army Cooperation',
  engineType: 'Radial',
  toughness: 1.2,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 188 }],
    climb: { altitude: 3_000, seconds: 690 },
    source: '260 hp Salmson 9Z water-cooled radial: 188 km/h at sea level, 3,000 m in 11 min 30 s (690 s).',
  },
  mass: 1290,
  wingArea: 37.27,

  clAlpha: 4.25,
  stallAlpha: 0.27,
  cd0: 0.0404,
  inducedDragK: 0.084,
  sideForceCoef: 1.05,
  idleDrag: 0.015,

  enginePower: 194_000, // 260 hp Salmson 9Z water-cooled radial
  staticThrust: 4_920,
  propEfficiency: 0.75,
  engineSpool: 2.5,
  propeller: {
    rotation: 1,
    torqueRoll: 0.12,
    slipstreamYaw: 0.07,
    pFactor: 0.45,
    gyroscopic: 0.05,
    referenceSpeed: 39,
    speedFade: 1.8,
    instructorCancel: 0.5,
  },

  overspeed: {
    vne: 305 / 3.6, // 305 km/h indicated
    warnAt: 0.9,
    damageTime: 3.4,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.92, -1.58, -0.82],
    tail: [0, -0.58, 5.05],
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 16,
    maxSinkRate: 3.5,
    strikePoints: [
      [5.875, 1.14, -0.10], [-5.875, 1.14, -0.10], // upper wingtips
      [5.72, -0.20, 0.20], [-5.72, -0.20, 0.20], // lower wingtips
      [0, -1.24, -2.54], // propeller tip
      [0, 1.18, 5.55], // top of rudder
      [0, 1.14, -0.25], // top of upper wing
    ],
  },

  cruiseSpeed: 44, // ~158 km/h
  // Forward synchronised .303 Vickers (500 rounds).
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0025, synchronised: true },
  // Rear Scarff ring twin .303 Lewis guns (combined ~850 rpm, 600 rounds).
  gunnerGuns: { rpm: 850, muzzleVelocity: 745, ammo: 600, damage: 10, dispersion: 0.0032, synchronised: false },
  // Four 25 kg light bombs on under-wing racks.
  bombs: { count: 4, massKg: 25, blastRadius: 30, blastDamage: 100, releaseCooldown: 0.35 },

  maxPitchRate: 1.12,
  maxRollRate: 1.18,
  maxYawRate: 0.68,
  controlResponse: 5.0,
  controlRefSpeed: 37,
  controlLockSpeed: 72,
  pitchStability: 1.85,
  yawStability: 1.95,
  stallWingDrop: 2.0,
  maxG: 5.4,

  modelId: 'salmson-2a2',
};
