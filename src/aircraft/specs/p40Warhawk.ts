import type { AircraftSpec } from '../types';

/**
 * Curtiss P-40E Warhawk (1941), with the 1,153 hp Allison V-1710-39 V12.
 *
 * Character: heavy, tough boom-and-zoom fighter with the highest dive limit, crispest
 * high-speed roll rate, and a devastating battery of six .50 cal M2 Brownings.
 */
export const p40Warhawk: AircraftSpec = {
  id: 'p40-warhawk',
  name: 'P-40E Warhawk',
  shortName: 'P-40 Warhawk',
  description: 'Rugged American fighter with an Allison V-1710. Heavy climber, but unbeatable in a high-speed dive with snappy roll and six .50 cals.',
  country: 'USA',
  side: 'Allies',
  year: 1941,
  era: 'WW2',
  tier: 2,
  nicheGrade: 'A',
  niche: 'Boom & Zoom',
  planeType: 'Fighter',
  engineType: 'Inline',

  toughness: 1.3, // rugged multi-spar airframe: famously hard to shoot down
  protection: { crew: 1.5, engine: 1.2, fuel: 1.4, fireRisk: 0.35 }, // pilot armour plate + self-sealing tanks
  historical: {
    topSpeed: [{ altitude: 4_572, kmh: 580 }],
    climb: { altitude: 4_572, seconds: 456 },
    turnSeconds: 19.5,
    source:
      'P-40E: 361 mph at 15,000 ft; initial climb 2,100 ft/min, about 7.6 minutes to 15,000 ft. Circle of 19.2 s, or a little under 20 s at 1 km, in Soviet tests as quoted in secondary sources.',
  },
  mass: 3756,
  wingArea: 21.92,

  clAlpha: 5.2,
  stallAlpha: 0.30,
  cd0: 0.0148,
  inducedDragK: 0.062,
  sideForceCoef: 1.2,
  idleDrag: 0.02,

  enginePower: 858_000, // 1,150 hp Allison V-1710-39
  criticalAltitude: 4_400, // Allison V-1710-39 critical altitude
  staticThrust: 10_900,
  propEfficiency: 0.64, // installed: propeller, cooling drag and climb rating, fitted to the climb time
  engineSpool: 2.5,
  propeller: {
    rotation: 1,
    torqueRoll: 0.25,
    slipstreamYaw: 0.16,
    pFactor: 0.9,
    gyroscopic: 0.04,
    referenceSpeed: 84,
    speedFade: 1.6,
    instructorCancel: 0.4,
  },

  wep: {
    powerBoost: 0.18,
    duration: 85,
    rechargeTime: 165,
    unlockAt: 0.3,
  },

  overspeed: {
    vne: 800 / 3.6,
    warnAt: 0.93,
    damageTime: 4.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [1.28, -1.74, -0.95],
    tail: [0, -0.56, 5.15],
    rollingFriction: 0.035,
    tailFriction: 0.045,
    tailUpSpeed: 34,
    maxSinkRate: 4.2,
    strikePoints: [
      [5.69, 0.21, 0.0], [-5.69, 0.21, 0.0], // wingtips
      [0, -1.46, -3.48], // propeller tip
      [0, 1.66, 4.86], // fin top
      [0, 0.98, 0.24], // canopy top
    ],
  },

  cruiseSpeed: 118, // ~425 km/h
  guns: { rpm: 650, muzzleVelocity: 880, ammo: 235, damage: 9.8, dispersion: 0.0032 },

  maxPitchRate: 1.22,
  maxRollRate: 2.85,
  maxYawRate: 0.65,
  controlResponse: 5.4,
  controlRefSpeed: 84,
  controlLockSpeed: 185,
  pitchStability: 2.1,
  yawStability: 2.3,
  stallWingDrop: 3.2,
  maxG: 9.0,

  modelId: 'p40-warhawk',
};
