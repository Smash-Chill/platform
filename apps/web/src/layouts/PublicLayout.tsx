import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { Logo } from '../components/ui.tsx';
import { useT } from '../i18n/index.tsx';

/** Public pages. Dark everywhere, on the owner's instruction (27 November 2026). */
export function PublicLayout() {
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-dvh bg-surface text-text">
      <a href="#main" className="sr-only focus:not-sr-only">
        {t('nav.skipToContent')}
      </a>
      <header className="sticky top-0 z-20 border-b border-line/80 bg-surface/65 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <Logo size={32} />
            <span className="truncate font-bold tracking-tight">{t('app.name')}</span>
          </Link>
          <nav className="ml-auto hidden items-center gap-1 md:flex">
            <a
              href="https://www.instagram.com/smashandchill.squad/"
              target="_blank"
              rel="noreferrer noopener"
              aria-label={t('nav.instagram')}
              title={t('nav.instagram')}
              className="inline-flex size-10 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <rect x="3.25" y="3.25" width="17.5" height="17.5" rx="5" />
                <circle cx="12" cy="12" r="4.25" />
                <circle cx="17.4" cy="6.65" r="1" fill="currentColor" stroke="none" />
              </svg>
            </a>
            <NavLink
              to="/ref"
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm text-muted hover:bg-surface-2 hover:text-text ${
                  isActive ? 'nav-active text-brand' : ''
                }`
              }
            >
              {t('nav.referee')}
            </NavLink>
            <Link
              to="/admin"
              aria-label={t('nav.profile')}
              title={t('nav.profile')}
              className="ml-1 inline-flex size-9 items-center justify-center rounded-full border border-brand/40 bg-brand/15 text-brand hover:bg-brand/25"
            >
              <UserIcon />
            </Link>
          </nav>
          <button
            type="button"
            aria-label={menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            className="ml-auto inline-flex size-10 items-center justify-center rounded-xl border border-line bg-surface-2/70 text-text hover:border-brand/50 hover:text-brand md:hidden"
          >
            {menuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
        {menuOpen && (
          <div className="animate-slide-in border-t border-line/70 bg-surface-2/95 px-4 py-4 shadow-2xl backdrop-blur-xl md:hidden">
            <nav className="mx-auto flex max-w-6xl flex-col gap-1" aria-label={t('nav.publicSite')}>
              <NavLink to="/ref" onClick={() => setMenuOpen(false)} className="rounded-xl px-4 py-3 text-muted hover:bg-surface-3 hover:text-brand">
                {t('nav.referee')}
              </NavLink>
              <Link to="/admin" onClick={() => setMenuOpen(false)} className="rounded-xl px-4 py-3 text-muted hover:bg-surface-3 hover:text-brand">
                {t('nav.profile')}
              </Link>
            </nav>
          </div>
        )}
      </header>
      <main id="main">
        <Outlet />
      </main>
      <footer className="mx-auto flex w-full max-w-6xl flex-col items-center gap-2 border-t border-line/70 px-4 py-8 text-center text-sm text-muted sm:px-6">
        <p className="inline-flex items-center rounded-full border border-brand/30 bg-brand/10 px-4 py-2 text-sm font-semibold text-brand">
          {t('app.developedBy')}
        </p>
      </footer>
    </div>
  );
}

function UserIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="8" r="3.25" />
      <path d="M5.5 20a6.5 6.5 0 0 1 13 0" strokeLinecap="round" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
    </svg>
  );
}
