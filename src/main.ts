import './style.css';
import { Game } from './core/Game';
import { choosePlane } from './aircraft/specs';
import { bindMapPicker } from './ui/mapPicker';
import { bindPlanePicker } from './ui/planePicker';
import { chooseMap } from './world/maps';
import { chooseEnemyCount, chooseMode, chooseStart } from './world/modes';

async function main() {
  const params = new URLSearchParams(window.location.search);

  // Planes made in the Model Lab (lab.html). Only load the code compiler if there are any.
  let hasLabPlanes = false;
  try {
    hasLabPlanes = (localStorage.getItem('hfg.custom') ?? '[]') !== '[]';
  } catch {
    // Storage unavailable.
  }
  if (hasLabPlanes) {
    const { registerCustomPlanes } = await import('./lab/customPlanes');
    for (const problem of registerCustomPlanes()) console.warn(`Model Lab plane skipped: ${problem}`);
  }

  const map = chooseMap(params);
  const mode = chooseMode(params, map);
  const startMode = chooseStart(params, mode, map);
  const enemyCount = chooseEnemyCount(params, mode);
  const aircraft = choosePlane('player', params);
  const enemy = choosePlane('enemy', params);
  bindMapPicker(document.getElementById('overlay')!, map, mode, startMode, enemyCount);
  bindPlanePicker(document.getElementById('overlay')!, aircraft, enemy, mode.hasEnemies);

  const game = new Game(
    document.getElementById('app')!,
    document.getElementById('hud')!,
    document.getElementById('overlay')!,
    { autoplay: params.has('autoplay'), map, mode, startMode, enemyCount, aircraft, enemy },
  );
  game.start();

  // Test hook for headless checks only.
  if (params.has('autoplay')) (window as unknown as { __game: Game }).__game = game;
}

void main();
