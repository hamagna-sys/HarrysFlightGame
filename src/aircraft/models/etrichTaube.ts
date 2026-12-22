import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab } from './parts';
import { balkenkreuz, buildCockpit, buildGunnerRing, buildPilot, flap, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Etrich / Rumpler Taube ("Dove", 1914), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 14.00 m (±7.00 m), length 8.20 m (prop tip z = -2.28 m to
 * dove-tail trailing edge z = +5.92 m).
 * Unmistakable bird-like early-war German/Austro-Hungarian silhouette:
 *   - Swept-back curved Zanonia-seed / dove-shaped translucent cream-linen monoplane wings
 *     with scalloped trailing edges and visible dark wooden rib shading!
 *   - Iconic under-wing "Brücke" (bridge) cable-braced truss girder running beneath both wings
 *     with tall outer kingpost masts rising above the wingtips and radiating warping wires.
 *   - Broad swept scalloped fan tailplane ("dove tail") with twin upper/lower triangular
 *     fin & split rudder carrying crisp German Iron Crosses (`balkenkreuz`).
 *   - Tapered varnished-plywood & linen fuselage with exposed 100 hp Mercedes D.I 6-cyl
 *     inline engine, tall vertical exhaust pipe, and twin brass side radiators.
 *   - Tandem open cockpits: observer in FRONT (`gunner_1`, `gun_ring_1`, `gun_pivot_1`),
 *     pilot AFT behind the trailing-edge cutout, plus 4×10 kg early steel bomblets.
 */

const LINEN = 0xe8ddc0; // translucent pale cream-ivory linen ("dove" wings)
const LINEN_UNDER = 0xd3c6a4;
const WOOD = 0x8b5e34; // varnished plywood nose decking & bridge truss
const STEEL = 0x2b2b2b;
const EXHAUST = 0x3b322b;
const BRASS = 0xb08b46; // early side-mounted radiators

const HALF_SPAN = 7.00; // 14.00 m wingspan
const WING_Y = 0.24;
const WING_T = 0.062;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.08;
const HINGE_Z = 5.10;
/** Observer sits forward between the swept wings. */
const OBSERVER_Z = -0.32;
/** Pilot sits aft behind the wing trailing edge cutout. */
const EYE = new Vector3(0, 0.78, 0.66);

export function createEtrichTaube(): Group {
  const root = new Group();
  root.name = 'etrich-taube';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const linen = mat(LINEN);
  const linenUnder = mat(LINEN_UNDER, { emissive: 0x353024 });
  const wood = mat(WOOD, { roughness: 0.62 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const exhaustMat = mat(EXHAUST, { metalness: 0.55, roughness: 0.45 });
  const brass = mat(BRASS, { metalness: 0.58, roughness: 0.34 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Sleek tapered wood-and-linen fuselage ---
  const fuselage: LoftStation[] = [
    station(-2.12, 0.28, -0.26, 0.26),
    station(-1.30, 0.38, -0.36, 0.40),
    station(0.95, 0.38, -0.36, 0.40),
    station(2.85, 0.24, -0.24, 0.28),
    station(HINGE_Z, 0.03, -0.02, 0.14),
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? WOOD : undersideEdge(edge) ? LINEN_UNDER : LINEN));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // --- Rear pilot cockpit, leather coaming & windscreen ---
  const pilotZ = EYE.z + 0.08;
  const pilotHole = new Mesh(new CircleGeometry(0.28, 14), mat(0x151310));
  pilotHole.rotation.x = -Math.PI / 2;
  add(exterior, pilotHole, 0, 0.404, pilotZ);
  const pilotRim = new Mesh(new RingGeometry(0.28, 0.33, 14), leather);
  pilotRim.rotation.x = -Math.PI / 2;
  add(exterior, pilotRim, 0, 0.408, pilotZ);

  const screen = new Mesh(
    new BoxGeometry(0.28, 0.11, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.35;
  add(exterior, screen, 0, 0.48, pilotZ - 0.30);

  // --- Forward observer cockpit & flexible light MG/carbine mount (`gunner_1`) ---
  const obsHole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  obsHole.rotation.x = -Math.PI / 2;
  add(exterior, obsHole, 0, 0.404, OBSERVER_Z);
  const obsTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, 0.42, OBSERVER_Z),
    facing: 'rear',
    label: 'Observer Gun',
    yawHalfArc: 140,
    pitchMin: -14,
    pitchMax: 78,
    ringRadius: 0.31,
    twin: false,
    jacket: 0x3b2d22,
    steel,
  });
  exterior.add(obsTurret.visual);
  root.add(obsTurret.anchor);

  // --- Exposed 100 hp Mercedes D.I 6-cyl inline engine, side radiators & tall exhaust stack ---
  add(exterior, new Mesh(new BoxGeometry(0.24, 0.34, 1.12), steel), 0, 0.46, -1.52);
  for (let c = 0; c < 6; c++) {
    add(exterior, new Mesh(new CylinderGeometry(0.052, 0.052, 0.22, 6), steel), 0, 0.56, -1.96 + c * 0.175);
  }
  // Twin iconic side-mounted rectangular brass radiator panels flanking the nose.
  for (const s of [-1, 1]) {
    add(exterior, new Mesh(new BoxGeometry(0.06, 0.46, 0.56), brass), s * 0.39, 0.14, -1.16);
  }
  // Tall curved exhaust chimney discharging on starboard side over the wing.
  exterior.add(bar(new Vector3(0.16, 0.54, -1.94), new Vector3(0.16, 0.54, -1.10), 0.028, exhaustMat, 6));
  const exTop = new Vector3(0.22, 1.24, -1.04);
  exterior.add(bar(new Vector3(0.16, 0.54, -1.10), exTop, 0.032, exhaustMat, 6));
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.copy(exTop).add(new Vector3(0, 0.02, 0.04));
  exterior.add(exhaust);

  // 2-blade wooden Reschke tractor propeller.
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.24);
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.08, 0.10, 0.14, 8).rotateX(Math.PI / 2), steel), 0, 0, 0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.15, 1.24, 0.042), wood);
    blade.position.y = sign * 0.68;
    blade.rotation.y = -0.24 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.30, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Swept-back curved dove-like ("Zanonia") monoplane wings (14.00 m -> ±7.00 m) ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * 0.36, WING_Y, 0);
    const L = HALF_SPAN - 0.36; // 6.64 m
    // Dramatic swept Zanonia planform: broad root, swept-back leading edge, scalloped rounded bird-wing tip!
    const outline: [number, number][] = [
      [0, 1.06],
      [s * 2.20, 1.04],
      [s * 4.40, 0.80],
      [s * 5.85, 0.34],
      [s * L, -0.32],
      [s * 6.20, -1.26],
      [s * 4.65, -1.46],
      [s * 3.10, -1.10],
      [s * 1.40, -0.92],
      [0, -0.94],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, linen, linenUnder);

    // Subtle darkened wooden wing rib lines running chordwise for translucent "dove wing" character.
    const ribMat = mat(0x9c8256, { roughness: 0.82 });
    for (const rx of [1.2, 2.2, 3.2, 4.2, 5.2]) {
      const f = rx < 2.2 ? 1.00 : rx < 4.4 ? 0.82 : 0.42;
      const a = rx < 3.1 ? -0.94 : rx < 5.0 ? -1.30 : -1.20;
      half.add(bar(new Vector3(s * rx, WING_T / 2 + 0.008, -f), new Vector3(s * rx, WING_T / 2 + 0.008, -a), 0.012, ribMat, 3));
    }

    // Flexible warping wingtip aileron pivots aligned gently aft along the scalloped tip.
    const ail = flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.05, 0.40, s * 4.95, 0.01, 1.16, linen, linenUnder, 0.036);
    ail.rotation.y = -s * 0.16;
    half.add(ail);

    // German Iron Crosses (Balkenkreuz) on upper & lower outer wing panels.
    const topCross = balkenkreuz(1.12);
    topCross.rotation.x = -Math.PI / 2;
    add(half, topCross, s * 4.65, WING_T / 2 + 0.005, 0.12);
    const botCross = balkenkreuz(1.06);
    botCross.rotation.x = Math.PI / 2;
    add(half, botCross, s * 4.65, UNDER_Y, 0.12);
    exterior.add(half);
  }

  // --- Signature under-wing "Brücke" (bridge) truss girder & outer wingtip kingposts! ---
  const BRIDGE_Y = -0.58;
  for (const s of [-1, 1]) {
    const inner = new Vector3(s * 0.36, -0.32, 0.02);
    const mid = new Vector3(s * 2.55, BRIDGE_Y, 0.06);
    const outer = new Vector3(s * 4.55, BRIDGE_Y + 0.06, 0.12);
    const tipTop = new Vector3(s * 4.55, WING_Y + 0.92, 0.12);
    const tipBot = new Vector3(s * 4.55, BRIDGE_Y - 0.10, 0.12);
    // Lower bridge boom spars beneath wing.
    exterior.add(bar(inner, mid, 0.026, wood, 5));
    exterior.add(bar(mid, outer, 0.026, wood, 5));
    // Vertical bridge struts up to underside of wing spars.
    exterior.add(bar(mid, new Vector3(s * 2.55, WING_Y - 0.03, -0.38), 0.020, wood, 5));
    exterior.add(bar(mid, new Vector3(s * 2.55, WING_Y - 0.03, 0.48), 0.020, wood, 5));
    // Tall outer kingpost rising through the wing above and below!
    exterior.add(bar(tipBot, tipTop, 0.024, steel, 5));
    // Warping & bracing wires fanning from outer kingpost to swept wingtip.
    for (const [tx, tz] of [[6.25, -0.05], [6.40, 0.65], [5.85, 1.25], [2.55, -0.38]]) {
      exterior.add(bar(tipTop, new Vector3(s * tx, WING_Y + 0.04, tz), 0.006, wire, 3));
      exterior.add(bar(tipBot, new Vector3(s * tx, WING_Y - 0.04, tz), 0.006, wire, 3));
    }
    // Diagonal bracing from lower bridge spar to undercarriage nose.
    exterior.add(bar(mid, new Vector3(s * 0.42, -0.82, -0.82), 0.007, wire, 3));
  }

  // --- Broad triangular scalloped dove tail + upper/lower split rudder ---
  const tail = new Group();
  tail.position.set(0, 0.10, 0);
  const tailplane: [number, number][] = [
    [-0.24, -2.95], [0.24, -2.95], [1.45, -3.70], [2.05, -4.55], [2.10, -HINGE_Z],
    [1.30, -HINGE_Z], [-1.30, -HINGE_Z], [-2.10, -HINGE_Z], [-2.05, -4.55], [-1.45, -3.70],
  ];
  tail.add(new Mesh(slab(tailplane, 0.040), linen));
  add(tail, new Mesh(slab(tailplane, 0.004), linenUnder), 0, -0.024, 0);
  for (const s of [-1, 1]) {
    const el = flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.80, 0.56, s * 1.00, 0, HINGE_Z, linen, linenUnder, 0.032);
    tail.add(el);
  }
  exterior.add(tail);

  // Small upper & lower triangular fins + split dove rudder (hinged at z = 5.10, aft to 5.92 m!).
  const upperFin: [number, number][] = [[-HINGE_Z, 0.14], [-3.82, 0.18], [-HINGE_Z, 0.88]];
  const lowerFin: [number, number][] = [[-HINGE_Z, 0.02], [-4.22, -0.02], [-HINGE_Z, -0.34]];
  exterior.add(new Mesh(sideSlab(upperFin, 0.038), linen));
  exterior.add(new Mesh(sideSlab(lowerFin, 0.036), linen));

  const rudderOutline: [number, number][] = [
    [0, -0.34], [0.58, -0.24], [0.82, 0.14], [0.76, 0.64], [0.36, 0.90], [0, 0.88],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.036), linen));
  for (const s of [-1, 1]) {
    const rc = balkenkreuz(0.42);
    rc.rotation.y = s * (Math.PI / 2);
    add(rudder, rc, s * 0.022, 0.30, 0.36);
  }
  exterior.add(rudder);

  // Fuselage Iron Crosses on rear sides.
  for (const s of [-1, 1]) {
    const c = balkenkreuz(0.40);
    c.rotation.y = Math.atan2(s, 0.075);
    add(exterior, c, s * 0.285, 0.06, 2.38);
  }

  // --- Undercarriage with protective front skids: matches spec gear.mainWheel [0.82, -1.50, -0.84] ---
  const AXLE = new Vector3(0, -1.16, -0.84);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.35, -0.34, -1.36), new Vector3(s * 0.68, AXLE.y, AXLE.z), 0.026, wood));
    exterior.add(bar(new Vector3(s * 0.35, -0.34, -0.34), new Vector3(s * 0.68, AXLE.y, AXLE.z), 0.026, wood));
    // Short forward anti-nose-over landing skid characteristic of early Taubes.
    exterior.add(bar(new Vector3(s * 0.72, AXLE.y - 0.14, 0.10), new Vector3(s * 0.72, AXLE.y - 0.14, -1.58), 0.022, wood, 5));
    exterior.add(bar(new Vector3(s * 0.72, AXLE.y - 0.14, -1.58), new Vector3(s * 0.72, AXLE.y + 0.16, -2.02), 0.020, wood, 5));
    exterior.add(bar(new Vector3(s * 0.34, -0.32, -1.68), new Vector3(s * 0.72, AXLE.y - 0.02, -1.66), 0.018, steel, 5));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.09, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.82, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.10, 14).rotateZ(Math.PI / 2), linen), s * 0.82, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.86, AXLE.y, AXLE.z), new Vector3(0.86, AXLE.y, AXLE.z), 0.028, steel));
  // Tail skid matching spec gear.tail [0, -0.58, 4.92].
  exterior.add(bar(new Vector3(0, -0.10, 4.46), new Vector3(0, -0.56, 4.92), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.14, 4.96), new Vector3(0, -0.40, 4.78), 0.014, steel));

  // --- Light early-war bomb racks: 4×10 kg steel bomblets beneath the fuselage flanks ---
  const bombMat = mat(0x3a3d34, { metalness: 0.35, roughness: 0.55 });
  for (const s of [-1, 1]) {
    for (const bx of [0.20, 0.44]) {
      const by = -0.46;
      exterior.add(bar(new Vector3(s * bx, -0.34, -0.20), new Vector3(s * bx, by, -0.20), 0.01, steel, 4));
      add(exterior, new Mesh(new CylinderGeometry(0.024, 0.034, 0.30, 7).rotateX(Math.PI / 2), bombMat), s * bx, by, -0.18);
      add(exterior, new Mesh(new BoxGeometry(0.07, 0.07, 0.06), bombMat), s * bx, by, -0.02);
    }
  }

  // --- Pilot, cockpit interior, eye ---
  exterior.add(buildPilot(EYE, 0x3b2d22));
  cockpit.position.z = EYE.z - 0.48;
  buildCockpit(cockpit, wood, steel, 0.36, 0.30);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (7 core zones + hit_gunner) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.88, 0.88, 1.24, 0, NOSE_Y + 0.14, -1.52);
  hit('pilot', 0.50, 0.82, 0.58, 0, 0.44, pilotZ);
  hit('gunner', 0.54, 0.86, 0.66, 0, 0.44, OBSERVER_Z);
  hit('fuel', 0.64, 0.46, 0.54, 0, 0.04, -0.82);
  hit('wing_L', 6.45, 0.65, 2.30, -3.65, WING_Y, 0.18);
  hit('wing_R', 6.45, 0.65, 2.30, 3.65, WING_Y, 0.18);
  hit('tail', 4.20, 1.35, 2.40, 0, 0.25, 4.72);
  hit('fuselage', 0.80, 0.82, 6.00, 0, 0.04, 1.50);

  root.add(exterior, cockpit, eye);
  return root;
}
