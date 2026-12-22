import type { AircraftSpec } from '../types';

/**
 * Bristol F.2b Fighter ("Brisfit", 1917), with the 275 hp Rolls-Royce Falcon III V12.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 1,259 kg, wing area 37.6 m², span 11.96 m, length 7.87 m
 *   top speed ~198 km/h (123 mph) at sea level / 1,500 m, stall ~77 km/h, ceiling ~5,500 m
 *   climb to 10,000 ft (3,048 m) in 11 min 30 s (690 s)
 *   one forward synchronised .303 Vickers + twin .303 Lewis on rear Scarff ring
 *
 * Character: the finest two-seat fighter of the First World War. Fast, strong, and agile
 * enough to throw around like a single-seat scout — once RFC crews stopped flying it
 * defensively and attacked aggressively while letting the rear gunner sweep their tail
 * with twin Lewis guns, the Brisfit dominated the Western Front.
 */
export const bristolF2b: AircraftSpec = {
  id: 'bristol-f2b',
  name: 'Bristol F.2b Fighter',
  shortName: 'Bristol F.2b',
  description: 'British 1917 two-seat fighter ("Brisfit") with a 275 hp Rolls-Royce Falcon V12. Fights like a scout up front with a Vickers while its rear gunner covers the tail with twin Lewis guns.',
  country: 'Britain',
  side: 'Allies',
  year: 1917,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'S',
  niche: 'Two-Seat Fighter',
  planeType: 'Fighter',
  ww1Role: 'Fighter-Recon',
  engineType: 'Inline',
  toughness: 1.15,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 198 }],
    climb: { altitude: 3_048, seconds: 690 },
    source: '275 hp Rolls-Royce Falcon III: 123 mph (198 km/h) low altitude, 10,000 ft (3,048 m) in 11.5 min.',
  },
  mass: 1259,
  wingArea: 37.6,

  clAlpha: 4.25,
  stallAlpha: 0.27,
  cd0: 0.0337,
  inducedDragK: 0.095,
  sideForceCoef: 1.05,
  idleDrag: 0.015,

  enginePower: 205_000, // 275 hp Rolls-Royce Falcon III
  staticThrust: 4_780,
  propEfficiency: 0.70,
  engineSpool: 2.6,
  propeller: {
    rotation: 1,
    torqueRoll: 0.14,
    slipstreamYaw: 0.08,
    pFactor: 0.48,
    gyroscopic: 0.05,
    referenceSpeed: 40,
    speedFade: 1.8,
    instructorCancel: 0.5,
  },

  overspeed: {
    vne: 320 / 3.6, // 320 km/h indicated (very strong two-bay airframe)
    warnAt: 0.9,
    damageTime: 3.4,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.88, -1.62, -0.78],
    tail: [0, -0.62, 4.55],
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 16,
    maxSinkRate: 3.5,
    strikePoints: [
      [5.98, 1.08, -0.10], [-5.98, 1.08, -0.10], // upper wingtips
      [5.98, -0.58, 0.20], [-5.98, -0.58, 0.20], // lower wingtips
      [0, -1.18, -2.58], // propeller tip
      [0, 1.08, 4.85], // top of rudder
      [0, 1.08, -0.25], // top of upper wing
    ],
  },

  cruiseSpeed: 47, // ~170 km/h
  // Forward synchronised .303 Vickers (500 rounds).
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0025, synchronised: true },
  // Rear Scarff ring twin .303 Lewis guns (combined ~900 rpm, 600 rounds).
  gunnerGuns: { rpm: 900, muzzleVelocity: 745, ammo: 600, damage: 10, dispersion: 0.0032, synchronised: false },

  maxPitchRate: 1.22,
  maxRollRate: 1.32,
  maxYawRate: 0.72,
  controlResponse: 5.4,
  controlRefSpeed: 38,
  controlLockSpeed: 76,
  pitchStability: 1.75,
  yawStability: 1.9,
  stallWingDrop: 2.2,
  maxG: 5.8,

  modelId: 'bristol-f2b',
};
