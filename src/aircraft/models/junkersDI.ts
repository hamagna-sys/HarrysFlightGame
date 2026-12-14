import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab } from './parts';
import { balkenkreuz, buildCockpit, buildPilot, camoStrips, flap, paintStrips, station, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Junkers D.I (1918), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.00 m (thick cantilever low-wing monoplane, zero
 * struts or bracing wires), length 7.25 m, all-metal corrugated duralumin
 * construction, boxy nose radiator, 185 hp BMW IIIa inline-6, twin Spandau
 * guns, and tall rectangular balanced rudder (no fixed vertical fin).
 *
 * Paint: German green & mauve painted corrugated metal over bare duralumin
 * undersides with Balkenkreuz.
 */

const GREEN = 0x4d5a3b; // painted corrugated metal green
const MAUVE = 0x6c5664; // painted corrugated metal mauve
const DURAL = 0x9ca4aa; // bare corrugated duralumin underside & ribs
const METAL = 0x82888d; // radiator cowling
const WOOD = 0x7a522d;
const STEEL = 0x2b2b2b;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 4.35;
/** Pilot eye position: high-mounted cockpit with wide unobstructed view over the low wing! */
const EYE = new Vector3(0, 0.88, 0.85);

const WING_Y = -0.34;
const WING_T = 0.24; // thick cantilever Junkers metal wing
const DIHEDRAL = (4 * Math.PI) / 180;
const NOSE_Y = 0.06;

export function createJunkersDI(): Group {
  const root = new Group();
  root.name = 'junkers-di';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const green = mat(GREEN, { metalness: 0.25, roughness: 0.62 });
  const mauve = mat(MAUVE, { metalness: 0.25, roughness: 0.62 });
  const dural = mat(DURAL, { metalness: 0.45, roughness: 0.48, emissive: 0x222629 });
  const metal = mat(METAL, { metalness: 0.55, roughness: 0.4 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.48 });
  const leather = mat(0x3b2416, { roughness: 0.9 });

  // --- All-metal slab-sided fuselage tapering sharply to the tail ---
  const fuselage: LoftStation[] = [
    station(-2.15, 0.36, -0.32, 0.42),
    station(-1.25, 0.44, -0.44, 0.48),
    station(0.65, 0.43, -0.44, 0.48),
    station(2.25, 0.30, -0.30, 0.36),
    station(HINGE_Z, 0.04, -0.05, 0.16),
  ];
  const camoEdge = (segment: number, edge: number) => ((segment + (edge >> 1)) % 2 === 0 ? GREEN : MAUVE);
  const fuselageGeo = loft(fuselage, (segment, edge) => (segment === 0 ? METAL : undersideEdge(edge) ? DURAL : camoEdge(segment, edge)));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Subtle longitudinal corrugation ribs along the fuselage sides (signature Junkers look).
  for (const s of [-1, 1]) {
    for (const yOff of [-0.14, 0.04, 0.22]) {
      exterior.add(bar(new Vector3(s * 0.435, yOff, -1.15), new Vector3(s * 0.12, yOff * 0.45 + 0.04, 3.8), 0.010, metal, 4));
    }
  }

  // Cockpit opening, leather rim, and small windscreen.
  const top = fuselageTop(EYE.z + 0.05);
  const hole = new Mesh(new CircleGeometry(0.30, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, EYE.z + 0.08);
  const rim = new Mesh(new RingGeometry(0.30, 0.35, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, EYE.z + 0.08);

  const screen = new Mesh(new BoxGeometry(0.32, 0.13, 0.01), mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }));
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, top + 0.07, EYE.z - 0.28);

  // Twin synchronised 7.92 mm LMG 08/15 "Spandau" machine guns.
  for (const [i, x] of [[1, -0.14], [2, 0.14]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.038, 0.038, 0.96, 7).rotateX(Math.PI / 2), steel), x, 0.54, -1.12);
    add(exterior, new Mesh(new BoxGeometry(0.09, 0.12, 0.28), steel), x, 0.55, -0.50);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.54, -1.62);
    exterior.add(muzzle);
  }

  // Starboard exhaust collector pipe.
  exterior.add(bar(new Vector3(0.42, 0.32, -1.65), new Vector3(0.46, 0.22, 0.15), 0.044, mat(0x3a322c, { metalness: 0.5 }), 6));
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0.46, 0.22, 0.18);
  exterior.add(exhaust);

  // --- Boxy nose radiator and two-blade propeller ---
  add(exterior, new Mesh(new BoxGeometry(0.70, 0.72, 0.10), metal), 0, NOSE_Y, -2.18);
  const slat = mat(0x222222, { metalness: 0.3 });
  for (let i = -3; i <= 3; i++) {
    add(exterior, new Mesh(new BoxGeometry(0.60, 0.035, 0.02), slat), 0, NOSE_Y + i * 0.09, -2.235);
  }
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.32);
  add(propeller, new Mesh(new CylinderGeometry(0.09, 0.12, 0.16, 8).rotateX(Math.PI / 2), steel), 0, 0, 0.03);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.17, 1.15, 0.045), wood);
    blade.position.y = sign * 0.66;
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.25, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Thick cantilever low-wing monoplane: 9.00 m span (±4.50 m), 4° dihedral ---
  // Flat centre section under the fuselage.
  const centre = new Group();
  centre.position.y = WING_Y;
  wingPanel(centre, [[-0.45, 0.78], [0.45, 0.78], [0.45, -1.05], [-0.45, -1.05]], WING_T, green, dural);
  exterior.add(centre);

  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * 0.45, WING_Y, 0);
    panel.rotation.z = s * DIHEDRAL;
    const L = 4.06; // 0.45 + 4.06 * cos(4°) ≈ 4.50 m -> 9.00 m span
    const outline: [number, number][] = [
      [0, 0.78], [s * L, 0.38], [s * L, -0.52],
      [s * (L - 1.90), -0.58], [s * (L - 1.90), -0.96], [0, -1.05],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T * 0.85, green, dural);
    paintStrips(panel, camoStrips(Math.min(0, s * L), Math.max(0, s * L), 0.35, -0.50, 0.85, 1.85, -0.5), WING_T * 0.85, mauve);
    // Corrugation ribs across the wing surface.
    for (let rx = 0.45; rx < L - 0.25; rx += 0.55) {
      add(panel, new Mesh(new BoxGeometry(0.025, 0.012, 1.15), metal), s * rx, WING_T * 0.425 + 0.004, 0.12);
    }
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.86, 0.36, s * (L - 0.94), 0, 0.56, green, dural, 0.06));
    const topCross = balkenkreuz(0.95);
    topCross.rotation.x = -Math.PI / 2;
    add(panel, topCross, s * (L - 0.95), WING_T * 0.425 + 0.008, 0.08);
    const botCross = balkenkreuz(0.90);
    botCross.rotation.x = Math.PI / 2;
    add(panel, botCross, s * (L - 0.95), -WING_T * 0.425 - 0.008, 0.08);
    exterior.add(panel);
  }

  // --- Tail: rectangular corrugated tailplane & tall all-moving rudder (no fixed fin!) ---
  const tail = new Group();
  tail.position.set(0, 0.14, 0);
  const tailplane: [number, number][] = [
    [-1.42, -3.65], [1.42, -3.65], [1.42, -4.32], [-1.42, -4.32],
  ];
  tail.add(new Mesh(slab(tailplane, 0.05), green));
  add(tail, new Mesh(slab(tailplane, 0.004), dural), 0, -0.028, 0);
  for (const s of [-1, 1]) tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.36, 0.44, s * 0.72, 0, 4.32, green, dural, 0.04));
  exterior.add(tail);

  // Iconic boxy balanced Junkers rudder extending aft to z ≈ 4.92.
  const rudderOutline: [number, number][] = [
    [0, -0.04], [0.56, -0.04], [0.56, 0.96], [-0.16, 0.96], [-0.16, 0.70], [0, 0.70],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.05), mauve));
  exterior.add(rudder);

  // Fuselage crosses seated flush on the tapering rear sides (hw at z=2.55 ≈ 0.263).
  for (const s of [-1, 1]) {
    const c = balkenkreuz(0.44);
    c.rotation.y = Math.atan2(s, 0.12);
    add(exterior, c, s * 0.266, 0.03, 2.55);
  }

  // --- Sturdy undercarriage: matches spec gear.mainWheel [0.86, -1.52, -0.60] ---
  const AXLE = new Vector3(0, -1.17, -0.60);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.42, -0.44, -1.08), new Vector3(s * 0.72, AXLE.y, AXLE.z), 0.028, steel));
    exterior.add(bar(new Vector3(s * 0.42, -0.44, -0.14), new Vector3(s * 0.72, AXLE.y, AXLE.z), 0.028, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.35, 0.35, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.86, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.27, 0.27, 0.11, 14).rotateZ(Math.PI / 2), dural), s * 0.86, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.89, AXLE.y, AXLE.z), new Vector3(0.89, AXLE.y, AXLE.z), 0.032, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.54, 4.20].
  exterior.add(bar(new Vector3(0, -0.10, 3.68), new Vector3(0, -0.52, 4.18), 0.024, steel));
  exterior.add(bar(new Vector3(0, -0.05, 4.14), new Vector3(0, -0.36, 4.00), 0.015, steel));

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
  hit('engine', 0.9, 0.95, 1.15, 0, 0.05, -1.55);
  hit('pilot', 0.5, 0.8, 0.6, 0, 0.46, EYE.z + 0.08);
  hit('fuel', 0.7, 0.55, 0.6, 0, 0.04, 0.15);
  hit('wing_L', 4.1, 0.7, 1.8, -2.5, -0.2, 0.1);
  hit('wing_R', 4.1, 0.7, 1.8, 2.5, -0.2, 0.1);
  hit('tail', 2.9, 1.2, 1.3, 0, 0.35, 4.35);
  hit('fuselage', 0.9, 0.95, 4.9, 0, 0.04, 1.45);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < 0.65) return 0.48;
  if (z < 2.25) return 0.48 - (0.12 * (z - 0.65)) / 1.6;
  return 0.36 - (0.20 * (z - 2.25)) / (HINGE_Z - 2.25);
}
