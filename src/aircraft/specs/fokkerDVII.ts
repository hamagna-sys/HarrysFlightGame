import type { AircraftSpec } from '../types';

/**
 * Fokker D.VII (1918), as the D.VII F with the 185 hp BMW IIIa six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass ~906 kg, wing area 20.5 m², span 8.9 m, length 6.95 m
 *   top speed ~200 km/h, ceiling ~7,000 m
 *   (timed climb and sources: see `historical` below)
 *   two synchronised 7.92 mm LMG 08/15 "Spandau" machine guns, 500 rounds each
 *
 * Character: often called the best fighter of the war, because it was so easy to fly well.
 * Its thick cantilever wings stall very late and very gently: it can hang nose-high on its
 * propeller and keep shooting at a plane above it where others would drop a wing. Stable,
 * forgiving and strong (a welded steel-tube fuselage), so it dives harder than the triplane
 * and turns better than the SPAD, but it is slower than the SPAD and can't out-turn a Camel
 * to the right. An inline engine, so only mild torque, like the SPAD's. The propeller turns
 * clockwise seen from the cockpit (assumed: usual for direct-drive engines of the time).
 */
export const fokkerDVII: AircraftSpec = {
  id: 'fokker-dvii',
  name: 'Fokker D.VII',
  shortName: 'Fokker D.VII',
  description: 'German biplane fighter with a 185 hp BMW engine. Steady, easy to fly and turns well both ways; it hangs on its propeller where others drop a wing.',
  country: 'Germany',
  side: 'Central',
  year: 1918,
  era: 'WW1',
  tier: 4,
  nicheGrade: 'S',
  niche: 'All-Rounder',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',

  historical: {
    topSpeed: [{ altitude: 0, kmh: 198 }],
    climb: { altitude: 1_000, seconds: 150 },
    source:
      'D.VII F with the 185 hp BMW IIIa: 1,000 m in about 2.5 minutes (sources give 1.75 to 2.5). The Mercedes D.VII took 3.8 minutes.',
  },
  mass: 906,
  wingArea: 20.5,

  // Thick, high-lift wings: they stall late (a high stall angle) and gently.
  clAlpha: 4.0,
  stallAlpha: 0.32,
  cd0: 0.0470, // thick wings and a boxy nose radiator: draggy at speed
  inducedDragK: 0.058, // the thick wings keep their lift well in climbs and turns
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 138_000, // 185 hp BMW IIIa
  criticalAltitude: 1_800, // high-compression engine: full throttle only above about 2 km
  staticThrust: 3_360,
  propEfficiency: 0.78,
  engineSpool: 2.2,
  propeller: {
    rotation: 1,
    torqueRoll: 0.12,
    slipstreamYaw: 0.08,
    pFactor: 0.5,
    gyroscopic: 0.05, // an inline engine: only the crankshaft spins
    referenceSpeed: 40,
    speedFade: 1.5,
    instructorCancel: 0.45,
  },

  overspeed: {
    vne: 280 / 3.6, // estimate: a strong airframe
    warnAt: 0.9,
    damageTime: 3.5,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.84, -1.55, -0.52],
    tail: [0, -0.62, 3.94], // sits ~11.5° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 17,
    maxSinkRate: 3.5,
    strikePoints: [
      [4.45, 1.2, 0.2], [-4.45, 1.2, 0.2], // upper wingtips
      [3.5, -0.38, 0.8], [-3.5, -0.38, 0.8], // lower wingtips
      [0, -1.3, -2.02], // propeller tip, pointing down
      [0, 1.12, 4.48], // top of the rudder
      [0, 1.22, 0.3], // top of the upper wing
    ],
  },

  cruiseSpeed: 46, // ~165 km/h
  guns: { rpm: 500, muzzleVelocity: 800, ammo: 500, damage: 10, dispersion: 0.0025 },

  maxPitchRate: 1.5,
  maxRollRate: 1.55,
  maxYawRate: 0.8,
  controlResponse: 5.5,
  controlRefSpeed: 36,
  controlLockSpeed: 72,
  pitchStability: 1.9,
  yawStability: 2.0,
  stallWingDrop: 1.0, // barely drops a wing: the famous gentle stall
  maxG: 7,

  modelId: 'fokker-dvii',
};
