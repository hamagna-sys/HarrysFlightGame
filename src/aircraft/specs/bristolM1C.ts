import type { AircraftSpec } from '../types';

/**
 * Bristol M.1C (1917), with the 110 hp Le Rhône 9J nine-cylinder rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 611 kg, wing area 13.5 m², span 9.37 m, length 6.24 m
 *   top speed ~209 km/h (130 mph) at sea level, stall ~79 km/h
 *   climb to 10,000 ft (3,048 m) in 8 min 35 s (515 s)
 *   1 synchronised .303 Vickers machine gun on upper fuselage decking
 *
 * Character: Frank Barnwell's ultra-sleek British shoulder-wing wire-braced monoplane.
 * Thanks to its clean circular-section fuselage, giant hemispherical spinner, and single
 * wire-braced wing, it hit 209 km/h and climbed like a rocket on just 110 hp — easily
 * outpacing heavier biplanes of 1917. Higher wing loading gives it crisp speed retention
 * and snappy rolls, though it demands a little more speed on approach than a Camel.
 */
export const bristolM1C: AircraftSpec = {
  id: 'bristol-m1c',
  name: 'Bristol M.1C',
  shortName: 'Bristol M.1C',
  description:
    'Rare, ultra-sleek British 1917 wire-braced monoplane fighter with a 110 hp Le Rhône rotary and huge spinner. Blistering 209 km/h speed and crisp climb on low power.',
  country: 'Britain',
  side: 'Allies',
  year: 1917,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'A',
  niche: 'Speed Monoplane',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Interceptor',
  engineType: 'Rotary',
  toughness: 0.96,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 209 }],
    climb: { altitude: 3_048, seconds: 515 },
    source:
      '110 hp Le Rhône 9J: 130 mph (209 km/h) at sea level, 10,000 ft (3,048 m) in 8 min 35 s (515 s).',
  },
  mass: 611,
  wingArea: 13.5,

  // Clean high-aspect-ratio monoplane wing (AR ≈ 6.5): higher lift slope, very low profile & induced drag.
  clAlpha: 4.9,
  stallAlpha: 0.275,
  cd0: 0.0410,
  inducedDragK: 0.052,
  sideForceCoef: 1.0,
  idleDrag: 0.014,

  enginePower: 82_000, // 110 hp Le Rhône 9J
  staticThrust: 3_080,
  propEfficiency: 0.87,
  engineSpool: 3.1,
  propeller: {
    rotation: 1, // Le Rhône 9J turns clockwise seen from the cockpit
    torqueRoll: 0.21,
    slipstreamYaw: 0.11,
    pFactor: 0.60,
    gyroscopic: 0.14, // light rotary, lively nose precession without Camel's snap-spin
    referenceSpeed: 40,
    speedFade: 1.25,
    instructorCancel: 0.42,
    turnBias: 0.20,
  },

  overspeed: {
    vne: 315 / 3.6, // clean low-drag monoplane picks up speed quickly in a dive
    warnAt: 0.9,
    damageTime: 3.2,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.76, -1.40, -0.78],
    tail: [0, -0.52, 3.48], // sits ~11.7° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 16,
    maxSinkRate: 3.3,
    strikePoints: [
      [4.685, 0.54, -0.04], [-4.685, 0.54, -0.04], // monoplane wingtips
      [0, -1.16, -1.88], // propeller tip, pointing down
      [0, 0.98, 3.82], // top of the rudder
      [0, 1.20, -0.45], // top of the cabane pyramid mast
    ],
  },

  cruiseSpeed: 49, // ~176 km/h
  // Single synchronised .303 Vickers machine gun mounted offset on upper decking.
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0023, synchronised: true },

  maxPitchRate: 1.44,
  maxRollRate: 1.78,
  maxYawRate: 0.82,
  controlResponse: 6.2,
  controlRefSpeed: 38,
  controlLockSpeed: 82,
  pitchStability: 1.75,
  yawStability: 1.85,
  stallWingDrop: 2.5,
  maxG: 6.4,

  modelId: 'bristol-m1c',
};
