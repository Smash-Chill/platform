import { Outlet } from 'react-router';

/**
 * TV board: fixed high-contrast dark theme, never the system theme (UI_SPEC.md section 2).
 * Kiosk behaviour (hidden cursor, daily reload, recovery after network loss) is P4.7.
 */
export function TvLayout() {
  return (
    <div className="min-h-dvh bg-black text-white [cursor:none]">
      <main>
        <Outlet />
      </main>
    </div>
  );
}
