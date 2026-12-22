import type { AircraftSpec } from '../types';

/**
 * Airco DH.2 (1916), with the 100 hp Gnome Monosoupape 9-cylinder rotary pusher engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 654 kg, wing area 23.1 m², span 8.61 m, length 7.69 m
 *   top speed ~150 km/h (93 mph), stall ~71 km/h, ceiling ~4,270 m
 *   climb to 6,500 ft (1,981 m) in ~12 minutes (720 s)
 *   one unsynchronised .303 Lewis machine gun on the nose
 *
 * Character: the agile British single-seat pusher scout that helped break the 1915–16
 * Fokker Scourge. Because the 100 hp Gnome rotary sits behind the pilot, the forward
 * view is completely unobstructed and the nose Lewis gun fires without a synchroniser
 * (immune to engine-hit interrupter jams). Direct prop wash over the open-boom tail
 * gives lively elevator and rudder bite at low speeds, while the aft rotary still imparts
 * lively torque and precession.
 */
export const aircoDH2: AircraftSpec = {
  id: 'airco-dh2',
  name: 'Airco DH.2',
  shortName: 'DH.2',
  description: 'British 1916 single-seat pusher scout with a 100 hp Gnome rotary behind the pilot. Clear forward view, unsynchronised nose Lewis gun, and nimble low-speed tail authority.',
  country: 'Britain',
  side: 'Allies',
  year: 1916,
  era: 'WW1',
  tier: 1,
  nicheGrade: 'A',
  niche: 'Pusher Scout',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Early-Scout',
  engineType: 'Rotary',

  historical: {
    topSpeed: [{ altitude: 0, kmh: 150 }],
    climb: { altitude: 1_981, seconds: 720 },
    source: '100 hp Gnome Monosoupape: 93 mph (150 km/h) at sea level, 6,500 ft (1,981 m) in 12 min.',
  },
  mass: 654,
  wingArea: 23.1,

  clAlpha: 4.1,
  stallAlpha: 0.27,
  cd0: 0.0435,
  inducedDragK: 0.12,
  sideForceCoef: 0.95,
  idleDrag: 0.015,

  enginePower: 74_600, // 100 hp Gnome Monosoupape
  staticThrust: 2_550,
  propEfficiency: 0.72,
  engineSpool: 3.0,
  propeller: {
    rotation: 1,
    torqueRoll: 0.24,
    slipstreamYaw: 0.13,
    pFactor: 0.6,
    gyroscopic: 0.18,
    referenceSpeed: 34,
    speedFade: 1.2,
    instructorCancel: 0.4,
    turnBias: 0.25,
    pusher: true,
  },

  overspeed: {
    vne: 240 / 3.6, // 240 km/h indicated (open wire-braced tail booms)
    warnAt: 0.9,
    damageTime: 3.0,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.76, -1.42, -0.58],
    tail: [0, -0.48, 4.50],
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 15,
    maxSinkRate: 3.5,
    strikePoints: [
      [4.305, 0.96, 0.08], [-4.305, 0.96, 0.08], // upper wingtips
      [4.305, -0.46, 0.10], [-4.305, -0.46, 0.10], // lower wingtips
      [0, -1.00, 1.24], // aft pusher propeller tip
      [0, 1.08, 4.65], // top of rudder
      [0, 0.20, -1.78], // nose tip
    ],
  },

  cruiseSpeed: 36, // ~130 km/h
  // Unsynchronised nose-mounted .303 Lewis machine gun (no interrupter gear to jam on engine hits).
  guns: { rpm: 550, muzzleVelocity: 745, ammo: 470, damage: 10, dispersion: 0.0028, synchronised: false },

  maxPitchRate: 1.35,
  maxRollRate: 1.45,
  maxYawRate: 0.85,
  controlResponse: 5.8,
  controlRefSpeed: 34,
  controlLockSpeed: 64,
  pitchStability: 1.5,
  yawStability: 1.65,
  stallWingDrop: 3.0,
  maxG: 5.5,

  modelId: 'airco-dh2',
};
