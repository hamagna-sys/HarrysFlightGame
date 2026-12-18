/** Mouse settings from the Hangar Settings popover and Pause screen, saved between visits. */
export interface ControlSettings {
  /** Multiplier on the base mouse sensitivity (1 = default). */
  sensitivity: number;
  invertY: boolean;
}

export const SENSITIVITY_MIN = 0.25;
export const SENSITIVITY_MAX = 3;
const DEFAULTS: ControlSettings = { sensitivity: 1, invertY: false };
const STORAGE_KEY = 'hfg.controls';

export function loadControlSettings(): ControlSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<ControlSettings>;
    const s = Number(raw.sensitivity);
    return {
      sensitivity: Number.isFinite(s) ? Math.min(SENSITIVITY_MAX, Math.max(SENSITIVITY_MIN, s)) : DEFAULTS.sensitivity,
      invertY: raw.invertY === true,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveControlSettings(s: ControlSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // Storage unavailable: the choice just won't persist.
  }
}

/**
 * Wire all sensitivity sliders and invert-Y checkboxes inside `root`
 * (keeping the Hangar Settings popover and Pause menu synchronized).
 */
export function bindControlSettings(root: HTMLElement, onChange: (s: ControlSettings) => void): ControlSettings {
  const settings = loadControlSettings();
  const sliders = new Set<HTMLInputElement>(root.querySelectorAll<HTMLInputElement>('[data-setting="sensitivity"]'));
  const legacySlider = root.querySelector<HTMLInputElement>('#sensitivity');
  if (legacySlider) sliders.add(legacySlider);

  const values = new Set<HTMLElement>(root.querySelectorAll<HTMLElement>('[data-setting="sensitivity-value"]'));
  const legacyValue = root.querySelector<HTMLElement>('#sensitivity-value');
  if (legacyValue) values.add(legacyValue);

  const inverts = new Set<HTMLInputElement>(root.querySelectorAll<HTMLInputElement>('[data-setting="invert-y"]'));
  const legacyInvert = root.querySelector<HTMLInputElement>('#invert-y');
  if (legacyInvert) inverts.add(legacyInvert);

  const sync = () => {
    const formatted = `${settings.sensitivity.toFixed(2)}×`;
    for (const v of values) v.textContent = formatted;
    for (const s of sliders) s.value = String(settings.sensitivity);
    for (const c of inverts) c.checked = settings.invertY;
  };

  for (const s of sliders) {
    s.min = String(SENSITIVITY_MIN);
    s.max = String(SENSITIVITY_MAX);
    s.addEventListener('click', (e) => e.stopPropagation());
    s.addEventListener('input', () => {
      settings.sensitivity = Number(s.value);
      sync();
      saveControlSettings(settings);
      onChange(settings);
    });
  }
  for (const c of inverts) {
    c.addEventListener('click', (e) => e.stopPropagation());
    c.addEventListener('change', () => {
      settings.invertY = c.checked;
      sync();
      saveControlSettings(settings);
      onChange(settings);
    });
  }

  sync();
  onChange(settings);
  return settings;
}
