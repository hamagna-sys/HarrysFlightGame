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
  /**
   * Propeller side-effects (torque, slipstream, P-factor, gyroscopic precession).
   * Leave out for jets and other aircraft without a propeller.
   */
  propeller?: PropellerSpec;
  /** War Emergency Power: a temporary power boost above 100% throttle. Leave out if the aircraft has none. */
  wep?: WepSpec;
  /** Airbrakes / dive brakes. Leave out if the aircraft has none. */
  airbrake?: AirbrakeSpec;
  /** Never-exceed speed and what happens beyond it. Leave out for an indestructible airframe. */
  overspeed?: OverspeedSpec;

  /** Typical cruise airspeed in m/s: where the aircraft spawns. */
  cruiseSpeed: number;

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

/**
 * How a propeller pushes the aircraft around, besides pulling it forward.
 * All effects scale with throttle and fade as airspeed builds up,
 * because the tail and wings gain more authority the faster you go.
 */
export interface PropellerSpec {
  /**
   * Spin direction as seen from the cockpit: 1 = clockwise (most US and UK engines),
   * -1 = anticlockwise (e.g. many German and Soviet engines). Clockwise props pull the nose left.
   */
  rotation: 1 | -1;
  /** Roll from engine torque at full throttle and low speed (rad/s). Typical 0.1-0.35. */
  torqueRoll: number;
  /** Yaw from the corkscrew slipstream hitting the fin at full throttle and low speed (rad/s). Typical 0.06-0.2. */
  slipstreamYaw: number;
  /** Yaw per radian of angle of attack at full throttle (P-factor), rad/s per rad. Typical 0.4-1.0. */
  pFactor: number;
  /**
   * Gyroscopic precession: yaw per rad/s of pitch rate, and pitch per rad/s of yaw rate.
   * Typical 0.02-0.08 for an inline or radial engine; much more for a rotary, where the whole engine spins.
   */
  gyroscopic: number;
  /** Airspeed (m/s) at which torque and slipstream are at their "full" strength; stronger below, weaker above. */
  referenceSpeed: number;
  /**
   * How quickly torque and slipstream fade above referenceSpeed: strength ~ (referenceSpeed / speed)^speedFade.
   * 2 = fades fast (barely felt at cruise), 1 = gentle (still clearly felt at cruise). Default 2.
   */
  speedFade?: number;
  /**
   * How much of the pull the mouse-aim instructor cancels instantly (0..1); the rest is trimmed
   * out over a couple of seconds. Lower = the nose gets dragged around more visibly. Default 0.4.
   */
  instructorCancel?: number;
}

/** War Emergency Power (WEP): extra power for a limited time, then it must recharge. */
export interface WepSpec {
  /** Extra engine power while WEP is on, as a fraction (0.15 = +15%). */
  powerBoost: number;
  /** Seconds of continuous WEP from a full meter. */
  duration: number;
  /** Seconds to refill an empty meter while WEP is off. */
  rechargeTime: number;
  /** After running the meter empty, WEP stays locked until it refills to this fraction (0..1). */
  unlockAt: number;
}

/** Airbrakes / dive brakes: extra drag on demand. */
export interface AirbrakeSpec {
  /** Drag coefficient added when fully open (compare cd0, usually 0.02-0.03). */
  dragCoef: number;
  /** Seconds to fully open or close. */
  deployTime: number;
}

/**
 * Overspeed: above the never-exceed speed (Vne) the airframe is overstressed.
 * Speeds are INDICATED airspeed (what the air "feels" like), so higher up you can dive faster.
 */
export interface OverspeedSpec {
  /** Never-exceed indicated airspeed in m/s (km/h / 3.6). */
  vne: number;
  /** Buffeting and the OVERSPEED warning start at this fraction of Vne (e.g. 0.93). */
  warnAt: number;
  /** Seconds just above Vne before the structure fails; much less when far above. */
  damageTime: number;
  /** Stress shed per second once back below Vne (stress runs 0..1). */
  recoveryRate: number;
}
