import { BINDINGS, type Action } from './bindings';

/** Larger single mouse moves (px) are treated as browser glitches. */
const MAX_MOUSE_JUMP = 250;

const GAME_KEYS = new Set<string>(Object.values(BINDINGS).flat());

/** Keyboard + pointer-locked mouse input, polled once per frame. */
export class Input {
  private readonly down = new Set<string>();
  private readonly pressed = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  rightMouse = false;
  /** Left button held (fire). */
  leftMouse = false;
  locked = false;

  constructor(private readonly target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
      // Ctrl is the throttle, so swallow Ctrl shortcuts (Ctrl+S, Ctrl+D...) the browser lets us.
      if (this.locked && (GAME_KEYS.has(e.code) || e.ctrlKey)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => {
      this.down.clear();
      this.rightMouse = false;
      this.leftMouse = false;
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      // Some browsers occasionally report a huge bogus jump while the pointer is locked: ignore it.
      if (Math.abs(e.movementX) > MAX_MOUSE_JUMP || Math.abs(e.movementY) > MAX_MOUSE_JUMP) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    });
    target.addEventListener('mousedown', (e) => {
      if (!this.locked) {
        this.requestLock();
        return;
      }
      if (e.button === 2) this.rightMouse = true;
      if (e.button === 0) this.leftMouse = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) this.rightMouse = false;
      if (e.button === 0) this.leftMouse = false;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());
    target.addEventListener(
      'wheel',
      (e) => {
        if (!this.locked) return;
        e.preventDefault();
        this.wheel += e.deltaY;
      },
      { passive: false },
    );

    // Ctrl+W (throttle down + pitch) closes the tab and can't be blocked: ask first while flying.
    window.addEventListener('beforeunload', (e) => {
      if (!this.locked) return;
      e.preventDefault();
      e.returnValue = '';
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.target;
      if (!this.locked) this.rightMouse = this.leftMouse = false;
    });
  }

  requestLock(): void {
    const result = this.target.requestPointerLock() as unknown;
    if (result instanceof Promise) result.catch(() => undefined);
  }

  isDown(action: Action): boolean {
    return BINDINGS[action].some((code) => this.down.has(code));
  }

  wasPressed(action: Action): boolean {
    return BINDINGS[action].some((code) => this.pressed.has(code));
  }

  /** -1, 0 or 1 from a pair of actions. */
  axis(negative: Action, positive: Action): number {
    return (this.isDown(positive) ? 1 : 0) - (this.isDown(negative) ? 1 : 0);
  }

  /** Call at the end of every frame. */
  endFrame(): void {
    this.pressed.clear();
    this.mouseDX = this.mouseDY = this.wheel = 0;
  }
}
