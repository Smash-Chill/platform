import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/**
 * Scroll behaviour for a single-page app, which the browser does not get right on its own.
 *
 * **Opening a page starts it at the top.** A browser keeps its scroll position when the
 * screen is swapped, so tapping a tournament halfway down the home page opened the
 * tournament already scrolled, or, when the new page was shorter, clamped to its bottom
 * edge with the title off screen. Nothing in the router reset it.
 *
 * **Back and Forward return to where you were.** The browser's own restoration runs
 * before a lazily loaded page and its Firestore data have rendered, while the page is
 * still short, so it clamps to that short height and Back landed near the top of a long
 * list. Positions are remembered per history entry and restored once the page has grown
 * tall enough to hold them.
 *
 * Decisions a simpler version gets wrong:
 *
 * - **Keyed on the path, not the whole URL.** Fixtures keeps its filters in the query
 *   string and tapping a filter changes it. Keyed on the full location, every filter tap
 *   would throw the reader back to the top of the list.
 * - **A `#hash` link is left alone**, so the "Tournaments" anchor on the home page still
 *   scrolls to its section.
 * - **Restoring stops the moment the person scrolls**, so it can never fight a finger.
 */
const positions = new Map<string, number>();

/** Gives up after this long: a page that never grows tall enough should not poll forever. */
const RESTORE_GIVE_UP_MS = 4000;

export function ScrollToTop() {
  const { pathname, hash, key } = useLocation();
  const navigationType = useNavigationType();
  const currentKey = useRef(key);
  const previousPath = useRef(pathname);

  // A layout effect, not an assignment during render and not a passive effect. When the
  // route changes the new page can be shorter, which makes the browser clamp the scroll
  // position and fire a scroll event; if the key were still the old one at that moment the
  // clamped value would overwrite where the person really was. A layout effect runs at
  // commit, before any such event can be delivered.
  useLayoutEffect(() => {
    currentKey.current = key;
  }, [key]);

  // The app owns scroll restoration from here on; leaving the browser's on as well means
  // the two fight and the page visibly jumps.
  useEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);

  // Remember where each history entry was scrolled to.
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        positions.set(currentKey.current, window.scrollY);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    // Every navigation gets a fresh `key`, including a `replace` that only changes the
    // query string, so the key cannot be what decides "is this a new page". The path is.
    const samePage = previousPath.current === pathname;
    previousPath.current = pathname;

    if (hash !== '') return;

    if (navigationType !== 'POP') {
      // A filter tap is a replace on the same path: leave the reader where they are.
      // `instant`, not `smooth`, below: a smooth scroll to the top of a new page reads as
      // the page sliding past, which is the very thing this exists to stop.
      if (!samePage) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      return;
    }

    const target = positions.get(key);
    if (target === undefined || target <= 0) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      return;
    }

    let cancelled = false;
    const startedAt = performance.now();
    const stop = () => {
      cancelled = true;
    };
    // A touch, wheel or key press means the person has taken over.
    window.addEventListener('wheel', stop, { once: true, passive: true });
    window.addEventListener('touchstart', stop, { once: true, passive: true });
    window.addEventListener('keydown', stop, { once: true });

    const attempt = () => {
      if (cancelled) return;
      const reachable = document.documentElement.scrollHeight - window.innerHeight;
      // A couple of pixels of slack: `scrollY` is fractional on a high-density screen while
      // `scrollHeight` is rounded to a whole number, so a position saved at 1118.4 is never
      // "reachable" on a page 1118 tall, and the restore would wait out its whole timeout.
      if (reachable + 2 >= target) {
        window.scrollTo({ top: target, left: 0, behavior: 'instant' });
        return;
      }
      if (performance.now() - startedAt > RESTORE_GIVE_UP_MS) {
        window.scrollTo({ top: reachable, left: 0, behavior: 'instant' });
        return;
      }
      window.requestAnimationFrame(attempt);
    };
    attempt();

    return () => {
      cancelled = true;
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchstart', stop);
      window.removeEventListener('keydown', stop);
    };
    // `pathname` rather than the whole location: see above.
  }, [pathname, hash, key, navigationType]);

  return null;
}
