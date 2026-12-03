import React, { useEffect, useRef } from 'react';
import { formatSpeedrunTime } from '../game/speedrun';

interface SpeedrunClockProps {
  fallbackMs: number;
  active: boolean;
  offsetMs?: number;
  getLiveElapsedMs?: () => number;
  className?: string;
  testId?: string;
}

/**
 * Zero-rerender millisecond clock.
 * While `active` is true, updates its DOM textContent directly via requestAnimationFrame
 * using the imperative TempleSceneManager elapsedMs getter, avoiding 60Hz React re-renders.
 */
export function SpeedrunClock({
  fallbackMs,
  active,
  offsetMs = 0,
  getLiveElapsedMs,
  className = '',
  testId,
}: SpeedrunClockProps) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const getterRef = useRef(getLiveElapsedMs);
  getterRef.current = getLiveElapsedMs;

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    if (!active || !getterRef.current) {
      el.textContent = formatSpeedrunTime(fallbackMs + offsetMs);
      return;
    }

    let rafId = 0;
    const update = () => {
      const getter = getterRef.current;
      if (spanRef.current && getter) {
        spanRef.current.textContent = formatSpeedrunTime(getter() + offsetMs);
      }
      rafId = window.requestAnimationFrame(update);
    };

    rafId = window.requestAnimationFrame(update);
    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [active, fallbackMs, offsetMs]);

  return (
    <span ref={spanRef} data-testid={testId} className={className}>
      {formatSpeedrunTime(fallbackMs + offsetMs)}
    </span>
  );
}
