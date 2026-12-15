# Harry's Flight Game

An arcade flight game for the browser with War Thunder-style mouse-aim controls.
Built with Three.js + TypeScript (Vite).

## Run it

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173) and click **Click to fly**.

Other commands: `npm test` (flight model tests), `npm run build` (production build into `dist/`).
Add `?autoplay` to the URL to run the sim without capturing the mouse (handy for testing).

## Maps

Pick a map on the start screen (remembered between visits, or force one with `?map=island` / `?map=flat` / `?map=somme-1916`):

- **Island**: hills, sea and a grass strip. You start on the runway.
- **Flat**: open, level farmland. You start in the air at 1,000 ft, doing 100 mph. The place to practise
  fighting.
- **Somme (Spring 1916)**: rolling Picardy chalk downs, the winding Somme river, zig-zag trench lines and
  No Man's Land, observation balloons, Picardy woods, Albert Basilica, opposing RFC and German airfields,
  and an enemy patrol.

Maps live in `src/world/maps.ts`.

## Planes

Pick your plane, and on the Flat map the enemy's, on the start screen (remembered between visits, or
force them with `?plane=` / `?enemy=` and `sopwith-camel`, `spad-xiii`, `fokker-dr1`, `fokker-dvii`, `se5a`, `albatros-dv` or `nieuport-17`):

| Plane | Top speed | Best climb | Stalls at | What it's like |
| --- | --- | --- | --- | --- |
| **Sopwith Camel** (UK) | 185 km/h | ~7 m/s | 76 km/h | Twitchy rotary: whips round to the right, slower to the left, snap-spins if you're careless. |
| **SPAD XIII** (France) | 217 km/h | ~9 m/s | 89 km/h | Fast, tough and heavy. Dive, shoot, climb away; it turns wider and lands fast. Mild torque. |
| **Fokker Dr.I** (Germany) | 179 km/h | ~7.5 m/s | 75 km/h | The triplane: the slowest, but the best turner overall (only the Camel's right-hand turn is quicker), a gentle stall and a strong climb. |
| **Fokker D.VII** (Germany) | 194 km/h | ~7 m/s | 85 km/h | The easy one: steady, turns well both ways, and the gentlest stall of all. It can hang on its propeller with the nose high where the others drop a wing. |
| **Royal Aircraft Factory SE5a** (UK) | ~218 km/h | ~7.5 m/s | ~80 km/h | Fast, rock-steady all-rounder and strong diver, with a nose Vickers plus an over-wing Lewis gun. |
| **Albatros D.V** (Germany) | ~187 km/h | ~6 m/s | ~85 km/h | Sleek plywood fuselage and V-struts; steady aim and good speed, but watch your speed in a steep dive. |
| **Nieuport 17** (France) | ~175 km/h | ~7 m/s | ~76 km/h | Featherweight 1916 sesquiplane with a rotary engine: nimble and quick to climb, tamer than the Camel. |
| **Fokker E.III Eindecker** (Germany) | ~140 km/h | ~3.5 m/s | ~68 km/h | Historic 1915 monoplane with one synchronised gun: slow and gentle, fragile in a dive. |
| **Sopwith Triplane** (UK) | ~187 km/h | ~7.5 m/s | ~74 km/h | British triplane with one Vickers: faster than the Dr.I, climbs hard, light and sweet to turn. |
| **Fokker D.VIII** (Germany) | ~202 km/h | ~8 m/s | ~84 km/h | "Flying Razor" parasol monoplane: clean, fast, climbs hard and rolls crisply. |
| **Junkers D.I** (Germany) | ~222 km/h | ~8 m/s | ~90 km/h | All-metal low-wing monoplane with corrugated skin: fastest WW1 fighter and toughest diver. |
| **Sopwith Dolphin** (UK) | ~209 km/h | ~8 m/s | ~78 km/h | Backward-staggered two-bay biplane with open top-wing cockpit: fast, nimble and climbs well. |
| **Gotha G.V** (Germany) | ~140 km/h | ~2.2 m/s | ~72 km/h | Twin-engine pusher heavy bomber with huge swept biplane wings: slow and deliberate, famous for raiding London. |
| **Handley Page O/400** (UK) | ~157 km/h | ~2.0 m/s | ~68 km/h | Massive twin-engine night bomber with a 30.5 m wingspan and biplane tail: heavy, slow-rolling and rock-steady. |

You start in the Camel against a SPAD. Enemies always wear their own colours: a dark blue-grey SPAD,
a red Camel with black-and-white markings, a red Fokker triplane, a yellow-and-dark-blue D.VII,
a slate-blue SE5a, a Prussian-blue-and-charcoal Albatros D.V, and a crimson Nieuport 17.

## Model Lab: make your own planes with Gemini

The **Model Lab** (`lab.html`, linked from the start screen) turns a plane drawn by Gemini into one you can fly:

1. Type the plane's name, or pick one from **Planes to build** (top right): the WW1 planes we plan to add,
   each marked as in the game, made in your Lab, still to build, or waiting for a new game feature.
   Then press **Copy the prompt for Gemini** and paste it into Gemini.
2. Paste Gemini's whole answer into the Lab and press **Build it**. Pasting a new plane's code replaces what was
   in the box and clears the stage; a data block pasted on its own is added under the code.
3. Look it over: spin it around, check the cockpit view, make the controls move, show the damage zones.
   The checklist compares it with the real plane and with the model rules (`docs/MODEL_CONTRACT.md`).
   If something's wrong, **Copy a fix request for Gemini** writes the message for you.
4. The Lab turns Gemini's data (weight, power, top speed, climb...) into a flight model, test-flies it to
   match the real top speed and climb, and measures the wheels from the model.
5. **Fly it**. Saved planes show in the plane picker with a star, on this computer only. To add one to the
   game for everyone, press **Download for Claude** and give Claude the file.

The prompt lives in `docs/GEMINI_MODEL_PROMPT.md`; the Lab's code is in `src/lab/`.

## Fighting

On the Flat map an enemy fighter (a SPAD unless you pick another) comes at you head-on. Fire your twin
guns with the left mouse button (or Space). The HUD shows:

- a red box around the enemy with its distance, or an arrow at the screen edge pointing to it;
- a red diamond where to put your circle to hit it (aiming ahead for its speed and bullet drop);
- a white cross on your circle when your rounds hit;
- your ammunition (1,000 rounds), kills and any damage you've taken.

Hits land on damage zones, and damage builds up gradually (the diagram in the bottom-right panel shows each
part green, yellow, orange or red):

- **Wings:** less lift on that side, so the plane pulls towards the damaged wing and holds a little bank;
  slower roll, earlier stall, more drag. Shot through, the wing folds.
- **Tail:** weaker elevator and rudder; the elevator can jam.
- **Engine:** less power, then misfires and smoke; at zero it stops and you glide. Engine hits can jam a gun.
- **Fuselage:** more drag, so a lower top speed.
- **Fuel tank:** leaks, and the more holes the likelier it catches fire.
- **Pilot:** wounded first (the plane reacts late and wobbles around your circle), killed only at zero.

Wings, tail, fuselage, a fire or a dead pilot bring the aircraft down. When an enemy goes down
a new one turns up a few seconds later. If you're shot down, press R to start again.

## Camel quirks

The Camel flies like the real one, rotary engine and all:

- **Quick right, slow left.** It whips round to the right (a 180° turn takes about 20% less time than
  to the left), and the nose drops in right turns and climbs in left ones.
- **The snap.** Turn hard right while slow (around 60 mph, say just after take-off) and the wing lets
  go: it flicks over into a spin and the nose drops. The HUD shows **SPIN**; cut the throttle and it
  unwinds sooner. High up you'll lose a few hundred feet; just after take-off it can be fatal, so climb
  out straight or turn left until you have some speed.

## Taking off and landing

On the Island map you start parked on a grass strip, engine idling, tail on the ground.

1. **Throttle up** with Shift. The rotary's torque swings the nose left; the instructor holds it with rudder.
2. **Keep the aim on the horizon**: the tail comes up as speed builds.
3. **Raise the aim** above the horizon once you're fast enough and it lifts off: ~55 mph in the Camel
   or the Dr.I, ~62 mph in the heavier SPAD, ~67 mph in the D.VII.

To land, approach slowly with a little power (or a steeper glide at idle), aiming just short of the
strip. The instructor flares in the last few metres. Touch down too hard (sink faster than the gear's
limit), on a slope, in the water or with a wingtip, and it's a crash. Throttle back after touchdown
and the tail skid brakes you to a stop.

## Controls

| Input | Action |
| --- | --- |
| Mouse | Aim: the instructor points the nose (and guns) at the circle. To fly level, hold the circle a touch above the horizon |
| Left mouse / Space | Fire guns |
| Shift / Ctrl | Throttle up / down. At 100%, release and press Shift again for WEP (emergency power). While flying, the browser asks before leaving the page, because Ctrl+W would close the tab |
| B | Airbrakes on / off |
| A / D, Q / E | Manual roll / rudder override |
| W / S (or ↑ / ↓) | Manual pitch override: W nose down, S nose up |
| C or right mouse (hold) | Free look |
| Mouse wheel | Chase camera distance |
| V | Toggle chase / cockpit view |
| M | Minimap zoom (close / medium / whole island) |
| U | Switch units: mph and feet (default) or km/h and metres. Remembered between visits |
| R / Enter | Back to the runway |
| Esc | Pause |

Mouse sensitivity and invert-Y are on the pause screen and are remembered between visits.

Key bindings live in `src/core/bindings.ts`.

## How it works

- `src/flight/FlightModel.ts`: arcade physics. Real lift, drag and thrust move the plane; rotation is
  commanded rates plus weathervane stability. Includes stalls, a g limit, high-speed control stiffening
  and overspeed: past the plane's never-exceed speed (Vne, indicated airspeed) the airframe takes stress
  and the wings fail if you stay there. The HUD speed is indicated airspeed (IAS).
- `src/flight/Instructor.ts`: the virtual pilot. It turns the mouse-aim direction into stick inputs: wings level
  for small corrections, bank and pull at the full roll rate for big ones, and refuses to stall. Like War
  Thunder it puts the nose on the circle; near the ground (below ~90 m) it blends back to aiming the flight
  path so take-offs and landings stay gentle.
- `src/camera/CameraRig.ts`: owns the mouse-aim direction; chase and cockpit cameras.
- `src/combat/`: guns and rounds (`Guns.ts`, `Bullets.ts`), damage zones (`HitBoxes.ts`, `Damage.ts`), the enemy's
  brain (`EnemyPilot.ts`, which flies through the same instructor you do), smoke and fire (`Effects.ts`) and
  `Battle.ts`, which runs the fight.
- `src/aircraft/specs/`: one data file per aircraft. Copy one to add a new plane, then list it in
  `index.ts` (which also sets the default player and enemy). Flyable: `sopwithCamel.ts`, `spadXIII.ts`,
  `fokkerDr1.ts`, `fokkerDVII.ts`; `prototypeFighter.ts` is a test aircraft with WEP and airbrakes. Enemy colours are in
  `src/aircraft/livery.ts`.
- `src/aircraft/model/`: the **model contract** (named parts every 3D model must have), the validator, and the
  animator that moves propellers and control surfaces. See `docs/MODEL_CONTRACT.md`.
- `src/aircraft/models/`: the 3D models: `sopwithCamel.ts`, `spadXIII.ts`, `fokkerDr1.ts`,
  `fokkerDVII.ts`, and `placeholderFighter.ts`, the simplest reference example of the contract. `parts.ts` and `biplaneParts.ts`
  have shared building blocks (lofted fuselages, wings, camouflage, roundels and crosses, cockpits).
  To have Gemini make one, use `docs/GEMINI_MODEL_PROMPT.md`.
- `src/world/`: terrain, sky, clouds, water.
- `src/ui/HUD.ts`: HUD overlay.

Axis convention everywhere: nose = -Z, up = +Y, right wing = +X.

See `ROADMAP.md` for what's next.
