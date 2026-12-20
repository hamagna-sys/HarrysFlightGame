import type { Group, Object3D, Quaternion, Vector3 } from 'three';

/**
 * AIRCRAFT MODEL CONTRACT
 * =======================
 * An aircraft model is a plain THREE.Group whose parts are found by NAME.
 * This works the same for procedural Three.js code (e.g. made by Gemini) and
 * for .glb/.gltf files exported from Blender, because both keep node names.
 *
 * Coordinate rules (all in the Group's local space):
 *   - Nose points along -Z, top is +Y, right wing is +X.
 *   - 1 unit = 1 metre.
 *   - Origin (0,0,0) at roughly the centre of gravity (about 1/4 of the way back along the wing chord).
 *
 * Node names (see docs/MODEL_CONTRACT.md for the full explanation):
 *
 *   REQUIRED
 *     eye                 Empty Object3D at the pilot's eye position.
 *
 *   EXPECTED (warning if missing)
 *     exterior            Group with everything visible from outside (defaults to the whole model).
 *     cockpit             Group with the cockpit interior; only shown in cockpit view.
 *     propeller[_N]       Pivot at the prop hub; spins about its local Z. Optional userData.spin:
 *                         1 = clockwise seen from the cockpit, -1 = anticlockwise. If left out, the
 *                         aircraft spec's propeller.rotation is used (set it per prop for counter-rotating twins).
 *     aileron_L[_N]       Pivot on the hinge line; rotates about its local X. +rotation = trailing edge DOWN.
 *     aileron_R[_N]       Same as above.
 *     elevator[_L|_R][_N] Same as ailerons.
 *     rudder[_N]          Pivot on the hinge line; rotates about its local Y. +rotation = trailing edge to the RIGHT (+X).
 *     muzzle_<weapon>_N   Empty at each gun muzzle, pointing -Z. <weapon> is a short id, e.g. mg, cannon.
 *
 *   OPTIONAL
 *     flap_L[_N], flap_R[_N]   Like ailerons, + = trailing edge down.
 *     airbrake[_N]             Pivot on the brake panel's hinge; rotates about its local X.
 *                              Fully open = +maxAirbrake rad (userData.openAngle overrides, may be negative).
 *     gear                     Group with the landing gear (hidden when retracted).
 *     exhaust_N                Empty at each exhaust stack, pointing out of the exhaust.
 *     hit_<zone>               Invisible mesh/box covering a damage zone. Zones: engine, pilot, fuel,
 *                              wing_L, wing_R, tail, fuselage.
 *     canopy                   Canopy glass/frame seen from outside: hidden in cockpit view.
 *                              Any other node with userData.hideInCockpit = true is hidden too.
 *
 * The model must NOT contain lights, cameras or a Scene, and must not load
 * external files (textures must be generated in code, e.g. CanvasTexture).
 */

export const CORE_HIT_ZONES = ['engine', 'pilot', 'fuel', 'wing_L', 'wing_R', 'tail', 'fuselage'] as const;
export const HIT_ZONES = [...CORE_HIT_ZONES, 'gunner'] as const;
export type HitZone = (typeof HIT_ZONES)[number];

export type SurfaceKind = 'aileronL' | 'aileronR' | 'elevator' | 'rudder' | 'flapL' | 'flapR' | 'airbrake';

/** Name patterns for every part. Exported so tools (validator, review app) share them. */
export const PART_PATTERNS = {
  eye: /^eye$/,
  exterior: /^exterior$/,
  cockpit: /^cockpit$/,
  canopy: /^canopy$/,
  propeller: /^propeller(_\d+)?$/,
  aileronL: /^aileron_L(_\d+)?$/,
  aileronR: /^aileron_R(_\d+)?$/,
  elevator: /^elevator(_[LR])?(_\d+)?$/,
  rudder: /^rudder(_\d+)?$/,
  flapL: /^flap_L(_\d+)?$/,
  flapR: /^flap_R(_\d+)?$/,
  airbrake: /^airbrake(_\d+)?$/,
  gear: /^gear$/,
  muzzle: /^muzzle_([a-z0-9]+)_\d+$/i,
  exhaust: /^exhaust(_\d+)?$/,
  hit: /^hit_(.+)$/,
  hitEngine: /^hit_engine_(\d+)$/,
  hitGunner: /^hit_gunner_(\d+)$/,
  gunner: /^gunner_(\d+)$/,
  gunRing: /^gun_ring(_(\d+))?$/,
  gunPivot: /^gun_pivot(_(\d+))?$/,
} as const;

export interface ControlSurface {
  node: Object3D;
  kind: SurfaceKind;
  /** Pose the surface was built in; deflection is applied on top of this. */
  rest: Quaternion;
}

export interface Propeller {
  node: Object3D;
  /** 1 = clockwise seen from the cockpit, -1 = anticlockwise, 0 = not set (use the aircraft spec's direction). */
  spin: number;
  /** True when the propeller is explicitly marked as a pusher (`userData.pusher = true`). */
  pusher: boolean;
}

export interface Muzzle {
  node: Object3D;
  /** Weapon group id from the name, e.g. "mg" or "cannon". */
  weapon: string;
}

/** A defensive gunner station on a bomber or two-seater (node named `gunner_1`, `gunner_2`, ...). */
export interface GunnerMount {
  node: Object3D;
  /** Human-readable seat label, e.g. "Nose Gunner" or "Dorsal Gunner". */
  label: string;
  /** Rest facing direction in aircraft local space: 'front' (-Z) or 'rear' (+Z). */
  facing: 'front' | 'rear';
  /** Maximum horizontal traverse half-angle from `facing`, in radians. */
  yawHalfArc: number;
  /** Minimum elevation angle, in radians (negative = below horizon). */
  pitchMin: number;
  /** Maximum elevation angle, in radians (positive = above horizon). */
  pitchMax: number;
  /** Optional traversing ring mount (`gun_ring` / `gun_ring_N`) that rotates in yaw around its local Y. */
  ring?: Object3D;
  ringRest?: Quaternion;
  /** Optional elevating gun mount (`gun_pivot` / `gun_pivot_N`) that rotates in pitch around its local X. */
  pivot?: Object3D;
  pivotRest?: Quaternion;
}

/** A model after its named parts have been found and checked. */
export interface AircraftModel {
  root: Group;
  exterior: Object3D;
  cockpit: Object3D | null;
  /** Pilot eye position in model space. */
  eye: Vector3;
  hiddenInCockpit: Object3D[];
  /** Meshes hidden when the player switches into a gunner seat (`userData.hideInGunner = true`). */
  hiddenInGunner: Object3D[];
  propellers: Propeller[];
  surfaces: ControlSurface[];
  gear: Object3D | null;
  muzzles: Muzzle[];
  exhausts: Object3D[];
  hitZones: Map<HitZone, Object3D>;
  /** Optional per-engine hitboxes (`hit_engine_1`, `hit_engine_2`, ...), sorted by index. */
  engineHitZones: Object3D[];
  /** Optional per-gunner hitboxes (`hit_gunner_1`, `hit_gunner_2`, ...), sorted by index. */
  gunnerHitZones: Object3D[];
  /** Optional defensive gunner mount nodes (`gunner_1`, `gunner_2`, ...), sorted by index. */
  gunners: GunnerMount[];
  /** Measured from the exterior bounding box, in metres. */
  size: { length: number; wingspan: number; height: number };
  triangles: number;
}

export interface ModelReport {
  /** Problems that make the model unusable. */
  errors: string[];
  /** Things that work but should be fixed or are missing for later features. */
  warnings: string[];
}

/** A function that builds a model. Every model file exports one of these. */
export type AircraftModelFactory = () => Group;
