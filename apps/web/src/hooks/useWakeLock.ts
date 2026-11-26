import { useEffect } from 'react';

/**
 * Keeps the screen awake while scoring (UI_SPEC.md section 3).
 *
 * A phone that sleeps between rallies means a referee unlocking it forty times a match,
 * which is how scores get missed. The Screen Wake Lock API is not everywhere, so this is
 * best effort and silent when unsupported: nothing here may break scoring.
 *
 * The lock is released by the browser whenever the page is hidden, so it is re-requested
 * when the page becomes visible again.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;

    type Sentinel = { release: () => Promise<void> };
    const wakeLock = (
      navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<Sentinel> };
      }
    ).wakeLock;
    if (wakeLock === undefined) return;

    let sentinel: Sentinel | null = null;
    let dropped = false;

    const acquire = () => {
      wakeLock
        .request('screen')
        .then((next) => {
          if (dropped) {
            void next.release();
            return;
          }
          sentinel = next;
        })
        .catch(() => {
          // Denied, unsupported, or the page is not visible. Not worth a message.
        });
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') acquire();
    };

    acquire();
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      dropped = true;
      document.removeEventListener('visibilitychange', onVisibility);
      if (sentinel !== null) void sentinel.release();
    };
  }, [active]);
}
