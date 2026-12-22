import type { AircraftSpec } from '../types';

/**
 * Royal Aircraft Factory B.E.2c (1914), with the 90 hp RAF 1a air-cooled V8 engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   typical loaded mass 970 kg (max gross 1,066 kg), wing area 34.5 m², span 11.28 m, length 8.31 m
 *   top speed ~116 km/h (72 mph) at 6,500 ft (1,981 m), stall ~69 km/h, ceiling ~3,000 m
 *   climb to 6,500 ft (1,981 m) in ~24 min (1,440 s)
 *   observer-only flexible .303 Lewis gun (485 rds, forward cockpit) + 4×25 kg light bombs
 *
 * Character: the iconic early-war British reconnaissance biplane ("Quirk"), deliberately
 * engineered by E.T. Busk for hands-off inherent stability. Gentle to fly and steady for
 * artillery spotting and light bombing, but sluggish to turn and famously vulnerable when
 * caught by faster synchronised-gun scouts like the Fokker Eindecker.
 */
export const rafBE2c: AircraftSpec = {
  id: 'raf-be2c',
  name: 'Royal Aircraft Factory B.E.2c',
  shortName: 'B.E.2c',
  description: 'British 1914 two-seat reconnaissance biplane ("Quirk") with a 90 hp RAF 1a V8 and tall vertical exhaust stacks. Inherently stable for spotting, with an observer Lewis gun in the front seat and light bombs.',
  country: 'Britain',
  side: 'Allies',
  year: 1914,
  era: 'WW1',
  tier: 1,
  nicheGrade: 'C',
  niche: 'Stable Recon',
  planeType: 'Recon',
  ww1Role: 'Army Cooperation',
  engineType: 'Inline',
  toughness: 1.0,

  historical: {
    topSpeed: [{ altitude: 1_981, kmh: 116 }],
    climb: { altitude: 1_981, seconds: 1_440 },
    source: '90 hp RAF 1a V8: 72 mph (116 km/h) at 6,500 ft (1,981 m), 6,500 ft in ~24 min (loaded recon trim).',
  },
  mass: 970,
  wingArea: 34.5,

  clAlpha: 4.3,
  stallAlpha: 0.285,
  cd0: 0.0453,
  inducedDragK: 0.072,
  sideForceCoef: 1.08,
  idleDrag: 0.016,

  enginePower: 67_100, // 90 hp RAF 1a air-cooled V8
  staticThrust: 2_450,
  propEfficiency: 0.76,
  engineSpool: 2.3,
  propeller: {
    rotation: 1,
    torqueRoll: 0.09,
    slipstreamYaw: 0.06,
    pFactor: 0.36,
    gyroscopic: 0.04,
    referenceSpeed: 28,
    speedFade: 1.7,
    instructorCancel: 0.56,
  },

  overspeed: {
    vne: 210 / 3.6, // 210 km/h indicated
    warnAt: 0.9,
    damageTime: 3.0,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.80, -1.52, -0.78],
    tail: [0, -0.58, 4.86],
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 13,
    maxSinkRate: 3.4,
    strikePoints: [
      [5.64, 1.44, -0.34], [-5.64, 1.44, -0.34], // upper wingtips
      [5.64, -0.08, 0.24], [-5.64, -0.08, 0.24], // lower wingtips
      [0, -1.04, -2.75], // propeller tip
      [0, 1.06, 5.56], // top of rudder
      [0, 1.16, -0.34], // upper centre section
    ],
  },

  cruiseSpeed: 29, // ~104 km/h
  // Observer-only flexible .303 Lewis in the front cockpit (no fixed pilot gun).
  gunnerGuns: { rpm: 500, muzzleVelocity: 745, ammo: 485, damage: 10, dispersion: 0.0034, synchronised: false },
  bombs: { count: 4, massKg: 25, blastRadius: 28, blastDamage: 95, releaseCooldown: 0.4 },

  maxPitchRate: 0.92,
  maxRollRate: 0.88,
  maxYawRate: 0.62,
  controlResponse: 4.0,
  controlRefSpeed: 26,
  controlLockSpeed: 54,
  pitchStability: 2.35, // famous Busk inherent stability
  yawStability: 2.25,
  stallWingDrop: 1.4,
  maxG: 4.4,

  modelId: 'raf-be2c',
};
