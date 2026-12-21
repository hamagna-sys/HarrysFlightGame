import { BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Vector3 } from 'three';
import { add, bar, clipX, loft, type LoftStation, mat, named, roundel, sideSlab, slab, stackedWingHit } from './parts';
import { buildCockpit, buildPilot, flap, undersideEdge, wingPanel } from './biplaneParts';

/**
 * Low-poly Ansaldo SVA (SVA.5, 1918), following the model contract
 * (nose -Z, top +Y, right wing +X, metres).
 *
 * Real dimensions: span 9.10 m (±4.55 m upper / ±3.82 m lower), length 8.10 m.
 * Iconic wire-free high-speed Italian raider & reconnaissance-fighter:
 *   - Unmistakable Warren-truss zigzag W-shaped rigid interplane struts with ZERO wire rigging
 *   - Long graceful varnished plywood fuselage transitioning cleanly to a sharp
 *     inverted-triangle rear section with a razor-sharp bottom keel
 *   - Deep radiator nose with brass header cap and curved side exhaust manifolds
 *   - Unequal-span clear-doped cream-linen wings (shorter lower wing)
 *   - Twin synchronised .303 Vickers machine guns + 2×25 kg under-wing light bombs
 *   - Crisp Italian green-white-red roundels, full-chord under-wing Italian tricolour
 *     wingtip bands (red port / green starboard underside), and green-white-red rudder stripes
 */

const PLYWOOD = 0xc69658; // warm varnished birch plywood fuselage
const PLY_KEEL = 0xaa7c42; // shaded plywood underside / razor bottom keel
const CREAM = 0xe0d5b5; // clear-doped cream-linen wings & tailplane
const CREAM_UNDER = 0xd1c5a3; // cream linen underside
const NOSE_ACCENT = 0x264d30; // deep Savoy racing-green nose accent (distinct from ITA_GREEN)
const METAL = 0x929791; // brushed aluminium engine cowling & radiator frame
const WOOD = 0x6d4724; // dark varnished mahogany propeller & gear struts
const STEEL = 0x2b2b2b; // rigid steel Warren-truss struts, guns, fittings
const ITA_GREEN = 0x1c7a38;
const ITA_WHITE = 0xf2f0e8;
const ITA_RED = 0xc82626;

/** Rudder hinge line (the end of the fuselage). */
const HINGE_Z = 4.82;
/** Pilot eye position: seated cleanly inside the cockpit decking behind the upper wing cutout. */
const EYE = new Vector3(0, 0.82, 1.08);

const UPPER_Y = 0.92;
const LOWER_Y = -0.44;
const WING_T = 0.068;
const UPPER_DIHEDRAL = (1.5 * Math.PI) / 180;
const LOWER_DIHEDRAL = (2.0 * Math.PI) / 180;
const CENTRE_HALF = 0.52;
/** 0.52 + 4.031 * cos(1.5°) ≈ 4.550 m -> 9.10 m upper wingspan. */
const UPPER_OUTER = 4.031;
const LOWER_ROOT_X = 0.42;
/** 0.42 + 3.402 * cos(2.0°) ≈ 3.820 m -> 7.64 m lower wingspan (unequal-span). */
const LOWER_OUTER = 3.402;
const UNDER_Y = -WING_T / 2 - 0.008;
const NOSE_Y = 0.04;

/**
 * Ansaldo SVA fuselage cross-section (8 vertices, anticlockwise seen from +Z).
 * Forward stations are rounded-rectangular; behind the cockpit the lower beam
 * pinches to a razor-sharp bottom keel (`hwBot -> 0.014`), creating the iconic
 * inverted-triangle SVA rear fuselage.
 */
function svaStation(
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
      [hwMid, bottom + 0.26 * h],
      [hwTop, top - 0.16 * h],
      [0.64 * hwTop, top],
      [-0.64 * hwTop, top],
      [-hwTop, top - 0.16 * h],
      [-hwMid, bottom + 0.26 * h],
      [-hwBot, bottom],
    ],
  };
}

export function createAnsaldoSVA(): Group {
  const root = new Group();
  root.name = 'ansaldo-sva';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const cream = mat(CREAM);
  const creamUnder = mat(CREAM_UNDER, { emissive: 0x353126 });
  const noseAccent = mat(NOSE_ACCENT, { roughness: 0.56 });
  const metal = mat(METAL, { metalness: 0.48, roughness: 0.42 });
  const wood = mat(WOOD, { roughness: 0.58 });
  const steel = mat(STEEL, { metalness: 0.44, roughness: 0.46 });
  const strutMat = mat(0x2e3133, { metalness: 0.52, roughness: 0.42 }); // streamlined steel Warren-truss tubes
  const exhaustMat = mat(0x3a322c, { metalness: 0.52, roughness: 0.5 });
  const leather = mat(0x3b2416, { roughness: 0.9 });
  const bombMat = mat(0x3d4238, { metalness: 0.35, roughness: 0.6 });
  const itaGreen = mat(ITA_GREEN);
  const itaWhite = mat(ITA_WHITE);
  const itaRed = mat(ITA_RED);

  // --- Long graceful varnished plywood fuselage -> triangular rear with razor-sharp bottom keel ---
  const fuselage: LoftStation[] = [
    svaStation(-2.44, 0.35, 0.36, 0.28, -0.36, 0.44), // deep nose radiator junction
    svaStation(-1.35, 0.42, 0.43, 0.35, -0.46, 0.52), // SPA 6A inline-6 engine bay
    svaStation(0.55, 0.42, 0.42, 0.32, -0.46, 0.52), // cockpit bay
    svaStation(1.65, 0.38, 0.22, 0.05, -0.40, 0.48), // sharp transition to inverted triangle
    svaStation(3.15, 0.26, 0.12, 0.015, -0.26, 0.34), // triangular rear fuselage with razor bottom keel
    svaStation(HINGE_Z, 0.04, 0.024, 0.012, -0.06, 0.16), // sternpost
  ];
  const fuselageGeo = loft(fuselage, (segment, edge) => {
    if (segment === 0) {
      if (edge === 3) return NOSE_ACCENT;
      return METAL;
    }
    return undersideEdge(edge) ? PLY_KEEL : PLYWOOD;
  });
  exterior.add(new Mesh(fuselageGeo, mat(0xffffff, { vertexColors: true })));

  // Engine cowling side louvres and dorsal trim strip.
  add(exterior, new Mesh(new BoxGeometry(0.42, 0.036, 1.06), noseAccent), 0, 0.52, -1.88);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const lz = -2.22 + i * 0.18;
      const hw = 0.36 + (0.07 * (lz + 2.44)) / 1.09;
      const louvre = new Mesh(new BoxGeometry(0.016, 0.18, 0.052), steel);
      louvre.rotation.y = Math.atan2(s, -1.09 / 0.07);
      add(exterior, louvre, s * (hw + 0.002), 0.02, lz);
    }
  }

  // --- Cockpit opening, leather coaming, varnished headrest fairing & windscreen ---
  const cockpitZ = EYE.z + 0.12;
  const top = fuselageTop(cockpitZ);
  const hole = new Mesh(new CircleGeometry(0.30, 14), mat(0x151310));
  hole.rotation.x = -Math.PI / 2;
  add(exterior, hole, 0, top + 0.004, cockpitZ);
  const rim = new Mesh(new RingGeometry(0.30, 0.35, 14), leather);
  rim.rotation.x = -Math.PI / 2;
  add(exterior, rim, 0, top + 0.008, cockpitZ);

  // Streamlined plywood headrest fairing behind the cockpit.
  const deck = (z: number, h: number): LoftStation => {
    const w = 0.14 + 0.09 * Math.min(h / 0.16, 1);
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
      loft([deck(1.52, 0), deck(1.66, 0.16), deck(2.22, 0.12), deck(3.05, 0)], () => PLYWOOD),
      mat(0xffffff, { vertexColors: true }),
    ),
  );

  // Angled framed windscreen ahead of pilot.
  const screenTop = fuselageTop(EYE.z - 0.25);
  const screen = new Mesh(
    new BoxGeometry(0.34, 0.15, 0.012),
    mat(0xbfd6de, { transparent: true, opacity: 0.35, metalness: 0.4, roughness: 0.1 }),
  );
  screen.rotation.x = -0.38;
  add(exterior, screen, 0, screenTop + 0.075, EYE.z - 0.25);

  // --- Twin synchronised .303 Vickers machine guns recessed cleanly in the upper decking ---
  for (const [i, x] of [[1, -0.12], [2, 0.12]] as const) {
    add(exterior, new Mesh(new CylinderGeometry(0.036, 0.036, 2.30, 7).rotateX(Math.PI / 2), steel), x, 0.555, -0.68);
    add(exterior, new Mesh(new BoxGeometry(0.095, 0.105, 0.28), steel), x, 0.57, 0.52);
    const muzzle = named(new Object3D(), `muzzle_mg_${i}`);
    muzzle.position.set(x, 0.555, -1.86);
    exterior.add(muzzle);
  }

  // --- Deep radiator nose with shutter slats, header cap & 2-blade mahogany propeller ---
  add(exterior, new Mesh(new BoxGeometry(0.68, 0.84, 0.11), metal), 0, NOSE_Y, -2.46);
  add(exterior, new Mesh(new BoxGeometry(0.70, 0.11, 0.12), noseAccent), 0, NOSE_Y + 0.38, -2.455);
  // Brass header cap on top of radiator.
  add(exterior, new Mesh(new CylinderGeometry(0.07, 0.08, 0.055, 10), metal), 0, NOSE_Y + 0.46, -2.45);
  add(exterior, new Mesh(new CylinderGeometry(0.04, 0.045, 0.085, 10), mat(0xa88744, { metalness: 0.65, roughness: 0.3 })), 0, NOSE_Y + 0.51, -2.45);
  const slat = mat(0x232323, { metalness: 0.35, roughness: 0.55 });
  add(exterior, new Mesh(new BoxGeometry(0.58, 0.72, 0.015), mat(0x161616, { roughness: 0.85 })), 0, NOSE_Y - 0.01, -2.512);
  for (let i = -4; i <= 4; i++) {
    add(exterior, new Mesh(new BoxGeometry(0.022, 0.72, 0.018), slat), i * 0.066, NOSE_Y - 0.01, -2.522);
  }
  for (const yOff of [-0.18, 0.16]) {
    add(exterior, new Mesh(new BoxGeometry(0.58, 0.022, 0.018), slat), 0, NOSE_Y + yOff, -2.522);
  }

  // Two-blade direct-drive mahogany propeller (front hub reaches z = -2.63 m).
  const propeller = named(new Group(), 'propeller');
  propeller.position.set(0, NOSE_Y + 0.01, -2.57);
  propeller.userData.spin = 1;
  add(propeller, new Mesh(new CylinderGeometry(0.08, 0.115, 0.12, 10).rotateX(Math.PI / 2), steel), 0, 0, 0.0);
  for (const sign of [1, -1]) {
    const blade = new Mesh(new BoxGeometry(0.18, 1.14, 0.045), wood);
    blade.position.y = sign * 0.64;
    blade.rotation.y = 0.26 * sign;
    propeller.add(blade);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.22, 24),
      new MeshStandardMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // --- Curved side exhaust pipes sweeping out from the SPA 6A inline-6 along both flanks ---
  for (const [i, s] of [[1, -1], [2, 1]] as const) {
    // Swept forward curve -> long downward-swept side pipe -> slight outward kick at tip.
    exterior.add(bar(new Vector3(s * 0.36, 0.34, -2.24), new Vector3(s * 0.46, 0.24, -1.70), 0.030, exhaustMat, 6));
    exterior.add(bar(new Vector3(s * 0.46, 0.24, -1.70), new Vector3(s * 0.47, 0.16, 0.10), 0.036, exhaustMat, 7));
    exterior.add(bar(new Vector3(s * 0.47, 0.16, 0.10), new Vector3(s * 0.49, 0.10, 1.24), 0.034, exhaustMat, 7));
    // Six inline-6 cylinder stub headers feeding the collector.
    for (const stubZ of [-2.16, -1.94, -1.72, -1.50, -1.28, -1.06]) {
      exterior.add(bar(new Vector3(s * 0.34, 0.33, stubZ), new Vector3(s * 0.46, 0.23, stubZ + 0.05), 0.019, exhaustMat, 5));
    }
    for (const bz of [-0.20, 0.90]) {
      exterior.add(bar(new Vector3(s * 0.38, 0.14, bz), new Vector3(s * 0.47, 0.14, bz), 0.011, steel, 4));
    }
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.set(s * 0.49, 0.10, 1.28);
    exterior.add(exhaust);
  }

  // --- Upper wing: long graceful 9.10 m span with centre cutout and upper ailerons ---
  const upperCentre = new Group();
  upperCentre.position.y = UPPER_Y;
  const centreOutline: [number, number][] = [
    [-CENTRE_HALF, 0.76], [CENTRE_HALF, 0.76], [CENTRE_HALF, -0.74],
    [0.28, -0.74], [0.22, -0.44], [-0.22, -0.44], [-0.28, -0.74], [-CENTRE_HALF, -0.74],
  ];
  wingPanel(upperCentre, centreOutline, WING_T, cream, creamUnder);
  exterior.add(upperCentre);

  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * CENTRE_HALF, UPPER_Y, 0);
    panel.rotation.z = s * UPPER_DIHEDRAL;
    const L = UPPER_OUTER;
    const outline: [number, number][] = [
      [0, 0.76], [s * (L - 0.32), 0.72], [s * L, 0.50], [s * (L - 0.06), -0.38],
      [s * (L - 1.92), -0.38], [s * (L - 1.92), -0.74], [0, -0.74],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, cream, creamUnder);
    panel.add(flap(`aileron_${s < 0 ? 'L' : 'R'}`, 1.84, 0.36, s * (L - 0.99), 0, 0.38, cream, creamUnder));

    // Crisp Italian green-white-red roundels on upper wingtips (green outer, white middle, red centre).
    const r = italianRoundel(0.50);
    r.rotation.x = -Math.PI / 2;
    add(panel, r, s * (L - 1.00), WING_T / 2 + 0.004, -0.06);

    // Full-chord under-wing Italian tricolour wingtip bands (red port / green starboard + white inner band).
    const tipBand: [number, number][] = [
      [s * (L - 1.15), 0.72], [s * (L - 0.32), 0.70], [s * (L - 0.03), 0.48], [s * (L - 0.08), -0.37], [s * (L - 1.15), -0.37],
    ];
    if (s < 0) tipBand.reverse();
    add(panel, new Mesh(slab(tipBand, 0.003), s < 0 ? itaRed : itaGreen), 0, UNDER_Y, 0);
    const whiteBand: [number, number][] = [
      [s * (L - 1.80), 0.73], [s * (L - 1.15), 0.72], [s * (L - 1.15), -0.37], [s * (L - 1.80), -0.37],
    ];
    if (s < 0) whiteBand.reverse();
    add(panel, new Mesh(slab(whiteBand, 0.003), itaWhite), 0, UNDER_Y, 0);
    exterior.add(panel);
  }

  // --- Lower wing: unequal shorter 7.64 m span, staggered aft, full-chord Italian tricolour underside ---
  for (const s of [-1, 1]) {
    const panel = new Group();
    panel.position.set(s * LOWER_ROOT_X, LOWER_Y, 0);
    panel.rotation.z = s * LOWER_DIHEDRAL;
    const L = LOWER_OUTER;
    const outline: [number, number][] = [
      [0, 0.34], [s * (L - 0.28), 0.30], [s * L, 0.10], [s * (L - 0.06), -0.88], [0, -0.96],
    ];
    if (s < 0) outline.reverse();
    wingPanel(panel, outline, WING_T, cream, creamUnder);

    // Iconic full-chord under-wing Italian tricolour wingtip bands (red port / green starboard underside).
    const outerBand: [number, number][] = [
      [s * (L - 1.25), 0.31], [s * (L - 0.28), 0.29], [s * (L - 0.03), 0.10], [s * (L - 0.08), -0.86], [s * (L - 1.25), -0.91],
    ];
    if (s < 0) outerBand.reverse();
    add(panel, new Mesh(slab(outerBand, 0.003), s < 0 ? itaRed : itaGreen), 0, UNDER_Y, 0);
    const whiteBand: [number, number][] = [
      [s * (L - 1.98), 0.32], [s * (L - 1.25), 0.31], [s * (L - 1.25), -0.91], [s * (L - 1.98), -0.93],
    ];
    if (s < 0) whiteBand.reverse();
    add(panel, new Mesh(slab(whiteBand, 0.003), itaWhite), 0, UNDER_Y, 0);
    exterior.add(panel);
  }

  // --- ICONIC WARREN-TRUSS ZIGZAG W-SHAPED RIGID INTERPLANE STRUTS (ZERO WIRE RIGGING!) ---
  const upperY = (x: number) => UPPER_Y + Math.max(0, Math.abs(x) - CENTRE_HALF) * Math.tan(UPPER_DIHEDRAL);
  const lowerY = (x: number) => LOWER_Y + Math.max(0, Math.abs(x) - LOWER_ROOT_X) * Math.tan(LOWER_DIHEDRAL);

  for (const s of [-1, 1]) {
    // Short rigid cabane struts supporting the upper centre-section from the forward fuselage.
    const cabX = s * 0.50;
    const cabY = upperY(cabX) - WING_T / 2;
    exterior.add(bar(new Vector3(s * 0.38, 0.50, -0.76), new Vector3(cabX, cabY, -0.50), 0.025, strutMat, 6));
    exterior.add(bar(new Vector3(s * 0.38, 0.50, 0.26), new Vector3(cabX, cabY, 0.42), 0.025, strutMat, 6));
    exterior.add(bar(new Vector3(s * 0.38, 0.50, -0.76), new Vector3(cabX, cabY, 0.42), 0.017, strutMat, 5));

    // Rigid Warren-truss W-zigzag along BOTH front and rear spars (zero bracing wires!).
    // Spanwise truss nodes: Upper(0.50) -> Lower(1.48) -> Upper(2.50) -> Lower(3.52) -> Upper(4.12)
    // Forms the unmistakable crisp W shape from front and 3/4 views, supporting the overhanging upper wing!
    const xU0 = s * 0.50;
    const xL1 = s * 1.48;
    const xU2 = s * 2.50;
    const xL3 = s * 3.52;
    const xU4 = s * 4.12;

    const yU0 = upperY(xU0) - WING_T / 2;
    const yL1 = lowerY(xL1) + WING_T / 2;
    const yU2 = upperY(xU2) - WING_T / 2;
    const yL3 = lowerY(xL3) + WING_T / 2;
    const yU4 = upperY(xU4) - WING_T / 2;

    for (const [zU, zL] of [[-0.48, -0.10], [0.36, 0.72]] as const) {
      const pU0 = new Vector3(xU0, yU0, zU);
      const pL1 = new Vector3(xL1, yL1, zL);
      const pU2 = new Vector3(xU2, yU2, zU);
      const pL3 = new Vector3(xL3, yL3, zL);
      const pU4 = new Vector3(xU4, yU4, zU);

      // The 4 rigid steel diagonal legs of the W-truss.
      exterior.add(bar(pU0, pL1, 0.028, strutMat, 6));
      exterior.add(bar(pL1, pU2, 0.028, strutMat, 6));
      exterior.add(bar(pU2, pL3, 0.028, strutMat, 6));
      exterior.add(bar(pL3, pU4, 0.026, strutMat, 6));
    }

    // Subtle fore-aft steel cross-bracing struts linking front & rear W-truss apices (rigid, no wires).
    exterior.add(bar(new Vector3(xL1, yL1, -0.10), new Vector3(xU2, yU2, 0.36), 0.016, strutMat, 5));
    exterior.add(bar(new Vector3(xU2, yU2, -0.48), new Vector3(xL3, yL3, 0.72), 0.016, strutMat, 5));
  }

  // --- 2×25 kg light bombs slung cleanly beneath the inner lower wing roots ---
  for (const s of [-1, 1]) {
    const bx = s * 0.92;
    const by = lowerY(bx) - WING_T - 0.14;
    const bz = 0.28;
    // Compact steel bomb rack + streamlined 25 kg bomb casing & tail fins.
    exterior.add(bar(new Vector3(bx, lowerY(bx) - WING_T / 2, bz - 0.12), new Vector3(bx, by + 0.05, bz - 0.12), 0.012, steel, 4));
    exterior.add(bar(new Vector3(bx, lowerY(bx) - WING_T / 2, bz + 0.12), new Vector3(bx, by + 0.05, bz + 0.12), 0.012, steel, 4));
    add(exterior, new Mesh(new CylinderGeometry(0.058, 0.048, 0.56, 8).rotateX(Math.PI / 2), bombMat), bx, by, bz);
    add(exterior, new Mesh(new CylinderGeometry(0.015, 0.058, 0.14, 8).rotateX(Math.PI / 2), bombMat), bx, by, bz - 0.34);
    add(exterior, new Mesh(new BoxGeometry(0.16, 0.014, 0.14), steel), bx, by, bz + 0.30);
    add(exterior, new Mesh(new BoxGeometry(0.014, 0.16, 0.14), steel), bx, by, bz + 0.30);
  }

  // --- Tail: cream tailplane, triangular fin & Italian green-white-red rudder ---
  const tail = new Group();
  tail.position.set(0, 0.15, 0);
  const tailplane: [number, number][] = [
    [-0.22, -3.76], [0.22, -3.76], [1.46, -4.24], [1.58, -4.56],
    [1.58, -4.78], [-1.58, -4.78], [-1.58, -4.56], [-1.46, -4.24],
  ];
  tail.add(new Mesh(slab(tailplane, 0.048), cream));
  add(tail, new Mesh(slab(tailplane, 0.004), creamUnder), 0, -0.028, 0);
  for (const s of [-1, 1]) {
    tail.add(flap(`elevator_${s < 0 ? 'L' : 'R'}`, 1.48, 0.48, s * 0.79, 0, 4.78, cream, creamUnder, 0.04));
  }
  exterior.add(tail);

  // Sleek triangular vertical fin ahead of the rudder hinge.
  const fin: [number, number][] = [[-HINGE_Z, 0.14], [-3.74, 0.16], [-4.26, 0.56], [-HINGE_Z, 0.90]];
  exterior.add(new Mesh(sideSlab(fin, 0.046), noseAccent));

  // Rounded balanced SVA rudder with Italian stripes: green at hinge, white middle, red aft.
  // Rear edge at z = 4.82 + 0.65 = 5.47 m -> total length 5.47 - (-2.63) = 8.10 m.
  const RUDDER_DEPTH = 0.65;
  const rudderOutline: [number, number][] = [
    [0, -0.10], [0.28, -0.08], [0.54, 0.10], [0.65, 0.44], [0.58, 0.82], [0.36, 1.08], [0.10, 1.12], [0, 1.04],
  ];
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0, HINGE_Z);
  const stripe = [0, 1, 2, 3].map((i) => (i * RUDDER_DEPTH) / 3);
  [ITA_GREEN, ITA_WHITE, ITA_RED].forEach((color, i) => {
    const band = clipX(rudderOutline, stripe[i], stripe[i + 1]);
    rudder.add(new Mesh(sideSlab(band.map(([a, u]) => [-a, u]), 0.044), mat(color)));
  });
  exterior.add(rudder);

  // Italian roundels seated flush on the angled triangular rear plywood flank.
  for (const s of [-1, 1]) {
    const r = italianRoundel(0.20);
    r.position.set(s * 0.258, 0.10, 2.40);
    r.lookAt(s * 0.258 + s * 1.0, 0.10 - 0.349, 2.40 + 0.073);
    exterior.add(r);
  }

  // --- Undercarriage: wheel bottoms match spec gear.mainWheel [0.84, -1.55, -0.78] ---
  const AXLE = new Vector3(0, -1.20, -0.78);
  for (const s of [-1, 1]) {
    exterior.add(bar(new Vector3(s * 0.34, -0.45, -1.28), new Vector3(s * 0.68, AXLE.y, AXLE.z), 0.028, wood));
    exterior.add(bar(new Vector3(s * 0.34, -0.45, -0.26), new Vector3(s * 0.68, AXLE.y, AXLE.z), 0.028, wood));
    // Rigid diagonal undercarriage brace bar.
    exterior.add(bar(new Vector3(s * 0.34, -0.45, -1.28), new Vector3(-s * 0.68, AXLE.y, AXLE.z), 0.010, steel, 4));
    add(exterior, new Mesh(new CylinderGeometry(0.35, 0.35, 0.10, 14).rotateZ(Math.PI / 2), mat(0x232323)), s * 0.84, AXLE.y, AXLE.z);
    add(exterior, new Mesh(new CylinderGeometry(0.26, 0.26, 0.11, 14).rotateZ(Math.PI / 2), cream), s * 0.84, AXLE.y, AXLE.z);
  }
  exterior.add(bar(new Vector3(-0.88, AXLE.y, AXLE.z), new Vector3(0.88, AXLE.y, AXLE.z), 0.030, steel));

  // Tail skid: tip matches spec gear.tail [0, -0.58, 4.78].
  exterior.add(bar(new Vector3(0, -0.10, 4.24), new Vector3(0, -0.56, 4.76), 0.024, wood));
  exterior.add(bar(new Vector3(0, -0.06, 4.72), new Vector3(0, -0.38, 4.56), 0.015, steel));

  // --- Pilot, cockpit, eye ---
  exterior.add(buildPilot(EYE, 0x4b3927));
  cockpit.position.z = EYE.z - 0.5;
  buildCockpit(cockpit, wood, steel, 0.41, 0.36);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (all 7 core zones + stacked biplane wings) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 0.90, 0.96, 1.38, 0, 0.04, -1.80);
  hit('pilot', 0.52, 0.82, 0.62, 0, EYE.y - 0.18, cockpitZ);
  hit('fuel', 0.72, 0.56, 0.72, 0, 0.04, 0.18);
  add(root, stackedWingHit('hit_wing_L', 2, 4.10, 1.54, 1.76, hitMat), -2.50, 0.24, 0.12);
  add(root, stackedWingHit('hit_wing_R', 2, 4.10, 1.54, 1.76, hitMat), 2.50, 0.24, 0.12);
  hit('tail', 3.20, 1.26, 1.48, 0, 0.42, 4.80);
  hit('fuselage', 0.88, 0.96, 5.65, 0, 0.02, 1.80);

  root.add(exterior, cockpit, eye);
  return root;
}

/** Height of the fuselage top at z, following the loft stations above. */
function fuselageTop(z: number): number {
  if (z < -1.35) return 0.44 + (0.08 * (z + 2.44)) / 1.09;
  if (z < 0.55) return 0.52;
  if (z < 1.65) return 0.52 - (0.04 * (z - 0.55)) / 1.10;
  if (z < 3.15) return 0.48 - (0.14 * (z - 1.65)) / 1.50;
  return 0.34 - (0.18 * (z - 3.15)) / (HINGE_Z - 3.15);
}

/** Italian WW1 roundel: green outer, white middle, red centre. Faces +Z. */
function italianRoundel(radius: number): Group {
  return roundel([
    [radius, ITA_GREEN],
    [radius * 0.66, ITA_WHITE],
    [radius * 0.33, ITA_RED],
  ]);
}
