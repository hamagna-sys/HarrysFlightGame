import type { AircraftSpec } from '../types';

/**
 * Nieuport 17 (1916), with the 110 hp Le Rhône 9J nine-cylinder rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 560 kg, wing area 14.75 m², span 8.16 m, length 5.80 m
 *   top speed ~175 km/h, stall ~76 km/h, ceiling ~5,300 m
 *   (timed climb and sources: see `historical` below)
 *   synchronised Vickers on the nose plus a .303 Lewis on the top wing
 *
 * Character: featherweight 1916 sesquiplane dogfighter. Light on the stick, climbs
 * crisply and turns inside heavier inline fighters, with milder rotary quirks than
 * the Camel and none of its snap-spin. Slower than 1917-18 fighters, and its narrow
 * single-spar lower wing does not like high-speed dives (low Vne).
 */
export const nieuport17: AircraftSpec = {
  id: 'nieuport-17',
  name: 'Nieuport 17',
  shortName: 'Nieuport 17',
  description: 'French 1916 sesquiplane with a 110 hp Le Rhône rotary. Featherweight, nimble and quick to climb, with milder rotary quirks than the Camel.',
  country: 'France',
  side: 'Allies',
  year: 1916,
  era: 'WW1',
  tier: 1,
  nicheGrade: 'S',
  niche: 'Agile Scout',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Early-Scout',

  historical: {
    topSpeed: [{ altitude: 0, kmh: 175 }],
    climb: { altitude: 3_000, seconds: 690 },
    source:
      '110 hp Le Rhone. 3,000 m in 11.5 minutes is the commonly quoted figure; not checked against a primary source.',
  },
  mass: 560,
  wingArea: 14.75,

  clAlpha: 4.55,
  stallAlpha: 0.3,
  cd0: 0.0533,
  inducedDragK: 0.075,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 82_000, // 110 hp
  staticThrust: 2_440,
  propEfficiency: 0.75,
  engineSpool: 3.0,
  propeller: {
    rotation: 1, // Le Rhône 9J turns clockwise seen from the cockpit
    torqueRoll: 0.22,
    slipstreamYaw: 0.12,
    pFactor: 0.65,
    gyroscopic: 0.15, // lighter rotary than the Camel's 130 hp Clerget
    referenceSpeed: 38,
    speedFade: 1.1,
    instructorCancel: 0.35,
    turnBias: 0.25, // slightly quicker right turns, much tamer than the Camel
  },

  overspeed: {
    vne: 260 / 3.6, // narrow single-spar lower wing: don't over-dive it
    warnAt: 0.9,
    damageTime: 3,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.72, -1.40, -0.50],
    tail: [0, -0.52, 3.50], // sits ~12.4° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 15,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.08, 0.84, 0.1], [-4.08, 0.84, 0.1], // upper wingtips
      [3.85, -0.22, 0.45], [-3.85, -0.22, 0.45], // lower wingtips
      [0, -1.16, -1.78], // propeller tip, pointing down
      [0, 0.90, 3.85], // top of the rudder
      [0, 1.04, -0.22], // Lewis gun on upper wing
    ],
  },

  cruiseSpeed: 42, // ~150 km/h
  guns: { rpm: 450, muzzleVelocity: 745, ammo: 350, damage: 10, dispersion: 0.0028 },

  maxPitchRate: 1.55,
  maxRollRate: 1.65,
  maxYawRate: 0.9,
  controlResponse: 6.0,
  controlRefSpeed: 34,
  controlLockSpeed: 68,
  pitchStability: 1.7,
  yawStability: 1.8,
  stallWingDrop: 2.2,
  maxG: 6,

  modelId: 'nieuport-17',
};
