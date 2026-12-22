import type { AircraftSpec } from '../types';

/**
 * Nieuport 11 "Bébé" (1916), with the 80 hp Le Rhône 9C nine-cylinder rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 480 kg, wing area 13.0 m², span 7.55 m (upper) / 7.20 m (narrow lower), length 5.80 m
 *   top speed ~156 km/h at sea level, stall ~73 km/h, ceiling ~4,600 m
 *   (timed climb and sources: see `historical` below)
 *   one unsynchronised over-wing .303 Lewis machine gun (4 × 97-round drums = 388 rounds)
 *
 * Character: tiny, featherweight 1916 sesquiplane scout that broke the Fokker Scourge over
 * Verdun. Effortlessly light on the controls with crisp turn performance and gentle, forgiving
 * rotary manners from its 80 hp Le Rhône 9C. Modest speed and single over-wing Lewis gun mean
 * it wins by out-turning heavier opponents; its narrow single-spar lower wing dislikes steep dives.
 */
export const nieuport11: AircraftSpec = {
  id: 'nieuport-11',
  name: 'Nieuport 11 "Bébé"',
  shortName: 'Nieuport 11',
  description: 'Tiny 1916 French sesquiplane scout with an 80 hp Le Rhône rotary and an over-wing Lewis gun. Featherweight, nimble, and built to out-turn the Fokker Scourge.',
  country: 'France',
  side: 'Allies',
  year: 1916,
  era: 'WW1',
  tier: 1,
  nicheGrade: 'A',
  niche: 'Light Turn Fighter',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Early-Scout',
  engineType: 'Rotary',
  toughness: 0.90,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 156 }],
    climb: { altitude: 3_000, seconds: 900 },
    source:
      '80 hp Le Rhône 9C rotary. 156 km/h at sea level; 3,000 m in 15 min (900 s).',
  },
  mass: 480,
  wingArea: 13.0,

  clAlpha: 4.55,
  stallAlpha: 0.30,
  cd0: 0.0628,
  inducedDragK: 0.070,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 60_000, // 80 hp Le Rhône 9C
  staticThrust: 1_960,
  propEfficiency: 0.768,
  engineSpool: 3.2,
  propeller: {
    rotation: 1, // Le Rhône 9C turns clockwise seen from the cockpit
    torqueRoll: 0.17,
    slipstreamYaw: 0.10,
    pFactor: 0.55,
    gyroscopic: 0.12, // light 80 hp rotary: mild precession
    referenceSpeed: 33,
    speedFade: 1.2,
    instructorCancel: 0.40,
    turnBias: 0.16,
  },

  overspeed: {
    vne: 245 / 3.6, // light 1916 single-spar sesquiplane lower wing
    warnAt: 0.9,
    damageTime: 2.8,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.68, -1.34, -0.48],
    tail: [0, -0.50, 3.45], // sits ~12.1° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 14,
    maxSinkRate: 3.5,
    strikePoints: [
      [3.775, 0.82, 0.08], [-3.775, 0.82, 0.08], // upper wingtips
      [3.60, -0.20, 0.42], [-3.60, -0.20, 0.42], // lower wingtips
      [0, -1.04, -1.76], // propeller tip, pointing down
      [0, 0.86, 3.82], // top of the all-moving rudder
      [0, 1.04, -0.18], // over-wing Lewis gun mount
    ],
  },

  cruiseSpeed: 38, // ~137 km/h
  // Unsynchronised over-wing .303 Lewis gun (4 × 97-round drums = 388 rounds).
  guns: { rpm: 550, muzzleVelocity: 745, ammo: 388, damage: 10, dispersion: 0.0028, synchronised: false },

  maxPitchRate: 1.60,
  maxRollRate: 1.70,
  maxYawRate: 0.95,
  controlResponse: 6.4,
  controlRefSpeed: 30,
  controlLockSpeed: 62,
  pitchStability: 1.75,
  yawStability: 1.80,
  stallWingDrop: 1.9,
  maxG: 5.5,

  modelId: 'nieuport-11',
};
