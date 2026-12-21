import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, SphereGeometry, Vector3 } from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab, stackedWingHit } from './parts';
import { balkenkreuz, buildCockpit, buildPilot, camoStrips, flap, paintStrips, wingPanel } from './biplaneParts';

/**
 * Low-poly Siemens-Schuckert D.III (1918), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 8.43 m (upper) / 8.04 m (lower), length 5.70 m.
 * Iconic silhouette:
 *   - Short, stubby, barrel-chested circular plywood monocoque fuselage
 *   - Large open-front circular rotary cowling housing the 11-cylinder Sh.III bi-rotary
 *   - Huge 2.80 m 4-blade wooden propeller with big rounded spinner
 *   - Tall V-strut undercarriage legs to give clean ground clearance for the massive 4-blade prop
 *   - Swept-tip single-bay biplane wings with ailerons on BOTH upper & lower wings (4 ailerons)
 *   - Distinctive broad rounded triangular vertical fin and tall rounded rudder
 *
 * Paint: Jasta 15 dramatic blue/crimson/white scheme — crimson nose cowling, spinner, tail band
 * & wheel covers, Prussian Jasta blue barrel fuselage, olive & mauve camouflaged wings over
 * pale sky-blue undersides, white rudder, and crisp Balkenkreuz markings.
 */

const JASTA_BLUE = 0x243b5e; // Prussian Jasta 15 fuselage blue
const CRIMSON = 0xa32222; // Jasta crimson nose cowling, spinner, wheel covers & tail band
const OLIVE = 0x4b5c38; // German wing dark olive green
const MAUVE = 0x6e5466; // German wing mauve
const SKY_BLUE = 0x9cb8c9; // pale sky-blue undersides
const TAIL_WHITE = 0xe6e1d3; // warm white rudder & tail trim (distinct from Balkenkreuz white)
const WOOD = 0x7a522d;
const STEEL = 0x2b2b2b;
const METAL = 0x8e9396;

/** Rudder hinge line (vertical tail post). */
const HINGE_Z = 3.22;
/** Pilot eye position: seated cleanly inside the stubby barrel cockpit behind the upper wing cutout. */
const EYE = new Vector3(0, 0.84, 0.50);

const UPPER_Y = 1.05;
const WING_T = 0.072;
const LOWER_ROOT = new Vector3(0.46, -0.34, 0);
const DIHEDRAL = (1.5 * Math.PI) / 180;
const LOWER_SPAN = 3.56; // 0.46 + 3.56 = 4.02 m -> 8.04 m lower span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

/** 12-sided circular/oval cross-section for the SSW D.III's barrel-chested monocoque fuselage. */
function roundStation(z: number, rx: number, ry: number, cy: number): LoftStation {
  const pts: [number, number][] = [];
  for (let i = 0; i < 12; i++) {
    // Anticlockwise seen from behind (+Z), starting near bottom-right.
    const a = -Math.PI / 2 + (i + 0.5) * (Math.PI / 6);
    pts.push([Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return { z, points: pts };
}

export function createSiemensSchuckertDIII(): Group {
  const root = new Group();
  root.name = 'siemens-schuckert-diii';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const crimson = mat(CRIMSON);
  const jastaBlue = mat(JASTA_BLUE);
  const olive = mat(OLIVE);
  const mauve = mat(MAUVE);
  const skyBlue = mat(SKY_BLUE, { emissive: 0x243038 });
  const tailWhite = mat(TAIL_WHITE);
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.45 });
  const metal = mat(METAL, { metalness: 0.5, roughness: 0.4 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Short, stubby, barrel-chested circular plywood monocoque fuselage ---
  const fuselage: LoftStation[] = [
    roundStation(-1.32, 0.52, 0.52, NOSE_Y),
    roundStation(-0.60, 0.53, 0.54, 0.05),
    roundStation(0.35, 0.48, 0.50, 0.05),
    roundStation(1.45, 0.35, 0.39, 0.06),
    roundStation(2.55, 0.19, 0.26, 0.08),
    roundStation(HINGE_Z, 0.04, 0.14, 0.10),
  ];
  // Segment 0 = crimson nose junction, segments 1-3 = Jasta blue barrel fuselage, segment 4 = crimson tail band.
  const fuselageGeo = loft(fuselage, (segment) => (segment === 0 || segment === 4 ? CRIMSON : JASTA_BLUE));
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // --- Large open-front circular rotary cowling + 11-cylinder Sh.III bi-rotary ---
  const cowl = new CylinderGeometry(0.50, 0.525, 0.40, 18, 1, true).rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowl, mat(CRIMSON, { side: DoubleSide, metalness: 0.25, roughness: 0.42 })), 0, NOSE_Y, -1.48);
  // Front rolled lip around the open circular mouth.
  const lip = new Mesh(new RingGeometry(0.38, 0.50, 18), mat(CRIMSON, { metalness: 0.25, roughness: 0.42 }));
  lip.rotation.y = Math.PI;
  add(exterior, lip, 0, NOSE_Y, -1.68);
  // Dark engine firewall inside the cowling.
  add(exterior, new Mesh(new CircleGeometry(0.50, 18), mat(0x161616)), 0, NOSE_Y, -1.31).rotation.y = Math.PI;

  // 11-cylinder Siemens-Halske Sh.III radial bank visible through the open cowling mouth.
  const cylMat = mat(0x2f2f32, { metalness: 0.6, roughness: 0.4 });
  add(exterior, new Mesh(new CylinderGeometry(0.14, 0.14, 0.18, 11).rotateX(Math.PI / 2), steel), 0, NOSE_Y, -1.50);
  for (let i = 0; i < 11; i++) {
    const a = (i * Math.PI * 2) / 11;
    const cyl = new Mesh(new CylinderGeometry(0.044, 0.048, 0.27, 6), cylMat);
    cyl.position.set(Math.cos(a) * 0.26, NOSE_Y + Math.sin(a) * 0.26, -1.52);
    cyl.rotation.z = a - Math.PI / 2;
    exterior.add(cyl);
    const head = new Mesh(new BoxGeometry(0.055, 0.045, 0.055), metal);
    head.position.set(Math.cos(a) * 0.40, NOSE_Y + Math.sin(a) * 0.40, -1.52);
    head.rotation.z = a - Math.PI / 2;
    exterior.add(head);
  }
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0, -0.46, -1.48);
  exhaust.rotation.x = -Math.PI / 2;
  exterior.add(exhaust);

  // --- HUGE 2.80 m 4-blade wooden propeller + big rounded spinner (nose tip at z = -1.92) ---
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.68);
  propeller.userData.spin = -1;
  // Big rounded bullet-egg spinner dome extending forward to z = -1.92 (0.24 m ahead of prop hub).
  const spinner = new Mesh(new SphereGeometry(0.26, 16, 10), crimson);
  spinner.scale.set(1, 1, 0.96);
  add(propeller, spinner, 0, 0, 0.01);
  add(propeller, new Mesh(new CylinderGeometry(0.255, 0.28, 0.08, 16).rotateX(Math.PI / 2), crimson), 0, 0, 0.04);
  // 4 broad wooden blades at 90° intervals (radius 1.40 m -> 2.80 m diameter!).
  for (let i = 0; i < 4; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const blade = new Mesh(new BoxGeometry(0.18, 1.24, 0.044), wood);
    blade.position.y = 0.78; // tip at 0.78 + 0.62 = 1.40 m
    blade.rotation.y = 0.28;
    arm.add(blade);
    propeller.add(arm);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.40, 28),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Twin synchronised 7.92 mm Spandau LMG 08/15 guns on top decking ---
  add(exterior, new Mesh(new BoxGeometry(0.44, 0.05, 1.05), metal), 0, 0.565, -0.68);
  for (const [i, x] of [[1, -0.15], [2, 0.15]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.038, 0.038, 0.92, 7).rotateX(Math.PI / 2), steel), x, 0.625, -0.78);
    add(exterior, new Mesh(new BoxGeometry(0.09, 0.11, 0.28), steel), x, 0.625, -0.18);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.625, -1.28);
    exterior.add(muzzle);
  }

  // --- Cockpit opening, leather coaming, headrest fairing & windscreen ---
  const cockpitZ = EYE.z + 0.14;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.31, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.31, 0.365, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.009, cockpitZ);

  const screen = new Mesh(
    new BoxGeometry(0.32, 0.13, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, fuselageTop(EYE.z - 0.22) + 0.065, EYE.z - 0.22);

  // Compact streamlined headrest behind the cockpit coaming.
  const headrest = (z: number, h: number): LoftStation => {
    const w = 0.13 + 0.07 * Math.min(h / 0.13, 1);
    const y0 = fuselageTop(z) - 0.02;
    return {
      z,
      points: [
        [w, y0], [0.78 * w, y0 + 0.68 * h], [0.32 * w, y0 + h],
        [-0.32 * w, y0 + h], [-0.78 * w, y0 + 0.68 * h], [-w, y0],
      ],
    };
  };
  exterior.add(
    new Mesh(
      loft([headrest(0.96, 0), headrest(1.06, 0.14), headrest(1.42, 0.09), headrest(1.88, 0)], () => JASTA_BLUE),
      mat(0xffffff, { vertexColors: true }),
    ),
  );

  // --- Upper wing: 8.43 m span (±4.215 m), swept-back raked tips & outboard ailerons ---
  const upper = new Group();
  upper.position.y = UPPER_Y;
  const HALF_U = 4.215;
  const upperOutline: [number, number][] = [
    [-HALF_U + 0.32, 0.62], [HALF_U - 0.32, 0.62], [HALF_U, 0.32], [HALF_U - 0.12, -0.22],
    [2.15, -0.22], [2.15, -0.56],
    [0.46, -0.56], [0.30, -0.20], [-0.30, -0.20], [-0.46, -0.56],
    [-2.15, -0.56], [-2.15, -0.22],
    [-HALF_U + 0.12, -0.22], [-HALF_U, 0.32],
  ];
  wingPanel(upper, upperOutline, WING_T, olive, skyBlue);
  paintStrips(upper, camoStrips(-HALF_U + 0.42, HALF_U - 0.42, 0.58, -0.20, 0.85, 1.85, -0.55), WING_T, mauve);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}_1`, 1.94, 0.34, s * 3.12, 0, 0.22, olive, skyBlue, 0.052));
    // Upper wing Balkenkreuz positioned cleanly ahead of the aileron hinge (z = +0.22).
    const topCross = balkenkreuz(0.74);
    topCross.rotation.x = -Math.PI / 2;
    add(upper, topCross, s * 3.15, WING_T / 2 + 0.005, -0.20);
  }
  exterior.add(upper);

  // --- Lower wing: 8.04 m span (±4.02 m), positive stagger & LOWER ailerons (4 ailerons total!) ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    const ailSpan = 1.80;
    const outline: [number, number][] = [
      [0, 0.30], [s * (L - 0.26), 0.30], [s * L, 0.04], [s * (L - 0.10), -0.48],
      [s * (L - ailSpan - 0.10), -0.48], [s * (L - ailSpan - 0.10), -0.80], [0, -0.80],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, olive, skyBlue);
    paintStrips(
      half,
      camoStrips(s < 0 ? -L + 0.36 : 0.04, s < 0 ? -0.04 : L - 0.36, 0.27, -0.46, 0.78, 1.75, -0.48, 0.35),
      WING_T,
      mauve,
    );
    half.add(
      flap(`aileron_${s < 0 ? 'L' : 'R'}_2`, ailSpan, 0.32, s * (L - ailSpan / 2 - 0.10), 0, 0.48, olive, skyBlue, 0.048),
    );
    const botCross = balkenkreuz(0.68);
    botCross.rotation.x = Math.PI / 2;
    add(half, botCross, s * (L - 1.05), UNDER_Y, 0.09);
    exterior.add(half);
  }

  // --- Single-bay interplane struts, cabane struts, aileron connecting rods & bracing wires ---
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T / 2;
  const upperBottom = UPPER_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    // Splayed N-type cabane struts from barrel fuselage top to upper wing center section.
    exterior.add(bar(new Vector3(s * 0.40, 0.48, -0.68), new Vector3(s * 0.56, upperBottom, -0.42), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.40, 0.46, 0.04), new Vector3(s * 0.56, upperBottom, 0.24), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.40, 0.48, -0.68), new Vector3(s * 0.56, upperBottom, 0.24), 0.016, steel));

    // Single-bay parallel interplane struts at x = ±2.55 (leaning forward with stagger, cleanly ahead of aileron hinges).
    const sx = s * 2.55;
    const ly = lowerY(sx);
    exterior.add(bar(new Vector3(sx, ly, -0.14), new Vector3(sx, upperBottom, -0.44), 0.030, wood));
    exterior.add(bar(new Vector3(sx, ly, 0.40), new Vector3(sx, upperBottom, 0.14), 0.030, wood));

    // Vertical connecting rod linking upper and lower ailerons (SSW D.III detail).
    const rx = s * 3.15;
    exterior.add(bar(new Vector3(rx, lowerY(rx), 0.49), new Vector3(rx, upperBottom, 0.23), 0.010, steel, 4));

    // Cross-bracing flying & landing wires.
    exterior.add(bar(new Vector3(s * 0.52, LOWER_ROOT.y + WING_T / 2, -0.14), new Vector3(sx, upperBottom, -0.44), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.52, upperBottom, -0.44), new Vector3(sx, ly, -0.14), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.52, LOWER_ROOT.y + WING_T / 2, 0.40), new Vector3(sx, upperBottom, 0.14), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.52, upperBottom, 0.14), new Vector3(sx, ly, 0.40), 0.007, wire, 3));
  }

  // --- Tail: semi-elliptical tailplane, distinctive broad rounded triangular fin & tall rounded rudder ---
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.20, -2.35], [0.20, -2.35], [1.18, -2.75], [1.34, -3.02],
    [1.34, -HINGE_Z], [-1.34, -HINGE_Z], [-1.34, -3.02], [-1.18, -2.75],
  ];
  tail.add(new Mesh(slab(tailplane, 0.048), crimson));
  add(tail, new Mesh(slab(tailplane, 0.004), skyBlue), 0, -0.028, 0);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.26, 0.42, s * 0.70, 0, HINGE_Z, crimson, skyBlue, 0.04));
  }
  exterior.add(tail);

  // Broad rounded triangular vertical fin (unmistakable SSW D.III silhouette!) + small ventral fin.
  const fin: [number, number][] = [
    [-HINGE_Z, 0.14], [-2.12, 0.16], [-2.42, 0.46], [-2.78, 0.80], [-3.04, 1.02], [-HINGE_Z, 1.08],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.05), jastaBlue));
  const ventralFin: [number, number][] = [[-HINGE_Z, -0.04], [-2.48, -0.02], [-2.95, -0.26], [-HINGE_Z, -0.28]];
  exterior.add(new Mesh(sideSlab(ventralFin, 0.04), crimson));

  // Tall rounded rudder extending aft to z = 3.78 (length = 3.78 - (-1.92) = 5.70 m).
  const rudderOutline: [number, number][] = [
    [0, -0.28], [0.24, -0.24], [0.46, -0.02], [0.56, 0.30], [0.54, 0.70], [0.42, 1.02], [0.20, 1.18], [0, 1.08],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.045), tailWhite));
  for (const s of [-1, 1]) {
    const rc = balkenkreuz(0.42);
    rc.rotation.y = (s * Math.PI) / 2;
    add(rudder, rc, s * 0.025, 0.48, 0.26);
  }
  exterior.add(rudder);

  // Crisp Balkenkreuz on both sides of the Jasta blue fuselage (5 mm proud of flat side at z = 1.85).
  for (const s of [-1, 1]) {
    const fc = balkenkreuz(0.42);
    fc.rotation.y = Math.atan2(s, 0.1405);
    add(exterior, fc, s * 0.287, 0.067, 1.85);
  }

  // --- Tall V-strut undercarriage: matches spec gear.mainWheel [0.80, -1.58, -0.58] ---
  const AXLE = new Vector3(0, -1.24, -0.58);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.38, -0.44, -1.04), new Vector3(s * 0.66, AXLE.y, AXLE.z), 0.028, steel));
    exterior.add(bar(new Vector3(s * 0.38, -0.44, -0.14), new Vector3(s * 0.66, AXLE.y, AXLE.z), 0.028, steel));
    exterior.add(bar(new Vector3(s * 0.38, -0.44, -1.04), new Vector3(-s * 0.66, AXLE.y, AXLE.z), 0.008, wire, 3));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.80, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.26, 0.26, 0.11, 14).rotateZ(Math.PI / 2), crimson), s * 0.80, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.84, AXLE.y, AXLE.z), new Vector3(0.84, AXLE.y, AXLE.z), 0.030, steel));
  // Tail skid: tip matches spec gear.tail [0, -0.60, 3.22].
  exterior.add(bar(new Vector3(0, -0.18, 2.74), new Vector3(0, -0.58, 3.20), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.22, 3.12), new Vector3(0, -0.44, 3.04), 0.015, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x3a3228));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.42, 0.34);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (stackedWingHit for 2 wings + all 7 core hit zones) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 1.05, 1.05, 0.72, 0, NOSE_Y, -1.48);
  hit('pilot', 0.52, 0.84, 0.62, 0, 0.54, EYE.z + 0.12);
  hit('fuel', 0.72, 0.58, 0.62, 0, 0.06, -0.48);
  add(root, stackedWingHit('hit_wing_L', 2, 3.75, 1.50, 1.55, hitMat), -2.30, 0.35, 0.08);
  add(root, stackedWingHit('hit_wing_R', 2, 3.75, 1.50, 1.55, hitMat), 2.30, 0.35, 0.08);
  hit('tail', 2.75, 1.45, 1.40, 0, 0.42, 3.25);
  hit('fuselage', 1.0, 1.05, 4.35, 0, 0.05, 0.90);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Approximate top decking height of the circular barrel fuselage at z. */
function fuselageTop(z: number): number {
  const lerp = (z0: number, y0: number, z1: number, y1: number) => y0 + ((y1 - y0) * (z - z0)) / (z1 - z0);
  // Top flat of 12-gon sits at cy + 0.966 * ry.
  if (z < -0.60) return lerp(-1.32, 0.542, -0.60, 0.572);
  if (z < 0.35) return lerp(-0.60, 0.572, 0.35, 0.533);
  if (z < 1.45) return lerp(0.35, 0.533, 1.45, 0.437);
  if (z < 2.55) return lerp(1.45, 0.437, 2.55, 0.331);
  return lerp(2.55, 0.331, HINGE_Z, 0.235);
}
