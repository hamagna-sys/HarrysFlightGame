import type { AircraftSpec } from '../types';

/**
 * Airco DH.5 (1917), with the 110 hp Le Rhône 9J nine-cylinder rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 677 kg, wing area 19.7 m², span 7.82 m, length 6.71 m
 *   top speed ~172 km/h at sea level, ~164 km/h (102 mph) at 10,000 ft (3,048 m)
 *   climb to 10,000 ft (3,048 m) in 12 min 25 s (745 s)
 *   1 synchronised .303 Vickers machine gun + up to 4 × 11 kg (25 lb) Cooper bombs
 *
 * Character: Geoffrey de Havilland's distinctive backward-staggered (negative stagger)
 * single-bay scout, built to seat the pilot ahead of the upper wing for an unobstructed
 * forward and upward view. While outclimbed at high altitude by 1917 Albatros scouts,
 * its rugged airframe, superb visibility, nimble low-level handling, and light Cooper
 * bomb racks made it a celebrated ground-attack fighter during the Battle of Cambrai.
 */
export const aircoDH5: AircraftSpec = {
  id: 'airco-dh5',
  name: 'Airco DH.5',
  shortName: 'DH.5',
  description:
    'British 1917 backward-staggered biplane fighter with a 110 hp Le Rhône rotary. Superb forward cockpit view, agile low-level handling, a single Vickers gun, and light Cooper bombs for trench-strafing.',
  country: 'Britain',
  side: 'Allies',
  year: 1917,
  era: 'WW1',
  tier: 2,
  nicheGrade: 'B',
  niche: 'Ground-Attack Fighter',
  planeType: 'Attack',
  ww1Role: 'Ground Attack',
  engineType: 'Rotary',
  toughness: 1.08,

  historical: {
    topSpeed: [
      { altitude: 0, kmh: 172 },
      { altitude: 3_048, kmh: 164 },
    ],
    climb: { altitude: 3_048, seconds: 745 },
    source:
      '110 hp Le Rhône 9J: 102 mph (164 km/h) at 10,000 ft (~172 km/h SL), 10,000 ft (3,048 m) in 12 min 25 s.',
  },
  mass: 677,
  wingArea: 19.7,

  clAlpha: 4.3,
  stallAlpha: 0.275,
  cd0: 0.0445,
  inducedDragK: 0.069,
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 82_000, // 110 hp Le Rhône 9J
  staticThrust: 2_800,
  propEfficiency: 0.80,
  engineSpool: 3.0,
  propeller: {
    rotation: 1, // Le Rhône 9J turns clockwise seen from the cockpit
    torqueRoll: 0.22,
    slipstreamYaw: 0.12,
    pFactor: 0.62,
    gyroscopic: 0.15, // 110 hp Le Rhône rotary: lively but gentler than the Camel's Clerget
    referenceSpeed: 37,
    speedFade: 1.15,
    instructorCancel: 0.38,
    turnBias: 0.24,
  },

  overspeed: {
    vne: 295 / 3.6, // rugged single-bay airframe suited to low-level attack dives
    warnAt: 0.9,
    damageTime: 3.4,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.76, -1.48, -0.78],
    tail: [0, -0.54, 3.98], // sits ~11.2° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 15,
    maxSinkRate: 3.6,
    strikePoints: [
      [3.91, 1.14, 0.42], [-3.91, 1.14, 0.42], // upper wingtips
      [3.91, -0.22, -0.26], [-3.91, -0.22, -0.26], // lower wingtips
      [0, -1.18, -2.02], // propeller tip, pointing down
      [0, 1.02, 4.35], // top of the rudder
      [0, 1.02, 0.25], // upper wing centre section
    ],
  },

  cruiseSpeed: 41, // ~148 km/h
  // Single synchronised .303 Vickers machine gun on upper nose decking.
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0025, synchronised: true },
  // 4 × 11 kg (25 lb) Cooper fragmentation bombs carried on under-wing racks for ground attack.
  bombs: { count: 4, massKg: 11, blastRadius: 20, blastDamage: 80, releaseCooldown: 0.3 },

  maxPitchRate: 1.48,
  maxRollRate: 1.62,
  maxYawRate: 0.85,
  controlResponse: 5.8,
  controlRefSpeed: 35,
  controlLockSpeed: 70,
  pitchStability: 1.65,
  yawStability: 1.8,
  stallWingDrop: 2.3,
  maxG: 6.2,

  modelId: 'airco-dh5',
};
