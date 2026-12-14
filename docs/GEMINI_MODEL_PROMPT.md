# Prompt for generating aircraft models with Gemini

The easy way: open the **Model Lab** (`lab.html`, linked from the game's start screen). Type the plane's name,
press **Copy the prompt for Gemini**, paste it into Gemini, then paste Gemini's whole answer back into the Lab.
The Lab builds the model, checks it, works out a flight model from the data, and lets you fly it.

By hand: copy everything inside the box below into Gemini and replace `<AIRCRAFT>` with the aircraft you want
(for example "the Fokker D.VII" or "a Supermarine Spitfire Mk IX").

---

```text
Write a low-poly 3D model of <AIRCRAFT> for a Three.js browser game, as ONE TypeScript file.
Then give me the aircraft's real-world data as JSON.

ANSWER FORMAT (important: a program reads your answer)
- Exactly two code blocks: first a TypeScript code block with the whole model, then a JSON code block with the data.
- No other code blocks. Don't split the code over several blocks.

THE CODE
- The only import is: import * as THREE from 'three';
- Export exactly one function: export function createAircraftModel(): THREE.Group
- It builds the model synchronously and returns the root Group.
- Do NOT create a Scene, renderer, camera, lights, controls or animation loop. Do NOT load files or URLs:
  use material colours, or draw textures with CanvasTexture.

COORDINATES AND SIZE
- The nose points along -Z. The top is +Y. The right wing is +X.
- 1 unit = 1 metre. Use the real aircraft's length, wingspan and height.
- The origin (0,0,0) is the centre of gravity: on the centre line, about 1/4 of the way back along the
  (upper) wing's chord.
- Model the plane sitting on its landing gear, wheels down and extended: the bottoms of the wheels (and the
  tail wheel or tail skid) must be the lowest points of the model, at the right height and position.

STYLE
- Low-poly but recognisable: correct proportions, wing planform and position, tail shape, engine and cowling,
  canopy or open cockpit, landing gear. Under 40,000 triangles.
- MeshStandardMaterial with flatShading: true. The real paint scheme; markings (roundels, crosses, stripes)
  as flat shapes 5 mm above the surface so they don't flicker.
- Biplanes and triplanes: every wing, the interplane and cabane struts, and the bracing wires (thin cylinders).
- Transparent materials only for canopy glass and the propeller disc.

NAMED PARTS (set object.name exactly; the game finds parts by name)
- "eye": an empty THREE.Object3D at the pilot's eye position. Required.
- "exterior": a Group with everything visible from outside.
- "cockpit": a SEPARATE Group, NOT inside "exterior": the interior seen from "eye" (instrument panel with
  dials, gunsight, windscreen frame, cockpit side walls and floor, so the ground can't be seen through the
  fuselage).
- "canopy": only if it has one: a Group inside "exterior" with the canopy glass and frame.

MOVING PARTS: each is a PIVOT Group placed exactly on its hinge line or axle, with the visible mesh as a child
offset behind it. For example:
    const aileron = new THREE.Group(); aileron.name = 'aileron_R';
    aileron.position.set(3.1, 1.2, 0.45);            // a point on the hinge line
    const flap = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.05, 0.35), paint);
    flap.position.z = 0.175;                          // the surface hangs BEHIND the hinge (+Z)
    aileron.add(flap);
- "propeller" ("propeller_1", "propeller_2", ... for several engines): pivot at the hub with the spinner,
  blades and a faint transparent disc. It spins about its local Z axis. Set userData.spin = 1 if it turns
  clockwise seen from the cockpit, -1 if anticlockwise. In a rotary engine the cylinders spin too: put them
  inside the propeller group. Jets have no propeller.
- "aileron_L", "aileron_R": if several wings have ailerons, "aileron_L_1", "aileron_L_2", and so on.
  Rotating about local X by a positive angle must move the trailing edge DOWN.
- "elevator" (one piece) or "elevator_L" and "elevator_R": like ailerons.
- "rudder": pivot on the hinge; rotating about local Y by a positive angle moves the trailing edge towards +X.
  For a twin tail: "rudder_1", "rudder_2".
- Swept hinge lines: rotate the pivot so its local X axis runs along the hinge.
- Optional: "flap_L", "flap_R" (like ailerons); "gear" (a Group with retractable landing gear, extended);
  "airbrake_1", "airbrake_2", ... (pivots on their hinges, modelled closed, userData.openAngle = opening angle in
  radians about local X).

POINTS (empty THREE.Object3D)
- "muzzle_<weapon>_<n>" at the tip of every gun barrel: "muzzle_mg_1", "muzzle_mg_2", "muzzle_cannon_1".
  Use the real armament and positions.
- "exhaust_1", "exhaust_2", ... at the exhaust outlets.

DAMAGE ZONES: invisible boxes, material new THREE.MeshBasicMaterial({ visible: false }), named
"hit_engine", "hit_pilot", "hit_fuel", "hit_wing_L", "hit_wing_R", "hit_tail", "hit_fuselage",
each roughly covering that part.

THE DATA: this JSON, filled in with real figures in SI units (0 or "none" where it doesn't apply):
{
  "name": "", "country": "", "year": 0, "role": "",
  "crew": 0, "engines": 0, "engineType": "inline | radial | rotary | V12 | jet ...",
  "gearType": "taildragger | tricycle", "wings": 1,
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
- If Gemini's answer gets cut off, ask it to "continue the code from where you stopped", then paste the
  joined-up answer.
- If the Lab's checklist shows problems, you can paste the list back into Gemini and ask it to fix them.
- Small mistakes are fine: the Lab (or Claude) fixes orientation, scale and naming problems, and turns the
  JSON into the game's flight model.
