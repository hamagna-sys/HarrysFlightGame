import type { AircraftSpec } from '../types';

/**
 * Royal Aircraft Factory S.E.5a (1917), with the 200 hp geared Hispano-Suiza 8b V8.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 886 kg, wing area 22.67 m², span 8.11 m, length 6.38 m
 *   top speed ~218 km/h, stall ~80 km/h, ceiling ~5,950 m
 *   (timed climb and sources: see `historical` below)
 *   one synchronised .303 Vickers on the nose + one .303 Lewis on the top wing
 *
 * Character: fast, rock-steady all-rounder. Nearly as fast and tough in a dive as the
 * SPAD XIII, but with more wing area and pronounced dihedral so it lands slower, turns a
 * touch tighter and holds a steadier aim. Mild inline-V8 torque (geared Hispano turns the
 * four-blade propeller anticlockwise seen from the cockpit).
 */
export const se5a: AircraftSpec = {
  id: 'se5a',
  name: 'Royal Aircraft Factory SE5a',
  shortName: 'SE5a',
  description: 'British biplane fighter with a 200 hp Hispano-Suiza V8. Fast, rock-steady gun platform and strong diver; Vickers plus a Lewis on the top wing.',
  country: 'Britain',
  side: 'Allies',
  year: 1917,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'S',
  niche: 'Energy Fighter',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',

  historical: {
    topSpeed: [{ altitude: 0, kmh: 218 }],
    climb: { altitude: 3_048, seconds: 655 },
    source:
      '200 hp Wolseley Viper. 10,000 ft in 10 min 50 s to 11 min.',
  },
  mass: 886,
  wingArea: 22.67,

  clAlpha: 4.35,
  stallAlpha: 0.27,
  cd0: 0.0337,
  inducedDragK: 0.118,
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 149_000, // 200 hp
  staticThrust: 3_370,
  propEfficiency: 0.79,
  engineSpool: 2.2,
  propeller: {
    rotation: -1, // geared Hispano-Suiza
    torqueRoll: 0.09,
    slipstreamYaw: 0.06,
    pFactor: 0.45,
    gyroscopic: 0.04,
    referenceSpeed: 45,
    speedFade: 1.5,
    instructorCancel: 0.5,
  },

  overspeed: {
    vne: 330 / 3.6, // strong airframe, famous diver
    warnAt: 0.9,
    damageTime: 4,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.76, -1.5, -0.58],
    tail: [0, -0.58, 3.72], // sits ~12° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 18,
    maxSinkRate: 3.3,
    strikePoints: [
      [4.055, 1.2, 0.1], [-4.055, 1.2, 0.1], // upper wingtips
      [4.055, -0.12, 0.5], [-4.055, -0.12, 0.5], // lower wingtips
      [0, -1.16, -2.14], // propeller tip, pointing down
      [0, 1.06, 4.02], // top of the rudder
      [0, 1.08, -0.25], // Lewis gun on upper wing
    ],
  },

  cruiseSpeed: 52, // ~187 km/h
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 450, damage: 10, dispersion: 0.0022 },

  maxPitchRate: 1.25,
  maxRollRate: 1.4,
  maxYawRate: 0.7,
  controlResponse: 5.5,
  controlRefSpeed: 42,
  controlLockSpeed: 84,
  pitchStability: 2.2, // famous steady gun platform
  yawStability: 2.3,
  stallWingDrop: 2.5,
  maxG: 7,

  modelId: 'se5a',
};
