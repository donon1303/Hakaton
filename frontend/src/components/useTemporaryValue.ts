import { useEffect, useRef, useState } from 'react';

// Repeated presses restart the same feedback timer.
export function useTemporaryValue<T>(duration: number) {
  const [value, setValue] = useState<T | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  function show(next: T) {
    window.clearTimeout(timer.current);
    setValue(next);
    timer.current = window.setTimeout(() => setValue(null), duration);
  }
  return [value, show] as const;
}
