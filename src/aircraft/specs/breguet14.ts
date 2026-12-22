import type { AircraftSpec } from '../types';

/**
 * Breguet 14 B.2 (1917), with the 300 hp Renault 12Fe V12 inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 1,536 kg, wing area 47.5 m², span 14.36 m, length 8.87 m
 *   top speed ~184 km/h at sea level, stall ~73 km/h, ceiling ~5,800 m
 *   climb to 3,000 m in ~14 min 30 s (870 s)
 *   one forward synchronised .303 Vickers + twin .303 Lewis on rear Scarff ring + 8×25 kg bombs
 *
 * Character: the legendary French light day bomber and reconnaissance workhorse of 1917–1918,
 * pioneering an all-duralumin metal frame that could shrug off heavy punishment. Broad 14.36 m
 * wings lift eight 25 kg bombs on under-wing Michelin racks with brisk speed and forgiving low-speed
 * handling, while twin rear Lewis guns guard its squared-off tail.
 */
export const breguet14: AircraftSpec = {
  id: 'breguet-14',
  name: 'Breguet 14',
  shortName: 'Breguet 14',
  description: 'French 1917 light day bomber with a 300 hp Renault V12 and rugged duralumin frame. Carries eight 25 kg bombs on under-wing Michelin racks with a forward Vickers and twin-Lewis rear turret.',
  country: 'France',
  side: 'Allies',
  year: 1917,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'S',
  niche: 'Light Day Bomber',
  planeType: 'Attack',
  ww1Role: 'Ground Attack',
  engineType: 'Inline',
  toughness: 1.32, // rugged duralumin airframe structure
  protection: { engine: 1.12, fuel: 1.08 },

  historical: {
    topSpeed: [{ altitude: 0, kmh: 184 }],
    climb: { altitude: 3_000, seconds: 870 },
    source: '300 hp Renault 12Fe V12: 184 km/h at sea level, 3,000 m in 14 min 30 s (870 s).',
  },
  mass: 1536,
  wingArea: 47.5,

  clAlpha: 4.3,
  stallAlpha: 0.28,
  cd0: 0.0352,
  inducedDragK: 0.094,
  sideForceCoef: 1.05,
  idleDrag: 0.015,

  enginePower: 224_000, // 300 hp Renault 12Fe V12
  staticThrust: 5_100,
  propEfficiency: 0.695,
  engineSpool: 2.3,
  propeller: {
    rotation: -1, // Renault 12Fe spins anticlockwise seen from cockpit
    torqueRoll: 0.11,
    slipstreamYaw: 0.07,
    pFactor: 0.42,
    gyroscopic: 0.04,
    referenceSpeed: 38,
    speedFade: 1.8,
    instructorCancel: 0.55,
  },

  overspeed: {
    vne: 290 / 3.6, // 290 km/h indicated
    warnAt: 0.9,
    damageTime: 3.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [1.02, -1.72, -0.88],
    tail: [0, -0.62, 5.15],
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 15,
    maxSinkRate: 3.6,
    strikePoints: [
      [7.18, 1.24, -0.10], [-7.18, 1.24, -0.10], // upper wingtips
      [6.90, -0.22, 0.22], [-6.90, -0.22, 0.22], // lower wingtips
      [0, -1.28, -2.76], // propeller tip
      [0, 1.38, 5.65], // top of tall squared rudder
      [0, 1.24, -0.25], // top of upper wing
    ],
  },

  cruiseSpeed: 42, // ~151 km/h
  // Forward synchronised .303 Vickers (500 rounds).
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0025, synchronised: true },
  // Rear Scarff ring twin .303 Lewis guns (combined ~850 rpm, 600 rounds).
  gunnerGuns: { rpm: 850, muzzleVelocity: 745, ammo: 600, damage: 10, dispersion: 0.0032, synchronised: false },
  // Eight 25 kg bombs on under-wing Michelin racks.
  bombs: { count: 8, massKg: 25, blastRadius: 30, blastDamage: 100, releaseCooldown: 0.35 },

  maxPitchRate: 1.05,
  maxRollRate: 1.02,
  maxYawRate: 0.64,
  controlResponse: 4.6,
  controlRefSpeed: 34,
  controlLockSpeed: 68,
  pitchStability: 1.95,
  yawStability: 2.05,
  stallWingDrop: 1.8,
  maxG: 5.2,

  modelId: 'breguet-14',
};
