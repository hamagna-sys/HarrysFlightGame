import type { AircraftSpec } from '../types';

/**
 * Zeppelin-Staaken R.VI (1917), Germany's colossal four-engine WW1 *Riesenflugzeug* ("giant aircraft")
 * powered by four 260 hp Mercedes D.IVa inline-6 engines in two tandem push-pull wing nacelles.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 11,848 kg, wing area 332 m², span 42.20 m, length 22.10 m
 *   top speed ~135 km/h SL, stall ~67 km/h, ceiling ~4,320 m
 *   defensive 7.92 mm Parabellum MG 14 turrets (nose, dorsal, upper-wing nest)
 *   bomb load up to 1,800 kg (18 × 100 kg P.u.W. bombs)
 *
 * Character: The largest operational bomber of the First World War. Majestic, ponderous, and
 * astonishingly buoyant for an 11.8-tonne giant thanks to its enormous 332 m² four-bay biplane wings.
 */
export const zeppelinStaakenRVI: AircraftSpec = {
  id: 'zeppelin-staaken-rvi',
  name: 'Zeppelin-Staaken R.VI',
  shortName: 'Staaken R.VI',
  description:
    'German 1917 four-engine Riesenflugzeug giant bomber with two tandem push-pull wing nacelles (1,040 hp). Colossal 42.2 m wingspan, glazed flight deck, three defensive turrets, and a massive 1,800 kg bomb load.',
  country: 'Germany',
  side: 'Central',
  year: 1917,
  era: 'WW1',
  tier: 4,
  nicheGrade: 'S',
  niche: 'Giant Heavy Bomber',
  planeType: 'Bomber',
  ww1Role: 'Bomber',
  engineType: 'Inline',

  toughness: 3.0, // colossal 42.2 m four-bay four-engine Riesenflugzeug airframe
  protection: { crew: 1.6, engine: 1.9, fuel: 2.3, fireRisk: 0.35 },

  mass: 11848,
  wingArea: 332,

  clAlpha: 4.6,
  stallAlpha: 0.36,
  cd0: 0.0402,
  inducedDragK: 0.068,
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 776_000, // 4 × 194 kW (1,040 hp total, four 260 hp Mercedes D.IVa)
  staticThrust: 26_200, // tuned for clean ~500 m grass takeoff at 11.85 t loaded mass
  propEfficiency: 0.73,
  engineSpool: 1.35,
  propeller: {
    rotation: 1,
    torqueRoll: 0.02, // counter-rotating tandem push-pull nacelles cancel most net torque
    slipstreamYaw: 0.02,
    pFactor: 0.16,
    gyroscopic: 0.015,
    referenceSpeed: 30,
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
    mainWheel: [4.60, -3.08, -0.40],
    tail: [0, -1.12, 12.60],
    rollingFriction: 0.055,
    tailFriction: 0.085,
    tailUpSpeed: 13.5,
    maxSinkRate: 2.5,
    strikePoints: [
      [21.10, 3.00, 0.70], [-21.10, 3.00, 0.70], // upper wingtips
      [20.90, -0.20, 0.80], [-20.90, -0.20, 0.80], // lower wingtips
      [0, 3.00, 13.40], // top of biplane tail
      [0, -0.45, -7.75], // nose balcony
    ],
  },

  cruiseSpeed: 32, // ~115 km/h
  guns: {
    rpm: 600,
    muzzleVelocity: 780,
    ammo: 600,
    damage: 10,
    dispersion: 0.003,
    synchronised: false,
  },
  bombs: {
    count: 18,
    massKg: 100,
    blastRadius: 46,
    blastDamage: 200,
    releaseCooldown: 0.5,
  },

  maxPitchRate: 0.72,
  maxRollRate: 0.62,
  maxYawRate: 0.44,
  controlResponse: 3.6,
  controlRefSpeed: 22,
  controlLockSpeed: 50,
  pitchStability: 2.4,
  yawStability: 2.4,
  stallWingDrop: 0.9,
  maxG: 3.8,

  modelId: 'zeppelin-staaken-rvi',
};
