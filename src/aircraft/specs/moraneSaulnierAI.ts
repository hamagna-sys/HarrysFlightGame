import type { AircraftSpec } from '../types';

/**
 * Morane-Saulnier Type AI (MoS.27 / MoS.29 C.1, 1917), with the 160 hp Gnome Monosoupape 9N rotary.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 674 kg, wing area 13.39 m², span 8.51 m, length 5.65 m
 *   top speed ~221 km/h (137 mph) at sea level, stall ~81 km/h
 *   climb to 3,000 m in ~9 min (540 s)
 *   twin synchronised .303 Vickers machine guns (500 rounds each)
 *
 * Character: sleek 1917 French swept-wing parasol monoplane interceptor. Packing a
 * potent 160 hp Gnome Monosoupape rotary into a clean circular-section fuselage under
 * a strut-braced swept parasol wing, the AI was blindingly fast for 1917 (221 km/h),
 * climbed hard, rolled crisply, and dived solidly thanks to its rigid bracing struts.
 */
export const moraneSaulnierAI: AircraftSpec = {
  id: 'morane-saulnier-ai',
  name: 'Morane-Saulnier AI',
  shortName: 'Morane AI',
  description:
    'French 1917 swept-wing parasol monoplane fighter with a 160 hp Gnome Monosoupape rotary and twin Vickers. Blistering 221 km/h speed, crisp roll, and strong climb.',
  country: 'France',
  side: 'Allies',
  year: 1917,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'A',
  niche: 'Parasol Interceptor',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Interceptor',
  engineType: 'Rotary',

  toughness: 1.0, // rigid strut-braced parasol monoplane with circular stringered fuselage
  historical: {
    topSpeed: [{ altitude: 0, kmh: 221 }],
    climb: { altitude: 3_000, seconds: 540 },
    source:
      '160 hp Gnome Monosoupape 9N: 221 km/h (137 mph) at sea level, 3,000 m in 9 min (540 s).',
  },
  mass: 674,
  wingArea: 13.39,

  clAlpha: 4.85,
  stallAlpha: 0.29,
  cd0: 0.0418, // clean circular fuselage & strut-braced swept parasol wing (no draggy rigging forest)
  inducedDragK: 0.078,
  sideForceCoef: 1.0,
  idleDrag: 0.015,

  enginePower: 119_300, // 160 hp Gnome Monosoupape 9N rotary
  staticThrust: 2_950,
  propEfficiency: 0.73,
  engineSpool: 3.1,
  propeller: {
    rotation: 1, // Gnome Monosoupape 9N turns clockwise seen from the cockpit
    torqueRoll: 0.24,
    slipstreamYaw: 0.13,
    pFactor: 0.66,
    gyroscopic: 0.17, // potent 160 hp rotary mass
    referenceSpeed: 42,
    speedFade: 1.15,
    instructorCancel: 0.38,
    turnBias: 0.22,
  },

  overspeed: {
    vne: 310 / 3.6, // rigid strut-braced parasol wing tolerates high-speed dives
    warnAt: 0.9,
    damageTime: 3.3,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.76, -1.40, -0.60],
    tail: [0, -0.50, 3.22], // sits ~13.3° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 16,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.255, 0.98, 0.42], [-4.255, 0.98, 0.42], // swept parasol wingtips
      [0, -1.12, -1.72], // propeller tip, pointing down
      [0, 1.06, 3.62], // top of balanced rudder
      [0, 1.05, -0.20], // top of parasol wing center
    ],
  },

  cruiseSpeed: 52, // ~187 km/h
  // Twin synchronised .303 Vickers machine guns mounted on upper forward decking.
  guns: {
    rpm: 500,
    muzzleVelocity: 745,
    ammo: 500,
    damage: 10,
    dispersion: 0.0024,
    synchronised: true,
  },

  maxPitchRate: 1.48,
  maxRollRate: 1.76,
  maxYawRate: 0.88,
  controlResponse: 6.2,
  controlRefSpeed: 38,
  controlLockSpeed: 80,
  pitchStability: 1.75,
  yawStability: 1.80,
  stallWingDrop: 2.2,
  maxG: 6.8,

  modelId: 'morane-saulnier-ai',
};
