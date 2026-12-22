import type { AircraftSpec } from '../types';

/**
 * Albatros D.V (1917), with the 180 hp Mercedes D.IIIa six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 937 kg, wing area 21.2 m², span 9.04 m, length 7.33 m
 *   top speed ~187 km/h, stall ~85 km/h, ceiling ~5,700 m
 *   (timed climb and sources: see `historical` below)
 *   two synchronised 7.92 mm LMG 08/15 "Spandau" machine guns, 500 rounds each
 *
 * Character: sleek, heavy inline-engined fighter with a shark-like plywood fuselage
 * and V-struts. Steady gun platform and solid speed, but heavier in a climb than the
 * Camel or Dr.I, and its single-spar lower wing was prone to flutter in steep dives
 * (lower Vne than the SPAD or SE5a). Mild inline torque.
 */
export const albatrosDV: AircraftSpec = {
  id: 'albatros-dv',
  name: 'Albatros D.V',
  shortName: 'Albatros D.V',
  description: 'German biplane fighter with a 180 hp Mercedes and shark-like plywood body. Steady and sleek, but watch your speed in a steep dive.',
  country: 'Germany',
  side: 'Central',
  year: 1917,
  era: 'WW1',
  tier: 2,
  nicheGrade: 'B',
  niche: 'Line Fighter',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',

  toughness: 1.15, // strong semi-monocoque plywood fuselage
  historical: {
    topSpeed: [{ altitude: 0, kmh: 187 }],
    climb: { altitude: 1_000, seconds: 245 },
    source:
      '1,000 m in 4 minutes; the D.Va is quoted at 4.35 minutes.',
  },
  mass: 937,
  wingArea: 21.2,

  clAlpha: 4.4,
  stallAlpha: 0.29,
  cd0: 0.0475,
  inducedDragK: 0.095,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 134_000, // 180 hp
  staticThrust: 2_930,
  propEfficiency: 0.77,
  engineSpool: 2.2,
  propeller: {
    rotation: 1, // direct-drive Mercedes D.IIIa
    torqueRoll: 0.11,
    slipstreamYaw: 0.07,
    pFactor: 0.45,
    gyroscopic: 0.05,
    referenceSpeed: 42,
    speedFade: 1.5,
    instructorCancel: 0.45,
  },

  overspeed: {
    vne: 265 / 3.6, // single-spar lower wing suffered flutter in steep dives
    warnAt: 0.9,
    damageTime: 3,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.78, -1.51, -0.62],
    tail: [0, -0.54, 4.18], // sits ~11.4° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 18,
    maxSinkRate: 3.3,
    strikePoints: [
      [4.52, 0.88, 0.1], [-4.52, 0.88, 0.1], // upper wingtips
      [4.1, -0.32, 0.45], [-4.1, -0.32, 0.45], // lower wingtips
      [0, -1.26, -2.14], // propeller tip, pointing down
      [0, 1.04, 4.48], // top of the rudder
      [0, 0.92, 0], // top of the upper wing
    ],
  },

  cruiseSpeed: 46, // ~166 km/h
  guns: { rpm: 500, muzzleVelocity: 800, ammo: 500, damage: 10, dispersion: 0.0025 },

  maxPitchRate: 1.3,
  maxRollRate: 1.45,
  maxYawRate: 0.7,
  controlResponse: 5.2,
  controlRefSpeed: 40,
  controlLockSpeed: 76,
  pitchStability: 1.9,
  yawStability: 2.0,
  stallWingDrop: 3.2,
  maxG: 6.5,

  modelId: 'albatros-dv',
};
