import { useEffect, useState } from 'react';

/**
 * The current time, as state rather than a `Date.now()` call during render.
 *
 * Reading the clock while rendering is impure: React may re-render at any moment and the
 * value would change under it. It also makes a registration form left open past the
 * closing time stay open until something else happens to re-render, which is exactly the
 * case this needs to get right.
 */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
