import { Outlet } from 'react-router';

/**
 * The board. Pure black rather than the surface token: on an OLED TV it is a deeper black
 * and it maximises contrast across a hall (UI_SPEC.md section 2).
 */
export function TvLayout() {
  return (
    <div className="min-h-dvh bg-black text-text [cursor:none]">
      <main>
        <Outlet />
      </main>
    </div>
  );
}
