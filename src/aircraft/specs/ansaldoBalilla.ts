import type { AircraftSpec } from '../types';

/**
 * Ansaldo A.1 Balilla (1918), powered by the 220 hp SPA 6A inline-6 engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 885 kg, wing area 21.2 m², span 7.68 m, length 6.84 m
 *   top speed ~220 km/h SL, ceiling ~5,000 m
 *   climb to 3,000 m in ~510 s (8 min 30 s)
 *   twin synchronised .303 Vickers machine guns (500 rounds each)
 *
 * Character: compact, fast Italian thoroughbred interceptor built around the
 * Ansaldo triangular-section plywood fuselage. High speed, crisp diving
 * strength, and clean energy retention, trading tight sustained turn rate for
 * blistering straight-line acceleration and dive performance.
 */
export const ansaldoBalilla: AircraftSpec = {
  id: 'ansaldo-balilla',
  name: 'Ansaldo A.1 Balilla',
  shortName: 'Balilla',
  description:
    'Compact 1918 Italian speed interceptor powered by a 220 hp SPA 6A inline-6. Sleek varnished-plywood triangular fuselage, brisk top speed, and strong diving structure.',
  country: 'Italy',
  side: 'Allies',
  year: 1918,
  era: 'WW1',
  tier: 4,
  nicheGrade: 'A',
  niche: 'Speed Interceptor',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Interceptor',
  engineType: 'Inline',
  toughness: 1.2,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 220 }],
    climb: { altitude: 3_000, seconds: 510 },
    source:
      '220 hp SPA 6A inline-6: 220 km/h at sea level, 3,000 m in 8 min 30 s (510 s); loaded mass 885 kg, wing area 21.2 m².',
  },
  mass: 885,
  wingArea: 21.2,

  clAlpha: 4.3,
  stallAlpha: 0.26,
  cd0: 0.0398,
  inducedDragK: 0.106,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 164_000, // 220 hp SPA 6A inline-6
  staticThrust: 4_050,
  propEfficiency: 0.79,
  engineSpool: 2.3,
  propeller: {
    rotation: 1, // direct-drive SPA 6A inline-6
    torqueRoll: 0.1,
    slipstreamYaw: 0.07,
    pFactor: 0.48,
    gyroscopic: 0.04,
    referenceSpeed: 46,
    speedFade: 1.5,
    instructorCancel: 0.45,
  },

  overspeed: {
    vne: 335 / 3.6, // very strong plywood-skinned diving airframe
    warnAt: 0.9,
    damageTime: 4.2,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.76, -1.50, -0.62],
    tail: [0, -0.58, 3.92], // sits ~11.4° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 19,
    maxSinkRate: 3.3,
    strikePoints: [
      [3.84, 0.98, 0.10], [-3.84, 0.98, 0.10], // upper wingtips
      [3.38, -0.29, 0.42], [-3.38, -0.29, 0.42], // lower wingtips
      [0, -1.16, -2.26], // propeller tip, pointing down
      [0, 1.04, 4.24], // top of rudder
      [0, 0.90, -0.10], // top of upper wing centre section
    ],
  },

  cruiseSpeed: 54, // ~195 km/h
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0023, synchronised: true },

  maxPitchRate: 1.24,
  maxRollRate: 1.46,
  maxYawRate: 0.68,
  controlResponse: 5.4,
  controlRefSpeed: 44,
  controlLockSpeed: 88,
  pitchStability: 2.05,
  yawStability: 2.2,
  stallWingDrop: 3.4,
  maxG: 7.2,

  modelId: 'ansaldo-balilla',
};
