import { Direction } from './types';

export const DPAD_HOLD_DELAY_MS = 260;
export const DPAD_HOLD_REPEAT_MS = 160;
export const DPAD_TAP_COOLDOWN_MS = 140;

export interface DpadTimers {
  now: () => number;
  setTimeout: (cb: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
  setInterval: (cb: () => void, ms: number) => number;
  clearInterval: (id: number) => void;
}

const defaultTimers: DpadTimers = {
  now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
  setTimeout: (cb, ms) => window.setTimeout(cb, ms),
  clearTimeout: (id) => window.clearTimeout(id),
  setInterval: (cb, ms) => window.setInterval(cb, ms),
  clearInterval: (id) => window.clearInterval(id),
};

/**
 * Unified single-pointer D-Pad input controller:
 * - Fires exactly ONE step immediately on pointerdown.
 * - Enforces a tap cooldown (140ms) so rapid bounce / synthetic events never trigger a second step.
 * - Begins continuous hold-to-walk repeating only after a 260ms hold delay, then repeats every 160ms.
 * - Stops immediately on pointerup / pointercancel / pointerleave / cancel.
 */
export class DpadController {
  private onStep: (dir: Direction) => void;
  private timers: DpadTimers;
  private activePointerId: number | null = null;
  private activeDir: Direction | null = null;
  private holdDelayId: number | null = null;
  private holdRepeatId: number | null = null;
  private lastStepTime = -Infinity;

  constructor(onStep: (dir: Direction) => void, timers: DpadTimers = defaultTimers) {
    this.onStep = onStep;
    this.timers = timers;
  }

  public setOnStep(onStep: (dir: Direction) => void): void {
    this.onStep = onStep;
  }

  public startPress(dir: Direction, pointerId: number): boolean {
    const now = this.timers.now();

    // Ignore secondary multi-touch pointers while an active press is already tracked
    if (this.activePointerId !== null && this.activePointerId !== pointerId) {
      return false;
    }

    // Input-lock cooldown prevents quick taps or stray double-events from firing a second step
    if (now - this.lastStepTime < DPAD_TAP_COOLDOWN_MS) {
      return false;
    }

    this.clearTimers();
    this.activePointerId = pointerId;
    this.activeDir = dir;
    this.lastStepTime = now;

    // Trigger exactly ONE step immediately on pointerdown
    this.onStep(dir);

    // Begin hold-to-walk repeating only after the initial hold delay
    this.holdDelayId = this.timers.setTimeout(() => {
      this.holdDelayId = null;
      if (this.activePointerId !== pointerId || this.activeDir !== dir) return;

      this.lastStepTime = this.timers.now();
      this.onStep(dir);

      this.holdRepeatId = this.timers.setInterval(() => {
        if (this.activePointerId !== pointerId || this.activeDir !== dir) {
          this.clearTimers();
          return;
        }
        this.lastStepTime = this.timers.now();
        this.onStep(dir);
      }, DPAD_HOLD_REPEAT_MS);
    }, DPAD_HOLD_DELAY_MS);

    return true;
  }

  public endPress(pointerId?: number): void {
    if (pointerId !== undefined && this.activePointerId !== null && this.activePointerId !== pointerId) {
      return;
    }
    this.cancel();
  }

  public cancel(): void {
    this.clearTimers();
    this.activePointerId = null;
    this.activeDir = null;
  }

  private clearTimers(): void {
    if (this.holdDelayId !== null) {
      this.timers.clearTimeout(this.holdDelayId);
      this.holdDelayId = null;
    }
    if (this.holdRepeatId !== null) {
      this.timers.clearInterval(this.holdRepeatId);
      this.holdRepeatId = null;
    }
  }
}
