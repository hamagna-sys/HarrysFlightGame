import type { AircraftSpec } from '../types';

/**
 * Junkers D.I (1918), with the 185 hp BMW IIIa six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 834 kg, wing area 14.8 m² (thick cantilever low-wing), span 9.00 m, length 7.25 m
 *   top speed ~220-225 km/h (140 mph), stall ~90 km/h, ceiling ~6,000 m
 *   (timed climb and sources: see `historical` below)
 *   two synchronised 7.92 mm LMG 08/15 "Spandau" machine guns, 500 rounds each
 *
 * Character: the world's first all-metal low-wing fighter. Clean cantilever wing with zero
 * struts or wires makes it the fastest WW1 fighter in the game and an unstoppable diver,
 * with a crystal-clear overhead cockpit view — though its heavier wing loading means wider
 * turns and a faster landing speed than the fabric biplanes.
 */
export const junkersDI: AircraftSpec = {
  id: 'junkers-di',
  name: 'Junkers D.I',
  shortName: 'Junkers D.I',
  description: 'German 1918 all-metal low-wing monoplane with a 185 hp BMW inline. Clean, blisteringly fast and super strong in a dive.',
  country: 'Germany',
  side: 'Central',
  year: 1918,
  era: 'WW1',
  tier: 4,
  nicheGrade: 'B',
  niche: 'All-Metal Boom & Zoom',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Interceptor',

  toughness: 1.3, // all-metal corrugated duralumin: very hard to shoot apart
  historical: {
    topSpeed: [{ altitude: 0, kmh: 221 }],
    climb: { altitude: 1_000, seconds: 170 },
    source:
      '185 hp BMW IIIa version. Climb and speed figures for the type disagree widely by engine; treat as an estimate.',
  },
  mass: 834,
  wingArea: 14.8,

  clAlpha: 4.5,
  stallAlpha: 0.315,
  cd0: 0.0458, // clean cantilever monoplane: zero struts or bracing wires
  inducedDragK: 0.095,
  sideForceCoef: 1.0,
  idleDrag: 0.014,

  enginePower: 138_000, // 185 hp BMW IIIa
  staticThrust: 3_080,
  propEfficiency: 0.80,
  engineSpool: 2.2,
  propeller: {
    rotation: 1, // direct-drive BMW IIIa
    torqueRoll: 0.11,
    slipstreamYaw: 0.07,
    pFactor: 0.45,
    gyroscopic: 0.05,
    referenceSpeed: 46,
    speedFade: 1.5,
    instructorCancel: 0.45,
  },

  overspeed: {
    vne: 345 / 3.6, // all-metal corrugated cantilever airframe: toughest diver of WW1
    warnAt: 0.9,
    damageTime: 4.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.86, -1.52, -0.60],
    tail: [0, -0.54, 4.20], // sits ~11.5° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 19,
    maxSinkRate: 3.5,
    strikePoints: [
      [4.50, -0.05, 0.1], [-4.50, -0.05, 0.1], // low wingtips
      [0, -1.20, -2.32], // propeller tip, pointing down
      [0, 0.96, 4.65], // top of the rudder
      [0, 0.50, 0.0], // top of fuselage
    ],
  },

  cruiseSpeed: 54, // ~195 km/h
  guns: { rpm: 500, muzzleVelocity: 800, ammo: 500, damage: 10, dispersion: 0.0023 },

  maxPitchRate: 1.3,
  maxRollRate: 1.55,
  maxYawRate: 0.75,
  controlResponse: 5.5,
  controlRefSpeed: 44,
  controlLockSpeed: 88,
  pitchStability: 2.0,
  yawStability: 1.9,
  stallWingDrop: 2.6,
  maxG: 7.5,

  modelId: 'junkers-di',
};
