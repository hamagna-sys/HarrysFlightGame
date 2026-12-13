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
  cd0: 0.029,
  inducedDragK: 0.06,
  sideForceCoef: 1.2,
  idleDrag: 0.025,

  enginePower: 1_600_000,
  staticThrust: 19_000,
  propEfficiency: 0.8,
  engineSpool: 2.5,
  propeller: {
    // Deliberately strong: this plane fights you when you pour on the power.
    rotation: 1,
    torqueRoll: 0.36,
    slipstreamYaw: 0.24,
    pFactor: 1.3,
    gyroscopic: 0.04,
    referenceSpeed: 80,
    speedFade: 1,
    instructorCancel: 0.15,
  },

  wep: {
    powerBoost: 0.18,
    duration: 90,
    rechargeTime: 180,
    unlockAt: 0.3,
  },
  airbrake: {
    dragCoef: 0.06,
    deployTime: 1.5,
  },
  overspeed: {
    vne: 760 / 3.6, // 760 km/h indicated
    warnAt: 0.93,
    damageTime: 4,
    recoveryRate: 0.15,
  },

  cruiseSpeed: 130,

  maxPitchRate: 1.3,
  maxRollRate: 2.6,
  maxYawRate: 0.6,
  controlResponse: 5,
  controlRefSpeed: 95,
  controlLockSpeed: 175,
  pitchStability: 2.0,
  yawStability: 2.5,
  stallWingDrop: 2.5,
  maxG: 9,

  modelId: 'placeholder-fighter',
};
