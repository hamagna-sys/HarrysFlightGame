import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, camoStrips, flap, paintStrips, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Sopwith TF.2 Salamander (1918), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.51 m (±4.755 m, two-bay equal-span wings), length 5.94 m.
 * Armoured trench-attack evolution of the Sopwith Snipe:
 *   - Noticeably deeper slab-sided riveted steel-grey armoured forward fuselage box from nose
 *     through cockpit, with proud bolted side plates and angled armoured headrest/backplate
 *   - Chunky 230 hp Bentley BR2 9-cylinder rotary engine spinning inside a black cowling
 *   - Distinctive late-war Sopwith multi-colour disruption trench camouflage (olive PC10 +
 *     ochre/tan + dark slate-green patches over clear-doped linen undersides)
 *   - Two-bay equal-span biplane wings with rigging wires and all-four ailerons
 *   - Signature Sopwith horn-balanced rudder with RAF tricolour fin flash & roundels
 *   - Visible under-belly Cooper bomb rack carrying 4 × 11 kg Cooper bombs
 */

const CAMO_OLIVE = 0x525436; // PC10 olive-brown trench camo base
const CAMO_OCHRE = 0x9b8048; // ochre / tan disruption patches
const CAMO_SLATE = 0x3b483d; // dark slate-green disruption patches
const LINEN = 0xd7cba6; // clear-doped linen underside
const ARMOUR = 0x5d6469; // riveted steel-grey armoured forward box
const COWL_BLACK = 0x1d1f22; // rotary cowling
const WOOD = 0x7a542f;
const STEEL = 0x2a2c2e;
const RAF_BLUE = 0x1b3a7a;
const RAF_RED = 0xa82424;
const WHITE = 0xf1efe8;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.45;
/** Pilot eye position: tucked cleanly inside the armoured cockpit tub behind the upper wing. */
const EYE = new Vector3(0, 0.88, 0.36);

const UPPER_Y = 0.96;
const LOWER_Y = -0.48;
const WING_T = 0.068;
const DIHEDRAL = (3.5 * Math.PI) / 180;
const CENTRE_HALF = 0.50;
/** 0.50 + 4.263 * cos(3.5°) ≈ 4.755 m -> 9.51 m span. */
const OUTER_SPAN = 4.263;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.02;

export function createSopwithSalamander(): Group {
  const root = new Group();
  root.name = 'sopwith-salamander';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const olive = mat(CAMO_OLIVE);
  const ochre = mat(CAMO_OCHRE);
  const slate = mat(CAMO_SLATE);
  const linen = mat(LINEN, { emissive: 0x383428 });
  const armour = mat(ARMOUR, { metalness: 0.55, roughness: 0.45 });
  const cowlPaint = mat(COWL_BLACK, { metalness: 0.35, roughness: 0.45 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.48, roughness: 0.46 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Fuselage: deep slab-sided armoured steel box forward, trench-camo fabric aft ---
  const fuselage: LoftStation[] = [
    armourStation(-1.20, 0.45, -0.52, 0.50),
    armourStation(-0.35, 0.47, -0.56, 0.54),
    armourStation(0.85, 0.46, -0.55, 0.54),
    station(1.95, 0.34, -0.38, 0.44),
    station(HINGE_Z, 0.04, -0.04, 0.24),
  ];
  const rearCamo = (segment: number, edge: number) => {
    const idx = (segment * 3 + (edge >> 1)) % 3;
    return idx === 0 ? CAMO_OLIVE : idx === 1 ? CAMO_OCHRE : CAMO_SLATE;
  };
  const fuselageGeo = loft(fuselage, (segment, edge) => {
    // Forward two segments (z = -1.20 .. +0.85) are the solid bolted steel-grey armour box.
    if (segment <= 1) return ARMOUR;
    if (undersideEdge(edge)) return LINEN;
    return rearCamo(segment, edge);
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // External bolted armour side plates & rivet seam strips on the forward box (signature Salamander look!).
  for (const s of [-1, 1]) {
    add(exterior, new Mesh(new BoxGeometry(0.025, 0.88, 1.92), armour), s * 0.458, -0.02, -0.16);
    // Horizontal & vertical steel bolt/seam strips framing the armour box plates.
    add(exterior, new Mesh(new BoxGeometry(0.032, 0.035, 1.94), steel), s * 0.466, 0.40, -0.16);
    add(exterior, new Mesh(new BoxGeometry(0.032, 0.035, 1.94), steel), s * 0.466, -0.44, -0.16);
    for (const rz of [-1.04, -0.34, 0.34, 0.78]) {
      add(exterior, new Mesh(new BoxGeometry(0.034, 0.88, 0.032), steel), s * 0.466, -0.02, rz);
    }
  }
  // Heavy armoured belly keel plate protecting the fuel tank & pilot from ground fire.
  add(exterior, new Mesh(new BoxGeometry(0.76, 0.04, 1.98), armour), 0, -0.56, -0.16);

  // --- Cockpit opening, leather coaming, armoured steel headrest backplate & windscreen ---
  const cockpitZ = EYE.z + 0.12;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.31, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.31, 0.36, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, cockpitZ);

  // Angled steel armoured headrest plate right behind the pilot, fairing into a short turtledeck.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.18 + 0.12 * Math.min(h / 0.17, 1);
    const y0 = fuselageTop(z) - 0.012;
    return {
      z,
      points: [
        [w, y0], [0.85 * w, y0 + 0.72 * h], [0.42 * w, y0 + h],
        [-0.42 * w, y0 + h], [-0.85 * w, y0 + 0.72 * h], [-w, y0],
      ],
    };
  };
  exterior.add(
    new Mesh(
      loft([deck(0.78, 0), deck(0.86, 0.17), deck(1.22, 0.14), deck(1.95, 0)], (seg) => (seg === 0 ? ARMOUR : CAMO_OLIVE)),
      mat(0xffffff, { vertexColors: true }),
    ),
  );

  // Small heavy-framed trench-fighter windscreen seated on the forward armoured decking.
  const screen = new Mesh(
    new BoxGeometry(0.34, 0.13, 0.014),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.35;
  add(exterior, screen, 0, top + 0.075, EYE.z - 0.28);

  // --- Twin synchronised .303 Vickers machine guns (with high-capacity ammo boxes) ---
  for (const [i, x] of [[1, -0.13], [2, 0.13]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.042, 0.042, 1.00, 7).rotateX(Math.PI / 2), steel), x, 0.58, -0.74);
    add(exterior, new Mesh(new BoxGeometry(0.11, 0.13, 0.32), steel), x, 0.60, -0.14);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.58, -1.26);
    exterior.add(muzzle);
  }
  // Armoured steel blast shield around the Vickers breeches.
  add(exterior, new Mesh(new BoxGeometry(0.42, 0.06, 0.76), armour), 0, 0.55, -0.52);

  // --- Chunky Bentley BR2 rotary cowling & spinning 9-cylinder engine ---
  const cowl = new CylinderGeometry(0.53, 0.52, 0.56, 16, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowl, mat(COWL_BLACK, { metalness: 0.35, roughness: 0.45, side: DoubleSide })), 0, NOSE_Y, -1.44);
  const cowlLip = new Mesh(new RingGeometry(0.33, 0.53, 16), cowlPaint);
  cowlLip.rotation.y = Math.PI;
  add(exterior, cowlLip, 0, NOSE_Y, -1.72);
  const backplate = new Mesh(new CircleGeometry(0.50, 16), mat(0x181818));
  backplate.rotation.y = Math.PI;
  add(exterior, backplate, 0, NOSE_Y, -1.17);

  // Spinning 9-cylinder Bentley BR2 rotary engine + 2-blade wooden propeller (hub front at z = -1.87).
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.80);
  propeller.userData.spin = 1;
  const engine = new Group();
  engine.position.z = 0.32;
  engine.add(new Mesh(new CylinderGeometry(0.14, 0.14, 0.18, 9).rotateX(Math.PI / 2), steel));
  for (let i = 0; i < 9; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 9;
    add(arm, new Mesh(new CylinderGeometry(0.062, 0.062, 0.30, 6), steel), 0, 0.29, 0);
    engine.add(arm);
  }
  propeller.add(engine);
  add(propeller, new Mesh(new CylinderGeometry(0.09, 0.10, 0.14, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.18, 1.16, 0.048), wood);
    blade.position.y = sign * 0.68;
    blade.rotation.y = 0.28 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.26, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // Rotary burnt castor oil exhaust outlet under the cowling.
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.50, -1.32);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  // --- Under-belly Cooper bomb rack with 4 × 11 kg Cooper bombs ---
  const bombRack = new Group();
  bombRack.position.set(0, -0.60, 0.18);
  // Steel cross-bars and vertical hangers bolted beneath the armoured floor.
  add(bombRack, new Mesh(new BoxGeometry(0.72, 0.025, 0.04), steel), 0, 0.02, -0.14);
  add(bombRack, new Mesh(new BoxGeometry(0.72, 0.025, 0.04), steel), 0, 0.02, 0.14);
  for (const bx of [-0.27, -0.09, 0.09, 0.27]) {
    const bomb = new Group();
    bomb.position.set(bx, -0.055, 0);
    // Streamlined Cooper bomb body (cylindrical core + nose cone + tail fin box).
    add(bomb, new Mesh(new CylinderGeometry(0.036, 0.042, 0.34, 8).rotateX(Math.PI / 2), steel), 0, 0, -0.02);
    add(bomb, new Mesh(new CylinderGeometry(0.012, 0.036, 0.12, 8).rotateX(Math.PI / 2), mat(0x4b4a34, { metalness: 0.35 })), 0, 0, -0.24);
    add(bomb, new Mesh(new CylinderGeometry(0.042, 0.016, 0.14, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.22);
    // Cruciform tail fins.
    add(bomb, new Mesh(new BoxGeometry(0.10, 0.008, 0.10), steel), 0, 0, 0.25);
    add(bomb, new Mesh(new BoxGeometry(0.008, 0.10, 0.10), steel), 0, 0, 0.25);
    bombRack.add(bomb);
  }
  exterior.add(bombRack);

  // --- Upper wing: two-bay equal-span (9.51 m) with Sopwith multi-colour disruption trench camo ---
  const upperCentre = new Group();
  upperCentre.position.y = UPPER_Y;
  const centreOutline: [number, number][] = [
    [-CENTRE_HALF, 0.78], [CENTRE_HALF, 0.78], [CENTRE_HALF, -0.68],
    [0.32, -0.68], [0.22, -0.34], [-0.22, -0.34], [-0.32, -0.68], [-CENTRE_HALF, -0.68],
  ];
  wingPanel(upperCentre, centreOutline, WING_T, olive, linen);
  paintStrips(upperCentre, camoStrips(-CENTRE_HALF + 0.02, CENTRE_HALF - 0.02, 0.74, -0.32, 0.42, 0.95, 0.25), WING_T, ochre);
  exterior.add(upperCentre);

  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * CENTRE_HALF, UPPER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = OUTER_SPAN;
    const outline: [number, number][] = [
      [0, 0.78], [s * (L - 0.22), 0.78], [s * L, 0.56], [s * L, -0.30],
      [s * (L - 1.95), -0.30], [s * (L - 1.95), -0.68], [0, -0.68],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, olive, linen);
    // Bold non-overlapping 3-tone Sopwith disruption trench camo (olive + ochre + dark slate-green).
    const inMin = Math.min(0, s * (L - 1.96));
    const inMax = Math.max(0, s * (L - 1.96));
    const outMin = Math.min(s * (L - 1.96), s * (L - 0.18));
    const outMax = Math.max(s * (L - 1.96), s * (L - 0.18));
    const slant = s * 0.40;
    paintStrips(panel, camoStrips(inMin, inMax, 0.74, -0.64, 0.80, 2.45, slant, 0.10), WING_T, ochre);
    paintStrips(panel, camoStrips(outMin, outMax, 0.74, -0.28, 0.80, 2.45, slant * 0.74, 0.10), WING_T, ochre);
    paintStrips(panel, camoStrips(inMin, inMax, 0.74, -0.64, 0.78, 2.45, slant, 1.15), WING_T, slate);
    paintStrips(panel, camoStrips(outMin, outMax, 0.74, -0.28, 0.78, 2.45, slant * 0.74, 1.15), WING_T, slate);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 1.88, 0.38, s * (L - 0.98), 0, 0.30, olive, linen));
    const r = rafRoundel(0.48);
    r.rotation.x = -Math.PI / 2;
    add(panel, r, s * (L - 1.02), WING_T / 2 + 0.005, -0.10);
    exterior.add(panel);
  }

  // --- Lower wing: equal-span two-bay (9.51 m), staggered aft, trench camo top / linen underside ---
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * CENTRE_HALF, LOWER_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = OUTER_SPAN;
    const outline: [number, number][] = [
      [0, 0.38], [s * (L - 0.22), 0.38], [s * L, 0.16], [s * L, -0.70],
      [s * (L - 1.95), -0.70], [s * (L - 1.95), -1.08], [0, -1.08],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, olive, linen);
    const inMin = Math.min(0, s * (L - 1.96));
    const inMax = Math.max(0, s * (L - 1.96));
    const outMin = Math.min(s * (L - 1.96), s * (L - 0.18));
    const outMax = Math.max(s * (L - 1.96), s * (L - 0.18));
    const slant = -s * 0.38;
    paintStrips(panel, camoStrips(inMin, inMax, 0.34, -1.04, 0.78, 2.40, slant, 0.55), WING_T, ochre);
    paintStrips(panel, camoStrips(outMin, outMax, 0.34, -0.68, 0.78, 2.40, slant * 0.74, 0.55), WING_T, ochre);
    paintStrips(panel, camoStrips(inMin, inMax, 0.34, -1.04, 0.76, 2.40, slant, 1.58), WING_T, slate);
    paintStrips(panel, camoStrips(outMin, outMax, 0.34, -0.68, 0.76, 2.40, slant * 0.74, 1.58), WING_T, slate);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, 1.88, 0.38, s * (L - 0.98), 0, 0.70, olive, linen));
    const u = rafRoundel(0.46);
    u.rotation.x = Math.PI / 2;
    add(panel, u, s * (L - 1.02), UNDER_Y, 0.28);
    exterior.add(panel);
  }

  // --- Two-bay struts (inner & outer bays) + cabane struts + full cross-bracing wires ---
  const wingY = (baseY: number, x: number) => baseY + Math.max(0, Math.abs(x) - CENTRE_HALF) * Math.tan(DIHEDRAL);
  for (const s of [-1, 1]) {
    // Cabane struts anchored solidly to the upper edges of the armoured fuselage box.
    exterior.add(bar(new Vector3(s * 0.44, 0.52, -0.76), new Vector3(s * 0.48, UPPER_Y - WING_T / 2, -0.54), 0.025, steel));
    exterior.add(bar(new Vector3(s * 0.44, 0.52, 0.08), new Vector3(s * 0.48, UPPER_Y - WING_T / 2, 0.32), 0.025, steel));
    // Two-bay interplane struts at x = ±1.95 m (inner) and x = ±3.65 m (outer).
    for (const bx of [1.95, 3.65]) {
      const sx = s * bx;
      const ly = wingY(LOWER_Y, sx) + WING_T / 2;
      const uy = wingY(UPPER_Y, sx) - WING_T / 2;
      exterior.add(bar(new Vector3(sx, ly, -0.14), new Vector3(sx, uy, -0.52), 0.030, wood));
      exterior.add(bar(new Vector3(sx, ly, 0.68), new Vector3(sx, uy, 0.30), 0.030, wood));
    }
    // Cross-bracing flying & landing wires in both inner and outer bays.
    for (const [x0, x1] of [[0.50, 1.95], [1.95, 3.65]]) {
      const ly0 = wingY(LOWER_Y, s * x0) + WING_T / 2;
      const uy0 = wingY(UPPER_Y, s * x0) - WING_T / 2;
      const ly1 = wingY(LOWER_Y, s * x1) + WING_T / 2;
      const uy1 = wingY(UPPER_Y, s * x1) - WING_T / 2;
      for (const [zl, zu] of [[-0.14, -0.52], [0.68, 0.30]]) {
        exterior.add(bar(new Vector3(s * x0, ly0, zl), new Vector3(s * x1, uy1, zu), 0.007, wire, 3));
        exterior.add(bar(new Vector3(s * x0, uy0, zu), new Vector3(s * x1, ly1, zl), 0.007, wire, 3));
      }
    }
  }

  // --- Tail: classic Snipe/Salamander tailplane & Sopwith horn-balanced rudder ---
  const tail = new Group();
  tail.position.set(0, 0.20, 0);
  const tailplane: [number, number][] = [
    [-0.22, -2.58], [0.22, -2.58], [1.34, -2.92], [1.46, -3.18],
    [1.46, -3.42], [-1.46, -3.42], [-1.46, -3.18], [-1.34, -2.92],
  ];
  tail.add(new Mesh(slab(tailplane, 0.048), olive));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.028, 0);
  paintStrips(tail, camoStrips(-1.28, 1.28, -2.96, -3.39, 0.72, 1.85, 0.16), 0.048, ochre);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.38, 0.44, s * 0.74, 0, 3.42, olive, linen, 0.04));
  }
  exterior.add(tail);

  // Rounded Sopwith vertical fin stopping below the horn balance.
  const fin: [number, number][] = [
    [-HINGE_Z, 0.20], [-2.70, 0.22], [-2.88, 0.42], [-3.12, 0.62], [-HINGE_Z, 0.70],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.048), slate));

  // Signature Sopwith horn-balanced rudder (rear edge at z = 3.45 + 0.62 = 4.07 m -> 5.94 m total length).
  const RUDDER_DEPTH = 0.62;
  const rudderOutline: [number, number][] = [
    [0, -0.06], [0.34, -0.04], [0.56, 0.16], [0.62, 0.48], [0.54, 0.78], [0.32, 0.96], [0, 0.96],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  // Distinct Sopwith horn balance protruding forward above the fin top (convex red piece).
  const hornBalance: [number, number][] = [
    [0.01, 0.70], [0.01, 0.96], [-0.14, 0.96], [-0.20, 0.84], [-0.15, 0.71],
  ];
  rudder.add(new Mesh(sideSlab(hornBalance.map(([a, u]) => [-a, u]), 0.044), mat(RAF_RED)));
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RAF_RED, WHITE, RAF_BLUE].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.044), mat(color)));
  });
  exterior.add(rudder);

  // RAF roundels seated flush on the planar rear fuselage flank (between z = 1.95 and 3.45; hw at z = 2.28 ≈ 0.274).
  for (const s of [-1, 1]) {
    const r = rafRoundel(0.24);
    r.rotation.y = Math.atan2(s, 0.20);
    add(exterior, r, s * 0.279, 0.04, 2.28);
  }

  // --- Rugged undercarriage: wheel bottoms match spec gear.mainWheel [0.80, -1.58, -0.62] ---
  const AXLE = new Vector3(0, -1.24, -0.62);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.38, -0.53, -1.04), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.030, steel));
    exterior.add(bar(new Vector3(s * 0.38, -0.53, -0.18), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.030, steel));
    exterior.add(bar(new Vector3(s * 0.38, -0.53, -1.04), new Vector3(-s * 0.64, AXLE.y, AXLE.z), 0.008, wire, 3));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.11, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.80, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.26, 0.26, 0.12, 14).rotateZ(Math.PI / 2), olive), s * 0.80, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.84, AXLE.y, AXLE.z), new Vector3(0.84, AXLE.y, AXLE.z), 0.032, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.66, 3.42].
  exterior.add(bar(new Vector3(0, -0.09, 2.94), new Vector3(0, -0.64, 3.40), 0.025, wood));
  exterior.add(bar(new Vector3(0, -0.05, 3.38), new Vector3(0, -0.44, 3.22), 0.016, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4b3a28));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.44, 0.38);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (all 7 core zones with stacked biplane wings) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 1.06, 1.06, 0.62, 0, NOSE_Y, -1.44);
  hit('pilot', 0.54, 0.84, 0.64, 0, EYE.y - 0.18, cockpitZ);
  hit('fuel', 0.78, 0.58, 0.62, 0, 0.0, -0.42);
  add(root, stackedWingHit('hit_wing_L', 2, 4.35, 1.60, 1.80, hitMat), -2.62, 0.28, 0.12);
  add(root, stackedWingHit('hit_wing_R', 2, 4.35, 1.60, 1.80, hitMat), 2.62, 0.28, 0.12);
  hit('tail', 3.0, 1.25, 1.40, 0, 0.42, 3.48);
  hit('fuselage', 0.96, 1.12, 4.45, 0, -0.02, 1.08);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Slab-sided armoured box cross-section (very tight chamfers for heavy steel-plate silhouette). */
function armourStation(z: number, hw: number, bottom: number, top: number): LoftStation {
  const h = top - bottom;
  return {
    z,
    points: [
      [0.92 * hw, bottom],
      [hw, bottom + 0.06 * h],
      [hw, top - 0.08 * h],
      [0.82 * hw, top],
      [-0.82 * hw, top],
      [-hw, top - 0.08 * h],
      [-hw, bottom + 0.06 * h],
      [-0.92 * hw, bottom],
    ],
  };
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < -0.35) return 0.50 + (0.04 * (z + 1.20)) / 0.85;
  if (z < 0.85) return 0.54;
  if (z < 1.95) return 0.54 - (0.10 * (z - 0.85)) / 1.10;
  return 0.44 - (0.20 * (z - 1.95)) / (HINGE_Z - 1.95);
}

/** British RAF roundel: blue outside, white, red centre. Faces +Z. */
function rafRoundel(radius: number): Group {
  return roundel([
    [radius, RAF_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RAF_RED],
  ]);
}
