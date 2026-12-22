import type { AircraftSpec } from '../types';

/**
 * Fokker Dr.I (1917), the triplane, with the 110 hp Oberursel Ur.II rotary.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass ~586 kg, wing area 18.7 m² (three wings), span 7.19 m, length 5.77 m
 *   top speed ~165-185 km/h, landing speed ~70 km/h, ceiling ~6,100 m
 *   (timed climb and sources: see `historical` below)
 *   two synchronised 7.92 mm LMG 08/15 "Spandau" machine guns, 500 rounds each
 *
 * Character: slow, but it climbs and turns like nothing else, and it stalls gently. Three
 * stacked wings and no bracing wires: lots of drag, so it can't run away or dive with the
 * Allied fighters, and its wings were known to fail in hard dives. A light rotary: the same
 * torque and gyroscopic habits as the Camel, only milder. The rudder is very sensitive and
 * it is only loosely stable in yaw, so the nose wanders.
 */
export const fokkerDr1: AircraftSpec = {
  id: 'fokker-dr1',
  name: 'Fokker Dr.I',
  shortName: 'Fokker Dr.I',
  description: 'German triplane with a 110 hp rotary. Slow, but climbs and turns like nothing else.',
  country: 'Germany',
  side: 'Central',
  year: 1917,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'A',
  niche: 'Dogfighter',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',

  toughness: 0.85, // light wooden wings, known for failing in hard manoeuvres
  historical: {
    topSpeed: [{ altitude: 0, kmh: 180 }],
    climb: { altitude: 3_000, seconds: 558 },
    source:
      '110 hp Oberursel. Climb is the commonly quoted 1,000 m in 2.9 min and 3,000 m in about 9.3 min; not checked against a primary source.',
  },
  mass: 586,
  wingArea: 18.7,

  // Thick, high-lift wings that stall late and gently; three wings interfere, so a low lift slope.
  clAlpha: 3.9,
  stallAlpha: 0.3,
  cd0: 0.0440, // three wings, struts and an axle wing: draggy
  inducedDragK: 0.07, // three short wings, but lightly loaded: little induced drag in the climb
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 82_000, // 110 hp
  staticThrust: 2_770,
  propEfficiency: 0.83, // big, slow-turning propeller
  engineSpool: 3,
  propeller: {
    rotation: 1,
    torqueRoll: 0.24,
    slipstreamYaw: 0.13,
    pFactor: 0.7,
    gyroscopic: 0.15, // a lighter rotary than the Camel's Clerget
    referenceSpeed: 36,
    speedFade: 1,
    instructorCancel: 0.35,
    turnBias: 0.15,
  },

  overspeed: {
    vne: 250 / 3.6, // estimate: upper wings failed in dives
    warnAt: 0.9,
    damageTime: 2.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.72, -1.45, -0.45],
    tail: [0, -0.55, 3.3], // sits ~13° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 14,
    maxSinkRate: 3.5,
    strikePoints: [
      [3.595, 1.45, 0], [-3.595, 1.45, 0], // upper wingtips
      [3.115, 0.42, 0.15], [-3.115, 0.42, 0.15], // middle wingtips
      [2.865, -0.45, 0.3], [-2.865, -0.45, 0.3], // lower wingtips
      [0, -1.29, -1.9], // propeller tip, pointing down
      [0, 1.3, 3.55], // top of the rudder
      [0, 1.5, 0], // top of the upper wing
    ],
  },

  cruiseSpeed: 42, // ~150 km/h
  guns: { rpm: 500, muzzleVelocity: 800, ammo: 500, damage: 10, dispersion: 0.0025 },

  maxPitchRate: 1.55,
  maxRollRate: 1.5,
  maxYawRate: 1.05,
  controlResponse: 6,
  controlRefSpeed: 33,
  controlLockSpeed: 62,
  pitchStability: 1.5,
  yawStability: 1.3,
  stallWingDrop: 1.8,
  maxG: 6,

  modelId: 'fokker-dr1',
};
