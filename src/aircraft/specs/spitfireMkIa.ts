import type { AircraftSpec } from '../types';

/**
 * Supermarine Spitfire Mk Ia (1939), with the 1,100 hp Rolls-Royce Merlin III V12.
 *
 * Character: iconic Battle of Britain all-rounder. Smooth elliptical wing gives graceful
 * turns and forgiving stalls, fast straight-line speed with 100-octane boost, and a
 * blistering 8-gun .303 Browning stream.
 */
export const spitfireMkIa: AircraftSpec = {
  id: 'spitfire-mk1a',
  name: 'Spitfire Mk Ia',
  shortName: 'Spitfire Mk Ia',
  description: 'British elliptic-wing fighter with a Rolls-Royce Merlin III. Graceful turning, strong speed on 100-octane boost, and eight .303 wing Brownings.',
  country: 'Britain',
  side: 'Allies',
  year: 1939,
  era: 'WW2',
  tier: 2,
  nicheGrade: 'S',
  niche: 'All-Rounder',
  planeType: 'Fighter',
  engineType: 'Inline',

  protection: { crew: 1.2, fuel: 1.15, fireRisk: 0.65 }, // cockpit armour & linatex-covered forward tank
  historical: {
    topSpeed: [{ altitude: 0, kmh: 460 }, { altitude: 5_760, kmh: 570 }],
    climb: { altitude: 6_096, seconds: 462 },
    turnSeconds: 18,
    source:
      'A&AEE trials of N.3171 with a constant-speed propeller at +6¼ lb boost: 283 mph at sea level, 354 mph at 18,900 ft. 20,000 ft in about 7.7 minutes. Circle of 18 to 18.5 s (R&M 2381, 1940).',
  },
  mass: 2624,
  wingArea: 22.48,

  clAlpha: 5.1,
  stallAlpha: 0.295,
  cd0: 0.0146,
  inducedDragK: 0.056,
  highLiftDrag: 0.12, // fitted to the sustained turn time
  sideForceCoef: 1.15,
  idleDrag: 0.018,

  enginePower: 656_000, // 880 hp Merlin III at sea level, +6¼ lb boost
  criticalAltitude: 5_500, // Merlin III full-throttle height
  staticThrust: 8_300,
  propEfficiency: 0.69, // installed: propeller, cooling drag and climb rating, fitted to the climb time
  engineSpool: 2.5,
  propeller: {
    rotation: 1,
    torqueRoll: 0.24,
    slipstreamYaw: 0.16,
    pFactor: 0.85,
    gyroscopic: 0.04,
    referenceSpeed: 74,
    speedFade: 1.6,
    instructorCancel: 0.4,
  },

  wep: {
    powerBoost: 0.18,
    duration: 80,
    rechargeTime: 165,
    unlockAt: 0.3,
  },

  overspeed: {
    vne: 725 / 3.6,
    warnAt: 0.92,
    damageTime: 4.0,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.88, -1.68, -0.95],
    tail: [0, -0.56, 4.78],
    rollingFriction: 0.035,
    tailFriction: 0.045,
    tailUpSpeed: 30,
    maxSinkRate: 3.8,
    strikePoints: [
      [5.615, 0.16, 0.0], [-5.615, 0.16, 0.0], // wingtips
      [0, -1.46, -3.32], // propeller tip
      [0, 1.44, 4.56], // fin top
      [0, 0.95, 0.22], // canopy top
    ],
  },

  cruiseSpeed: 118, // ~425 km/h
  guns: { rpm: 750, muzzleVelocity: 745, ammo: 300, damage: 6.0, dispersion: 0.0045 },

  maxPitchRate: 1.45,
  maxRollRate: 2.35,
  maxYawRate: 0.68,
  controlResponse: 5.8,
  controlRefSpeed: 74,
  controlLockSpeed: 158,
  pitchStability: 2.0,
  yawStability: 2.1,
  stallWingDrop: 1.8,
  maxG: 8.5,

  modelId: 'spitfire-mk1a',
};
