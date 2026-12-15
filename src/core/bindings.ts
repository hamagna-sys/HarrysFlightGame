/**
 * Keyboard bindings (KeyboardEvent.code values). Change them here.
 * War Thunder layout: Shift / Ctrl throttle, W / S pitch. Browsers won't let a page block
 * Ctrl+W (close tab), so the game asks before leaving while you fly (see Input).
 */
export const BINDINGS = {
  throttleUp: ['ShiftLeft', 'ShiftRight'],
  throttleDown: ['ControlLeft', 'ControlRight'],
  /** Manual overrides: these replace the instructor on that axis while held. */
  rollLeft: ['KeyA', 'ArrowLeft'],
  rollRight: ['KeyD', 'ArrowRight'],
  yawLeft: ['KeyQ'],
  yawRight: ['KeyE'],
  pitchUp: ['KeyS', 'ArrowDown'],
  pitchDown: ['KeyW', 'ArrowUp'],
  freeLook: ['KeyC'],
  toggleView: ['KeyV'],
  respawn: ['Enter', 'KeyR'],
  toggleHelp: ['KeyH'],
  minimapZoom: ['KeyM'],
  toggleMap: ['KeyN', 'Tab'],
  toggleUnits: ['KeyU'],
  airbrake: ['KeyB'],
  /** Drop a bomb (for bombers / ground-attack aircraft). */
  dropBomb: ['KeyG', 'KeyX'],
  /** Cycle defensive gunner seats (returns to pilot after the last gunner). */
  toggleGunner: ['KeyF'],
  /** Guns (the left mouse button fires too). */
  fire: ['Space'],
} as const satisfies Record<string, readonly string[]>;

export type Action = keyof typeof BINDINGS;
