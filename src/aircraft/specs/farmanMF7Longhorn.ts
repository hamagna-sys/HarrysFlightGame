import type { AircraftSpec } from '../types';

/**
 * Maurice Farman MF.7 "Longhorn" (1913), with the 70 hp Renault air-cooled V8 pusher engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 855 kg, wing area 54.0 m², span 15.40 m, length 11.35 m
 *   top speed ~95 km/h (59 mph) at sea level, stall ~53 km/h, ceiling ~3,000–4,000 m
 *   climb to 1,000 m in ~11–20 min (modeled gently playable at ~11 min / 682 s)
 *   observer-only nose flexible .303 Lewis / Hotchkiss + 4×10 kg early light bombs
 *
 * Character: an extraordinary pre-war French pioneer pusher biplane with upturned ash
 * "Longhorn" landing skids carrying a forward canard elevator, a huge 15.4 m wing giving
 * a floaty 53 km/h stall speed, and a biplane box tail with twin tricolour rudders.
 */
export const farmanMF7Longhorn: AircraftSpec = {
  id: 'farman-mf7-longhorn',
  name: 'Farman MF.7 "Longhorn"',
  shortName: 'Longhorn',
  description: 'French 1913 two-seat pioneer pusher biplane with iconic upturned "longhorn" front-elevator skids, twin rudders, and a 70 hp Renault V8. Extremely slow and floaty, armed with a nose observer gun and light bombs.',
  country: 'France',
  side: 'Allies',
  year: 1913,
  era: 'WW1',
  tier: 1,
  nicheGrade: 'C',
  niche: 'Pioneer Pusher',
  planeType: 'Recon',
  ww1Role: 'Army Cooperation',
  engineType: 'Inline',
  toughness: 0.9,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 95 }],
    climb: { altitude: 1_000, seconds: 682 },
    source: '70 hp Renault V8 pusher: 59 mph (95 km/h) at sea level, huge 54 m² wing giving ~53 km/h stall; climb tuned for 855 kg gross weight.',
  },
  mass: 855,
  wingArea: 54.0,

  clAlpha: 4.2,
  stallAlpha: 0.28,
  cd0: 0.0503,
  inducedDragK: 0.075,
  sideForceCoef: 0.95,
  idleDrag: 0.018,

  enginePower: 52_200, // 70 hp Renault air-cooled V8
  staticThrust: 2_250,
  propEfficiency: 0.73,
  engineSpool: 2.1,
  propeller: {
    rotation: 1,
    torqueRoll: 0.06,
    slipstreamYaw: 0.05,
    pFactor: 0.28,
    gyroscopic: 0.03,
    referenceSpeed: 24,
    speedFade: 1.5,
    instructorCancel: 0.55,
    pusher: true,
  },

  overspeed: {
    vne: 175 / 3.6, // frail wire-braced pre-war airframe
    warnAt: 0.9,
    damageTime: 2.4,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [1.06, -1.62, -0.14],
    tail: [0, -0.64, 5.42],
    rollingFriction: 0.055,
    tailFriction: 0.08,
    tailUpSpeed: 10,
    maxSinkRate: 3.2,
    strikePoints: [
      [7.70, 1.48, 0.0], [-7.70, 1.48, 0.0], // upper wingtips
      [7.70, -0.46, 0.0], [-7.70, -0.46, 0.0], // lower wingtips
      [0, -1.10, 1.48], // pusher prop tip
      [1.65, 0.94, 6.22], [-1.65, 0.94, 6.22], // twin rudder tops
      [0, 0.12, -4.92], // forward canard elevator
    ],
  },

  cruiseSpeed: 24, // ~86 km/h
  // Observer-only nose flexible gun mount (clear forward arc).
  gunnerGuns: { rpm: 480, muzzleVelocity: 740, ammo: 450, damage: 10, dispersion: 0.0036, synchronised: false },
  bombs: { count: 4, massKg: 10, blastRadius: 22, blastDamage: 65, releaseCooldown: 0.45 },

  maxPitchRate: 0.85,
  maxRollRate: 0.72,
  maxYawRate: 0.56,
  controlResponse: 3.6,
  controlRefSpeed: 21,
  controlLockSpeed: 48,
  pitchStability: 2.25,
  yawStability: 2.1,
  stallWingDrop: 1.2,
  maxG: 3.8,

  modelId: 'farman-mf7-longhorn',
};
