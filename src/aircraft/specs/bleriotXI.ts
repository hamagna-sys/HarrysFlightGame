import type { AircraftSpec } from '../types';

/**
 * Blériot XI-2 Military (1911), with the 70 hp Gnome 7 Gamma air-cooled rotary engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 630 kg (1,388 lb), wing area 23.0 m² (248 sq ft), span 10.35 m, length 8.48 m
 *   top speed ~106 km/h (66 mph) at sea level, stall ~69 km/h, ceiling ~2,000 m
 *   climb to 3,000 ft (914 m) in ~14 min (840 s)
 *   observer rear cockpit light carbine/MG (`gunner_1`) + 4×10 kg early bombs
 *
 * Character: the iconic two-seat military evolution of Louis Blériot's 1909 Channel-crossing
 * monoplane — the oldest aircraft in the game. Featherlight, wire-braced, with an open wooden
 * rear truss fuselage, rotary torque, slow wing-warping roll, and fragile dive limit.
 */
export const bleriotXI: AircraftSpec = {
  id: 'bleriot-xi',
  name: 'Blériot XI-2',
  shortName: 'Blériot XI',
  description: 'French 1911 military two-seat evolution of Louis Blériot\'s 1909 Channel-crossing monoplane. Open lattice tail truss, 70 hp Gnome rotary, wing-warping feel, rear observer gun, and light bombs.',
  country: 'France',
  side: 'Allies',
  year: 1911,
  era: 'WW1',
  tier: 1,
  nicheGrade: 'C',
  niche: 'Pioneer Monoplane',
  planeType: 'Recon',
  ww1Role: 'Army Cooperation',
  engineType: 'Rotary',
  toughness: 0.85,

  historical: {
    topSpeed: [{ altitude: 0, kmh: 106 }],
    climb: { altitude: 914, seconds: 840 },
    source: '60 hp Gnome rotary (XI-2): 66 mph (106 km/h) at sea level, 3,000 ft (914 m) in 14 min.',
  },
  mass: 630,
  wingArea: 23.0,

  clAlpha: 4.5,
  stallAlpha: 0.305,
  cd0: 0.0593, // exposed lattice truss, tall cabane pylons & birdcage gear
  inducedDragK: 0.072,
  sideForceCoef: 0.90,
  idleDrag: 0.020,

  enginePower: 44_700, // 60 hp Gnome rotary (typical delivered power)
  staticThrust: 1_550,
  propEfficiency: 0.65,
  engineSpool: 2.8,
  propeller: {
    rotation: 1,
    torqueRoll: 0.16,
    slipstreamYaw: 0.10,
    pFactor: 0.48,
    gyroscopic: 0.11,
    referenceSpeed: 26,
    speedFade: 1.2,
    instructorCancel: 0.40,
    turnBias: 0.10,
  },

  overspeed: {
    vne: 180 / 3.6, // wire-braced pioneer monoplane
    warnAt: 0.9,
    damageTime: 2.2,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.84, -1.52, -1.24],
    tail: [0, -0.62, 4.92],
    rollingFriction: 0.055,
    tailFriction: 0.08,
    tailUpSpeed: 11,
    maxSinkRate: 3.1,
    strikePoints: [
      [5.175, 0.28, 0.0], [-5.175, 0.28, 0.0], // monoplane wingtips
      [0, -1.04, -2.24], // propeller tip
      [0, 0.96, 6.17], // top of rudder
      [0, 1.48, -0.78], // top of cabane mast
    ],
  },

  cruiseSpeed: 26, // ~94 km/h
  // Rear observer armed with early light carbine/MG.
  gunnerGuns: { rpm: 420, muzzleVelocity: 720, ammo: 360, damage: 10, dispersion: 0.0040, synchronised: false },
  bombs: { count: 4, massKg: 10, blastRadius: 22, blastDamage: 65, releaseCooldown: 0.45 },

  maxPitchRate: 1.02,
  maxRollRate: 0.78, // slow pioneer wing warping
  maxYawRate: 0.68,
  controlResponse: 3.8,
  controlRefSpeed: 24,
  controlLockSpeed: 50,
  pitchStability: 1.85,
  yawStability: 1.65,
  stallWingDrop: 1.6,
  maxG: 4.0,

  modelId: 'bleriot-xi',
};
