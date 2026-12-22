import type { AircraftSpec } from '../types';

/**
 * Sopwith Pup (1916), with the 80 hp Le Rhône 9C nine-cylinder rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 556 kg, wing area 23.6 m², span 8.08 m, length 5.89 m
 *   top speed ~179 km/h (111 mph) at sea level, stall ~66 km/h, ceiling ~5,300 m
 *   (timed climb and sources: see `historical` below)
 *   one synchronised .303 Vickers machine gun (centred on top cowling, 500 rounds)
 *
 * Character: featherweight early-war turn fighter with extraordinarily low wing loading
 * (23.6 kg/m²) and some of the sweetest, most forgiving handling of the Great War.
 * Gentle stall with no snap-spin, modest rotary precession from its light 80 hp Le Rhône,
 * and effortless sustained turning — trading raw power and firepower for pure agility.
 */
export const sopwithPup: AircraftSpec = {
  id: 'sopwith-pup',
  name: 'Sopwith Pup',
  shortName: 'Pup',
  description: 'British 1916 biplane fighter with an 80 hp Le Rhône rotary and one Vickers gun. Featherweight, forgiving, and a sublime turn fighter.',
  country: 'Britain',
  side: 'Allies',
  year: 1916,
  era: 'WW1',
  tier: 1,
  nicheGrade: 'A',
  niche: 'Turn Fighter',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Early-Scout',
  engineType: 'Rotary',
  toughness: 0.9,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 179 }],
    climb: { altitude: 3_048, seconds: 865 },
    source:
      '80 hp Le Rhône 9C. 111 mph (179 km/h) at sea level; 10,000 ft in 14 min 25 s.',
  },
  mass: 556,
  wingArea: 23.6,

  // Large, lightly loaded single-bay biplane wings: low stall speed and crisp turning.
  clAlpha: 4.3,
  stallAlpha: 0.285,
  cd0: 0.0239,
  inducedDragK: 0.082,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 60_000, // 80 hp Le Rhône 9C
  staticThrust: 1_900,
  propEfficiency: 0.795,
  engineSpool: 3.2,
  propeller: {
    // Le Rhône 9C turns clockwise seen from the cockpit, much lighter than the Clerget/BR2.
    rotation: 1,
    torqueRoll: 0.16,
    slipstreamYaw: 0.09,
    pFactor: 0.55,
    gyroscopic: 0.12,
    referenceSpeed: 34,
    speedFade: 1.2,
    instructorCancel: 0.42,
    turnBias: 0.10,
  },

  overspeed: {
    vne: 255 / 3.6, // light early-war single-bay airframe
    warnAt: 0.9,
    damageTime: 3.0,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.74, -1.44, -0.58],
    tail: [0, -0.54, 3.30], // sits ~13.1° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 14,
    maxSinkRate: 3.5,
    strikePoints: [
      [4.04, 1.33, -0.12], [-4.04, 1.33, -0.12], // upper wingtips
      [4.04, -0.21, 0.32], [-4.04, -0.21, 0.32], // lower wingtips
      [0, -1.16, -1.96], // propeller tip, pointing down
      [0, 0.88, 3.87], // top of the rudder
      [0, 1.18, -0.12], // top of upper wing centre section
    ],
  },

  cruiseSpeed: 42, // ~151 km/h
  // Single synchronised .303 Vickers, 500 rounds.
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0025 },

  maxPitchRate: 1.55,
  maxRollRate: 1.55,
  maxYawRate: 0.9,
  controlResponse: 6.2,
  controlRefSpeed: 30,
  controlLockSpeed: 64,
  pitchStability: 1.9,
  yawStability: 1.9,
  stallWingDrop: 1.6,
  maxG: 5.5,

  modelId: 'sopwith-pup',
};
