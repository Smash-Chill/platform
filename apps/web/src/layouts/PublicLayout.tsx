import { Link, Outlet } from 'react-router';
import { Logo } from '../components/ui.tsx';
import { useT } from '../i18n/index.tsx';

/** Public pages. Dark everywhere, on the owner's instruction (27 November 2026). */
export function PublicLayout() {
  const t = useT();
  return (
    <div className="min-h-dvh bg-surface text-text">
      <a href="#main" className="sr-only focus:not-sr-only">
        {t('nav.skipToContent')}
      </a>
      <header className="sticky top-0 z-10 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <Logo size={32} />
            <span className="truncate font-bold tracking-tight">{t('app.name')}</span>
          </Link>
          <Link to="/ref" className="ml-auto text-sm text-muted hover:text-text">
            {t('nav.referee')}
          </Link>
        </div>
      </header>
      <main id="main">
        <Outlet />
      </main>
      <footer className="mx-auto w-full max-w-3xl px-4 py-10 text-sm text-muted">
        {t('app.tagline')}
      </footer>
    </div>
  );
}
