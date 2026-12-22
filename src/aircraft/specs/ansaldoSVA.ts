import type { AircraftSpec } from '../types';

/**
 * Ansaldo SVA (SVA.5, 1918), powered by the 200 hp SPA 6A inline-6 engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 1,050 kg, wing area 24.2 m², span 9.10 m (lower 7.64 m), length 8.10 m
 *   top speed ~230 km/h SL (one of the fastest WW1 aircraft — famous Vienna leaflet raid)
 *   climb to 3,000 m in ~570 s (9 min 30 s)
 *   twin synchronised .303 Vickers machine guns (500 rounds each) + 2×25 kg light bombs
 *
 * Character: extraordinarily clean high-speed raider and reconnaissance-fighter.
 * Its wire-free rigid Warren-truss interplane bracing and razor-keeled plywood
 * fuselage yield remarkably low drag, delivering 230 km/h top speed on just 200 hp
 * alongside strong diving speed and light strike capability.
 */
export const ansaldoSVA: AircraftSpec = {
  id: 'ansaldo-sva',
  name: 'Ansaldo SVA',
  shortName: 'Ansaldo SVA',
  description:
    'One of the fastest aircraft of WW1 — famous for the 1918 raid over Vienna. Wire-free rigid Warren-truss biplane wings, 200 hp SPA 6A inline-6, 230 km/h speed, and 2×25 kg bombs.',
  country: 'Italy',
  side: 'Allies',
  year: 1918,
  era: 'WW1',
  tier: 4,
  nicheGrade: 'S',
  niche: 'High-Speed Raider',
  planeType: 'Recon',
  ww1Role: 'Fighter-Recon',
  engineType: 'Inline',
  toughness: 1.25,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 230 }],
    climb: { altitude: 3_000, seconds: 570 },
    source:
      '200 hp SPA 6A inline-6 (SVA.5): 230 km/h at sea level, 3,000 m in 9 min 30 s (570 s); loaded mass 1,050 kg, wing area 24.2 m².',
  },
  mass: 1050,
  wingArea: 24.2,

  clAlpha: 4.35,
  stallAlpha: 0.265,
  cd0: 0.0281, // exceptionally clean wire-free Warren-truss airframe
  inducedDragK: 0.078, // high-aspect-ratio clean unequal-span wings
  sideForceCoef: 1.0,
  idleDrag: 0.014,

  enginePower: 149_000, // 200 hp SPA 6A inline-6
  staticThrust: 4_150,
  propEfficiency: 0.795,
  engineSpool: 2.2,
  propeller: {
    rotation: 1, // direct-drive SPA 6A inline-6
    torqueRoll: 0.09,
    slipstreamYaw: 0.06,
    pFactor: 0.45,
    gyroscopic: 0.04,
    referenceSpeed: 48,
    speedFade: 1.6,
    instructorCancel: 0.5,
  },

  overspeed: {
    vne: 345 / 3.6, // rigid Warren-truss & plywood airframe built for high-speed raids
    warnAt: 0.9,
    damageTime: 4.4,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.84, -1.55, -0.78],
    tail: [0, -0.58, 4.78], // sits ~9.9° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 19,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.55, 1.03, 0.0], [-4.55, 1.03, 0.0], // upper wingtips
      [3.82, -0.32, 0.42], [-3.82, -0.32, 0.42], // lower wingtips
      [0, -1.16, -2.57], // propeller tip, pointing down
      [0, 1.12, 5.14], // top of rudder
      [0, 0.96, -0.10], // top of upper wing centre section
    ],
  },

  cruiseSpeed: 57, // ~205 km/h
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0022, synchronised: true },
  bombs: { count: 2, massKg: 25, blastRadius: 30, blastDamage: 100, releaseCooldown: 0.35 },

  maxPitchRate: 1.18,
  maxRollRate: 1.38,
  maxYawRate: 0.66,
  controlResponse: 5.2,
  controlRefSpeed: 46,
  controlLockSpeed: 92,
  pitchStability: 2.2,
  yawStability: 2.3,
  stallWingDrop: 2.8,
  maxG: 7.4,

  modelId: 'ansaldo-sva',
};
