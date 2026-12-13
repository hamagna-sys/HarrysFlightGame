import './style.css';
import { Game } from './core/Game';
import { bindMapPicker } from './ui/mapPicker';
import { chooseMap } from './world/maps';

const params = new URLSearchParams(window.location.search);

const map = chooseMap(params);
bindMapPicker(document.getElementById('overlay')!, map);

const game = new Game(
  document.getElementById('app')!,
  document.getElementById('hud')!,
  document.getElementById('overlay')!,
  { autoplay: params.has('autoplay'), map },
);
game.start();

// Test hook for headless checks only.
if (params.has('autoplay')) (window as unknown as { __game: Game }).__game = game;
