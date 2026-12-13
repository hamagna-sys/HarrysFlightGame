/**
 * Everything that makes one aircraft feel different from another.
 * Units are SI (kg, m, m², W, N, rad, rad/s) unless noted.
 *
 * To add a new aircraft, copy a file in ./specs, change the numbers,
 * and register it in ./specs/index.ts.
 */
export interface AircraftSpec {
  id: string;
  name: string;
  description: string;

  // --- Mass & wing ---
  /** Loaded mass in kg. */
  mass: number;
  /** Wing area in m². */
  wingArea: number;

  // --- Aerodynamics ---
  /** Lift slope per radian of angle of attack. */
  clAlpha: number;
  /** Critical angle of attack (rad). Above this the wing stalls. */
  stallAlpha: number;
  /** Zero-lift drag coefficient (higher = draggier, lower top speed). */
  cd0: number;
  /** Induced drag factor (higher = loses more energy in turns). */
  inducedDragK: number;
  /** How strongly the fuselage resists sideslip. */
  sideForceCoef: number;
  /**
   * Extra drag coefficient at zero throttle: a windmilling propeller acts as an air brake.
   * Scales down to 0 at full throttle. Use a small value for jets.
   */
  idleDrag: number;

  // --- Engine ---
  /** Engine power at sea level in watts. */
  enginePower: number;
  /** Maximum thrust at low speed in newtons. */
  staticThrust: number;
  /** Propeller efficiency, 0..1. */
  propEfficiency: number;
  /** How fast the engine responds to throttle changes (1/s). */
  engineSpool: number;

  // --- Handling (arcade layer) ---
  /** Maximum commanded rotation rates in rad/s. */
  maxPitchRate: number;
  maxRollRate: number;
  maxYawRate: number;
  /** How quickly the aircraft reaches the commanded rotation rate (1/s). */
  controlResponse: number;
  /** Below this airspeed (m/s) the controls get mushy. */
  controlRefSpeed: number;
  /** Above this airspeed (m/s) the controls start to stiffen ("compression"). */
  controlLockSpeed: number;
  /** How strongly the nose weathervanes into the airflow (pitch / yaw). */
  pitchStability: number;
  yawStability: number;
  /** Roll kick when stalled (rad/s²). */
  stallWingDrop: number;
  /** Structural / pilot g limit for positive g. */
  maxG: number;

  // --- Presentation ---
  /** Which 3D model to use: a key of MODELS in src/aircraft/models/index.ts. */
  modelId: string;
}
