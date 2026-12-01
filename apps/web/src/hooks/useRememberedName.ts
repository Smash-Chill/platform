import { useCallback, useState } from 'react';

const KEY = 'snc.refereeName';

/**
 * The referee's name, remembered on the device (UI_SPEC.md section 3), so somebody who
 * referees every week types it once.
 *
 * Browser storage can throw in a private window or a locked-down kiosk, so every access
 * is guarded: a name that cannot be remembered is a small annoyance, a screen that fails
 * to load is not.
 */
export function useRememberedName(): readonly [string, (name: string) => void] {
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem(KEY) ?? '';
    } catch {
      return '';
    }
  });

  const remember = useCallback((next: string) => {
    setName(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Not worth failing over.
    }
  }, []);

  return [name, remember];
}
