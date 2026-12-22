import type { AircraftSpec } from '../types';

/**
 * Morane-Saulnier Type N "Bullet" (1915), with the 80 hp Le Rhône 9C nine-cylinder rotary.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 444 kg, wing area 11.0 m², span 8.15 m, length 5.83 m
 *   top speed ~144 km/h (89 mph) at sea level, stall ~79 km/h
 *   climb to 2,000 m in ~10 min (600 s)
 *   1 unsynchronised 8 mm Hotchkiss MG (300 rds) firing through armoured steel
 *   wedge deflector plates clamped to the propeller blades
 *
 * Character: the sleek 1915 French "Bullet" mid-wing wire-braced monoplane with its
 * huge conical-hemispherical aluminium spinner and Roland Garros-style propeller
 * deflector wedges. Featherweight at 444 kg with lively, sensitive all-moving tail
 * controls, modest 80 hp rotary climb, wing-warping roll, and fragile early-war
 * wire-braced monoplane wings.
 */
export const moraneSaulnierN: AircraftSpec = {
  id: 'morane-saulnier-n',
  name: 'Morane-Saulnier N',
  shortName: 'Morane N',
  description:
    'French 1915 "Bullet" mid-wing monoplane with an 80 hp Le Rhône rotary, giant spinner, and an unsynchronised Hotchkiss MG firing through steel propeller deflector wedges.',
  country: 'France',
  side: 'Allies',
  year: 1915,
  era: 'WW1',
  tier: 1,
  nicheGrade: 'B',
  niche: 'Early Monoplane',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Early-Scout',
  engineType: 'Rotary',

  toughness: 0.85, // light wood-and-wire 1915 monoplane airframe
  historical: {
    topSpeed: [{ altitude: 0, kmh: 144 }],
    climb: { altitude: 2_000, seconds: 600 },
    source:
      '80 hp Le Rhône 9C: 144 km/h (89 mph) at sea level, 2,000 m in 10 min (600 s).',
  },
  mass: 444,
  wingArea: 11.0,

  clAlpha: 4.55,
  stallAlpha: 0.30,
  cd0: 0.0835, // wire-braced kingpost mast & M-strut gear offset by streamlined bullet fuselage
  inducedDragK: 0.084,
  sideForceCoef: 0.92,
  idleDrag: 0.017,

  enginePower: 60_000, // 80 hp Le Rhône 9C rotary
  staticThrust: 1_960,
  propEfficiency: 0.72,
  engineSpool: 3.1,
  propeller: {
    rotation: 1, // Le Rhône 9C turns clockwise seen from the cockpit
    torqueRoll: 0.19,
    slipstreamYaw: 0.11,
    pFactor: 0.58,
    gyroscopic: 0.13, // light 80 hp rotary
    referenceSpeed: 33,
    speedFade: 1.05,
    instructorCancel: 0.38,
    turnBias: 0.16,
  },

  overspeed: {
    vne: 225 / 3.6, // early 1915 wire-braced monoplane
    warnAt: 0.9,
    damageTime: 2.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.76, -1.36, -0.62],
    tail: [0, -0.50, 3.18], // sits ~12.8° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 13,
    maxSinkRate: 3.2,
    strikePoints: [
      [4.075, 0.18, 0.05], [-4.075, 0.18, 0.05], // monoplane wingtips
      [0, -1.08, -1.62], // propeller tip, pointing down
      [0, 0.84, 3.60], // top of finless rudder
      [0, 1.32, -0.34], // top of cabane pylon mast
    ],
  },

  cruiseSpeed: 35, // ~126 km/h
  // Unsynchronised 8 mm Hotchkiss MG firing through armoured steel blade deflector wedges.
  guns: {
    rpm: 450,
    muzzleVelocity: 730,
    ammo: 300,
    damage: 10,
    dispersion: 0.0033,
    synchronised: false,
  },

  maxPitchRate: 1.48, // lively all-moving tailplane
  maxRollRate: 1.32, // wing warping rolls more gently than late-war ailerons
  maxYawRate: 0.98, // all-moving finless rudder
  controlResponse: 5.4,
  controlRefSpeed: 31,
  controlLockSpeed: 60,
  pitchStability: 1.45,
  yawStability: 1.35,
  stallWingDrop: 2.1,
  maxG: 5.5,

  modelId: 'morane-saulnier-n',
};
