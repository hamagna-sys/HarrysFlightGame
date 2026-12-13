import './style.css';
import { Game } from './core/Game';

const params = new URLSearchParams(window.location.search);

const game = new Game(
  document.getElementById('app')!,
  document.getElementById('hud')!,
  document.getElementById('overlay')!,
  { autoplay: params.has('autoplay') },
);
game.start();

// Test hook for headless checks only.
if (params.has('autoplay')) (window as unknown as { __game: Game }).__game = game;
