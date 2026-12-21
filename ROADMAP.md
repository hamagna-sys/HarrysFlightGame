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
- Raid / Escort & Intercept / Defend missions (replacing Base Assault): split the old symmetric
  tug-of-war into two focused asymmetric sorties — **Raid / Escort** (escort 3 Allied heavy bombers
  or fly lead bomber yourself through enemy AA and finite interceptor reserves to destroy the enemy
  base) and **Intercept / Defend** (stop an inbound raid of 4 enemy heavy bombers + 5 escorts before
  they destroy the Allied base) — with a toggleable **Sortie Lives** option (`Respawn` vs `Single
  life`) and live Allied/Enemy bomber-vs-base progress bars.
- Toughness & damage overhaul: gave heavy bombers realistic structural toughness (Gotha G.V 2.0,
  Handley Page O/400 2.4) while separating structural toughness from per-system `protection` (pilot
  armour, engine durability, self-sealing tanks, and `fireRisk` across WW2 fighters and bombers);
  fuel fires now burn down progressively over several seconds instead of killing instantly and can be
  blown out by cutting throttle and diving; and bullets entering a hollow `fuselage` box now pierce
  up to 2.2 m into nested `fuel`, `pilot`, `gunner`, and `engine` boxes (while solid engines still
  block head-on penetration).
- Base Assault bomber corridor fix: separated Allied and Enemy heavy bomber routes onto opposing
  right-hand flanking corridors (`ingress` → `attack` → `egress` → flank `returning`) with 100 m
  altitude separation so formations no longer pass head-on and shoot each other down mid-map,
  distributed close escorts across the bomber formation, and updated AI bomber gunners to prioritize
  fighters and hold fire on distant opposing heavy bombers.
- WW1 fixed-pitch propeller thrust curve: WW1 aircraft now use a smooth fixed-pitch thrust roll-off
  (`(grip^-4 + tp^-4)^(-1/4)`) instead of the constant-speed `min(grip, P·η/v)` clamp, while WW2+
  aircraft keep constant-speed props. All 18 WW1 specs were refitted with realistic static thrust
  (keeping engine powers unchanged), eliminating the flat low-speed thrust choke on inline fighters
  like the SPAD XIII and SE5a and fixing grass runway take-off on the Handley Page O/400.
- Pushers and two-seaters with rear gunners: added engine support for pusher propellers (no tail
  prop-wash), unsynchronised guns, animated gunner rings/pivots, targetable `hit_gunner` zones,
  rear-gunner HUD/damage diagram indicators, and two-seater AI defensive tactics, alongside four new
  WW1 aircraft (Airco DH.2, RAF FE.2b, Bristol F.2b Fighter, Halberstadt CL.II).
- Balance pass on every fighter, checked with AI-vs-AI duels inside each era and tier: a new per-plane
  toughness (rugged P-40E, SPAD XIII and Junkers D.I; fragile Zero and Dr.I) shown as a hangar
  bar; Spitfire firepower trimmed, Bf 109 E cannons and slats improved; D.VII hitboxes made the same size
  as the others and its handling sharpened; Dolphin, SE5a and Triplane toned down in turning fights;
  Camel and Albatros helped. AI pilots now throttle back near their dive limit instead of breaking up.
  Note: the AI only turn-fights, so in AI hands the turners (Zero, Spitfire) still beat the boom-and-zoom
  WW2 planes; a player can use the Bf 109's and P-40's speed and dive.
- Eindecker toned back down: the balance pass had made it the toughest plane in the game (1.5) with
  sharper pitch and less turn drag, and since the AI struggles to keep its nose on a slow, tight-turning
  target, it was close to unkillable in a player's hands. Back to toughness 1.1 (Sturdy) and its
  original handling; the Nieuport 17, which historically ended the "Fokker Scourge", now shoots it down
  more than twice as often in AI duels.
- Fidelity pass: engine power now changes with altitude. WW1 engines fade from the ground up, so each
  plane has a real ceiling; the WW2 fighters hold full power to a critical altitude, so they are 7-15%
  slower on the deck than before and reach their famous top speeds at 4,400-5,500 m. Every fighter
  carries a `historical` block (top speed, a timed climb, the source) and tests/historical.test.ts
  checks the spec reproduces it and that the performance estimate matches the flight model. Climb
  rates, which were 20-70% too high, now match the timed climbs. The D.VII is the BMW-engined D.VII F.
  The AI sizes up a matchup at the height the fight is at. The Gotha has no historical block: the
  model cannot reproduce its ceiling.
- Hangar stats are all real figures now: the invented Agility score is replaced by Turn (seconds for a
  full sustained circle, from the same thrust and drag the game flies, checked against a flown turn)
  and Roll (degrees per second).
- WW2 turn times fitted to history: a new near-stall drag term (`highLiftDrag`) makes a wing pulled
  close to its limit cost more, and each WW2 fighter's sustained circle now matches a real figure
  (Spitfire 18 s, Bf 109 E 20 s, P-40E 19.5 s; the Zero's 15.5 s is an estimate). Before, the Zero,
  Spitfire and 109 turned 15-25% too fast. The P-40 still loses in AI hands: its figures are right,
  the AI just cannot fly it the way it was flown.
- AI breakaway: a fighter that is out-turned no longer turns to face an enemy already behind it (a
  race the turner wins). If it can outrun or out-dive the enemy it runs straight and slightly
  downhill at full power until it has room to turn round, then comes back head-on. This is what the
  P-40 was missing: it had been shot down in half its duels and won 6-8%; it is now shot down in
  13-25% and inside the balance target against the Zero and the Bf 109. The 109 gains at height too.
  The balance tool flies every pool from a low and a high start.
- Wing hit boxes: a biplane's or triplane's wings were one solid box covering both wings and the gap
  between them, two to three times as tall as a monoplane's wing box, so biplanes soaked up wing
  hits (93% of hits on the D.VII against the Junkers D.I). Each wing is now its own thin box and
  shots through the gap miss. Biplanes are shot down about half as often as before; the Junkers D.I
  (toughness 1.3) and Fokker D.VIII (1.1) were re-tuned, and every pair is inside the balance target.
- Balance tool (`npm run balance`, see balance/README.md): AI-vs-AI duels inside every era and tier,
  compared with a saved baseline and per-pair targets, so a change to a plane or to the AI shows its
  effect on every matchup.
- AI tactics beyond turn fighting: each AI pilot sizes up its plane against the target's (turn, speed,
  climb, dive limit). A plane that turns worse fights with energy: it climbs into the first merge and won't
  pull itself slow chasing a turner. Someone on its tail gets a defence to suit: a spiral dive from a plane
  it out-dives (P-40, Bf 109, D.VIII), a climb away from one it far out-climbs if it has a head start,
  otherwise a hard break. Energy fighters with the power for it (the WW2 ones) fight in the vertical,
  pulling up through their turns instead of turning flat. In AI duels the Bf 109 now wins 46% of its
  decided fights against the Spitfire (from 17%) and 42% against the Zero (from 16%); the P-40 still loses
  most fights but escapes more of them.
  Extending away after a pass to come back for another was tried and lost more fights, because the
  speed gaps are too small to get out of gun range before the turner comes round.
- First WW2 fighter batch: A6M2 Zero (1940), Spitfire Mk Ia (1939), Bf 109 E (1939), and P-40E Warhawk (1941),
  with automatic retractable landing gear, framed canopies, enclosed cockpits, WEP/overspeed/compression
  tuning, enemy liveries, era-aware start-screen matchup badges and stat scaling, cruise-speed air starts,
  and WW2 Base Assault fighter squadrons.
- Crash damage with physics & visible battle damage: bullet hits leave holes/scorch patches on the
  airframe, damaged engines streak oil, heavily damaged wings/tails shed control surfaces and wing
  chunks as tumbling debris, and crashes physically break the aircraft apart (snapped wings, detached
  tail, shattered prop blades, rolling wheels, and a sliding/cartwheeling burning fuselage wreck).
- The Fokker D.VII joins the game (flyable and as an enemy): Gemini's draft from the Model Lab with the
  crosses fixed, a shorter tail skid, and flight figures from the real plane. Easy to fly and gentle in the
  stall: it can hang on its propeller where the others drop a wing. Yellow and dark blue as an enemy.
- Model Lab (`lab.html`): paste a Gemini answer, see and check the model, get a flight model worked out
  from the real figures (test-flown to match top speed and climb), and fly it. New Gemini prompt that
  covers every era (biplanes, open cockpits) and gives the Lab a code block plus a data block.
- Two more planes, the SPAD XIII and the Fokker Dr.I triplane, each with its own model, flight
  figures from the real aircraft, and enemy colours. Pick your plane and your enemy on the start screen
  (the default enemy is now a SPAD).
- Camel quirks: quicker turns to the right than the left, and a snap spin in slow, hard right turns
  (SPIN warning on the HUD; cutting the throttle helps it unwind). The AI pilots get them too.
- Camel model checked against a side-view drawing: wings and cockpit moved forward over the cowling
  (the real Camel's compact nose), bigger round fin and D-shaped rudder, bigger wheels, and a proper
  linen underside with roundels under both wings.
- Damage that changes performance, shown on a HUD damage diagram: holed wings pull the plane over,
  roll slower and stall early; tail hits weaken (or jam) the elevator; a shot-up engine misfires;
  fuselage hits add drag; a wounded pilot aims slow and shaky; fuel tanks leak and catch fire;
  engine hits can jam a gun.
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
- **New Mode: Frontline (ticket battle):** War Thunder–style two-sided ticket battle where both sides
  start with a ticket pool, opposing rear bases, and a contested middle frontline packed with
  artillery batteries, supply depots/convoys, observation balloons, and AA pits. Fighters &
  two-seaters swing tickets via frontline ground/balloon targets and air kills while heavy bombers
  hammer the rear bases; first side to bleed enemy tickets to zero wins.
- **Aircraft variants, engines & equipment:** selectable historical sub-variants, engine fits, and field
  equipment per aircraft on the hangar/start screen — e.g. SPAD XIII (220 hp Hispano-Suiza 8Ba vs 235 hp
  8Be / late high-compression), Fokker D.VII (160–180 hp Mercedes D.IIIa vs 185 hp BMW IIIa D.VII F),
  SE5a (200 hp geared Hispano-Suiza vs direct-drive Wolseley Viper), Sopwith Camel (Clerget vs Bentley BR1),
  plus selectable propeller pitches (climb vs speed), armament/twin-gun kits, bomb racks, and armour/radiator
  field modifications.
- **Plane paints & procedural textures (combine both methods):** offer multiple selectable historical paint
  schemes per plane on the start screen (saved per plane, with enemies automatically picking a distinct scheme)
  **combined with** procedural `CanvasTexture` finishes (German lozenge camouflage, ribbed doped linen,
  varnished wood grain, streaky Fokker brush paint, weathered metal).
- **Feature: seaplanes and flying boats** (for the Hansa-Brandenburg W.12 / W.29, Macchi M.5, Felixstowe F.2A):
  floats or a hull instead of wheels. Needs water physics (buoyancy, drag that drops as the plane gets "on the step"),
  water take-off and landing, splash effects, and a start point on the water on maps with sea.
- **Feature: bombers** (Gotha G.V and Handley Page O/400 already in-game; remaining: Zeppelin-Staaken R.VI,
  Caproni Ca.3, Ilya Muromets): multi-engine, gunners, bombs and bomb sight are implemented; remaining giant
  3- and 4-engine bombers can be added using the same contract.

## WW1 planes to add
Variety of planes is a big theme of the game. The plan: Gemini drafts each plane in the Model Lab, Harry sends the
Lab download, and Claude tidies it up and adds it as a built-in plane (flyable and as an enemy).
Already in the game: Sopwith Camel, SPAD XIII, Fokker Dr.I, Fokker D.VII, Royal Aircraft Factory SE5a, Albatros D.V, Nieuport 17, Fokker E.III Eindecker, Sopwith Triplane, Fokker D.VIII, Junkers D.I, Sopwith Dolphin, Airco DH.2, Royal Aircraft Factory FE.2b, Bristol F.2b Fighter, Halberstadt CL.II, Gotha G.V, Handley Page O/400.
The Model Lab's "Planes to build" list shows this list with each plane's status: keep `src/lab/planeList.ts` in step
with it (and set `builtIn` there when a plane joins the game).

### Single-seat fighters (fit the game as it is)
Most unusual-looking, good tests for Gemini: Junkers D.I and Sopwith Dolphin.
- **Britain:** Sopwith Pup (1916, gentle, one gun) · Sopwith Triplane (1917) · Sopwith Snipe (1918, the Camel's
  successor) · Sopwith Dolphin (1918, wings staggered backwards, the pilot's head pokes through the top wing) ·
  Airco DH.5 (1917, backward-staggered wings) · Bristol M.1C (1917, monoplane) · Martinsyde F.4 Buzzard (1918, very fast)
  · Sopwith Salamander (1918, armoured ground-attack Snipe)
- **Germany:** Albatros D.III (1917) · Fokker E.III Eindecker (1915, first synchronised gun) · Pfalz D.III (1917) ·
  Pfalz D.XII (1918) · Fokker D.VIII (1918, parasol monoplane) · Siemens-Schuckert D.III (1918, huge four-blade
  prop, superb climb) · Roland D.VI (1918, clinker-built like a boat) · Junkers D.I (1918, first all-metal fighter,
  corrugated skin) · Halberstadt D.II (1916)
- **France:** Nieuport 11 "Bébé" (1916) · Nieuport 28 (1918, flown by the first American squadrons) · SPAD VII (1916)
  · Morane-Saulnier N (1915, deflector plates on the propeller) · Morane-Saulnier AI (1917, parasol) · Hanriot HD.1
  (1917, Belgian and Italian favourite)
- **Italy:** Ansaldo A.1 Balilla (1918) · Ansaldo SVA (1918, fast long-range, flew over Vienna)
- **Austria-Hungary:** Phönix D.I (1917) · Aviatik D.I "Berg" (1917) · Hansa-Brandenburg D.I "Star-strutter" (1916,
  struts in a star shape)
- **Russia:** Sikorsky S-16 (1916)

### Pushers & Two-seaters (features implemented — ready to add)
- **Pushers** (both built-in!): Airco DH.2 (1916, built-in), FE.2b (1916, two-seat, built-in).
- **Two-seaters with a rear gunner** (Bristol F.2b and Halberstadt CL.II built-in; remaining ready to add):
  Sopwith 1½ Strutter, Hannover CL.III (biplane tail), LFG Roland C.II "Walfisch", RE.8, Salmson 2A2, Breguet 14, Junkers J.I (armoured).

### Need new features first (see the feature items under Later / TODO)
- **Seaplanes and flying boats** (need water take-off and landing): Hansa-Brandenburg W.12 / W.29, Macchi M.5 (flying-boat fighter),
  Felixstowe F.2A.
- **Bombers** (Gotha G.V and Handley Page O/400 built-in; remaining multi-engine giants): Zeppelin-Staaken R.VI,
  Caproni Ca.3, Sikorsky Ilya Muromets.

## WW2 & Interwar planes
Already in the game (first WW2 batch):
- **A6M2 Zero** (Japan, 1940) — Tier II Turn Fighter
- **Spitfire Mk Ia** (Britain, 1939) — Tier II All-Rounder
- **Bf 109 E** (Germany, 1939) — Tier II Energy Fighter
- **P-40E Warhawk** (USA, 1941) — Tier II Boom & Zoom

Good next batches: Interwar biplanes/monoplanes (Hawker Fury, Gloster Gladiator, Polikarpov I-16, P-26),
early WW2 (Hurricane Mk I, F4F Wildcat, Yak-1), and mid/late WW2 (P-51D, Fw 190 A, F4U Corsair, Yak-3).
