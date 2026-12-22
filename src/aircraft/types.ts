/**
 * Everything that makes one aircraft feel different from another.
 * Units are SI (kg, m, m², W, N, rad, rad/s) unless noted.
 *
 * To add a new aircraft, copy a file in ./specs, change the numbers,
 * and register it in ./specs/index.ts.
 */
export type AircraftEra = 'WW1' | 'Interwar' | 'WW2' | 'Cold War' | 'Modern';
export type AircraftPlaneType = 'Fighter' | 'Attack' | 'Bomber' | 'Recon' | 'Seaplane';
export type Ww1Role =
  | 'Scout'
  | 'Fighter-Recon'
  | 'Army Cooperation'
  | 'Ground Attack'
  | 'Bomber';

export type Ww1ScoutRole = 'Early-Scout' | 'Interceptor' | 'Pursuit';

export const WW1_ROLE_ORDER: readonly Ww1Role[] = [
  'Scout',
  'Fighter-Recon',
  'Army Cooperation',
  'Ground Attack',
  'Bomber',
];

export const WW1_SCOUT_ROLE_ORDER: readonly Ww1ScoutRole[] = [
  'Early-Scout',
  'Interceptor',
  'Pursuit',
];

export const WW1_ROLE_BLURBS: Record<Ww1Role, string> = {
  Scout: 'Single-seat pursuit, escort, and air superiority (Chasse / Jagd).',
  'Fighter-Recon': 'Aggressive two-seat fighters and fast armed recon raiders.',
  'Army Cooperation': 'Corps artillery spotting, contact patrol, and observation.',
  'Ground Attack': 'Low-level trench strafing, armored assault, and tactical strike.',
  Bomber: 'Heavy multi-engine night and strategic bombers.',
};

export const WW1_SCOUT_ROLE_BLURBS: Record<Ww1ScoutRole, string> = {
  'Early-Scout': 'First-generation 1915–16 scouts — lighter, slower, built for early-war air combat.',
  Interceptor: 'Rapid-climb, high-altitude, and high-speed hunters built to catch bombers and recon.',
  Pursuit: 'Air-superiority dogfighters, energy fighters, and squadron line scouts.',
};

export type AircraftSide = 'Allies' | 'Central' | 'Axis';
export type AircraftTier = 1 | 2 | 3 | 4;

/**
 * What the real aircraft did, kept apart from the numbers the flight model is tuned with.
 * tests/historical.test.ts checks that the spec still reproduces these.
 */
export interface HistoricalFigures {
  /** Level top speed in km/h at one or more altitudes in metres. */
  topSpeed: { altitude: number; kmh: number }[];
  /** A timed climb from the ground: the height reached in metres and the seconds it took. */
  climb: { altitude: number; seconds: number };
  /** Seconds for a full sustained level circle at low altitude, where a figure exists. */
  turnSeconds?: number;
  /** Where the figures come from, and how far they can be trusted. */
  source: string;
}
export type NicheGrade = 'S' | 'A' | 'B' | 'C';

export interface AircraftSpec {
  id: string;
  name: string;
  /** Short name for buttons, e.g. "Camel". Defaults to name. */
  shortName?: string;
  description: string;
  /** Country of origin (e.g. "Britain", "Germany", "France"). */
  country?: string;
  /** Historical faction ("Allies", "Central" in WW1, "Axis" in WW2). */
  side?: AircraftSide;
  /** Service entry year (e.g. 1917), used for Era / Year sorting on the start screen. */
  year?: number;
  /** Historical era; inferred from `year` if omitted. */
  era?: AircraftEra;
  /** Aircraft role (Fighter, Attack, Bomber, Recon, Seaplane), used for sorting. */
  planeType?: AircraftPlaneType;
  /** British RFC/RAF 5-role classification for WW1-era aircraft. */
  ww1Role?: Ww1Role;
  /** Sub-role breakdown for WW1 Scouts (Early-Scout, Interceptor, Pursuit). */
  scoutRole?: Ww1ScoutRole;
  /** Engine layout label shown on the start screen (inferred from gyroscopic precession if omitted). */
  engineType?: 'Rotary' | 'Inline' | 'Radial' | 'Jet';
  /** Head-to-head Combat Tier within its era (1 = earliest/lightest .. 4 = top late-era). */
  tier?: AircraftTier;
  /** The real aircraft's measured performance, which the physics below is fitted to. */
  historical?: HistoricalFigures;
  /** How strong the aircraft was in its own niche & period (S = benchmark, A = strong, B = solid, C = outclassed). */
  nicheGrade?: NicheGrade;
  /** Short tactical niche label, e.g. "Turn Fighter", "Energy Fighter", "Boom & Zoom". */
  niche?: string;

  /**
   * How well the airframe structure (wings, tail, fuselage) takes hits: incoming structural damage
   * is divided by this (default 1). Above 1 for rugged or heavy airframes, below 1 for fragile ones.
   */
  toughness?: number;
  /**
   * Optional per-system protection independent of structural airframe toughness:
   * pilot/gunner armour, engine durability, fuel tank strength, and fire risk.
   */
  protection?: DamageProtection;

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
  /**
   * Extra drag coefficient at the stall, on top of induced drag: a wing pulled close to its
   * limit gets much draggier than the smooth curve says. It rises with the fourth power of
   * lift, so it sets how long a hard turn can be held and hardly touches climb or top speed.
   */
  highLiftDrag?: number;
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
  /**
   * Supercharged engines: the altitude in metres up to which full power holds. Above it, and
   * from the ground up when omitted, power fades with the thinning air.
   */
  criticalAltitude?: number;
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
  /**
   * A vicious stall in slow, hard turns towards the propeller's spin direction that flicks into a
   * spin (Sopwith Camel). Leave out for aircraft that stall gently.
   */
  snapSpin?: SnapSpinSpec;
  /** War Emergency Power: a temporary power boost above 100% throttle. Leave out if the aircraft has none. */
  wep?: WepSpec;
  /** Airbrakes / dive brakes. Leave out if the aircraft has none. */
  airbrake?: AirbrakeSpec;
  /** Never-exceed speed and what happens beyond it. Leave out for an indestructible airframe. */
  overspeed?: OverspeedSpec;

  /** Landing gear: how the aircraft sits and rolls on the ground. Leave out and any ground contact is a crash. */
  gear?: GearSpec;
  /** Forward-firing guns. Without them the aircraft has no fixed pilot guns. */
  guns?: GunSpec;
  /** Optional dedicated weapon spec for defensive gunner turrets (falls back to `guns` when omitted). */
  gunnerGuns?: GunSpec;
  /** Internal or under-wing bomb load. Dropping bombs reduces live aircraft mass. */
  bombs?: BombSpec;
  /** Selected ammunition belt for forward-firing guns (defaults to 'universal'). */
  ammoBelt?: 'universal' | 'ap' | 'incendiary';

  /** Typical cruise airspeed in m/s (used when spawning in the air). */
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
  /**
   * Turns quicker in the spin direction and slower the other way (0..1), at full power:
   * roll rate +/- this fraction, plus a yaw into the turn while pulling (against it the other way).
   * Strong on rotaries such as the Camel's Clerget. Default 0.
   */
  turnBias?: number;
  /**
   * Pusher layout: propeller sits aft of the CG and pilot, blowing prop wash directly over the tail
   * surfaces (elevator & rudder) while leaving the wings in clean air.
   */
  pusher?: boolean;
  /**
   * Fixed-pitch propeller (typical of WW1 wooden props): thrust tapers smoothly from `staticThrust`
   * at rest into `power * propEfficiency / speed` instead of hitting a flat constant-speed clamp.
   * Defaults to `true` for WW1 aircraft and `false` for WW2+ constant-speed propellers.
   */
  fixedPitch?: boolean;
}

/** Snap stall and spin when turning hard and slow towards the propeller's spin direction. */
export interface SnapSpinSpec {
  /** Airspeed (m/s) below which a hard turn that way can snap; the risk is full 6 m/s below it. */
  belowSpeed: number;
  /** How much the stall angle shrinks at full risk (0..1): the wing lets go before the usual stall. */
  stallLoss: number;
  /** Spin rotation rate (rad/s) once it has wound up. */
  rate: number;
  /**
   * How hard the engine keeps the spin going at full throttle (0..1): the controls barely bite and
   * the nose stays up. Chopping the throttle lets the spin unwind.
   */
  enginePower: number;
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

/**
 * Landing gear for a taildragger: two main wheels ahead of the centre of gravity and a
 * tail skid (or tail wheel). Points are in model space (metres, nose -Z, up +Y, right +X).
 * The aircraft rests on the ground nose-up, at the angle where both touch ("three-point").
 */
export interface GearSpec {
  /** Ground contact point of the right main wheel (the left one is mirrored). */
  mainWheel: [number, number, number];
  /** Ground contact point of the tail skid or tail wheel. */
  tail: [number, number, number];
  /** Rolling resistance of the main wheels (grass ~0.05, tarmac ~0.02). */
  rollingFriction: number;
  /**
   * Extra friction while the tail is down, as a fraction of the weight on the wheels: a skid digs into
   * the grass and acts as a brake (skid friction x the share of weight the tail carries, ~0.05-0.1).
   */
  tailFriction: number;
  /** Airspeed (m/s) at which the elevator has enough authority to lift the tail fully. */
  tailUpSpeed: number;
  /** Highest sink rate (m/s) the gear survives on touchdown. */
  maxSinkRate: number;
  /** Points that must never touch the ground: wingtips, propeller tip, fin top. */
  strikePoints: [number, number, number][];
}

/** Fixed forward-firing guns (all the same type), one per muzzle_<weapon>_N on the model. */
export interface GunSpec {
  /** Rounds per minute, per gun. */
  rpm: number;
  /** m/s. */
  muzzleVelocity: number;
  /** Rounds carried per gun. */
  ammo: number;
  /** Damage per hit (a rifle-calibre round is 10). */
  damage: number;
  /** Random spread of each round, radians (cone half-angle). */
  dispersion: number;
  /**
   * Whether the gun fires through the propeller via an interrupter gear (default true).
   * Set false for unsynchronised pusher nose guns or wing/over-wing guns so engine hits
   * cannot jam a synchroniser.
   */
  synchronised?: boolean;
}

/** Bomb load carried by a bomber or ground-attack aircraft. */
export interface BombSpec {
  /** Number of bombs carried. */
  count: number;
  /** Mass per bomb in kg (subtracted from live aircraft mass when dropped). */
  massKg: number;
  /** Splash damage radius in metres on ground impact. */
  blastRadius: number;
  /** Peak blast damage inside the inner lethal core (tapers linearly to 0 at blastRadius). */
  blastDamage: number;
  /** Minimum seconds between consecutive bomb releases. */
  releaseCooldown: number;
}

/**
 * Per-system damage protection multipliers independent of structural airframe toughness:
 * lets armoured cockpits, self-sealing fuel tanks, rugged engines, and fire-prone designs
 * behave distinctly without scaling every zone uniformly.
 */
export interface DamageProtection {
  /** Multiplier on crew HP (pilot & gunners): > 1 for armoured seats/windshields (default 1). */
  crew?: number;
  /** Multiplier on engine HP: > 1 for armoured cowlings or rugged engines (defaults to a gentle blend of toughness). */
  engine?: number;
  /** Multiplier on fuel tank HP: > 1 for self-sealing or armoured tanks (default 1). */
  fuel?: number;
  /** Multiplier on fuel ignition risk per hit and fire-extinguish difficulty: < 1 for self-sealing tanks, > 1 for fire-prone planes (default 1). */
  fireRisk?: number;
}
