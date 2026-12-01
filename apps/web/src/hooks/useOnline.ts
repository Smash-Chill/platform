import { useEffect, useState } from 'react';

/**
 * Whether the browser thinks it is online.
 *
 * Used to tell a referee that claiming needs a connection while scoring does not
 * (UI_SPEC.md section 3). `navigator.onLine` is optimistic — it reports a connection to
 * a venue Wi-Fi that has no route to the internet — so it is good enough to explain
 * things to a person, and never used to decide whether a write succeeded.
 */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  return online;
}
