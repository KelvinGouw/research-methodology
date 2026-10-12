'use client';
import { useEffect, useRef, useState, useCallback } from 'react';

interface TimerProps {
  limitMinutes: number;
  onTimeout: () => void;
  startedAt: Date | null;
}

export default function Timer({ limitMinutes, onTimeout, startedAt }: TimerProps) {
  const [secondsLeft, setSecondsLeft] = useState(limitMinutes * 60);
  const hasTimedOut = useRef(false);

  const tick = useCallback(() => {
    if (!startedAt) return;
    const elapsed = (Date.now() - startedAt.getTime()) / 1000;
    const remaining = Math.max(0, limitMinutes * 60 - elapsed);
    setSecondsLeft(Math.round(remaining));

    if (remaining <= 0 && !hasTimedOut.current) {
      hasTimedOut.current = true;
      onTimeout();
    }
  }, [startedAt, limitMinutes, onTimeout]);

  useEffect(() => {
    if (!startedAt) return;
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [startedAt, tick]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const display = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const cls =
    secondsLeft <= 60 ? 'timer danger' :
    secondsLeft <= 300 ? 'timer warning' :
    'timer';

  return <span className={cls}>{display}</span>;
}
