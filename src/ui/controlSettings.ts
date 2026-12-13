/** Mouse settings from the pause screen, saved between visits. */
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
 * Wire the pause-screen slider and checkbox. Clicks inside the settings panel
 * must not reach the overlay, which would grab the mouse and start flying.
 */
export function bindControlSettings(root: HTMLElement, onChange: (s: ControlSettings) => void): ControlSettings {
  const settings = loadControlSettings();
  const slider = root.querySelector<HTMLInputElement>('#sensitivity');
  const value = root.querySelector<HTMLElement>('#sensitivity-value');
  const invert = root.querySelector<HTMLInputElement>('#invert-y');
  root.addEventListener('click', (e) => e.stopPropagation());
  const show = () => {
    if (value) value.textContent = `${settings.sensitivity.toFixed(2)}×`;
  };
  if (slider) {
    slider.min = String(SENSITIVITY_MIN);
    slider.max = String(SENSITIVITY_MAX);
    slider.value = String(settings.sensitivity);
    slider.addEventListener('input', () => {
      settings.sensitivity = Number(slider.value);
      show();
      saveControlSettings(settings);
      onChange(settings);
    });
  }
  if (invert) {
    invert.checked = settings.invertY;
    invert.addEventListener('change', () => {
      settings.invertY = invert.checked;
      saveControlSettings(settings);
      onChange(settings);
    });
  }
  show();
  onChange(settings);
  return settings;
}
