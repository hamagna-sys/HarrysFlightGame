import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type { AircraftSpec } from '../src/aircraft/types';
import { AIRCRAFT, choosePlane, DEFAULT_AIRCRAFT, DEFAULT_ENEMY } from '../src/aircraft/specs';
import { sopwithCamel } from '../src/aircraft/specs/sopwithCamel';
import { spadXIII } from '../src/aircraft/specs/spadXIII';
import { fokkerDr1 } from '../src/aircraft/specs/fokkerDr1';
import { fokkerDVII } from '../src/aircraft/specs/fokkerDVII';
import { se5a } from '../src/aircraft/specs/se5a';
import { albatrosDV } from '../src/aircraft/specs/albatrosDV';
import { nieuport17 } from '../src/aircraft/specs/nieuport17';
import { fokkerEIII } from '../src/aircraft/specs/fokkerEIII';
import { sopwithTriplane } from '../src/aircraft/specs/sopwithTriplane';
import { fokkerDVIII } from '../src/aircraft/specs/fokkerDVIII';
import { junkersDI } from '../src/aircraft/specs/junkersDI';
import { sopwithDolphin } from '../src/aircraft/specs/sopwithDolphin';
import { gothaGV } from '../src/aircraft/specs/gothaGV';
import { handleyPageO400 } from '../src/aircraft/specs/handleyPageO400';
import { a6m2Zero } from '../src/aircraft/specs/a6m2Zero';
import { spitfireMkIa } from '../src/aircraft/specs/spitfireMkIa';
import { bf109E } from '../src/aircraft/specs/bf109E';
import { p40Warhawk } from '../src/aircraft/specs/p40Warhawk';
import { ENEMY_LIVERIES } from '../src/aircraft/livery';
import { bindAircraftModel } from '../src/aircraft/model/bindModel';
import { MODELS } from '../src/aircraft/models';
import { checkModel } from '../src/lab/checks';
import { createInputs, FlightModel } from '../src/flight/FlightModel';
import { Instructor } from '../src/flight/Instructor';

const DT = 1 / 120;

function fly(spec: AircraftSpec, alt: number, kmh: number, seconds: number, aimFn: (fm: FlightModel) => Vector3) {
  const fm = new FlightModel(spec);
  fm.reset(new Vector3(0, alt, 0), 0, kmh / 3.6, 1);
  const ins = new Instructor();
  const c = createInputs();
  let minAlt = alt;
  for (let i = 0; i < seconds / DT; i++) {
    c.throttle = 1;
    ins.update(fm, aimFn(fm), c, DT);
    fm.step(DT, c);
    minAlt = Math.min(minAlt, fm.position.y);
  }
  return { fm, minAlt };
}
const level = (fm: FlightModel) => new Vector3(0, Math.sin(fm.alpha), -Math.cos(fm.alpha));
const topSpeed = (spec: AircraftSpec) => fly(spec, 50, 150, 120, level).fm.airspeed * 3.6;
const stallSpeed = (spec: AircraftSpec) =>
  Math.sqrt((2 * spec.mass * 9.81) / (1.225 * spec.wingArea * spec.clAlpha * spec.stallAlpha)) * 3.6;
function climbRate(spec: AircraftSpec) {
  // Best climb: try a few pitch angles and keep the best.
  let best = -Infinity;
  for (const deg of [6, 9, 12, 15, 18, 21]) {
    const a = (deg * Math.PI) / 180;
    const { fm } = fly(spec, 100, 130, 60, () => new Vector3(0, Math.sin(a), -Math.cos(a)));
    best = Math.max(best, (fm.position.y - 100) / 60);
  }
  return best;
}
/** Seconds to turn through 180° at full throttle, aiming hard to one side. */
function halfTurn(spec: AircraftSpec, side: number, kmh = 150) {
  const fm = new FlightModel(spec);
  fm.reset(new Vector3(0, 1500, 0), 0, kmh / 3.6, 1);
  const ins = new Instructor();
  const c = createInputs();
  let turned = 0;
  let last = fm.heading();
  for (let i = 0; i < 20 / DT; i++) {
    c.throttle = 1;
    const h = fm.heading() + side * 1.2;
    ins.update(fm, new Vector3(Math.sin(h) * Math.cos(fm.alpha), Math.sin(fm.alpha), -Math.cos(h) * Math.cos(fm.alpha)), c, DT);
    fm.step(DT, c);
    let d = fm.heading() - last;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    turned += Math.abs(d);
    last = fm.heading();
    if (turned >= Math.PI) return { time: i * DT, fm };
  }
  return { time: Infinity, fm };
}

/**
 * Aim the nose steeply up and hold it there for 20 s, until the plane runs out of speed: how
 * high the nose stays at the end, and the most it rolls off level (a stall drops a wing).
 */
function hangOnProp(spec: AircraftSpec, deg = 70) {
  const fm = new FlightModel(spec);
  fm.reset(new Vector3(0, 1500, 0), 0, 130 / 3.6, 1);
  const ins = new Instructor();
  const c = createInputs();
  const a = (deg * Math.PI) / 180;
  let maxBank = 0;
  for (let i = 0; i < 20 / DT; i++) {
    c.throttle = 1;
    ins.update(fm, new Vector3(0, Math.sin(a), -Math.cos(a)), c, DT);
    fm.step(DT, c);
    maxBank = Math.max(maxBank, Math.abs(fm.bankAngle()));
  }
  return { nose: (Math.asin(fm.forward().y) * 180) / Math.PI, maxBank: (maxBank * 180) / Math.PI };
}

describe('plane line-up', () => {
  it('Camel for you, SPAD for the enemy by default', () => {
    expect(DEFAULT_AIRCRAFT.id).toBe('sopwith-camel');
    expect(DEFAULT_ENEMY.id).toBe('spad-xiii');
    expect(AIRCRAFT.map((a) => a.id)).toEqual([
      'sopwith-camel', 'spad-xiii', 'fokker-dr1', 'fokker-dvii', 'se5a', 'albatros-dv', 'nieuport-17',
      'fokker-eiii', 'sopwith-triplane', 'fokker-dviii', 'junkers-di', 'sopwith-dolphin',
      'airco-dh2', 'raf-fe2b', 'bristol-f2b', 'halberstadt-clii',
      'gotha-gv', 'handley-page-o400',
      'a6m2-zero', 'spitfire-mk1a', 'bf109-e', 'p40-warhawk',
    ]);
  });

  it('every plane has an enemy livery that actually changes its colours', () => {
    for (const spec of AIRCRAFT) {
      const livery = ENEMY_LIVERIES[spec.modelId] ?? {};
      expect(Object.keys(livery).length, spec.id).toBeGreaterThan(0);
      // Every colour the livery swaps must really be on the model, or the swap does nothing.
      const colours = new Set<number>();
      MODELS[spec.modelId]().traverse((o) => {
        const m = (o as { material?: { color?: { getHex(): number } } | { color?: { getHex(): number } }[] }).material;
        for (const mat of Array.isArray(m) ? m : m ? [m] : []) if (mat.color) colours.add(mat.color.getHex());
      });
      for (const from of Object.keys(livery)) expect(colours.has(Number(from)), `${spec.id} ${Number(from).toString(16)}`).toBe(true);
    }
  });

  it('picks planes from the URL, ignoring unknown ids', () => {
    expect(choosePlane('player', new URLSearchParams('plane=fokker-dr1')).id).toBe('fokker-dr1');
    expect(choosePlane('enemy', new URLSearchParams('enemy=sopwith-camel')).id).toBe('sopwith-camel');
    expect(choosePlane('player', new URLSearchParams('plane=nope')).id).toBe('sopwith-camel');
  });
});

describe.each([
  ['SPAD XIII', spadXIII, { span: 8.25, length: [6.0, 6.5], ailerons: 2, muzzles: 2 }],
  ['Fokker Dr.I', fokkerDr1, { span: 7.19, length: [5.5, 6.0], ailerons: 2, muzzles: 2 }],
  ['Fokker D.VII', fokkerDVII, { span: 8.9, length: [6.8, 7.1], ailerons: 2, muzzles: 2 }],
  ['SE5a', se5a, { span: 8.11, length: [6.1, 6.6], ailerons: 4, muzzles: 2 }],
  ['Albatros D.V', albatrosDV, { span: 9.04, length: [7.0, 7.6], ailerons: 2, muzzles: 2 }],
  ['Nieuport 17', nieuport17, { span: 8.16, length: [5.5, 6.1], ailerons: 2, muzzles: 2 }],
  ['Fokker E.III', fokkerEIII, { span: 9.52, length: [6.9, 7.5], ailerons: 2, muzzles: 1 }],
  ['Sopwith Triplane', sopwithTriplane, { span: 8.08, length: [5.4, 6.0], ailerons: 6, muzzles: 1 }],
  ['Fokker D.VIII', fokkerDVIII, { span: 8.34, length: [5.6, 6.2], ailerons: 2, muzzles: 2 }],
  ['Junkers D.I', junkersDI, { span: 9.0, length: [6.9, 7.6], ailerons: 2, muzzles: 2 }],
  ['Sopwith Dolphin', sopwithDolphin, { span: 9.91, length: [6.4, 7.1], ailerons: 4, muzzles: 2 }],
] as const)('%s', (_name, spec, dims) => {
  it('has a complete, valid model', () => {
    const { model, report } = bindAircraftModel(MODELS[spec.modelId]());
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(model.size.wingspan).toBeCloseTo(dims.span, 1);
    expect(model.size.length).toBeGreaterThan(dims.length[0]);
    expect(model.size.length).toBeLessThan(dims.length[1]);
    expect(model.surfaces.filter((s) => s.kind === 'aileronL' || s.kind === 'aileronR')).toHaveLength(dims.ailerons);
    expect(model.muzzles).toHaveLength(dims.muzzles);
    expect(model.hitZones.size).toBe(7);
  });

  it('flies straight and level without falling out of the sky', () => {
    const { minAlt, fm } = fly(spec, 1000, 150, 20, level);
    expect(minAlt).toBeGreaterThan(950);
    expect(fm.structuralFailure).toBe(false);
  });

  it('turns both ways under mouse aim', () => {
    for (const side of [1, -1]) {
      const { time, fm } = halfTurn(spec, side);
      expect(time).toBeLessThan(9);
      expect(fm.position.y).toBeGreaterThan(1350);
      expect(fm.structuralFailure).toBe(false);
    }
  });
});

describe('SPAD XIII', () => {
  it('matches the real top speed (~211-218 km/h)', () => {
    const kmh = topSpeed(spadXIII);
    expect(kmh).toBeGreaterThan(205);
    expect(kmh).toBeLessThan(225);
  });
  it('stalls faster than the Camel (~90 km/h)', () => {
    expect(stallSpeed(spadXIII)).toBeGreaterThan(stallSpeed(sopwithCamel));
    expect(stallSpeed(spadXIII)).toBeGreaterThan(82);
    expect(stallSpeed(spadXIII)).toBeLessThan(98);
  });
  it('climbs hard (~7-9 m/s at sea level), better than the Camel', () => {
    const rate = climbRate(spadXIII);
    expect(rate).toBeGreaterThan(climbRate(sopwithCamel));
    expect(rate).toBeLessThan(10);
  });
  it('out-runs and out-dives the Camel, but turns wider', () => {
    expect(topSpeed(spadXIII)).toBeGreaterThan(topSpeed(sopwithCamel) + 15);
    expect(spadXIII.overspeed!.vne).toBeGreaterThan(sopwithCamel.overspeed!.vne);
    expect(halfTurn(spadXIII, -1).time).toBeGreaterThan(halfTurn(sopwithCamel, -1).time);
  });
});

describe('Fokker Dr.I', () => {
  it('matches the real top speed (~165-185 km/h)', () => {
    const kmh = topSpeed(fokkerDr1);
    expect(kmh).toBeGreaterThan(163);
    expect(kmh).toBeLessThan(188);
  });
  it('stalls slower than the Camel', () => {
    expect(stallSpeed(fokkerDr1)).toBeLessThan(stallSpeed(sopwithCamel));
    expect(stallSpeed(fokkerDr1)).toBeGreaterThan(60);
  });
  it('out-climbs the Camel', () => {
    expect(climbRate(fokkerDr1)).toBeGreaterThan(climbRate(sopwithCamel));
  });
  it('turns tighter than the Camel to the left, and than the SPAD both ways', () => {
    expect(halfTurn(fokkerDr1, -1).time).toBeLessThan(halfTurn(sopwithCamel, -1).time - 0.5);
    for (const side of [1, -1]) expect(halfTurn(fokkerDr1, side).time).toBeLessThan(halfTurn(spadXIII, side).time);
  });
  it('is slower than the Camel', () => {
    expect(topSpeed(fokkerDr1)).toBeLessThan(topSpeed(sopwithCamel));
  });
});

describe('Fokker D.VII', () => {
  it('matches the BMW-engined D.VII F top speed (~195-200 km/h): faster than the Camel, slower than the SPAD', () => {
    const kmh = topSpeed(fokkerDVII);
    expect(kmh).toBeGreaterThan(185);
    expect(kmh).toBeLessThan(204);
    expect(kmh).toBeLessThan(topSpeed(spadXIII) - 10);
  });
  it('stalls between the Dr.I and the SPAD', () => {
    expect(stallSpeed(fokkerDVII)).toBeGreaterThan(stallSpeed(fokkerDr1));
    expect(stallSpeed(fokkerDVII)).toBeLessThan(stallSpeed(spadXIII));
  });
  it('climbs about as well as the Camel, behind the SPAD', () => {
    const rate = climbRate(fokkerDVII);
    expect(rate).toBeGreaterThan(climbRate(sopwithCamel) - 0.5);
    expect(rate).toBeLessThan(climbRate(spadXIII));
  });
  it('turns tighter than the SPAD, but the Camel out-turns it to the right', () => {
    for (const side of [1, -1]) expect(halfTurn(fokkerDVII, side).time).toBeLessThan(halfTurn(spadXIII, side).time);
    expect(halfTurn(sopwithCamel, 1).time).toBeLessThan(halfTurn(fokkerDVII, 1).time - 0.5);
  });
  it('hangs nose-high on its propeller without dropping a wing', () => {
    const dvii = hangOnProp(fokkerDVII);
    expect(dvii.nose).toBeGreaterThan(55);
    expect(dvii.maxBank).toBeLessThan(8);
    expect(dvii.nose).toBeGreaterThan(hangOnProp(spadXIII).nose + 8);
    for (const other of [sopwithCamel, spadXIII, fokkerDr1]) expect(dvii.maxBank).toBeLessThan(hangOnProp(other).maxBank);
  });
});

describe('SE5a', () => {
  it('matches the real top speed (~210-225 km/h): fast, right up with the SPAD', () => {
    const kmh = topSpeed(se5a);
    expect(kmh).toBeGreaterThan(205);
    expect(kmh).toBeLessThan(228);
  });
  it('stalls slower than the SPAD', () => {
    expect(stallSpeed(se5a)).toBeLessThan(stallSpeed(spadXIII));
    expect(stallSpeed(se5a)).toBeGreaterThan(72);
  });
  it('climbs strongly (~5.5-7 m/s)', () => {
    const rate = climbRate(se5a);
    expect(rate).toBeGreaterThan(5.3);
    expect(rate).toBeLessThan(7.5);
  });
});

describe('Albatros D.V', () => {
  it('matches the real top speed (~180-196 km/h)', () => {
    const kmh = topSpeed(albatrosDV);
    expect(kmh).toBeGreaterThan(178);
    expect(kmh).toBeLessThan(200);
  });
  it('stalls between the Dr.I and the SPAD', () => {
    expect(stallSpeed(albatrosDV)).toBeGreaterThan(stallSpeed(fokkerDr1));
    expect(stallSpeed(albatrosDV)).toBeLessThan(stallSpeed(spadXIII) + 4);
  });
  it('has a lower dive limit than the SPAD and SE5a', () => {
    expect(albatrosDV.overspeed!.vne).toBeLessThan(spadXIII.overspeed!.vne);
    expect(albatrosDV.overspeed!.vne).toBeLessThan(se5a.overspeed!.vne);
  });
});

describe('Nieuport 17', () => {
  it('matches the real 1916 top speed (~168-182 km/h): slower than the Camel and SPAD', () => {
    const kmh = topSpeed(nieuport17);
    expect(kmh).toBeGreaterThan(165);
    expect(kmh).toBeLessThan(185);
    expect(kmh).toBeLessThan(topSpeed(spadXIII) - 25);
  });
  it('stalls gently and turns tighter than the SPAD both ways', () => {
    expect(stallSpeed(nieuport17)).toBeLessThan(stallSpeed(spadXIII));
    for (const side of [1, -1]) expect(halfTurn(nieuport17, side).time).toBeLessThan(halfTurn(spadXIII, side).time);
  });
});

describe.each([
  ['Gotha G.V', gothaGV, { span: 23.65, length: [12.0, 13.0], ailerons: 2, muzzles: 2, props: 2, topKmh: [130, 150], stallKmh: [66, 80] }],
  ['Handley Page O/400', handleyPageO400, { span: 30.48, length: [18.8, 20.0], ailerons: 2, muzzles: 2, props: 2, topKmh: [148, 166], stallKmh: [63, 76] }],
] as const)('%s (heavy bomber)', (_name, spec, dims) => {
  it('has a complete, valid twin-engine bomber model', () => {
    const { model, report } = bindAircraftModel(MODELS[spec.modelId]());
    expect(report.errors).toEqual([]);
    // Pushers and wing-mounted nacelles behind the forward cockpit trigger only the expected aft-propeller warning.
    const unexpectedWarnings = report.warnings.filter((w) => !w.includes('behind the pilot'));
    expect(unexpectedWarnings).toEqual([]);
    expect(model.size.wingspan).toBeCloseTo(dims.span, 1);
    expect(model.size.length).toBeGreaterThan(dims.length[0]);
    expect(model.size.length).toBeLessThan(dims.length[1]);
    expect(model.propellers).toHaveLength(dims.props);
    expect(model.surfaces.filter((s) => s.kind === 'aileronL' || s.kind === 'aileronR')).toHaveLength(dims.ailerons);
    expect(model.muzzles).toHaveLength(dims.muzzles);
    expect(model.hitZones.size).toBe(8);
    expect(model.gunnerHitZones).toHaveLength(2);
  });

  it('flies straight and level and matches bomber speeds', () => {
    const { minAlt, fm } = fly(spec, 1000, 125, 20, level);
    expect(minAlt).toBeGreaterThan(950);
    expect(fm.structuralFailure).toBe(false);
    const kmh = topSpeed(spec);
    expect(kmh).toBeGreaterThan(dims.topKmh[0]);
    expect(kmh).toBeLessThan(dims.topKmh[1]);
    expect(stallSpeed(spec)).toBeGreaterThan(dims.stallKmh[0]);
    expect(stallSpeed(spec)).toBeLessThan(dims.stallKmh[1]);
  });

  it('turns both ways under mouse aim', () => {
    for (const side of [1, -1]) {
      const { time, fm } = halfTurn(spec, side, 130);
      expect(time).toBeLessThan(20);
      expect(fm.position.y).toBeGreaterThan(1200);
      expect(fm.structuralFailure).toBe(false);
    }
  });
});

function ww2TopSpeed(spec: AircraftSpec, wep = false, startKmh = 460) {
  const fm = new FlightModel(spec);
  fm.reset(new Vector3(0, 50, 0), 0, startKmh / 3.6, 1);
  const ins = new Instructor();
  const c = createInputs();
  const duration = wep ? 60 : 90;
  for (let i = 0; i < duration / DT; i++) {
    c.throttle = 1;
    c.wep = wep;
    ins.update(fm, level(fm), c, DT);
    fm.step(DT, c);
  }
  return fm.airspeed * 3.6;
}

function ww2ClimbRate(spec: AircraftSpec) {
  let best = -Infinity;
  for (const deg of [10, 14, 18, 22, 26]) {
    const a = (deg * Math.PI) / 180;
    const { fm } = fly(spec, 100, 240, 45, () => new Vector3(0, Math.sin(a), -Math.cos(a)));
    best = Math.max(best, (fm.position.y - 100) / 45);
  }
  return best;
}

function ww2HalfTurn(spec: AircraftSpec, side: number, kmh = 400) {
  return halfTurn(spec, side, kmh);
}

function ww2TakeOff(spec: AircraftSpec) {
  const flatGround = { heightAt: () => 50, isWater: () => false };
  const fm = new FlightModel(spec);
  fm.ground = flatGround;
  fm.placeOnGround(0, 0, Math.PI / 2);
  const ins = new Instructor();
  const c = createInputs();
  let liftOffDist: number | null = null;
  for (let i = 0; i < 40 / DT && !fm.crashReason; i++) {
    const up = fm.airspeed * 3.6 > 200 ? 0.18 : 0;
    c.throttle = 1;
    ins.update(fm, new Vector3(Math.cos(up), Math.sin(up), 0), c, DT);
    fm.step(DT, c);
    if (liftOffDist === null && !fm.onGround) {
      liftOffDist = fm.position.x;
      break;
    }
  }
  return { fm, liftOffDist };
}

describe.each([
  ['A6M2 Zero', a6m2Zero, { span: 12.0, length: [8.8, 9.4], muzzles: 4, topKmh: [425, 455], stallKmh: [115, 130], climbMs: [13.5, 18.0] }],
  ['Spitfire Mk Ia', spitfireMkIa, { span: 11.23, length: [8.8, 9.45], muzzles: 8, topKmh: [450, 480], stallKmh: [118, 136], climbMs: [13.0, 18.0] }],
  ['Bf 109 E', bf109E, { span: 9.87, length: [8.4, 9.0], muzzles: 4, topKmh: [455, 485], stallKmh: [132, 150], climbMs: [15.0, 21.0] }],
  ['P-40E Warhawk', p40Warhawk, { span: 11.38, length: [9.35, 10.0], muzzles: 6, topKmh: [470, 505], stallKmh: [142, 160], climbMs: [10.5, 15.0] }],
] as const)('%s (WW2 fighter)', (_name, spec, dims) => {
  it('has a complete, zero-warning WW2 model', () => {
    const { model, report } = bindAircraftModel(MODELS[spec.modelId]());
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    expect(checkModel(model, report, null).filter((c) => c.level !== 'pass')).toEqual([]);
    expect(Math.abs(model.size.wingspan - dims.span)).toBeLessThanOrEqual(0.15);
    expect(model.size.length).toBeGreaterThan(dims.length[0]);
    expect(model.size.length).toBeLessThan(dims.length[1]);
    expect(model.surfaces.filter((s) => s.kind === 'aileronL' || s.kind === 'aileronR')).toHaveLength(2);
    expect(model.surfaces.filter((s) => s.kind === 'flapL' || s.kind === 'flapR')).toHaveLength(2);
    expect(model.muzzles).toHaveLength(dims.muzzles);
    expect(model.hitZones.size).toBe(7);
    expect(model.gear).not.toBeNull();
    expect(model.hiddenInCockpit.length).toBeGreaterThanOrEqual(1);
  });

  it('flies level, turns both ways, and boosts with WEP', () => {
    const { minAlt, fm } = fly(spec, 1000, 400, 20, level);
    expect(minAlt).toBeGreaterThan(950);
    expect(fm.structuralFailure).toBe(false);

    for (const side of [1, -1]) {
      const turn = ww2HalfTurn(spec, side, 400);
      expect(turn.time).toBeLessThan(12);
      expect(turn.fm.structuralFailure).toBe(false);
    }

    const dry = ww2TopSpeed(spec, false);
    const wet = ww2TopSpeed(spec, true, dry);
    expect(dry).toBeGreaterThan(dims.topKmh[0]);
    expect(dry).toBeLessThan(dims.topKmh[1]);
    expect(wet - dry).toBeGreaterThanOrEqual(15);

    const stall = stallSpeed(spec);
    expect(stall).toBeGreaterThan(dims.stallKmh[0]);
    expect(stall).toBeLessThan(dims.stallKmh[1]);

    const climb = ww2ClimbRate(spec);
    expect(climb).toBeGreaterThan(dims.climbMs[0]);
    expect(climb).toBeLessThan(dims.climbMs[1]);
  });

  it('takes off cleanly from a flat runway within 700 m without prop-strike', () => {
    const { fm, liftOffDist } = ww2TakeOff(spec);
    expect(fm.crashReason).toBeNull();
    expect(liftOffDist).not.toBeNull();
    expect(liftOffDist!).toBeLessThan(700);
  });
});

describe('WW2 fighter head-to-head character', () => {
  it('Zero turns tightest, stalls slowest, and has the lowest dive limit', () => {
    const zTurn = ww2HalfTurn(a6m2Zero, 1, 350).time;
    expect(zTurn).toBeLessThan(ww2HalfTurn(spitfireMkIa, 1, 350).time);
    expect(zTurn).toBeLessThan(ww2HalfTurn(bf109E, 1, 350).time);
    expect(zTurn).toBeLessThan(ww2HalfTurn(p40Warhawk, 1, 350).time);
    expect(stallSpeed(a6m2Zero)).toBeLessThan(stallSpeed(spitfireMkIa));
    expect(stallSpeed(a6m2Zero)).toBeLessThan(stallSpeed(bf109E));
    expect(stallSpeed(a6m2Zero)).toBeLessThan(stallSpeed(p40Warhawk));
    expect(a6m2Zero.overspeed!.vne).toBeLessThan(spitfireMkIa.overspeed!.vne);
    expect(a6m2Zero.overspeed!.vne).toBeLessThan(bf109E.overspeed!.vne);
    expect(a6m2Zero.overspeed!.vne).toBeLessThan(p40Warhawk.overspeed!.vne);
  });

  it('Spitfire Mk Ia and Bf 109 E out-run the Zero at sea level', () => {
    const z = ww2TopSpeed(a6m2Zero);
    expect(ww2TopSpeed(spitfireMkIa)).toBeGreaterThan(z + 20);
    expect(ww2TopSpeed(bf109E)).toBeGreaterThan(z + 20);
  });

  it('Bf 109 E out-climbs the P-40E Warhawk', () => {
    expect(ww2ClimbRate(bf109E)).toBeGreaterThan(ww2ClimbRate(p40Warhawk) + 2);
  });

  it('P-40E Warhawk has the highest dive limit and control lock speed', () => {
    expect(p40Warhawk.overspeed!.vne * 3.6).toBeCloseTo(800, 0);
    expect(p40Warhawk.overspeed!.vne).toBeGreaterThan(bf109E.overspeed!.vne);
    expect(p40Warhawk.overspeed!.vne).toBeGreaterThan(spitfireMkIa.overspeed!.vne);
    expect(p40Warhawk.controlLockSpeed).toBeGreaterThan(bf109E.controlLockSpeed);
    expect(p40Warhawk.controlLockSpeed).toBeGreaterThan(spitfireMkIa.controlLockSpeed);
    expect(p40Warhawk.controlLockSpeed).toBeGreaterThan(a6m2Zero.controlLockSpeed);
  });
});

describe('toughness ratings', () => {
  it('stay in a sensible range for every plane', () => {
    for (const spec of AIRCRAFT) {
      const t = spec.toughness ?? 1;
      if (spec.planeType === 'Bomber') {
        expect(t, spec.id).toBeGreaterThanOrEqual(1.8);
        expect(t, spec.id).toBeLessThanOrEqual(3.0);
      } else {
        expect(t, spec.id).toBeGreaterThanOrEqual(0.8);
        expect(t, spec.id).toBeLessThanOrEqual(1.6);
      }
    }
  });

  it('the 1915 Eindecker is no tougher than the later WW1 fighters', () => {
    // At 1.5 it was close to unkillable in a player's hands.
    const ww1 = AIRCRAFT.filter((s) => s.era === 'WW1' && s.planeType === 'Fighter' && s !== fokkerEIII);
    const toughest = Math.max(...ww1.map((s) => s.toughness ?? 1));
    expect(fokkerEIII.toughness ?? 1).toBeLessThan(toughest);
  });

  it('the P-40E is the most rugged WW2 fighter and the Zero the most fragile', () => {
    const ww2 = [a6m2Zero, spitfireMkIa, bf109E, p40Warhawk];
    const t = (s: AircraftSpec) => s.toughness ?? 1;
    for (const s of ww2) if (s !== p40Warhawk) expect(t(p40Warhawk)).toBeGreaterThan(t(s));
    for (const s of ww2) if (s !== a6m2Zero) expect(t(a6m2Zero)).toBeLessThan(t(s));
  });
});
