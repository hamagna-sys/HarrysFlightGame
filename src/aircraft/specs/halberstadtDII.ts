import type { AircraftSpec } from '../types';

/**
 * Halberstadt D.II (1916), with the 120 hp Mercedes D.II six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 728 kg, wing area 23.6 m², span 8.80 m, length 7.30 m
 *   top speed ~150 km/h SL, climb to 3,000 m in ~900 s (15 min), ceiling ~4,000 m
 *   one synchronised 7.92 mm lMG 08 "Spandau" machine gun, 500 rounds
 *
 * Character: Germany's first true biplane fighter, replacing the Fokker Eindecker in
 * summer 1916. Sturdy two-bay wings allowed it to dive much harder than contemporary
 * Allied Nieuports, while its low wing loading and all-moving finless tail gave nimble
 * turning and responsive pitch/yaw handling despite modest 120 hp inline power.
 */
export const halberstadtDII: AircraftSpec = {
  id: 'halberstadt-dii',
  name: 'Halberstadt D.II',
  shortName: 'Halb. D.II',
  description:
    'Early 1916 German two-bay biplane fighter with a 120 hp Mercedes inline and finless comma tail. Replaced the Eindecker: sturdy in a dive, gentle stall, and nimble in a turn.',
  country: 'Germany',
  side: 'Central',
  year: 1916,
  era: 'WW1',
  tier: 1,
  nicheGrade: 'A',
  niche: 'Early Biplane',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Early-Scout',
  engineType: 'Inline',

  toughness: 1.1, // sturdy two-bay braced wooden airframe, notably stronger than early monoplanes
  historical: {
    topSpeed: [{ altitude: 0, kmh: 150 }],
    climb: { altitude: 3_000, seconds: 900 },
    source:
      '120 hp Mercedes D.II inline-6: ~150 km/h SL, climb to 3,000 m in ~15 min (900 s), ceiling ~4,000 m.',
  },
  mass: 728,
  wingArea: 23.6,

  clAlpha: 4.3,
  stallAlpha: 0.30,
  cd0: 0.0590, // two-bay struts, rigging wires, exposed cylinders & upper-wing radiator
  inducedDragK: 0.072,
  sideForceCoef: 0.95,
  idleDrag: 0.016,

  enginePower: 89_500, // 120 hp Mercedes D.II
  staticThrust: 2_820,
  propEfficiency: 0.78,
  engineSpool: 2.3,
  propeller: {
    rotation: -1, // direct-drive Mercedes inline-6
    torqueRoll: 0.10,
    slipstreamYaw: 0.06,
    pFactor: 0.42,
    gyroscopic: 0.04,
    referenceSpeed: 34,
    speedFade: 1.6,
    instructorCancel: 0.45,
  },

  overspeed: {
    vne: 255 / 3.6, // famously sturdy two-bay structure that out-dived early Nieuports
    warnAt: 0.9,
    damageTime: 3.0,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.78, -1.44, -0.78],
    tail: [0, -0.52, 4.18], // sits ~10.5° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 14,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.40, 1.04, -0.05], [-4.40, 1.04, -0.05], // upper wingtips
      [3.95, -0.26, 0.35], [-3.95, -0.26, 0.35], // lower wingtips
      [0, -1.20, -2.22], // propeller tip pointing down
      [0, 1.08, 4.65], // top of comma rudder
      [0, 1.12, -0.25], // upper-wing radiator / centre section
    ],
  },

  cruiseSpeed: 36, // ~130 km/h
  guns: { rpm: 480, muzzleVelocity: 800, ammo: 500, damage: 10, dispersion: 0.0028, synchronised: true },

  maxPitchRate: 1.40,
  maxRollRate: 1.35, // upper-wing ailerons only
  maxYawRate: 0.88, // responsive all-moving balanced comma rudder
  controlResponse: 5.4,
  controlRefSpeed: 31,
  controlLockSpeed: 64,
  pitchStability: 1.6,
  yawStability: 1.4,
  stallWingDrop: 1.9,
  maxG: 6.0,

  modelId: 'halberstadt-dii',
};
