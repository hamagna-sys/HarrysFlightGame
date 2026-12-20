# Aircraft Model Contract

Every aircraft model in the game follows these rules, whoever made it (Claude, Gemini, Blender, a
model site). The code version lives in `src/aircraft/model/contract.ts`, and
`src/aircraft/model/bindModel.ts` checks every model against it automatically (`npm test`).

## 1. What a model is

A model is a function that returns a `THREE.Group`:

```ts
import * as THREE from 'three';

export function createAircraftModel(): THREE.Group {
  const root = new THREE.Group();
  // ...build the aircraft...
  return root;
}
```

The game finds the parts it needs **by name**, so the model never imports anything from the game.
A `.glb` file exported from Blender with the same node names works the same way.

## 2. Coordinates and size

| Rule | Value |
| --- | --- |
| Nose points | **-Z** |
| Top of the aircraft | **+Y** |
| Right wing | **+X** |
| Units | **1 unit = 1 metre** (a WW2 fighter is about 9-10 m long, 10-12 m span) |
| Origin (0,0,0) | Near the centre of gravity: on the centre line, about 1/4 of the way back along the wing |

## 3. Named parts

### Required

| Name | What it is |
| --- | --- |
| `eye` | Empty `Object3D` at the pilot's eye position. The cockpit camera goes here. |

### Expected (the validator warns if missing)

| Name | What it is | How it moves |
| --- | --- | --- |
| `exterior` | Group with everything seen from outside | Always visible |
| `cockpit` | Group with the cockpit interior (panel, dials, frame bars, gunsight). **Not inside `exterior`.** | Only visible in cockpit view |
| `propeller`, `propeller_1`, `propeller_2`… | Pivot at the propeller hub, with spinner and blades inside it | Spins about its **local Z**. Optional `userData.spin`: `1` = clockwise seen from the cockpit, `-1` = anticlockwise. Set `userData.pusher = true` (on the prop or root) for pusher propellers mounted aft of the pilot |
| `aileron_L`, `aileron_R` | Pivot on the aileron hinge line, surface mesh inside it extending backwards | Rotates about **local X**; + = trailing edge **down** |
| `elevator` (or `elevator_L` + `elevator_R`) | Same idea as ailerons | Local X; + = trailing edge down |
| `rudder` (or `rudder_1`, `rudder_2` for twin tails) | Pivot on the rudder hinge line | Rotates about **local Y**; + = trailing edge to the **right (+X)** |
| `muzzle_<weapon>_<n>` | Empty at the tip of each fixed gun barrel, e.g. `muzzle_mg_1`, `muzzle_cannon_1` (optional if the aircraft relies solely on `gunner_N` turrets) | Bullets fire along its -Z |

A pivot's rest rotation is kept: the game adds deflection on top of it. So for a swept hinge, rotate the
pivot so its local X axis runs along the hinge line.

### Optional (for later features)

| Name | What it is |
| --- | --- |
| `flap_L`, `flap_R` | Like ailerons, + = trailing edge down |
| `airbrake`, `airbrake_1`, `airbrake_2`… | Pivot on each airbrake / dive-brake panel's hinge. Rotates about **local X** when the brakes open, by `userData.openAngle` radians (default 1.2; can be negative) |
| `gear` | Group with all landing gear (shown when the gear is down) |
| `exhaust_1`, `exhaust_2`… | Empties at exhaust outlets (for smoke and flames) |
| `canopy` | Canopy glass and frame seen from outside; hidden in cockpit view. Any node with `userData.hideInCockpit = true` is hidden in cockpit view, and any node with `userData.hideInGunner = true` (such as a standing gunner figure) is hidden in gunner view |
| `hit_engine` (or `hit_engine_1`, `hit_engine_2`…), `hit_pilot`, `hit_gunner` (or `hit_gunner_1`, `hit_gunner_2`…), `hit_fuel`, `hit_wing_L`, `hit_wing_R`, `hit_tail`, `hit_fuselage` | Box meshes covering each damage zone. Multi-engine aircraft can supply `hit_engine_1`, `hit_engine_2`… matching `propeller_1`, `propeller_2`…; two-seaters and bombers can supply `hit_gunner` (shared observer) or `hit_gunner_1`, `hit_gunner_2`… so gunners can be wounded or knocked out without destroying the airframe. A zone may also be a group named `hit_<zone>` holding several box meshes: each box counts separately, so a biplane's wings are one thin box per wing and shots through the gap miss. The game hides them automatically |
| `gunner_1`, `gunner_2`… | Empty `Object3D` at each defensive gunner mount/ring (eye & gun pivot). Optional `userData`: `label` (string, e.g. `"Rear Gunner"`), `facing` (`"front"` = `-Z` or `"rear"` = `+Z`, default `"rear"`), `yawHalfArc` (degrees left/right from facing, default `80`), `pitchMin` (degrees, default `-20`), `pitchMax` (degrees, default `75`). Used by AI gunners and the player gunner seat (`F`) |
| `gun_ring` / `gun_ring_1`, `gun_pivot` / `gun_pivot_1`… | Optional animated ring-mount parts matched by index to `gunner_N`: `gun_ring_N` rotates about local **Y** to traverse horizontally, and `gun_pivot_N` rotates about local **X** to elevate/depress the flexible machine gun barrel(s) toward the gunner's live aim |

Names are matched exactly (case-sensitive). Use `Object3D` (or `Group`) for empties.

## 4. Don'ts

- No `Scene`, lights, cameras, renderer or animation loop. (Lights and cameras are removed with a warning.)
- No loading external files or URLs. Make colours with materials and any textures with `CanvasTexture`.
- Keep it low-poly: under ~40,000 triangles (hard limit 200,000). Use `flatShading: true`.
- Prefer `MeshStandardMaterial`. Transparent materials are for glass and the propeller disc only.

## 5. What the validator checks

- `eye` exists and is inside the aircraft
- Length and wingspan are 3-80 m (catches centimetre or millimetre models)
- The tail is behind the pilot (catches models facing +Z)
- The origin is near the middle of the aircraft
- Missing control surfaces, cockpit or guns (warnings)
- Triangle count and external textures

## 6. Adding a model to the game

1. Put the file in `src/aircraft/models/`, e.g. `src/aircraft/models/myFighter.ts`.
2. Register it in `src/aircraft/models/index.ts`: `'my-fighter': () => createAircraftModel()`.
3. Point an aircraft spec at it: `modelId: 'my-fighter'` in `src/aircraft/specs/`.
4. Run `npm test`: the model is checked automatically.

`src/aircraft/models/placeholderFighter.ts` is a complete working example of every rule above.
