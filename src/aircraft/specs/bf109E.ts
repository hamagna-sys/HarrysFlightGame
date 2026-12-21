import type { AircraftSpec } from '../types';

/**
 * Messerschmitt Bf 109 E-3 "Emil" (1939), with the 1,126 hp Daimler-Benz DB 601A inverted V12.
 *
 * Character: supreme early-war energy fighter and climber. Light compact airframe, fuel-injected
 * DB 601A punch, hard-hitting 20 mm wing cannons, and leading-edge slats for high-alpha poise.
 */
export const bf109E: AircraftSpec = {
  id: 'bf109-e',
  name: 'Bf 109 E',
  shortName: 'Bf 109 E',
  description: 'German energy fighter with a fuel-injected DB 601A. Fastest climber of the Battle of Britain, armed with twin 20 mm wing cannons.',
  country: 'Germany',
  side: 'Axis',
  year: 1939,
  era: 'WW2',
  tier: 2,
  nicheGrade: 'S',
  niche: 'Energy Fighter',
  planeType: 'Fighter',
  engineType: 'Inline',

  protection: { crew: 1.25, fuel: 1.2, fireRisk: 0.55 }, // seat-back armour & protected tank behind pilot
  historical: {
    topSpeed: [{ altitude: 0, kmh: 467 }, { altitude: 4_800, kmh: 560 }],
    climb: { altitude: 6_000, seconds: 400 },
    turnSeconds: 20,
    source:
      'E-3: 290 mph at sea level in a US test of a captured aircraft at 1.3 ata; 555 to 570 km/h at 4,500 to 5,000 m. 6,000 m in 6.3 to 7.1 minutes by source. Circle of 18.9 s at sea level in German tests, 23 to 26 s by British estimates; 20 s is used.',
  },
  mass: 2505,
  wingArea: 16.17,

  clAlpha: 5.2,
  stallAlpha: 0.34, // automatic leading-edge slats let the wing fly to a higher angle
  cd0: 0.0221,
  inducedDragK: 0.066,
  highLiftDrag: 0.14, // fitted to the sustained turn time
  sideForceCoef: 1.15,
  idleDrag: 0.019,

  enginePower: 728_000, // 990 PS DB 601A at sea level
  criticalAltitude: 4_800, // DB 601A full-throttle height
  staticThrust: 9_800,
  propEfficiency: 0.71, // installed: propeller, cooling drag and climb rating, fitted to the climb time
  engineSpool: 2.6,
  propeller: {
    rotation: 1,
    torqueRoll: 0.26,
    slipstreamYaw: 0.17,
    pFactor: 0.9,
    gyroscopic: 0.04,
    referenceSpeed: 78,
    speedFade: 1.6,
    instructorCancel: 0.38,
  },

  wep: {
    powerBoost: 0.16,
    duration: 75,
    rechargeTime: 165,
    unlockAt: 0.3,
  },

  overspeed: {
    vne: 750 / 3.6,
    warnAt: 0.92,
    damageTime: 4.0,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [1.02, -1.66, -0.88],
    tail: [0, -0.405, 5.18],
    rollingFriction: 0.035,
    tailFriction: 0.045,
    tailUpSpeed: 32,
    maxSinkRate: 3.6,
    strikePoints: [
      [4.935, 0.15, 0.0], [-4.935, 0.15, 0.0], // wingtips
      [0, -1.42, -2.42], // propeller tip
      [0, 1.4, 5.06], // fin top
      [0, 0.93, 0.05], // canopy top
    ],
  },

  cruiseSpeed: 120, // ~432 km/h
  guns: { rpm: 520, muzzleVelocity: 700, ammo: 180, damage: 16, dispersion: 0.0026 },

  maxPitchRate: 1.42,
  maxRollRate: 2.45,
  maxYawRate: 0.65,
  controlResponse: 5.5,
  controlRefSpeed: 78,
  controlLockSpeed: 155,
  pitchStability: 2.1,
  yawStability: 2.2,
  stallWingDrop: 2.8,
  maxG: 8.5,

  modelId: 'bf109-e',
};
