import type { AircraftSpec } from '../types';

/**
 * Sopwith Triplane (1917), with the 130 hp Clerget 9B nine-cylinder rotary.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 642 kg, wing area 21.46 m² (three narrow wings), span 8.08 m, length 5.73 m
 *   top speed ~187 km/h (116 mph), stall ~74 km/h, ceiling ~6,250 m
 *   (timed climb and sources: see `historical` below)
 *   one synchronised .303 Vickers machine gun, 500 rounds
 *
 * Character: the British triplane that inspired the Fokker Dr.I. Faster than the Dr.I
 * with a superb climb and famously light, pleasant handling — none of the Camel's nasty
 * snap-spin, though its single Vickers means lighter firepower.
 */
export const sopwithTriplane: AircraftSpec = {
  id: 'sopwith-triplane',
  name: 'Sopwith Triplane',
  shortName: 'Sopwith Triplane',
  description: 'British triplane with a 130 hp Clerget rotary and one Vickers gun. Faster than the Dr.I, climbs like a rocket, and a joy to turn.',
  country: 'Britain',
  side: 'Allies',
  year: 1917,
  era: 'WW1',
  tier: 2,
  nicheGrade: 'A',
  niche: 'Climb Interceptor',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Interceptor',

  historical: {
    topSpeed: [{ altitude: 0, kmh: 188 }],
    climb: { altitude: 3_048, seconds: 680 },
    source:
      '130 hp Clerget. 10,000 ft in 10 min 35 s to 11 min 50 s by source.',
  },
  mass: 642,
  wingArea: 21.46,

  clAlpha: 4.1,
  stallAlpha: 0.29,
  cd0: 0.0368,
  inducedDragK: 0.085, // three high-aspect narrow wings: superb climb and turn energy
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 97_000, // 130 hp
  staticThrust: 2_330,
  propEfficiency: 0.79,
  engineSpool: 3.0,
  propeller: {
    rotation: 1, // Clerget 9B turns clockwise seen from the cockpit
    torqueRoll: 0.24,
    slipstreamYaw: 0.13,
    pFactor: 0.7,
    gyroscopic: 0.17,
    referenceSpeed: 38,
    speedFade: 1.0,
    instructorCancel: 0.35,
    turnBias: 0.2,
  },

  overspeed: {
    vne: 270 / 3.6,
    warnAt: 0.9,
    damageTime: 3.0,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.74, -1.44, -0.50],
    tail: [0, -0.54, 3.40], // sits ~12.8° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 15,
    maxSinkRate: 3.5,
    strikePoints: [
      [4.04, 1.26, -0.28], [-4.04, 1.26, -0.28], // upper wingtips
      [4.04, -0.40, 0.38], [-4.04, -0.40, 0.38], // lower wingtips
      [0, -1.17, -1.80], // propeller tip, pointing down
      [0, 0.90, 3.72], // top of the rudder
      [0, 1.30, -0.28], // top of upper wing
    ],
  },

  cruiseSpeed: 45, // ~162 km/h
  guns: { rpm: 520, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0024 },

  maxPitchRate: 1.5,
  maxRollRate: 1.6,
  maxYawRate: 0.95,
  controlResponse: 6.0,
  controlRefSpeed: 35,
  controlLockSpeed: 66,
  pitchStability: 1.7,
  yawStability: 1.7,
  stallWingDrop: 2.0,
  maxG: 6,

  modelId: 'sopwith-triplane',
};
