import type { AircraftSpec } from '../types';

/**
 * Siemens-Schuckert D.III (1918), with the 160 hp Siemens-Halske Sh.III 11-cylinder
 * counter-rotating bi-rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 725 kg, wing area 18.8 m², span 8.43 m, length 5.70 m
 *   top speed ~180 km/h SL, ceiling ~8,000 m
 *   phenomenal climb: 3,000 m in ~390 s (6 min 30 s) — fastest climber of WW1
 *   twin synchronised 7.92 mm LMG 08/15 "Spandau" machine guns, 500 rounds each
 *
 * Character: short, stubby, barrel-chested high-altitude interceptor. Its unique
 * counter-rotating bi-rotary engine spun the cylinders and huge 4-blade propeller in
 * opposite directions at 900 rpm each, cancelling almost all rotary torque and
 * gyroscopic precession while giving extraordinary climb rate and altitude performance.
 * Four ailerons (upper and lower wings) provide crisp, rapid roll authority.
 */
export const siemensSchuckertDIII: AircraftSpec = {
  id: 'siemens-schuckert-diii',
  name: 'Siemens-Schuckert D.III',
  shortName: 'SSW D.III',
  description:
    'Stubby 1918 German interceptor with a counter-rotating 160 hp bi-rotary and huge 4-blade propeller. Fastest climber of WW1, nimble with 4 ailerons and minimal rotary torque.',
  country: 'Germany',
  side: 'Central',
  year: 1918,
  era: 'WW1',
  tier: 4,
  nicheGrade: 'S',
  niche: 'Interceptor Climber',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Interceptor',
  engineType: 'Rotary',

  toughness: 1.05, // compact circular plywood monocoque fuselage
  historical: {
    topSpeed: [{ altitude: 0, kmh: 180 }],
    climb: { altitude: 3_000, seconds: 390 },
    source:
      '160 hp Siemens-Halske Sh.III counter-rotating bi-rotary: ~180 km/h SL, 3,000 m in ~6.5 min (390 s), 6,000 m in ~17 min, ceiling ~8,000 m.',
  },
  mass: 725,
  wingArea: 18.8,

  clAlpha: 4.3,
  stallAlpha: 0.30,
  cd0: 0.0660, // wide barrel fuselage, huge 4-blade prop & tall undercarriage
  inducedDragK: 0.060, // clean single-bay wings with strong climb efficiency
  sideForceCoef: 1.05,
  idleDrag: 0.017,

  enginePower: 119_300, // 160 hp Siemens-Halske Sh.III
  criticalAltitude: 1_250, // overcompressed high-altitude rotary held rated power into lower altitude band
  staticThrust: 3_780, // massive 2.8 m 4-blade slow-turning geared/bi-rotary propeller
  propEfficiency: 0.85,
  engineSpool: 2.8,
  propeller: {
    rotation: -1, // prop and cylinders counter-rotated, cancelling nearly all net torque/gyro
    torqueRoll: 0.05,
    slipstreamYaw: 0.06,
    pFactor: 0.35,
    gyroscopic: 0.04,
    referenceSpeed: 38,
    speedFade: 1.5,
    instructorCancel: 0.5,
    turnBias: 0.03,
  },

  overspeed: {
    vne: 275 / 3.6, // strong monocoque fuselage and braced single-bay wings
    warnAt: 0.9,
    damageTime: 3.2,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.80, -1.58, -0.58], // tall gear legs to clear the huge 2.8 m 4-blade prop (22 cm level clearance)
    tail: [0, -0.60, 3.22], // sits ~14.5° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 15,
    maxSinkRate: 3.5,
    strikePoints: [
      [4.215, 1.05, -0.05], [-4.215, 1.05, -0.05], // upper wingtips
      [4.02, -0.25, 0.25], [-4.02, -0.25, 0.25], // lower wingtips
      [0, -1.36, -1.72], // bottom tip of the huge 2.8 m 4-blade prop
      [0, 1.18, 3.55], // top of the rudder
      [0, 1.10, -0.05], // top of upper wing
    ],
  },

  cruiseSpeed: 44, // ~158 km/h
  guns: { rpm: 500, muzzleVelocity: 800, ammo: 500, damage: 10, dispersion: 0.0025, synchronised: true },

  maxPitchRate: 1.55,
  maxRollRate: 1.75, // 4 ailerons (upper + lower wings) for snappy roll response
  maxYawRate: 0.90,
  controlResponse: 6.0,
  controlRefSpeed: 34,
  controlLockSpeed: 68,
  pitchStability: 1.7,
  yawStability: 1.6,
  stallWingDrop: 1.8,
  maxG: 7.0,

  modelId: 'siemens-schuckert-diii',
};
