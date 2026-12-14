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
  renderStats(overlay.querySelector<HTMLElement>('.plane-stats'), player);
  row(overlay.querySelector<HTMLElement>('.planes'), 'player', player);
  const enemyRow = overlay.querySelector<HTMLElement>('.enemy-row');
  enemyRow?.classList.toggle('hidden', !hasEnemies);
  row(overlay.querySelector<HTMLElement>('.enemies'), 'enemy', enemy);
}

function renderStats(root: HTMLElement | null, spec: AircraftSpec): void {
  if (!root) return;
  const hp = Math.round(spec.enginePower / 745.7);
  const engineKind = (spec.propeller?.gyroscopic ?? 0) >= 0.12 ? 'Rotary' : 'Inline';
  const denom = 1.225 * spec.wingArea * spec.clAlpha * spec.stallAlpha;
  const stallKmh = denom > 0 ? Math.round(Math.sqrt((2 * spec.mass * 9.81) / denom) * 3.6) : NaN;
  const chips: [string, string][] = [];
  if (Number.isFinite(hp) && hp > 0) chips.push(['Engine', `${hp} hp ${engineKind}`]);
  if (Number.isFinite(spec.mass) && spec.mass > 0) chips.push(['Weight', `${Math.round(spec.mass)} kg`]);
  if (Number.isFinite(stallKmh) && stallKmh > 0) chips.push(['Stall', `${stallKmh} km/h`]);
  if (spec.overspeed && Number.isFinite(spec.overspeed.vne)) {
    chips.push(['Dive limit', `${Math.round(spec.overspeed.vne * 3.6)} km/h`]);
  }
  root.replaceChildren(
    ...chips.map(([label, value]) => {
      const el = document.createElement('span');
      el.className = 'stat-chip';
      const k = document.createElement('span');
      k.className = 'stat-k';
      k.textContent = label;
      const v = document.createElement('span');
      v.className = 'stat-v';
      v.textContent = value;
      el.append(k, v);
      return el;
    }),
  );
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
