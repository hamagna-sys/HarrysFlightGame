import type { AircraftSpec } from '../types';

/**
 * Mitsubishi A6M2 Zero (Model 21, 1940), with the 952 hp Nakajima Sakae 12 14-cylinder radial.
 *
 * Character: featherweight turn fighter with razor-sharp low-speed agility, low stall speed,
 * generous climb, and 20 mm wing cannons — balanced by a lower dive limit and lighter roll
 * stiffness at high speed.
 */
export const a6m2Zero: AircraftSpec = {
  id: 'a6m2-zero',
  name: 'A6M2 Zero',
  shortName: 'A6M2 Zero',
  description: 'Imperial Japanese carrier fighter with a 952 hp Sakae radial. Unmatched turn rate, crisp climb, and twin 20 mm cannons, but no armour — avoid high-speed dives and enemy guns.',
  year: 1940,
  era: 'WW2',
  tier: 2,
  nicheGrade: 'S',
  niche: 'Turn Fighter',
  planeType: 'Fighter',
  engineType: 'Radial',

  toughness: 0.85, // no armour or self-sealing tanks: light, but it burns
  mass: 2410,
  wingArea: 22.44,

  clAlpha: 5.2,
  stallAlpha: 0.29,
  cd0: 0.0152,
  inducedDragK: 0.052,
  sideForceCoef: 1.15,
  idleDrag: 0.018,

  enginePower: 710_000, // 952 hp Sakae 12
  staticThrust: 7_700,
  propEfficiency: 0.80,
  engineSpool: 2.5,
  propeller: {
    rotation: 1,
    torqueRoll: 0.22,
    slipstreamYaw: 0.14,
    pFactor: 0.8,
    gyroscopic: 0.05,
    referenceSpeed: 68,
    speedFade: 1.6,
    instructorCancel: 0.4,
  },

  wep: {
    powerBoost: 0.14,
    duration: 75,
    rechargeTime: 160,
    unlockAt: 0.3,
  },

  overspeed: {
    vne: 630 / 3.6,
    warnAt: 0.91,
    damageTime: 3.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [1.75, -1.68, -0.82],
    tail: [0, -0.58, 4.75],
    rollingFriction: 0.035,
    tailFriction: 0.045,
    tailUpSpeed: 28,
    maxSinkRate: 3.8,
    strikePoints: [
      [6.0, 0.16, 0.0], [-6.0, 0.16, 0.0], // wingtips
      [0, -1.41, -3.28], // propeller tip
      [0, 1.52, 4.62], // fin top
      [0, 1.0, 0.02], // canopy top
    ],
  },

  cruiseSpeed: 108, // ~390 km/h
  guns: { rpm: 500, muzzleVelocity: 640, ammo: 160, damage: 14.5, dispersion: 0.0028 },

  maxPitchRate: 1.55,
  maxRollRate: 2.3,
  maxYawRate: 0.72,
  controlResponse: 6.0,
  controlRefSpeed: 68,
  controlLockSpeed: 132,
  pitchStability: 1.85,
  yawStability: 2.0,
  stallWingDrop: 1.9,
  maxG: 8,

  modelId: 'a6m2-zero',
};
