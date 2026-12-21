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
  PlaneGeometry,
  RingGeometry,
  Vector3,
} from 'three';
import { add, bar, loft, type LoftStation, mat, named, sideSlab, slab, stackedWingHit } from './parts';
import { balkenkreuz, buildCockpit, buildGunnerRing, buildPilot, flap, wingPanel } from './biplaneParts';

/**
 * Low-poly LFG Roland C.II "Walfisch" (1916), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 10.30 m (±5.15 m upper, ±4.95 m lower), length 7.70 m
 * (-2.54 m spinner tip to +5.16 m rudder trailing edge).
 *
 * Iconic silhouette:
 *   - Unmistakable "Walfisch" (Whale) ultra-deep, plump, fish-like oval Wickelrumpf
 *     wrapped-plywood monocoque fuselage filling the ENTIRE vertical gap between the lower
 *     wing and upper wing — the upper wing attaches DIRECTLY onto the top spine of the deep
 *     fuselage with NO cabane struts!
 *   - Signature rectangular side celluloid cabin windows framed along both deep flanks below
 *     the crew cockpits so pilot and observer could see downward.
 *   - Classic pale sky-blue / Silbergrau whale finish with menacing nose shark-mouth & eye,
 *     pointed brushed-metal spinner, exposed 160 hp Mercedes D.III inline-6 cylinders, tall
 *     chimney exhaust, flush side ear-radiators, clean single-bay struts, raised rear
 *     Parabellum ring (`gunner_1`, `gun_ring_1`, `gun_pivot_1`), tall triangular fin & rounded
 *     rudder, and crisp German crosses.
 */

const WHALE_BLUE = 0x9cb8c9; // classic pale sky-blue / Silbergrau monocoque hull
const WHALE_UNDER = 0x85a1b3; // shaded whale belly & undersides
const WING_SKY = 0xa9c3d1; // pale sky-blue upper wings & tailplane
const NOSE_METAL = 0x7e8a92; // brushed aluminium nose cowling & pointed spinner
const RUDDER_CREAM = 0xe5e1d4; // warm off-white rudder (distinct from Balkenkreuz white 0xf1efe8)
const MOUTH_RED = 0x8c201e; // painted Walfisch shark-mouth interior
const TOOTH_WHITE = 0xeae6da; // painted Walfisch shark teeth
const RADIATOR_BRASS = 0x9c7b42;
const WOOD = 0x704a28;
const PROP_WOOD = 0x5c361a;
const STEEL = 0x2b2d30;
const ALUMINIUM = 0xa4acb2;
const EXHAUST = 0x3e352e;

const HINGE_Z = 4.46;
/** Pilot eye position seated high in the upper-wing centre-section cutout on the whale's spine. */
const EYE = new Vector3(0, 1.22, 0.16);

const UPPER_Y = 0.96;
const LOWER_Y = -0.46;
const WING_T = 0.068;
const DIHEDRAL = (1.5 * Math.PI) / 180;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.10;

/**
 * 12-point plump oval Wickelrumpf ("Walfisch") fuselage cross-section (anticlockwise seen from +Z).
 * Edges 0, 10, 11 face downward (belly); edges 4, 5, 6 form the curved upper spine.
 */
function whaleStation(z: number, rx: number, yBot: number, yTop: number): LoftStation {
  const cy = (yBot + yTop) * 0.5;
  const ry = (yTop - yBot) * 0.5;
  const pts: [number, number][] = [];
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + (i + 0.5) * (Math.PI / 6);
    // Subtle plumpness on flanks and sleek crown toward top spine.
    const xScale = Math.sin(a) > 0.4 ? 0.94 : 1.0;
    pts.push([Math.cos(a) * rx * xScale, cy + Math.sin(a) * ry]);
  }
  return { z, points: pts };
}

export function createRolandCII(): Group {
  const root = new Group();
  root.name = 'roland-cii';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const whaleBlue = mat(WHALE_BLUE, { roughness: 0.62 });
  const whaleUnder = mat(WHALE_UNDER, { emissive: 0x1d252b });
  const wingSky = mat(WING_SKY, { roughness: 0.68 });
  const noseMetal = mat(NOSE_METAL, { metalness: 0.52, roughness: 0.42 });
  const rudderCream = mat(RUDDER_CREAM, { roughness: 0.72 });
  const mouthRed = mat(MOUTH_RED, { roughness: 0.72 });
  const toothWhite = mat(TOOTH_WHITE, { roughness: 0.78 });
  const radiatorMat = mat(RADIATOR_BRASS, { metalness: 0.5, roughness: 0.44 });
  const wood = mat(WOOD, { roughness: 0.62 });
  const propWood = mat(PROP_WOOD, { roughness: 0.48 });
  const steel = mat(STEEL, { metalness: 0.48, roughness: 0.46 });
  const aluminium = mat(ALUMINIUM, { metalness: 0.65, roughness: 0.36 });
  const exhaustMat = mat(EXHAUST, { metalness: 0.5, roughness: 0.62 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.52 });

  // -------------------------------------------------------------------------
  // 1. ULTRA-DEEP PLUMP "WALFISCH" WICKELRUMPF MONOCOQUE FUSELAGE
  //    Fills the ENTIRE vertical gap from lower wing (y=-0.46) to upper wing (y=+0.96)!
  // -------------------------------------------------------------------------
  const hullDefs: [z: number, rx: number, yBot: number, yTop: number][] = [
    [-2.18, 0.24, -0.14, 0.34], // nose bulkhead behind pointed spinner
    [-1.48, 0.45, -0.44, 0.68], // swelling rapidly over Mercedes engine
    [-0.78, 0.54, -0.56, 0.94], // rises right up to meet upper wing LE directly!
    [0.08, 0.56, -0.58, 0.96], // peak whale fullness directly supporting upper wing
    [0.58, 0.54, -0.54, 0.95], // flat dorsal crown around pilot cockpit coaming
    [1.10, 0.49, -0.48, 0.86], // gunner pulpit station
    [1.96, 0.39, -0.34, 0.65], // graceful whale taper aft
    [3.18, 0.23, -0.16, 0.44],
    [HINGE_Z, 0.045, -0.02, 0.28], // vertical knife-edge at rudder hinge
  ];
  const fuselage: LoftStation[] = hullDefs.map(([z, rx, yBot, yTop]) => whaleStation(z, rx, yBot, yTop));
  const fuselageGeo = loft(fuselage, (segment, edge) => {
    if (segment === 0) return NOSE_METAL;
    const isBelly = edge === 0 || edge === 10 || edge === 11;
    return isBelly ? WHALE_UNDER : WHALE_BLUE;
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true, roughness: 0.62 })));

  /** Interpolate whale fuselage flank X and slope at any z along hullDefs. */
  const hullAt = (z: number) => {
    for (let i = 0; i < hullDefs.length - 1; i++) {
      const [z0, rx0, b0, t0] = hullDefs[i];
      const [z1, rx1, b1, t1] = hullDefs[i + 1];
      if (z >= z0 && z <= z1) {
        const u = (z - z0) / (z1 - z0);
        const rx = rx0 + u * (rx1 - rx0);
        const slope = (rx0 - rx1) / (z1 - z0); // positive when narrowing toward +Z
        const yBot = b0 + u * (b1 - b0);
        const yTop = t0 + u * (t1 - t0);
        // 12-gon flat side face lies at rx * cos(pi/12) ≈ 0.966 * rx.
        return { xWall: rx * Math.cos(Math.PI / 12), slope: slope * Math.cos(Math.PI / 12), yBot, yTop };
      }
    }
    return { xWall: 0.52, slope: 0, yBot: -0.5, yTop: 0.9 };
  };

  // -------------------------------------------------------------------------
  // 2. SIGNATURE RECTANGULAR SIDE CELLULOID CABIN WINDOWS ALONG DEEP FLANKS!
  // -------------------------------------------------------------------------
  const windowGlass = mat(0x2d4a5e, { metalness: 0.55, roughness: 0.14 });
  const windowHighlight = mat(0x8ec4db, { transparent: true, opacity: 0.42, metalness: 0.5, roughness: 0.1 });
  const windowFrame = mat(0x3a3228, { roughness: 0.72 });
  // Three signature rectangular panes per flank (forward pilot pane + centre + aft observer pane).
  const windowSpecs: [z: number, w: number, h: number, y: number][] = [
    [-0.18, 0.42, 0.30, 0.34],
    [0.38, 0.46, 0.32, 0.32],
    [0.98, 0.42, 0.28, 0.28],
  ];
  for (const s of [-1, 1]) {
    for (const [wz, ww, wh, wy] of windowSpecs) {
      const h = hullAt(wz);
      const win = new Group();
      // Frame slightly proud of the deep curved flank so windows read cleanly from every angle.
      win.position.set(s * (h.xWall + 0.016), wy, wz);
      win.rotation.y = Math.atan2(s, h.slope);
      // Outer dark rectangular bezel frame.
      win.add(new Mesh(new BoxGeometry(ww + 0.048, wh + 0.048, 0.016), windowFrame));
      // Deep tinted cabin interior pane + glossy pale-blue celluloid sheen.
      add(win, new Mesh(new PlaneGeometry(ww, wh), windowGlass), 0, 0, 0.011);
      add(win, new Mesh(new PlaneGeometry(ww - 0.02, wh - 0.02), windowHighlight), 0, 0, 0.014);
      // Subtle vertical muntin bar across wide centre pane.
      if (ww > 0.44) add(win, new Mesh(new BoxGeometry(0.022, wh, 0.018), windowFrame), 0, 0, 0.010);
      exterior.add(win);
    }
  }

  // Flush side ear-radiators on the lower forward flanks (classic Roland C.II detail).
  for (const s of [-1, 1]) {
    const rad = hullAt(-0.98);
    const rBox = new Mesh(new BoxGeometry(0.05, 0.34, 0.32), radiatorMat);
    rBox.rotation.y = Math.atan2(s, rad.slope) - (s * Math.PI) / 2;
    add(exterior, rBox, s * (rad.xWall + 0.012), -0.08, -0.98);
  }

  // Painted Walfisch ("Whale") menacing shark-mouth & eye on both plump nose flanks!
  for (const s of [-1, 1]) {
    const nh = hullAt(-1.62);
    const art = new Group();
    art.position.set(s * (nh.xWall + 0.018), 0.02, -1.62);
    art.rotation.y = Math.atan2(s, nh.slope);
    // Bold red open whale/shark mouth wedge.
    add(art, new Mesh(new PlaneGeometry(0.56, 0.16), mouthRed), 0, -0.10, 0.004);
    // Crisp white teeth row along mouth.
    for (let t = -2; t <= 2; t++) {
      add(art, new Mesh(new PlaneGeometry(0.055, 0.075), toothWhite), t * 0.10, -0.07, 0.008);
    }
    // Menacing painted whale eye above mouth.
    add(art, new Mesh(new CircleGeometry(0.072, 12), toothWhite), s * -0.06, 0.12, 0.006);
    add(art, new Mesh(new CircleGeometry(0.036, 10), mat(0x161616)), s * -0.08, 0.12, 0.010);
    exterior.add(art);
  }

  // -------------------------------------------------------------------------
  // 3. PILOT COCKPIT (HIGH ON WHALE SPINE) & RAISED REAR PARABELLUM RING
  // -------------------------------------------------------------------------
  const pilotTopY = 0.948;
  const pilotHole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  pilotHole.rotation.x = -Math.PI / 2;
  add(exterior, pilotHole, 0, pilotTopY, EYE.z + 0.08);
  const pilotRim = new Mesh(new RingGeometry(0.28, 0.34, 14), leather);
  pilotRim.rotation.x = -Math.PI / 2;
  add(exterior, pilotRim, 0, pilotTopY + 0.005, EYE.z + 0.08);
  // Small angled windscreen ahead of pilot's eyes.
  const screen = new Mesh(
    new BoxGeometry(0.32, 0.14, 0.01),
    mat(0xbfd6de, { transparent: true, opacity: 0.36, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.36;
  add(exterior, screen, 0, pilotTopY + 0.09, EYE.z - 0.24);

  // Raised rear Parabellum MG 14 ring (`gunner_1`, `gun_ring_1`, `gun_pivot_1`).
  const gunnerZ = 1.06;
  add(exterior, new Mesh(new CylinderGeometry(0.37, 0.41, 0.16, 14), whaleBlue), 0, 0.82, gunnerZ);
  // Dark interior cockpit well inside the gunner ring so the gunner stands inside an open turret.
  const turretWell = new Mesh(new CircleGeometry(0.34, 14), mat(0x151310));
  turretWell.rotation.x = -Math.PI / 2;
  add(exterior, turretWell, 0, 0.901, gunnerZ);
  const rearTurret = buildGunnerRing({
    index: 1,
    position: new Vector3(0, 0.903, gunnerZ),
    facing: 'rear',
    label: 'Rear Gunner',
    yawHalfArc: 140,
    pitchMin: -25,
    pitchMax: 82,
    ringRadius: 0.37,
    jacket: 0x3b3e36,
    steel,
  });
  exterior.add(rearTurret.visual);
  root.add(rearTurret.anchor);

  // -------------------------------------------------------------------------
  // 4. EXPOSED 160 HP MERCEDES D.III, CHIMNEY EXHAUST, SPANDAU & POINTED SPINNER
  // -------------------------------------------------------------------------
  // Upright 6-cylinder Mercedes engine heads peeking out of the forward sloping whale spine.
  add(exterior, new Mesh(new BoxGeometry(0.18, 0.16, 0.96), steel), 0, 0.72, -1.36);
  add(exterior, new Mesh(new CylinderGeometry(0.042, 0.042, 0.92, 8).rotateX(Math.PI / 2), aluminium), 0, 0.81, -1.36);
  for (let c = 0; c < 6; c++) {
    const cz = -1.74 + c * 0.155;
    add(exterior, new Mesh(new CylinderGeometry(0.056, 0.060, 0.15, 8), steel), 0, 0.66, cz);
    exterior.add(bar(new Vector3(0.08, 0.68, cz), new Vector3(0.28, 0.72, cz + 0.05), 0.017, exhaustMat, 5));
  }
  // Swept starboard chimney exhaust pipe rising clear over the upper wing!
  exterior.add(bar(new Vector3(0.28, 0.72, -1.72), new Vector3(0.31, 0.76, -0.94), 0.036, exhaustMat, 7));
  exterior.add(bar(new Vector3(0.31, 0.76, -0.94), new Vector3(0.42, 1.24, -0.74), 0.040, exhaustMat, 7));
  const exhaust = named(new Object3D(), 'exhaust_1');
  exhaust.position.set(0.42, 1.26, -0.72);
  exterior.add(exhaust);

  // Forward synchronised 7.92 mm LMG 08/15 Spandau mounted along the upper port whale decking.
  add(exterior, new Mesh(new CylinderGeometry(0.032, 0.032, 0.94, 8).rotateX(Math.PI / 2), steel), -0.22, 0.78, -1.16);
  add(exterior, new Mesh(new BoxGeometry(0.076, 0.095, 0.28), steel), -0.22, 0.79, -0.60);
  const muzzle = named(new Object3D(), 'muzzle_mg_1');
  muzzle.position.set(-0.22, 0.78, -1.68);
  exterior.add(muzzle);

  // Pointed brushed-aluminium spinner & 2-blade wooden propeller (tip at z = -2.54 exact).
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y, -2.26);
  propeller.userData.spin = -1;
  // Cone length 0.38 centred at local z = -0.09 -> front tip at -2.26 - 0.09 - 0.19 = -2.54 exact.
  add(propeller, new Mesh(new CylinderGeometry(0.022, 0.24, 0.38, 14).rotateX(-Math.PI / 2), noseMetal), 0, 0, -0.09);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.18, 1.20, 0.046), propWood);
    blade.position.y = sign * 0.67;
    blade.rotation.y = 0.25 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.27, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // Four 12.5 kg light bombs tucked neatly under the whale's belly.
  for (const bx of [-0.22, -0.075, 0.075, 0.22]) {
    add(exterior, new Mesh(new CylinderGeometry(0.038, 0.018, 0.36, 7).rotateX(Math.PI / 2), steel), bx, -0.61, 0.04);
  }

  // -------------------------------------------------------------------------
  // 5. UPPER WING ATTACHED DIRECTLY TO WHALE SPINE (NO CABANE STRUTS! 10.30 m -> ±5.15 m)
  // -------------------------------------------------------------------------
  const HALF_SPAN = 5.15;
  // Deep central rear cutout framing the pilot cockpit so the upper wing seats directly onto the fuselage spine.
  const upperOutline: [number, number][] = [
    [-HALF_SPAN + 0.26, 0.80],
    [HALF_SPAN - 0.26, 0.80],
    [HALF_SPAN, 0.46],
    [HALF_SPAN - 0.08, -0.34],
    [HALF_SPAN - 1.88, -0.34],
    [HALF_SPAN - 1.88, -0.74],
    [0.56, -0.74],
    [0.44, 0.24],
    [-0.44, 0.24],
    [-0.56, -0.74],
    [-HALF_SPAN + 1.88, -0.74],
    [-HALF_SPAN + 1.88, -0.34],
    [-HALF_SPAN + 0.08, -0.34],
    [-HALF_SPAN, 0.46],
  ];
  const upper = new Group();
  upper.position.set(0, UPPER_Y, 0);
  wingPanel(upper, upperOutline, WING_T, wingSky, whaleUnder);
  for (const s of [-1, 1]) {
    upper.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.76, 0.40, s * (HALF_SPAN - 0.98), 0, 0.34, wingSky, whaleUnder, 0.05));
    const cross = balkenkreuz(0.94);
    cross.rotation.x = -Math.PI / 2;
    add(upper, cross, s * (HALF_SPAN - 1.12), WING_T / 2 + 0.005, -0.06);
  }
  exterior.add(upper);

  // Lower wings (~9.90 m span -> ±4.95 m, attached directly to the whale's lower belly flanks).
  const LOWER_ROOT_X = 0.46;
  const LOWER_HALF_L = 4.49; // 0.46 + 4.49 = 4.95 m
  for (const s of [-1, 1]) {
    const half = new Group();
    half.position.set(s * LOWER_ROOT_X, LOWER_Y, 0);
    half.rotation.z = s * DIHEDRAL;
    const L = LOWER_HALF_L;
    const outline: [number, number][] = [
      [0, 0.56],
      [s * (L - 0.24), 0.56],
      [s * L, 0.24],
      [s * (L - 0.08), -0.84],
      [0, -0.84],
    ];
    if (s < 0) outline.reverse();
    wingPanel(half, outline, WING_T, wingSky, whaleUnder);
    const cross = balkenkreuz(0.84);
    cross.rotation.x = Math.PI / 2;
    add(half, cross, s * (L - 1.02), UNDER_Y, 0.14);
    exterior.add(half);
  }

  // --- CLEAN SINGLE-BAY INTERPLANE STRUTS ONLY (ZERO CABANE STRUTS!) ---
  const lowerYAt = (x: number) => LOWER_Y + (Math.abs(x) - LOWER_ROOT_X) * Math.tan(DIHEDRAL) + WING_T / 2;
  const uy = UPPER_Y - WING_T / 2;
  for (const s of [-1, 1]) {
    const sx = s * 3.18;
    const ly = lowerYAt(sx);
    const rootLy = lowerYAt(0.56);
    // Clean single pair of streamlined wooden interplane struts per side.
    exterior.add(bar(new Vector3(sx, ly, -0.34), new Vector3(sx, uy, -0.46), 0.032, wood));
    exterior.add(bar(new Vector3(sx, ly, 0.52), new Vector3(sx, uy, 0.36), 0.032, wood));
    // Clean single-bay flying & landing wires anchored directly into the deep whale fuselage roots!
    exterior.add(bar(new Vector3(s * 0.54, rootLy, -0.34), new Vector3(sx, uy, -0.46), 0.008, wire, 3));
    exterior.add(bar(new Vector3(s * 0.54, uy, -0.46), new Vector3(sx, ly, -0.34), 0.008, wire, 3));
    exterior.add(bar(new Vector3(s * 0.54, rootLy, 0.52), new Vector3(sx, uy, 0.36), 0.008, wire, 3));
    exterior.add(bar(new Vector3(s * 0.54, uy, 0.36), new Vector3(sx, ly, 0.52), 0.008, wire, 3));
    exterior.add(bar(new Vector3(sx, ly, -0.34), new Vector3(sx, uy, 0.36), 0.006, wire, 3));
    exterior.add(bar(new Vector3(sx, ly, 0.52), new Vector3(sx, uy, -0.46), 0.006, wire, 3));
  }

  // -------------------------------------------------------------------------
  // 6. TAIL: STREAMLINED TAILPLANE + TALL TRIANGULAR FIN + ROUNDED RUDDER
  // -------------------------------------------------------------------------
  const tail = new Group();
  tail.position.set(0, 0.24, 0);
  const tailplane: [number, number][] = [
    [-0.22, -3.44],
    [0.22, -3.44],
    [1.38, -3.92],
    [1.50, -4.22],
    [1.50, -HINGE_Z],
    [-1.50, -HINGE_Z],
    [-1.50, -4.22],
    [-1.38, -3.92],
  ];
  tail.add(new Mesh(slab(tailplane, 0.048), wingSky));
  add(tail, new Mesh(slab(tailplane, 0.004), whaleUnder), 0, -0.027, 0);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.42, 0.48, s * 0.76, 0, HINGE_Z, wingSky, whaleUnder, 0.04));
  }
  exterior.add(tail);

  // Tall triangular vertical fin integrated smoothly with the whale spine.
  const fin: [number, number][] = [
    [-HINGE_Z, 0.22],
    [-3.18, 0.40],
    [-3.78, 0.84],
    [-4.24, 1.24],
    [-HINGE_Z, 1.28],
  ];
  exterior.add(new Mesh(sideSlab(fin, 0.052), whaleBlue));

  // Broad rounded Roland rudder extending aft to z = 5.16 (length = 7.70 m exact).
  const rudderOutline: [number, number][] = [
    [0, -0.04],
    [0.40, -0.02],
    [0.64, 0.26],
    [0.70, 0.68],
    [0.58, 1.10],
    [0.32, 1.32],
    [0, 1.28],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  rudder.add(new Mesh(sideSlab(rudderOutline.map(([a, u]) => [-a, u]), 0.044), rudderCream));
  for (const s of [-1, 1]) {
    const rc = balkenkreuz(0.46);
    rc.rotation.y = (s * Math.PI) / 2;
    add(rudder, rc, s * 0.025, 0.66, 0.34);
  }
  exterior.add(rudder);

  // Fuselage side Balkenkreuz markings on the pale blue whale flanks aft of the gunner.
  const fCrossZ = 2.38;
  const fHull = hullAt(fCrossZ);
  for (const s of [-1, 1]) {
    const fc = balkenkreuz(0.56);
    fc.rotation.y = Math.atan2(s, fHull.slope);
    add(exterior, fc, s * (fHull.xWall + 0.016), 0.16, fCrossZ);
  }

  // -------------------------------------------------------------------------
  // 7. UNDERCARRIAGE: matches spec gear.mainWheel [0.88, -1.54, -0.72]
  // -------------------------------------------------------------------------
  const AXLE = new Vector3(0, -1.20, -0.72);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.42, -0.50, -1.22), new Vector3(s * 0.74, AXLE.y, AXLE.z), 0.030, steel));
    exterior.add(bar(new Vector3(s * 0.42, -0.52, -0.22), new Vector3(s * 0.74, AXLE.y, AXLE.z), 0.030, steel));
    // Wheel radius 0.34 -> bottom at -1.20 - 0.34 = -1.54 exact.
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.88, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.11, 14).rotateZ(Math.PI / 2), whaleBlue), s * 0.88, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.92, AXLE.y, AXLE.z), new Vector3(0.92, AXLE.y, AXLE.z), 0.030, steel));
  exterior.add(bar(new Vector3(-0.42, -0.50, -1.22), new Vector3(0.74, AXLE.y, AXLE.z), 0.007, wire, 3));
  exterior.add(bar(new Vector3(0.42, -0.50, -1.22), new Vector3(-0.74, AXLE.y, AXLE.z), 0.007, wire, 3));

  // Tail skid: matches spec gear.tail [0, -0.56, 4.30].
  exterior.add(bar(new Vector3(0, -0.08, 3.84), new Vector3(0, -0.54, 4.30), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.04, 4.34), new Vector3(0, -0.36, 4.16), 0.016, steel));

  // -------------------------------------------------------------------------
  // 8. PILOT, COCKPIT INTERIOR & EYE
  // -------------------------------------------------------------------------
  exterior.add(buildPilot(EYE, 0x3b3e36));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.44, 0.68);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // -------------------------------------------------------------------------
  // 9. ALL 8 HIT ZONES (7 core zones with stackedWingHit + hit_gunner)
  // -------------------------------------------------------------------------
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.96, 1.15, 1.28, 0, 0.14, -1.58);
  hit('pilot', 0.56, 0.86, 0.64, 0, 0.92, EYE.z + 0.06);
  hit('gunner', 0.64, 0.96, 0.78, 0, 0.86, gunnerZ);
  hit('fuel', 0.86, 0.64, 0.68, 0, 0.12, -0.68);
  add(root, stackedWingHit('hit_wing_L', 2, 4.70, 1.56, 1.72, hitMat), -2.80, 0.25, 0.02);
  add(root, stackedWingHit('hit_wing_R', 2, 4.70, 1.56, 1.72, hitMat), 2.80, 0.25, 0.02);
  hit('tail', 3.08, 1.48, 1.45, 0, 0.54, 4.46);
  hit('fuselage', 1.10, 1.48, 5.50, 0, 0.18, 1.32);

  root.add(exterior, cockpit, eye);
  return root;
}
