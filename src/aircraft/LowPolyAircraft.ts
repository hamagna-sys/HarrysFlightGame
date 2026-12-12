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
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
  Shape,
  SphereGeometry,
  Vector3,
} from 'three';
import type { ControlInputs } from '../flight/FlightModel';
import type { AircraftSpec } from './types';

/**
 * Procedural low-poly placeholder aircraft.
 * Built nose-towards -Z, top +Y, right wing +X (see FlightModel axis convention).
 * Replace with a glTF model later; the public surface (root, setView, animate) stays.
 */
export class LowPolyAircraft {
  readonly root = new Group();
  private readonly exterior = new Group();
  private readonly cockpit = new Group();
  private readonly canopy: Mesh;
  private readonly canopyFrame: Mesh;
  private readonly propeller = new Group();
  private readonly propBlades = new Group();
  private readonly aileronLeft = new Group();
  private readonly aileronRight = new Group();
  private readonly elevator = new Group();
  private readonly rudder = new Group();

  constructor(spec: AircraftSpec) {
    const mat = (color: number, extra: Partial<ConstructorParameters<typeof MeshStandardMaterial>[0]> = {}) =>
      new MeshStandardMaterial({ color, flatShading: true, roughness: 0.75, metalness: 0.15, ...extra });
    const top = mat(spec.colors.top);
    const bottom = mat(spec.colors.bottom);
    const accent = mat(spec.colors.accent);
    const dark = mat(0x26282a, { roughness: 0.6 });
    const frame = mat(spec.colors.canopyFrame);

    // --- Fuselage ---
    const fuselageGeo = new CylinderGeometry(0.28, 0.62, 8, 8);
    fuselageGeo.rotateX(Math.PI / 2); // +Y (narrow end) -> +Z (tail)
    this.add(this.exterior, new Mesh(fuselageGeo, top), 0, 0, 0.6);

    const belly = new BoxGeometry(0.7, 0.35, 4.2);
    this.add(this.exterior, new Mesh(belly, bottom), 0, -0.4, -0.6);

    const cowl = new CylinderGeometry(0.66, 0.62, 1.3, 10);
    cowl.rotateX(Math.PI / 2);
    this.add(this.exterior, new Mesh(cowl, top), 0, 0, -3.9);

    const cowlRing = new CylinderGeometry(0.6, 0.66, 0.15, 10);
    cowlRing.rotateX(Math.PI / 2);
    this.add(this.exterior, new Mesh(cowlRing, accent), 0, 0, -4.6);

    const spinner = new ConeGeometry(0.28, 0.7, 10);
    spinner.rotateX(-Math.PI / 2); // tip -> -Z
    this.add(this.exterior, new Mesh(spinner, accent), 0, 0, -5.0);

    // --- Propeller ---
    this.propeller.position.set(0, 0, -4.75);
    for (let i = 0; i < 3; i++) {
      const blade = new Mesh(new BoxGeometry(0.18, 1.45, 0.04), dark);
      blade.position.y = 0.75;
      const arm = new Group();
      arm.rotation.z = (i * Math.PI * 2) / 3;
      blade.rotation.y = 0.35;
      arm.add(blade);
      this.propBlades.add(arm);
    }
    const disc = new Mesh(
      new CircleGeometry(1.5, 24),
      new MeshStandardMaterial({ color: 0x222222, transparent: true, opacity: 0.12, side: DoubleSide, depthWrite: false }),
    );
    this.propeller.add(this.propBlades, disc);
    this.exterior.add(this.propeller);

    // --- Wings ---
    const wing = new Mesh(planform(2.3, 1.1, 5.6, 0.35, 0.22), top);
    this.add(this.exterior, wing, 0, -0.35, -0.9);
    const wingUnder = new Mesh(planform(2.28, 1.08, 5.58, 0.35, 0.02), bottom);
    this.add(this.exterior, wingUnder, 0, -0.47, -0.9);

    // Ailerons hinge along the outer trailing edge.
    this.surface(this.aileronLeft, new BoxGeometry(2.0, 0.08, 0.38), top, -3.9, -0.35, -0.9 + 0.68);
    this.surface(this.aileronRight, new BoxGeometry(2.0, 0.08, 0.38), top, 3.9, -0.35, -0.9 + 0.68);

    // Wing-tip accent stripes.
    for (const side of [-1, 1]) {
      this.add(this.exterior, new Mesh(new BoxGeometry(0.4, 0.24, 1.0), accent), side * 5.35, -0.35, -0.75);
    }

    // --- Tail ---
    const stab = new Mesh(planform(1.3, 0.75, 2.1, 0.25, 0.12), top);
    this.add(this.exterior, stab, 0, 0.05, 3.85);
    this.surface(this.elevator, new BoxGeometry(3.6, 0.06, 0.4), top, 0, 0.05, 4.48);

    const fin = new Mesh(finGeometry(), top);
    this.add(this.exterior, fin, 0, 0.15, 4.2);
    this.rudderSetup(new BoxGeometry(0.08, 1.4, 0.45), top);

    // --- Canopy ---
    const canopyGeo = new SphereGeometry(0.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    canopyGeo.scale(0.85, 0.95, 2.4);
    this.canopy = new Mesh(
      canopyGeo,
      new MeshStandardMaterial({
        color: 0x9fc4d8,
        roughness: 0.1,
        metalness: 0.6,
        transparent: true,
        opacity: 0.45,
        flatShading: true,
      }),
    );
    this.add(this.exterior, this.canopy, 0, 0.5, -0.1);
    this.canopyFrame = new Mesh(new BoxGeometry(0.06, 0.06, 2.3), frame);
    this.add(this.exterior, this.canopyFrame, 0, 0.98, -0.1);

    // --- Cockpit interior (only shown in cockpit view) ---
    this.buildCockpit(spec, dark, frame);
    this.cockpit.visible = false;

    this.root.add(this.exterior, this.cockpit);
    this.root.traverse((o) => {
      if (o instanceof Mesh && !o.material.transparent) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  setView(mode: 'chase' | 'cockpit'): void {
    const inCockpit = mode === 'cockpit';
    this.cockpit.visible = inCockpit;
    this.canopy.visible = !inCockpit;
    this.canopyFrame.visible = !inCockpit;
  }

  /** Spin the prop and move control surfaces to match the inputs. */
  animate(dt: number, controls: ControlInputs, throttle: number): void {
    this.propeller.rotation.z += (20 + throttle * 45) * dt;
    this.aileronLeft.rotation.x = controls.roll * 0.4;
    this.aileronRight.rotation.x = -controls.roll * 0.4;
    this.elevator.rotation.x = -controls.pitch * 0.4;
    this.rudder.rotation.y = controls.yaw * 0.4;
  }

  private add(parent: Object3D, mesh: Mesh, x: number, y: number, z: number): Mesh {
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  /** A control surface whose pivot sits on its leading edge (hinge line). */
  private surface(pivot: Group, geo: BoxGeometry, material: MeshStandardMaterial, x: number, y: number, hingeZ: number) {
    geo.computeBoundingBox();
    const depth = geo.boundingBox!.max.z - geo.boundingBox!.min.z;
    const mesh = new Mesh(geo, material);
    mesh.position.z = depth / 2;
    pivot.position.set(x, y, hingeZ);
    pivot.add(mesh);
    this.exterior.add(pivot);
  }

  private rudderSetup(geo: BoxGeometry, material: MeshStandardMaterial) {
    const mesh = new Mesh(geo, material);
    mesh.position.set(0, 0.75, 0.22);
    this.rudder.position.set(0, 0.2, 4.95);
    this.rudder.add(mesh);
    this.exterior.add(this.rudder);
  }

  private buildCockpit(spec: AircraftSpec, dark: MeshStandardMaterial, frame: MeshStandardMaterial) {
    const [, eyeY, eyeZ] = spec.cockpitEye;
    const panelZ = eyeZ - 0.72;

    const panelY = eyeY - 0.24;
    const panel = new Mesh(new BoxGeometry(0.86, 0.26, 0.05), dark);
    this.add(this.cockpit, panel, 0, panelY, panelZ);
    // Lower panel / footwell so you can't see the ground through the floor.
    const lower = new Mesh(new BoxGeometry(0.9, 0.5, 0.05), dark);
    this.add(this.cockpit, lower, 0, panelY - 0.36, panelZ + 0.01);

    const coaming = new Mesh(new BoxGeometry(0.9, 0.05, 0.22), frame);
    this.add(this.cockpit, coaming, 0, panelY + 0.15, panelZ + 0.02);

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
      const rim = new Mesh(new RingGeometry(0.045, 0.053, 16), rimMat);
      rim.position.z = 0.001;
      const needle = new Mesh(new BoxGeometry(0.005, 0.036, 0.002), needleMat);
      needle.position.set(0, 0.018, 0.002);
      needle.rotation.z = dx * 6 + dy * 9;
      dial.add(rim, needle);
      this.cockpit.add(dial);
    }

    // Gunsight body (the HUD draws the reticle itself).
    const sight = new Mesh(new BoxGeometry(0.06, 0.05, 0.1), dark);
    this.add(this.cockpit, sight, 0, panelY + 0.2, panelZ + 0.1);
    const glass = new Mesh(
      new BoxGeometry(0.07, 0.07, 0.004),
      new MeshStandardMaterial({ color: 0x9fd8c0, transparent: true, opacity: 0.25, roughness: 0.1 }),
    );
    glass.rotation.x = -0.4;
    this.add(this.cockpit, glass, 0, panelY + 0.26, panelZ + 0.1);

    // Cockpit sills so you can't see through the fuselage.
    for (const side of [-1, 1]) {
      const sill = new Mesh(new BoxGeometry(0.06, 0.3, 1.5), frame);
      this.add(this.cockpit, sill, side * 0.44, eyeY - 0.28, eyeZ - 0.1);
    }

    // Windscreen and canopy frame bars.
    const fr = (a: Vector3, b: Vector3) => this.cockpit.add(bar(a, b, 0.014, frame));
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
