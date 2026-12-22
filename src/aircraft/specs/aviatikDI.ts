import type { AircraftSpec } from '../types';

/**
 * Aviatik (Berg) D.I (1917), powered by the 200 hp (149 kW) Austro-Daimler six-cylinder inline.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 852 kg, wing area 21.8 m², span 8.00 m, length 6.86 m
 *   top speed ~185 km/h SL, climb to 3,000 m in ~11 min 30 s (690 s), ceiling ~6,200 m
 *   two synchronised 8 mm Schwarzlose M.07/12 machine guns, 500 rounds each
 *
 * Character: classic Austro-Hungarian "Berg" fighter with a compact 8.00 m span and sleek
 * streamlined fuselage. Fast-rolling, nimble energy fighter with crisp handling and strong
 * speed for a 1917 inline biplane.
 */
export const aviatikDI: AircraftSpec = {
  id: 'aviatik-di',
  name: 'Aviatik D.I "Berg"',
  shortName: 'Aviatik D.I',
  description:
    'Compact Austro-Hungarian "Berg" fighter with a 200 hp Austro-Daimler inline engine and autumn-camo wings. Crisp roll rate and lively energy-fighting agility.',
  country: 'Austria-Hungary',
  side: 'Central',
  year: 1917,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'A',
  niche: 'Agile Energy Fighter',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',
  engineType: 'Inline',

  toughness: 1.1, // sturdy Austro-Hungarian braced wood-and-fabric fighter
  historical: {
    topSpeed: [{ altitude: 0, kmh: 185 }],
    climb: { altitude: 3_000, seconds: 690 },
    source:
      'Aviatik D.I "Berg" with 200 hp Austro-Daimler inline-6: ~185 km/h at sea level, 3,000 m in 11 min 30 s (690 s).',
  },
  mass: 852,
  wingArea: 21.8,

  // Compact 8.00 m span, 21.8 m² area: clean cruise/top speed with energetic manoeuvring.
  clAlpha: 4.35,
  stallAlpha: 0.295,
  cd0: 0.0558,
  inducedDragK: 0.082,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 149_000, // 200 hp Austro-Daimler 6-cyl inline (naturally aspirated)
  staticThrust: 3_100,
  propEfficiency: 0.78,
  engineSpool: 2.35,
  propeller: {
    rotation: 1, // direct-drive Austro-Daimler inline-6
    torqueRoll: 0.11,
    slipstreamYaw: 0.07,
    pFactor: 0.44,
    gyroscopic: 0.05, // inline engine
    referenceSpeed: 39,
    speedFade: 1.5,
    instructorCancel: 0.45,
  },

  overspeed: {
    vne: 300 / 3.6, // solid braced Berg airframe
    warnAt: 0.9,
    damageTime: 3.2,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.76, -1.47, -0.62],
    tail: [0, -0.52, 4.06], // sits ~11.5° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 17,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.00, 0.96, 0.05], [-4.00, 0.96, 0.05], // upper wingtips
      [3.61, -0.32, 0.42], [-3.61, -0.32, 0.42], // lower wingtips
      [0, -1.16, -2.08], // propeller tip, pointing down
      [0, 0.96, 4.72], // top of the rounded rudder
      [0, 1.00, 0.0], // top of the upper wing
    ],
  },

  cruiseSpeed: 45, // ~162 km/h
  guns: { rpm: 480, muzzleVelocity: 790, ammo: 500, damage: 10, dispersion: 0.0025 },

  maxPitchRate: 1.52,
  maxRollRate: 1.72, // compact 8.0 m wingspan gives rapid roll response
  maxYawRate: 0.85,
  controlResponse: 5.9,
  controlRefSpeed: 36,
  controlLockSpeed: 76,
  pitchStability: 1.85,
  yawStability: 1.95,
  stallWingDrop: 2.0,
  maxG: 6.9,

  modelId: 'aviatik-di',
};
