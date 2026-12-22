import type { AircraftSpec } from '../types';

/**
 * SPAD S.XIII C.1 (1917), with the 220 hp geared Hispano-Suiza 8B V8.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass ~856 kg, wing area 21.1 m², span 8.25 m, length 6.25 m
 *   top speed ~211-218 km/h, landing speed ~90 km/h, ceiling ~6,650 m
 *   (timed climb and sources: see `historical` below)
 *   two synchronised .303 Vickers machine guns, 400 rounds each
 *
 * Character: fast, heavy and strong. Not a turner like the Camel: it wins by diving on its
 * target, shooting and zooming back up, and it can dive away from almost anything. Heavier
 * controls, a high landing speed and a sharp stall. An inline engine, so only mild torque.
 * The geared Hispano turns its propeller the other way to most British engines (anticlockwise
 * seen from the cockpit), so what little swing there is goes to the right.
 */
export const spadXIII: AircraftSpec = {
  id: 'spad-xiii',
  name: 'SPAD XIII',
  shortName: 'SPAD XIII',
  description: 'French biplane fighter with a 220 hp Hispano-Suiza V8. Fast and tough: dive, shoot, climb away.',
  country: 'France',
  side: 'Allies',
  year: 1917,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'S',
  niche: 'Boom & Zoom',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',

  toughness: 1.2, // famously strong airframe
  historical: {
    topSpeed: [{ altitude: 0, kmh: 216 }],
    climb: { altitude: 2_000, seconds: 317 },
    source:
      '220 hp Hispano-Suiza. 2,000 m in 5 min 17 s is the commonly quoted figure; not checked against a primary source.',
  },
  mass: 856,
  wingArea: 21.1,

  clAlpha: 4.3,
  stallAlpha: 0.25,
  cd0: 0.0407,
  inducedDragK: 0.12, // heavily loaded wings: it climbs well, but bleeds speed in a turn
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 164_000, // 220 hp
  staticThrust: 3_700,
  propEfficiency: 0.78,
  engineSpool: 2.2,
  propeller: {
    rotation: -1,
    torqueRoll: 0.1,
    slipstreamYaw: 0.07,
    pFactor: 0.5,
    gyroscopic: 0.04, // a normal engine: the crankshaft spins, not the whole engine
    referenceSpeed: 45,
    speedFade: 1.5,
    instructorCancel: 0.45,
  },

  overspeed: {
    vne: 340 / 3.6, // estimate: SPADs were famous for diving fast and holding together
    warnAt: 0.9,
    damageTime: 4,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.75, -1.5, -0.55],
    tail: [0, -0.6, 3.7], // sits ~12° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 20,
    maxSinkRate: 3.2,
    strikePoints: [
      [4.125, 0.87, 0.1], [-4.125, 0.87, 0.1], // upper wingtips
      [3.9, -0.26, 0.45], [-3.9, -0.26, 0.45], // lower wingtips
      [0, -1.2, -2.05], // propeller tip, pointing down
      [0, 1.1, 3.95], // top of the rudder
      [0, 0.92, 0], // top of the upper wing
    ],
  },

  cruiseSpeed: 52, // ~190 km/h
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 400, damage: 10, dispersion: 0.0025 },

  maxPitchRate: 1.15,
  maxRollRate: 1.3,
  maxYawRate: 0.6,
  controlResponse: 5,
  controlRefSpeed: 45,
  controlLockSpeed: 88,
  pitchStability: 2.0,
  yawStability: 2.2,
  stallWingDrop: 4.5,
  maxG: 7,

  modelId: 'spad-xiii',
};
