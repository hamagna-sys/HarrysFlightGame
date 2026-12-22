import type { AircraftSpec } from '../types';

/**
 * Sopwith TF.2 Salamander (1918), with the 230 hp Bentley BR2 nine-cylinder rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 1,140 kg (including 295 kg of bolted steel armour plate around cockpit & fuel!)
 *   wing area 25.3 m², span 9.51 m, length 5.94 m
 *   top speed ~201 km/h SL, stall ~86 km/h, ceiling ~4,000 m
 *   climb to 3,048 m (10,000 ft) in ~1,025 s (17 min 5 s)
 *   twin synchronised .303 Vickers with 1,000 rounds each + 4 × 11 kg Cooper bombs
 *
 * Character: an armoured trench-strafing development of the Sopwith Snipe. Heavy armour
 * plating makes it noticeably sluggish in the climb compared to unarmoured scouts, yet the
 * potent 230 hp BR2 rotary keeps it lively at treetop level while its steel tub shrugs off
 * ground fire and rifle-calibre bursts.
 */
export const sopwithSalamander: AircraftSpec = {
  id: 'sopwith-salamander',
  name: 'Sopwith Salamander',
  shortName: 'Salamander',
  description:
    'Armoured 1918 Sopwith trench-fighter powered by a 230 hp Bentley BR2 rotary. Wraps pilot and fuel in 295 kg of steel plate, hauling 2,000 rounds of .303 and four Cooper bombs.',
  country: 'Britain',
  side: 'Allies',
  year: 1918,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'A',
  niche: 'Armoured Trench-Fighter',
  planeType: 'Attack',
  ww1Role: 'Ground Attack',
  engineType: 'Rotary',
  toughness: 1.50,
  protection: { crew: 1.85, engine: 1.4, fuel: 1.65, fireRisk: 0.5 },

  historical: {
    topSpeed: [{ altitude: 0, kmh: 201 }],
    climb: { altitude: 3_048, seconds: 1_025 },
    source:
      '230 hp Bentley BR2 rotary: 125 mph (201 km/h) at sea level, 10,000 ft in 17 min 5 s.',
  },
  mass: 1140,
  wingArea: 25.3,

  clAlpha: 4.25,
  stallAlpha: 0.265,
  cd0: 0.0406,
  inducedDragK: 0.109,
  sideForceCoef: 1.0,
  idleDrag: 0.017,

  enginePower: 171_500, // 230 hp Bentley BR2 rotary
  staticThrust: 3_800,
  propEfficiency: 0.768,
  engineSpool: 2.8,
  propeller: {
    rotation: 1, // Bentley BR2 rotary turns clockwise seen from cockpit
    torqueRoll: 0.24,
    slipstreamYaw: 0.13,
    pFactor: 0.65,
    gyroscopic: 0.17, // heavy BR2 rotary, damped slightly by the 1,140 kg armoured airframe
    referenceSpeed: 42,
    speedFade: 1.2,
    instructorCancel: 0.4,
    turnBias: 0.30,
  },

  overspeed: {
    vne: 310 / 3.6, // rugged two-bay armoured airframe
    warnAt: 0.9,
    damageTime: 3.8,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.80, -1.58, -0.62],
    tail: [0, -0.66, 3.42], // sits ~12.8° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 18,
    maxSinkRate: 3.6,
    strikePoints: [
      [4.755, 1.22, -0.10], [-4.755, 1.22, -0.10], // upper wingtips
      [4.755, -0.22, 0.30], [-4.755, -0.22, 0.30], // lower wingtips
      [0, -1.24, -1.80], // propeller tip, pointing down
      [0, 0.98, 3.80], // top of horn-balanced rudder
      [0, 1.00, -0.25], // top of upper wing centre section
    ],
  },

  cruiseSpeed: 48, // ~173 km/h
  // Twin synchronised .303 Vickers with extra trench-strafing ammunition (1,000 rds each).
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 1000, damage: 10, dispersion: 0.0024, synchronised: true },
  // 4 × 11 kg (25 lb) Cooper fragmentation bombs on under-belly rack.
  bombs: { count: 4, massKg: 11, blastRadius: 20, blastDamage: 60, releaseCooldown: 0.25 },

  maxPitchRate: 1.26,
  maxRollRate: 1.42,
  maxYawRate: 0.74,
  controlResponse: 5.4,
  controlRefSpeed: 42,
  controlLockSpeed: 78,
  pitchStability: 1.9,
  yawStability: 2.0,
  stallWingDrop: 2.6,
  maxG: 6.5,

  modelId: 'sopwith-salamander',
};
