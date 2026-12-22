import type { AircraftSpec } from '../types';

/**
 * Sopwith Camel F.1 (1917), with the 130 hp Clerget 9B rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 659 kg, wing area 21.5 m², span 8.53 m, length 5.72 m
 *   top speed ~185 km/h, stall ~77 km/h, ceiling ~5,800 m
 *   (timed climb and sources: see `historical` below)
 *   two synchronised .303 Vickers machine guns
 *
 * Character: light, slow and extremely agile. In a rotary engine the whole engine spins
 * with the propeller, so torque and gyroscopic precession are huge: the nose drops in right
 * turns and climbs in left turns, and full throttle drags the nose and wing to the left.
 * It whips round to the right and is sluggish to the left, and a slow, hard right turn
 * can snap into a spin that only unwinds once the throttle is cut. No WEP and no airbrakes.
 * Vne is an estimate: no official figure exists for WWI aircraft,
 * but Camels were known to shed wings in steep, fast dives.
 */
export const sopwithCamel: AircraftSpec = {
  id: 'sopwith-camel',
  name: 'Sopwith Camel F.1',
  shortName: 'Camel',
  description: 'British WWI biplane fighter with a 130 hp Clerget rotary engine. Agile, tricky, deadly.',
  country: 'Britain',
  side: 'Allies',
  year: 1917,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'S',
  niche: 'Turn Fighter',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',

  historical: {
    topSpeed: [{ altitude: 0, kmh: 185 }],
    climb: { altitude: 3_048, seconds: 630 },
    source:
      '130 hp Clerget. 10,000 ft in about 10.5 minutes; sources range from 10 to 11.75 minutes by engine.',
  },
  mass: 659,
  wingArea: 21.5,

  // Biplane: draggy (struts, wires), and the two wings interfere, so a lower lift slope.
  clAlpha: 4.2,
  stallAlpha: 0.26,
  cd0: 0.0372,
  inducedDragK: 0.088,
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 97_000, // 130 hp
  staticThrust: 3_020,
  propEfficiency: 0.75,
  engineSpool: 3,
  propeller: {
    // Clerget rotaries turn clockwise seen from the cockpit.
    rotation: 1,
    torqueRoll: 0.32,
    slipstreamYaw: 0.16,
    pFactor: 0.8,
    gyroscopic: 0.22, // a spinning 170 kg engine: far stronger than any inline engine
    referenceSpeed: 40,
    speedFade: 1,
    instructorCancel: 0.3,
    // Famous for whipping round to the right and being sluggish to the left.
    turnBias: 0.5,
  },

  // Stall it in a slow, hard right turn (say, just after take-off) and it snaps into a spin.
  snapSpin: { belowSpeed: 34, stallLoss: 0.45, rate: 2.4, enginePower: 0.9 },

  overspeed: {
    vne: 300 / 3.6, // 300 km/h indicated (estimate)
    warnAt: 0.9,
    damageTime: 3,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.78, -1.48, -0.6],
    tail: [0, -0.55, 3.65], // sits ~12° nose-up on the ground
    rollingFriction: 0.05, // grass
    tailFriction: 0.08, // the skid ploughs the grass and does the braking (the Camel had no brakes)
    tailUpSpeed: 16,
    maxSinkRate: 3.5,
    strikePoints: [
      [4.265, 1.12, -0.15], [-4.265, 1.12, -0.15], // upper wingtips
      [4.1, -0.1, 0.25], [-4.1, -0.1, 0.25], // lower wingtips
      [0, -1.28, -1.28], // propeller tip, pointing down
      [0, 1.02, 3.85], // top of the rudder
      [0, 1.16, -0.25], // top of the upper wing
    ],
  },

  cruiseSpeed: 45, // ~160 km/h
  // Twin synchronised .303 Vickers, 500 rounds each.
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0025 },

  maxPitchRate: 1.4,
  maxRollRate: 1.7,
  maxYawRate: 0.8,
  controlResponse: 6,
  controlRefSpeed: 38,
  controlLockSpeed: 72,
  pitchStability: 1.6,
  yawStability: 1.8,
  stallWingDrop: 3.5,
  maxG: 6,

  modelId: 'sopwith-camel',
};
