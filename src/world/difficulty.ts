export type DifficultyId = 'rookie' | 'veteran' | 'ace';

export const DIFFICULTY_ORDER: readonly DifficultyId[] = ['rookie', 'veteran', 'ace'];

export interface RealismToggles {
  infiniteAmmo: boolean;
  leadIndicator: boolean;
  failuresAndSpins: boolean;
  jamsAndFires: boolean;
}

export interface DifficultyPreset {
  readonly id: DifficultyId;
  readonly name: string;
  readonly blurb: string;
  /** Enemy AI pilot skill (0..1; 0.50 matches the baseline Veteran game). */
  readonly enemySkill: number;
  /** Friendly AI pilot skill (0..1; 0.50 matches the baseline Veteran game). */
  readonly allySkill: number;
  /** Scale applied to AI defensive gunner accuracy, range, slew, and read time (1.0 = Veteran baseline). */
  readonly gunnerSkill: number;
  /** Multiplier on incoming bullet and flak damage taken by the player (1.0 = Veteran baseline). */
  readonly playerDamageScale: number;
  /** Multiplier on enemy AA fire rate and flak accuracy (1.0 = Veteran baseline). */
  readonly aaScale: number;
  readonly defaultRealism: RealismToggles;
}

export interface DifficultySettings {
  preset: DifficultyId;
  enemySkill: number;
  allySkill: number;
  gunnerSkill: number;
  playerDamageScale: number;
  aaScale: number;
  realism: RealismToggles;
}

export const DIFFICULTY_PRESETS: Record<DifficultyId, DifficultyPreset> = {
  rookie: {
    id: 'rookie',
    name: 'Rookie',
    blurb: 'Gentler enemy aim, softer flak and damage, forgiving flight.',
    enemySkill: 0.25,
    allySkill: 0.65,
    gunnerSkill: 0.6,
    playerDamageScale: 0.55,
    aaScale: 0.6,
    defaultRealism: {
      infiniteAmmo: true,
      leadIndicator: true,
      failuresAndSpins: false,
      jamsAndFires: false,
    },
  },
  veteran: {
    id: 'veteran',
    name: 'Veteran',
    blurb: 'Standard balance with full flight quirks, ammo, and damage.',
    enemySkill: 0.5,
    allySkill: 0.5,
    gunnerSkill: 1.0,
    playerDamageScale: 1.0,
    aaScale: 1.0,
    defaultRealism: {
      infiniteAmmo: false,
      leadIndicator: true,
      failuresAndSpins: true,
      jamsAndFires: true,
    },
  },
  ace: {
    id: 'ace',
    name: 'Ace',
    blurb: 'Sharp enemy pilots, deadlier flak and gunners, no lead marker.',
    enemySkill: 0.85,
    allySkill: 0.45,
    gunnerSkill: 1.4,
    playerDamageScale: 1.35,
    aaScale: 1.35,
    defaultRealism: {
      infiniteAmmo: false,
      leadIndicator: false,
      failuresAndSpins: true,
      jamsAndFires: true,
    },
  },
};

export interface RealismToggleMeta {
  readonly key: keyof RealismToggles;
  readonly label: string;
  readonly title: string;
}

export const REALISM_TOGGLE_META: readonly RealismToggleMeta[] = [
  {
    key: 'infiniteAmmo',
    label: 'Infinite ammo',
    title: 'Never run out of forward gun or defensive turret ammunition.',
  },
  {
    key: 'leadIndicator',
    label: 'Lead marker',
    title: 'Show the predicted aim-ahead circle on the nearest enemy aircraft.',
  },
  {
    key: 'failuresAndSpins',
    label: 'Failures & spins',
    title: 'Allow overspeed structural wing failure and rotary/stall snap-spins.',
  },
  {
    key: 'jamsAndFires',
    label: 'Gun jams & fires',
    title: 'Allow engine hits to jam synchronised guns and fuel hits to ignite fires.',
  },
];

const DIFFICULTY_KEY = 'hfg.difficulty';
const REALISM_KEY = 'hfg.realism';

function isDifficultyId(value: string | null | undefined): value is DifficultyId {
  return value === 'rookie' || value === 'veteran' || value === 'ace';
}

export function buildDifficultySettings(
  presetId: DifficultyId,
  realismOverride?: Partial<RealismToggles>,
): DifficultySettings {
  const p = DIFFICULTY_PRESETS[presetId];
  return {
    preset: p.id,
    enemySkill: p.enemySkill,
    allySkill: p.allySkill,
    gunnerSkill: p.gunnerSkill,
    playerDamageScale: p.playerDamageScale,
    aaScale: p.aaScale,
    realism: {
      infiniteAmmo:
        typeof realismOverride?.infiniteAmmo === 'boolean'
          ? realismOverride.infiniteAmmo
          : p.defaultRealism.infiniteAmmo,
      leadIndicator:
        typeof realismOverride?.leadIndicator === 'boolean'
          ? realismOverride.leadIndicator
          : p.defaultRealism.leadIndicator,
      failuresAndSpins:
        typeof realismOverride?.failuresAndSpins === 'boolean'
          ? realismOverride.failuresAndSpins
          : p.defaultRealism.failuresAndSpins,
      jamsAndFires:
        typeof realismOverride?.jamsAndFires === 'boolean'
          ? realismOverride.jamsAndFires
          : p.defaultRealism.jamsAndFires,
    },
  };
}

export const DEFAULT_DIFFICULTY: DifficultySettings = buildDifficultySettings('veteran');

export function hasCustomRealism(settings: DifficultySettings): boolean {
  const base = DIFFICULTY_PRESETS[settings.preset].defaultRealism;
  const r = settings.realism;
  return (
    r.infiniteAmmo !== base.infiniteAmmo ||
    r.leadIndicator !== base.leadIndicator ||
    r.failuresAndSpins !== base.failuresAndSpins ||
    r.jamsAndFires !== base.jamsAndFires
  );
}

function loadSavedDifficulty(): DifficultyId | null {
  try {
    const raw = localStorage.getItem(DIFFICULTY_KEY);
    return isDifficultyId(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function loadRealism(presetId: DifficultyId): RealismToggles {
  const base = { ...DIFFICULTY_PRESETS[presetId].defaultRealism };
  try {
    const raw = localStorage.getItem(REALISM_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<RealismToggles> | null;
    if (!parsed || typeof parsed !== 'object') return base;
    return buildDifficultySettings(presetId, parsed).realism;
  } catch {
    return base;
  }
}

export function chooseDifficulty(params: URLSearchParams = new URLSearchParams()): DifficultySettings {
  const urlVal = params.get('difficulty')?.toLowerCase();
  if (isDifficultyId(urlVal)) {
    return buildDifficultySettings(urlVal);
  }
  const saved = loadSavedDifficulty() ?? 'veteran';
  return buildDifficultySettings(saved, loadRealism(saved));
}

export function saveDifficulty(id: DifficultyId): void {
  try {
    localStorage.setItem(DIFFICULTY_KEY, id);
  } catch {
    // Storage unavailable.
  }
}

export function saveRealism(toggles: RealismToggles): void {
  try {
    localStorage.setItem(REALISM_KEY, JSON.stringify(toggles));
  } catch {
    // Storage unavailable.
  }
}
