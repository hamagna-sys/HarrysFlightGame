import type { AircraftSpec } from '../types';

/**
 * LFG Roland D.VIb (1918), with the 200 hp (149 kW) Benz Bz.IIIa six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 846 kg, wing area 22.1 m², span 9.42 m, length 6.32 m
 *   top speed ~200 km/h SL, climb to 3,000 m in ~10 min 30 s (630 s), ceiling ~6,000 m
 *   two synchronised 7.92 mm LMG 08/15 "Spandau" machine guns, 500 rounds each
 *
 * Character: built with LFG Roland's signature clinker-built (lapstrake) spruce boat-hull
 * fuselage and tall narrow dorsal wing pylon. Lighter than both the Fokker D.VII and Pfalz
 * D.XII with generous wing area (low 38.3 kg/m² wing loading) and a lively 200 hp Benz engine,
 * the Roland D.VI is an Agile Inline fighter — brisk climb, crisp roll and pitch response,
 * and effortless turning without rotary gyroscopic vices.
 */
export const rolandDVI: AircraftSpec = {
  id: 'roland-dvi',
  name: 'Roland D.VI',
  shortName: 'Roland D.VI',
  description:
    'Late-war German clinker-built boat-hull fighter with a 200 hp Benz Bz.IIIa. Light, nimble, and fast-climbing with superb pilot visibility.',
  country: 'Germany',
  side: 'Central',
  year: 1918,
  era: 'WW1',
  tier: 4,
  nicheGrade: 'A',
  niche: 'Agile Inline',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',
  engineType: 'Inline',

  toughness: 1.15, // sturdy clinker-built spruce boat-hull fuselage
  historical: {
    topSpeed: [{ altitude: 0, kmh: 200 }],
    climb: { altitude: 3_000, seconds: 630 },
    source:
      'Roland D.VIb with 200 hp Benz Bz.IIIa: ~200 km/h at sea level, 3,000 m in 10 min 30 s (630 s).',
  },
  mass: 846,
  wingArea: 22.1,

  // Generous 22.1 m² wing area & clean single-bay bracing: brisk climb and agile sustained turns.
  clAlpha: 4.35,
  stallAlpha: 0.30,
  cd0: 0.0440,
  inducedDragK: 0.078,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 149_000, // 200 hp Benz Bz.IIIa (naturally aspirated)
  staticThrust: 2_980,
  propEfficiency: 0.77,
  engineSpool: 2.3,
  propeller: {
    rotation: 1, // direct-drive Benz Bz.IIIa inline-6 (clockwise seen from cockpit)
    torqueRoll: 0.11,
    slipstreamYaw: 0.07,
    pFactor: 0.45,
    gyroscopic: 0.05, // inline engine
    referenceSpeed: 40,
    speedFade: 1.5,
    instructorCancel: 0.45,
  },

  overspeed: {
    vne: 315 / 3.6, // strong clinker-built airframe
    warnAt: 0.9,
    damageTime: 3.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.78, -1.48, -0.58],
    tail: [0, -0.62, 3.66], // sits ~11.5° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 17,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.71, 0.96, 0.0], [-4.71, 0.96, 0.0], // upper wingtips
      [4.22, -0.28, 0.42], [-4.22, -0.28, 0.42], // lower wingtips
      [0, -1.24, -1.90], // propeller tip, pointing down
      [0, 1.02, 4.30], // top of the rudder
      [0, 1.00, 0.0], // top of the upper wing
    ],
  },

  cruiseSpeed: 48, // ~173 km/h
  guns: { rpm: 500, muzzleVelocity: 800, ammo: 500, damage: 10, dispersion: 0.0025 },

  maxPitchRate: 1.55,
  maxRollRate: 1.65,
  maxYawRate: 0.85,
  controlResponse: 5.8,
  controlRefSpeed: 36,
  controlLockSpeed: 78,
  pitchStability: 1.85,
  yawStability: 2.0,
  stallWingDrop: 1.8, // forgiving, nimble late-war handling
  maxG: 7.0,

  modelId: 'roland-dvi',
};
