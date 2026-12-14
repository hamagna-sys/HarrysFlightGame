import { type MapDef, MAPS, saveMap } from '../world/maps';
import {
  formatTime,
  type GameModeDef,
  loadBestTime,
  MODES,
  saveEnemyCount,
  saveMode,
  saveStart,
  type StartMode,
} from '../world/modes';

function reloadWithoutParam(param: string): void {
  const url = new URL(window.location.href);
  url.searchParams.delete(param);
  window.location.href = url.toString();
}

/**
 * Map, Game Mode, Start Position (Air / Runway), and Enemy Count buttons on the start screen.
 * Picking a different option saves the choice and reloads so the world rebuilds cleanly.
 */
export function bindMapPicker(
  overlay: HTMLElement,
  currentMap: MapDef,
  currentMode: GameModeDef,
  currentStart: StartMode,
  currentEnemyCount: number,
): void {
  // 1. Maps
  const mapRoot = overlay.querySelector<HTMLElement>('.maps');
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
      const best = currentMode.balloons > 0 ? loadBestTime(currentMap.id, currentMode.id) : null;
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
        // Reset start position to the newly picked mode's natural default.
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
  const startWrap = overlay.querySelector<HTMLElement>('.start-toggle');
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

  // 4. Enemy count selector (1 / 2 / 3) for Quick Dogfight
  const countWrap = overlay.querySelector<HTMLElement>('.enemy-count');
  if (countWrap) {
    countWrap.addEventListener('click', (e) => e.stopPropagation());
    countWrap.classList.toggle('hidden', !currentMode.configurableEnemies);
    if (currentMode.configurableEnemies) {
      for (const n of [1, 2, 3]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = `${n}v1`.replace('1v1', '1').replace('2v1', '2').replace('3v1', '3');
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
