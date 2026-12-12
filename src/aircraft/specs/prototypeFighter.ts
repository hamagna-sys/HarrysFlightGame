import type { AircraftSpec } from '../types';

/**
 * Placeholder single-engine piston fighter used while the game is being built.
 * Roughly mid-era performance: ~150 km/h stall, ~530 km/h top speed at low level.
 */
export const prototypeFighter: AircraftSpec = {
  id: 'prototype-fighter',
  name: 'Prototype Fighter',
  description: 'Placeholder piston fighter for testing the flight model.',

  mass: 3400,
  wingArea: 22,

  clAlpha: 5.0,
  stallAlpha: 0.27,
  cd0: 0.021,
  inducedDragK: 0.06,
  sideForceCoef: 1.2,

  enginePower: 1_150_000,
  staticThrust: 14_000,
  propEfficiency: 0.8,
  engineSpool: 1.5,

  maxPitchRate: 1.3,
  maxRollRate: 3.2,
  maxYawRate: 0.55,
  controlResponse: 5,
  controlRefSpeed: 95,
  controlLockSpeed: 175,
  pitchStability: 2.0,
  yawStability: 2.5,
  stallWingDrop: 2.5,
  maxG: 9,

  cockpitEye: [0, 0.82, -0.05],
  colors: {
    top: 0x5b6b45,
    bottom: 0xa9b4b8,
    accent: 0xc9a227,
    canopyFrame: 0x3c4630,
  },
};
