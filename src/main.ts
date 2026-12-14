import './style.css';
import { Game } from './core/Game';
import { choosePlane } from './aircraft/specs';
import { bindMapPicker } from './ui/mapPicker';
import { bindPlanePicker } from './ui/planePicker';
import { chooseMap } from './world/maps';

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
  const aircraft = choosePlane('player', params);
  const enemy = choosePlane('enemy', params);
  bindMapPicker(document.getElementById('overlay')!, map);
  bindPlanePicker(document.getElementById('overlay')!, aircraft, enemy, map.enemies > 0);

  const game = new Game(
    document.getElementById('app')!,
    document.getElementById('hud')!,
    document.getElementById('overlay')!,
    { autoplay: params.has('autoplay'), map, aircraft, enemy },
  );
  game.start();

  // Test hook for headless checks only.
  if (params.has('autoplay')) (window as unknown as { __game: Game }).__game = game;
}

void main();
