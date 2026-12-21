import { describe, expect, it } from 'vitest';
import promptDoc from '../docs/GEMINI_MODEL_PROMPT.md?raw';
import { bindAircraftModel } from '../src/aircraft/model/bindModel';
import { MODELS } from '../src/aircraft/models';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import { spadXIII } from '../src/aircraft/specs/spadXIII';
import { isBuiltInPlaneName, loadCustomPlanes } from '../src/lab/customPlanes';
import { compileModel, extractPrompt, parseAnswer, slugify } from '../src/lab/geminiImport';
import { buildSpec, climbRateOf, describePlane, measure, shortName, stallSpeedOf, topSpeedOf } from '../src/lab/specFromData';
import { GEMINI_ANSWER } from './fixtures/geminiAnswer';

describe('reading a Gemini answer', () => {
  it('finds the code and the data, ignoring the chatter', () => {
    const { code, data, problems } = parseAnswer(GEMINI_ANSWER);
    expect(problems).toEqual([]);
    expect(code).toContain('export function createAircraftModel');
    expect(data?.name).toBe('Royal Aircraft Factory S.E.5a');
    expect(data?.armament).toHaveLength(2); // despite the trailing comma
  });

  it('copes with a cut-off answer and with bare code', () => {
    const cut = GEMINI_ANSWER.slice(0, GEMINI_ANSWER.indexOf('And the data'));
    expect(parseAnswer(cut).code).toContain('createAircraftModel');
    const bare = parseAnswer('import * as THREE from "three";\nexport function createAircraftModel() { return new THREE.Group(); }');
    expect(bare.code).toContain('createAircraftModel');
  });

  it('explains what is missing', () => {
    expect(parseAnswer('Sorry, I cannot help with that.').problems.join(' ')).toMatch(/No model code/);
  });

  it('makes short ids from names', () => {
    expect(slugify('Royal Aircraft Factory S.E.5a')).toBe('royal-aircraft-factory-s-e-5a');
    expect(slugify('!!!')).toBe('plane');
  });
});

describe('compiling model code', () => {
  it('runs TypeScript and builds a valid model', () => {
    const factory = compileModel(parseAnswer(GEMINI_ANSWER).code!);
    const { model, report } = bindAircraftModel(factory());
    expect(report.errors).toEqual([]);
    expect(model.size.wingspan).toBeCloseTo(8.1, 1);
    expect(model.muzzles).toHaveLength(2);
  });

  it('gives readable errors', () => {
    expect(() => compileModel('const x: = ;')).toThrow(/doesn't compile/);
    expect(() => compileModel("import { x } from 'react';\nexport function createAircraftModel() { return x; }")).toThrow(/Only "three"/);
    expect(() => compileModel('export const nothing = 1;')).toThrow(/No createAircraftModel/);
    expect(() => compileModel('export function createAircraftModel() { return 5; }')()).toThrow(/THREE.Group/);
    expect(() => compileModel('export function createAircraftModel() { throw new Error("oops"); }')()).toThrow(/crashed: oops/);
  });
});

describe('measuring a model', () => {
  it("finds the Camel's wheels and tail skid where its spec has them", () => {
    const { model } = bindAircraftModel(MODELS['sopwith-camel']());
    const { gear } = measure(model);
    const real = sopwithCamel.gear!;
    expect(gear).not.toBeNull();
    expect(gear!.mainWheel[1]).toBeCloseTo(real.mainWheel[1], 1);
    expect(gear!.mainWheel[2]).toBeCloseTo(real.mainWheel[2], 1);
    expect(Math.abs(gear!.mainWheel[0] - real.mainWheel[0])).toBeLessThan(0.1);
    expect(gear!.tail[1]).toBeCloseTo(real.tail[1], 1);
    expect(Math.abs(gear!.tail[2] - real.tail[2])).toBeLessThan(0.2);
  });
});

describe('building a flight spec from the data', () => {
  const answer = parseAnswer(GEMINI_ANSWER);
  const { model } = bindAircraftModel(compileModel(answer.code!)());
  const { spec, notes } = buildSpec({ data: answer.data, model, id: 'custom-se5a', name: 'S.E.5a', calibrate: true });

  it('describes what the plane is like, not where it was made', () => {
    expect(spec.description).not.toMatch(/Lab/);
    expect(spec.description).toMatch(/^British biplane fighter/);
    expect(spec.description).toMatch(/hp/);
    expect(spec.description).toMatch(/km\/h top speed/);
  });

  it('uses the real figures', () => {
    expect(spec.mass).toBe(880);
    expect(spec.wingArea).toBe(22.8);
    expect(spec.enginePower).toBe(150_000);
    expect(spec.propeller?.rotation).toBe(-1);
    expect(spec.modelId).toBe('custom:custom-se5a');
    expect(spec.snapSpin).toBeUndefined();
    expect(notes.join(' ')).not.toMatch(/landing gear|tricycle/);
  });

  it('matches the real top speed and stall speed', () => {
    expect(topSpeedOf(spec) * 3.6).toBeGreaterThan(212);
    expect(topSpeedOf(spec) * 3.6).toBeLessThan(232);
    expect(stallSpeedOf(spec) * 3.6).toBeGreaterThan(74);
    expect(stallSpeedOf(spec) * 3.6).toBeLessThan(86);
  });

  it('matches the real climb (a little better at sea level)', () => {
    const climb = climbRateOf(spec);
    expect(climb).toBeGreaterThan(5.0);
    expect(climb).toBeLessThan(7.0);
  });

  it('gives it a short name for the buttons', () => {
    expect(spec.shortName).toBe('S.E.5a');
    expect(shortName('Supermarine Spitfire Mk IX')).toBe('Spitfire Mk IX');
    expect(shortName('Messerschmitt Bf 109 G-6')).toBe('Bf 109 G-6');
  });

  it('takes its gear from the model', () => {
    expect(spec.gear?.mainWheel[1]).toBeCloseTo(-1.5, 1);
    expect(spec.gear?.tail[2]).toBeGreaterThan(3);
    expect(spec.gear?.strikePoints?.length).toBeGreaterThanOrEqual(4);
  });

  it('borrows the handling of a similar plane', () => {
    expect(spec.pitchStability).toBe(spadXIII.pitchStability); // WW1 inline engine: SPAD
  });

  it('copes with no data at all', () => {
    const { spec: s, notes: n } = buildSpec({ data: null, model, id: 'x', name: 'X' });
    expect(s.mass).toBeGreaterThan(0);
    expect(Number.isFinite(s.cd0)).toBe(true);
    expect(n.length).toBeGreaterThan(0);
  });
});

describe('Gemini prompt', () => {
  it('copies the whole prompt, not just the part before the first code fence', () => {
    const prompt = extractPrompt(promptDoc);
    expect(prompt).not.toContain('```');
    expect(prompt).toContain('TypeScript code block');
    expect(prompt).toContain('"sources"');
    expect(prompt.trimEnd().endsWith('}')).toBe(true);
    expect(prompt.length).toBeGreaterThan(3000);
  });
});

describe('answers pasted without ``` fences', () => {
  const full = parseAnswer(GEMINI_ANSWER);
  const json = JSON.stringify(full.data, null, 2);
  const cases: [string, string][] = [
    ['bare code, then bare data', `${full.code}\n${json}\n`],
    ['bare data, then bare code', `${json}\n\n${full.code}`],
    ['fenced code, then bare data', '```typescript\n' + full.code + '```\n\n' + json],
  ];
  for (const [label, text] of cases) {
    it(`reads ${label}`, () => {
      const p = parseAnswer(text);
      expect(p.problems).toEqual([]);
      expect(p.data).toEqual(full.data);
      expect(p.code).not.toContain('"wingspan_m"');
      expect(() => compileModel(p.code!)()).not.toThrow();
    });
  }
});

describe('plane descriptions', () => {
  const dvii = {
    country: 'Germany', year: 1918, role: 'Fighter', wings: 2, engines: 1, engineType: 'Inline',
    enginePowerPerEngine_kW: 134, topSpeed_kmh: 200, climbRate_ms: 3.9, stallSpeed_kmh: 85,
  };

  it('says what it is and how it flies', () => {
    expect(describePlane(dvii, 'spad-xiii')).toBe(
      'German biplane fighter (1918) with a 180 hp inline engine. Steady and slow to climb: 200 km/h top speed, 3.9 m/s climb.',
    );
    expect(describePlane({ ...dvii, engineType: 'Rotary', wings: 3, topSpeed_kmh: 165, stallSpeed_kmh: 70 }, 'fokker-dr1')).toMatch(
      /^German triplane fighter \(1918\) with a 180 hp rotary engine\. Nimble, slow, slow to climb and gentle at low speed/,
    );
  });

  it('keeps engine codes in capitals', () => {
    expect(describePlane({ ...dvii, engineType: 'Inline v8' }, 'spad-xiii')).toMatch(/180 hp inline V8 engine/);
    expect(describePlane({ ...dvii, engineType: 'BMW inline' }, 'spad-xiii')).toMatch(/180 hp BMW inline engine/);
  });

  it('copes with missing figures', () => {
    expect(describePlane({}, 'prototype-fighter')).toBe('Plane.');
    expect(describePlane({ country: 'Ruritania', topSpeed_kmh: 190 }, 'x')).toBe('Plane from Ruritania. 190 km/h top speed.');
  });
});

describe('pruning superseded Lab planes', () => {
  it('recognises Lab drafts that now have a built-in plane, without catching neighbours', () => {
    expect(isBuiltInPlaneName('Fokker D.VII')).toBe(true);
    expect(isBuiltInPlaneName('Fokker D.VII (Gemini)')).toBe(true);
    expect(isBuiltInPlaneName('Fokker D7')).toBe(true);
    expect(isBuiltInPlaneName('Fokker D.VIII')).toBe(true);
    expect(isBuiltInPlaneName('Pfalz D.III')).toBe(true);
    expect(isBuiltInPlaneName('Sopwith Pup')).toBe(true);
    expect(isBuiltInPlaneName('Macchi M.5')).toBe(false);
    expect(isBuiltInPlaneName('Felixstowe F.2A')).toBe(false);
  });

  it('drops superseded Lab drafts from localStorage on load', () => {
    const store = new Map<string, string>();
    const prev = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    });
    try {
      store.set('hfg.custom', JSON.stringify([
        { id: 'custom-fokker-d-vii', name: 'Fokker D.VII' },
        { id: 'custom-macchi-m5', name: 'Macchi M.5' },
      ]));
      const loaded = loadCustomPlanes();
      expect(loaded.map((p) => p.name)).toEqual(['Macchi M.5']);
      expect(JSON.parse(store.get('hfg.custom')!)).toHaveLength(1);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prev });
    }
  });
});
