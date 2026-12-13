import type { AircraftSpec } from '../types';

/**
 * Sopwith Camel F.1 (1917), with the 130 hp Clerget 9B rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 659 kg, wing area 21.5 m², span 8.53 m, length 5.72 m
 *   top speed ~185 km/h, stall ~77 km/h, climb ~5 m/s, ceiling ~5,800 m
 *   two synchronised .303 Vickers machine guns
 *
 * Character: light, slow and extremely agile. In a rotary engine the whole engine spins
 * with the propeller, so torque and gyroscopic precession are huge: the nose drops in right
 * turns and climbs in left turns, and full throttle drags the nose and wing to the left.
 * No WEP and no airbrakes. Vne is an estimate: no official figure exists for WWI aircraft,
 * but Camels were known to shed wings in steep, fast dives.
 */
export const sopwithCamel: AircraftSpec = {
  id: 'sopwith-camel',
  name: 'Sopwith Camel F.1',
  description: 'British WWI biplane fighter with a 130 hp Clerget rotary engine. Agile, tricky, deadly.',

  mass: 659,
  wingArea: 21.5,

  // Biplane: draggy (struts, wires), and the two wings interfere, so a lower lift slope.
  clAlpha: 4.2,
  stallAlpha: 0.26,
  cd0: 0.036,
  inducedDragK: 0.1,
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 97_000, // 130 hp
  staticThrust: 3_000,
  propEfficiency: 0.72,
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
  },

  overspeed: {
    vne: 300 / 3.6, // 300 km/h indicated (estimate)
    warnAt: 0.9,
    damageTime: 3,
    recoveryRate: 0.15,
  },

  cruiseSpeed: 45, // ~160 km/h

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
