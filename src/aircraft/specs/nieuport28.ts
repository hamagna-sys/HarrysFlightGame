import type { AircraftSpec } from '../types';

/**
 * Nieuport 28 C.1 (1918), with the 160 hp Gnome Monosoupape 9N nine-cylinder rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 698 kg, wing area 15.8 m², span 8.16 m (equal-span two-spar), length 6.40 m
 *   top speed ~198 km/h at sea level, stall ~82 km/h, ceiling ~5,200 m
 *   (timed climb and sources: see `historical` below)
 *   two synchronised .303 Vickers machine guns offset on the port nose (500 rounds each)
 *
 * Character: sleek, cylindrical-fuselage 1918 rotary fighter famously flown by Eddie Rickenbacker
 * and the AEF 94th Aero Squadron. Fast, extraordinarily agile, and crisp on the roll with twin
 * Vickers firepower and spirited Gnome rotary handling — though its upper-wing leading-edge
 * fabric was prone to shedding in prolonged high-speed dives (moderate Vne).
 */
export const nieuport28: AircraftSpec = {
  id: 'nieuport-28',
  name: 'Nieuport 28',
  shortName: 'Nieuport 28',
  description: 'Sleek 1918 French rotary fighter flown by the AEF 94th Aero Squadron. Powered by a 160 hp Gnome Monosoupape with twin port-side Vickers: fast, crisp, and agile, but watch steep dives.',
  country: 'France',
  side: 'Allies',
  year: 1918,
  era: 'WW1',
  tier: 3,
  nicheGrade: 'A',
  niche: 'Agile All-Rounder',
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Pursuit',
  engineType: 'Rotary',
  toughness: 0.95,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 198 }],
    climb: { altitude: 3_000, seconds: 690 },
    source:
      '160 hp Gnome Monosoupape 9N rotary. 198 km/h at sea level; 3,000 m in 11 min 30 s (690 s).',
  },
  mass: 698,
  wingArea: 15.8,

  clAlpha: 4.5,
  stallAlpha: 0.285,
  cd0: 0.0468,
  inducedDragK: 0.094,
  sideForceCoef: 1.0,
  idleDrag: 0.016,

  enginePower: 119_300, // 160 hp Gnome Monosoupape 9N
  staticThrust: 2_860,
  propEfficiency: 0.720,
  engineSpool: 3.0,
  propeller: {
    rotation: 1, // Gnome Monosoupape 9N turns clockwise seen from the cockpit
    torqueRoll: 0.24,
    slipstreamYaw: 0.12,
    pFactor: 0.68,
    gyroscopic: 0.17,
    referenceSpeed: 40,
    speedFade: 1.15,
    instructorCancel: 0.36,
    turnBias: 0.22,
  },

  overspeed: {
    vne: 275 / 3.6, // famous upper-wing leading-edge fabric shedding in steep dives
    warnAt: 0.9,
    damageTime: 3.0,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.74, -1.44, -0.58],
    tail: [0, -0.52, 3.74], // sits ~12.0° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 16,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.08, 0.90, 0.08], [-4.08, 0.90, 0.08], // upper wingtips
      [4.08, -0.22, 0.42], [-4.08, -0.22, 0.42], // lower wingtips
      [0, -1.14, -1.98], // propeller tip, pointing down
      [0, 1.04, 4.18], // top of the rudder
      [0, 0.94, -0.10], // top of upper wing centre section
    ],
  },

  cruiseSpeed: 48, // ~173 km/h
  // Twin staggered port-side synchronised .303 Vickers, 500 rounds each.
  guns: { rpm: 500, muzzleVelocity: 745, ammo: 500, damage: 10, dispersion: 0.0024 },

  maxPitchRate: 1.50,
  maxRollRate: 1.75,
  maxYawRate: 0.90,
  controlResponse: 6.2,
  controlRefSpeed: 36,
  controlLockSpeed: 74,
  pitchStability: 1.80,
  yawStability: 1.90,
  stallWingDrop: 2.3,
  maxG: 6.0,

  modelId: 'nieuport-28',
};
