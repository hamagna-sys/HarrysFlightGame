import {
  buildDifficultySettings,
  DEFAULT_DIFFICULTY,
  DIFFICULTY_ORDER,
  DIFFICULTY_PRESETS,
  type DifficultySettings,
  hasCustomRealism,
  REALISM_TOGGLE_META,
  saveDifficulty,
  saveRealism,
} from '../world/difficulty';
import { type MapDef, MAPS, saveMap } from '../world/maps';
import {
  BATTLE_SIZES,
  type BattleSizeConfig,
  DEFAULT_BATTLE_SIZE,
  findBattleSize,
  formatTime,
  type GameModeDef,
  type LivesMode,
  loadBestTime,
  MODES,
  saveBattleSize,
  saveEnemyCount,
  saveLives,
  saveMode,
  saveStart,
  type StartMode,
} from '../world/modes';

const DOCK_TAB_KEY = 'hfg.dockTab';

function reloadWithoutParam(param: string): void {
  const url = new URL(window.location.href);
  url.searchParams.delete(param);
  window.location.href = url.toString();
}

function loadDockTab(): 'aircraft' | 'mission' {
  try {
    return sessionStorage.getItem(DOCK_TAB_KEY) === 'mission' ? 'mission' : 'aircraft';
  } catch {
    return 'aircraft';
  }
}

function saveDockTab(tab: 'aircraft' | 'mission'): void {
  try {
    sessionStorage.setItem(DOCK_TAB_KEY, tab);
  } catch {
    // Storage unavailable.
  }
}

/**
 * Map, Game Mode, Start Position (Air / Runway), Sortie Lives (Respawn / Single Life),
 * Battle Size (Small / Medium / Large), Difficulty Presets & Realism Toggles, Enemy Count,
 * dock tabs, mission pill, and floating popovers.
 */
export function bindMapPicker(
  overlay: HTMLElement,
  currentMap: MapDef,
  currentMode: GameModeDef,
  currentStart: StartMode,
  currentEnemyCount: number,
  currentLives: LivesMode = 'respawn',
  initialDifficulty: DifficultySettings = DEFAULT_DIFFICULTY,
  onDifficultyChange?: (settings: DifficultySettings) => void,
  currentBattleSize: BattleSizeConfig = findBattleSize(DEFAULT_BATTLE_SIZE)!,
): void {
  let difficulty = initialDifficulty;

  // 0. Dock tabs (Aircraft / Mission)
  const tabBtns = overlay.querySelectorAll<HTMLButtonElement>('.dock-tab');
  const tabPanes = overlay.querySelectorAll<HTMLElement>('.tab-pane');
  const setTab = (tab: 'aircraft' | 'mission') => {
    saveDockTab(tab);
    tabBtns.forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    tabPanes.forEach((p) => p.classList.toggle('active', p.dataset.pane === tab));
  };
  tabBtns.forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      setTab(b.dataset.tab === 'mission' ? 'mission' : 'aircraft');
    });
  });
  setTab(loadDockTab());

  // 0b. Mission summary pill in the bottom launch dock
  const missionPill = overlay.querySelector<HTMLButtonElement>('.mission-pill');
  const updateMissionPill = () => {
    if (!missionPill) return;
    const startLabel = currentStart === 'runway' ? 'Runway' : 'Air start';
    const sizeSuffix = currentMode.configurableBattleSize ? ` · ${currentBattleSize.perSide}v${currentBattleSize.perSide}` : '';
    const livesSuffix = currentMode.configurableLives && currentLives === 'single' ? ' · Single life' : '';
    const presetName = DIFFICULTY_PRESETS[difficulty.preset].name;
    const diffSuffix = ` · ${presetName}${hasCustomRealism(difficulty) ? '*' : ''}`;
    missionPill.textContent = `${currentMap.name} · ${currentMode.name} · ${startLabel}${sizeSuffix}${livesSuffix}${diffSuffix}`;
  };
  if (missionPill) {
    updateMissionPill();
    missionPill.addEventListener('click', (e) => {
      e.stopPropagation();
      setTab('mission');
    });
  }

  // 0c. Popover modals (Controls / Settings)
  const modals = overlay.querySelectorAll<HTMLElement>('.popover-modal');
  const closeModals = () => modals.forEach((m) => m.classList.add('hidden'));
  overlay.querySelectorAll<HTMLButtonElement>('[data-popover]').forEach((trigger) => {
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = trigger.dataset.popover;
      const modal = overlay.querySelector<HTMLElement>(`.popover-modal[data-modal="${target}"]`);
      if (!modal) return;
      const willOpen = modal.classList.contains('hidden');
      closeModals();
      if (willOpen) modal.classList.remove('hidden');
    });
  });
  modals.forEach((modal) => {
    modal.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target === modal) closeModals();
    });
    modal.querySelector('.popover-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeModals();
    });
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') closeModals();
  });

  // 1. Maps
  const mapRoot = overlay.querySelector<HTMLElement>('.map-list') ?? overlay.querySelector<HTMLElement>('.maps');
  if (mapRoot) {
    mapRoot.addEventListener('click', (e) => e.stopPropagation());
    const blurb = overlay.querySelector<HTMLElement>('.map-blurb');
    if (blurb) blurb.textContent = currentMap.blurb;
    for (const map of MAPS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = map.name;
      b.classList.toggle('selected', map.id === currentMap.id);
      b.addEventListener('click', () => {
        if (map.id === currentMap.id) return;
        saveMap(map.id);
        reloadWithoutParam('map');
      });
      mapRoot.appendChild(b);
    }
  }

  // 2. Game Modes
  const modeRoot = overlay.querySelector<HTMLElement>('.modes');
  if (modeRoot) {
    modeRoot.addEventListener('click', (e) => e.stopPropagation());
    const modeBlurb = overlay.querySelector<HTMLElement>('.mode-blurb');
    if (modeBlurb) {
      const timed = currentMode.balloons > 0 || !!currentMode.missionKind;
      const best = timed ? loadBestTime(currentMap.id, currentMode.id) : null;
      modeBlurb.textContent = best ? `${currentMode.blurb} Best: ${formatTime(best)}` : currentMode.blurb;
    }
    for (const mode of MODES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = mode.name;
      b.classList.toggle('selected', mode.id === currentMode.id);
      b.addEventListener('click', () => {
        if (mode.id === currentMode.id) return;
        saveMode(mode.id);
        saveStart(currentMap.airfields.length > 0 ? mode.defaultStart : 'air');
        const url = new URL(window.location.href);
        url.searchParams.delete('mode');
        url.searchParams.delete('start');
        window.location.href = url.toString();
      });
      modeRoot.appendChild(b);
    }
  }

  // 3. Start Position toggle (Air / Runway)
  const startWrap = overlay.querySelector<HTMLElement>('.start-toggle:not(.lives-toggle):not(.battle-size-toggle)');
  if (startWrap) {
    startWrap.addEventListener('click', (e) => e.stopPropagation());
    const hasRunway = currentMap.airfields.length > 0;
    for (const [val, label] of [
      ['air', 'Air start'],
      ['runway', 'Runway'],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.classList.toggle('selected', currentStart === val);
      if (val === 'runway' && !hasRunway) {
        b.disabled = true;
        b.title = 'This map has no runway';
      }
      b.addEventListener('click', () => {
        if (b.disabled || currentStart === val) return;
        saveStart(val);
        reloadWithoutParam('start');
      });
      startWrap.appendChild(b);
    }
  }

  // 3b. Sortie Lives toggle (Respawn / Single Life) for Raid/Escort & Intercept/Defend
  const livesSection = overlay.querySelector<HTMLElement>('.lives-section');
  const livesWrap = overlay.querySelector<HTMLElement>('.lives-toggle');
  if (livesSection) livesSection.classList.toggle('hidden', !currentMode.configurableLives);
  if (livesWrap && currentMode.configurableLives) {
    livesWrap.addEventListener('click', (e) => e.stopPropagation());
    for (const [val, label] of [
      ['respawn', 'Respawn'],
      ['single', 'Single life'],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.classList.toggle('selected', currentLives === val);
      b.addEventListener('click', () => {
        if (currentLives === val) return;
        saveLives(val);
        reloadWithoutParam('lives');
      });
      livesWrap.appendChild(b);
    }
  }

  // 3b2. Battle Size toggle (Small 8v8 / Medium 12v12 / Large 20v20) for Frontline
  const battleSizeSection = overlay.querySelector<HTMLElement>('.battle-size-section');
  const battleSizeWrap = overlay.querySelector<HTMLElement>('.battle-size-toggle');
  if (battleSizeSection) battleSizeSection.classList.toggle('hidden', !currentMode.configurableBattleSize);
  if (battleSizeWrap && currentMode.configurableBattleSize) {
    battleSizeWrap.addEventListener('click', (e) => e.stopPropagation());
    for (const s of BATTLE_SIZES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = s.label;
      b.classList.toggle('selected', currentBattleSize.id === s.id);
      b.addEventListener('click', () => {
        if (currentBattleSize.id === s.id) return;
        saveBattleSize(s.id);
        reloadWithoutParam('size');
      });
      battleSizeWrap.appendChild(b);
    }
  }

  // 3c. Difficulty presets (Rookie / Veteran / Ace) + Realism toggles
  const diffWrap = overlay.querySelector<HTMLElement>('.difficulty-toggle');
  const diffBlurb = overlay.querySelector<HTMLElement>('.difficulty-blurb');
  const diffCustom = overlay.querySelector<HTMLElement>('.difficulty-custom');
  const realismWrap = overlay.querySelector<HTMLElement>('.realism-toggles');
  const clearDifficultyUrlParam = () => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('difficulty')) {
      url.searchParams.delete('difficulty');
      window.history.replaceState({}, '', url.toString());
    }
  };
  const syncDifficultyUI = () => {
    const preset = DIFFICULTY_PRESETS[difficulty.preset];
    if (diffBlurb) diffBlurb.textContent = preset.blurb;
    if (diffCustom) diffCustom.classList.toggle('hidden', !hasCustomRealism(difficulty));
    diffWrap?.querySelectorAll<HTMLButtonElement>('button[data-diff]').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.diff === difficulty.preset);
    });
    realismWrap?.querySelectorAll<HTMLInputElement>('input[data-realism]').forEach((input) => {
      const key = input.dataset.realism as keyof DifficultySettings['realism'];
      input.checked = difficulty.realism[key];
      input.closest('.realism-pill')?.classList.toggle('on', input.checked);
    });
    updateMissionPill();
  };
  if (diffWrap) {
    diffWrap.addEventListener('click', (e) => e.stopPropagation());
    for (const id of DIFFICULTY_ORDER) {
      const preset = DIFFICULTY_PRESETS[id];
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.diff = id;
      b.textContent = preset.name;
      b.title = preset.blurb;
      b.addEventListener('click', () => {
        if (difficulty.preset === id && !hasCustomRealism(difficulty)) return;
        difficulty = buildDifficultySettings(id);
        saveDifficulty(id);
        saveRealism(difficulty.realism);
        clearDifficultyUrlParam();
        syncDifficultyUI();
        onDifficultyChange?.(difficulty);
      });
      diffWrap.appendChild(b);
    }
  }
  if (realismWrap) {
    realismWrap.addEventListener('click', (e) => e.stopPropagation());
    for (const meta of REALISM_TOGGLE_META) {
      const label = document.createElement('label');
      label.className = 'realism-pill';
      label.title = meta.title;
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.dataset.realism = meta.key;
      input.addEventListener('change', () => {
        difficulty = buildDifficultySettings(difficulty.preset, {
          ...difficulty.realism,
          [meta.key]: input.checked,
        });
        saveDifficulty(difficulty.preset);
        saveRealism(difficulty.realism);
        clearDifficultyUrlParam();
        syncDifficultyUI();
        onDifficultyChange?.(difficulty);
      });
      const text = document.createElement('span');
      text.textContent = meta.label;
      label.append(input, text);
      realismWrap.appendChild(label);
    }
  }
  syncDifficultyUI();

  // 4. Enemy count selector (1 / 2 / 3) for Quick Dogfight
  const countWrap = overlay.querySelector<HTMLElement>('.enemy-count');
  if (countWrap) {
    countWrap.addEventListener('click', (e) => e.stopPropagation());
    countWrap.classList.toggle('hidden', !currentMode.configurableEnemies);
    if (currentMode.configurableEnemies) {
      for (const n of [1, 2, 3]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = n === 1 ? '1 enemy' : `${n} enemies`;
        b.classList.toggle('selected', currentEnemyCount === n);
        b.addEventListener('click', () => {
          if (currentEnemyCount === n) return;
          saveEnemyCount(n);
          reloadWithoutParam('enemies');
        });
        countWrap.appendChild(b);
      }
    }
  }

  // Show the take-off hint only when starting on a runway.
  overlay.querySelector<HTMLElement>('.takeoff')?.classList.toggle('hidden', currentStart !== 'runway');
}
