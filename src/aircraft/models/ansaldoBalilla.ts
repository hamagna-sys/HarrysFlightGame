import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Ansaldo A.1 Balilla (1918), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 7.68 m (±3.84 m upper / ±3.38 m lower), length 6.84 m.
 * Compact, fast Italian thoroughbred interceptor powered by the 220 hp SPA 6A inline-6:
 *   - Sleek varnished warm-birch plywood fuselage transitioning from rectangular
 *     forward to a sharp inverted-triangle cross-section tapering to a narrow tail keel
 *   - Tall flat vertical-slat nose radiator with prominent brass header cap
 *   - Long horizontal side exhaust manifolds running along both engine flanks
 *   - Compact single-bay wings with slight sweepback and clear-doped cream linen
 *   - Bold dark crimson & racing-green nose cowling accents
 *   - Crisp Italian green-white-red roundels, classic WW1 Italian under-wing
 *     tricolour bands, and green-white-red vertical rudder stripes
 */

const PLYWOOD = 0xc29356; // warm varnished birch plywood fuselage
const PLY_SHADE = 0xa97b42; // shaded lower plywood bevels / keel
const CREAM = 0xdfd4b4; // clear-doped cream-linen wings & tailplane
const CREAM_UNDER = 0xd2c6a4; // cream linen underside
const COWL_CRIMSON = 0x7c181a; // bold dark crimson nose cowling accent (distinct from ITA_RED)
const COWL_GREEN = 0x244f2e; // dark Italian racing green cowl trim (distinct from ITA_GREEN)
const METAL = 0x939892; // brushed aluminium engine side panels & radiator frame
const WOOD = 0x6f4926; // dark varnished mahogany propeller & spruce struts
const STEEL = 0x2b2b2b;
const ITA_GREEN = 0x1c7a38;
const ITA_WHITE = 0xf2f0e8;
const ITA_RED = 0xc82626;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 3.94;
/** Pilot eye position: seated cleanly inside the cockpit decking behind the upper wing cutout. */
const EYE = new Vector3(0, 0.80, 0.96);

const UPPER_Y = 0.86;
const LOWER_Y = -0.42;
const WING_T = 0.066;
const UPPER_DIHEDRAL = (2.0 * Math.PI) / 180;
const LOWER_DIHEDRAL = (2.5 * Math.PI) / 180;
const CENTRE_HALF = 0.48;
/** 0.48 + 3.362 * cos(2.0°) ≈ 3.840 m -> 7.68 m upper wingspan. */
const UPPER_OUTER = 3.362;
const LOWER_ROOT_X = 0.40;
/** 0.40 + 2.983 * cos(2.5°) ≈ 3.380 m -> 6.76 m lower wingspan. */
const LOWER_OUTER = 2.983;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.05;

/**
 * Ansaldo fuselage cross-section (8 vertices, anticlockwise seen from +Z).
 * Transitions smoothly from rounded-rectangular forward (`hwBot ≈ 0.78 * hwTop`)
 * to a sharp inverted-triangle rear fuselage (`hwBot -> 0.015`, flat upper deck
 * tapering down to a razor-sharp bottom keel).
 */
function ansaldoStation(
  z: number,
  hwTop: number,
  hwMid: number,
  hwBot: number,
  bottom: number,
  top: number,
): LoftStation {
  const h = top - bottom;
  return {
    z,
    points: [
      [hwBot, bottom],
      [hwMid, bottom + 0.24 * h],
      [hwTop, top - 0.18 * h],
      [0.62 * hwTop, top],
      [-0.62 * hwTop, top],
      [-hwTop, top - 0.18 * h],
      [-hwMid, bottom + 0.24 * h],
      [-hwBot, bottom],
    ],
  };
}

export function createAnsaldoBalilla(): Group {
  const root = new Group();
  root.name = 'ansaldo-balilla';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const cream = mat(CREAM);
  const creamUnder = mat(CREAM_UNDER, { emissive: 0x353126 });
  const cowlCrimson = mat(COWL_CRIMSON, { roughness: 0.55 });
  const metal = mat(METAL, { metalness: 0.48, roughness: 0.42 });
  const wood = mat(WOOD, { roughness: 0.58 });
  const steel = mat(STEEL, { metalness: 0.42, roughness: 0.48 });
  const exhaustMat = mat(0x3a322c, { metalness: 0.52, roughness: 0.5 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const wire = mat(0x1c1c1c, { metalness: 0.5 });
  const itaGreen = mat(ITA_GREEN);
  const itaWhite = mat(ITA_WHITE);
  const itaRed = mat(ITA_RED);

  // --- Fuselage: rectangular cowling forward -> sharp inverted-triangle plywood rear ---
  const fuselage: LoftStation[] = [
    ansaldoStation(-2.14, 0.34, 0.35, 0.28, -0.34, 0.44), // radiator junction
    ansaldoStation(-1.20, 0.40, 0.42, 0.34, -0.44, 0.50), // forward SPA 6A engine bay
    ansaldoStation(0.45, 0.40, 0.41, 0.32, -0.44, 0.50), // cockpit forward
    ansaldoStation(1.45, 0.35, 0.26, 0.10, -0.38, 0.46), // transition into inverted triangle
    ansaldoStation(2.65, 0.24, 0.12, 0.018, -0.25, 0.33), // crisp inverted-triangle rear section
    ansaldoStation(HINGE_Z, 0.04, 0.025, 0.012, -0.06, 0.16), // narrow tail post
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => {
    if (segment === 0) {
      // Bold dark crimson upper engine cowling, racing-green upper cheek, aluminium lower flanks.
      if (edge === 3) return COWL_CRIMSON;
      if (edge === 2 || edge === 4) return COWL_GREEN;
      return METAL;
    }
    return undersideEdge(edge) ? PLY_SHADE : PLYWOOD;
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Crimson-accented dorsal cowling band and side cooling louvres on the engine bay.
  add(exterior, new Mesh(new BoxGeometry(0.44, 0.04, 0.92), cowlCrimson), 0, 0.50, -1.66);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const lz = -1.94 + i * 0.17;
      const hw = 0.35 + (0.07 * (lz + 2.14)) / 0.94;
      const louvre = new Mesh(new BoxGeometry(0.016, 0.16, 0.05), steel);
      louvre.rotation.y = Math.atan2(s, -0.94 / 0.07);
      add(exterior, louvre, s * (hw + 0.002), 0.02, lz);
    }
  }

  // --- Cockpit opening, leather coaming, varnished headrest fairing & windscreen ---
  const cockpitZ = EYE.z + 0.12;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.29, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.29, 0.34, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, cockpitZ);

  // Streamlined plywood headrest fairing behind the cockpit.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.13 + 0.09 * Math.min(h / 0.15, 1);
    const y0 = fuselageTop(z) - 0.01;
    return {
      z,
      points: [
        [w, y0], [0.8 * w, y0 + 0.65 * h], [0.34 * w, y0 + h],
        [-0.34 * w, y0 + h], [-0.8 * w, y0 + 0.65 * h], [-w, y0],
      ],
    };
  };
  exterior.add(
    new Mesh(
      loft([deck(1.38, 0), deck(1.50, 0.15), deck(1.96, 0.11), deck(2.65, 0)], () => PLYWOOD),
      mat(0xffffff, { vertexColors: true }),
    ),
  );

  // Angled windscreen seated cleanly ahead of the cockpit opening.
  const screenTop = fuselageTop(EYE.z - 0.24);
  const screen = new Mesh(
    new BoxGeometry(0.32, 0.14, 0.012),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, screenTop + 0.07, EYE.z - 0.24);

  // --- Twin synchronised .303 Vickers machine guns on upper nose decking ---
  for (const [i, x] of [[1, -0.115], [2, 0.115]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 2.02, 7).rotateX(Math.PI / 2), steel), x, 0.535, -0.60);
    add(exterior, new Mesh(new BoxGeometry(0.09, 0.105, 0.28), steel), x, 0.55, 0.46);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.535, -1.65);
    exterior.add(muzzle);
  }

  // --- Tall flat vertical-slat nose radiator with prominent header cap & 2-blade prop ---
  // Outer radiator shell (brushed aluminium rim + crimson upper header shroud).
  add(exterior, new Mesh(new BoxGeometry(0.66, 0.80, 0.10), metal), 0, NOSE_Y, -2.16);
  add(exterior, new Mesh(new BoxGeometry(0.68, 0.12, 0.11), cowlCrimson), 0, NOSE_Y + 0.36, -2.155);
  // Prominent brass radiator header tank & filler cap on top of the tall nose.
  add(exterior, new Mesh(new CylinderGeometry(0.075, 0.085, 0.06, 10), metal), 0, NOSE_Y + 0.44, -2.15);
  add(exterior, new Mesh(new CylinderGeometry(0.042, 0.048, 0.09, 10), mat(0xa88744, { metalness: 0.65, roughness: 0.3 })), 0, NOSE_Y + 0.495, -2.15);
  // Recessed dark core + tall vertical shutter slats across the radiator face.
  const slat = mat(0x232323, { metalness: 0.35, roughness: 0.55 });
  add(exterior, new Mesh(new BoxGeometry(0.56, 0.68, 0.015), mat(0x161616, { roughness: 0.85 })), 0, NOSE_Y - 0.01, -2.208);
  for (let i = -4; i <= 4; i++) {
    add(exterior, new Mesh(new BoxGeometry(0.022, 0.68, 0.018), slat), i * 0.064, NOSE_Y - 0.01, -2.218);
  }
  add(exterior, new Mesh(new BoxGeometry(0.56, 0.024, 0.018), slat), 0, NOSE_Y - 0.01, -2.218);

  // Two-blade direct-drive mahogany propeller (front hub reaches z = -2.32 m).
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y + 0.01, -2.26);
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.08, 0.115, 0.12, 10).rotateX(Math.PI / 2), steel), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.17, 1.12, 0.044), wood);
    blade.position.y = sign * 0.64;
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.20, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Long horizontal exhaust pipes along both flanks of the inline-6 SPA 6A ---
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    exterior.add(bar(new Vector3(s * 0.44, 0.22, -1.94), new Vector3(s * 0.43, 0.18, 1.32), 0.034, exhaustMat, 7));
    for (const stubZ of [-1.88, -1.66, -1.44, -1.22, -1.00, -0.78]) {
      exterior.add(bar(new Vector3(s * 0.34, 0.30, stubZ), new Vector3(s * 0.44, 0.22, stubZ + 0.04), 0.019, exhaustMat, 5));
    }
    for (const bz of [0.15, 1.05]) {
      exterior.add(bar(new Vector3(s * 0.36, 0.19, bz), new Vector3(s * 0.43, 0.19, bz), 0.011, steel, 4));
    }
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.set(s * 0.43, 0.18, 1.35);
    exterior.add(exhaust);
  }

  // --- Upper wing: compact single-bay with slight sweepback (7.68 m span) ---
  const upperCentre = new Group();
  upperCentre.position.y = UPPER_Y;
  const centreOutline: [number, number][] = [
    [-CENTRE_HALF, 0.66], [CENTRE_HALF, 0.66], [CENTRE_HALF, -0.72],
    [0.26, -0.72], [0.20, -0.44], [-0.20, -0.44], [-0.26, -0.72], [-CENTRE_HALF, -0.72],
  ];
  wingPanel(upperCentre, centreOutline, WING_T, cream, creamUnder);
  exterior.add(upperCentre);

  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * CENTRE_HALF, UPPER_Y, 0);
    panel.rotation.z = s * UPPER_DIHEDRAL;
    const L = UPPER_OUTER;
    // Slight sweepback on leading edge (+0.66 -> +0.46) with sleek rounded tips and flush aileron hinge.
    const outline: [number, number][] = [
      [0, 0.66], [s * (L - 0.26), 0.50], [s * L, 0.32], [s * (L - 0.05), -0.40],
      [s * (L - 1.56), -0.40], [s * (L - 1.56), -0.72], [0, -0.72],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, cream, creamUnder);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.48, 0.32, s * (L - 0.80), 0, 0.40, cream, creamUnder));

    // Crisp Italian green-white-red roundels on upper wingtips (green outer, white middle, red centre).
    const r = italianRoundel(0.45);
    r.rotation.x = -Math.PI / 2;
    add(panel, r, s * (L - 0.90), WING_T / 2 + 0.004, -0.02);

    // Classic WW1 Italian under-wing full-chord tricolour wingtip bands on upper wing overhang.
    const tipBand: [number, number][] = [
      [s * (L - 0.92), 0.52], [s * (L - 0.28), 0.48], [s * (L - 0.04), 0.30], [s * (L - 0.06), -0.39], [s * (L - 0.92), -0.39],
    ];
    if (s < 0) tipBand.reverse();
    add(panel, new Mesh(slab(tipBand, 0.003), s < 0 ? itaRed : itaGreen), 0, UNDER_Y, 0);
    const whiteBand: [number, number][] = [
      [s * (L - 1.42), 0.55], [s * (L - 0.92), 0.52], [s * (L - 0.92), -0.39], [s * (L - 1.42), -0.39],
    ];
    if (s < 0) whiteBand.reverse();
    add(panel, new Mesh(slab(whiteBand, 0.003), itaWhite), 0, UNDER_Y, 0);
    exterior.add(panel);
  }

  // --- Lower wing: slightly unequal shorter span (6.76 m), slight sweep, Italian underside bands ---
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * LOWER_ROOT_X, LOWER_Y, 0);
    panel.rotation.z = s * LOWER_DIHEDRAL;
    const L = LOWER_OUTER;
    const outline: [number, number][] = [
      [0, 0.26], [s * (L - 0.24), 0.12], [s * L, -0.04], [s * (L - 0.06), -0.84], [0, -0.94],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, cream, creamUnder);

    // Classic WW1 Italian green-white-red under-wing bands (red port / green starboard outer, white inboard).
    const outerBand: [number, number][] = [
      [s * (L - 1.05), 0.15], [s * (L - 0.26), 0.10], [s * (L - 0.04), -0.04], [s * (L - 0.08), -0.82], [s * (L - 1.05), -0.87],
    ];
    if (s < 0) outerBand.reverse();
    add(panel, new Mesh(slab(outerBand, 0.003), s < 0 ? itaRed : itaGreen), 0, UNDER_Y, 0);
    const midBand: [number, number][] = [
      [s * (L - 1.65), 0.19], [s * (L - 1.05), 0.15], [s * (L - 1.05), -0.87], [s * (L - 1.65), -0.90],
    ];
    if (s < 0) midBand.reverse();
    add(panel, new Mesh(slab(midBand, 0.003), itaWhite), 0, UNDER_Y, 0);
    exterior.add(panel);
  }

  // --- Compact single-bay struts, cabane struts & wire rigging ---
  const upperY = (x: number) => UPPER_Y + Math.max(0, Math.abs(x) - CENTRE_HALF) * Math.tan(UPPER_DIHEDRAL);
  const lowerY = (x: number) => LOWER_Y + Math.max(0, Math.abs(x) - LOWER_ROOT_X) * Math.tan(LOWER_DIHEDRAL);
  for (const s of [-1, 1]) {
    // Cabane struts from upper fuselage to upper wing centre-section.
    const cabTopX = s * 0.56;
    const cabTopY = upperY(cabTopX) - WING_T / 2;
    exterior.add(bar(new Vector3(s * 0.37, 0.48, -0.66), new Vector3(cabTopX, cabTopY, -0.46), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.37, 0.49, 0.24), new Vector3(cabTopX, cabTopY, 0.42), 0.024, steel));
    exterior.add(bar(new Vector3(s * 0.37, 0.48, -0.66), new Vector3(cabTopX, cabTopY, 0.42), 0.014, steel, 4));

    // Single-bay interplane struts at x = ±2.35 m (slightly splayed outward to support unequal upper overhang).
    const lSx = s * 2.26;
    const uSx = s * 2.42;
    const ly = lowerY(lSx) + WING_T / 2;
    const uy = upperY(uSx) - WING_T / 2;
    exterior.add(bar(new Vector3(lSx, ly, -0.02), new Vector3(uSx, uy, -0.34), 0.030, wood));
    exterior.add(bar(new Vector3(lSx, ly, 0.66), new Vector3(uSx, uy, 0.34), 0.030, wood));

    // Flying & landing cross-bracing wires.
    for (const [zl, zu] of [[-0.02, -0.34], [0.66, 0.34]]) {
      exterior.add(bar(new Vector3(s * 0.42, LOWER_Y + 0.03, zl), new Vector3(uSx, uy, zu), 0.007, wire, 3));
      exterior.add(bar(new Vector3(cabTopX, cabTopY, zu), new Vector3(lSx, ly, zl), 0.007, wire, 3));
    }
  }

  // --- Tail: crisp cream tailplane, triangular fin & Italian green-white-red rudder ---
  const tail = new Group();
  tail.position.set(0, 0.15, 0);
  const tailplane: [number, number][] = [
    [-0.20, -3.02], [0.20, -3.02], [1.26, -3.44], [1.38, -3.72],
    [1.38, -3.91], [-1.38, -3.91], [-1.38, -3.72], [-1.26, -3.44],
  ];
  tail.add(new Mesh(slab(tailplane, 0.046), cream));
  add(tail, new Mesh(slab(tailplane, 0.004), creamUnder), 0, -0.026, 0);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.28, 0.44, s * 0.70, 0, 3.91, cream, creamUnder, 0.038));
  }
  exterior.add(tail);

  // Sleek triangular vertical fin ahead of the rudder hinge.
  const fin: [number, number][] = [[-HINGE_Z, 0.14], [-3.04, 0.16], [-3.48, 0.50], [-HINGE_Z, 0.84]];
  exterior.add(new Mesh(sideSlab(fin, 0.044), cowlCrimson));

  // Rounded Ansaldo rudder with Italian vertical stripes: green at hinge, white middle, red aft.
  // Rear edge at z = 3.94 + 0.58 = 4.52 m -> total length 4.52 - (-2.32) = 6.84 m.
  const RUDDER_DEPTH = 0.58;
  const rudderOutline: [number, number][] = [
    [0, -0.10], [0.26, -0.08], [0.48, 0.08], [0.58, 0.40], [0.52, 0.76], [0.32, 1.00], [0.08, 1.04], [0, 0.98],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [ITA_GREEN, ITA_WHITE, ITA_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.042), mat(color)));
  });
  exterior.add(rudder);

  // Crisp green-white-red tricolour cockade seated flush inside the angled rear plywood flank.
  for (const s of [-1, 1]) {
    const r = italianRoundel(0.175);
    r.position.set(s * 0.250, 0.065, 2.05);
    r.lookAt(s * 0.250 + s * 1.0, 0.065 - 0.255, 2.05 + 0.104);
    exterior.add(r);
  }

  // --- Fixed undercarriage: wheel bottoms match spec gear.mainWheel [0.76, -1.50, -0.62] ---
  const AXLE = new Vector3(0, -1.16, -0.62);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.32, -0.43, -1.06), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.026, wood));
    exterior.add(bar(new Vector3(s * 0.32, -0.43, -0.18), new Vector3(s * 0.62, AXLE.y, AXLE.z), 0.026, wood));
    exterior.add(bar(new Vector3(s * 0.32, -0.43, -1.06), new Vector3(-s * 0.62, AXLE.y, AXLE.z), 0.007, wire, 3));
    add(exterior, new Mesh(new CylinderGeometry(0.34, 0.34, 0.095, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.76, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.25, 0.25, 0.105, 14).rotateZ(Math.PI / 2), cream), s * 0.76, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.80, AXLE.y, AXLE.z), new Vector3(0.80, AXLE.y, AXLE.z), 0.028, steel));

  // Tail skid: tip matches spec gear.tail [0, -0.58, 3.92].
  exterior.add(bar(new Vector3(0, -0.10, 3.44), new Vector3(0, -0.56, 3.90), 0.023, wood));
  exterior.add(bar(new Vector3(0, -0.06, 3.86), new Vector3(0, -0.38, 3.72), 0.014, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4a3826));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.39, 0.34);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (all 7 core zones + stacked biplane wings) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.86, 0.94, 1.24, 0, 0.04, -1.60);
  hit('pilot', 0.50, 0.80, 0.60, 0, EYE.y - 0.18, cockpitZ);
  hit('fuel', 0.68, 0.54, 0.64, 0, 0.04, 0.14);
  add(root, stackedWingHit('hit_wing_L', 2, 3.44, 1.48, 1.62, hitMat), -2.12, 0.24, 0.12);
  add(root, stackedWingHit('hit_wing_R', 2, 3.44, 1.48, 1.62, hitMat), 2.12, 0.24, 0.12);
  hit('tail', 2.80, 1.20, 1.35, 0, 0.40, 3.96);
  hit('fuselage', 0.84, 0.94, 4.70, 0, 0.02, 1.45);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < -1.20) return 0.44 + (0.06 * (z + 2.14)) / 0.94;
  if (z < 0.45) return 0.50;
  if (z < 1.45) return 0.50 - (0.04 * (z - 0.45)) / 1.00;
  if (z < 2.65) return 0.46 - (0.13 * (z - 1.45)) / 1.20;
  return 0.33 - (0.17 * (z - 2.65)) / (HINGE_Z - 2.65);
}

/** Italian WW1 roundel: green outer, white middle, red centre. Faces +Z. */
function italianRoundel(radius: number): Group {
  return roundel([
    [radius, ITA_GREEN],
    [radius * 0.66, ITA_WHITE],
    [radius * 0.33, ITA_RED],
  ]);
}
