import type { AircraftSpec } from '../types';

/**
 * Etrich / Rumpler Taube ("Dove", 1914), with the 100 hp Mercedes D.I 6-cyl inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 835 kg, wing area 28.0 m², span 14.00 m, length 8.20 m
 *   top speed ~119 km/h (74 mph) at sea level, stall ~69 km/h
 *   climb to 2,600 ft (792 m) in 6 min (360 s)
 *   observer-only flexible light MG/carbine (`gunner_1`, front cockpit) + 4×10 kg bomblets
 *
 * Character: Germany and Austria-Hungary's graceful bird-winged 1914 pioneer monoplane.
 * Built for inherent stability like a falling Zanonia seed, with swept translucent cream
 * wings braced by an under-wing bridge truss — steady and surprisingly sprightly in climb,
 * but slow to roll and turn due to its flexible wing-warping controls.
 */
export const etrichTaube: AircraftSpec = {
  id: 'etrich-taube',
  name: 'Etrich Taube',
  shortName: 'Taube',
  description: 'German/Austro-Hungarian 1914 "Dove" reconnaissance monoplane with swept translucent Zanonia-seed wings, under-wing bridge truss, and a 100 hp Mercedes inline. Graceful and stable, but slow to turn with wing-warping control.',
  country: 'Germany',
  side: 'Central',
  year: 1914,
  era: 'WW1',
  tier: 1,
  nicheGrade: 'C',
  niche: 'Pioneer Recon',
  planeType: 'Recon',
  ww1Role: 'Army Cooperation',
  engineType: 'Inline',
  toughness: 0.9,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 119 }],
    climb: { altitude: 792, seconds: 360 },
    source: '100 hp Mercedes D.I late Rumpler Taube: 74 mph (119 km/h) at sea level, 2,600 ft (792 m) in 6 min.',
  },
  mass: 835,
  wingArea: 28.0,

  clAlpha: 4.4,
  stallAlpha: 0.295,
  cd0: 0.0711, // exposed under-wing bridge truss, kingposts & warping wires
  inducedDragK: 0.075,
  sideForceCoef: 1.0,
  idleDrag: 0.018,

  enginePower: 74_600, // 100 hp Mercedes D.I 6-cyl inline
  staticThrust: 2_550,
  propEfficiency: 0.74,
  engineSpool: 2.3,
  propeller: {
    rotation: 1,
    torqueRoll: 0.09,
    slipstreamYaw: 0.06,
    pFactor: 0.36,
    gyroscopic: 0.04,
    referenceSpeed: 28,
    speedFade: 1.6,
    instructorCancel: 0.54,
  },

  overspeed: {
    vne: 195 / 3.6, // early wire-warped monoplane
    warnAt: 0.9,
    damageTime: 2.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.82, -1.50, -0.84],
    tail: [0, -0.58, 4.92],
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 12,
    maxSinkRate: 3.3,
    strikePoints: [
      [7.00, 0.24, 0.32], [-7.00, 0.24, 0.32], // swept dove wingtips
      [0, -1.16, -2.24], // propeller tip
      [0, 0.90, 5.86], // top of dove rudder
      [4.55, 1.16, 0.12], [-4.55, 1.16, 0.12], // outer bridge kingpost tops
    ],
  },

  cruiseSpeed: 29, // ~104 km/h
  // Observer armed with flexible early-war carbine/light MG.
  gunnerGuns: { rpm: 450, muzzleVelocity: 750, ammo: 400, damage: 10, dispersion: 0.0036, synchronised: false },
  bombs: { count: 4, massKg: 10, blastRadius: 22, blastDamage: 65, releaseCooldown: 0.45 },

  maxPitchRate: 0.90,
  maxRollRate: 0.70, // notoriously sluggish wing-warping lateral control
  maxYawRate: 0.58,
  controlResponse: 3.6,
  controlRefSpeed: 26,
  controlLockSpeed: 52,
  pitchStability: 2.30, // hands-off Zanonia stability
  yawStability: 2.15,
  stallWingDrop: 1.3,
  maxG: 4.0,

  modelId: 'etrich-taube',
};
