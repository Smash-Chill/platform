import { Outlet } from 'react-router';

/**
 * Referee screens: fixed high-contrast dark theme, one-handed use, generous tap targets
 * (UI_SPEC.md section 3). Wake lock, offline state and the claim flow are Phase 4.
 */
export function RefLayout() {
  return (
    <div className="min-h-dvh touch-manipulation bg-neutral-950 text-white select-none">
      <main>
        <Outlet />
      </main>
    </div>
  );
}
