import type { AircraftSpec } from '../types';

/**
 * Caproni Ca.3 (Ca.33, 1916), iconic Italian three-engine twin-boom heavy bomber
 * powered by three 150 hp Isotta-Fraschini V.4B inline-6 engines (two boom-mounted
 * tractors + one central nacelle pusher).
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 3,812 kg, wing area 95.6 m², span 22.74 m, length 11.05 m
 *   top speed ~137 km/h SL, stall ~68 km/h, ceiling ~4,500 m
 *   two defensive 6.5 mm Fiat-Revelli machine-gun mounts (nose + elevated dorsal cage)
 *
 * Character: Italy's signature Great War heavy bomber that flew long-range Alpine raids
 * against Austro-Hungarian targets. Huge 22.74 m three-bay rectangular biplane wings,
 * twin tail booms, triple Italian tricolour rudders, and steady, forgiving heavy-bomber handling.
 */
export const caproniCa3: AircraftSpec = {
  id: 'caproni-ca3',
  name: 'Caproni Ca.3',
  shortName: 'Caproni Ca.3',
  description:
    'Italian 1916 three-engine twin-boom heavy bomber with two tractor and one central pusher Isotta-Fraschini inline engines. Wide three-bay wings, triple rudders, and steady heavy-bomber handling.',
  country: 'Italy',
  side: 'Allies',
  year: 1916,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'A',
  niche: 'Twin-Boom Heavy Bomber',
  planeType: 'Bomber',
  ww1Role: 'Bomber',
  engineType: 'Inline',

  toughness: 2.65, // rugged twin-boom tri-motor heavy bomber airframe
  protection: { engine: 1.6, fuel: 2.0, fireRisk: 0.45 },

  mass: 3812,
  wingArea: 95.6,

  clAlpha: 4.6,
  stallAlpha: 0.37,
  cd0: 0.0642,
  inducedDragK: 0.055,
  sideForceCoef: 1.05,
  idleDrag: 0.016,

  enginePower: 336_000, // 3 x 112 kW (450 hp total)
  staticThrust: 9_800,
  propEfficiency: 0.75,
  engineSpool: 1.6,
  propeller: {
    rotation: 1,
    torqueRoll: 0.04,
    slipstreamYaw: 0.03,
    pFactor: 0.24,
    gyroscopic: 0.02,
    referenceSpeed: 32,
    speedFade: 1.5,
    instructorCancel: 0.6,
  },

  overspeed: {
    vne: 195 / 3.6,
    warnAt: 0.9,
    damageTime: 3.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [2.75, -1.96, -0.30],
    tail: [0, -0.78, 5.75],
    rollingFriction: 0.055,
    tailFriction: 0.09,
    tailUpSpeed: 14,
    maxSinkRate: 2.8,
    strikePoints: [
      [11.37, 1.74, 0.24], [-11.37, 1.74, 0.24], // upper wingtips
      [11.37, -0.46, 0.24], [-11.37, -0.46, 0.24], // lower wingtips
      [0, 2.20, 6.50], // top of centre rudder
      [0, -0.15, -3.44], // central nacelle nose
    ],
  },

  cruiseSpeed: 33, // ~119 km/h
  guns: {
    rpm: 600,
    muzzleVelocity: 740,
    ammo: 500,
    damage: 10,
    dispersion: 0.003,
    synchronised: false,
  },
  bombs: {
    count: 10,
    massKg: 45,
    blastRadius: 36,
    blastDamage: 140,
    releaseCooldown: 0.45,
  },

  maxPitchRate: 0.90,
  maxRollRate: 0.80,
  maxYawRate: 0.55,
  controlResponse: 4.1,
  controlRefSpeed: 24,
  controlLockSpeed: 54,
  pitchStability: 2.2,
  yawStability: 2.2,
  stallWingDrop: 1.1,
  maxG: 4.4,

  modelId: 'caproni-ca3',
};
