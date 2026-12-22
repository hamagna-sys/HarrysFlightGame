import type { AircraftSpec } from '../types';

/**
 * Sopwith 7F.1 Snipe (1918), with the 230 hp Bentley BR2 nine-cylinder rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 916 kg, wing area 25.5 m² (two-bay biplane), span 9.47 m, length 6.02 m
 *   top speed ~195 km/h (121 mph) at 3,048 m (10,000 ft) and ~201 km/h at sea level,
 *   stall ~75 km/h, ceiling ~5,950 m
 *   (timed climb and sources: see `historical` below)
 *   two synchronised .303 Vickers machine guns (500 rounds each)
 *
 * Character: the late-war successor to the Sopwith Camel. Built around the massive 230 hp
 * Bentley BR2 rotary, the Snipe pairs ferocious climb, twin-Vickers punch, and a rugged
 * two-bay airframe with strong right-turn rotary authority — yet its enlarged tail and
 * horn-balanced rudder cure the Camel's vicious snap-spin, making it a superb all-round
 * late-war dogfighter.
 */
export const sopwithSnipe: AircraftSpec = {
  id: 'sopwith-snipe',
  name: 'Sopwith Snipe',
  shortName: 'Snipe',
  description: 'Late-war British dogfighter with a 230 hp Bentley BR2 rotary and twin Vickers guns. Climbs hard, turns fast, and cures the Camel’s vicious spin.',
  country: 'Britain',
  side: 'Allies',
  year: 1918,
  era: 'WW1',
  tier: 4,
  nicheGrade: 'A',
  niche: 'Dogfighter',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',
  engineType: 'Rotary',
  toughness: 1.15,

  historical: {
    topSpeed: [
      { altitude: 0, kmh: 201 },
      { altitude: 3_048, kmh: 195 },
    ],
    climb: { altitude: 3_048, seconds: 565 },
    source:
      '230 hp Bentley BR2 rotary. 121 mph (195 km/h) at 10,000 ft (~201 km/h SL); 10,000 ft in 9 min 25 s.',
  },
  mass: 916,
  wingArea: 25.5,

  // Rugged two-bay biplane: strong lift, moderate drag from two strut bays and broad rotary cowling.
  clAlpha: 4.3,
  stallAlpha: 0.275,
  cd0: 0.0392,
  inducedDragK: 0.090,
  sideForceCoef: 1.05,
  idleDrag: 0.017,

  enginePower: 171_500, // 230 hp Bentley BR2
  staticThrust: 3_950,
  propEfficiency: 0.722,
  engineSpool: 2.8,
  propeller: {
    // Bentley BR2 rotary turns clockwise seen from the cockpit: hefty gyroscopic couple, milder bias than Camel.
    rotation: 1,
    torqueRoll: 0.25,
    slipstreamYaw: 0.13,
    pFactor: 0.72,
    gyroscopic: 0.19,
    referenceSpeed: 42,
    speedFade: 1.1,
    instructorCancel: 0.36,
    turnBias: 0.22,
  },

  overspeed: {
    vne: 315 / 3.6, // rugged two-bay late-war airframe
    warnAt: 0.9,
    damageTime: 3.6,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.82, -1.52, -0.64],
    tail: [0, -0.56, 3.32], // sits ~13.6° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 16,
    maxSinkRate: 3.6,
    strikePoints: [
      [4.735, 1.33, -0.18], [-4.735, 1.33, -0.18], // upper wingtips
      [4.735, -0.25, 0.26], [-4.735, -0.25, 0.26], // lower wingtips
      [0, -1.24, -2.00], // propeller tip, pointing down
      [0, 1.04, 3.96], // top of the horn-balanced rudder
      [0, 1.18, -0.18], // top of upper wing centre section
    ],
  },

  cruiseSpeed: 49, // ~176 km/h
  // Twin synchronised .303 Vickers, 500 rounds each.
  guns: { rpm: 520, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0023 },

  maxPitchRate: 1.45,
  maxRollRate: 1.65,
  maxYawRate: 0.85,
  controlResponse: 6.0,
  controlRefSpeed: 38,
  controlLockSpeed: 78,
  pitchStability: 1.85,
  yawStability: 1.95,
  stallWingDrop: 2.3,
  maxG: 6.5,

  modelId: 'sopwith-snipe',
};
