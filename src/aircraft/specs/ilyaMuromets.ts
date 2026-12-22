import type { AircraftSpec } from '../types';

/**
 * Sikorsky Ilya Muromets Type V / G (1914), powered by four 150 hp RBVZ / Sunbeam
 * inline-6 tractor engines mounted abreast along the lower wing.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 4,600 kg, wing area 125 m², span 29.80 m (upper) / 21.00 m (lower), length 17.50 m
 *   top speed ~130 km/h SL, stall ~60–68 km/h, ceiling ~3,000 m
 *   defensive 7.62 mm Maxim / Lewis machine guns (500 rounds per gun), 12 x 40 kg bombs
 *
 * Character: The world's first four-engined heavy bomber — an Imperial Russian sky-dreadnought
 * derived from Igor Sikorsky's panoramic-nosed airliner. Massive unequal-span biplane wings,
 * majestic heavy-bomber handling, rugged airframe, and the first dedicated tail-gunner cockpit
 * in aviation history.
 */
export const ilyaMuromets: AircraftSpec = {
  id: 'ilya-muromets',
  name: 'Sikorsky Ilya Muromets',
  shortName: 'Ilya Muromets',
  description:
    'Imperial Russian 1914 four-engine heavy bomber with four 150 hp inline-6 tractor engines abreast on the lower wing. Huge 29.8 m unequal-span biplane wings, glazed salon nose, triple rudders, and dorsal + tail stinger gunners.',
  country: 'Russia',
  side: 'Allies',
  year: 1914,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'A',
  niche: 'Four-Engine Heavy Bomber',
  planeType: 'Bomber',
  ww1Role: 'Bomber',
  engineType: 'Inline',

  toughness: 2.8, // massive four-engine multi-bay heavy bomber airframe
  protection: { crew: 1.45, engine: 1.8, fuel: 2.1, fireRisk: 0.4 },

  historical: {
    topSpeed: [{ altitude: 0, kmh: 130 }],
    climb: { altitude: 2_000, seconds: 1_200 },
    source:
      'Ilya Muromets Type V / G (four 150 hp Sunbeam / RBVZ): ~130 km/h SL, 2,000 m in ~20 minutes.',
  },
  mass: 4600,
  wingArea: 125,

  clAlpha: 4.6,
  stallAlpha: 0.38,
  cd0: 0.0725,
  inducedDragK: 0.066,
  sideForceCoef: 1.0,
  idleDrag: 0.017,

  enginePower: 448_000, // 4 x 112 kW (600 hp total)
  staticThrust: 12_400,
  propEfficiency: 0.74,
  engineSpool: 1.4,
  propeller: {
    rotation: 1,
    torqueRoll: 0.03,
    slipstreamYaw: 0.025,
    pFactor: 0.22,
    gyroscopic: 0.02,
    referenceSpeed: 28,
    speedFade: 1.5,
    instructorCancel: 0.65,
  },

  overspeed: {
    vne: 185 / 3.6,
    warnAt: 0.9,
    damageTime: 3.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [1.75, -2.28, -0.85],
    tail: [0, -0.88, 10.10],
    rollingFriction: 0.055,
    tailFriction: 0.09,
    tailUpSpeed: 13,
    maxSinkRate: 2.6,
    strikePoints: [
      [14.90, 2.38, 0.65], [-14.90, 2.38, 0.65], // upper wingtips
      [10.50, -0.46, 0.50], [-10.50, -0.46, 0.50], // lower wingtips
      [0, 2.46, 9.65], // top of central rudder
      [0, -0.15, -5.78], // glazed nose prow
    ],
  },

  cruiseSpeed: 31, // ~112 km/h
  guns: { rpm: 550, muzzleVelocity: 740, ammo: 500, damage: 10, dispersion: 0.003 },
  bombs: { count: 12, massKg: 40, blastRadius: 38, blastDamage: 145, releaseCooldown: 0.45 },

  maxPitchRate: 0.82,
  maxRollRate: 0.72,
  maxYawRate: 0.50,
  controlResponse: 3.8,
  controlRefSpeed: 22,
  controlLockSpeed: 50,
  pitchStability: 2.3,
  yawStability: 2.3,
  stallWingDrop: 0.9,
  maxG: 4.0,

  modelId: 'ilya-muromets',
};
