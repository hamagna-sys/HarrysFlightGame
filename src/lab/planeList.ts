/**
 * The planes we plan to add (see ROADMAP.md, "WW1 planes to add"). The Model Lab shows this list and
 * marks each plane: in the game, made in the Lab on this computer, still to build, or waiting for a
 * game feature. Keep it in step with the roadmap.
 */

export type PlaneGroup = 'next' | 'fighter' | 'ww2-fighter' | 'pusher' | 'two-seater' | 'seaplane' | 'bomber';

export interface PlannedPlane {
  name: string;
  country: string;
  year: number;
  note: string;
  group: PlaneGroup;
  /** Id of the built-in plane, once it's in the game. */
  builtIn?: string;
  /**
   * Name fragments that identify a Lab plane as this one, written as lowercase letters and digits only
   * ("Fokker D.VII" → "fokkerdvii"). A match can't run on into more Roman numerals or digits, so "dvii"
   * doesn't match "D.VIII" (see nameMatches).
   */
  keys: string[];
}

export const GROUPS: { id: PlaneGroup; title: string; feature?: string }[] = [
  { id: 'next', title: 'Next batch' },
  { id: 'fighter', title: 'Single-seat fighters' },
  { id: 'ww2-fighter', title: 'Interwar & WW2 fighters' },
  { id: 'pusher', title: 'Pushers' },
  { id: 'two-seater', title: 'Two-seaters with a rear gunner' },
  { id: 'seaplane', title: 'Seaplanes and flying boats', feature: 'water take-off and landing' },
  { id: 'bomber', title: 'Bombers', feature: 'bombers (engines, gunners, bombs)' },
];

const p = (group: PlaneGroup, name: string, country: string, year: number, note: string, keys: string[], builtIn?: string): PlannedPlane =>
  ({ group, name, country, year, note, keys, builtIn });

export const PLANNED: PlannedPlane[] = [
  // Already in the game.
  p('fighter', 'Sopwith Camel', 'Britain', 1917, 'Rotary-engined dogfighter: whips round to the right', ['camel'], 'sopwith-camel'),
  p('fighter', 'SPAD XIII', 'France', 1917, 'Fast, tough diver', ['spadxiii', 'spad13'], 'spad-xiii'),
  p('fighter', 'Fokker Dr.I', 'Germany', 1917, 'The Red Baron\'s triplane: climbs and turns', ['fokkerdri', 'fokkerdr1', 'dreidecker'], 'fokker-dr1'),
  p('fighter', 'Fokker D.VII', 'Germany', 1918, 'The best fighter of the war: easy to fly, gentle stall', ['fokkerdvii', 'fokkerd7'], 'fokker-dvii'),
  p('fighter', 'Royal Aircraft Factory SE5a', 'Britain', 1917, 'Stable, fast all-rounder; Vickers plus a Lewis on the top wing', ['se5'], 'se5a'),
  p('fighter', 'Albatros D.V', 'Germany', 1917, 'Shark-like plywood body, colourful paint', ['albatrosdv', 'albatrosd5'], 'albatros-dv'),
  p('fighter', 'Nieuport 17', 'France', 1916, 'Sesquiplane (small lower wing), Lewis on the top wing', ['nieuport17'], 'nieuport-17'),

  p('fighter', 'Sopwith Pup', 'Britain', 1916, 'Gentle and nimble, one gun', ['pup'], 'sopwith-pup'),
  p('fighter', 'Sopwith Triplane', 'Britain', 1917, 'The British triplane, before the Dr.I', ['sopwithtriplane'], 'sopwith-triplane'),
  p('fighter', 'Sopwith Snipe', 'Britain', 1918, 'The Camel\'s successor', ['snipe'], 'sopwith-snipe'),
  p('fighter', 'Sopwith Dolphin', 'Britain', 1918, 'Backward-staggered wings; the pilot\'s head pokes through the top wing', ['dolphin'], 'sopwith-dolphin'),
  p('fighter', 'Airco DH.5', 'Britain', 1917, 'Backward-staggered wings', ['dh5'], 'airco-dh5'),
  p('fighter', 'Bristol M.1C', 'Britain', 1917, 'Rare British monoplane', ['m1c'], 'bristol-m1c'),
  p('fighter', 'Martinsyde F.4 Buzzard', 'Britain', 1918, 'One of the fastest British fighters', ['buzzard'], 'martinsyde-buzzard'),
  p('fighter', 'Sopwith Salamander', 'Britain', 1918, 'Armoured trench-attack Snipe', ['salamander'], 'sopwith-salamander'),
  p('fighter', 'Albatros D.III', 'Germany', 1917, '"Bloody April" fighter', ['albatrosdiii', 'albatrosd3'], 'albatros-diii'),
  p('fighter', 'Fokker E.III Eindecker', 'Germany', 1915, 'First fighter with a synchronised gun', ['eiii', 'fokkere3', 'eindecker'], 'fokker-eiii'),
  p('fighter', 'Pfalz D.III', 'Germany', 1917, 'Sturdy diver with a sleek body', ['pfalzdiii', 'pfalzd3'], 'pfalz-diii'),
  p('fighter', 'Pfalz D.XII', 'Germany', 1918, 'Late-war Pfalz, lots of bracing wires', ['pfalzdxii', 'pfalzd12'], 'pfalz-dxii'),
  p('fighter', 'Fokker D.VIII', 'Germany', 1918, 'Parasol monoplane', ['fokkerdviii', 'fokkerd8'], 'fokker-dviii'),
  p('fighter', 'Siemens-Schuckert D.III', 'Germany', 1918, 'Huge four-blade propeller, superb climb', ['siemensschuckert', 'ssw'], 'siemens-schuckert-diii'),
  p('fighter', 'Roland D.VI', 'Germany', 1918, 'Clinker-built body, like a boat', ['rolanddvi', 'rolandd6'], 'roland-dvi'),
  p('fighter', 'Junkers D.I', 'Germany', 1918, 'First all-metal fighter, corrugated skin', ['junkersdi', 'junkersd1'], 'junkers-di'),
  p('fighter', 'Halberstadt D.II', 'Germany', 1916, 'Early German biplane fighter', ['halberstadtdii', 'halberstadtd2'], 'halberstadt-dii'),
  p('fighter', 'Nieuport 11 "Bébé"', 'France', 1916, 'The tiny early Nieuport', ['nieuport11', 'bebe'], 'nieuport-11'),
  p('fighter', 'Nieuport 28', 'France', 1918, 'Flown by the first American squadrons', ['nieuport28'], 'nieuport-28'),
  p('fighter', 'SPAD VII', 'France', 1916, 'The SPAD XIII\'s lighter older brother', ['spadvii', 'spad7'], 'spad-vii'),
  p('fighter', 'Morane-Saulnier N', 'France', 1915, 'Deflector plates on the propeller', ['moranesaulniern', 'moranen'], 'morane-saulnier-n'),
  p('fighter', 'Morane-Saulnier AI', 'France', 1917, 'Parasol monoplane', ['moranesaulnierai', 'moraneai'], 'morane-saulnier-ai'),
  p('fighter', 'Hanriot HD.1', 'France', 1917, 'Small and graceful; Belgian and Italian favourite', ['hd1', 'hanriot'], 'hanriot-hd1'),
  p('fighter', 'Ansaldo A.1 Balilla', 'Italy', 1918, 'Italian fighter', ['balilla'], 'ansaldo-balilla'),
  p('fighter', 'Ansaldo SVA', 'Italy', 1918, 'Fast long-range plane that flew over Vienna', ['sva'], 'ansaldo-sva'),
  p('fighter', 'Phönix D.I', 'Austria-Hungary', 1917, 'Rarely seen in games', ['phonix', 'phoenix'], 'phonix-di'),
  p('fighter', 'Aviatik D.I "Berg"', 'Austria-Hungary', 1917, 'Austro-Hungarian fighter', ['aviatik', 'berg'], 'aviatik-di'),
  p('fighter', 'Hansa-Brandenburg D.I', 'Austria-Hungary', 1916, '"Star-strutter": struts in a star shape', ['brandenburgdi', 'brandenburgd1', 'starstrutter'], 'hansa-brandenburg-di'),
  p('fighter', 'Sikorsky S-16', 'Russia', 1916, 'Russian fighter', ['s16'], 'sikorsky-s16'),

  p('ww2-fighter', 'A6M2 Zero', 'Japan', 1940, 'Lightweight carrier turn fighter with twin 20 mm cannons', ['a6m2', 'zero'], 'a6m2-zero'),
  p('ww2-fighter', 'Spitfire Mk Ia', 'Britain', 1939, 'Elliptical-wing Battle of Britain icon with eight .303 guns', ['spitfiremkia', 'spitfiremk1a', 'spitfire'], 'spitfire-mk1a'),
  p('ww2-fighter', 'Bf 109 E', 'Germany', 1939, 'Fuel-injected energy fighter and climber with 20 mm wing cannons', ['bf109e', 'me109e', 'emil'], 'bf109-e'),
  p('ww2-fighter', 'P-40E Warhawk', 'USA', 1941, 'Rugged boom-and-zoom fighter with six .50 cals and shark mouth', ['p40e', 'p40', 'warhawk', 'kittyhawk'], 'p40-warhawk'),

  p('pusher', 'Airco DH.2', 'Britain', 1916, 'Propeller behind the pilot', ['dh2'], 'airco-dh2'),
  p('pusher', 'Royal Aircraft Factory FE.2b', 'Britain', 1916, 'Two-seat pusher', ['fe2'], 'raf-fe2b'),
  p('pusher', 'Farman MF.7 "Longhorn"', 'France', 1913, 'Pioneer pusher with forward canard skids', ['longhorn', 'mf7', 'farmanmf7'], 'farman-mf7-longhorn'),

  p('two-seater', 'Bristol F.2b Fighter', 'Britain', 1917, 'The "Brisfit": fights like a single-seater', ['f2b', 'brisfit', 'bristolfighter'], 'bristol-f2b'),
  p('two-seater', 'Sopwith 1½ Strutter', 'Britain', 1916, 'First British plane with a synchronised gun', ['strutter'], 'sopwith-strutter'),
  p('two-seater', 'Royal Aircraft Factory RE.8', 'Britain', 1917, '"Harry Tate": reconnaissance', ['re8'], 'raf-re8'),
  p('two-seater', 'Royal Aircraft Factory B.E.2c', 'Britain', 1914, 'Inherently stable early-war recon biplane', ['be2', 'be2c'], 'raf-be2c'),
  p('two-seater', 'Blériot XI-2', 'France', 1911, 'Open-truss pioneer monoplane with Gnome rotary', ['bleriot', 'bleriotxi'], 'bleriot-xi'),
  p('two-seater', 'Etrich Taube', 'Germany', 1914, 'Dove-winged monoplane with under-wing bridge truss', ['taube', 'etrich'], 'etrich-taube'),
  p('two-seater', 'Halberstadt CL.II', 'Germany', 1917, 'Ground attack', ['clii', 'cl2'], 'halberstadt-clii'),
  p('two-seater', 'Hannover CL.III', 'Germany', 1918, 'Biplane tail for the gunner\'s view', ['cliii', 'cl3'], 'hannover-cliii'),
  p('two-seater', 'LFG Roland C.II "Walfisch"', 'Germany', 1916, 'The "Whale"', ['walfisch', 'rolandcii', 'rolandc2'], 'roland-cii'),
  p('two-seater', 'Junkers J.I', 'Germany', 1917, 'Armoured ground-attack plane', ['junkersji', 'junkersj1'], 'junkers-ji'),
  p('two-seater', 'Salmson 2A2', 'France', 1917, 'Reconnaissance, radial engine', ['salmson'], 'salmson-2a2'),
  p('two-seater', 'Breguet 14', 'France', 1917, 'Light bomber and reconnaissance', ['breguet'], 'breguet-14'),

  p('seaplane', 'Hansa-Brandenburg W.12 / W.29', 'Germany', 1917, 'Floatplane fighters', ['w12', 'w29']),
  p('seaplane', 'Macchi M.5', 'Italy', 1917, 'Flying-boat fighter', ['macchim5', 'm5']),
  p('seaplane', 'Felixstowe F.2A', 'Britain', 1917, 'Big patrol flying boat', ['felixstowe']),

  p('bomber', 'Gotha G.V', 'Germany', 1917, 'Raided London', ['gotha'], 'gotha-gv'),
  p('bomber', 'Handley Page O/400', 'Britain', 1918, 'Heavy night bomber', ['handleypage', 'o400'], 'handley-page-o400'),
  p('bomber', 'Zeppelin-Staaken R.VI', 'Germany', 1917, 'Giant four-engined bomber', ['staaken'], 'zeppelin-staaken-rvi'),
  p('bomber', 'Caproni Ca.3', 'Italy', 1916, 'Three-engined bomber', ['caproni'], 'caproni-ca3'),
  p('bomber', 'Sikorsky Ilya Muromets', 'Russia', 1914, 'The first four-engined bomber', ['muromets'], 'ilya-muromets'),
];

export type PlaneStatus = 'in-game' | 'mine' | 'to-build' | 'needs-feature';

/** Squash a name to lowercase letters and digits: "Fokker D.VII" → "fokkerdvii". */
export function squash(name: string): string {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Does a Lab plane's name mean this planned plane? */
export function nameMatches(plane: PlannedPlane, name: string): boolean {
  const s = squash(name);
  return plane.keys.some((k) => {
    // A key ending in a number can't run on into more digits ("nieuport1" isn't "nieuport17"), and one
    // ending in a Roman numeral can't run on into more numerals ("dvii" isn't "dviii").
    const stop = /[0-9]$/.test(k) ? '(?![0-9])' : /[ivx]$/.test(k) ? '(?![ivx])' : '';
    return new RegExp(k + stop).test(s);
  });
}

/** Each planned plane with its status, given the names of the planes saved in the Lab. */
export function planeStatuses(savedNames: string[]): { plane: PlannedPlane; status: PlaneStatus; saved: string[] }[] {
  return PLANNED.map((plane) => {
    const saved = savedNames.filter((n) => nameMatches(plane, n));
    const needsFeature = GROUPS.find((g) => g.id === plane.group)?.feature;
    const status: PlaneStatus = plane.builtIn ? 'in-game' : saved.length ? 'mine' : needsFeature ? 'needs-feature' : 'to-build';
    return { plane, status, saved };
  });
}
