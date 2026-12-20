import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab, stackedWingHit } from './parts';
import { balkenkreuz, buildCockpit, buildPilot, camoStrips, flap, paintStrips, wingPanel } from './biplaneParts';

/**
 * Low-poly Albatros D.V (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.04 m (upper) / 8.20 m (lower), length 7.33 m,
 * streamlined oval plywood monocoque fuselage, pointed spinner, exposed
 * Mercedes D.IIIa inline-6 cylinders, V-shaped interplane struts, narrow-chord
 * lower wing, ailerons on upper wing only, rounded heart-shaped rudder and
 * ventral fin.
 *
 * Paint: varnished birch plywood fuselage with Jasta crimson nose & tail,
 * German dark green & mauve camouflaged wings, pale blue undersides, and crosses.
 */

const PLYWOOD = 0xc49558; // varnished birch plywood fuselage
const CRIMSON = 0x9e1f1f; // Jasta nose, spinner, tail & headrest
const GREEN = 0x435434; // German wing dark green
const MAUVE = 0x6b5362; // German wing mauve
const SKY_BLUE = 0x9ec0d4; // pale blue underside
const WOOD = 0x7a522d;
const STEEL = 0x2b2b2b;
const METAL = 0x8f9294;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 4.30;
/** Pilot eye position: behind the upper wing cutout. */
const EYE = new Vector3(0, 0.90, 1.05);

const UPPER_Y = 0.88;
const WING_T = 0.07;
const LOWER_ROOT = new Vector3(0.42, -0.42, 0);
const DIHEDRAL = (1.5 * Math.PI) / 180;
const LOWER_SPAN = 3.68; // 0.42 + 3.68 = 4.10 m -> 8.20 m lower span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.02;

/** Oval cross-section (8-gon) for the Albatros's famous shark-like plywood fuselage. */
function ovalStation(z: number, rx: number, ry: number, cy: number): LoftStation {
  const pts: [number, number][] = [];
  for (let i = 0; i < 8; i++) {
    // Start at bottom-right and go anticlockwise seen from behind (+Z).
    const a = -Math.PI / 2 + (i + 0.5) * (Math.PI / 4);
    pts.push([Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return { z, points: pts };
}

export function createAlbatrosDV(): Group {
  const root = new Group();
  root.name = 'albatros-dv';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const crimson = mat(CRIMSON);
  const green = mat(GREEN);
  const mauve = mat(MAUVE);
  const skyBlue = mat(SKY_BLUE, { emissive: 0x27323a });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.45 });
  const metal = mat(METAL, { metalness: 0.5, roughness: 0.4 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- Shark-like oval plywood fuselage ---
  const fuselage: LoftStation[] = [
    ovalStation(-2.05, 0.25, 0.25, NOSE_Y),
    ovalStation(-1.40, 0.44, 0.46, 0.04),
    ovalStation(-0.20, 0.48, 0.52, 0.03),
    ovalStation(1.05, 0.45, 0.48, 0.04),
    ovalStation(2.55, 0.30, 0.34, 0.06),
    ovalStation(HINGE_Z, 0.05, 0.14, 0.08),
  ];
  // Segment 0 = crimson nose, segments 1-3 = varnished plywood, segment 4 = crimson tail band.
  const fuselageGeo = loft(fuselage, (segment) => (segment === 0 || segment === 4 ? CRIMSON : PLYWOOD));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Exposed Mercedes D.IIIa inline-6 cylinder head poking through the nose decking.
  add(exterior, new Mesh(new BoxGeometry(0.18, 0.26, 0.96), steel), 0, 0.56, -1.05);
  add(exterior, new Mesh(new CylinderGeometry(0.05, 0.05, 0.92, 8).rotateX(Math.PI / 2), metal), 0, 0.70, -1.05);
  // Swept starboard exhaust manifold (signature Albatros detail).
  exterior.add(bar(new Vector3(0.14, 0.60, -1.42), new Vector3(0.46, 0.48, -0.55), 0.042, mat(0x3a322c, { metalness: 0.5 }), 6));
  exterior.add(bar(new Vector3(0.46, 0.48, -0.55), new Vector3(0.50, 0.34, 0.35), 0.045, mat(0x3a322c, { metalness: 0.5 }), 6));
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0.50, 0.34, 0.38);
  exterior.add(exhaust);

  // Twin Spandau LMG 08/15 machine guns straddling the engine.
  for (const [i, x] of [[1, -0.17], [2, 0.17]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.038, 0.038, 0.92, 7).rotateX(Math.PI / 2), steel), x, 0.57, -0.95);
    add(exterior, new Mesh(new BoxGeometry(0.09, 0.12, 0.30), steel), x, 0.57, -0.35);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.57, -1.45);
    exterior.add(muzzle);
  }

  // Cockpit opening, leather rim, headrest and small windscreen.
  const top = 0.478;
  const hole = new Mesh(new CircleGeometry(0.30, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, EYE.z + 0.08);
  const rim = new Mesh(new RingGeometry(0.30, 0.35, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, EYE.z + 0.08);

  const deck = (z: number, h: number): LoftStation => {
    const w = 0.14 + 0.08 * Math.min(h / 0.14, 1);
    const y0 = 0.44 - Math.max(0, z - 1.45) * 0.08;
    return { z, points: [[w, y0], [0.8 * w, y0 + 0.65 * h], [0.35 * w, y0 + h], [-0.35 * w, y0 + h], [-0.8 * w, y0 + 0.65 * h], [-w, y0]] };
  };
  exterior.add(new Mesh(loft([deck(1.42, 0), deck(1.52, 0.16), deck(1.98, 0.12), deck(2.65, 0)], () => CRIMSON), mat(0xffffff, { vertexColors: true })));

  const screen = new Mesh(new BoxGeometry(0.32, 0.13, 0.01), mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }));
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, top + 0.07, EYE.z - 0.30);

  // --- Pointed spinner and two-blade propeller ---
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.14);
  // Pointed spinner cone extending forward to z ≈ -2.42.
  add(propeller, new Mesh(new CylinderGeometry(0.02, 0.25, 0.36, 14).rotateX(-Math.PI / 2), crimson), 0, 0, -0.10);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.17, 1.18, 0.045), wood);
    blade.position.y = sign * 0.68;
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.28, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Upper wing: 9.04 m span, swept-back raked tips, upper ailerons only ---
  const upper = new Group();
  upper.position.y = UPPER_Y;
  const upperOutline: [number, number][] = [
    [-4.30, 0.56], [4.30, 0.56], [4.52, 0.32], [4.46, -0.48], [2.42, -0.48], [2.42, -0.86],
    [0.52, -0.86], [0.34, -0.44], [-0.34, -0.44], [-0.52, -0.86],
    [-2.42, -0.86], [-2.42, -0.48], [-4.46, -0.48], [-4.52, 0.32],
  ];
  wingPanel(upper, upperOutline, WING_T, green, skyBlue);
  paintStrips(upper, camoStrips(-4.35, 4.35, 0.52, -0.45, 0.85, 1.9, -0.65), WING_T, mauve);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.02, 0.38, s * 3.44, 0, 0.48, green, skyBlue));
    const topCross = balkenkreuz(0.95);
    topCross.rotation.x = -Math.PI / 2;
    add(upper, topCross, s * 3.45, WING_T / 2 + 0.004, 0.04);
  }
  exterior.add(upper);

  // --- Lower wing: narrower chord sesquiplane-style wing, 8.20 m span ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    const outline: [number, number][] = [
      [0, 0.14], [s * (L - 0.18), 0.14], [s * L, -0.04], [s * (L - 0.08), -0.82], [0, -0.88],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, green, skyBlue);
    paintStrips(half, camoStrips(Math.min(0, s * L), Math.max(0, s * L), 0.12, -0.80, 0.75, 1.8, -0.55, 0.3), WING_T, mauve);
    const botCross = balkenkreuz(0.75);
    botCross.rotation.x = Math.PI / 2;
    add(half, botCross, s * (L - 0.88), UNDER_Y, 0.36);
    exterior.add(half);
  }

  // --- Signature V-struts, cabane struts, and rigging wires ---
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T / 2;
  const upperBottom = UPPER_Y - WING_T / 2;
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  for (const s of [-1, 1]) {
    // Splayed cabane struts.
    exterior.add(bar(new Vector3(s * 0.38, 0.42, -0.80), new Vector3(s * 0.52, upperBottom, -0.38), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.38, 0.42, 0.05), new Vector3(s * 0.52, upperBottom, 0.48), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.38, 0.42, -0.80), new Vector3(s * 0.52, upperBottom, 0.48), 0.016, steel));
    // Signature Albatros V-struts: front and rear upper spars converge to a single point on the lower wing!
    const sx = s * 2.75;
    const ly = lowerY(sx);
    const lowerApex = new Vector3(sx, ly, 0.32);
    exterior.add(bar(lowerApex, new Vector3(sx, upperBottom, -0.38), 0.032, steel));
    exterior.add(bar(lowerApex, new Vector3(sx, upperBottom, 0.55), 0.032, steel));
    // Bracing wires.
    exterior.add(bar(new Vector3(s * 0.46, -0.40, 0.32), new Vector3(sx, upperBottom, -0.38), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.46, -0.40, 0.32), new Vector3(sx, upperBottom, 0.55), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.52, upperBottom, -0.38), lowerApex, 0.007, wire, 3));
  }

  // --- Tail: rounded heart-shaped Albatros fin, rudder, and ventral fin ---
  const tail = new Group();
  tail.position.set(0, 0.14, 0);
  const tailplane: [number, number][] = [
    [-0.24, -3.15], [0.24, -3.15], [1.28, -3.65], [1.46, -3.95],
    [1.46, -4.26], [-1.46, -4.26], [-1.46, -3.95], [-1.28, -3.65],
  ];
  tail.add(new Mesh(slab(tailplane, 0.05), crimson));
  add(tail, new Mesh(slab(tailplane, 0.004), skyBlue), 0, -0.028, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.38, 0.46, s * 0.76, 0, 4.26, crimson, skyBlue, 0.04));
  exterior.add(tail);

  // Curved dorsal fin + small ventral fin.
  const fin: [number, number][] = [[-HINGE_Z, 0.14], [-3.22, 0.16], [-3.55, 0.46], [-3.92, 0.78], [-HINGE_Z, 0.88]];
  exterior.add(new Mesh(sideSlab(fin, 0.05), crimson));
  const ventralFin: [number, number][] = [[-HINGE_Z, -0.02], [-3.45, -0.02], [-3.95, -0.30], [-HINGE_Z, -0.32]];
  exterior.add(new Mesh(sideSlab(ventralFin, 0.04), crimson));

  // Rounded heart-shaped rudder extending aft to z ≈ 4.90.
  const rudderOutline: [number, number][] = [
    [0, -0.32], [0.28, -0.28], [0.52, -0.05], [0.60, 0.30], [0.56, 0.68], [0.38, 0.96], [0.14, 1.04], [0, 0.90],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.045), crimson));
  exterior.add(rudder);

  // Fuselage crosses on the varnished plywood sides.
  for (const s of [-1, 1]) {
    const c = balkenkreuz(0.44);
    c.rotation.y = Math.atan2(s, 0.095);
    add(exterior, c, s * 0.308, 0.055, 2.25);
  }

  // --- Fixed undercarriage: matches spec gear.mainWheel [0.78, -1.51, -0.62] ---
  const AXLE = new Vector3(0, -1.16, -0.62);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.34, -0.44, -1.08), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.026, steel));
    exterior.add(bar(new Vector3(s * 0.34, -0.45, -0.22), new Vector3(s * 0.64, AXLE.y, AXLE.z), 0.026, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.35, 0.35, 0.1, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.78, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.27, 0.27, 0.11, 14).rotateZ(Math.PI / 2), crimson), s * 0.78, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.81, AXLE.y, AXLE.z), new Vector3(0.81, AXLE.y, AXLE.z), 0.03, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.54, 4.18].
  exterior.add(bar(new Vector3(0, -0.14, 3.62), new Vector3(0, -0.52, 4.16), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.24, 4.05), new Vector3(0, -0.42, 3.98), 0.015, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x3b2d22));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.42);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.9, 0.95, 1.15, 0, 0.06, -1.35);
  hit('pilot', 0.5, 0.8, 0.6, 0, 0.45, EYE.z + 0.08);
  hit('fuel', 0.7, 0.55, 0.6, 0, 0.05, 0.25);
  add(root, stackedWingHit('hit_wing_L', 2, 4.1, 1.5, 1.7, hitMat), -2.5, 0.25, 0.15);
  add(root, stackedWingHit('hit_wing_R', 2, 4.1, 1.5, 1.7, hitMat), 2.5, 0.25, 0.15);
  hit('tail', 3.0, 1.3, 1.4, 0, 0.35, 4.3);
  hit('fuselage', 0.9, 0.95, 4.9, 0, 0.04, 1.5);

  root.add(exterior, cockpit, eye);
  return root;
}
