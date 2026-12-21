import { describe, expect, it } from 'vitest';
import { AIRCRAFT } from '../src/aircraft/specs';
import { PLANNED } from '../src/lab/planeList';
import { countryOf, filterAircraft, groupAircraft, sideOf } from '../src/ui/planePicker';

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
});
