import type { AircraftSpec } from '../types';

/**
 * Hanriot HD.1 (1917), with the 110 hp Le Rhône 9J nine-cylinder rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 605 kg, wing area 18.2 m², span 8.70 m (upper) / 7.40 m (lower), length 5.85 m
 *   top speed ~184 km/h at sea level, climb to 3,000 m in ~11 min (660 s)
 *   single offset synchronised .303 Vickers machine gun on the port nose decking, 500 rounds
 *
 * Character: small, clean and extraordinarily sweet-handling agile dogfighter beloved by
 * Belgian and Italian aces (Willy Coppens, Flavio Baracchini, Silvio Scaroni). Stronger
 * two-spar wings than the Nieuport 17, generous wing area for tight sustained turns, and
 * remarkably balanced, forgiving controls with mild rotary manners.
 */
export const hanriotHD1: AircraftSpec = {
  id: 'hanriot-hd1',
  name: 'Hanriot HD.1',
  shortName: 'Hanriot HD.1',
  description: 'French-designed 1917 rotary fighter beloved by Belgian and Italian aces. Exceptionally clean, agile and sweet-handling with forgiving controls and a tight turn.',
  country: 'France',
  side: 'Allies',
  year: 1917,
  era: 'WW1',
  tier: 2,
  engineType: 'Rotary',
  nicheGrade: 'A',
  niche: 'Agile Dogfighter',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',

  toughness: 1.05, // sturdy metal forward fuselage and proper two-spar lower wing
  historical: {
    topSpeed: [{ altitude: 0, kmh: 184 }],
    climb: { altitude: 3_000, seconds: 660 },
    source:
      '110 hp Le Rhone 9J. 184 km/h at sea level and 3,000 m in 11 min (660 s) are standard published figures for Belgian and Italian service Hanriot HD.1s.',
  },
  mass: 605,
  wingArea: 18.2,

  clAlpha: 4.5,
  stallAlpha: 0.29,
  cd0: 0.0365,
  inducedDragK: 0.08,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 82_000, // 110 hp (82 kW) Le Rhône 9J
  staticThrust: 2_550,
  propEfficiency: 0.76,
  engineSpool: 3.0,
  propeller: {
    rotation: 1, // Le Rhône 9J turns clockwise seen from the cockpit
    torqueRoll: 0.19,
    slipstreamYaw: 0.11,
    pFactor: 0.60,
    gyroscopic: 0.14, // smooth 110 hp rotary, much tamer than the Camel's 130 hp Clerget
    referenceSpeed: 39,
    speedFade: 1.15,
    instructorCancel: 0.38,
    turnBias: 0.20, // noticeably nimble both ways, only mild clockwise rotary bias
  },

  overspeed: {
    vne: 290 / 3.6, // stronger two-spar lower wing than Nieuport 17
    warnAt: 0.9,
    damageTime: 3.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.72, -1.40, -0.48],
    tail: [0, -0.52, 3.44], // sits ~12.6° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 15,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.35, 1.23, 0.05], [-4.35, 1.23, 0.05], // upper wingtips (with 3.8° dihedral)
      [3.70, -0.38, 0.36], [-3.70, -0.38, 0.36], // flat lower wingtips
      [0, -1.10, -1.84], // propeller tip, pointing down
      [0, 0.94, 3.74], // top of the rudder
      [0, 0.98, -0.10], // upper wing centre ridge
    ],
  },

  cruiseSpeed: 44, // ~158 km/h
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0024 },

  maxPitchRate: 1.55,
  maxRollRate: 1.65,
  maxYawRate: 0.90,
  controlResponse: 6.2,
  controlRefSpeed: 34,
  controlLockSpeed: 72,
  pitchStability: 1.75,
  yawStability: 1.85,
  stallWingDrop: 2.0,
  maxG: 6.5,

  modelId: 'hanriot-hd1',
};
