import type { AircraftSpec } from '../types';

/**
 * Pfalz D.XII (1918), with the 180 hp (134 kW) Mercedes D.IIIaü six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 897 kg, wing area 21.7 m², span 9.00 m, length 6.35 m
 *   top speed ~185 km/h SL, climb to 3,000 m in ~11 min 30 s (690 s), ceiling ~5,600 m
 *   two synchronised 7.92 mm LMG 08/15 "Spandau" machine guns, 500 rounds each
 *
 * Character: often mistaken for a Fokker D.VII at a glance because of its flat car-style
 * nose radiator, yet built on an entirely different philosophy — thin, wire-braced two-bay
 * wings and Pfalz's ultra-strong Wickelrumpf wrapped-plywood monocoque fuselage. Less agile
 * in a slow turning fight than the D.VII or Roland D.VI, it excels as an Energy Diver:
 * rock-steady at high speed, able to dive steeply without flutter (Vne 330 km/h), and tough
 * enough to soak up punishment before zooming back to altitude.
 */
export const pfalzDXII: AircraftSpec = {
  id: 'pfalz-dxii',
  name: 'Pfalz D.XII',
  shortName: 'Pfalz D.XII',
  description:
    'Late-war German two-bay biplane with a 180 hp Mercedes D.IIIaü and wrapped plywood fuselage. Built like a tank for steep high-speed dives.',
  country: 'Germany',
  side: 'Central',
  year: 1918,
  era: 'WW1',
  tier: 4,
  nicheGrade: 'A',
  niche: 'Energy Diver',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',
  engineType: 'Inline',

  toughness: 1.25, // Wickelrumpf wrapped plywood fuselage + rigid two-bay wire-braced wings
  historical: {
    topSpeed: [{ altitude: 0, kmh: 185 }],
    climb: { altitude: 3_000, seconds: 690 },
    source:
      '180 hp Mercedes D.IIIaü: ~185 km/h at sea level, 3,000 m in 11 min 30 s (690 s); noted for exceptional diving strength.',
  },
  mass: 897,
  wingArea: 21.7,

  // Thin, wire-braced two-bay wings: fast in a dive, cleaner high-speed control, firmer stall than a Fokker D.VII.
  clAlpha: 4.3,
  stallAlpha: 0.28,
  cd0: 0.0490,
  inducedDragK: 0.088,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 134_000, // 180 hp Mercedes D.IIIaü
  criticalAltitude: 1_000, // over-compressed D.IIIaü altitude rating
  staticThrust: 3_120,
  propEfficiency: 0.77,
  engineSpool: 2.2,
  propeller: {
    rotation: 1, // direct-drive Mercedes inline-6 (clockwise seen from cockpit)
    torqueRoll: 0.11,
    slipstreamYaw: 0.07,
    pFactor: 0.45,
    gyroscopic: 0.05, // inline crankshaft only
    referenceSpeed: 42,
    speedFade: 1.5,
    instructorCancel: 0.45,
  },

  overspeed: {
    vne: 330 / 3.6, // famously rugged two-bay diver
    warnAt: 0.9,
    damageTime: 4,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.76, -1.46, -0.56],
    tail: [0, -0.56, 3.68], // sits ~12.0° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 18,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.50, 0.96, 0.0], [-4.50, 0.96, 0.0], // upper wingtips
      [4.00, -0.32, 0.45], [-4.00, -0.32, 0.45], // lower wingtips
      [0, -1.20, -1.92], // propeller tip, pointing down
      [0, 1.04, 4.35], // top of the squared-off rudder
      [0, 1.00, 0.0], // top of the upper wing
    ],
  },

  cruiseSpeed: 46, // ~165 km/h
  guns: { rpm: 500, muzzleVelocity: 800, ammo: 500, damage: 10, dispersion: 0.0025 },

  maxPitchRate: 1.32,
  maxRollRate: 1.55,
  maxYawRate: 0.74,
  controlResponse: 5.4,
  controlRefSpeed: 40,
  controlLockSpeed: 86, // stays crisp at high dive speed
  pitchStability: 2.0,
  yawStability: 2.1,
  stallWingDrop: 3.0,
  maxG: 7.2,

  modelId: 'pfalz-dxii',
};
