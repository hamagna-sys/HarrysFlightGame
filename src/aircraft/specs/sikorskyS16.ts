import type { AircraftSpec } from '../types';

/**
 * Sikorsky S-16 (1916), with the 100 hp Gnome Monosoupape 9-cylinder rotary engine
 * (late production escort fighter fit).
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 676 kg, wing area 25.36 m², span 8.40 m, length 6.20 m
 *   top speed ~135 km/h at sea level, stall ~62 km/h, climb to 2,000 m in ~12 min (720 s)
 *   1 synchronised 7.7 mm Lavrov/Vickers machine gun (400 rounds)
 *
 * Character: Igor Sikorsky's compact Imperial Russian escort fighter, built to guard
 * the giant Ilya Muromets heavy bombers. Modestly powered and slow in straight-line
 * speed, but its generous 25.36 m² equal-span wings give an extraordinarily low wing
 * loading (26.7 kg/m²), a feather-gentle ~62 km/h stall, and tight, forgiving turns.
 */
export const sikorskyS16: AircraftSpec = {
  id: 'sikorsky-s16',
  name: 'Sikorsky S-16',
  shortName: 'Sikorsky S-16',
  description:
    'Imperial Russian 1916 escort biplane by Igor Sikorsky with a 100 hp Gnome Monosoupape rotary and one synchronised 7.7 mm MG. Slow, but feather-gentle at the stall and a tight, nimble turner.',
  country: 'Russia',
  side: 'Allies',
  year: 1916,
  era: 'WW1',
  tier: 1,
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Early-Scout',
  engineType: 'Rotary',
  niche: 'Escort Dogfighter',
  nicheGrade: 'B',

  toughness: 1.0,
  historical: {
    topSpeed: [{ altitude: 0, kmh: 135 }],
    climb: { altitude: 2_000, seconds: 720 },
    source:
      '100 hp Gnome Monosoupape 9-cyl rotary. 135 km/h at sea level; 2,000 m in 12 minutes (720 s).',
  },
  mass: 676,
  wingArea: 25.36,

  // Generous 25.36 m² equal-span wings: ~62 km/h gentle stall and crisp sustained turning.
  clAlpha: 4.65,
  stallAlpha: 0.31,
  cd0: 0.0568,
  inducedDragK: 0.078,
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 74_600, // 100 hp (74.6 kW) Gnome Monosoupape 9-cyl rotary
  staticThrust: 2_250,
  propEfficiency: 0.735,
  engineSpool: 3.1,
  propeller: {
    rotation: 1, // Gnome Monosoupape rotary turns clockwise seen from the cockpit
    torqueRoll: 0.18,
    slipstreamYaw: 0.10,
    pFactor: 0.56,
    gyroscopic: 0.13,
    referenceSpeed: 30,
    speedFade: 1.15,
    instructorCancel: 0.40,
    turnBias: 0.13,
  },

  overspeed: {
    vne: 235 / 3.6, // light early-war wire-braced escort biplane
    warnAt: 0.9,
    damageTime: 2.8,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.74, -1.44, -0.52],
    tail: [0, -0.54, 3.45], // sits ~12.8° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 13,
    maxSinkRate: 3.5,
    strikePoints: [
      [4.20, 1.17, -0.10], [-4.20, 1.17, -0.10], // upper wingtips
      [4.20, -0.29, 0.14], [-4.20, -0.29, 0.14], // lower wingtips
      [0, -1.12, -1.94], // propeller tip, pointing down
      [0, 0.96, 4.19], // top of Sikorsky rudder
      [0, 1.11, -0.10], // top of upper wing centre section
    ],
  },

  cruiseSpeed: 33, // ~119 km/h
  // Single synchronised 7.7 mm Lavrov/Vickers MG, 400 rounds.
  guns: { rpm: 480, muzzleVelocity: 745, ammo: 400, damage: 10, dispersion: 0.0028 },

  maxPitchRate: 1.50,
  maxRollRate: 1.48,
  maxYawRate: 0.92,
  controlResponse: 5.8,
  controlRefSpeed: 27,
  controlLockSpeed: 58,
  pitchStability: 1.9,
  yawStability: 1.95,
  stallWingDrop: 1.5, // very gentle, forgiving stall
  maxG: 5.5,

  modelId: 'sikorsky-s16',
};
