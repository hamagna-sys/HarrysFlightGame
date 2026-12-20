import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PointLight } from 'three';
import { AIRCRAFT } from '../src/aircraft/specs';
import { MODELS } from '../src/aircraft/models';
import { bindAircraftModel } from '../src/aircraft/model/bindModel';
import { ModelAnimator } from '../src/aircraft/model/ModelAnimator';
import { createInputs } from '../src/flight/FlightModel';

describe('registered models', () => {
  for (const [id, factory] of Object.entries(MODELS)) {
    it(`"${id}" satisfies the model contract`, () => {
      const { report } = bindAircraftModel(factory());
      expect(report.errors).toEqual([]);
    });
  }

  it('every aircraft spec points at a registered model', () => {
    for (const spec of AIRCRAFT) expect(MODELS[spec.modelId], spec.id).toBeDefined();
  });

  it('the placeholder is a complete reference example (no warnings)', () => {
    const { model, report } = bindAircraftModel(MODELS['placeholder-fighter']());
    expect(report.warnings).toEqual([]);
    expect(model.propellers).toHaveLength(1);
    expect(model.muzzles).toHaveLength(4);
    expect(model.hitZones.size).toBe(7);
    expect(model.size.wingspan).toBeGreaterThan(10);
  });

  it('animates surfaces relative to their rest pose', () => {
    const { model } = bindAircraftModel(MODELS['placeholder-fighter']());
    const animator = new ModelAnimator(model);
    const controls = createInputs();
    controls.roll = 1;
    animator.animate(0.016, { controls, throttle: 1 });
    const left = model.surfaces.find((s) => s.kind === 'aileronL')!.node;
    const right = model.surfaces.find((s) => s.kind === 'aileronR')!.node;
    expect(left.rotation.x).toBeGreaterThan(0); // left trailing edge down
    expect(right.rotation.x).toBeLessThan(0); // right trailing edge up
  });
});

/** Minimal model built to the contract, with knobs to break it. */
function tinyPlane(opts: { flip?: boolean; scale?: number; eye?: boolean; light?: boolean } = {}) {
  const root = new Group();
  const exterior = new Group();
  exterior.name = 'exterior';
  const mat = new MeshBasicMaterial();
  exterior.add(new Mesh(new BoxGeometry(1, 1, 8), mat)); // fuselage
  exterior.add(new Mesh(new BoxGeometry(10, 0.2, 2), mat)); // wing
  const rudder = new Group();
  rudder.name = 'rudder';
  rudder.position.set(0, 0.5, 3.8);
  rudder.add(new Mesh(new BoxGeometry(0.1, 1, 0.4), mat));
  exterior.add(rudder);
  root.add(exterior);
  if (opts.eye !== false) {
    const eye = new Group();
    eye.name = 'eye';
    eye.position.set(0, 0.6, -0.5);
    root.add(eye);
  }
  if (opts.light) root.add(new PointLight());
  if (opts.flip) exterior.rotation.y = Math.PI;
  if (opts.scale) exterior.scale.setScalar(opts.scale);
  return root;
}

describe('model validator', () => {
  it('accepts a minimal valid model', () => {
    expect(bindAircraftModel(tinyPlane()).report.errors).toEqual([]);
  });

  it('catches a model facing the wrong way', () => {
    const errors = bindAircraftModel(tinyPlane({ flip: true })).report.errors.join(' ');
    expect(errors).toMatch(/face \+Z/);
  });

  it('catches wrong units (centimetres)', () => {
    const errors = bindAircraftModel(tinyPlane({ scale: 100 })).report.errors.join(' ');
    expect(errors).toMatch(/1 unit = 1 metre/);
  });

  it('requires an eye node', () => {
    expect(bindAircraftModel(tinyPlane({ eye: false })).report.errors.join(' ')).toMatch(/eye/);
  });

  it('removes lights and warns', () => {
    const { model, report } = bindAircraftModel(tinyPlane({ light: true }));
    expect(report.warnings.join(' ')).toMatch(/lights or cameras/);
    let lights = 0;
    model.root.traverse((o) => (lights += o.type === 'PointLight' ? 1 : 0));
    expect(lights).toBe(0);
  });
});

describe('propeller spin direction', () => {
  it('spins clockwise seen from the cockpit (negative Z rotation) for a clockwise spec', () => {
    const { model } = bindAircraftModel(MODELS['placeholder-fighter']());
    const animator = new ModelAnimator(model, 1);
    animator.animate(0.1, { controls: createInputs(), throttle: 1 });
    expect(model.propellers[0].node.rotation.z).toBeLessThan(0);
  });

  it('spins the other way for an anticlockwise spec', () => {
    const { model } = bindAircraftModel(MODELS['placeholder-fighter']());
    new ModelAnimator(model, -1).animate(0.1, { controls: createInputs(), throttle: 1 });
    expect(model.propellers[0].node.rotation.z).toBeGreaterThan(0);
  });
});

describe('airbrake parts', () => {
  it('open with the airbrake position', () => {
    const { model } = bindAircraftModel(MODELS['placeholder-fighter']());
    const brakes = model.surfaces.filter((s) => s.kind === 'airbrake');
    expect(brakes).toHaveLength(2);
    new ModelAnimator(model).animate(0.016, { controls: createInputs(), throttle: 1, airbrake: 1 });
    expect(brakes[0].node.rotation.x).toBeGreaterThan(1);
  });
});

describe('retractable gear', () => {
  it('hides gear in flight and shows it when gearDown is true', () => {
    const { model } = bindAircraftModel(MODELS['spitfire-mk1a']());
    expect(model.gear).not.toBeNull();
    const animator = new ModelAnimator(model);
    animator.animate(0.016, { controls: createInputs(), throttle: 1, gearDown: false });
    expect(model.gear!.visible).toBe(false);
    animator.animate(0.016, { controls: createInputs(), throttle: 0.2, gearDown: true });
    expect(model.gear!.visible).toBe(true);
  });
});

describe('crew figures', () => {
  it('every built-in aircraft has a pilot figure and gunners where defensive stations exist', () => {
    for (const spec of AIRCRAFT) {
      const { model } = bindAircraftModel(MODELS[spec.modelId]());
      expect(model.hiddenInCockpit.length, `${spec.id} missing pilot figure`).toBeGreaterThanOrEqual(1);
      if (model.gunners.length > 0) {
        expect(model.hiddenInGunner.length, `${spec.id} missing gunner figure`).toBeGreaterThanOrEqual(1);
        // Multi-crew bombers have a dedicated gunner figure at each station.
        if (spec.planeType === 'Bomber') {
          expect(model.hiddenInGunner.length, `${spec.id} bomber gunner count`).toBe(model.gunners.length);
        }
      }
    }
  });
});
