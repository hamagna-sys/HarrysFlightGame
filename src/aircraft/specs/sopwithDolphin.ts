import type { AircraftSpec } from '../types';

/**
 * Sopwith 5F.1 Dolphin (1918), with the 200 hp geared Hispano-Suiza 8B V8.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 862 kg, wing area 24.46 m² (two-bay, negative stagger), span 9.91 m, length 6.78 m
 *   top speed ~208-211 km/h (130 mph), stall ~78 km/h, ceiling ~6,400 m
 *   (timed climb and sources: see `historical` below)
 *   two synchronised .303 Vickers machine guns, 500 rounds each
 *
 * Character: unusual backward-staggered two-bay biplane where the pilot's head pokes
 * right up through the open upper wing centre section. Fast, climbs hard, and its big
 * wing area gives it a lower stall speed and tighter turn than the SPAD or SE5a.
 */
export const sopwithDolphin: AircraftSpec = {
  id: 'sopwith-dolphin',
  name: 'Sopwith Dolphin',
  shortName: 'Dolphin',
  description: 'British 1918 biplane with a 200 hp Hispano-Suiza V8 and backward-staggered wings. Fast, nimble and a strong climber with an open top-wing view.',
  country: 'Britain',
  side: 'Allies',
  year: 1918,
  era: 'WW1',
  tier: 4,
  nicheGrade: 'A',
  niche: 'High-Alt Fighter',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Interceptor',

  historical: {
    topSpeed: [{ altitude: 0, kmh: 209 }],
    climb: { altitude: 3_048, seconds: 725 },
    source:
      '200 hp Hispano-Suiza. 10,000 ft in 12 min 5 s.',
  },
  mass: 862,
  wingArea: 24.46,

  clAlpha: 4.3,
  stallAlpha: 0.262,
  cd0: 0.0307,
  inducedDragK: 0.106,
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 149_000, // 200 hp
  staticThrust: 3_020,
  propEfficiency: 0.68,
  engineSpool: 2.2,
  propeller: {
    rotation: -1, // geared Hispano-Suiza
    torqueRoll: 0.09,
    slipstreamYaw: 0.06,
    pFactor: 0.45,
    gyroscopic: 0.04,
    referenceSpeed: 42,
    speedFade: 1.5,
    instructorCancel: 0.48,
  },

  overspeed: {
    vne: 315 / 3.6, // sturdy two-bay airframe
    warnAt: 0.9,
    damageTime: 3.8,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.78, -1.50, -0.60],
    tail: [0, -0.56, 3.98], // sits ~11.6° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 17,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.955, 0.86, 0.45], [-4.955, 0.86, 0.45], // upper wingtips
      [4.955, -0.44, 0.0], [-4.955, -0.44, 0.0], // lower wingtips
      [0, -1.20, -2.22], // propeller tip, pointing down
      [0, 0.98, 4.35], // top of the rudder
      [0, 1.05, 0.25], // top of cockpit / open frame
    ],
  },

  cruiseSpeed: 50, // ~180 km/h
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0023 },

  maxPitchRate: 1.35,
  maxRollRate: 1.45,
  maxYawRate: 0.75,
  controlResponse: 5.5,
  controlRefSpeed: 40,
  controlLockSpeed: 80,
  pitchStability: 1.9,
  yawStability: 2.0,
  stallWingDrop: 2.4,
  maxG: 7,

  modelId: 'sopwith-dolphin',
};
