import type { AircraftSpec } from '../types';

/**
 * Royal Aircraft Factory RE.8 ("Harry Tate", 1917), with the 140 hp RAF 4a air-cooled V12.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 1,302 kg, wing area 35.07 m², span 12.98 m (lower 9.93 m), length 8.50 m
 *   top speed ~166 km/h (103 mph) at sea level, stall ~76 km/h, ceiling ~4,100 m
 *   climb to 6,500 ft (1,981 m) in 21 min (1,260 s)
 *   one port-flank synchronised .303 Vickers (500 rds) + one rear Scarff-ring .303 Lewis (485 rds) + 4×25 kg bombs
 *
 * Character: the standard British artillery-spotting and photographic reconnaissance workhorse
 * of 1917–1918. Stable, heavy, and deliberate in the climb with huge unequal-span wings and
 * unmistakable curved "cow-horn" over-wing exhaust stacks — built as a steady gunnery and
 * observation platform rather than a dogfighter.
 */
export const rafRE8: AircraftSpec = {
  id: 'raf-re8',
  name: 'Royal Aircraft Factory RE.8',
  shortName: 'RE.8',
  description: 'British 1917 artillery-reconnaissance two-seater ("Harry Tate") with a 140 hp RAF 4a air-cooled V12, unequal-span wings, and towering "cow-horn" over-wing exhaust stacks.',
  country: 'Britain',
  side: 'Allies',
  year: 1917,
  era: 'WW1',
  tier: 2,
  nicheGrade: 'B',
  niche: 'Artillery Recon',
  planeType: 'Recon',
  ww1Role: 'Army Cooperation',
  engineType: 'Inline',
  toughness: 1.15,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 166 }],
    climb: { altitude: 1_981, seconds: 1_260 },
    source: '140 hp RAF 4a air-cooled V12: 103 mph (166 km/h) at sea level, 6,500 ft (1,981 m) in 21 min.',
  },
  mass: 1302,
  wingArea: 35.07,

  clAlpha: 4.4,
  stallAlpha: 0.292,
  cd0: 0.0305,
  inducedDragK: 0.086,
  sideForceCoef: 1.05,
  idleDrag: 0.015,

  enginePower: 104_400, // 140 hp RAF 4a air-cooled V12
  staticThrust: 3_050,
  propEfficiency: 0.766,
  engineSpool: 2.4,
  propeller: {
    rotation: 1,
    torqueRoll: 0.11,
    slipstreamYaw: 0.07,
    pFactor: 0.42,
    gyroscopic: 0.05,
    referenceSpeed: 37,
    speedFade: 1.8,
    instructorCancel: 0.52,
  },

  overspeed: {
    vne: 260 / 3.6, // 260 km/h indicated
    warnAt: 0.9,
    damageTime: 3.2,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.88, -1.56, -0.88],
    tail: [0, -0.60, 4.94],
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 16,
    maxSinkRate: 3.4,
    strikePoints: [
      [6.49, 1.50, -0.48], [-6.49, 1.50, -0.48], // overhanging upper wingtips
      [4.965, -0.12, 0.08], [-4.965, -0.12, 0.08], // shorter lower wingtips
      [0, -1.10, -2.84], // propeller tip
      [0, 1.12, 5.58], // top of rudder
      [0, 1.18, -0.48], // top of upper wing centre section
    ],
  },

  cruiseSpeed: 39, // ~140 km/h
  // Forward synchronised .303 Vickers mounted along the port flank (500 rounds).
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0025, synchronised: true },
  // Rear Scarff-ring .303 Lewis (550 rpm, 485 rounds / five 97-round drums).
  gunnerGuns: { rpm: 550, muzzleVelocity: 745, ammo: 485, damage: 10, dispersion: 0.0032, synchronised: false },
  bombs: { count: 4, massKg: 25, blastRadius: 30, blastDamage: 100, releaseCooldown: 0.35 },

  maxPitchRate: 1.04,
  maxRollRate: 1.05,
  maxYawRate: 0.68,
  controlResponse: 4.5,
  controlRefSpeed: 35,
  controlLockSpeed: 64,
  pitchStability: 2.05,
  yawStability: 2.0,
  stallWingDrop: 2.2,
  maxG: 4.8,

  modelId: 'raf-re8',
};
