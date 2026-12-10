import { Link, NavLink, Outlet } from 'react-router';
import { Logo } from '../components/ui.tsx';
import { useT } from '../i18n/index.tsx';

/**
 * Admin shell.
 *
 * The nav row is the fix for "where do I go next": before it, every admin screen was
 * reachable only by guessing a URL or going back to the dashboard. It scrolls sideways on
 * a phone rather than wrapping, so the row stays one line however narrow the screen is.
 */
const LINKS = [
  { to: '/admin', key: 'nav.dashboard', end: true },
  { to: '/admin/players', key: 'nav.players', end: false },
  { to: '/admin/templates', key: 'nav.formats', end: false },
  { to: '/admin/announcements', key: 'nav.notices', end: false },
  { to: '/admin/team', key: 'nav.team', end: false },
  { to: '/admin/export', key: 'nav.export', end: false },
] as const;

export function AdminLayout() {
  const t = useT();
  return (
    <div className="min-h-dvh bg-surface text-text">
      <a href="#main" className="sr-only focus:not-sr-only">
        {t('nav.skipToContent')}
      </a>
      <header className="sticky top-0 z-10 border-b border-line/80 bg-surface/75 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
          <Link to="/admin" className="flex min-w-0 items-center gap-2.5">
            <Logo size={30} />
            <span className="truncate font-bold tracking-tight">{t('app.name')}</span>
          </Link>
          <Link to="/" className="ml-auto rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text">
            {t('nav.publicSite')}
          </Link>
        </div>
        <nav aria-label={t('nav.admin')} className="mx-auto w-full max-w-6xl overflow-x-auto px-4 [scrollbar-width:none] sm:px-6 [&::-webkit-scrollbar]:hidden">
          <ul className="flex min-w-max gap-1 pb-2">
            {LINKS.map((link) => (
              <li key={link.to}>
                <NavLink
                  to={link.to}
                  end={link.end}
                  className={({ isActive }) =>
                    `inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium transition-all duration-200 ${
                      isActive
                        ? 'border border-white/40 bg-white/15 font-semibold text-white'
                        : 'text-white/80 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  {t(link.key)}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      {/* The light theme, shared with the public pages: one class here themes every admin
          screen, and index.css turns the header above into the same red bar. */}
      <main id="main" className="tournament-board">
        <Outlet />
      </main>
    </div>
  );
}
