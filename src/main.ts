import './style.css';
import { Game } from './core/Game';
import { loadLoadout, resolveLoadout } from './aircraft/loadouts';
import { choosePlane } from './aircraft/specs';
import { bindMapPicker } from './ui/mapPicker';
import { bindPlanePicker } from './ui/planePicker';
import { chooseDifficulty } from './world/difficulty';
import { chooseMap } from './world/maps';
import { chooseBattleSize, chooseEnemyCount, chooseLives, chooseMissionConfig, chooseMode, chooseStart } from './world/modes';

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
  const livesMode = chooseLives(params, mode);
  const battleSize = chooseBattleSize(params);
  const difficulty = chooseDifficulty(params);
  const missionConfig = chooseMissionConfig(params);
  const enemyCount = chooseEnemyCount(params, mode);
  const aircraft = choosePlane('player', params);
  const playerLoadout = loadLoadout(aircraft);
  const playerSpec = resolveLoadout(aircraft, playerLoadout);
  const enemy = choosePlane('enemy', params);
  const overlay = document.getElementById('overlay')!;

  const game = new Game(
    document.getElementById('app')!,
    document.getElementById('hud')!,
    overlay,
    {
      autoplay: params.has('autoplay'),
      map,
      mode,
      startMode,
      livesMode,
      battleSize,
      difficulty,
      missionConfig,
      enemyCount,
      aircraft: playerSpec,
      enemy,
    },
  );
  bindMapPicker(
    overlay,
    map,
    mode,
    startMode,
    enemyCount,
    livesMode,
    difficulty,
    (next) => game.setDifficulty(next),
    battleSize,
    { missionConfig, enemySpec: enemy },
  );
  bindPlanePicker(
    overlay,
    aircraft,
    enemy,
    mode.hasEnemies,
    (role) => game.setShowcaseRole(role),
    (baseSpec, sel) => game.setPlayerLoadout(baseSpec, sel),
    { mode, map, battleSize, missionConfig, enemyCount },
  );
  game.start();

  // Test hook for headless checks only.
  if (params.has('autoplay')) (window as unknown as { __game: Game }).__game = game;
}

void main();
