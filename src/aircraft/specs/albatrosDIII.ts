import type { AircraftSpec } from '../types';

/**
 * Albatros D.III (1917), with the 160 hp Mercedes D.III six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 886 kg, wing area 20.5 m², span 9.05 m (lower 8.75 m), length 7.33 m
 *   top speed ~175 km/h SL, stall ~79 km/h, climb to 3,000 m in ~12 min (720 s)
 *   two synchronised 7.92 mm LMG 08/15 "Spandau" machine guns, 500 rounds each
 *
 * Character: the iconic "Bloody April" fighter of Spring 1917. Lighter and livelier
 * than the later D.V, with a flat-sided varnished plywood fuselage, narrow-chord
 * sesquiplane lower wing and V-struts. Superb all-round climb, speed, and firepower
 * for 1917, balanced by its notorious single-spar lower-wing weakness in steep dives.
 */
export const albatrosDIII: AircraftSpec = {
  id: 'albatros-diii',
  name: 'Albatros D.III',
  shortName: 'Albatros D.III',
  description:
    'The "Bloody April" 1917 German sesquiplane fighter with a 160 hp Mercedes inline-6 and twin Spandaus. Agile, well-armed all-rounder — just mind the lower wing in steep dives.',
  country: 'Germany',
  side: 'Central',
  year: 1917,
  era: 'WW1',
  tier: 2,
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',
  engineType: 'Inline',
  niche: 'All-Rounder',
  nicheGrade: 'S',

  toughness: 1.0, // semi-monocoque plywood body, but vulnerable single-spar lower wing
  historical: {
    topSpeed: [{ altitude: 0, kmh: 175 }],
    climb: { altitude: 3_000, seconds: 720 },
    source:
      '175 km/h at sea level and 3,000 m in 12 minutes (720 s) with the 160 hp Mercedes D.III.',
  },
  mass: 886,
  wingArea: 20.5,

  clAlpha: 4.45,
  stallAlpha: 0.29,
  cd0: 0.0596,
  inducedDragK: 0.056,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 119_300, // 160 hp (119.3 kW) Mercedes D.III
  staticThrust: 3_400,
  propEfficiency: 0.80,
  engineSpool: 2.2,
  propeller: {
    rotation: 1, // direct-drive Mercedes D.III
    torqueRoll: 0.10,
    slipstreamYaw: 0.065,
    pFactor: 0.42,
    gyroscopic: 0.05,
    referenceSpeed: 40,
    speedFade: 1.5,
    instructorCancel: 0.45,
  },

  overspeed: {
    vne: 270 / 3.6, // famous single-spar lower-wing weakness in prolonged steep dives
    warnAt: 0.9,
    damageTime: 3,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.78, -1.51, -0.60],
    tail: [0, -0.55, 4.18], // sits ~11.4° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 17,
    maxSinkRate: 3.3,
    strikePoints: [
      [4.525, 0.89, 0.05], [-4.525, 0.89, 0.05], // upper wingtips
      [4.375, -0.28, 0.38], [-4.375, -0.28, 0.38], // lower wingtips
      [0, -1.21, -2.14], // propeller tip, pointing down
      [0, 1.06, 4.45], // top of the fin/rudder
      [0, 0.93, 0], // top of the upper wing
    ],
  },

  cruiseSpeed: 44, // ~158 km/h
  guns: { rpm: 500, muzzleVelocity: 800, ammo: 500, damage: 10, dispersion: 0.0025 },

  maxPitchRate: 1.38,
  maxRollRate: 1.50,
  maxYawRate: 0.72,
  controlResponse: 5.4,
  controlRefSpeed: 39,
  controlLockSpeed: 76,
  pitchStability: 1.9,
  yawStability: 2.0,
  stallWingDrop: 3.0,
  maxG: 6.5,

  modelId: 'albatros-diii',
};
