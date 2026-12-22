import type { AircraftSpec } from '../types';

/**
 * Martinsyde F.4 Buzzard (1918), with the 300 hp Hispano-Suiza 8Fb V8 inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 1,088 kg, wing area 29.7 m², span 9.98 m, length 7.77 m
 *   top speed ~233 km/h SL (~213 km/h at 4,572 m), stall ~77 km/h, ceiling ~7,300 m
 *   climb to 3,048 m (10,000 ft) in ~470 s (7 min 50 s)
 *   twin synchronised .303 Vickers machine guns (500 rounds each)
 *
 * Character: the fastest British fighter of the Great War and an outstanding high-speed
 * Boom & Zoom interceptor. Its 300 hp Hispano-Suiza V8 delivers tremendous acceleration,
 * climb rate, and top speed, backed by a clean, sturdy single-bay airframe capable of
 * blistering dives and crisp energy retention.
 */
export const martinsydeBuzzard: AircraftSpec = {
  id: 'martinsyde-buzzard',
  name: 'Martinsyde F.4 Buzzard',
  shortName: 'Buzzard',
  description:
    'Late-war British 300 hp Hispano-Suiza V8 interceptor — the fastest British fighter of WW1. Blistering speed, strong climb, and rock-solid high-speed diving.',
  country: 'Britain',
  side: 'Allies',
  year: 1918,
  era: 'WW1',
  tier: 4,
  nicheGrade: 'S',
  niche: 'Boom & Zoom',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',
  engineType: 'Inline',
  toughness: 1.25,

  historical: {
    topSpeed: [
      { altitude: 0, kmh: 233 },
      { altitude: 4_572, kmh: 213 },
    ],
    climb: { altitude: 3_048, seconds: 470 },
    source:
      '300 hp Hispano-Suiza 8Fb: 145 mph (233 km/h) at sea level, 132.5 mph (213 km/h) at 15,000 ft, 10,000 ft in 7 min 50 s.',
  },
  mass: 1088,
  wingArea: 29.7,

  clAlpha: 4.35,
  stallAlpha: 0.268,
  cd0: 0.0322,
  inducedDragK: 0.112,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 224_000, // 300 hp Hispano-Suiza 8Fb V8
  staticThrust: 4_750,
  propEfficiency: 0.78,
  engineSpool: 2.3,
  propeller: {
    rotation: 1, // direct-drive Hispano-Suiza 8Fb
    torqueRoll: 0.11,
    slipstreamYaw: 0.07,
    pFactor: 0.48,
    gyroscopic: 0.04,
    referenceSpeed: 48,
    speedFade: 1.6,
    instructorCancel: 0.5,
  },

  overspeed: {
    vne: 335 / 3.6, // strong late-war interceptor airframe
    warnAt: 0.9,
    damageTime: 4.2,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.84, -1.55, -0.78],
    tail: [0, -0.58, 4.52], // sits ~10.4° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 18,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.99, 1.13, 0.0], [-4.99, 1.13, 0.0], // upper wingtips
      [4.75, -0.22, 0.45], [-4.75, -0.22, 0.45], // lower wingtips
      [0, -1.18, -2.54], // propeller tip, pointing down
      [0, 1.08, 4.86], // top of rudder
      [0, 0.98, -0.25], // top of upper wing centre section
    ],
  },

  cruiseSpeed: 56, // ~202 km/h
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0021, synchronised: true },

  maxPitchRate: 1.28,
  maxRollRate: 1.48,
  maxYawRate: 0.72,
  controlResponse: 5.6,
  controlRefSpeed: 44,
  controlLockSpeed: 88,
  pitchStability: 2.1,
  yawStability: 2.2,
  stallWingDrop: 2.4,
  maxG: 7.2,

  modelId: 'martinsyde-buzzard',
};
