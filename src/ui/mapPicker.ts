import { type MapDef, MAPS, saveMap } from '../world/maps';

/**
 * Map buttons on the start screen. Picking a different map saves the choice and
 * reloads, which rebuilds the world from scratch.
 */
export function bindMapPicker(overlay: HTMLElement, current: MapDef): void {
  const root = overlay.querySelector<HTMLElement>('.maps');
  if (!root) return;
  root.addEventListener('click', (e) => e.stopPropagation()); // don't start flying
  const blurb = overlay.querySelector<HTMLElement>('.map-blurb');
  if (blurb) blurb.textContent = current.blurb;
  // The take-off how-to only matters when you start on the ground.
  overlay.querySelector<HTMLElement>('.takeoff')?.classList.toggle('hidden', current.spawn.kind !== 'runway');
  for (const map of MAPS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = map.name;
    b.classList.toggle('selected', map.id === current.id);
    b.addEventListener('click', () => {
      if (map.id === current.id) return;
      saveMap(map.id);
      const url = new URL(window.location.href);
      url.searchParams.delete('map');
      window.location.href = url.toString();
    });
    root.appendChild(b);
  }
}
