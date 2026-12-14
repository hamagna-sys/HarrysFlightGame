import { allAircraft, isCustomAircraft, type PlaneRole, planeParam, savePlane } from '../aircraft/specs';
import type { AircraftSpec } from '../aircraft/types';

/**
 * Plane buttons on the start screen: one row for the plane you fly, one for the enemy
 * (hidden on maps without enemies). Picking saves the choice and reloads.
 */
export function bindPlanePicker(overlay: HTMLElement, player: AircraftSpec, enemy: AircraftSpec, hasEnemies: boolean): void {
  const subtitle = overlay.querySelector<HTMLElement>('.subtitle');
  if (subtitle) subtitle.textContent = `Flying the ${player.name}`;
  const blurb = overlay.querySelector<HTMLElement>('.plane-blurb');
  if (blurb) blurb.textContent = player.description;
  row(overlay.querySelector<HTMLElement>('.planes'), 'player', player);
  const enemyRow = overlay.querySelector<HTMLElement>('.enemy-row');
  enemyRow?.classList.toggle('hidden', !hasEnemies);
  row(overlay.querySelector<HTMLElement>('.enemies'), 'enemy', enemy);
}

function row(root: HTMLElement | null, role: PlaneRole, current: AircraftSpec): void {
  if (!root) return;
  root.addEventListener('click', (e) => e.stopPropagation()); // don't start flying
  for (const spec of allAircraft()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = spec.shortName ?? spec.name;
    b.title = spec.description;
    if (isCustomAircraft(spec)) b.classList.add('custom'); // made in the Model Lab
    b.classList.toggle('selected', spec.id === current.id);
    b.addEventListener('click', () => {
      if (spec.id === current.id) return;
      savePlane(role, spec.id);
      const url = new URL(window.location.href);
      url.searchParams.delete(planeParam(role));
      window.location.href = url.toString();
    });
    root.appendChild(b);
  }
}
