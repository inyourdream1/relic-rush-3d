import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DPAD_HOLD_DELAY_MS,
  DPAD_HOLD_REPEAT_MS,
  DPAD_TAP_COOLDOWN_MS,
  DpadController,
  DpadTimers,
} from './dpadController';
import { Direction } from './types';

function createFakeClock() {
  let now = 0;
  let nextId = 1;
  const timeouts = new Map<number, { fireAt: number; cb: () => void }>();
  const intervals = new Map<number, { nextAt: number; stepMs: number; cb: () => void }>();

  const timers: DpadTimers = {
    now: () => now,
    setTimeout: (cb, ms) => {
      const id = nextId++;
      timeouts.set(id, { fireAt: now + ms, cb });
      return id;
    },
    clearTimeout: (id) => {
      timeouts.delete(id);
    },
    setInterval: (cb, ms) => {
      const id = nextId++;
      intervals.set(id, { nextAt: now + ms, stepMs: ms, cb });
      return id;
    },
    clearInterval: (id) => {
      intervals.delete(id);
    },
  };

  function advanceBy(ms: number) {
    const target = now + ms;
    while (true) {
      let soonest = target + 1;
      let kind: 'timeout' | 'interval' | null = null;
      let chosenId = -1;

      for (const [id, entry] of timeouts) {
        if (entry.fireAt <= target && entry.fireAt < soonest) {
          soonest = entry.fireAt;
          kind = 'timeout';
          chosenId = id;
        }
      }
      for (const [id, entry] of intervals) {
        if (entry.nextAt <= target && entry.nextAt < soonest) {
          soonest = entry.nextAt;
          kind = 'interval';
          chosenId = id;
        }
      }

      if (kind === null) {
        now = target;
        return;
      }

      now = soonest;
      if (kind === 'timeout') {
        const entry = timeouts.get(chosenId);
        timeouts.delete(chosenId);
        entry?.cb();
      } else {
        const entry = intervals.get(chosenId);
        if (entry) {
          entry.nextAt += entry.stepMs;
          entry.cb();
        }
      }
    }
  }

  return { timers, advanceBy };
}

test('D-Pad single tap fires exactly 1 step immediately and never repeats after release', () => {
  const { timers, advanceBy } = createFakeClock();
  const steps: Direction[] = [];
  const dpad = new DpadController((dir) => steps.push(dir), timers);

  dpad.startPress('right', 1);
  assert.deepEqual(steps, ['right']);

  // Normal human mobile tap (~180ms hold before finger lifts — under 260ms hold delay)
  advanceBy(180);
  dpad.endPress(1);

  // Even long after release, no second step fires
  advanceBy(1000);
  assert.deepEqual(steps, ['right']);
});

test('D-Pad cooldown blocks accidental bounce taps within 140ms, then allows deliberate next tap', () => {
  const { timers, advanceBy } = createFakeClock();
  const steps: Direction[] = [];
  const dpad = new DpadController((dir) => steps.push(dir), timers);

  assert.equal(dpad.startPress('down', 1), true);
  dpad.endPress(1);
  assert.equal(steps.length, 1);

  // Accidental synthetic double-fire 40ms later is blocked
  advanceBy(40);
  assert.equal(dpad.startPress('down', 2), false);
  dpad.endPress(2);
  assert.equal(steps.length, 1);

  // Deliberate second tap after cooldown expires succeeds cleanly
  advanceBy(DPAD_TAP_COOLDOWN_MS);
  assert.equal(dpad.startPress('down', 3), true);
  dpad.endPress(3);
  assert.deepEqual(steps, ['down', 'down']);
});

test('D-Pad hold waits 260ms before repeating every 160ms and stops immediately on pointerup', () => {
  const { timers, advanceBy } = createFakeClock();
  const steps: Direction[] = [];
  const dpad = new DpadController((dir) => steps.push(dir), timers);

  dpad.startPress('right', 1);
  assert.equal(steps.length, 1);

  // Just before 260ms hold delay: still 1 step
  advanceBy(DPAD_HOLD_DELAY_MS - 1);
  assert.equal(steps.length, 1);

  // At 260ms: 2nd step fires
  advanceBy(1);
  assert.equal(steps.length, 2);

  // At 260 + 160 = 420ms: 3rd step fires
  advanceBy(DPAD_HOLD_REPEAT_MS);
  assert.equal(steps.length, 3);

  // At 260 + 320 = 580ms: 4th step fires
  advanceBy(DPAD_HOLD_REPEAT_MS);
  assert.equal(steps.length, 4);

  // Release immediately stops further repeats
  dpad.endPress(1);
  advanceBy(1000);
  assert.equal(steps.length, 4);
});
