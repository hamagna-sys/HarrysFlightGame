import type { AircraftSpec } from '../types';

/**
 * Phönix D.I (1917), powered by the 200 hp (149 kW) Hiero six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 805 kg, wing area 25.0 m², span 9.80 m, length 6.62 m
 *   top speed ~180 km/h SL, climb to 3,000 m in ~10 min (600 s), ceiling ~6,000 m
 *   two buried synchronised 8 mm Schwarzlose M.07/12 machine guns, 500 rounds each
 *
 * Character: Austro-Hungarian rugged all-round fighter built around a deep slab-sided
 * varnished plywood fuselage, generous 25.0 m² swept-back wings with forward-leaning
 * interplane struts, and a strong airframe capable of steep dives. Very low wing loading
 * (32.2 kg/m²) paired with 200 hp gives lively climb and steady, forgiving handling.
 */
export const phonixDI: AircraftSpec = {
  id: 'phonix-di',
  name: 'Phönix D.I',
  shortName: 'Phönix D.I',
  description:
    'Rugged Austro-Hungarian fighter with a 200 hp Hiero inline engine, deep varnished plywood fuselage, and swept-back wings. Sturdy in a dive with steady, forgiving handling.',
  country: 'Austria-Hungary',
  side: 'Central',
  year: 1917,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'A',
  niche: 'Sturdy All-Rounder',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',
  engineType: 'Inline',

  toughness: 1.2, // notoriously strong, rigid Austro-Hungarian airframe
  historical: {
    topSpeed: [{ altitude: 0, kmh: 180 }],
    climb: { altitude: 3_000, seconds: 600 },
    source:
      'Phönix D.I with 200 hp Hiero 6-cyl inline: ~180 km/h at sea level, 3,000 m in 10 min (600 s).',
  },
  mass: 805,
  wingArea: 25.0,

  // Broad 25.0 m² swept wings: very low wing loading, brisk climb, higher parasitic drag at top speed.
  clAlpha: 4.35,
  stallAlpha: 0.295,
  cd0: 0.0538,
  inducedDragK: 0.075,
  sideForceCoef: 1.05,
  idleDrag: 0.015,

  enginePower: 149_000, // 200 hp Hiero 6-cyl inline (naturally aspirated)
  staticThrust: 3_160,
  propEfficiency: 0.785,
  engineSpool: 2.3,
  propeller: {
    rotation: 1, // direct-drive Hiero inline-6
    torqueRoll: 0.10,
    slipstreamYaw: 0.065,
    pFactor: 0.42,
    gyroscopic: 0.05, // inline engine
    referenceSpeed: 38,
    speedFade: 1.5,
    instructorCancel: 0.45,
  },

  overspeed: {
    vne: 315 / 3.6, // famously rugged wings & N-cabane bracing handled steep dives well
    warnAt: 0.9,
    damageTime: 3.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.80, -1.50, -0.58],
    tail: [0, -0.54, 3.84], // sits ~12.2° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 16,
    maxSinkRate: 3.5,
    strikePoints: [
      [4.90, 1.04, 0.40], [-4.90, 1.04, 0.40], // upper swept wingtips
      [4.50, -0.32, 0.72], [-4.50, -0.32, 0.72], // lower swept wingtips
      [0, -1.18, -2.02], // propeller tip, pointing down
      [0, 1.06, 4.54], // top of the balanced rudder
      [0, 1.08, 0.0], // top of the upper wing
    ],
  },

  cruiseSpeed: 44, // ~158 km/h
  guns: { rpm: 480, muzzleVelocity: 790, ammo: 500, damage: 10, dispersion: 0.0025 },

  maxPitchRate: 1.48,
  maxRollRate: 1.48,
  maxYawRate: 0.80,
  controlResponse: 5.5,
  controlRefSpeed: 35,
  controlLockSpeed: 76,
  pitchStability: 2.0,
  yawStability: 2.1,
  stallWingDrop: 1.9, // steady, predictable stall characteristics
  maxG: 7.2,

  modelId: 'phonix-di',
};
