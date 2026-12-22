import type { AircraftSpec, BombSpec } from './types';

export type AmmoBeltId = 'universal' | 'ap' | 'incendiary';

export const AMMO_BELT_ORDER: readonly AmmoBeltId[] = ['universal', 'ap', 'incendiary'];

export interface AmmoBeltDef {
  readonly id: AmmoBeltId;
  readonly name: string;
  readonly shortLabel: string;
  readonly blurb: string;
  /** Multiplier on damage against airframe, wings, tail, fuselage, and crew (1.0 = baseline). */
  readonly airDamageScale: number;
  /** Multiplier on damage against engines, fuel tanks, AA pits, artillery, depots, and armored cars (1.0 = baseline). */
  readonly armorDamageScale: number;
  /** Multiplier on fire ignition probability for fuel and engine hits (1.0 = baseline). */
  readonly fireRiskScale: number;
  /** Multiplier on damage against observation balloons (1.0 = baseline). */
  readonly balloonDamageScale: number;
  /** Tracer color hint (hex) for optional bullet tinting. */
  readonly tracerColor?: number;
}

export const AMMO_BELTS: Record<AmmoBeltId, AmmoBeltDef> = {
  universal: {
    id: 'universal',
    name: 'Universal',
    shortLabel: 'UNIV',
    blurb: 'Balanced ball, tracer, and AP mix — standard performance.',
    airDamageScale: 1.0,
    armorDamageScale: 1.0,
    fireRiskScale: 1.0,
    balloonDamageScale: 1.0,
  },
  ap: {
    id: 'ap',
    name: 'Armor-Piercing',
    shortLabel: 'AP',
    blurb: 'Hardened K / AP core: +45% vs armored cars, engines & AA, 10% chip damage vs tanks, −10% vs fabric airframes.',
    airDamageScale: 0.9,
    armorDamageScale: 1.45,
    fireRiskScale: 0.8,
    balloonDamageScale: 0.85,
    tracerColor: 0xffe48f,
  },
  incendiary: {
    id: 'incendiary',
    name: 'Incendiary',
    shortLabel: 'INC',
    blurb: 'Phosphor / Pomeroy mix: +80% vs balloons, +75% fire chance, −10% vs armor.',
    airDamageScale: 0.95,
    armorDamageScale: 0.9,
    fireRiskScale: 1.75,
    balloonDamageScale: 1.8,
    tracerColor: 0xff8a30,
  },
};

export interface BombLoadoutOption {
  readonly id: string;
  readonly name: string;
  readonly blurb: string;
  /** Undefined means clean configuration (no bombs carried). */
  readonly bombs?: BombSpec;
  /** Extra external rack mass in kg (added on top of bomb mass; 0 for default/clean). */
  readonly rackMassKg?: number;
}

export interface LoadoutSelection {
  bombId: string;
  beltId: AmmoBeltId;
}

const LOADOUT_KEY_PREFIX = 'hfg.loadout.';

function isAmmoBeltId(value: string | null | undefined): value is AmmoBeltId {
  return value === 'universal' || value === 'ap' || value === 'incendiary';
}

function formatKg(kg: number): string {
  return Number.isInteger(kg) ? `${kg}` : kg.toFixed(1);
}

/**
 * Available Tier 1 ordnance/bomb loadouts derived cleanly for any aircraft.
 * - Heavy bombers keep their standard load plus Light Cluster (2× count, half mass) and Heavy HE (half count, 2× mass).
 * - Armed attackers/two-seaters/fighters keep their standard load, plus Clean (strips bomb mass) and an alternate bomb rack.
 * - Unarmed-rack fighters default to Clean, plus historically scaled light & heavy external bomb racks for Frontline tanks.
 */
export function bombLoadoutsFor(spec: AircraftSpec): readonly BombLoadoutOption[] {
  const b = spec.bombs;
  if (b) {
    const standard: BombLoadoutOption = {
      id: 'default',
      name: `Standard (${b.count} × ${formatKg(b.massKg)} kg)`,
      blurb: 'Factory/standard sortie bomb load.',
      bombs: { ...b },
      rackMassKg: 0,
    };

    if (spec.planeType === 'Bomber') {
      const clusterMass = Math.max(5, Math.round(b.massKg * 0.5 * 2) / 2);
      const cluster: BombLoadoutOption = {
        id: 'cluster',
        name: `Cluster (${b.count * 2} × ${formatKg(clusterMass)} kg)`,
        blurb: 'More drops for sweeping tanks, columns, and artillery batteries.',
        bombs: {
          count: b.count * 2,
          massKg: clusterMass,
          blastRadius: Math.round(b.blastRadius * 0.82),
          blastDamage: Math.round(b.blastDamage * 0.65),
          releaseCooldown: Math.max(0.2, b.releaseCooldown * 0.72),
        },
        rackMassKg: 0,
      };
      const heavyCount = Math.max(1, Math.floor(b.count / 2));
      const heavyMass = b.massKg * 2;
      const heavy: BombLoadoutOption = {
        id: 'heavy',
        name: `Heavy HE (${heavyCount} × ${formatKg(heavyMass)} kg)`,
        blurb: 'Bigger blast radius and peak damage for fortified depots and rear bases.',
        bombs: {
          count: heavyCount,
          massKg: heavyMass,
          blastRadius: Math.round(b.blastRadius * 1.25),
          blastDamage: Math.round(b.blastDamage * 1.65),
          releaseCooldown: b.releaseCooldown * 1.25,
        },
        rackMassKg: 0,
      };
      return [standard, cluster, heavy];
    }

    const totalBombKg = Math.round(b.count * b.massKg);
    const clean: BombLoadoutOption = {
      id: 'clean',
      name: 'Clean (No bombs)',
      blurb: `Drops ${totalBombKg} kg of ordnance for quicker climb and tighter turns.`,
      bombs: undefined,
      rackMassKg: 0,
    };

    if (b.count >= 4) {
      const heavyCount = Math.max(2, Math.floor(b.count / 2));
      const heavyMass = b.massKg * 2;
      const heavy: BombLoadoutOption = {
        id: 'heavy',
        name: `Heavy (${heavyCount} × ${formatKg(heavyMass)} kg)`,
        blurb: 'Larger HE bombs tuned for tanks, depots, and armored columns.',
        bombs: {
          count: heavyCount,
          massKg: heavyMass,
          blastRadius: Math.round(b.blastRadius * 1.22),
          blastDamage: Math.round(b.blastDamage * 1.55),
          releaseCooldown: b.releaseCooldown * 1.2,
        },
        rackMassKg: 0,
      };
      return [standard, clean, heavy];
    }

    const lightMass = Math.max(5, Math.round(b.massKg * 0.5 * 2) / 2);
    const light: BombLoadoutOption = {
      id: 'light',
      name: `Light (${b.count * 2} × ${formatKg(lightMass)} kg)`,
      blurb: 'Extra drops for spreading across multiple frontline targets.',
      bombs: {
        count: b.count * 2,
        massKg: lightMass,
        blastRadius: Math.round(b.blastRadius * 0.84),
        blastDamage: Math.round(b.blastDamage * 0.7),
        releaseCooldown: Math.max(0.22, b.releaseCooldown * 0.8),
      },
      rackMassKg: 0,
    };
    return [standard, clean, light];
  }

  // Fighters / scouts without default bomb specs get clean + optional external racks.
  const clean: BombLoadoutOption = {
    id: 'clean',
    name: 'Clean (Fighter)',
    blurb: 'No external racks — full dogfight speed, climb, and turn rate.',
    bombs: undefined,
    rackMassKg: 0,
  };

  if (spec.era === 'WW2') {
    return [
      clean,
      {
        id: 'light-bombs',
        name: '2 × 50 kg GP',
        blurb: 'Light fighter-bomber rack (+114 kg) for tanks and AA pits.',
        bombs: { count: 2, massKg: 50, blastRadius: 34, blastDamage: 150, releaseCooldown: 0.45 },
        rackMassKg: 14,
      },
      {
        id: 'heavy-bombs',
        name: '2 × 110 kg GP',
        blurb: 'Heavy strike rack (+238 kg) for depots, armor, and bases.',
        bombs: { count: 2, massKg: 110, blastRadius: 42, blastDamage: 220, releaseCooldown: 0.55 },
        rackMassKg: 18,
      },
    ];
  }

  return [
    clean,
    {
      id: 'light-bombs',
      name: '4 × 11 kg Cooper',
      blurb: 'Classic WW1 light rack (+52 kg) — shreds soft targets and cripples tanks on a direct hit (two to kill).',
      bombs: { count: 4, massKg: 11, blastRadius: 20, blastDamage: 80, releaseCooldown: 0.35 },
      rackMassKg: 8,
    },
    {
      id: 'heavy-bombs',
      name: '2 × 25 kg HE',
      blurb: 'Heavy WW1 under-wing rack (+60 kg) — knocks out tanks on a direct hit and wrecks depots and artillery.',
      bombs: { count: 2, massKg: 25, blastRadius: 28, blastDamage: 150, releaseCooldown: 0.45 },
      rackMassKg: 10,
    },
  ];
}

export function defaultBombLoadoutId(spec: AircraftSpec): string {
  return spec.bombs ? 'default' : 'clean';
}

export function defaultLoadout(spec: AircraftSpec): LoadoutSelection {
  return { bombId: defaultBombLoadoutId(spec), beltId: 'universal' };
}

export function hasCustomLoadout(spec: AircraftSpec, sel: LoadoutSelection): boolean {
  return sel.bombId !== defaultBombLoadoutId(spec) || sel.beltId !== 'universal';
}

/**
 * Resolve a player's loadout into a shallow-cloned AircraftSpec without mutating the base spec.
 * Default bomb load + universal belt preserves exact spec.mass and weapon values.
 */
export function resolveLoadout(spec: AircraftSpec, sel: Partial<LoadoutSelection> | null | undefined): AircraftSpec {
  const options = bombLoadoutsFor(spec);
  const defaultId = defaultBombLoadoutId(spec);
  const chosenBomb = options.find((o) => o.id === sel?.bombId) ?? options.find((o) => o.id === defaultId) ?? options[0];
  const beltId: AmmoBeltId = isAmmoBeltId(sel?.beltId) ? sel.beltId : 'universal';

  const baseBombMass = spec.bombs ? spec.bombs.count * spec.bombs.massKg : 0;
  const nextBombMass = chosenBomb.bombs
    ? chosenBomb.bombs.count * chosenBomb.bombs.massKg + (chosenBomb.rackMassKg ?? 0)
    : 0;
  const mass = Math.max(spec.mass * 0.65, spec.mass - baseBombMass + nextBombMass);

  // If clean/default matches base identically and belt is universal, avoid unnecessary divergence.
  const bombs = chosenBomb.bombs ? { ...chosenBomb.bombs } : undefined;
  return {
    ...spec,
    mass,
    bombs,
    ammoBelt: beltId,
  };
}

export function loadLoadout(spec: AircraftSpec): LoadoutSelection {
  const fallback = defaultLoadout(spec);
  try {
    const raw = localStorage.getItem(LOADOUT_KEY_PREFIX + spec.id);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<LoadoutSelection> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const validBomb = bombLoadoutsFor(spec).some((o) => o.id === parsed.bombId) ? parsed.bombId! : fallback.bombId;
    const validBelt: AmmoBeltId = isAmmoBeltId(parsed.beltId) ? parsed.beltId : 'universal';
    return { bombId: validBomb, beltId: validBelt };
  } catch {
    return fallback;
  }
}

export function saveLoadout(planeId: string, sel: LoadoutSelection): void {
  try {
    localStorage.setItem(LOADOUT_KEY_PREFIX + planeId, JSON.stringify(sel));
  } catch {
    // Storage unavailable.
  }
}
