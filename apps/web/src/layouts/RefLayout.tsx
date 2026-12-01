import { Outlet } from 'react-router';

/**
 * Referee screens: one-handed use, generous tap targets, no text selection so a long
 * press during a rally cannot start a selection instead of scoring (UI_SPEC.md section 3).
 */
export function RefLayout() {
  return (
    <div className="min-h-dvh touch-manipulation bg-surface text-text select-none">
      <main>
        <Outlet />
      </main>
    </div>
  );
}
