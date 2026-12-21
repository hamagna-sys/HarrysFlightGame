import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab, stackedWingHit } from './parts';
import { balkenkreuz, buildCockpit, buildPilot, flap, wingPanel } from './biplaneParts';

/**
 * Low-poly Pfalz D.III (1917), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.40 m (upper) / 8.74 m (rigid two-spar lower),
 * length 6.95 m.
 *
 * Iconic Pfalz D.III silhouette:
 *   - Sleek shark-like Wickelrumpf (wrapped-plywood monocoque) fuselage with smooth
 *     10-sided oval cross-section, finished in signature Silbergrau (silvery-grey)
 *     lacquer with bold Jasta crimson, black, and gold-yellow nose & tail trim.
 *   - Smoothly blended lower-wing belly fillets fairing the rigid two-spar lower wing
 *     organically into the rounded fuselage belly.
 *   - Swept shark-like streamlined spinner seamlessly continuing the nose contour.
 *   - Slightly swept-back raked wingtips on both upper and lower wings, sturdy V-struts.
 *   - Unmistakable semicircular Pfalz vertical fin and rudder (no ventral fin).
 *   - Crisp German crosses on wings and Silbergrau fuselage sides.
 */

const SILBERGRAU = 0xb9c0c6; // signature silvery-grey lacquered finish
const SILVER_UNDER = 0xa2abb2; // cooler silver-grey underside
const JASTA_RED = 0xa82222; // Jasta crimson spinner, nose ring, tailplane & wheel covers
const JASTA_GOLD = 0xd6a628; // Jasta yellow-gold rear fuselage band & rudder accent
const JASTA_BLACK = 0x222428; // Jasta black fuselage stripe
const WOOD = 0x744c29;
const STEEL = 0x2b2b2b;
const METAL = 0x929699;
const BRASS = 0x9c7b3e;

/** Rudder hinge line at rear of tapered Wickelrumpf fuselage. */
const HINGE_Z = 4.08;
/** Pilot eye position: 0.32 m above cockpit decking behind the upper-wing cutout. */
const EYE = new Vector3(0, 0.81, 0.85);

const UPPER_Y = 0.88;
const WING_T = 0.068;
const LOWER_ROOT = new Vector3(0.42, -0.40, 0);
const DIHEDRAL = (2.4 * Math.PI) / 180;
const LOWER_SPAN = 3.95; // 0.42 + 3.95 * cos(2.4°) ≈ 4.37 m -> 8.74 m lower span
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

/** Smooth 10-sided oval cross-section for the Pfalz Wickelrumpf wrapped-plywood monocoque. */
function wickelStation(z: number, rx: number, ry: number, cy: number): LoftStation {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    // Start at bottom-right and go anticlockwise seen from behind (+Z).
    const a = -Math.PI / 2 + (i + 0.5) * (Math.PI / 5);
    pts.push([Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return { z, points: pts };
}

export function createPfalzDIII(): Group {
  const root = new Group();
  root.name = 'pfalz-diii';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const silbergrau = mat(SILBERGRAU, { metalness: 0.24, roughness: 0.46 });
  const silverUnder = mat(SILVER_UNDER, { metalness: 0.20, roughness: 0.52, emissive: 0x1e2226 });
  const jastaRed = mat(JASTA_RED, { roughness: 0.65 });
  const jastaGold = mat(JASTA_GOLD, { roughness: 0.65 });
  const wood = mat(WOOD, { roughness: 0.6 });
  const steel = mat(STEEL, { metalness: 0.45, roughness: 0.45 });
  const metal = mat(METAL, { metalness: 0.55, roughness: 0.36 });
  const brass = mat(BRASS, { metalness: 0.55, roughness: 0.35 });
  const exhaustMat = mat(0x3a322c, { metalness: 0.5, roughness: 0.5 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });

  // --- Sleek shark-like Wickelrumpf monocoque fuselage (Silbergrau + Jasta bands) ---
  const fuselage: LoftStation[] = [
    wickelStation(-1.92, 0.27, 0.27, NOSE_Y),
    wickelStation(-1.32, 0.43, 0.46, 0.05),
    wickelStation(-0.25, 0.47, 0.51, 0.03),
    wickelStation(0.85, 0.44, 0.47, 0.04),
    wickelStation(2.05, 0.34, 0.38, 0.06),
    wickelStation(2.65, 0.26, 0.31, 0.07),
    wickelStation(3.15, 0.20, 0.25, 0.08),
    wickelStation(3.55, 0.14, 0.20, 0.09),
    wickelStation(HINGE_Z, 0.045, 0.14, 0.10),
  ];
  // Segment 0 = crimson nose ring, 1-4 = Silbergrau, 5 = black band, 6 = gold band, 7 = crimson tail.
  const segColor = (segment: number) => {
    if (segment === 0 || segment === 7) return JASTA_RED;
    if (segment === 5) return JASTA_BLACK;
    if (segment === 6) return JASTA_GOLD;
    return SILBERGRAU;
  };
  const fuselageGeo = loft(fuselage, segColor);
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true, metalness: 0.22, roughness: 0.48 })));

  // --- Signature Pfalz smoothly blended lower-wing belly fillets ---
  for (const s of [-1, 1]) {
    const filletStation = (z: number, outX: number, topY: number, botY: number): LoftStation => {
      const innerX = s * 0.24;
      const edgeX = s * outX;
      const pts: [number, number][] = [
        [innerX, botY],
        [edgeX, botY + 0.03],
        [edgeX, topY - 0.02],
        [s * (0.24 + (outX - 0.24) * 0.52), topY + 0.06],
        [innerX, topY + 0.11],
      ];
      if (s < 0) pts.reverse();
      return { z, points: pts };
    };
    const fillet = loft(
      [
        filletStation(-0.42, 0.36, -0.36, -0.45),
        filletStation(-0.18, 0.64, -0.33, -0.45),
        filletStation(0.32, 0.68, -0.33, -0.45),
        filletStation(0.86, 0.60, -0.34, -0.44),
        filletStation(1.16, 0.34, -0.36, -0.42),
      ],
      () => SILBERGRAU,
    );
    exterior.add(new Mesh(fillet, mat(0xffffff, { vertexColors: true, metalness: 0.24, roughness: 0.46 })));
  }

  // --- Partially faired 160 hp Mercedes D.IIIa inline-6 & swept exhaust ---
  add(exterior, new Mesh(new BoxGeometry(0.18, 0.19, 0.88), steel), 0, 0.54, -1.04);
  for (let i = 0; i < 6; i++) {
    add(exterior, new Mesh(new CylinderGeometry(0.052, 0.056, 0.14, 8), steel), 0, 0.63, -1.39 + i * 0.14);
  }
  add(exterior, new Mesh(new CylinderGeometry(0.034, 0.034, 0.86, 8).rotateX(Math.PI / 2), metal), 0, 0.72, -1.04);
  // Sleek starboard exhaust pipe hugging the Silbergrau fuselage curve.
  exterior.add(bar(new Vector3(0.14, 0.60, -1.36), new Vector3(0.42, 0.46, -0.56), 0.038, exhaustMat, 6));
  exterior.add(bar(new Vector3(0.42, 0.46, -0.56), new Vector3(0.47, 0.32, 0.34), 0.040, exhaustMat, 6));
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0.47, 0.32, 0.37);
  exterior.add(exhaust);

  // --- Twin synchronised 7.92 mm Spandau LMG 08/15 nestled in sleek nose gun troughs ---
  for (const [i, x] of [[1, -0.17], [2, 0.17]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.034, 0.034, 0.88, 7).rotateX(Math.PI / 2), steel), x, 0.53, -0.94);
    add(exterior, new Mesh(new BoxGeometry(0.08, 0.10, 0.26), steel), x, 0.53, -0.38);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.53, -1.42);
    exterior.add(muzzle);
  }

  // --- Cockpit opening, leather coaming, low sleek headrest & windscreen ---
  const top = 0.487;
  const hole = new Mesh(new CircleGeometry(0.30, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, EYE.z + 0.10);
  const rim = new Mesh(new RingGeometry(0.30, 0.355, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, EYE.z + 0.10);

  // Streamlined Silbergrau dorsal headrest fairing flowing smoothly down the spine.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.12 + 0.07 * Math.min(h / 0.14, 1);
    const y0 = 0.46 - Math.max(0, z - 1.28) * 0.085;
    return {
      z,
      points: [
        [w, y0],
        [0.82 * w, y0 + 0.65 * h],
        [0.36 * w, y0 + h],
        [-0.36 * w, y0 + h],
        [-0.82 * w, y0 + 0.65 * h],
        [-w, y0],
      ],
    };
  };
  exterior.add(
    new Mesh(
      loft([deck(1.26, 0), deck(1.36, 0.14), deck(1.78, 0.10), deck(2.35, 0)], () => SILBERGRAU),
      mat(0xffffff, { vertexColors: true, metalness: 0.24, roughness: 0.46 }),
    ),
  );

  // Sleek angled windscreen ahead of pilot.
  const screen = new Mesh(
    new BoxGeometry(0.30, 0.125, 0.012),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.40;
  add(exterior, screen, 0, top + 0.072, EYE.z - 0.28);

  // --- Swept shark-like streamlined spinner (nose tip at z = -2.28) & 2-blade prop ---
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -1.96);
  propeller.userData.spin = 1;
  // Two-stage smooth streamlined spinner cone blending flush into Wickelrumpf nose (z = -1.92 to -2.28).
  add(propeller, new Mesh(new CylinderGeometry(0.15, 0.27, 0.18, 16).rotateX(-Math.PI / 2), jastaRed), 0, 0, -0.05);
  add(propeller, new Mesh(new CylinderGeometry(0.035, 0.15, 0.16, 16).rotateX(-Math.PI / 2), jastaRed), 0, 0, -0.22);
  const noseTip = new Mesh(new SphereGeometry(0.035, 10, 6), jastaRed);
  noseTip.scale.set(1, 1, 0.55);
  add(propeller, noseTip, 0, 0, -0.30);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.165, 1.15, 0.044), wood);
    blade.position.y = sign * 0.65;
    blade.rotation.y = 0.25 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.23, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Upper wing: 9.40 m span (±4.70 m), slightly swept-back raked wingtips, Silbergrau ---
  const upper = new Group();
  upper.position.y = UPPER_Y;
  const upperOutline: [number, number][] = [
    [-4.24, 0.58], [4.24, 0.58], [4.58, 0.38], [4.70, 0.08], [4.62, -0.48],
    [2.48, -0.48], [2.48, -0.86],
    [0.54, -0.86], [0.34, -0.44], [-0.34, -0.44], [-0.54, -0.86],
    [-2.48, -0.86], [-2.48, -0.48],
    [-4.62, -0.48], [-4.70, 0.08], [-4.58, 0.38],
  ];
  wingPanel(upper, upperOutline, WING_T, silbergrau, silverUnder);
  // Flush recessed Teeves & Braun radiator slightly starboard on the upper wing.
  add(upper, new Mesh(new BoxGeometry(0.38, WING_T + 0.016, 0.38), brass), 0.28, 0.002, -0.10);
  add(upper, new Mesh(new BoxGeometry(0.44, WING_T + 0.010, 0.44), metal), 0.28, 0.0, -0.10);

  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 2.08, 0.38, s * 3.52, 0, 0.48, silbergrau, silverUnder));
    const topCross = balkenkreuz(0.96);
    topCross.rotation.x = -Math.PI / 2;
    add(upper, topCross, s * 3.55, WING_T / 2 + 0.005, 0.02);
  }
  exterior.add(upper);

  // --- Rigid two-spar lower wing: 8.74 m span (±4.37 m), raked tips, Silbergrau ---
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT.x, LOWER_ROOT.y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_SPAN;
    const outline: [number, number][] = [
      [0, 0.26], [s * (L - 0.36), 0.26], [s * (L - 0.08), 0.08], [s * L, -0.16], [s * (L - 0.14), -0.92], [0, -0.96],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, silbergrau, silverUnder);
    const botCross = balkenkreuz(0.78);
    botCross.rotation.x = Math.PI / 2;
    add(half, botCross, s * (L - 0.92), UNDER_Y, 0.34);
    exterior.add(half);
  }

  // --- Sturdy two-spar V-struts, splayed cabane struts & rigging wires ---
  const lowerY = (x: number) => LOWER_ROOT.y + (Math.abs(x) - LOWER_ROOT.x) * Math.tan(DIHEDRAL) + WING_T / 2;
  const upperBottom = UPPER_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    // Splayed steel cabane struts.
    exterior.add(bar(new Vector3(s * 0.38, 0.42, -0.76), new Vector3(s * 0.56, upperBottom, -0.36), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.38, 0.42, 0.04), new Vector3(s * 0.56, upperBottom, 0.46), 0.022, steel));
    exterior.add(bar(new Vector3(s * 0.38, 0.42, -0.76), new Vector3(s * 0.56, upperBottom, 0.46), 0.015, steel));
    // Sturdy Pfalz V-struts with reinforced two-spar lower foot bracket.
    const sx = s * 2.94;
    const ly = lowerY(sx);
    const frontFoot = new Vector3(sx, ly, 0.18);
    const rearFoot = new Vector3(sx, ly, 0.46);
    exterior.add(bar(frontFoot, new Vector3(sx, upperBottom, -0.36), 0.032, steel));
    exterior.add(bar(rearFoot, new Vector3(sx, upperBottom, 0.54), 0.032, steel));
    exterior.add(bar(frontFoot, rearFoot, 0.024, steel)); // rigid lower tie-foot spanning both spars
    // Flying & landing bracing wires.
    exterior.add(bar(new Vector3(s * 0.48, -0.38, 0.18), new Vector3(sx, upperBottom, -0.36), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.48, -0.38, 0.46), new Vector3(sx, upperBottom, 0.54), 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.56, upperBottom, -0.36), frontFoot, 0.007, wire, 3));
    exterior.add(bar(new Vector3(s * 0.56, upperBottom, 0.46), rearFoot, 0.007, wire, 3));
  }

  // --- Iconic Pfalz tail: flat-topped tailplane + semicircular fin & rudder ---
  const tail = new Group();
  tail.position.set(0, 0.16, 0);
  const tailplane: [number, number][] = [
    [-0.22, -2.98], [0.22, -2.98], [1.18, -3.44], [1.44, -3.76],
    [1.44, -4.04], [-1.44, -4.04], [-1.44, -3.76], [-1.18, -3.44],
  ];
  tail.add(new Mesh(slab(tailplane, 0.048), jastaRed));
  add(tail, new Mesh(slab(tailplane, 0.004), silverUnder), 0, -0.027, 0);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.36, 0.44, s * 0.75, 0, 4.04, jastaRed, silverUnder, 0.04));
  }
  exterior.add(tail);

  // Classic Pfalz semicircular dorsal fin (smooth circular arc up to HINGE_Z, no bulky ventral fin).
  const fin: [number, number][] = [
    [-HINGE_Z, 0.14],
    [-3.00, 0.16],
    [-3.14, 0.40],
    [-3.36, 0.64],
    [-3.64, 0.84],
    [-3.88, 0.94],
    [-HINGE_Z, 0.97],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.048), jastaRed));

  // Matching semicircular Pfalz rudder extending aft to z = 4.08 + 0.59 = 4.67 m (total length = 6.95 m).
  const rudderOutline: [number, number][] = [
    [0, -0.14],
    [0.24, -0.10],
    [0.46, 0.06],
    [0.57, 0.28],
    [0.59, 0.54],
    [0.50, 0.78],
    [0.32, 0.96],
    [0.12, 1.02],
    [0, 0.97],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.044), jastaGold));
  exterior.add(rudder);

  // Crisp German crosses on the Silbergrau fuselage sides (ahead of the Jasta black/gold tail bands).
  for (const s of [-1, 1]) {
    const c = balkenkreuz(0.46);
    c.rotation.y = Math.atan2(s, 0.10);
    add(exterior, c, s * 0.348, 0.06, 2.02);
  }

  // --- Sturdy fixed undercarriage: matches spec.gear.mainWheel [0.80, -1.48, -0.58] ---
  const AXLE = new Vector3(0, -1.14, -0.58);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.36, -0.44, -1.04), new Vector3(s * 0.66, AXLE.y, AXLE.z), 0.027, steel));
    exterior.add(bar(new Vector3(s * 0.36, -0.44, -0.18), new Vector3(s * 0.66, AXLE.y, AXLE.z), 0.027, steel));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.80, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.26, 0.26, 0.11, 14).rotateZ(Math.PI / 2), jastaRed), s * 0.80, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.83, AXLE.y, AXLE.z), new Vector3(0.83, AXLE.y, AXLE.z), 0.032, steel));
  // Tail skid: tip bottom at y = -0.55 m, matches spec.gear.tail [0, -0.55, 3.98].
  exterior.add(bar(new Vector3(0, -0.10, 3.42), new Vector3(0, -0.53, 3.98), 0.022, wood));
  exterior.add(bar(new Vector3(0, -0.18, 3.84), new Vector3(0, -0.40, 3.78), 0.015, steel));

  // --- Pilot, cockpit interior & eye ---
  exterior.add(buildPilot(EYE, 0x38322a));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.40, 0.38);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- All 7 core hit zones (stackedWingHit for biplane wings) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.90, 0.94, 1.12, 0, 0.07, -1.28);
  hit('pilot', 0.50, 0.78, 0.60, 0, 0.52, EYE.z + 0.10);
  hit('fuel', 0.70, 0.55, 0.60, 0, 0.04, 0.16);
  add(root, stackedWingHit('hit_wing_L', 2, 4.30, 1.48, 1.65, hitMat), -2.55, 0.26, 0.10);
  add(root, stackedWingHit('hit_wing_R', 2, 4.30, 1.48, 1.65, hitMat), 2.55, 0.26, 0.10);
  hit('tail', 2.95, 1.28, 1.40, 0, 0.36, 4.05);
  hit('fuselage', 0.92, 0.94, 4.75, 0, 0.04, 1.38);

  root.add(exterior, cockpit, eye);
  return root;
}
