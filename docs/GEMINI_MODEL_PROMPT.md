# Prompt for generating aircraft models with Gemini

Copy everything inside the box below into Gemini. Replace `<AIRCRAFT>` with the aircraft you want
(for example "a twin-engine 1940s heavy fighter" or a specific real aircraft).
Then paste Gemini's answer back to Claude, which checks it against the contract and adds it to the game.

---

```text
Write a low-poly 3D model of <AIRCRAFT> for a Three.js browser game, as ONE TypeScript file.

OUTPUT FORMAT
- A single TypeScript file. The only import is: import * as THREE from 'three';
- It exports exactly one function: export function createAircraftModel(): THREE.Group
- The function builds the model synchronously and returns the root Group.
- Do NOT create a Scene, renderer, camera, lights, controls or animation loop.
- Do NOT load any files or URLs. Use material colours; if you need a texture, draw it with CanvasTexture.

COORDINATES AND SIZE
- The nose points along -Z. The top of the aircraft is +Y. The right wing is +X.
- 1 unit = 1 metre. Use the real aircraft's length, wingspan and height.
- The origin (0,0,0) is near the centre of gravity: on the centre line, about 1/4 of the way back along the wing.

STYLE
- Low-poly and stylised but recognisable: correct proportions, wing shape, tail shape, canopy and engine layout.
- Use MeshStandardMaterial with flatShading: true. Under 40,000 triangles.
- Realistic paint scheme colours for the aircraft; markings can be simple shapes.
- Transparent materials only for canopy glass and propeller discs.

NAMED PARTS (set object.name exactly; the game finds parts by name)
Required:
- "eye": an empty THREE.Object3D at the pilot's eye position (inside the canopy).

Groups:
- "exterior": a Group containing everything visible from outside.
- "cockpit": a SEPARATE Group (not inside "exterior") with the cockpit interior as seen from "eye":
  instrument panel with dials, gunsight, windscreen and canopy frame bars, cockpit side walls/sills and a
  floor, so that the ground can't be seen through the fuselage from the eye position.
- "canopy": a Group inside "exterior" holding the canopy glass and outer frame (hidden in cockpit view).

Moving parts (each one is a PIVOT Group, positioned exactly on its hinge or axle, with the visible mesh
as a child offset from the pivot):
- "propeller" (or "propeller_1", "propeller_2", ... for multi-engine): pivot at the hub; spinner, blades and
  a faint transparent disc inside it. It spins around its local Z axis. Set userData.spin = 1 if it turns
  clockwise as seen from the cockpit, -1 if anticlockwise (use the real engine's direction).
  Jets have no propellers.
- "aileron_L", "aileron_R": pivot on the hinge line; the surface mesh extends backwards (+Z) from it.
  Rotating the pivot about its local X axis by a positive angle must move the trailing edge DOWN.
- "elevator" (one piece) or "elevator_L" and "elevator_R": same as ailerons.
- "rudder" (or "rudder_1", "rudder_2" for twin tails): pivot on the hinge line; rotating about its local Y
  axis by a positive angle must move the trailing edge towards +X.
- If a hinge line is swept, rotate the pivot so its local X axis runs along the hinge.
- Optional: "flap_L", "flap_R" (like ailerons), "gear" (Group with all landing gear, modelled extended).
- If the aircraft has airbrakes or dive brakes: "airbrake_1", "airbrake_2", ... one pivot per panel on its
  hinge, modelled CLOSED. Set userData.openAngle to the angle (radians, about the pivot's local X axis) that
  opens it fully.

Points (empty THREE.Object3D):
- "muzzle_<weapon>_<n>" at the tip of every gun barrel, e.g. "muzzle_mg_1", "muzzle_mg_2", "muzzle_cannon_1".
  Use the aircraft's real armament and positions.
- "exhaust_1", "exhaust_2", ... at the engine exhaust outlets.

Damage zones (invisible box meshes, material: new THREE.MeshBasicMaterial({ visible: false })):
- "hit_engine", "hit_pilot", "hit_fuel", "hit_wing_L", "hit_wing_R", "hit_tail", "hit_fuselage",
  each roughly covering that part.

AFTER THE CODE, also give me the aircraft's data as a JSON block, with numbers in SI units:
{
  "name": "", "country": "", "year": 0, "role": "",
  "crew": 0, "engines": 0, "engineType": "",
  "length_m": 0, "wingspan_m": 0, "height_m": 0, "wingArea_m2": 0,
  "emptyMass_kg": 0, "loadedMass_kg": 0,
  "enginePowerPerEngine_kW": 0, "jetThrustPerEngine_kN": 0,
  "propRotationFromCockpit": "clockwise | anticlockwise | counter-rotating | none",
  "wep": { "available": false, "powerBoostPercent": 0, "maxMinutes": 0 },
  "airbrakes": { "available": false, "type": "dive brakes | speed brakes | none" },
  "topSpeed_kmh": 0, "topSpeedAltitude_m": 0, "stallSpeed_kmh": 0, "neverExceedSpeed_kmh_IAS": 0,
  "climbRate_ms": 0, "serviceCeiling_m": 0, "rollRate_degs": 0,
  "armament": [{ "weapon": "", "count": 0, "calibre_mm": 0, "roundsPerGun": 0 }],
  "sources": "where these numbers come from, and which ones are estimates"
}
```

---

## Tips

- One aircraft per conversation works best.
- If Gemini's answer gets cut off, ask it to "continue the code from where you stopped".
- Do not worry about small mistakes: Claude runs the validator, fixes orientation, scale and naming
  problems, and turns the JSON into the game's flight model stats.
