import type { AircraftSpec } from '../types';

/**
 * SPAD S.VII C.1 (1916), with the 180 hp direct-drive Hispano-Suiza 8Ab V8.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 705 kg, wing area 17.85 m², span 7.82 m, length 6.08 m
 *   top speed ~192 km/h at sea level, climb to 3,000 m in ~10 min 30 s (630 s)
 *   single synchronised .303 Vickers machine gun on the centreline, 500 rounds
 *
 * Character: the lighter, cleaner predecessor to the SPAD XIII that gave Allied aces
 * (Guynemer, Fonck, Baracca) a decisive speed and dive advantage over late-1916 Albatros
 * scouts. Built like a brick — dives hard without shedding its wings, climbs strongly,
 * and handles slightly more crisply than the heavier SPAD XIII, though still an energy
 * and boom-and-zoom fighter rather than a low-speed turner.
 */
export const spadVII: AircraftSpec = {
  id: 'spad-vii',
  name: 'SPAD VII',
  shortName: 'SPAD VII',
  description: 'French 1916 inline fighter with a 180 hp Hispano-Suiza V8. Lighter and cleaner than the SPAD XIII: fast, strong in a dive, and deadly in boom-and-zoom.',
  country: 'France',
  side: 'Allies',
  year: 1916,
  era: 'WW1',
  tier: 2,
  engineType: 'Inline',
  nicheGrade: 'S',
  niche: 'Boom & Zoom',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',

  toughness: 1.25, // famously rigid and sturdy SPAD airframe
  historical: {
    topSpeed: [{ altitude: 0, kmh: 192 }],
    climb: { altitude: 3_000, seconds: 630 },
    source:
      '180 hp Hispano-Suiza 8Ab. 192 km/h at sea level and 3,000 m in 10 min 30 s (630 s) are standard published figures for late-1916/1917 180 hp SPAD VII C.1 production.',
  },
  mass: 705,
  wingArea: 17.85,

  clAlpha: 4.35,
  stallAlpha: 0.26,
  cd0: 0.0525,
  inducedDragK: 0.112,
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 134_000, // 180 hp (134 kW) Hispano-Suiza 8Ab
  staticThrust: 3_150,
  propEfficiency: 0.755,
  engineSpool: 2.3,
  propeller: {
    rotation: 1, // direct-drive Hispano-Suiza 8Ab turns clockwise seen from the cockpit
    torqueRoll: 0.09,
    slipstreamYaw: 0.065,
    pFactor: 0.48,
    gyroscopic: 0.035, // inline V8: mild torque and gyroscopic effects
    referenceSpeed: 43,
    speedFade: 1.5,
    instructorCancel: 0.45,
  },

  overspeed: {
    vne: 325 / 3.6, // famously rugged SPAD structure holds together in steep dives
    warnAt: 0.9,
    damageTime: 4,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.74, -1.46, -0.52],
    tail: [0, -0.56, 3.55], // sits ~12.5° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 19,
    maxSinkRate: 3.3,
    strikePoints: [
      [3.91, 0.85, 0.05], [-3.91, 0.85, 0.05], // upper wingtips
      [3.74, -0.26, 0.35], [-3.74, -0.26, 0.35], // lower wingtips
      [0, -1.16, -1.96], // propeller tip, pointing down
      [0, 1.02, 3.85], // top of the rudder
      [0, 0.90, 0.0], // top of the upper wing
    ],
  },

  cruiseSpeed: 48, // ~173 km/h
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0024 },

  maxPitchRate: 1.25,
  maxRollRate: 1.45,
  maxYawRate: 0.65,
  controlResponse: 5.2,
  controlRefSpeed: 42,
  controlLockSpeed: 84,
  pitchStability: 2.0,
  yawStability: 2.1,
  stallWingDrop: 4.0,
  maxG: 7.0,

  modelId: 'spad-vii',
};
