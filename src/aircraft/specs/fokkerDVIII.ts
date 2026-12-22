import type { AircraftSpec } from '../types';

/**
 * Fokker D.VIII "Flying Razor" (1918), with the 110 hp Oberursel Ur.II rotary.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 605 kg, wing area 10.7 m² (thick cantilever parasol), span 8.34 m, length 5.86 m
 *   top speed ~200-204 km/h (127 mph), stall ~84 km/h, ceiling ~6,300 m
 *   (timed climb and sources: see `historical` below)
 *   two synchronised 7.92 mm LMG 08/15 "Spandau" machine guns, 500 rounds each
 *
 * Character: clean cantilever parasol monoplane with no external struts or wires,
 * so it is 20+ km/h faster than the Fokker Dr.I on the exact same 110 hp rotary engine!
 * Fast climb, crisp roll, gentle cantilever stall, and strong enough to dive well.
 */
export const fokkerDVIII: AircraftSpec = {
  id: 'fokker-dviii',
  name: 'Fokker D.VIII',
  shortName: 'Fokker D.VIII',
  description: 'German 1918 "Flying Razor" parasol monoplane with a 110 hp rotary. Clean, fast, climbs hard and rolls crisply.',
  country: 'Germany',
  side: 'Central',
  year: 1918,
  era: 'WW1',
  tier: 4,
  nicheGrade: 'A',
  niche: 'Parasol Interceptor',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Interceptor',

  historical: {
    topSpeed: [{ altitude: 0, kmh: 202 }],
    climb: { altitude: 1_000, seconds: 150 },
    source:
      '110 hp Oberursel. Climb figures for the type disagree widely (the often quoted 4,000 m in 10.75 minutes is beyond what the engine allows here), so this is a middle estimate.',
  },
  mass: 605,
  wingArea: 10.7,

  // Thick, high-lift cantilever airfoil: keeps stall speed reasonable despite the small wing area.
  clAlpha: 4.9,
  stallAlpha: 0.32,
  cd0: 0.0538, // zero bracing wires or interplane struts -> very clean for WW1
  inducedDragK: 0.065,
  sideForceCoef: 1.0,
  idleDrag: 0.014,

  enginePower: 82_000, // 110 hp
  staticThrust: 3_260,
  propEfficiency: 0.84,
  engineSpool: 3.0,
  propeller: {
    rotation: 1, // Oberursel Ur.II turns clockwise seen from the cockpit
    torqueRoll: 0.23,
    slipstreamYaw: 0.12,
    pFactor: 0.65,
    gyroscopic: 0.15,
    referenceSpeed: 40,
    speedFade: 1.0,
    instructorCancel: 0.35,
    turnBias: 0.18,
  },

  overspeed: {
    vne: 290 / 3.6, // clean cantilever monoplane
    warnAt: 0.9,
    damageTime: 3.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.76, -1.44, -0.52],
    tail: [0, -0.52, 3.45], // sits ~12.6° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 16,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.17, 1.02, 0.0], [-4.17, 1.02, 0.0], // parasol wingtips
      [0, -1.16, -1.84], // propeller tip, pointing down
      [0, 0.94, 3.82], // top of the rudder
      [0, 1.10, 0.0], // top of parasol wing
    ],
  },

  cruiseSpeed: 48, // ~173 km/h
  guns: { rpm: 500, muzzleVelocity: 800, ammo: 500, damage: 10, dispersion: 0.0024 },

  maxPitchRate: 1.5,
  maxRollRate: 1.7,
  maxYawRate: 0.9,
  controlResponse: 6.0,
  controlRefSpeed: 36,
  controlLockSpeed: 72,
  pitchStability: 1.75,
  yawStability: 1.7,
  stallWingDrop: 1.8,
  maxG: 7,
  toughness: 1.1, // thick plywood-skinned cantilever wing with no bracing wires to shoot away

  modelId: 'fokker-dviii',
};
