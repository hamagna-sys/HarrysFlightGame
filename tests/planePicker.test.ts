import { describe, expect, it } from 'vitest';
import { estimatePerformance } from '../src/aircraft/performance';
import { AIRCRAFT } from '../src/aircraft/specs';
import { PLANNED } from '../src/lab/planeList';
import {
  countryOf,
  eraOf,
  filterAircraft,
  formatSortBadge,
  groupAircraft,
  metricValue,
  sideOf,
  statBarRanges,
} from '../src/ui/planePicker';

describe('hangar metadata (country & side)', () => {
  it('gives every built-in aircraft a country and side matching planeList.ts', () => {
    for (const spec of AIRCRAFT) {
      expect(spec.country, spec.id).toBeTruthy();
      expect(spec.side, spec.id).toMatch(/^(Allies|Central|Axis)$/);
      const entry = PLANNED.find((p) => p.builtIn === spec.id);
      expect(entry, spec.id).toBeDefined();
      expect(countryOf(spec), spec.id).toBe(entry!.country);
    }
  });

  it('infers side correctly for WW1 Central Powers vs WW2 Axis', () => {
    const dvii = AIRCRAFT.find((a) => a.id === 'fokker-dvii')!;
    const bf109 = AIRCRAFT.find((a) => a.id === 'bf109-e')!;
    const zero = AIRCRAFT.find((a) => a.id === 'a6m2-zero')!;
    const camel = AIRCRAFT.find((a) => a.id === 'sopwith-camel')!;
    expect(sideOf(dvii)).toBe('Central');
    expect(sideOf(bf109)).toBe('Axis');
    expect(sideOf(zero)).toBe('Axis');
    expect(sideOf(camel)).toBe('Allies');
  });
});

describe('hangar filtering & search', () => {
  it('filters by era, role/type, faction/side, and multi-term query', () => {
    const ww1Bombers = filterAircraft(AIRCRAFT, { era: 'WW1', type: 'Bomber' });
    expect(ww1Bombers.map((a) => a.id)).toEqual([
      'gotha-gv',
      'handley-page-o400',
      'zeppelin-staaken-rvi',
      'caproni-ca3',
      'ilya-muromets',
    ]);

    const ww1CentralBombers = filterAircraft(AIRCRAFT, { era: 'WW1', type: 'Bomber', side: 'Central' });
    expect(ww1CentralBombers.map((a) => a.id)).toEqual(['gotha-gv', 'zeppelin-staaken-rvi']);

    const ww2Axis = filterAircraft(AIRCRAFT, { era: 'WW2', side: 'Axis' });
    expect(ww2Axis.map((a) => a.id)).toEqual(['a6m2-zero', 'bf109-e']);

    const search = filterAircraft(AIRCRAFT, { query: 'italy bomber' });
    expect(search.map((a) => a.id)).toEqual(['caproni-ca3']);
  });
});

describe('hangar grouping & favorites pinning', () => {
  it('groups by Nation in canonical order', () => {
    const groups = groupAircraft(AIRCRAFT, 'country');
    expect(groups.map((g) => g.heading)).toEqual([
      'Britain',
      'France',
      'Germany',
      'Italy',
      'Austria-Hungary',
      'Russia',
      'USA',
      'Japan',
    ]);
  });

  it('groups by Side (Allies, Central, Axis)', () => {
    const groups = groupAircraft(AIRCRAFT, 'side');
    expect(groups.map((g) => g.heading)).toEqual(['Allies', 'Central', 'Axis']);
  });

  it('pins starred favorites at the top without duplicating them in other groups', () => {
    const favs = new Set(['sopwith-camel', 'fokker-dvii']);
    const groups = groupAircraft(AIRCRAFT, 'country', favs);
    expect(groups[0].heading).toBe('★ Favorites');
    expect(groups[0].isFavorites).toBe(true);
    expect(groups[0].planes.map((p) => p.id)).toEqual(['sopwith-camel', 'fokker-dvii']);
    const restIds = groups.slice(1).flatMap((g) => g.planes.map((p) => p.id));
    expect(restIds).not.toContain('sopwith-camel');
    expect(restIds).not.toContain('fokker-dvii');
  });

  it('sorts by Year, Speed, Climb, Turn, and Toughness with direction toggle and inline badges', () => {
    const ww1 = filterAircraft(AIRCRAFT, { era: 'WW1' });

    // Year defaults ascending (1911 Blériot XI-2 first).
    const byYearAsc = groupAircraft(ww1, 'year');
    expect(byYearAsc[0].heading).toBe('By Year (Oldest first)');
    expect(byYearAsc[0].planes[0].id).toBe('bleriot-xi');
    const byYearDesc = groupAircraft(ww1, 'year', undefined, 'desc');
    expect(byYearDesc[0].planes[0].year).toBe(1918);

    // Speed defaults descending (fastest WW1 plane first: Martinsyde Buzzard or Ansaldo SVA).
    const bySpeed = groupAircraft(ww1, 'speed')[0].planes;
    expect(metricValue(bySpeed[0], 'speed')).toBeGreaterThanOrEqual(metricValue(bySpeed[bySpeed.length - 1], 'speed'));
    expect(Number(formatSortBadge(bySpeed[0], 'speed').text)).toBeGreaterThan(220);

    // Climb defaults descending (SSW D.III / high climbers at top).
    const byClimb = groupAircraft(ww1, 'climb')[0].planes;
    expect(metricValue(byClimb[0], 'climb')).toBeGreaterThan(metricValue(byClimb[byClimb.length - 1], 'climb'));
    expect(formatSortBadge(byClimb[0], 'climb').title).toContain('m/s climb rate');

    // Turn defaults ascending (tightest circle / fewest seconds first).
    const byTurn = groupAircraft(ww1, 'turn')[0].planes;
    expect(metricValue(byTurn[0], 'turn')).toBeLessThan(metricValue(byTurn[byTurn.length - 1], 'turn'));
    expect(formatSortBadge(byTurn[0], 'turn').text).toMatch(/^\d+\.\ds$/);

    // Toughness defaults descending (Staaken R.VI at 2.9× first).
    const byTough = groupAircraft(AIRCRAFT, 'toughness')[0].planes;
    expect(byTough[0].id).toBe('zeppelin-staaken-rvi');
    expect(formatSortBadge(byTough[0], 'toughness').text).toBe('3×');
  });

  it('assigns every WW1 aircraft a British RFC/RAF role and filters/groups by all 5 roles', () => {
    const ww1 = filterAircraft(AIRCRAFT, { era: 'WW1' });
    expect(ww1).toHaveLength(56);
    const allowed = new Set(['Scout', 'Fighter-Recon', 'Army Cooperation', 'Ground Attack', 'Bomber']);
    for (const p of ww1) {
      expect(p.ww1Role, p.id).toBeTruthy();
      expect(allowed.has(p.ww1Role!), `${p.id}: ${p.ww1Role}`).toBe(true);
    }

    expect(filterAircraft(ww1, { type: 'Fighter-Recon' }).map((p) => p.id).sort()).toEqual([
      'ansaldo-sva',
      'bristol-f2b',
      'roland-cii',
      'sopwith-strutter',
    ]);
    expect(filterAircraft(ww1, { type: 'Army Cooperation' }).map((p) => p.id).sort()).toEqual([
      'bleriot-xi',
      'etrich-taube',
      'farman-mf7-longhorn',
      'raf-be2c',
      'raf-fe2b',
      'raf-re8',
      'salmson-2a2',
    ]);
    expect(filterAircraft(ww1, { type: 'Ground Attack' }).map((p) => p.id).sort()).toEqual([
      'airco-dh5',
      'breguet-14',
      'halberstadt-clii',
      'hannover-cliii',
      'junkers-ji',
      'sopwith-salamander',
    ]);
    expect(filterAircraft(ww1, { type: 'Scout' })).toHaveLength(34);
    expect(filterAircraft(ww1, { type: 'Bomber' })).toHaveLength(5);

    const byType = groupAircraft(ww1, 'type');
    expect(byType.map((g) => g.heading)).toEqual([
      'Scout',
      'Fighter-Recon',
      'Army Cooperation',
      'Ground Attack',
      'Bomber',
    ]);

    // Every WW1 Scout has a valid sub-role (Early-Scout, Interceptor, Pursuit).
    const scouts = filterAircraft(ww1, { type: 'Scout' });
    const allowedScout = new Set(['Early-Scout', 'Interceptor', 'Pursuit']);
    for (const s of scouts) {
      expect(s.scoutRole, s.id).toBeTruthy();
      expect(allowedScout.has(s.scoutRole!), `${s.id}: ${s.scoutRole}`).toBe(true);
    }
    expect(filterAircraft(ww1, { type: 'Scout', scoutRole: 'Early-Scout' })).toHaveLength(9);
    expect(filterAircraft(ww1, { type: 'Scout', scoutRole: 'Interceptor' })).toHaveLength(8);
    expect(filterAircraft(ww1, { type: 'Scout', scoutRole: 'Pursuit' })).toHaveLength(17);
  });

  it('keeps stat bars unclipped at 100% across all aircraft in their era', () => {
    const ERA_ORDER = ['WW1', 'Interwar', 'WW2', 'Cold War', 'Modern'];
    const clampPct = (v: number, lo: number, hi: number) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
    const ww1TurnPcts: number[] = [];

    for (const spec of AIRCRAFT) {
      const eraIdx = ERA_ORDER.indexOf(eraOf(spec));
      const r = statBarRanges(eraIdx);
      const perf = estimatePerformance(spec);
      const topAlt = spec.criticalAltitude ?? 0;
      const topKmh = (topAlt > 0 ? estimatePerformance(spec, topAlt).topSpeed : perf.topSpeed) * 3.6;
      const climbMs = perf.climbRate;
      const turnS = perf.turnRate > 0 ? (2 * Math.PI) / perf.turnRate : NaN;
      const rollDeg = (spec.maxRollRate * 180) / Math.PI;
      const diveKmh = spec.overspeed?.vne ? spec.overspeed.vne * 3.6 : NaN;

      if (Number.isFinite(topKmh)) expect(topKmh, `${spec.id} top`).toBeLessThan(r.top[1]);
      if (Number.isFinite(climbMs)) expect(climbMs, `${spec.id} climb`).toBeLessThan(r.climb[1]);
      if (Number.isFinite(turnS)) {
        expect(turnS, `${spec.id} turn`).toBeGreaterThan(r.turn[0]);
        if (eraIdx === 0) ww1TurnPcts.push(clampPct(-turnS, -r.turn[1], -r.turn[0]));
      }
      expect(rollDeg, `${spec.id} roll`).toBeLessThan(r.roll[1]);
      if (Number.isFinite(diveKmh)) expect(diveKmh, `${spec.id} dive`).toBeLessThan(r.dive[1]);
    }

    // WW1 turn bars shouldn't crowd the top end.
    const highTurnCount = ww1TurnPcts.filter((p) => p >= 85).length;
    expect(highTurnCount).toBeLessThanOrEqual(6);
  });
});
