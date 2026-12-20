import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, SphereGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, surface, stackedWingHit } from './parts';

/**
 * Low-poly Sopwith Camel F.1, following the model contract (nose -Z, top +Y, right wing +X, metres).
 * Real dimensions: span 8.53 m (upper) / 8.2 m (lower), length 5.72 m, chord 1.37 m,
 * wing gap ~1.5 m, upper wing 0.46 m ahead of the lower one, 5° dihedral on the lower wing only.
 * Origin is the centre of gravity, about halfway back along the wings.
 *
 * The Camel packed engine, guns, fuel and pilot into the first ~2.5 m: the upper wing's leading
 * edge sits over the back of the cowling and the pilot sits under its trailing edge. The nose,
 * wing/cockpit and tail sections are each built around their own fore-aft offset below, set
 * against side-view drawings (propeller -> upper wing leading edge 0.41 m, -> rudder hinge 5.0 m).
 */

const PC10 = 0x57553a; // khaki-green dope on top and sides
const LINEN = 0xd8ccaa; // clear-doped linen underneath
const ALU = 0xb9b9b2;
const COWL_BLACK = 0x1b1b1d; // painted cowling
const WOOD = 0x7b5530;
const STEEL = 0x2b2b2b;
const RFC_BLUE = 0x1f3784;
const RFC_RED = 0xb3242a;
const WHITE = 0xf1efe8;

/** Fore-aft offsets (metres, +Z = aft) of the three sections, relative to where their parts are drawn. */
const WING_Z = -0.25; // wings and struts
const COCKPIT_Z = -0.6; // cockpit, pilot, gun breeches: the cockpit is tucked under the upper wing's trailing edge
const NOSE_Z = 0.8; // cowling, engine, propeller
const TAIL_Z = 0.6; // tailplane, fin, rudder, tailskid
/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.12 + TAIL_Z;

/** Pilot eye position. */
const EYE = new Vector3(0, 0.8, 0.5 + COCKPIT_Z);

const UPPER_Y = 1.12;
const WING_T = 0.07;
const LOWER_ROOT = new Vector3(0.4, -0.42, 0);
const DIHEDRAL = (5 * Math.PI) / 180;
const LOWER_SPAN = 3.72; // each lower half, measured along the wing
/** Underside roundels sit just below the linen sheet (which ends 0.007 below the wing slab). */
const UNDER_Y = -WING_T / 2 - 0.008;

export function createSopwithCamel(): Group {
  const root = new Group();
  root.name = 'sopwith-camel';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const pc10 = mat(PC10);
  // Faint glow stands in for light bouncing up from the ground onto the undersides.
  const linen = mat(LINEN, { emissive: 0x3a352a });
  const cowlPaint = mat(COWL_BLACK, { metalness: 0.3, roughness: 0.45 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.4, roughness: 0.5 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Fuselage: a lofted box, aluminium panels at the front, linen underneath ---
  // Short metal-panelled nose from the cowling back to just ahead of the cockpit, then a long
  // fabric rear with a nearly straight top line, tapering to the sternpost.
  const fuselage: LoftStation[] = [
    station(-1.42 + NOSE_Z, 0.38, -0.4, 0.44),
    station(-0.3, 0.41, -0.45, 0.45),
    station(0.7, 0.4, -0.45, 0.45),
    station(2.0, 0.33, -0.37, 0.42),
    station(HINGE_Z, 0.035, -0.02, 0.3),
  ];
  // Edges 0, 6 and 7 are the bottom and the two chamfers beside it: linen, seen from below.
  const underside = (edge: number) => edge === 0 || edge === 6 || edge === 7;
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? ALU : underside(edge) ? LINEN : PC10));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Open cockpit: dark opening with a leather rim.
  const hole = new Mesh(new CircleGeometry(0.32, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  hole.scale.set(1, 1.0, 1);
  add(exterior, hole, 0, 0.456, 0.62 + COCKPIT_Z);
  const rim = new Mesh(new RingGeometry(0.32, 0.37, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  rim.scale.set(1, 1.0, 1);
  add(exterior, rim, 0, 0.46, 0.62 + COCKPIT_Z);

  // Raised, rounded decking behind the pilot: it rises from the back of the cockpit and fades
  // into the fuselage top line on the way to the tail. Nothing is faired over the guns in front.
  const fuselageTop = (z: number) => (z < 2.0 ? 0.45 - (0.03 * (z - 0.7)) / 1.3 : 0.42 - (0.12 * (z - 2.0)) / (HINGE_Z - 2.0));
  const deckHalfWidth = (z: number) => 0.62 * (z < 2.0 ? 0.4 - (0.07 * (z - 0.7)) / 1.3 : 0.33 - (0.295 * (z - 2.0)) / (HINGE_Z - 2.0));
  const deck = (z: number, h: number): LoftStation => {
    const w = deckHalfWidth(z) + 0.01;
    const y0 = fuselageTop(z) - 0.01;
    return {
      z,
      points: [
        [w, y0],
        [0.875 * w, y0 + 0.6 * h],
        [0.375 * w, y0 + h],
        [-0.375 * w, y0 + h],
        [-0.875 * w, y0 + 0.6 * h],
        [-w, y0],
      ],
    };
  };
  const decking = loft([deck(0.34, 0), deck(0.47, 0.16), deck(0.9, 0.14), deck(1.6, 0.07), deck(2.3, 0)], () => PC10);
  exterior.add(new Mesh(decking, mat(0xffffff, { vertexColors: true })));

  // Twin Vickers guns on top of the nose, breeches just in front of the pilot.
  for (const [i, x] of [[1, -0.12], [2, 0.12]] as const) {
    // Barrel jacket over the cowling, running back to the breech.
    const jacket = new CylinderGeometry(0.048, 0.048, 0.52, 7).rotateX(Math.PI / 2);
    add(exterior, new Mesh(jacket, steel), x, 0.53, -0.94);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.53, -1.2);
    exterior.add(muzzle);
    add(exterior, new Mesh(new BoxGeometry(0.1, 0.13, 0.32), steel), x, 0.56, 0.08 + COCKPIT_Z);
    add(exterior, new Mesh(new BoxGeometry(0.03, 0.05, 0.12), steel), x + Math.sign(x) * 0.06, 0.6, 0.15 + COCKPIT_Z); // cocking lever
  }

  // --- Cowling and rotary engine ---
  const nose = new Group();
  nose.position.z = NOSE_Z;
  exterior.add(nose);
  const cowl = new CylinderGeometry(0.5, 0.48, 0.55, 16, 1, true).rotateX(Math.PI / 2);
  add(nose, new Mesh(cowl, mat(COWL_BLACK, { metalness: 0.3, roughness: 0.45, side: DoubleSide })), 0, 0.02, -1.675);
  const cowlLip = new Mesh(new RingGeometry(0.3, 0.5, 16), cowlPaint);
  cowlLip.rotation.y = Math.PI; // face forward
  add(nose, cowlLip, 0, 0.02, -1.95);
  add(nose, new Mesh(new CircleGeometry(0.47, 16), mat(0x1a1a1a)), 0, 0.02, -1.42).rotation.y = Math.PI;

  // In a rotary the whole engine spins with the propeller, so it lives in the propeller group.
  const propeller = named(new Group(), 'propeller'); // spin direction comes from the spec
  propeller.position.set(0, 0.02, -2.08);
  const engine = new Group();
  engine.position.z = 0.3;
  engine.add(new Mesh(new CylinderGeometry(0.13, 0.13, 0.16, 9).rotateX(Math.PI / 2), steel));
  for (let i = 0; i < 9; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 9;
    add(arm, new Mesh(new CylinderGeometry(0.06, 0.06, 0.28, 6), steel), 0, 0.27, 0);
    engine.add(arm);
  }
  propeller.add(engine);
  add(propeller, new Mesh(new CylinderGeometry(0.09, 0.09, 0.18, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.05);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.17, 1.15, 0.05), wood);
    blade.position.y = sign * 0.72;
    blade.rotation.y = 0.28 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.3, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  nose.add(propeller);
  // Rotaries throw burnt castor oil out of the bottom of the cowling.
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.46, -1.55);
  exhaust.rotation.x = -Math.PI / 2;
  nose.add(exhaust);

  const wings = new Group();
  wings.position.z = WING_Z;
  exterior.add(wings);

  // --- Upper wing: flat, with a cut-out over the pilot's head ---
  const upper = new Group();
  upper.position.y = UPPER_Y;
  const upperOutline: [number, number][] = [
    [-4.1, 0.62], [4.1, 0.62], [4.265, 0.42], [4.265, -0.35], [1.9, -0.35], [1.9, -0.75],
    [0.45, -0.75], [0.3, -0.35], [-0.3, -0.35], [-0.45, -0.75],
    [-1.9, -0.75], [-1.9, -0.35], [-4.265, -0.35], [-4.265, 0.42],
  ];
  wingWithUnderside(upper, upperOutline, pc10, linen);
  for (const s of [-1, 1]) {
    upper.add(aileron(`aileron_${s < 0 ? 'L' : 'R'}_1`, 2.365, s * 3.08, 0, 0.35, pc10, linen));
    const r = rfcRoundel(0.45);
    r.rotation.x = -Math.PI / 2;
    add(upper, r, s * 2.9, WING_T / 2, -0.1);
    // And underneath, outboard where it shows past the lower wing.
    const u = rfcRoundel(0.4);
    u.rotation.x = Math.PI / 2; // facing down
    add(upper, u, s * 3.55, UNDER_Y, -0.05);
  }
  wings.add(upper);

  // --- Lower wing: two halves with dihedral, 0.46 m behind the upper wing ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    const outline: [number, number][] = [
      [0, 0.16], [s * (L - 0.15), 0.16], [s * L, -0.05], [s * L, -0.81],
      [s * (L - 2.0), -0.81], [s * (L - 2.0), -1.21], [0, -1.21],
    ];
    wingWithUnderside(half, outline, pc10, linen);
    half.add(aileron(`aileron_${s < 0 ? 'L' : 'R'}_2`, 2.0, s * (L - 1.0), 0, 0.81, pc10, linen));
    const r = rfcRoundel(0.45);
    r.rotation.x = Math.PI / 2; // facing down
    add(half, r, s * 2.4, UNDER_Y, 0.52);
    wings.add(half);
  }

  // --- Struts and wires ---
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T / 2;
  const upperBottom = UPPER_Y - WING_T / 2;
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  for (const s of [-1, 1]) {
    // Cabane struts (fuselage to upper wing).
    // Front pair just behind the cowling, rear pair beside the front of the cockpit (positions are wing-relative).
    wings.add(bar(new Vector3(s * 0.33, 0.44, -0.62 - WING_Z), new Vector3(s * 0.35, upperBottom, -0.4), 0.022, steel));
    wings.add(bar(new Vector3(s * 0.37, 0.44, -0.3 - WING_Z), new Vector3(s * 0.35, upperBottom, 0.3), 0.022, steel));
    // Interplane struts.
    const sx = s * 2.8;
    const ly = lowerY(sx);
    wings.add(bar(new Vector3(sx, ly, 0.09), new Vector3(sx, upperBottom, -0.37), 0.03, wood));
    wings.add(bar(new Vector3(sx, ly, 0.76), new Vector3(sx, upperBottom, 0.3), 0.03, wood));
    // Flying wires (lower root to upper strut top) and landing wires (upper root to lower strut foot).
    for (const [zl, zu] of [[0.09, -0.37], [0.76, 0.3]]) {
      wings.add(bar(new Vector3(s * 0.42, -0.4, zl), new Vector3(sx, upperBottom, zu), 0.007, wire, 3));
      wings.add(bar(new Vector3(s * 0.35, upperBottom, zu), new Vector3(sx, ly, zl), 0.007, wire, 3));
    }
  }

  // --- Tail ---
  const tail = new Group();
  tail.position.set(0, 0.25, TAIL_Z);
  // Tailplane: khaki on top, linen underneath like the wings.
  const tailplane: [number, number][] = [[-0.2, -2.45], [0.2, -2.45], [1.45, -2.7], [1.45, -3.05], [-1.45, -3.05], [-1.45, -2.7]];
  tail.add(new Mesh(slab(tailplane, 0.05), pc10));
  add(tail, new Mesh(slab(tailplane, 0.004), linen), 0, -0.028, 0);
  for (const s of [-1, 1]) {
    const elev = new Mesh(new BoxGeometry(1.33, 0.04, 0.42), pc10);
    elev.position.z = 0.21;
    const sheet = new Mesh(new BoxGeometry(1.33, 0.004, 0.42), linen);
    sheet.position.set(0, -0.023, 0.21);
    tail.add(surface(`elevator_${s < 0 ? 'L' : 'R'}`, [elev, sheet], s * 0.785, 0, 3.05));
  }
  exterior.add(tail);
  // Fin: a broad, round-nosed fin that runs up into the rudder. Points are [forward, up], forward = -Z.
  const fin: [number, number][] = [
    [0.65, 0], [0, 0], [0, 0.66], [0.14, 0.64], [0.3, 0.55], [0.45, 0.38], [0.57, 0.18],
  ];
  add(exterior, new Mesh(sideSlab(fin.map(([f, u]) => [f - HINGE_Z, u]), 0.05), pc10), 0, 0.23, 0);

  // Rudder with RFC stripes: blue at the hinge, then white, then red.
  // Outline is [aft, up] from the hinge.
  // A tall "D", about 0.62 m deep and 1.1 m high.
  const RUDDER_DEPTH = 0.62;
  const rudderOutline: [number, number][] = [
    [0, -0.06], [0.37, -0.04], [0.57, 0.14], [0.62, 0.48], [0.55, 0.78], [0.35, 0.96], [0.1, 1.02], [0, 1.01],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [RFC_BLUE, WHITE, RFC_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    // sideSlab takes [forward, up]; aft is -forward.
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.045), mat(color)));
  });
  exterior.add(rudder);

  // Fuselage roundels, on the tapering rear sides.
  for (const s of [-1, 1]) {
    const r = rfcRoundel(0.28);
    r.rotation.y = Math.atan2(s, 0.055); // follows the sides tapering in towards the tail
    add(exterior, r, s * 0.357, 0.02, 1.6);
  }

  // --- Fixed undercarriage (not named "gear": that would hide it when "retracted") ---
  // Axle and wheel contact must match the spec's gear.mainWheel point (0.78, -1.48, -0.6).
  const AXLE = new Vector3(0, -1.13, -0.6);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.28, -0.45, -0.8), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.025, steel));
    exterior.add(bar(new Vector3(s * 0.3, -0.45, -0.05), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.025, steel));
    const wheel = new Mesh(new CylinderGeometry(0.35, 0.35, 0.1, 14).rotateZ(Math.PI / 2), mat(0x232323));
    add(exterior, wheel, s * 0.78, AXLE.y, AXLE.z);
    const cover = new Mesh(new CylinderGeometry(0.26, 0.26, 0.11, 14).rotateZ(Math.PI / 2), linen);
    add(exterior, cover, s * 0.78, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.8, AXLE.y, AXLE.z), new Vector3(0.8, AXLE.y, AXLE.z), 0.03, steel));
  // Tail skid: its tip must match the spec's gear.tail point (0, -0.55, 3.65).
  exterior.add(bar(new Vector3(0, -0.07, 2.8 + TAIL_Z), new Vector3(0, -0.53, 3.05 + TAIL_Z), 0.025, wood));
  exterior.add(bar(new Vector3(0, -0.03, 3.1 + TAIL_Z), new Vector3(0, -0.4, 2.98 + TAIL_Z), 0.015, steel));

  // --- Pilot (outside view only) ---
  const pilot = new Group();
  pilot.position.z = COCKPIT_Z;
  pilot.userData.hideInCockpit = true;
  add(pilot, new Mesh(new BoxGeometry(0.42, 0.3, 0.3), mat(0x4a3b2a)), 0, 0.58, 0.68);
  add(pilot, new Mesh(new SphereGeometry(0.115, 10, 8), leather), 0, 0.82, 0.6);
  add(pilot, new Mesh(new BoxGeometry(0.2, 0.045, 0.05), mat(0x9fb7c0, { metalness: 0.6, roughness: 0.2 })), 0, 0.84, 0.49);
  exterior.add(pilot);

  // --- Cockpit interior + eye ---
  cockpit.position.z = COCKPIT_Z;
  buildCockpit(cockpit, wood, steel);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 1.0, 1.0, 0.6, 0, 0.02, -1.68 + NOSE_Z);
  hit('pilot', 0.5, 0.8, 0.6, 0, 0.45, 0.6 + COCKPIT_Z);
  hit('fuel', 0.6, 0.5, 0.45, 0, 0.1, 1.05 + COCKPIT_Z);
  add(root, stackedWingHit('hit_wing_L', 2, 3.9, 1.7, 1.9, hitMat), -2.35, 0.35, 0.3 + WING_Z);
  add(root, stackedWingHit('hit_wing_R', 2, 3.9, 1.7, 1.9, hitMat), 2.35, 0.35, 0.3 + WING_Z);
  hit('tail', 2.9, 1.2, 1.3, 0, 0.45, HINGE_Z);
  hit('fuselage', 0.85, 0.9, 4.3, 0, 0, 1.55);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Fuselage cross-section: an octagon, anticlockwise seen from behind. */
function station(z: number, hw: number, bottom: number, top: number): LoftStation {
  const h = top - bottom;
  return {
    z,
    points: [
      [0.75 * hw, bottom],
      [hw, bottom + 0.15 * h],
      [hw, top - 0.15 * h],
      [0.62 * hw, top],
      [-0.62 * hw, top],
      [-hw, top - 0.15 * h],
      [-hw, bottom + 0.15 * h],
      [-0.75 * hw, bottom],
    ],
  };
}

/** A wing panel: coloured slab plus a thin linen sheet underneath. */
function wingWithUnderside(parent: Group, outline: [number, number][], top: MeshStandardMaterial, under: MeshStandardMaterial): void {
  parent.add(new Mesh(slab(outline, WING_T), top));
  add(parent, new Mesh(slab(outline, 0.004), under), 0, -WING_T / 2 - 0.003, 0);
}

/** Aileron pivot on its hinge, extending 0.4 m behind it. */
function aileron(name: string, length: number, x: number, y: number, hingeZ: number, top: MeshStandardMaterial, under: MeshStandardMaterial): Object3D {
  const body = new Mesh(new BoxGeometry(length, 0.05, 0.4), top);
  body.position.z = 0.2;
  const sheet = new Mesh(new BoxGeometry(length, 0.004, 0.4), under);
  sheet.position.set(0, -0.028, 0.2);
  return surface(name, [body, sheet], x, y, hingeZ);
}

/** Royal Flying Corps roundel: blue, white, red centre. Faces +Z. */
function rfcRoundel(radius: number): Group {
  return roundel([
    [radius, RFC_BLUE],
    [radius * 0.66, WHITE],
    [radius * 0.33, RFC_RED],
  ]);
}

function buildCockpit(cockpit: Group, wood: MeshStandardMaterial, steel: MeshStandardMaterial): void {
  // Plywood instrument board below the gun breeches.
  add(cockpit, new Mesh(new BoxGeometry(0.66, 0.3, 0.03), wood), 0, 0.3, 0.24);
  const face = new MeshStandardMaterial({ color: 0x111111, roughness: 0.5 });
  const rimMat = new MeshStandardMaterial({ color: 0xb08d57, metalness: 0.7, roughness: 0.3 });
  const needle = new MeshStandardMaterial({ color: 0xf0f0f0, emissive: 0x777777 });
  for (const [x, y, r] of [[-0.2, 0.33, 0.05], [0, 0.36, 0.055], [0.2, 0.33, 0.05], [0.12, 0.22, 0.03]] as const) {
    const dial = new Group();
    dial.position.set(x, y, 0.257);
    dial.add(new Mesh(new CircleGeometry(r, 16), face));
    add(dial, new Mesh(new RingGeometry(r, r + 0.01, 16), rimMat), 0, 0, 0.001);
    add(dial, new Mesh(new BoxGeometry(0.005, r * 0.8, 0.002), needle), 0, r * 0.35, 0.002).rotation.z = x * 7 + 1;
    cockpit.add(dial);
  }
  // Control column with a spade grip.
  cockpit.add(bar(new Vector3(0, -0.3, 0.45), new Vector3(0, 0.3, 0.4), 0.018, steel));
  add(cockpit, new Mesh(new BoxGeometry(0.2, 0.04, 0.04), steel), 0, 0.31, 0.4);
  // Cockpit side walls, so the gap under the decking edge is never see-through.
  for (const s of [-1, 1]) add(cockpit, new Mesh(new BoxGeometry(0.02, 0.5, 1.0), wood), s * 0.38, 0.2, 0.6);
}
