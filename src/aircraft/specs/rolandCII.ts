import type { AircraftSpec } from '../types';

/**
 * LFG Roland C.II "Walfisch" (1916), with the 160 hp Mercedes D.III six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 1,284 kg, wing area 26.0 m², span 10.30 m, length 7.70 m
 *   top speed ~165 km/h (103 mph) at SL, climb to 2,000 m in ~12 minutes (720 s)
 *   1 forward synchronised 7.92 mm Spandau + 1 rear Parabellum MG 14 on raised ring + 4×12.5 kg light bombs
 *
 * Character: One of the most aerodynamically advanced aircraft of 1916. Its plump, fish-like
 * Wickelrumpf wrapped-plywood monocoque fuselage filled the entire gap between lower and upper
 * wings, eliminating cabane struts and drag so completely that this two-seat recon biplane
 * outran almost every Allied scout of its day.
 */
export const rolandCII: AircraftSpec = {
  id: 'roland-cii',
  name: 'LFG Roland C.II "Walfisch"',
  shortName: 'Roland C.II',
  description: 'German 1916 streamlined "Whale" reconnaissance biplane with a 160 hp Mercedes inline. Its deep wrapped-plywood monocoque hull eliminates cabane struts for blistering 1916 speed, paired with a forward Spandau, raised rear Parabellum, and light bombs.',
  country: 'Germany',
  side: 'Central',
  year: 1916,
  era: 'WW1',
  tier: 2,
  nicheGrade: 'A',
  niche: 'Fast Streamlined Recon',
  planeType: 'Recon',
  ww1Role: 'Fighter-Recon',
  engineType: 'Inline',
  toughness: 1.2,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 165 }],
    climb: { altitude: 2_000, seconds: 720 },
    source: '160 hp Mercedes D.III: 165 km/h (103 mph) at sea level, 2,000 m in 12 min (4,000 m in 45 min).',
  },
  mass: 1284,
  wingArea: 26.0,

  clAlpha: 4.2,
  stallAlpha: 0.27,
  cd0: 0.0568,
  inducedDragK: 0.060,
  sideForceCoef: 1.15, // deep whale fuselage resists sideslip
  idleDrag: 0.014,

  enginePower: 119_300, // 160 hp (119.3 kW) Mercedes D.III
  staticThrust: 4_000,
  propEfficiency: 0.855,
  engineSpool: 2.5,
  propeller: {
    rotation: -1,
    torqueRoll: 0.10,
    slipstreamYaw: 0.07,
    pFactor: 0.40,
    gyroscopic: 0.04,
    referenceSpeed: 38,
    speedFade: 1.8,
    instructorCancel: 0.5,
  },

  overspeed: {
    vne: 275 / 3.6, // 275 km/h indicated
    warnAt: 0.9,
    damageTime: 3.2,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.88, -1.54, -0.72],
    tail: [0, -0.56, 4.30],
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 17,
    maxSinkRate: 3.4,
    strikePoints: [
      [5.15, 0.96, -0.05], [-5.15, 0.96, -0.05], // upper wingtips
      [4.95, -0.36, 0.18], [-4.95, -0.36, 0.18], // lower wingtips
      [0, -1.18, -2.26], // propeller tip
      [0, 1.32, 4.82], // top of tall rudder
      [0, 1.36, 0.16], // top of pilot / upper spine
    ],
  },

  cruiseSpeed: 41, // ~148 km/h
  // Forward synchronised 7.92 mm LMG 08/15 Spandau.
  guns: { rpm: 500, muzzleVelocity: 780, ammo: 500, damage: 10, dispersion: 0.0026, synchronised: true },
  // Rear raised-ring 7.92 mm Parabellum MG 14.
  gunnerGuns: { rpm: 650, muzzleVelocity: 780, ammo: 500, damage: 10, dispersion: 0.003, synchronised: false },
  bombs: { count: 4, massKg: 12.5, blastRadius: 24, blastDamage: 75, releaseCooldown: 0.35 },

  maxPitchRate: 1.12,
  maxRollRate: 1.16,
  maxYawRate: 0.70,
  controlResponse: 4.9,
  controlRefSpeed: 38,
  controlLockSpeed: 70,
  pitchStability: 1.95,
  yawStability: 2.05,
  stallWingDrop: 2.2,
  maxG: 5.2,

  modelId: 'roland-cii',
};
