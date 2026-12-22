import type { AircraftSpec } from '../types';

/**
 * Pfalz D.III (1917), with the 160 hp Mercedes D.IIIa six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 932 kg, wing area 22.17 m², span 9.40 m, length 6.95 m
 *   top speed ~173 km/h SL (~165 km/h at 3,000 m), climb to 3,000 m in ~15m 30s (930 s)
 *   two synchronised 7.92 mm LMG 08/15 "Spandau" machine guns, 500 rounds each
 *
 * Character: sleek Silbergrau shark-bodied fighter with a laminated Wickelrumpf
 * monocoque fuselage and a rigid two-spar lower wing. Slower to climb than the
 * Albatros D.III, but pilots prized its rock-steady gunnery, rugged airframe, and
 * fearless high-speed diving ability when bouncing Allied formations or balloons.
 */
export const pfalzDIII: AircraftSpec = {
  id: 'pfalz-diii',
  name: 'Pfalz D.III',
  shortName: 'Pfalz D.III',
  description:
    'Sleek Silbergrau German fighter with a laminated Wickelrumpf fuselage and rigid two-spar lower wing. Modest climb, but built like a tank for fearless high-speed dives.',
  country: 'Germany',
  side: 'Central',
  year: 1917,
  era: 'WW1',
  tier: 2,
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',
  engineType: 'Inline',
  niche: 'Sturdy Diver',
  nicheGrade: 'A',

  toughness: 1.25, // famously rigid two-spar lower wing and wrapped-plywood Wickelrumpf monocoque
  historical: {
    topSpeed: [
      { altitude: 0, kmh: 173 },
      { altitude: 3_000, kmh: 165 },
    ],
    climb: { altitude: 3_000, seconds: 930 },
    source:
      '173 km/h at sea level, ~165 km/h at 3,000 m, and 3,000 m climb in 15 min 30 s (930 s) with the 160 hp Mercedes D.IIIa.',
  },
  mass: 932,
  wingArea: 22.17,

  clAlpha: 4.35,
  stallAlpha: 0.29,
  cd0: 0.0518,
  inducedDragK: 0.080,
  sideForceCoef: 1.05,
  idleDrag: 0.014,

  enginePower: 119_300, // 160 hp (119.3 kW) Mercedes D.IIIa
  criticalAltitude: 750, // high-compression Mercedes D.IIIa held power well into mid-altitude
  staticThrust: 2_860,
  propEfficiency: 0.78,
  engineSpool: 2.2,
  propeller: {
    rotation: 1, // direct-drive Mercedes D.IIIa
    torqueRoll: 0.10,
    slipstreamYaw: 0.065,
    pFactor: 0.42,
    gyroscopic: 0.05,
    referenceSpeed: 41,
    speedFade: 1.5,
    instructorCancel: 0.48,
  },

  overspeed: {
    vne: 325 / 3.6, // rigid two-spar lower wing could dive fearlessly where Albatros shed wings
    warnAt: 0.92,
    damageTime: 4,
    recoveryRate: 0.18,
  },

  gear: {
    mainWheel: [0.80, -1.48, -0.58],
    tail: [0, -0.55, 3.98], // sits ~11.5° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 18,
    maxSinkRate: 3.6,
    strikePoints: [
      [4.70, 0.88, 0.04], [-4.70, 0.88, 0.04], // upper wingtips
      [4.37, -0.25, 0.36], [-4.37, -0.25, 0.36], // lower wingtips
      [0, -1.20, -2.02], // propeller tip, pointing down
      [0, 1.02, 4.32], // top of semicircular rudder
      [0, 0.92, 0], // top of upper wing
    ],
  },

  cruiseSpeed: 43, // ~155 km/h
  guns: { rpm: 500, muzzleVelocity: 800, ammo: 500, damage: 10, dispersion: 0.0024 },

  maxPitchRate: 1.28,
  maxRollRate: 1.42,
  maxYawRate: 0.68,
  controlResponse: 5.0,
  controlRefSpeed: 40,
  controlLockSpeed: 88, // crisp authority retained in high-speed dives
  pitchStability: 2.1,
  yawStability: 2.1,
  stallWingDrop: 2.8,
  maxG: 7.5,

  modelId: 'pfalz-diii',
};
