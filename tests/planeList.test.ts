import { describe, expect, it } from 'vitest';
import { AIRCRAFT } from '../src/aircraft/specs';
import { nameMatches, PLANNED, planeStatuses } from '../src/lab/planeList';

describe('planes to build', () => {
  it('each plane on the list matches its own name and no other', () => {
    for (const plane of PLANNED) {
      const hits = PLANNED.filter((p) => nameMatches(p, plane.name)).map((p) => p.name);
      expect(hits, plane.name).toEqual([plane.name]);
    }
  });

  it('tells similar names apart', () => {
    const find = (n: string) => PLANNED.filter((p) => nameMatches(p, n)).map((p) => p.name);
    expect(find('Fokker D.VII')).toEqual(['Fokker D.VII']);
    expect(find('Fokker D VIII')).toEqual(['Fokker D.VIII']);
    expect(find('Albatros D.V')).toEqual(['Albatros D.V']);
    expect(find('Albatros D.III (Oeffag)')).toEqual(['Albatros D.III']);
    expect(find('Royal Aircraft Factory S.E.5a')).toEqual(['Royal Aircraft Factory SE5a']);
    expect(find('Phönix D.I')).toEqual(['Phönix D.I']);
    expect(find('My cool plane')).toEqual([]);
  });

  it('every built-in plane on the list is in the game, and every game plane is on the list', () => {
    for (const p of PLANNED.filter((x) => x.builtIn)) expect(AIRCRAFT.some((a) => a.id === p.builtIn), p.name).toBe(true);
    for (const a of AIRCRAFT.filter((x) => x.id !== 'prototype-fighter')) {
      expect(PLANNED.some((p) => p.builtIn === a.id), a.name).toBe(true);
    }
  });

  it('marks planes made in the Lab, and planes that need a feature', () => {
    const rows = planeStatuses(['Macchi M.5 (Gemini)', 'Sopwith F.1 Camel', 'Fokker D.VII']);
    const st = (n: string) => rows.find((r) => r.plane.name === n)!.status;
    expect(st('Macchi M.5')).toBe('mine');
    expect(st('Zeppelin-Staaken R.VI')).toBe('in-game');
    expect(st('Hannover CL.III')).toBe('in-game');
    expect(st('Nieuport 11 "Bébé"')).toBe('in-game');
    expect(st('Sopwith Pup')).toBe('in-game');
    expect(st('Fokker D.VII')).toBe('in-game'); // built in now, even if also made in the Lab
    expect(st('Sopwith Camel')).toBe('in-game');
    expect(st('Royal Aircraft Factory SE5a')).toBe('in-game');
    expect(st('Fokker D.VIII')).toBe('in-game');
    expect(st('Pfalz D.III')).toBe('in-game');
    expect(st('SPAD VII')).toBe('in-game');
    expect(st('Airco DH.2')).toBe('in-game');
    expect(st('Bristol F.2b Fighter')).toBe('in-game');
    expect(st('Sopwith 1½ Strutter')).toBe('in-game');
    expect(st('Felixstowe F.2A')).toBe('needs-feature');
  });
});
