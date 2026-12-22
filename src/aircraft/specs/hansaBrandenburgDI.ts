import type { AircraftSpec } from '../types';

/**
 * Hansa-Brandenburg D.I "KD" / "Star-Strutter" (Spinne) (1916), with the 160 hp
 * Austro-Daimler six-cylinder inline engine.
 *
 * Real figures this spec is tuned to (sea level unless noted):
 *   loaded mass 920 kg, wing area 23.95 m², span 8.50 m, length 6.35 m
 *   top speed ~187 km/h at sea level, climb to 3,000 m in ~13 min (780 s)
 *   1 unsynchronised 8 mm Schwarzlose M.07/12 MG in an over-wing coffin pod (400 rounds)
 *
 * Character: Ernst Heinkel's unmistakable "Star-Strutter" for the Austro-Hungarian
 * KuK Luftfahrtruppen. Its wire-free diagonal X/star interplane truss gave remarkable
 * structural rigidity and clean low drag for 1916 (fast and rugged in a dive), paired
 * with a single reliable over-wing Schwarzlose gun. Heavy for its power, with crisp
 * speed and dive strength but less agile low-speed turning than lighter rotary scouts.
 */
export const hansaBrandenburgDI: AircraftSpec = {
  id: 'hansa-brandenburg-di',
  name: 'Hansa-Brandenburg D.I',
  shortName: 'Brandenburg D.I',
  description:
    'Austro-Hungarian 1916 "Star-Strutter" fighter with a 160 hp Austro-Daimler inline-6 and an over-wing coffin-pod Schwarzlose MG. Wire-free rigid star truss, fast and sturdy in dives.',
  country: 'Austria-Hungary',
  side: 'Central',
  year: 1916,
  era: 'WW1',
  tier: 2,
  planeType: 'Fighter',
  ww1Role: 'Scout',
  scoutRole: 'Early-Scout',
  engineType: 'Inline',
  niche: 'Star-Strutter Fighter',
  nicheGrade: 'B',

  toughness: 1.15, // deep plywood fuselage + rigid wire-free star-strut wing truss
  historical: {
    topSpeed: [{ altitude: 0, kmh: 187 }],
    climb: { altitude: 3_000, seconds: 780 },
    source:
      '160 hp Austro-Daimler inline-6. 187 km/h at sea level and 3,000 m in 13 minutes (780 s).',
  },
  mass: 920,
  wingArea: 23.95,

  clAlpha: 4.35,
  stallAlpha: 0.28,
  cd0: 0.0418, // wire-free star-strutted wings kept parasite drag low for 1916
  inducedDragK: 0.072,
  sideForceCoef: 1.05,
  idleDrag: 0.015,

  enginePower: 119_300, // 160 hp (119.3 kW) Austro-Daimler inline-6
  staticThrust: 3_350,
  propEfficiency: 0.79,
  engineSpool: 2.3,
  propeller: {
    rotation: 1, // direct-drive Austro-Daimler inline-6
    torqueRoll: 0.11,
    slipstreamYaw: 0.07,
    pFactor: 0.44,
    gyroscopic: 0.05,
    referenceSpeed: 40,
    speedFade: 1.5,
    instructorCancel: 0.45,
  },

  overspeed: {
    vne: 295 / 3.6, // rigid wire-free star-strut wing truss tolerated steep dives
    warnAt: 0.9,
    damageTime: 3.0,
    recoveryRate: 0.15,
  },

  gear: {
    mainWheel: [0.76, -1.50, -0.58],
    tail: [0, -0.56, 3.55], // sits ~12.8° nose-up on the ground
    rollingFriction: 0.05,
    tailFriction: 0.08,
    tailUpSpeed: 16,
    maxSinkRate: 3.4,
    strikePoints: [
      [4.25, 0.98, -0.10], [-4.25, 0.98, -0.10], // upper wingtips
      [4.25, -0.34, 0.22], [-4.25, -0.34, 0.22], // lower wingtips
      [0, -1.14, -1.94], // propeller tip, pointing down
      [0, 0.92, 4.34], // top of teardrop rudder
      [0, 1.21, -0.22], // top of over-wing Schwarzlose coffin pod
    ],
  },

  cruiseSpeed: 45, // ~162 km/h
  // Single unsynchronised 8 mm Schwarzlose MG in streamlined over-wing coffin pod.
  guns: {
    rpm: 450,
    muzzleVelocity: 740,
    ammo: 400,
    damage: 10,
    dispersion: 0.0028,
    synchronised: false,
  },

  maxPitchRate: 1.32,
  maxRollRate: 1.44,
  maxYawRate: 0.72,
  controlResponse: 5.2,
  controlRefSpeed: 38,
  controlLockSpeed: 76,
  pitchStability: 1.75,
  yawStability: 1.85,
  stallWingDrop: 3.1, // famous for crisp stall drop if mishandled
  maxG: 6.5,

  modelId: 'hansa-brandenburg-di',
};
