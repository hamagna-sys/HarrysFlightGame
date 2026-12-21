import {
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import type { BalloonSite, FrontlineLayout, GroundLaneSpec } from '../combat/GroundTargets';
import { smoothstep } from '../flight/math';
import type { Airfield } from './Airfield';
import { fbm, valueNoise } from './noise';
import { distanceToPolyline, type MapLabel } from './Somme';

/**
 * Western Front (1917) — Sculpted, full-sector WW1 battlefield purpose-built for Frontline (WW1).
 *
 * Features:
 * - Dramatic relief: steep central escarpment spine (Crête du Nord -> Mont Saint-Denis -> Hauteur de Beaumont),
 *   flanking artillery heights (Côte 112, Kamm Ost), deep Canal du Nord & Ruisseau de Lys valleys, and outer massifs
 * - 6 role-based airfields (3 Allied + 3 German): forward scout strips, mid corps/recon fields, & long heavy bomber aerodromes
 * - Populated 16 km × 16 km theater: curving roads, flanking N/S crossings, 9 villages/ruins, farmsteads, windmills,
 *   18 forests, outer lakes, narrow-gauge rail spurs, multi-line trenches, flooded craters, & drifting battle smoke
 */

// ── 6 Role-Based Airfields (3 Allied West, 3 German East) ─────────────────────

export const WF_ALLIED_FIGHTER_FIELD: Airfield = {
  name: 'St-Omer (Scouts)',
  x: -4550,
  z: -320,
  heading: Math.PI / 2, // east toward Mont Saint-Denis
  length: 800,
  width: 110,
  team: 'player',
  role: 'fighter',
};

export const WF_ALLIED_ATTACK_FIELD: Airfield = {
  name: 'Bray Field (Recon)',
  x: -5350,
  z: 2950,
  heading: Math.PI * 0.36, // ENE toward Canal & center
  length: 1050,
  width: 135,
  team: 'player',
  role: 'attack',
};

export const WF_ALLIED_BOMBER_FIELD: Airfield = {
  name: 'Amiens (Bombers)',
  x: -6850,
  z: -1650,
  heading: Math.PI * 0.56, // ESE toward enemy HQ
  length: 1450,
  width: 180,
  team: 'player',
  role: 'bomber',
};

export const WF_GERMAN_FIGHTER_FIELD: Airfield = {
  name: 'Valencourt (Jasta)',
  x: 4550,
  z: 320,
  heading: -Math.PI / 2, // west toward No Man's Land
  length: 800,
  width: 110,
  team: 'enemy',
  role: 'fighter',
};

export const WF_GERMAN_ATTACK_FIELD: Airfield = {
  name: 'Südwald (Recon)',
  x: 5350,
  z: -2950,
  heading: -Math.PI * 0.64, // WSW toward center
  length: 1050,
  width: 135,
  team: 'enemy',
  role: 'attack',
};

export const WF_GERMAN_BOMBER_FIELD: Airfield = {
  name: 'Cambrai (Bombers)',
  x: 6850,
  z: 1650,
  heading: -Math.PI * 0.44, // WNW toward Allied HQ
  length: 1450,
  width: 180,
  team: 'enemy',
  role: 'bomber',
};

export const WF_AIRFIELDS: readonly Airfield[] = [
  WF_ALLIED_FIGHTER_FIELD,
  WF_ALLIED_ATTACK_FIELD,
  WF_ALLIED_BOMBER_FIELD,
  WF_GERMAN_FIGHTER_FIELD,
  WF_GERMAN_ATTACK_FIELD,
  WF_GERMAN_BOMBER_FIELD,
];

// Backward-compatible exports pointing at the forward scout strips.
export const WF_ALLIED_FIELD = WF_ALLIED_FIGHTER_FIELD;
export const WF_GERMAN_FIELD = WF_GERMAN_FIGHTER_FIELD;

export const WF_ALLIED_BASE = { x: -3200, z: 150, name: 'Allied HQ & Railhead' } as const;
export const WF_GERMAN_BASE = { x: 3200, z: -150, name: 'German HQ & Railhead' } as const;

export const WF_ALLIED_BASES = [
  WF_ALLIED_BASE,
  { x: -3550, z: -1620, name: 'Allied North Ammo Dump' },
  { x: -3600, z: 2780, name: 'Allied South Fuel Depot' },
] as const;

export const WF_GERMAN_BASES = [
  WF_GERMAN_BASE,
  { x: 3550, z: -1620, name: 'German North Ammo Dump' },
  { x: 3600, z: 2580, name: 'German South Fuel Depot' },
] as const;

/** Winding North -> South front line stretching across the entire 32 km sector. */
export const WF_FRONT_LINE: readonly [number, number][] = [
  [-620, -14500],
  [-240, -10800],
  [210, -7600],
  [-180, -4800],
  [-140, -3200],
  [120, -2350],
  [-110, -1620],
  [-250, -960], // German salient bulge west around Mont Saint-Denis
  [-90, -320],
  [210, 260], // Allied salient east past Ste-Claire Abbey
  [110, 960],
  [-170, 1780],
  [70, 2650],
  [290, 3800],
  [-140, 6200],
  [260, 9600],
  [-80, 14500],
];

/** Winding southern canal / river ("Canal du Nord") flowing west -> east. */
export const WF_RIVER_PATH: readonly [number, number][] = [
  [-15500, 2650],
  [-11200, 2350],
  [-7400, 2120],
  [-4800, 2060],
  [-3200, 1940],
  [-1950, 1920],
  [-950, 1620],
  [0, 1420],
  [980, 1680],
  [2080, 1880],
  [3400, 1680],
  [5200, 1860],
  [8400, 1520],
  [11800, 1720],
  [15500, 1580],
];

/** Northern river ("Ruisseau de Lys") winding across the north flank. */
export const WF_BROOK_PATH: readonly [number, number][] = [
  [-15500, -2950],
  [-11000, -2620],
  [-7000, -2480],
  [-4100, -2320],
  [-2350, -2260],
  [-950, -2520],
  [450, -2380],
  [1950, -2480],
  [3800, -2240],
  [6600, -2520],
  [10500, -2300],
  [15500, -2650],
];

/** Two scenic outer lakes framing the rear sectors. */
export const WF_LAKES: readonly { name: string; x: number; z: number; rx: number; rz: number }[] = [
  { name: 'Étang de Bray', x: -5850, z: 4850, rx: 460, rz: 280 },
  { name: 'Lac du Nord', x: 5750, z: -4950, rx: 480, rz: 300 },
];

/**
 * The 4 Frontline combat/supply lanes — exact 1:1 match with the 3D roads & stone bridges!
 */
export const WF_LANES: readonly GroundLaneSpec[] = [
  {
    id: 'wf-assault-north',
    name: 'Ridge Road',
    kind: 'assault',
    frontCenter: [-230, -1060],
    waypoints: [
      [-2650, -1020],
      [-1650, -1080],
      [-760, -960],
      [-140, -1080],
      [620, -950],
      [1620, -1060],
      [2650, -980],
    ],
  },
  {
    id: 'wf-assault-center',
    name: 'Abbey Causeway',
    kind: 'assault',
    frontCenter: [143, 130],
    waypoints: [
      [-2650, 140],
      [-1650, 110],
      [-700, 180],
      [140, 130],
      [960, 40],
      [1820, -40],
      [2650, -130],
    ],
  },
  {
    id: 'wf-assault-south',
    name: 'South Canal Assault',
    kind: 'assault',
    waypoints: [
      [-2850, 2680],
      [-1880, 2620],
      [-860, 2640],
      [0, 2660],
      [920, 2610],
      [1880, 2580],
      [2850, 2600],
    ],
  },
  {
    id: 'wf-convoy-north',
    name: 'North Supply Road',
    kind: 'convoy',
    waypoints: [
      [-3080, -40],
      [-2550, -1550],
      [-1250, -1960],
      [0, -1820],
      [1250, -1900],
      [2550, -1520],
      [3080, -320],
    ],
  },
  {
    id: 'wf-convoy-south',
    name: 'Canal Road',
    kind: 'convoy',
    waypoints: [
      [-3080, 320],
      [-2350, 1280],
      [-1600, 1420],
      [-1360, 2180], // West Stone Bridge over Canal du Nord
      [0, 2240], // South bank causeway
      [1380, 2160], // East Stone Bridge over Canal du Nord
      [1660, 1440],
      [2450, 1180],
      [3080, 30],
    ],
  },
  {
    id: 'wf-convoy-far-north',
    name: 'Lys Supply Road',
    kind: 'convoy',
    waypoints: [
      [-2920, -2950],
      [-1920, -3120],
      [-850, -3180],
      [0, -3080],
      [920, -3160],
      [1920, -3100],
      [2920, -2950],
    ],
  },
];

/** Curving connected regional roads tying all 6 airfields, outer towns, and flanking crossings together. */
export const WF_EXTRA_ROADS: readonly (readonly [number, number][])[] = [
  // West main highway: off-map -> Amiens Bombers -> St-Omer Scouts -> Allied HQ
  [
    [-12500, -1200],
    [-8200, -1620],
    [-6850, -1650],
    [-5550, -980],
    [-4550, -320],
    [-3200, 150],
  ],
  // East main highway: German HQ -> Valencourt Jasta -> Cambrai Bombers -> off-map
  [
    [3200, -150],
    [4550, 320],
    [5620, 1020],
    [6850, 1650],
    [8400, 1980],
    [12500, 2200],
  ],
  // Curving Allied N–S supply artery (Mericourt -> North Depot -> HQ -> South Depot -> Vaux-le-Canal -> off-map)
  [
    [-4150, -7600],
    [-3600, -4950],
    [-3420, -3450],
    [-2550, -1550],
    [-2650, -1020],
    [-2650, 140],
    [-2350, 1280],
    [-3120, 3250],
    [-3750, 4850],
    [-4300, 7600],
  ],
  // Curving German N–S supply artery (Nordhof -> North Depot -> HQ -> South Depot -> Südbrücke -> off-map)
  [
    [4250, -7600],
    [3780, -4850],
    [3520, -3350],
    [2550, -1520],
    [2650, -980],
    [2650, -130],
    [2450, 1180],
    [3250, 3150],
    [3850, 4950],
    [4450, 7600],
  ],
  // North sector flanking road across the front (Béthune Farm -> Mericourt -> Aubers -> Ligny -> Nordhof -> Südwald Recon)
  [
    [-6850, -1650],
    [-5350, -3250],
    [-3420, -3450],
    [-1620, -3850],
    [-650, -3650],
    [1050, -3520],
    [3520, -3350],
    [5350, -2950],
    [7600, -3450],
  ],
  // South sector flanking road across the front (Bray Recon -> Vaux-le-Canal -> Beaumont -> Fay -> Südbrücke -> Cambrai Bombers)
  [
    [-7800, 3850],
    [-5350, 2950],
    [-3120, 3250],
    [-1750, 3680],
    [-720, 3550],
    [1180, 3450],
    [3250, 3150],
    [5200, 2780],
    [6850, 1650],
  ],
  // Lateral crossroads behind Mont Saint-Denis tying north & south roads cleanly across Canal du Nord
  [
    [-760, -960],
    [-700, 180],
    [-480, 2210],
  ],
  [
    [620, -950],
    [960, 40],
    [560, 2205],
  ],
  // Western outer connector linking Bray Corps Field -> St-Omer Strip -> Amiens Bombers
  [
    [-5350, 2950],
    [-5120, 1280],
    [-4550, -320],
  ],
  // Eastern outer connector linking Südwald Field -> Valencourt Strip -> Cambrai Bombers
  [
    [5350, -2950],
    [5120, -1220],
    [4550, 320],
  ],
];

/** Narrow-gauge supply railways connecting HQ railheads, heavy bomber aerodromes, depots, and outer towns. */
export const WF_RAIL_LINES: readonly (readonly [number, number][])[] = [
  // Allied trunk line to Amiens Heavy Aerodrome & off-map west
  [
    [-12500, -2450],
    [-6850, -1650],
    [-4900, -1200],
    [-3450, -280],
    [-3200, 150],
  ],
  // Allied spurs to depots & Mericourt
  [
    [-3200, 150],
    [-2860, -680],
    [-2550, -1550],
    [-3420, -3450],
  ],
  [
    [-3200, 150],
    [-2780, 740],
    [-2350, 1280],
    [-3120, 3250],
    [-5350, 2950],
  ],
  // German trunk line to Cambrai Heavy Aerodrome & off-map east
  [
    [3200, -150],
    [4950, 1080],
    [6850, 1650],
    [12500, 2950],
  ],
  // German spurs to depots & Nordhof / Südwald
  [
    [3200, -150],
    [2880, -860],
    [2550, -1520],
    [3520, -3350],
    [5350, -2950],
  ],
  [
    [3200, -150],
    [2840, 560],
    [2450, 1180],
    [3250, 3150],
  ],
];

/** German observation balloon sites used by Balloon Busting mode on this map. */
export const WF_GERMAN_BALLOON_SITES: readonly BalloonSite[] = [
  { x: 2150, z: -1320, agl: 405, name: 'Kamm North Balloon', team: 'enemy' },
  { x: 2350, z: -120, agl: 420, name: 'Hautmont Balloon', team: 'enemy' },
  { x: 2050, z: 1220, agl: 395, name: 'Canal East Balloon', team: 'enemy' },
];

/** Full two-sided Frontline battle layout aligned with every road, depot, ridge, and canal crossing. */
export const WF_FRONTLINE_LAYOUT: FrontlineLayout = {
  friendlyBase: WF_ALLIED_BASE,
  enemyBase: WF_GERMAN_BASE,
  friendlyBases: WF_ALLIED_BASES,
  enemyBases: WF_GERMAN_BASES,
  balloons: [
    { x: -2450, z: -2950, agl: 395, name: 'Lys West Balloon', team: 'player' },
    { x: -2150, z: -1350, agl: 390, name: 'Côte 112 Balloon', team: 'player' },
    { x: -2050, z: 1450, agl: 385, name: 'Canal West Balloon', team: 'player' },
    { x: -2350, z: 2680, agl: 390, name: 'South Sector West Balloon', team: 'player' },
    { x: 2450, z: -2950, agl: 405, name: 'Lys East Balloon', team: 'enemy' },
    { x: 2150, z: -1320, agl: 405, name: 'Kamm North Balloon', team: 'enemy' },
    { x: 2050, z: 1220, agl: 395, name: 'Canal East Balloon', team: 'enemy' },
    { x: 2350, z: 2620, agl: 395, name: 'South Sector East Balloon', team: 'enemy' },
  ],
  artillery: [
    { x: -1920, z: -2980, team: 'player', name: 'Allied Battery Lys', targetX: 900, targetZ: -2900 },
    { x: -1780, z: -1620, team: 'player', name: 'Allied Battery Alpha', targetX: 850, targetZ: -1350 },
    { x: -2450, z: -680, team: 'player', name: 'Allied Battery Delta', targetX: 950, targetZ: -550 },
    { x: -1620, z: -380, team: 'player', name: 'Allied Battery Bravo', targetX: 920, targetZ: -280 },
    { x: -1580, z: 920, team: 'player', name: 'Allied Battery Charlie', targetX: 1050, targetZ: 720 },
    { x: -1880, z: 2620, team: 'player', name: 'Allied Battery Echo', targetX: 1000, targetZ: 2580 },
    { x: 1920, z: -2980, team: 'enemy', name: 'German Battery Lys', targetX: -900, targetZ: -2900 },
    { x: 1750, z: -1580, team: 'enemy', name: 'German Battery 1', targetX: -850, targetZ: -1250 },
    { x: 2450, z: 480, team: 'enemy', name: 'German Battery 4', targetX: -950, targetZ: 380 },
    { x: 1620, z: -380, team: 'enemy', name: 'German Battery 2', targetX: -900, targetZ: -220 },
    { x: 1660, z: 880, team: 'enemy', name: 'German Battery 3', targetX: -980, targetZ: 680 },
    { x: 1880, z: 2580, team: 'enemy', name: 'German Battery 5', targetX: -1000, targetZ: 2560 },
  ],
  depots: [
    { x: -2920, z: -2950, team: 'player', name: 'Allied Lys Depot' },
    { x: -2550, z: -1550, team: 'player', name: 'Allied North Depot' },
    { x: -2350, z: 1280, team: 'player', name: 'Allied South Depot' },
    { x: -2850, z: 2680, team: 'player', name: 'Allied Canal Depot' },
    { x: 2920, z: -2950, team: 'enemy', name: 'German Lys Depot' },
    { x: 2550, z: -1520, team: 'enemy', name: 'German North Depot' },
    { x: 2450, z: 1180, team: 'enemy', name: 'German South Depot' },
    { x: 2850, z: 2600, team: 'enemy', name: 'German Canal Depot' },
  ],
  aaPits: [
    { x: -1250, z: -2920, team: 'player' },
    { x: -1120, z: -1100, team: 'player' },
    { x: -2250, z: -120, team: 'player' },
    { x: -1050, z: 820, team: 'player' },
    { x: -1350, z: 2580, team: 'player' },
    { x: 1250, z: -2920, team: 'enemy' },
    { x: 1080, z: -1080, team: 'enemy' },
    { x: 2250, z: 120, team: 'enemy' },
    { x: 1100, z: 780, team: 'enemy' },
    { x: 1350, z: 2540, team: 'enemy' },
  ],
  lanes: WF_LANES,
};

/** Named locations spaced cleanly across the 16.4 km tactical sector view. */
export const WF_LABELS: readonly MapLabel[] = [
  ...WF_AIRFIELDS.map((f): MapLabel => {
    const xOff = f.role === 'fighter' ? (f.team === 'player' ? -420 : 420) : 0;
    const zOff = f.role === 'fighter' ? -240 : 0;
    return { name: f.name, x: f.x + xOff, z: f.z + zOff, kind: 'airfield' };
  }),
  { name: 'Fort Saint-Denis', x: -80, z: -720, kind: 'ridge' },
  { name: 'Crête du Nord', x: -140, z: -3050, kind: 'ridge' },
  { name: 'Hauteur de Beaumont', x: 160, z: 2950, kind: 'ridge' },
  { name: 'Côte 112', x: -1950, z: -1900, kind: 'ridge' },
  { name: 'Kamm Ost', x: 2050, z: 980, kind: 'ridge' },
  { name: 'Ste-Claire Abbey', x: -460, z: 360, kind: 'town' },
  { name: 'Hautmont', x: 1180, z: -140, kind: 'town' },
  { name: 'Mericourt', x: -3420, z: -3450, kind: 'town' },
  { name: 'Vaux-le-Canal', x: -3120, z: 3250, kind: 'town' },
  { name: 'Aubers Ruin', x: -650, z: -3650, kind: 'town' },
  { name: 'Ligny', x: 1050, z: -3520, kind: 'town' },
  { name: 'Beaumont', x: -720, z: 3550, kind: 'town' },
  { name: 'Fay-sur-Bois', x: 1180, z: 3450, kind: 'town' },
  { name: 'Nordhof', x: 3520, z: -3350, kind: 'town' },
  { name: 'Südbrücke', x: 3250, z: 3150, kind: 'town' },
  { name: 'Dead Wood', x: 320, z: -1620, kind: 'wood' },
  { name: 'Forêt d’Artois', x: -5350, z: -4850, kind: 'wood' },
  { name: 'Bois d’Omer', x: -5200, z: 1200, kind: 'wood' },
  { name: 'Valencourt Wald', x: 4500, z: 1650, kind: 'wood' },
  { name: 'Südwald', x: 4750, z: -4750, kind: 'wood' },
  { name: 'Canal du Nord', x: -3250, z: 1960, kind: 'river' },
  { name: 'Ruisseau de Lys', x: 3250, z: -2300, kind: 'river' },
  { name: 'Étang de Bray', x: -5850, z: 4850, kind: 'river' },
  { name: 'Lac du Nord', x: 5750, z: -4950, kind: 'river' },
];

/** Signed distance to the Western Front line (< 0 = Allied West, > 0 = German East). */
export function wfFrontLineOffset(x: number, z: number): number {
  let bestD = Infinity;
  let bestSign = 1;
  for (let i = 0; i < WF_FRONT_LINE.length - 1; i++) {
    const [ax, az] = WF_FRONT_LINE[i];
    const [bx, bz] = WF_FRONT_LINE[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    const px = ax + t * dx;
    const pz = az + t * dz;
    const d = Math.hypot(x - px, z - pz);
    if (d < bestD) {
      bestD = d;
      const cross = (x - ax) * dz - (z - az) * dx;
      bestSign = cross >= 0 ? 1 : -1;
    }
  }
  return bestD * bestSign;
}

/** True if (x, z) lies inside a river, brook, or outer lake. */
export function isWfWater(x: number, z: number): boolean {
  if (distanceToPolyline(x, z, WF_RIVER_PATH) < 62 || distanceToPolyline(x, z, WF_BROOK_PATH) < 28) return true;
  for (const l of WF_LAKES) {
    const nx = (x - l.x) / l.rx;
    const nz = (z - l.z) / l.rz;
    if (nx * nx + nz * nz < 1.05) return true;
  }
  return false;
}

/**
 * Dramatic sculpted WW1 heightfield:
 * - Rolling valleys and ridges across the entire 32 km world (±60 m broad + ±34 m hogback folds)
 * - Towering central escarpment spine (Crête du Nord, Mont Saint-Denis, Hauteur de Beaumont: 190–225 m!)
 * - Commanding flanking heights (Côte 112, Kamm Ost) and outer framing massifs (250–310 m)
 * - Steep carved river & canal valleys (staying safely above sea level so ground targets never drown)
 * - Gentle road saddles so tank columns climb naturally over passes
 */
export function westernFrontNaturalHeight(x: number, z: number, half: number): number {
  const broad = (fbm(x / 3900, z / 3900, 4, 1917) - 0.5) * 118;
  const ridgeRaw = fbm(x / 2300 + 4.3, z / 2300 - 2.1, 3, 1919);
  const hogback = Math.pow(1 - Math.abs(ridgeRaw * 2 - 1), 2) * 58;
  const fine = (fbm(x / 980 + 7, z / 980 - 3, 3, 1918) - 0.5) * 26;
  let h = 84 + broad + hogback + fine;

  // Central escarpment spine along No Man's Land.
  const mainRidge =
    Math.exp(-(((x + 90) * (x + 90)) / (720 * 720) + ((z + 640) * (z + 640)) / (520 * 520))) * 124;
  const northCrest =
    Math.exp(-(((x + 140) * (x + 140)) / (920 * 920) + ((z + 3050) * (z + 3050)) / (660 * 660))) * 108;
  const southCrest =
    Math.exp(-(((x - 160) * (x - 160)) / (950 * 950) + ((z - 2950) * (z - 2950)) / (660 * 660))) * 104;

  // Carve navigable saddles for Ridge Road & Abbey Causeway so tanks climb smoothly.
  const ridgeSaddle = Math.exp(-(((x + 120) * (x + 120)) / (740 * 740) + ((z + 1060) * (z + 1060)) / (240 * 240))) * 46;
  const abbeySaddle = Math.exp(-(((x - 100) * (x - 100)) / (760 * 760) + ((z - 140) * (z - 140)) / (260 * 260))) * 34;

  // Flanking commanding heights cradling artillery batteries.
  const cote112 = Math.exp(-(((x + 1950) * (x + 1950)) / (980 * 980) + ((z + 1900) * (z + 1900)) / (740 * 740))) * 92;
  const kammOst = Math.exp(-(((x - 2050) * (x - 2050)) / (980 * 980) + ((z - 980) * (z - 980)) / (740 * 740))) * 95;

  // Outer dramatic massifs framing the north, south, NW, and SE horizons.
  const farNorth = Math.exp(-(((x - 450) * (x - 450)) / (2600 * 2600) + ((z + 6400) * (z + 6400)) / (1900 * 1900))) * 145;
  const farSouth = Math.exp(-(((x + 650) * (x + 650)) / (2800 * 2800) + ((z - 6200) * (z - 6200)) / (1950 * 1950))) * 138;
  const nwMassif = Math.exp(-(((x + 6200) * (x + 6200)) / (2400 * 2400) + ((z + 5800) * (z + 5800)) / (2000 * 2000))) * 125;
  const seMassif = Math.exp(-(((x - 6200) * (x - 6200)) / (2400 * 2400) + ((z - 5800) * (z - 5800)) / (2000 * 2000))) * 125;

  h += mainRidge + northCrest + southCrest - ridgeSaddle - abbeySaddle + cote112 + kammOst;
  h += farNorth + farSouth + nwMassif + seMassif;

  // Deeply carved river & brook valley gorges + lake basins.
  const dRiver = distanceToPolyline(x, z, WF_RIVER_PATH);
  const dBrook = distanceToPolyline(x, z, WF_BROOK_PATH);
  const riverCut = (1 - smoothstep(55, 480, dRiver)) * 56;
  const brookCut = (1 - smoothstep(28, 280, dBrook)) * 34;
  let lakeCut = 0;
  for (const l of WF_LAKES) {
    const nx = (x - l.x) / (l.rx * 1.65);
    const nz = (z - l.z) / (l.rz * 1.65);
    const d = Math.hypot(nx, nz);
    lakeCut = Math.max(lakeCut, (1 - smoothstep(0.55, 1.05, d)) * 48);
  }
  h -= Math.max(riverCut, brookCut, lakeCut);

  // Subtle shell-torn terrain roughness inside No Man's Land.
  const dFront = Math.abs(wfFrontLineOffset(x, z));
  if (dFront < 540 && dRiver > 80) {
    const scar = 1 - smoothstep(220, 540, dFront);
    h += (valueNoise(x / 115, z / 115, 77) - 0.5) * 9 * scar;
  }

  h = Math.max(26, h);

  // Soft outer rim drop only at the extreme edge of the 32 km world.
  const r = Math.max(Math.abs(x), Math.abs(z)) / half;
  const edgeMask = 1 - smoothstep(0.945, 0.995, r);
  return h * edgeMask + -120 * (1 - edgeMask);
}

/** Deterministic PRNG so Western Front landmarks match on every load. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mat = (color: number, extra: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) =>
  new MeshStandardMaterial({ color, flatShading: true, roughness: 0.94, metalness: 0.03, ...extra });

/** Lay an instanced ribbon along a polyline draped tightly over the terrain. */
function buildDrapedRibbon(
  poly: readonly [number, number][],
  heightAt: (x: number, z: number) => number,
  width: number,
  thickness: number,
  yOffset: number,
  step: number,
  material: MeshStandardMaterial,
  skipFn?: (x: number, z: number) => boolean,
): InstancedMesh {
  const segs: { x: number; y: number; z: number; len: number; yaw: number; pitch: number }[] = [];
  for (let i = 0; i < poly.length - 1; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[i + 1];
    const total = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(total / step));
    for (let k = 0; k < n; k++) {
      const t0 = k / n;
      const t1 = (k + 1) / n;
      const x0 = ax + (bx - ax) * t0;
      const z0 = az + (bz - az) * t0;
      const x1 = ax + (bx - ax) * t1;
      const z1 = az + (bz - az) * t1;
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      if (skipFn && skipFn(mx, mz)) continue;
      const y0 = heightAt(x0, z0);
      const y1 = heightAt(x1, z1);
      const dx = x1 - x0;
      const dy = y1 - y0;
      const dz = z1 - z0;
      const horiz = Math.hypot(dx, dz);
      segs.push({
        x: mx,
        y: (y0 + y1) / 2 + yOffset,
        z: mz,
        len: Math.hypot(horiz, dy) + 6,
        yaw: Math.atan2(dx, dz),
        pitch: -Math.atan2(dy, horiz),
      });
    }
  }
  const mesh = new InstancedMesh(new BoxGeometry(width, thickness, 1), material, Math.max(1, segs.length));
  mesh.count = segs.length;
  const m4 = new Matrix4();
  const q = new Quaternion();
  const qYaw = new Quaternion();
  const qPitch = new Quaternion();
  const p = new Vector3();
  const s = new Vector3();
  const yAxis = new Vector3(0, 1, 0);
  const xAxis = new Vector3(1, 0, 0);
  segs.forEach((seg, i) => {
    qYaw.setFromAxisAngle(yAxis, seg.yaw);
    qPitch.setFromAxisAngle(xAxis, seg.pitch);
    q.copy(qYaw).multiply(qPitch);
    p.set(seg.x, seg.y, seg.z);
    s.set(1, 1, seg.len);
    m4.compose(p, q, s);
    mesh.setMatrixAt(i, m4);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/** Offset a polyline laterally by `offset` metres (positive = East/German side) with zig-zag bays. */
function offsetPolyline(poly: readonly [number, number][], offset: number, zigAmp: number, step: number): [number, number][] {
  const out: [number, number][] = [];
  let idx = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[i + 1];
    const segLen = Math.hypot(bx - ax, bz - az);
    const nx = (bz - az) / segLen;
    const nz = -(bx - ax) / segLen;
    const n = Math.max(1, Math.round(segLen / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const zig = (idx++ % 2 === 0 ? 1 : -1) * zigAmp;
      out.push([ax + (bx - ax) * t + nx * (offset + zig), az + (bz - az) * t + nz * (offset + zig)]);
    }
  }
  const last = poly[poly.length - 1];
  out.push([last[0] + offset, last[1]]);
  return out;
}

/** Exact 2D segment intersection points between two polylines, plus the crossing road angle. */
function findCrossings(
  road: readonly [number, number][],
  water: readonly [number, number][],
): { x: number; z: number; yaw: number }[] {
  const hits: { x: number; z: number; yaw: number }[] = [];
  for (let i = 0; i < road.length - 1; i++) {
    const [ax, az] = road[i];
    const [bx, bz] = road[i + 1];
    const rdx = bx - ax;
    const rdz = bz - az;
    for (let j = 0; j < water.length - 1; j++) {
      const [cx, cz] = water[j];
      const [dx, dz] = water[j + 1];
      const wdx = dx - cx;
      const wdz = dz - cz;
      const denom = rdx * wdz - rdz * wdx;
      if (Math.abs(denom) < 1e-6) continue;
      const t = ((cx - ax) * wdz - (cz - az) * wdx) / denom;
      const u = ((cx - ax) * rdz - (cz - az) * rdx) / denom;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        hits.push({
          x: ax + rdx * t,
          z: az + rdz * t,
          yaw: Math.atan2(rdx, rdz),
        });
      }
    }
  }
  return hits;
}

/** Build a low-poly stone arch bridge oriented along `yaw`. */
function createStoneBridge(x: number, y: number, z: number, yaw: number, span: number, width: number): Group {
  const g = new Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  const stone = mat(0x8c8172);
  const deck = mat(0x6c6254);
  const parapet = mat(0xa29684);

  g.add(new Mesh(new BoxGeometry(width, 2.6, span), deck).translateY(2.8));
  for (const sx of [-width / 2 + 1, width / 2 - 1]) {
    g.add(new Mesh(new BoxGeometry(2.0, 2.2, span), parapet).translateX(sx).translateY(5.0));
  }
  for (const pz of [-span * 0.34, 0, span * 0.34]) {
    g.add(new Mesh(new BoxGeometry(width + 3, 10, 8), stone).translateZ(pz).translateY(-1.8));
  }
  for (const dir of [-1, 1]) {
    const ramp = new Mesh(new BoxGeometry(width, 1.8, 22), deck);
    ramp.position.set(0, 1.5, dir * (span / 2 + 9));
    ramp.rotation.x = dir * 0.14;
    g.add(ramp);
  }
  return g;
}

/** Build a ruined cottage/house near the front. */
function addRuinedHouse(parent: Group, x: number, y: number, z: number, w: number, l: number, h: number, yaw: number, seed: number): void {
  const brick = mat(seed % 2 === 0 ? 0x8b5c49 : 0x9b8f7e);
  const dark = mat(0x3a342e);
  const house = new Group();
  house.position.set(x, y, z);
  house.rotation.y = yaw;

  house.add(new Mesh(new BoxGeometry(w, h, 1.4), brick).translateZ(-l / 2 + 0.7).translateY(h / 2));
  house.add(new Mesh(new BoxGeometry(w, h * 0.65, 1.4), brick).translateZ(l / 2 - 0.7).translateY(h * 0.325));
  house.add(new Mesh(new BoxGeometry(1.4, h * 0.85, l), brick).translateX(-w / 2 + 0.7).translateY(h * 0.425));
  house.add(new Mesh(new BoxGeometry(1.4, h * 0.45, l * 0.7), brick).translateX(w / 2 - 0.7).translateY(h * 0.225));
  house.add(new Mesh(new BoxGeometry(w - 1.5, 0.8, l - 1.5), dark).translateY(0.4));
  if (seed % 3 === 0) {
    house.add(new Mesh(new ConeGeometry(w * 0.6, 4.2, 4).rotateY(Math.PI / 4), mat(0x4b4846)).translateZ(-l * 0.16).translateY(h + 1.8));
  }
  parent.add(house);
}

/** Build an intact rear village cottage / barn with pitched slate or terracotta roof. */
function addVillageHouse(parent: Group, x: number, y: number, z: number, w: number, l: number, h: number, yaw: number, seed: number): void {
  const wall = mat(seed % 2 === 0 ? 0x9f927f : 0x8e5d4a);
  const roof = mat(seed % 3 === 0 ? 0x6f3e32 : 0x42444a);
  const house = new Group();
  house.position.set(x, y, z);
  house.rotation.y = yaw;
  house.add(new Mesh(new BoxGeometry(w, h, l), wall).translateY(h / 2));
  house.add(new Mesh(new ConeGeometry(Math.max(w, l) * 0.7, 5.2, 4).rotateY(Math.PI / 4), roof).translateY(h + 2.5));
  parent.add(house);
}

/** Build a classic low-poly French rear village cluster with church spire or windmill. */
function buildVillageCluster(
  x: number,
  z: number,
  heightAt: (x: number, z: number) => number,
  allRoads: (readonly [number, number][])[],
  ruined: boolean,
  count: number,
  rand: () => number,
): Group {
  const g = new Group();
  const baseY = heightAt(x, z);
  g.position.set(x, baseY, z);

  // Focal landmark: ruined spire near front, intact church tower or brick mill in rear.
  const stone = mat(ruined ? 0xa39a88 : 0xb5aa96);
  const slate = mat(0x424449);
  if (ruined) {
    g.add(new Mesh(new BoxGeometry(12, 34, 12), stone).translateY(17));
    g.add(new Mesh(new BoxGeometry(6, 9, 8), stone).translateX(-3).translateY(36));
  } else {
    g.add(new Mesh(new BoxGeometry(16, 14, 30), stone).translateY(7));
    g.add(new Mesh(new BoxGeometry(11, 38, 11), stone).translateY(19).translateZ(-15));
    g.add(new Mesh(new ConeGeometry(8, 16, 4).rotateY(Math.PI / 4), slate).translateY(46).translateZ(-15));
  }

  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const d = 48 + rand() * 175;
    const hx = Math.cos(a) * d;
    const hz = Math.sin(a) * d;
    if (isWfWater(x + hx, z + hz)) continue;
    if (allRoads.some((rd) => distanceToPolyline(x + hx, z + hz, rd) < 28)) continue;
    const hy = heightAt(x + hx, z + hz) - baseY;
    const w = 10 + rand() * 8;
    const l = 13 + rand() * 10;
    const h = 6 + rand() * 5;
    if (ruined) addRuinedHouse(g, hx, hy, hz, w, l, h, rand() * Math.PI, i);
    else addVillageHouse(g, hx, hy, hz, w, l, h, rand() * Math.PI, i);
  }
  return g;
}

export interface AnimatedSmokePuff {
  mesh: Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  height: number;
  radius: number;
}

export interface WesternFrontLandmarks {
  group: Group;
  /** Lightweight per-frame animation for rising distant battle smoke plumes. */
  update(dt: number): void;
}

/**
 * Build rich, low-poly WW1 Western Front landmarks draped onto our sculpted heightfield.
 */
export function createWesternFrontLandmarks(
  heightAt: (x: number, z: number) => number,
  includeGermanBalloons = true,
): WesternFrontLandmarks {
  const root = new Group();
  root.name = 'western-front-landmarks';
  const rand = mulberry32(191711);

  // 1. Canal du Nord, Ruisseau de Lys, & outer lakes.
  const riverMat = new MeshStandardMaterial({
    color: 0x3b6070,
    roughness: 0.32,
    metalness: 0.18,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  root.add(buildDrapedRibbon(WF_RIVER_PATH, heightAt, 96, 0.8, 0.55, 190, riverMat));
  root.add(buildDrapedRibbon(WF_BROOK_PATH, heightAt, 40, 0.7, 0.45, 190, riverMat));
  for (const lake of WF_LAKES) {
    const disc = new Mesh(new CircleGeometry(1, 20).rotateX(-Math.PI / 2), riverMat);
    disc.position.set(lake.x, heightAt(lake.x, lake.z) + 0.8, lake.z);
    disc.scale.set(lake.rx, 1, lake.rz);
    root.add(disc);
  }

  // 2. Draped roads matching every Frontline ground lane + regional connecting highways.
  const mainRoadMat = mat(0x9a8f7b, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -5 });
  const mudRoadMat = mat(0x786952, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const shoulderMat = mat(0x5b4f3d, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 });
  const allRoads: (readonly [number, number][])[] = [...WF_LANES.map((l) => l.waypoints), ...WF_EXTRA_ROADS];

  for (const lane of WF_LANES) {
    const w = lane.kind === 'convoy' ? 22 : 19;
    root.add(buildDrapedRibbon(lane.waypoints, heightAt, w + 9, 0.45, 0.25, 140, shoulderMat, isWfWater));
    root.add(
      buildDrapedRibbon(
        lane.waypoints,
        heightAt,
        w,
        0.55,
        0.48,
        140,
        lane.kind === 'convoy' ? mainRoadMat : mudRoadMat,
        isWfWater,
      ),
    );
  }
  for (const road of WF_EXTRA_ROADS) {
    root.add(buildDrapedRibbon(road, heightAt, 18, 0.5, 0.42, 180, mainRoadMat, isWfWater));
  }

  // Auto-aligned stone arch bridges everywhere a road crosses Canal du Nord or Ruisseau de Lys.
  const seenBridge: [number, number][] = [];
  for (const road of allRoads) {
    for (const [water, span] of [
      [WF_RIVER_PATH, 128] as const,
      [WF_BROOK_PATH, 62] as const,
    ]) {
      for (const hit of findCrossings(road, water)) {
        if (seenBridge.some(([bx, bz]) => Math.hypot(bx - hit.x, bz - hit.z) < 80)) continue;
        seenBridge.push([hit.x, hit.z]);
        root.add(createStoneBridge(hit.x, heightAt(hit.x, hit.z), hit.z, hit.yaw, span, 28));
      }
    }
  }

  // 3. Narrow-gauge supply railways & ballast beds + parked boxcars at both railheads.
  const ballastMat = mat(0x555048, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 });
  const railMat = mat(0x3a3735, { metalness: 0.55, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -7 });
  for (const line of WF_RAIL_LINES) {
    root.add(buildDrapedRibbon(line, heightAt, 13, 0.45, 0.25, 160, ballastMat, isWfWater));
    root.add(buildDrapedRibbon(line, heightAt, 3.2, 0.6, 0.52, 160, railMat, isWfWater));
  }
  const boxcarMat = mat(0x6e4a38);
  const boxcarRoofMat = mat(0x3f3c3a);
  for (const [bx, bz, yaw] of [
    [-3060, -140, -0.35],
    [-3030, -200, -0.35],
    [-2940, 420, 0.52],
    [3060, -340, 0.45],
    [3020, 220, -0.45],
    [2950, 310, -0.45],
    [-6420, -1580, -0.25],
    [6420, 1520, 0.25],
  ] as const) {
    const car = new Group();
    car.position.set(bx, heightAt(bx, bz), bz);
    car.rotation.y = yaw;
    car.add(new Mesh(new BoxGeometry(6.2, 5.2, 16), boxcarMat).translateY(3.1));
    car.add(new Mesh(new BoxGeometry(6.7, 0.8, 16.5), boxcarRoofMat).translateY(6.0));
    root.add(car);
  }

  // 4. Multi-line zig-zag trenches (front, support, reserve) + chalk parapets + barbed wire belts.
  const trenchDark = mat(0x231d15, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -9 });
  const chalkLip = mat(0xc7bca4, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  const wireMat = mat(0x36322d, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 });
  const skipWater = (x: number, z: number) => isWfWater(x, z);

  for (const [off, zig, width] of [
    [-760, 26, 5.5],
    [-420, 30, 6.2],
    [-165, 34, 7.2],
    [165, 34, 7.2],
    [420, 30, 6.2],
    [760, 26, 5.5],
  ] as const) {
    const line = offsetPolyline(WF_FRONT_LINE, off, zig, 145);
    root.add(buildDrapedRibbon(line, heightAt, width + 10, 0.55, 0.3, 140, chalkLip, skipWater));
    root.add(buildDrapedRibbon(line, heightAt, width, 0.85, 0.55, 140, trenchDark, skipWater));
  }
  for (const off of [-108, 108]) {
    const wire = offsetPolyline(WF_FRONT_LINE, off, 14, 175);
    root.add(buildDrapedRibbon(wire, heightAt, 8.5, 0.45, 0.35, 175, wireMat, skipWater));
  }
  // Communication trenches stretching from z = -5400 through +5400.
  for (const cz of [-5200, -4250, -3400, -2850, -2100, -1480, -480, 640, 1180, 2240, 2980, 3950, 4950]) {
    const center = WF_FRONT_LINE.reduce((best, p) => (Math.abs(p[1] - cz) < Math.abs(best[1] - cz) ? p : best), WF_FRONT_LINE[0]);
    for (const dir of [-1, 1]) {
      const comm: [number, number][] = [
        [center[0] + dir * 165, cz],
        [center[0] + dir * 420, cz + (rand() - 0.5) * 90],
        [center[0] + dir * 790, cz + (rand() - 0.5) * 140],
      ];
      root.add(buildDrapedRibbon(comm, heightAt, 10, 0.45, 0.28, 110, chalkLip, skipWater));
      root.add(buildDrapedRibbon(comm, heightAt, 4.4, 0.7, 0.5, 110, trenchDark, skipWater));
    }
  }

  // 5. Dense shell craters spanning No Man's Land (extended north & south!) — many flooded!
  const craterCount = 580;
  const craterRimMesh = new InstancedMesh(new CircleGeometry(1, 8).rotateX(-Math.PI / 2), chalkLip, craterCount);
  const craterPitMesh = new InstancedMesh(new CircleGeometry(1, 8).rotateX(-Math.PI / 2), trenchDark, craterCount);
  const puddleMat = mat(0x4b6472, { roughness: 0.22, metalness: 0.25, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -10 });
  const puddleMesh = new InstancedMesh(new CircleGeometry(1, 7).rotateX(-Math.PI / 2), puddleMat, 220);

  const m4 = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const s = new Vector3();
  const yAxis = new Vector3(0, 1, 0);

  let placedCraters = 0;
  let placedPuddles = 0;
  for (let i = 0; i < craterCount * 3 && placedCraters < craterCount; i++) {
    const zTarget = i % 5 === 0 ? (rand() * 2 - 1) * 11500 : -5600 + rand() * 11200;
    let cx = 0;
    let bestDz = Infinity;
    for (let k = 0; k < WF_FRONT_LINE.length - 1; k++) {
      const [ax, az] = WF_FRONT_LINE[k];
      const [bx, bz] = WF_FRONT_LINE[k + 1];
      if ((zTarget >= az && zTarget <= bz) || (zTarget >= bz && zTarget <= az)) {
        const t = Math.abs(bz - az) > 1e-4 ? (zTarget - az) / (bz - az) : 0;
        cx = ax + (bx - ax) * t;
        bestDz = 0;
        break;
      }
      const d = Math.abs(az - zTarget);
      if (d < bestDz) {
        bestDz = d;
        cx = ax;
      }
    }
    const x = cx + (rand() - 0.5) * 1320;
    const z = zTarget + (rand() - 0.5) * 180;
    if (isWfWater(x, z)) continue;
    if (allRoads.some((rd) => distanceToPolyline(x, z, rd) < 26)) continue;
    const y = heightAt(x, z);
    if (y <= 15) continue;
    const r = 7 + rand() * 14;
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    p.set(x, y + 0.34, z);
    s.set(r, 1, r);
    m4.compose(p, q, s);
    craterRimMesh.setMatrixAt(placedCraters, m4);
    p.y += 0.14;
    s.set(r * 0.62, 1, r * 0.62);
    m4.compose(p, q, s);
    craterPitMesh.setMatrixAt(placedCraters, m4);

    if (placedPuddles < 220 && (y < 92 || rand() < 0.32)) {
      p.y += 0.12;
      s.set(r * 0.44, 1, r * 0.44);
      m4.compose(p, q, s);
      puddleMesh.setMatrixAt(placedPuddles++, m4);
    }
    placedCraters++;
  }
  craterRimMesh.count = craterPitMesh.count = placedCraters;
  puddleMesh.count = placedPuddles;
  craterRimMesh.instanceMatrix.needsUpdate = true;
  craterPitMesh.instanceMatrix.needsUpdate = true;
  puddleMesh.instanceMatrix.needsUpdate = true;
  root.add(craterRimMesh, craterPitMesh, puddleMesh);

  // 6. Shattered dead woods near No Man's Land vs. 18 intact autumnal rear forests filling the whole sector.
  const deadStumps: { x: number; y: number; z: number; h: number }[] = [];
  const deadWoodCenters: [number, number, number, number][] = [
    [180, -1560, 380, 62],
    [-580, -340, 290, 44],
    [540, 560, 320, 48],
    [-640, 1080, 280, 42],
    [-420, -3100, 320, 42],
    [480, 3150, 320, 42],
  ];
  for (const [wx, wz, rad, count] of deadWoodCenters) {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * rad;
      const x = wx + Math.cos(a) * d;
      const z = wz + Math.sin(a) * d;
      if (isWfWater(x, z)) continue;
      if (allRoads.some((rd) => distanceToPolyline(x, z, rd) < 28)) continue;
      deadStumps.push({ x, y: heightAt(x, z), z, h: 6 + rand() * 11 });
    }
  }
  const stumpMesh = new InstancedMesh(new CylinderGeometry(0.45, 1.35, 1, 5), mat(0x3a3026), deadStumps.length);
  const stumpEuler = new Euler();
  deadStumps.forEach((t, i) => {
    stumpEuler.set((rand() - 0.5) * 0.24, rand() * Math.PI * 2, (rand() - 0.5) * 0.24);
    q.setFromEuler(stumpEuler);
    p.set(t.x, t.y + t.h * 0.45, t.z);
    s.set(0.9 + rand() * 0.4, t.h, 0.9 + rand() * 0.4);
    m4.compose(p, q, s);
    stumpMesh.setMatrixAt(i, m4);
  });
  stumpMesh.instanceMatrix.needsUpdate = true;
  root.add(stumpMesh);

  // Keep forests well clear of all 6 airfields!
  const nearAirfield = (x: number, z: number) =>
    WF_AIRFIELDS.some((f) => Math.hypot(x - f.x, z - f.z) < f.length * 0.65 + 180);

  const rearWoodSpecs: [number, number, number, number][] = [
    [-5350, -4850, 880, 96], // Forêt d'Artois (NW)
    [-2600, -5250, 740, 72], // North Allied wood
    [-3750, -1650, 560, 62], // Rear copse west
    [-5200, 1200, 660, 68], // Bois d'Omer
    [-3900, 1250, 480, 52],
    [-4200, 3950, 680, 66], // SW canal wood
    [-2050, 4950, 720, 70], // South Allied wood
    [-6950, 3150, 760, 68], // Far SW woods
    [-7850, -4550, 820, 74], // Far NW woods
    [4750, -4750, 880, 94], // Südwald (NE)
    [2400, -5150, 740, 72], // North German wood
    [3950, -1700, 540, 58],
    [4500, 1650, 680, 68], // Valencourt Wald
    [3750, 1150, 480, 52],
    [4300, 3850, 680, 66], // SE canal wood
    [2150, 4950, 720, 70], // South German wood
    [7150, -3450, 780, 72], // Far NE woods
    [7950, 4350, 820, 74], // Far SE woods
  ];
  const liveTrees: { x: number; y: number; z: number; h: number; russet: boolean }[] = [];
  for (const [wx, wz, rad, count] of rearWoodSpecs) {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * rad;
      const x = wx + Math.cos(a) * d;
      const z = wz + Math.sin(a) * d;
      if (isWfWater(x, z) || nearAirfield(x, z)) continue;
      if (allRoads.some((rd) => distanceToPolyline(x, z, rd) < 30)) continue;
      liveTrees.push({ x, y: heightAt(x, z), z, h: 13 + rand() * 9, russet: rand() < 0.36 });
    }
  }
  const oliveTrees = liveTrees.filter((t) => !t.russet);
  const russetTrees = liveTrees.filter((t) => t.russet);
  const trunks = new InstancedMesh(new CylinderGeometry(0.9, 1.35, 1, 5), mat(0x4b3826), liveTrees.length);
  const oliveCrowns = new InstancedMesh(new DodecahedronGeometry(7.2, 0), mat(0x4c6033), Math.max(1, oliveTrees.length));
  const russetCrowns = new InstancedMesh(new DodecahedronGeometry(7.0, 0), mat(0x886234), Math.max(1, russetTrees.length));
  liveTrees.forEach((t, i) => {
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    p.set(t.x, t.y + t.h * 0.28, t.z);
    s.set(1, t.h * 0.56, 1);
    m4.compose(p, q, s);
    trunks.setMatrixAt(i, m4);
  });
  oliveTrees.forEach((t, i) => {
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    p.set(t.x, t.y + t.h * 0.72, t.z);
    const sc = 0.85 + (t.h - 13) * 0.05;
    s.set(sc * 1.12, sc * 0.9, sc * 1.12);
    m4.compose(p, q, s);
    oliveCrowns.setMatrixAt(i, m4);
  });
  russetTrees.forEach((t, i) => {
    q.setFromAxisAngle(yAxis, rand() * Math.PI * 2);
    p.set(t.x, t.y + t.h * 0.74, t.z);
    const sc = 0.82 + (t.h - 13) * 0.05;
    s.set(sc * 1.08, sc * 0.88, sc * 1.08);
    m4.compose(p, q, s);
    russetCrowns.setMatrixAt(i, m4);
  });
  oliveCrowns.count = oliveTrees.length;
  russetCrowns.count = russetTrees.length;
  trunks.instanceMatrix.needsUpdate = true;
  oliveCrowns.instanceMatrix.needsUpdate = true;
  russetCrowns.instanceMatrix.needsUpdate = true;
  root.add(trunks, oliveCrowns, russetCrowns);

  // 7. Fort Saint-Denis — iconic hexagonal concrete bastion on the crest of Mont Saint-Denis!
  {
    const fx = -80;
    const fz = -680;
    const fy = heightAt(fx, fz);
    const fort = new Group();
    fort.position.set(fx, fy - 2, fz);
    const concrete = mat(0x888479);
    const earth = mat(0x615543);
    const steel = mat(0x3a3b3c, { metalness: 0.45, roughness: 0.65 });
    fort.add(new Mesh(new CylinderGeometry(82, 114, 16, 6), earth).translateY(7));
    fort.add(new Mesh(new CylinderGeometry(52, 60, 17, 6), concrete).translateY(12));
    fort.add(new Mesh(new BoxGeometry(78, 12, 42), concrete).translateY(19));
    for (const [cx, cz, r] of [
      [-19, 0, 8],
      [19, 0, 8],
      [0, -15, 5.5],
    ] as const) {
      fort.add(new Mesh(new SphereGeometry(r, 7, 5), steel).translateX(cx).translateY(24.5).translateZ(cz));
    }
    root.add(fort);
  }

  // 8. Center ruins (Ste-Claire Abbey & Hautmont) + 8 populated outer villages & hamlets!
  root.add(buildVillageCluster(-260, 220, heightAt, allRoads, true, 16, rand)); // Ste-Claire Abbey
  root.add(buildVillageCluster(1120, -140, heightAt, allRoads, true, 18, rand)); // Hautmont
  root.add(buildVillageCluster(-3420, -3450, heightAt, allRoads, false, 14, rand)); // Mericourt
  root.add(buildVillageCluster(-3120, 3250, heightAt, allRoads, false, 14, rand)); // Vaux-le-Canal
  root.add(buildVillageCluster(-650, -3650, heightAt, allRoads, true, 12, rand)); // Aubers Ruin
  root.add(buildVillageCluster(1050, -3520, heightAt, allRoads, true, 12, rand)); // Ligny
  root.add(buildVillageCluster(-720, 3550, heightAt, allRoads, true, 12, rand)); // Beaumont
  root.add(buildVillageCluster(1180, 3450, heightAt, allRoads, true, 12, rand)); // Fay-sur-Bois
  root.add(buildVillageCluster(3520, -3350, heightAt, allRoads, false, 14, rand)); // Nordhof
  root.add(buildVillageCluster(3250, 3150, heightAt, allRoads, false, 14, rand)); // Südbrücke

  // Scattered countryside farmsteads across the wide flanks so no quadrant feels empty.
  const farmCoords: [number, number][] = [
    [-5850, -3450], [-4250, -5650], [-1850, -6150], [1850, -6050],
    [4350, -5650], [6450, -1150], [6150, -450], [-6150, 520],
    [-6450, 1480], [-4450, 5450], [-1950, 5850], [1950, 5850],
    [4450, 5450], [6450, 3650], [-7450, -250], [7450, 250],
  ];
  for (const [fx, fz] of farmCoords) {
    if (isWfWater(fx, fz) || nearAirfield(fx, fz)) continue;
    const fy = heightAt(fx, fz);
    const farm = new Group();
    farm.position.set(fx, fy, fz);
    for (let k = 0; k < 3; k++) {
      addVillageHouse(farm, (k - 1) * 18 + (rand() - 0.5) * 6, 0, (rand() - 0.5) * 18, 12 + rand() * 5, 16 + rand() * 6, 6.5, rand() * Math.PI, k);
    }
    root.add(farm);
  }

  // 9. Decorative observation balloons when NOT in Frontline / Balloon Busting mode.
  if (includeGermanBalloons) {
    const balloons: [number, number, number, number][] = [
      [-2150, -1350, 390, 0xc8ccd0],
      [-2050, 1450, 385, 0xc8ccd0],
      ...WF_GERMAN_BALLOON_SITES.map((s): [number, number, number, number] => [s.x, s.z, s.agl, 0xc4a86b]),
    ];
    const cableMat = mat(0x282828);
    for (const [bx, bz, agl, hex] of balloons) {
      const gy = heightAt(bx, bz);
      if (gy <= 5) continue;
      const bMat = mat(hex);
      const g = new Group();
      g.position.set(bx, gy + agl, bz);
      const body = new Mesh(new SphereGeometry(11, 10, 8), bMat);
      body.scale.set(0.95, 0.95, 2.35);
      g.add(body);
      for (let k = 0; k < 3; k++) {
        const fin = new Mesh(new BoxGeometry(1.5, 9, 11), bMat);
        const a = (k * Math.PI * 2) / 3;
        fin.position.set(Math.sin(a) * 8, Math.cos(a) * 8, 17);
        fin.rotation.z = -a;
        g.add(fin);
      }
      const cable = new Mesh(new CylinderGeometry(0.18, 0.18, agl, 4), cableMat);
      cable.position.set(0, -agl / 2, 0);
      g.add(cable);
      root.add(g);
    }
  }

  // 10. Animated distant battlefield smoke plumes anchored across the scarred ridge spine.
  const smokePuffs: AnimatedSmokePuff[] = [];
  const smokeSites: [number, number, number, number][] = [
    [-60, -680, 340, 42], // Fort Saint-Denis crest
    [-210, 190, 275, 34], // Ste-Claire Abbey ruins
    [1140, -160, 255, 30], // Hautmont
    [240, -1100, 235, 28], // Ridge Road front scar
    [-190, 1020, 245, 30], // Southern shell belt
    [-620, -3650, 220, 26], // Aubers Ruin (North sector)
    [1180, 3450, 220, 26], // Fay-sur-Bois (South sector)
  ];
  const smokeMat = new MeshBasicMaterial({
    color: 0x262320,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const puffGeo = new OctahedronGeometry(1, 0);
  for (const [sx, sz, plumeH, baseR] of smokeSites) {
    const sy = heightAt(sx, sz);
    const count = 7;
    for (let k = 0; k < count; k++) {
      const mesh = new Mesh(puffGeo, smokeMat);
      const phase = k / count;
      mesh.position.set(sx, sy + phase * plumeH, sz);
      root.add(mesh);
      smokePuffs.push({ mesh, baseX: sx, baseY: sy, baseZ: sz, phase, height: plumeH, radius: baseR });
    }
  }

  const update = (dt: number) => {
    if (dt <= 0) return;
    const clampedDt = Math.min(dt, 0.1);
    for (const s of smokePuffs) {
      s.phase = (s.phase + clampedDt * 0.085) % 1;
      const t = s.phase;
      s.mesh.position.set(
        s.baseX + t * 140 + Math.sin(t * Math.PI * 2) * 14,
        s.baseY + 8 + t * s.height,
        s.baseZ + t * 32,
      );
      const sc = s.radius * (0.45 + t * 1.45);
      s.mesh.scale.set(sc, sc * 0.72, sc);
      s.mesh.rotation.y += clampedDt * 0.18;
    }
  };
  update(0.001);

  return { group: root, update };
}
