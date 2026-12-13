import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  Shape,
  SphereGeometry,
  Vector3,
} from 'three';

export interface PlaceholderColors {
  top: number;
  bottom: number;
  accent: number;
  canopyFrame: number;
}

const DEFAULT_COLORS: PlaceholderColors = {
  top: 0x5b6b45,
  bottom: 0xa9b4b8,
  accent: 0xc9a227,
  canopyFrame: 0x3c4630,
};

/** Pilot eye position for this model. */
const EYE = new Vector3(0, 0.82, -0.05);

/**
 * Procedural low-poly placeholder fighter.
 * This is also the reference example of the model contract (src/aircraft/model/contract.ts):
 * nose -Z, top +Y, right wing +X, metres, parts found by name.
 */
export function createPlaceholderFighter(colors: PlaceholderColors = DEFAULT_COLORS): Group {
  const root = new Group();
  root.name = 'placeholder-fighter';
  const exterior = named(new Group(), 'exterior');
  const cockpit = named(new Group(), 'cockpit');

  const mat = (color: number, extra: Partial<ConstructorParameters<typeof MeshStandardMaterial>[0]> = {}) =>
    new MeshStandardMaterial({ color, flatShading: true, roughness: 0.75, metalness: 0.15, ...extra });
  const top = mat(colors.top);
  const bottom = mat(colors.bottom);
  const accent = mat(colors.accent);
  const dark = mat(0x26282a, { roughness: 0.6 });
  const frame = mat(colors.canopyFrame);

  // --- Fuselage ---
  const fuselageGeo = new CylinderGeometry(0.28, 0.62, 8, 8);
  fuselageGeo.rotateX(Math.PI / 2); // +Y (narrow end) -> +Z (tail)
  add(exterior, new Mesh(fuselageGeo, top), 0, 0, 0.6);
  add(exterior, new Mesh(new BoxGeometry(0.7, 0.35, 4.2), bottom), 0, -0.4, -0.6);

  const cowl = new CylinderGeometry(0.66, 0.62, 1.3, 10);
  cowl.rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowl, top), 0, 0, -3.9);

  const cowlRing = new CylinderGeometry(0.6, 0.66, 0.15, 10);
  cowlRing.rotateX(Math.PI / 2);
  add(exterior, new Mesh(cowlRing, accent), 0, 0, -4.6);

  // --- Propeller (spinner + blades spin together about local Z) ---
  const propeller = named(new Group(), 'propeller');
  // No userData.spin: the prop follows the aircraft spec's propeller.rotation.
  propeller.position.set(0, 0, -4.75);
  const spinner = new ConeGeometry(0.28, 0.7, 10);
  spinner.rotateX(-Math.PI / 2); // tip -> -Z
  add(propeller, new Mesh(spinner, accent), 0, 0, -0.25);
  for (let i = 0; i < 3; i++) {
    const blade = new Mesh(new BoxGeometry(0.18, 1.45, 0.04), dark);
    blade.position.y = 0.75;
    blade.rotation.y = 0.35;
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 3;
    arm.add(blade);
    propeller.add(arm);
  }
  propeller.add(
    new Mesh(
      new CircleGeometry(1.5, 24),
      new MeshStandardMaterial({ color: 0x222222, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    ),
  );
  exterior.add(propeller);

  // Exhaust stacks either side of the cowling.
  for (const [i, side] of [[1, -1], [2, 1]] as const) {
    add(exterior, new Mesh(new BoxGeometry(0.12, 0.12, 0.6), dark), side * 0.62, 0.05, -3.6);
    const exhaust = named(new Object3D(), `exhaust_${i}`);
    exhaust.position.set(side * 0.7, 0.05, -3.5);
    exterior.add(exhaust);
  }

  // --- Wings ---
  add(exterior, new Mesh(planform(2.3, 1.1, 5.6, 0.35, 0.22), top), 0, -0.35, -0.9);
  add(exterior, new Mesh(planform(2.28, 1.08, 5.58, 0.35, 0.02), bottom), 0, -0.47, -0.9);

  // Ailerons hinge along the outer trailing edge.
  exterior.add(surface('aileron_L', new BoxGeometry(2.0, 0.08, 0.38), top, -3.9, -0.35, -0.22));
  exterior.add(surface('aileron_R', new BoxGeometry(2.0, 0.08, 0.38), top, 3.9, -0.35, -0.22));

  for (const side of [-1, 1]) {
    add(exterior, new Mesh(new BoxGeometry(0.4, 0.24, 1.0), accent), side * 5.35, -0.35, -0.75);
  }

  // Dive brakes: plates under each wing that swing down into the airflow.
  for (const [i, x] of [[1, -1.9], [2, 1.9]] as const) {
    const brake = named(new Group(), `airbrake_${i}`);
    brake.position.set(x, -0.48, -1.2); // hinge on the panel's front edge
    brake.userData.openAngle = 1.3; // + about X swings the trailing edge down
    add(brake, new Mesh(new BoxGeometry(1.2, 0.04, 0.5), bottom), 0, 0, 0.25);
    exterior.add(brake);
  }

  // Four wing guns.
  let gun = 1;
  for (const x of [-2.6, -2.2, 2.2, 2.6]) {
    add(exterior, new Mesh(new CylinderGeometry(0.03, 0.03, 0.5, 5).rotateX(Math.PI / 2), dark), x, -0.35, -2.1);
    const muzzle = named(new Object3D(), `muzzle_mg_${gun++}`);
    muzzle.position.set(x, -0.35, -2.36);
    exterior.add(muzzle);
  }

  // --- Tail ---
  add(exterior, new Mesh(planform(1.3, 0.75, 2.1, 0.25, 0.12), top), 0, 0.05, 3.85);
  exterior.add(surface('elevator', new BoxGeometry(3.6, 0.06, 0.4), top, 0, 0.05, 4.48));
  add(exterior, new Mesh(finGeometry(), top), 0, 0.15, 4.2);
  const rudder = named(new Group(), 'rudder');
  rudder.position.set(0, 0.2, 4.95);
  add(rudder, new Mesh(new BoxGeometry(0.08, 1.4, 0.45), top), 0, 0.75, 0.22);
  exterior.add(rudder);

  // --- Canopy (outside view only) ---
  const canopy = named(new Group(), 'canopy');
  const canopyGeo = new SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  canopyGeo.scale(0.85, 0.95, 2.4);
  const glass = new MeshStandardMaterial({
    color: 0x9fc4d8,
    roughness: 0.1,
    metalness: 0.6,
    transparent: true,
    opacity: 0.45,
    flatShading: true,
  });
  add(canopy, new Mesh(canopyGeo, glass), 0, 0.5, -0.1);
  add(canopy, new Mesh(new BoxGeometry(0.06, 0.06, 2.3), frame), 0, 0.98, -0.1);
  exterior.add(canopy);

  // --- Cockpit interior + eye ---
  buildCockpit(cockpit, dark, frame);
  const eye = named(new Object3D(), 'eye');
  eye.position.copy(EYE);

  // --- Hit zones (invisible boxes, used by the damage system later) ---
  const hitMat = new MeshBasicMaterial({ visible: false });
  const hit = (zone: string, w: number, h: number, d: number, x: number, y: number, z: number) =>
    add(root, named(new Mesh(new BoxGeometry(w, h, d), hitMat), `hit_${zone}`), x, y, z);
  hit('engine', 1.3, 1.3, 1.8, 0, 0, -3.8);
  hit('pilot', 0.7, 0.9, 1.0, 0, 0.5, -0.1);
  hit('fuel', 1.0, 0.8, 1.2, 0, -0.1, -1.7);
  hit('wing_L', 5.2, 0.3, 2.0, -3.0, -0.35, -0.9);
  hit('wing_R', 5.2, 0.3, 2.0, 3.0, -0.35, -0.9);
  hit('tail', 4.2, 2.0, 1.6, 0, 0.5, 4.3);
  hit('fuselage', 1.1, 1.1, 5.0, 0, 0, 1.0);

  root.add(exterior, cockpit, eye);
  return root;
}

function named<T extends Object3D>(o: T, name: string): T {
  o.name = name;
  return o;
}

function add<T extends Object3D>(parent: Object3D, o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

/** A control surface whose pivot sits on its hinge line (the surface extends behind it, +Z). */
function surface(name: string, geo: BoxGeometry, material: MeshStandardMaterial, x: number, y: number, hingeZ: number): Group {
  geo.computeBoundingBox();
  const depth = geo.boundingBox!.max.z - geo.boundingBox!.min.z;
  const pivot = named(new Group(), name);
  pivot.position.set(x, y, hingeZ);
  add(pivot, new Mesh(geo, material), 0, 0, depth / 2);
  return pivot;
}

function buildCockpit(cockpit: Group, dark: MeshStandardMaterial, frame: MeshStandardMaterial): void {
  const eyeY = EYE.y;
  const eyeZ = EYE.z;
  const panelZ = eyeZ - 0.72;
  const panelY = eyeY - 0.24;

  add(cockpit, new Mesh(new BoxGeometry(0.86, 0.26, 0.05), dark), 0, panelY, panelZ);
  // Lower panel / footwell so you can't see the ground through the floor.
  add(cockpit, new Mesh(new BoxGeometry(0.9, 0.5, 0.05), dark), 0, panelY - 0.36, panelZ + 0.01);
  add(cockpit, new Mesh(new BoxGeometry(0.9, 0.05, 0.22), frame), 0, panelY + 0.15, panelZ + 0.02);

  // Instrument dials.
  const faceMat = new MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.5 });
  const rimMat = new MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.4 });
  const needleMat = new MeshStandardMaterial({ color: 0xf2f2f2, emissive: 0x888888 });
  const dialPositions: [number, number][] = [
    [-0.3, 0.05], [-0.1, 0.05], [0.1, 0.05], [0.3, 0.05],
    [-0.2, -0.07], [0.2, -0.07],
  ];
  for (const [dx, dy] of dialPositions) {
    const dial = new Group();
    dial.position.set(dx, panelY + dy, panelZ + 0.027);
    dial.add(new Mesh(new CircleGeometry(0.045, 16), faceMat));
    add(dial, new Mesh(new RingGeometry(0.045, 0.053, 16), rimMat), 0, 0, 0.001);
    const needle = add(dial, new Mesh(new BoxGeometry(0.005, 0.036, 0.002), needleMat), 0, 0.018, 0.002);
    needle.rotation.z = dx * 6 + dy * 9;
    cockpit.add(dial);
  }

  // Reflector gunsight (the HUD draws the reticle itself).
  add(cockpit, new Mesh(new BoxGeometry(0.06, 0.05, 0.1), dark), 0, panelY + 0.2, panelZ + 0.1);
  const sightGlass = add(
    cockpit,
    new Mesh(
      new BoxGeometry(0.07, 0.07, 0.004),
      new MeshStandardMaterial({ color: 0x9fd8c0, transparent: true, opacity: 0.25, roughness: 0.1 }),
    ),
    0,
    panelY + 0.26,
    panelZ + 0.1,
  );
  sightGlass.rotation.x = -0.4;

  // Cockpit sills so you can't see through the fuselage.
  for (const side of [-1, 1]) {
    add(cockpit, new Mesh(new BoxGeometry(0.06, 0.3, 1.5), frame), side * 0.44, eyeY - 0.28, eyeZ - 0.1);
  }

  // Windscreen and canopy frame bars.
  const fr = (a: Vector3, b: Vector3) => cockpit.add(bar(a, b, 0.014, frame));
  const y0 = panelY + 0.15;
  const zWind = panelZ + 0.05;
  const y1 = eyeY + 0.2;
  const zTop = eyeZ - 0.25;
  fr(new Vector3(-0.42, y0, zWind), new Vector3(-0.3, y1, zTop));
  fr(new Vector3(0.42, y0, zWind), new Vector3(0.3, y1, zTop));
  fr(new Vector3(-0.3, y1, zTop), new Vector3(0.3, y1, zTop));
  fr(new Vector3(-0.3, y1, zTop), new Vector3(-0.44, y0, eyeZ + 0.7));
  fr(new Vector3(0.3, y1, zTop), new Vector3(0.44, y0, eyeZ + 0.7));
}

/** Trapezoidal wing planform, extruded into a thin slab. Shape x = span, y = forward. */
function planform(rootChord: number, tipChord: number, halfSpan: number, sweep: number, thickness: number): BufferGeometry {
  const rootLE = rootChord / 2;
  const rootTE = -rootChord / 2;
  const tipLE = rootLE - sweep;
  const tipTE = tipLE - tipChord;
  const shape = new Shape();
  shape.moveTo(-halfSpan, tipLE);
  shape.lineTo(0, rootLE);
  shape.lineTo(halfSpan, tipLE);
  shape.lineTo(halfSpan, tipTE);
  shape.lineTo(0, rootTE);
  shape.lineTo(-halfSpan, tipTE);
  shape.closePath();
  const geo = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2); // shape y -> -Z (forward), extrusion -> +Y
  geo.translate(0, -thickness / 2, 0);
  return geo;
}

/** Vertical fin. Shape x = forward, y = up. */
function finGeometry(): BufferGeometry {
  const shape = new Shape();
  shape.moveTo(1.0, 0);
  shape.lineTo(-0.7, 0);
  shape.lineTo(-0.7, 1.55);
  shape.lineTo(-0.15, 1.6);
  shape.closePath();
  const t = 0.1;
  const geo = new ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
  geo.rotateY(Math.PI / 2); // shape x -> -Z (forward), extrusion -> +X
  geo.translate(-t / 2, 0, 0);
  return geo;
}

/** Thin cylinder between two points. */
function bar(a: Vector3, b: Vector3, radius: number, material: MeshStandardMaterial): Mesh {
  const dir = b.clone().sub(a);
  const mesh = new Mesh(new CylinderGeometry(radius, radius, dir.length(), 5), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
  return mesh;
}
