# Roadmap & Notes

## Decisions so far
- Browser game, Three.js + TypeScript (Vite).
- Arcade flight model with War Thunder-style mouse-aim ("instructor") controls.
- Era deliberately left undefined; aircraft are data-driven so any era can be added.
- Single player vs AI.
- Low-poly placeholder models for now.
- Both third-person (chase) and cockpit views.
- Desktop first; mobile-friendly controls later.

## Milestones
1. Scaffold: Vite + TS + Three.js, game loop, world, placeholder plane.
2. Mouse-aim controls: reticle, chase camera, instructor autopilot, HUD, cockpit view.
3. Flight model tuning: per-aircraft stats, stalls, energy.
4. World: terrain, clouds, water, horizon.
5. Aircraft roster.
6. Combat: guns, damage, AI enemies.
7. Game loop: menus, aircraft select, missions, scoring, sound.
8. Polish: mobile touch controls, performance, deployment.

## Done
- Guns and one enemy: twin Vickers with tracers, zone damage (engine, pilot, fuel fire, wings, tail),
  an AI Camel that chases, leads its shots and breaks when you get on its tail, HUD target box, aim-ahead
  marker, hit marker, kills, ammo, smoke and fire, enemies on the minimap.
- Second map, Flat: level farmland with an air start at 1,000 ft and 100 mph, picked on the start screen.
- War Thunder-style mouse aim: the nose (guns) sits on the circle, big turns snap round at the full roll
  rate while small corrections stay calm, and a mouse sensitivity slider and invert-Y on the pause screen.
- Aircraft model contract + validator (`docs/MODEL_CONTRACT.md`) and a Gemini prompt
  (`docs/GEMINI_MODEL_PROMPT.md`) so externally generated models plug straight in.
- First real aircraft: Sopwith Camel F.1 (replaces the placeholder as the plane you fly), with
  rotary-engine torque and two-way gyroscopic precession.
- Take-off and landing: home grass airfield (flattened terrain, canvas hangars, windsock, landing T),
  taildragger ground handling (tail-up run, torque swing, skid braking), landing flare, crash rules.

## Later / TODO
- **Model review app (do later):** build a separate app/artifact that lets Harry
  review the aircraft models Claude makes (orbit, zoom, see control surfaces
  move, compare against specs) *before* they are pushed into the game.
  It should reuse `bindAircraftModel()` to show the validator's errors/warnings,
  and toggle exterior/cockpit/hit-zone views.
