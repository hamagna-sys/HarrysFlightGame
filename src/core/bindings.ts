/**
 * Keyboard bindings (KeyboardEvent.code values). Change them here.
 * Throttle uses W/S rather than Ctrl, because browsers reserve Ctrl+W.
 */
export const BINDINGS = {
  throttleUp: ['KeyW'],
  throttleDown: ['KeyS'],
  /** Manual overrides: these replace the instructor on that axis while held. */
  rollLeft: ['KeyA', 'ArrowLeft'],
  rollRight: ['KeyD', 'ArrowRight'],
  yawLeft: ['KeyQ'],
  yawRight: ['KeyE'],
  pitchUp: ['ArrowDown'],
  pitchDown: ['ArrowUp'],
  freeLook: ['KeyC'],
  toggleView: ['KeyV'],
  respawn: ['Enter', 'KeyR'],
  toggleHelp: ['KeyH'],
  minimapZoom: ['KeyM'],
  toggleUnits: ['KeyU'],
  airbrake: ['KeyB'],
} as const satisfies Record<string, readonly string[]>;

export type Action = keyof typeof BINDINGS;
