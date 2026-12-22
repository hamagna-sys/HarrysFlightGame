import type { AircraftSpec } from '../types';

/**
 * Royal Aircraft Factory FE.2b (1916), with the 160 hp Beardmore six-cylinder inline pusher engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 1,378 kg, wing area 45.9 m², span 14.55 m, length 9.83 m
 *   top speed ~147 km/h (91.5 mph), stall ~73 km/h, ceiling ~3,350 m
 *   climb to 6,500 ft (1,981 m) in ~18 minutes (1,080 s)
 *   observer-only .303 Lewis guns (nose flexible ring + elevated rear over-wing pillar)
 *
 * Character: sturdy British two-seat pusher fighter/reconnaissance biplane. The pilot has
 * no fixed guns at all — instead the observer sits right in the front nacelle with a wide
 * nose gun ring and an elevated rear Lewis pillar firing back over the top wing. Press F
 * to jump into either observer station while autopilot holds level flight, or let the AI
 * observer defend all round while you fly and drop light bombs.
 */
export const rafFE2b: AircraftSpec = {
  id: 'raf-fe2b',
  name: 'Royal Aircraft Factory FE.2b',
  shortName: 'FE.2b',
  description: 'British 1916 two-seat pusher fighter/recon biplane with a 160 hp Beardmore inline engine. No fixed pilot guns — armed with a nose observer turret, rear over-wing gun, and light bombs.',
  country: 'Britain',
  side: 'Allies',
  year: 1916,
  era: 'WW1',
  tier: 1,
  nicheGrade: 'B',
  niche: 'Two-Seat Pusher',
  planeType: 'Recon',
  ww1Role: 'Army Cooperation',
  engineType: 'Inline',
  toughness: 1.15,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 147 }],
    climb: { altitude: 1_981, seconds: 1_080 },
    source: '160 hp Beardmore FE.2b: 91.5 mph (147 km/h) at sea level, 6,500 ft (1,981 m) in ~18 min.',
  },
  mass: 1378,
  wingArea: 45.9,

  clAlpha: 4.2,
  stallAlpha: 0.28,
  cd0: 0.0380,
  inducedDragK: 0.10,
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 119_300, // 160 hp Beardmore inline
  staticThrust: 4_000,
  propEfficiency: 0.76,
  engineSpool: 2.2,
  propeller: {
    rotation: 1,
    torqueRoll: 0.08,
    slipstreamYaw: 0.06,
    pFactor: 0.35,
    gyroscopic: 0.04,
    referenceSpeed: 32,
    speedFade: 1.6,
    instructorCancel: 0.5,
    pusher: true,
  },

  overspeed: {
    vne: 220 / 3.6, // 220 km/h indicated
    warnAt: 0.9,
    damageTime: 3.2,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.96, -1.64, -0.52],
    tail: [0, -0.58, 5.75],
    rollingFriction: 0.055,
    tailFriction: 0.085,
    tailUpSpeed: 15,
    maxSinkRate: 3.2,
    strikePoints: [
      [7.275, 1.22, 0.10], [-7.275, 1.22, 0.10], // upper wingtips
      [7.275, -0.52, 0.12], [-7.275, -0.52, 0.12], // lower wingtips
      [0, -1.12, 1.62], // aft pusher propeller tip
      [0, 1.62, 5.95], // top of rudder
      [0, 0.12, -2.55], // nacelle nose
    ],
  },

  cruiseSpeed: 35, // ~126 km/h
  // Observer-only armament: nose ring Lewis + over-wing rear Lewis (no fixed pilot guns).
  gunnerGuns: { rpm: 550, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0032, synchronised: false },
  bombs: { count: 4, massKg: 50, blastRadius: 34, blastDamage: 120, releaseCooldown: 0.4 },

  maxPitchRate: 1.05,
  maxRollRate: 0.95,
  maxYawRate: 0.68,
  controlResponse: 4.5,
  controlRefSpeed: 30,
  controlLockSpeed: 58,
  pitchStability: 2.0,
  yawStability: 2.1,
  stallWingDrop: 1.8,
  maxG: 4.8,

  modelId: 'raf-fe2b',
};
