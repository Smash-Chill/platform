import { Link, Outlet } from 'react-router';
import { useT } from '../i18n/index.tsx';

/**
 * Admin shell. Sign-in and the "Not an admin" state are P6.1; this is only the frame.
 */
export function AdminLayout() {
  const t = useT();
  return (
    <div className="min-h-dvh bg-white text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <a href="#main" className="sr-only focus:not-sr-only">
        {t('nav.skipToContent')}
      </a>
      <header className="border-b border-neutral-200 dark:border-neutral-800">
        <div className="mx-auto flex w-full max-w-5xl items-baseline gap-3 px-4 py-4">
          <Link to="/admin" className="font-semibold">
            {t('admin.dashboard.title')}
          </Link>
          <span className="text-sm opacity-60">{t('app.name')}</span>
        </div>
      </header>
      <main id="main">
        <Outlet />
      </main>
    </div>
  );
}
