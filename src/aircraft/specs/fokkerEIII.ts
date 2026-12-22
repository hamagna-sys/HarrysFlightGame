import type { AircraftSpec } from '../types';

/**
 * Fokker E.III Eindecker (1915), with the 100 hp Oberursel U.I nine-cylinder rotary.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 610 kg, wing area 16.0 m², span 9.52 m, length 7.20 m
 *   top speed ~140 km/h (87 mph), stall ~68 km/h, ceiling ~3,600 m
 *   (timed climb and sources: see `historical` below)
 *   one synchronised 7.92 mm lMG 08 "Spandau" machine gun, 500 rounds
 *
 * Character: the 1915 pioneer that started the "Fokker Scourge". Slow and underpowered
 * compared to 1917-18 fighters, with a gentle low stall speed and light wing-warping
 * feel, but wire-braced monoplane wings that do not tolerate steep dives.
 */
export const fokkerEIII: AircraftSpec = {
  id: 'fokker-eiii',
  name: 'Fokker E.III Eindecker',
  shortName: 'Eindecker',
  description: 'German 1915 monoplane with a 100 hp rotary and one synchronised gun. Slow and historic: gentle stall, wide turning, fragile in a dive.',
  country: 'Germany',
  side: 'Central',
  year: 1915,
  era: 'WW1',
  tier: 1,
  nicheGrade: 'S',
  niche: 'Pioneer Scout',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Early-Scout',

  toughness: 1.1, // welded steel-tube fuselage, but fabric wings and a fragile monoplane wing
  historical: {
    topSpeed: [{ altitude: 0, kmh: 141 }],
    climb: { altitude: 1_000, seconds: 300 },
    source:
      '100 hp Oberursel. 1,000 m in 5 minutes is the commonly quoted figure; not checked against a primary source.',
  },
  mass: 610,
  wingArea: 16.0,

  clAlpha: 4.5,
  stallAlpha: 0.32,
  cd0: 0.0742, // exposed kingpost, bracing wires, boxy nose and thick 1915 wing
  inducedDragK: 0.09,
  sideForceCoef: 0.95,
  idleDrag: 0.018,

  enginePower: 75_000, // 100 hp
  staticThrust: 2_480,
  propEfficiency: 0.71,
  engineSpool: 3.0,
  propeller: {
    rotation: 1, // Oberursel rotary turns clockwise seen from the cockpit
    torqueRoll: 0.2,
    slipstreamYaw: 0.12,
    pFactor: 0.6,
    gyroscopic: 0.14,
    referenceSpeed: 32,
    speedFade: 1.0,
    instructorCancel: 0.35,
    turnBias: 0.15,
  },

  overspeed: {
    vne: 215 / 3.6, // early wire-braced monoplane
    warnAt: 0.9,
    damageTime: 2.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.80, -1.48, -0.58],
    tail: [0, -0.52, 4.18], // sits ~11.4° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 13,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.76, 0.08, 0.1], [-4.76, 0.08, 0.1], // wingtips
      [0, -1.18, -2.18], // propeller tip, pointing down
      [0, 0.96, 4.65], // top of the rudder
      [0, 1.32, -0.22], // top of the kingpost pylon
    ],
  },

  cruiseSpeed: 34, // ~122 km/h
  guns: { rpm: 480, muzzleVelocity: 800, ammo: 500, damage: 10, dispersion: 0.003 },

  maxPitchRate: 1.3,
  maxRollRate: 1.2, // wing warping was slower to roll than ailerons
  maxYawRate: 0.9,
  controlResponse: 5.0,
  controlRefSpeed: 30,
  controlLockSpeed: 56,
  pitchStability: 1.5,
  yawStability: 1.4,
  stallWingDrop: 1.8,
  maxG: 5.5,

  modelId: 'fokker-eiii',
};
