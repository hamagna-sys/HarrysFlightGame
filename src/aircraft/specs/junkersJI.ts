import type { AircraftSpec } from '../types';

/**
 * Junkers J.I (J 4) (1917), with the 200 hp Benz Bz.IV six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 2,176 kg (including a 5 mm chrome-nickel steel armoured fuselage bathtub!)
 *   wing area 49.4 m² (thick cantilever all-metal sesquiplane), span 16.00 m (lower 10.70 m), length 9.10 m
 *   top speed ~155 km/h (96 mph), stall ~86 km/h, ceiling ~4,000 m
 *   climb to 2,000 m in ~32 minutes (1,920 s)
 *   one forward synchronised 7.92 mm Spandau + one rear Parabellum MG 14 on raised ring + 6 × 25 kg light bombs
 *
 * Character: nicknamed the "Möbelwagen" (Furniture Van), the Junkers J.I was the world's first
 * mass-produced all-metal aircraft and a true flying tank for infantry-contact and trench attack.
 * Heavy and deliberate in the climb, its thick wire-free corrugated duralumin wings and 5 mm
 * chrome-nickel steel bathtub shrug off ground fire and enemy bursts that shred wood-and-fabric planes.
 */
export const junkersJI: AircraftSpec = {
  id: 'junkers-ji',
  name: 'Junkers J.I',
  shortName: 'Junkers J.I',
  description:
    'Iconic 1917 German all-metal armoured ground-attack sesquiplane ("Möbelwagen") with a 200 hp Benz Bz.IV inline. Heavy and slow to climb, but its 5 mm steel bathtub and corrugated cantilever wings shrug off punishing fire.',
  country: 'Germany',
  side: 'Central',
  year: 1917,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'S',
  niche: 'Armoured Ground-Attack',
  planeType: 'Attack',
  ww1Role: 'Ground Attack',
  engineType: 'Inline',

  toughness: 1.58, // corrugated all-metal cantilever airframe + 5 mm steel armoured tub
  protection: { crew: 2.0, engine: 1.8, fuel: 1.9, fireRisk: 0.4 },

  historical: {
    topSpeed: [{ altitude: 0, kmh: 155 }],
    climb: { altitude: 2_000, seconds: 1_920 },
    source: '200 hp Benz Bz.IV inline-6: 155 km/h (96 mph) at sea level, 2,000 m in 32 min (1,920 s).',
  },
  mass: 2176,
  wingArea: 49.4,

  clAlpha: 4.6,
  stallAlpha: 0.32, // thick high-lift cambered Junkers cantilever wing: gentle ~78 km/h stall
  cd0: 0.0365, // wire-free cantilever metal wings, though thick corrugated airfoil & boxy armoured nose
  inducedDragK: 0.079,
  sideForceCoef: 1.05,
  idleDrag: 0.015,

  enginePower: 149_000, // 200 hp Benz Bz.IV inline-6
  staticThrust: 5_400, // large coarse-blade wooden prop: pulls the 2.2-tonne armoured tub cleanly off grass
  propEfficiency: 0.779,
  engineSpool: 2.1,
  propeller: {
    rotation: -1, // Benz Bz.IV turns anticlockwise seen from cockpit
    torqueRoll: 0.09,
    slipstreamYaw: 0.06,
    pFactor: 0.38,
    gyroscopic: 0.04,
    referenceSpeed: 34,
    speedFade: 1.8,
    instructorCancel: 0.55,
  },

  overspeed: {
    vne: 270 / 3.6, // rugged cantilever all-metal airframe
    warnAt: 0.9,
    damageTime: 4.2,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [1.18, -1.86, -0.78],
    tail: [0, -0.66, 5.28], // sits ~11.2° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 17,
    maxSinkRate: 3.8, // heavy armoured undercarriage built for rough frontline grass fields
    strikePoints: [
      [8.00, 1.83, 0.10], [-8.00, 1.83, 0.10], // upper wingtips (16.00 m span)
      [5.35, -0.21, 0.30], [-5.35, -0.21, 0.30], // lower stub wingtips (10.70 m span)
      [0, -1.36, -2.84], // propeller tip, pointing down
      [0, 1.52, 5.85], // top of tall Junkers rudder
      [0, 1.59, -0.40], // top of upper wing centre section
    ],
  },

  cruiseSpeed: 36, // ~130 km/h
  // Forward synchronised 7.92 mm LMG 08/15 Spandau.
  guns: { rpm: 500, muzzleVelocity: 780, ammo: 500, damage: 10, dispersion: 0.0026, synchronised: true },
  // Rear raised-ring 7.92 mm Parabellum MG 14.
  gunnerGuns: { rpm: 650, muzzleVelocity: 780, ammo: 500, damage: 10, dispersion: 0.003, synchronised: false },
  // 6 × 25 kg light infantry-support bombs on under-wing racks.
  bombs: { count: 6, massKg: 25, blastRadius: 30, blastDamage: 100, releaseCooldown: 0.35 },

  maxPitchRate: 1.02,
  maxRollRate: 0.98,
  maxYawRate: 0.64,
  controlResponse: 4.4,
  controlRefSpeed: 34,
  controlLockSpeed: 64,
  pitchStability: 2.1,
  yawStability: 2.1,
  stallWingDrop: 1.9, // gentle, predictable thick cantilever Junkers wing
  maxG: 5.0,

  modelId: 'junkers-ji',
};
