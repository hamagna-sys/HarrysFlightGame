import { findAircraft } from '../aircraft/specs';
import type { AircraftSpec } from '../aircraft/types';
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
  AA_INTENSITY_META,
  type AaIntensity,
  type BalloonCountOption,
  type BalloonEscortOption,
  BATTLE_SIZES,
  type BattleSizeConfig,
  chooseMissionConfig,
  DEFAULT_BATTLE_SIZE,
  findAaIntensity,
  findBattleSize,
  findFrontlineComposition,
  findFrontlineEra,
  formatTime,
  FRONTLINE_COMPOSITIONS,
  FRONTLINE_ERAS,
  frontlineRoleCounts,
  type GameModeDef,
  type HangarStep,
  INTERCEPT_BOMBER_CHOICES,
  type InterceptBomberCountOption,
  type LivesMode,
  loadBestTime,
  loadHangarStep,
  type MissionConfigBundle,
  MODES,
  RAID_BOMBER_CHOICES,
  type RaidWaveCountOption,
  saveBalloonOptions,
  saveBattleSize,
  saveEnemyCount,
  saveFrontlineOptions,
  saveHangarStep,
  saveInterceptOptions,
  saveLives,
  saveMode,
  saveRaidOptions,
  saveStart,
  type StartMode,
} from '../world/modes';

export interface MapPickerOptions {
  missionConfig: MissionConfigBundle;
  enemySpec?: AircraftSpec;
  onGoToAircraft?: () => void;
}

function reloadWithoutParams(...params: string[]): void {
  const url = new URL(window.location.href);
  for (const param of params) url.searchParams.delete(param);
  window.location.href = url.toString();
}

function makeOptionGroup(label: string, extraClass = ''): HTMLElement {
  const group = document.createElement('div');
  group.className = extraClass ? `option-group ${extraClass}` : 'option-group';
  const head = document.createElement('div');
  head.className = 'option-label';
  head.textContent = label;
  group.appendChild(head);
  return group;
}

interface PillOption<T> {
  value: T;
  label: string;
  title?: string;
}

function makePillRow<T>(
  options: readonly PillOption<T>[],
  selected: T,
  onSelect: (value: T) => void,
  cols?: number,
): HTMLElement {
  const row = document.createElement('div');
  row.className = 'option-pills';
  if (cols) row.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
  for (const opt of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = opt.label;
    if (opt.title) btn.title = opt.title;
    btn.classList.toggle('selected', opt.value === selected);
    btn.setAttribute('aria-pressed', String(opt.value === selected));
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (opt.value === selected) return;
      onSelect(opt.value);
    });
    row.appendChild(btn);
  }
  return row;
}

function shortModeLabel(mode: GameModeDef): string {
  if (mode.id === 'frontline') return 'Frontline';
  return mode.name;
}

/**
 * 2-step Hangar setup (`1. Mission` → `2. Aircraft & Loadout`):
 * Map, Game Mode, dynamic per-mode Mission Options for all 6 game modes,
 * Start Position, Sortie Lives, Difficulty & Realism toggles,
 * dock stepper navigation, mission pill, and floating popovers.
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
  extra?: MapPickerOptions,
): void {
  let difficulty = initialDifficulty;
  const missionConfig = extra?.missionConfig ?? chooseMissionConfig(new URLSearchParams(window.location.search));
  const enemySpec = extra?.enemySpec;

  // 0. 2-Step Dock Stepper (1. Mission -> 2. Aircraft)
  const tabBtns = overlay.querySelectorAll<HTMLButtonElement>('.dock-tab');
  const tabPanes = overlay.querySelectorAll<HTMLElement>('.tab-pane');
  const setTab = (step: HangarStep, notifyAircraft = false) => {
    saveHangarStep(step);
    tabBtns.forEach((b) => {
      const isTarget = b.dataset.tab === step;
      b.classList.toggle('active', isTarget);
      b.classList.toggle('completed', step === 'aircraft' && b.dataset.tab === 'mission');
      b.setAttribute('aria-selected', String(isTarget));
    });
    tabPanes.forEach((p) => p.classList.toggle('active', p.dataset.pane === step));
    if (notifyAircraft && step === 'aircraft') {
      extra?.onGoToAircraft?.();
    }
  };
  tabBtns.forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const target: HangarStep = b.dataset.tab === 'aircraft' ? 'aircraft' : 'mission';
      setTab(target, target === 'aircraft');
    });
  });
  setTab(loadHangarStep());

  overlay.querySelector<HTMLButtonElement>('.next-step-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    setTab('aircraft', true);
  });
  overlay.querySelector<HTMLButtonElement>('.step-back-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    setTab('mission');
  });

  // Compact active mode badge inside Step 2 header
  const stepModeBadge = overlay.querySelector<HTMLElement>('.step-mode-badge');
  if (stepModeBadge) {
    const modeShort = shortModeLabel(currentMode);
    if (currentMode.oppositionStyle === 'frontline-roster') {
      const sideShort = missionConfig.frontline.side === 'central' ? 'Central' : 'Allies';
      stepModeBadge.textContent = `${modeShort} · ${sideShort} · ${currentBattleSize.perSide}v${currentBattleSize.perSide}`;
    } else if (currentMode.oppositionStyle === 'patrol-scout') {
      stepModeBadge.textContent = `${modeShort} · ${missionConfig.balloon.balloonCount} Balloons`;
    } else if (currentMode.oppositionStyle === 'raid-escort') {
      stepModeBadge.textContent = `${modeShort} · ${missionConfig.raid.interceptorCount} Interceptors`;
    } else if (currentMode.oppositionStyle === 'intercept-defend') {
      stepModeBadge.textContent = `${modeShort} · ${missionConfig.intercept.bomberCount} Bombers`;
    } else {
      stepModeBadge.textContent = `${currentMap.name} · ${modeShort}`;
    }
    stepModeBadge.title = `${currentMap.name} · ${currentMode.name}`;
  }

  // 0b. Mission summary pill in the bottom launch dock
  const missionPill = overlay.querySelector<HTMLButtonElement>('.mission-pill');
  const updateMissionPill = () => {
    if (!missionPill) return;
    const startLabel = currentStart === 'runway' ? 'Runway' : 'Air start';
    const modeShort = shortModeLabel(currentMode);
    const parts: string[] = [currentMap.name, modeShort];

    if (currentMode.oppositionStyle === 'frontline-roster') {
      parts.push(missionConfig.frontline.side === 'central' ? 'Central' : 'Allies');
      parts.push(`${currentBattleSize.perSide}v${currentBattleSize.perSide}`);
    } else if (currentMode.oppositionStyle === 'patrol-scout') {
      parts.push(`${missionConfig.balloon.balloonCount} Balloons`);
    } else if (currentMode.oppositionStyle === 'raid-escort') {
      parts.push(`${missionConfig.raid.interceptorCount} Int.`);
    } else if (currentMode.oppositionStyle === 'intercept-defend') {
      parts.push(`${missionConfig.intercept.bomberCount} Bmb`);
    } else if (currentMode.oppositionStyle === 'single-squad') {
      parts.push(`${currentEnemyCount}v1`);
    }

    parts.push(startLabel);
    if (currentMode.configurableLives && currentLives === 'single') parts.push('Single life');

    const presetName = DIFFICULTY_PRESETS[difficulty.preset].name;
    parts.push(`${presetName}${hasCustomRealism(difficulty) ? '*' : ''}`);
    missionPill.textContent = parts.join(' · ');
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
        reloadWithoutParams('map');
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
        reloadWithoutParams('mode', 'start');
      });
      modeRoot.appendChild(b);
    }
  }

  // 2b. Dynamic Step 1 Mission Options card for all 6 game modes
  const optionsMount = overlay.querySelector<HTMLElement>('.mode-options-mount');
  if (optionsMount) {
    optionsMount.replaceChildren();
    optionsMount.addEventListener('click', (e) => e.stopPropagation());

    const card = document.createElement('div');
    card.className = 'mode-options-card';
    card.dataset.mode = currentMode.id;

    const cardHead = document.createElement('div');
    cardHead.className = 'section-head';
    const cardLabel = document.createElement('span');
    cardLabel.className = 'section-label';
    const cardTag = document.createElement('span');
    cardTag.className = 'mode-options-tag';
    cardHead.append(cardLabel, cardTag);
    card.appendChild(cardHead);

    const style = currentMode.oppositionStyle;

    if (style === 'none') {
      cardLabel.textContent = 'Free Flight';
      cardTag.textContent = 'Solo';
      const note = document.createElement('p');
      note.className = 'option-note';
      note.textContent = 'No enemies — explore the sector or practice take-offs and landings.';
      card.appendChild(note);
    } else if (style === 'single-squad') {
      cardLabel.textContent = 'Dogfight Opposition';
      cardTag.textContent = `${currentEnemyCount} ${currentEnemyCount === 1 ? 'Bandit' : 'Bandits'}`;
      const countGroup = makeOptionGroup('Enemy count');
      countGroup.appendChild(
        makePillRow<number>(
          [
            { value: 1, label: '1 enemy' },
            { value: 2, label: '2 enemies' },
            { value: 3, label: '3 enemies' },
          ],
          currentEnemyCount,
          (n) => {
            saveEnemyCount(n);
            reloadWithoutParams('enemies');
          },
          3,
        ),
      );
      card.appendChild(countGroup);

      const hint = document.createElement('p');
      hint.className = 'option-note';
      hint.textContent = enemySpec
        ? `Pick your rival fighter in Step 2. Current: ${enemySpec.shortName ?? enemySpec.name}.`
        : 'Pick your rival fighter in Step 2.';
      card.appendChild(hint);
    } else if (style === 'patrol-scout') {
      const bOpts = missionConfig.balloon;
      const aaMeta = findAaIntensity(bOpts.aaIntensity);
      cardLabel.textContent = 'Balloon Busting Setup';
      cardTag.textContent = `${bOpts.balloonCount} Balloons`;

      const balloonGroup = makeOptionGroup('Balloons');
      balloonGroup.appendChild(
        makePillRow<BalloonCountOption>(
          [
            { value: 2, label: '2' },
            { value: 3, label: '3' },
            { value: 4, label: '4' },
            { value: 5, label: '5' },
          ],
          bOpts.balloonCount,
          (balloonCount) => {
            saveBalloonOptions({ balloonCount });
            reloadWithoutParams('balloons');
          },
          4,
        ),
      );
      card.appendChild(balloonGroup);

      const escortGroup = makeOptionGroup('Patrol scouts');
      escortGroup.appendChild(
        makePillRow<BalloonEscortOption>(
          [
            { value: 0, label: '0' },
            { value: 1, label: '1' },
            { value: 2, label: '2' },
            { value: 3, label: '3' },
          ],
          bOpts.escortCount,
          (escortCount) => {
            saveBalloonOptions({ escortCount });
            reloadWithoutParams('escorts');
          },
          4,
        ),
      );
      card.appendChild(escortGroup);

      const aaGroup = makeOptionGroup('AA intensity');
      aaGroup.appendChild(
        makePillRow<AaIntensity>(
          AA_INTENSITY_META.map((a) => ({
            value: a.id,
            label: a.label,
            title: `${a.aaPerSite} AA gun${a.aaPerSite === 1 ? '' : 's'} per balloon site`,
          })),
          bOpts.aaIntensity,
          (aaIntensity) => {
            saveBalloonOptions({ aaIntensity });
            reloadWithoutParams('aa');
          },
          3,
        ),
      );
      const aaHint = document.createElement('p');
      aaHint.className = 'option-note';
      aaHint.textContent = `${aaMeta.aaPerSite} flak pit${aaMeta.aaPerSite === 1 ? '' : 's'} per balloon site · ${bOpts.escortCount === 0 ? 'Unescorted line.' : 'Pick patrol scout type in Step 2.'}`;
      aaGroup.appendChild(aaHint);
      card.appendChild(aaGroup);
    } else if (style === 'raid-escort') {
      const rOpts = missionConfig.raid;
      cardLabel.textContent = 'Raid / Escort Setup';
      cardTag.textContent = `${rOpts.interceptorCount} Interceptors`;

      const wingGroup = makeOptionGroup('Allied bomber wing');
      wingGroup.appendChild(
        makePillRow<string>(
          RAID_BOMBER_CHOICES.map((c) => ({ value: c.id, label: c.label })),
          rOpts.bomberId,
          (bomberId) => {
            saveRaidOptions({ bomberId });
            reloadWithoutParams('raidBomber');
          },
        ),
      );
      card.appendChild(wingGroup);

      const intGroup = makeOptionGroup('Enemy interceptors');
      intGroup.appendChild(
        makePillRow<RaidWaveCountOption>(
          [
            { value: 3, label: '3' },
            { value: 5, label: '5' },
            { value: 7, label: '7' },
          ],
          rOpts.interceptorCount,
          (interceptorCount) => {
            saveRaidOptions({ interceptorCount });
            reloadWithoutParams('interceptors');
          },
          3,
        ),
      );
      card.appendChild(intGroup);

      const hint = document.createElement('p');
      hint.className = 'option-note';
      hint.textContent = enemySpec
        ? `Pick the lead interceptor in Step 2. Current: ${enemySpec.shortName ?? enemySpec.name}.`
        : 'Pick the lead interceptor in Step 2.';
      card.appendChild(hint);
    } else if (style === 'intercept-defend') {
      const iOpts = missionConfig.intercept;
      cardLabel.textContent = 'Incoming Raid Setup';
      cardTag.textContent = `${iOpts.bomberCount} Bombers`;

      const bTypeGroup = makeOptionGroup('Incoming bomber type');
      bTypeGroup.appendChild(
        makePillRow<string>(
          INTERCEPT_BOMBER_CHOICES.map((c) => ({ value: c.id, label: c.label })),
          iOpts.bomberId,
          (bomberId) => {
            saveInterceptOptions({ bomberId });
            reloadWithoutParams('interceptBomber');
          },
          2,
        ),
      );
      card.appendChild(bTypeGroup);

      const bCountGroup = makeOptionGroup('Bomber count');
      bCountGroup.appendChild(
        makePillRow<InterceptBomberCountOption>(
          [
            { value: 2, label: '2' },
            { value: 4, label: '4' },
            { value: 6, label: '6' },
          ],
          iOpts.bomberCount,
          (bomberCount) => {
            saveInterceptOptions({ bomberCount });
            reloadWithoutParams('bombers');
          },
          3,
        ),
      );
      card.appendChild(bCountGroup);

      const escortGroup = makeOptionGroup('Escort fighters');
      escortGroup.appendChild(
        makePillRow<RaidWaveCountOption>(
          [
            { value: 3, label: '3' },
            { value: 5, label: '5' },
            { value: 7, label: '7' },
          ],
          iOpts.escortCount,
          (escortCount) => {
            saveInterceptOptions({ escortCount });
            reloadWithoutParams('escorts');
          },
          3,
        ),
      );
      card.appendChild(escortGroup);

      const hint = document.createElement('p');
      hint.className = 'option-note';
      hint.textContent = enemySpec
        ? `Pick the lead escort fighter in Step 2. Current: ${enemySpec.shortName ?? enemySpec.name}.`
        : 'Pick the lead escort fighter in Step 2.';
      card.appendChild(hint);
    } else if (style === 'frontline-roster') {
      const fOpts = missionConfig.frontline;
      const compDef = findFrontlineComposition(fOpts.enemyComposition);
      const eraDef = findFrontlineEra(fOpts.era);
      const roleCounts = frontlineRoleCounts(currentBattleSize, fOpts.enemyComposition);
      const leadSpec = fOpts.flightLeadId ? findAircraft(fOpts.flightLeadId) : undefined;
      const enemySideName = fOpts.side === 'central' ? 'Entente / Allies' : 'Central Powers';

      cardLabel.textContent = 'Frontline Battle Setup';
      cardTag.textContent = `${currentBattleSize.perSide}v${currentBattleSize.perSide}`;

      // Your Side
      const sideGroup = makeOptionGroup('Your Side');
      sideGroup.appendChild(
        makePillRow<'allies' | 'central'>(
          [
            { value: 'allies', label: 'Allies' },
            { value: 'central', label: 'Central Powers' },
          ],
          fOpts.side,
          (side) => {
            saveFrontlineOptions({ side });
            reloadWithoutParams('side');
          },
          2,
        ),
      );
      card.appendChild(sideGroup);

      // Battle Size
      const sizeGroup = makeOptionGroup('Battle Size');
      sizeGroup.appendChild(
        makePillRow(
          BATTLE_SIZES.map((s) => ({ value: s.id, label: s.label })),
          currentBattleSize.id,
          (size) => {
            saveBattleSize(size);
            reloadWithoutParams('size');
          },
          3,
        ),
      );
      card.appendChild(sizeGroup);

      // Era / Roster
      const eraGroup = makeOptionGroup('Era / Roster');
      eraGroup.appendChild(
        makePillRow(
          FRONTLINE_ERAS.map((e) => ({ value: e.id, label: e.label, title: e.blurb })),
          fOpts.era,
          (era) => {
            saveFrontlineOptions({ era });
            reloadWithoutParams('era');
          },
          3,
        ),
      );
      const eraNote = document.createElement('p');
      eraNote.className = 'option-note';
      eraNote.textContent = eraDef.blurb;
      eraGroup.appendChild(eraNote);
      card.appendChild(eraGroup);

      // Enemy Air Composition
      const compGroup = makeOptionGroup('Enemy Air Composition');
      compGroup.appendChild(
        makePillRow(
          FRONTLINE_COMPOSITIONS.map((c) => ({ value: c.id, label: c.label, title: c.blurb })),
          fOpts.enemyComposition,
          (enemyComposition) => {
            saveFrontlineOptions({ enemyComposition });
            reloadWithoutParams('comp');
          },
          2,
        ),
      );
      const compNote = document.createElement('p');
      compNote.className = 'option-note';
      compNote.textContent = compDef.blurb;
      compGroup.appendChild(compNote);
      card.appendChild(compGroup);

      // Enemy Flight Lead row
      const leadGroup = makeOptionGroup('Enemy Flight Lead');
      const leadRow = document.createElement('div');
      leadRow.className = 'flight-lead-row';

      const leadInfo = document.createElement('div');
      leadInfo.className = 'flight-lead-info';
      leadInfo.textContent = leadSpec
        ? leadSpec.name
        : fOpts.flightLeadId
          ? fOpts.flightLeadId
          : 'Auto (Full Roster Mix)';
      leadRow.appendChild(leadInfo);

      const leadActions = document.createElement('div');
      leadActions.className = 'flight-lead-actions';

      if (fOpts.flightLeadId) {
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'lead-clear-btn';
        clearBtn.textContent = 'Clear';
        clearBtn.title = 'Reset Enemy Flight Lead to Auto (Full Roster Mix)';
        clearBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          saveFrontlineOptions({ flightLeadId: null });
          reloadWithoutParams('lead');
        });
        leadActions.appendChild(clearBtn);
      }

      const chooseBtn = document.createElement('button');
      chooseBtn.type = 'button';
      chooseBtn.className = 'lead-choose-btn';
      chooseBtn.textContent = 'Choose Lead →';
      chooseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setTab('aircraft', true);
        overlay.querySelector<HTMLButtonElement>('.role-btn[data-role="enemy"]')?.click();
      });
      leadActions.appendChild(chooseBtn);
      leadRow.appendChild(leadActions);
      leadGroup.appendChild(leadRow);
      card.appendChild(leadGroup);

      // Live Opposition Summary Card
      const summary = document.createElement('div');
      summary.className = 'opposition-summary';

      const sumHead = document.createElement('div');
      sumHead.className = 'opposition-summary-head';
      const sumTitle = document.createElement('span');
      sumTitle.className = 'opposition-summary-title';
      sumTitle.textContent = `Opposing: ${enemySideName}`;
      const sumTickets = document.createElement('span');
      sumTickets.className = 'opposition-tickets';
      sumTickets.textContent = `${currentBattleSize.tickets.toLocaleString()} tickets`;
      sumHead.append(sumTitle, sumTickets);

      const grid = document.createElement('div');
      grid.className = 'opposition-grid';

      const chipRow = (label: string, items: string[]) => {
        const cell = document.createElement('div');
        cell.className = 'opposition-item';
        const keyEl = document.createElement('span');
        keyEl.className = 'opposition-k';
        keyEl.textContent = label;
        const chips = document.createElement('div');
        chips.className = 'opposition-chips';
        for (const text of items) {
          const chip = document.createElement('span');
          chip.className = 'opposition-chip';
          chip.textContent = text;
          chips.appendChild(chip);
        }
        cell.append(keyEl, chips);
        return cell;
      };

      const groundChips =
        currentMap.terrain === 'western-front'
          ? ['3 Bases', '4 Balloons', '6 Artillery', '4 Depots', '6 Lanes']
          : ['3 Bases', '2 Balloons', '3 Artillery', '2 Depots', 'Columns'];

      grid.append(
        chipRow('Air Force', [
          `${roleCounts.fighters} Scouts`,
          `${roleCounts.attackers} Attackers`,
          `${roleCounts.bombers} Bombers`,
        ]),
        chipRow('Ground Assets', groundChips),
      );

      const metaGrid = document.createElement('div');
      metaGrid.className = 'opposition-grid-meta';
      for (const [k, v] of [
        ['Era Pool', eraDef.label],
        ['Flight Lead', leadSpec ? `${leadSpec.shortName ?? leadSpec.name}` : 'Auto Mix'],
      ] as const) {
        const cell = document.createElement('div');
        cell.className = 'opposition-item';
        const keyEl = document.createElement('span');
        keyEl.className = 'opposition-k';
        keyEl.textContent = k;
        const valEl = document.createElement('span');
        valEl.className = 'opposition-v';
        valEl.textContent = v;
        cell.append(keyEl, valEl);
        metaGrid.appendChild(cell);
      }

      summary.append(sumHead, grid, metaGrid);
      card.appendChild(summary);
    }

    optionsMount.appendChild(card);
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
        reloadWithoutParams('start');
      });
      startWrap.appendChild(b);
    }
  }

  // 3b. Sortie Lives toggle (Respawn / Single Life) for Raid/Escort, Intercept/Defend, Frontline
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
        reloadWithoutParams('lives');
      });
      livesWrap.appendChild(b);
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

  // 4. Keep Step 2 enemy count selector wired for single-squad Dogfight so existing class toggle never breaks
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
          reloadWithoutParams('enemies');
        });
        countWrap.appendChild(b);
      }
    }
  }

  // Show the take-off hint only when starting on a runway.
  overlay.querySelector<HTMLElement>('.takeoff')?.classList.toggle('hidden', currentStart !== 'runway');
}
