import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { ScrollToTop } from './components/ScrollToTop.tsx';
import { DialogProvider } from './components/Dialogs.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { I18nProvider } from './i18n/index.tsx';
import { AdminLayout } from './layouts/AdminLayout.tsx';
import { PublicLayout } from './layouts/PublicLayout.tsx';
import { RefLayout } from './layouts/RefLayout.tsx';
import { TvLayout } from './layouts/TvLayout.tsx';
import { NotFound } from './routes/NotFound.tsx';

/**
 * Screens load on demand.
 *
 * Phase 5's acceptance is "fast on a mid-range phone on 4G", and the single bundle had
 * reached 328 KB gzipped once Firebase was in it. A spectator opening a tournament link
 * should not download the admin screens, and a referee court-side should not download
 * the public site. Splitting by route is what makes that true.
 */
const AdminAnnouncements = lazy(() => import('./routes/admin/AdminAnnouncements.tsx').then((m) => ({ default: m.AdminAnnouncements })));
const AdminClose = lazy(() => import('./routes/admin/AdminClose.tsx').then((m) => ({ default: m.AdminClose })));
const AdminControl = lazy(() => import('./routes/admin/AdminControl.tsx').then((m) => ({ default: m.AdminControl })));
const AdminDashboard = lazy(() => import('./routes/admin/AdminDashboard.tsx').then((m) => ({ default: m.AdminDashboard })));
const AdminDraw = lazy(() => import('./routes/admin/AdminDraw.tsx').then((m) => ({ default: m.AdminDraw })));
const AdminEntries = lazy(() => import('./routes/admin/AdminEntries.tsx').then((m) => ({ default: m.AdminEntries })));
const AdminFormat = lazy(() => import('./routes/admin/AdminFormat.tsx').then((m) => ({ default: m.AdminFormat })));
const AdminExport = lazy(() => import('./routes/admin/AdminExport.tsx').then((m) => ({ default: m.AdminExport })));
const AdminPlayers = lazy(() => import('./routes/admin/AdminPlayers.tsx').then((m) => ({ default: m.AdminPlayers })));
const AdminTeam = lazy(() => import('./routes/admin/AdminTeam.tsx').then((m) => ({ default: m.AdminTeam })));
const AdminTemplates = lazy(() => import('./routes/admin/AdminTemplates.tsx').then((m) => ({ default: m.AdminTemplates })));
const AdminTournamentEdit = lazy(() => import('./routes/admin/AdminTournamentEdit.tsx').then((m) => ({ default: m.AdminTournamentEdit })));
const AdminTournamentNew = lazy(() => import('./routes/admin/AdminTournamentNew.tsx').then((m) => ({ default: m.AdminTournamentNew })));
const Bracket = lazy(() => import('./routes/public/Bracket.tsx').then((m) => ({ default: m.Bracket })));
const ClubHome = lazy(() => import('./routes/public/ClubHome.tsx').then((m) => ({ default: m.ClubHome })));
const Fixtures = lazy(() => import('./routes/public/Fixtures.tsx').then((m) => ({ default: m.Fixtures })));
const GroupStandings = lazy(() => import('./routes/public/GroupStandings.tsx').then((m) => ({ default: m.GroupStandings })));
const PlayerProfile = lazy(() => import('./routes/public/PlayerProfile.tsx').then((m) => ({ default: m.PlayerProfile })));
const QrSheet = lazy(() => import('./routes/public/QrSheet.tsx').then((m) => ({ default: m.QrSheet })));
const Register = lazy(() => import('./routes/public/Register.tsx').then((m) => ({ default: m.Register })));
const TournamentHome = lazy(() => import('./routes/public/TournamentHome.tsx').then((m) => ({ default: m.TournamentHome })));
const RefClaim = lazy(() => import('./routes/ref/RefClaim.tsx').then((m) => ({ default: m.RefClaim })));
const RefCourt = lazy(() => import('./routes/ref/RefCourt.tsx').then((m) => ({ default: m.RefCourt })));
const TvBoard = lazy(() => import('./routes/tv/TvBoard.tsx').then((m) => ({ default: m.TvBoard })));

/**
 * Every route in ARCHITECTURE.md section 4, grouped by audience. The four layouts give
 * each audience its theme: public and admin follow the system setting, TV and referee are
 * fixed high-contrast dark (UI_SPEC.md).
 *
 * Routes are loaded eagerly. Splitting them per audience is worth doing for the 4G and
 * kiosk cases, but that is a Phase 5 measurement, not a guess made here.
 */
function RouteLoading() {
  return <div className="min-h-dvh" aria-busy="true" />;
}

export function App() {
  return (
    <I18nProvider>
      <DialogProvider>
      <ErrorBoundary>
        <BrowserRouter>
          <ScrollToTop />
          {/* A chunk arriving over a slow connection must not leave a blank screen. */}
          <Suspense fallback={<RouteLoading />}>
              <Routes>
              <Route element={<PublicLayout />}>
              <Route path="/" element={<ClubHome />} />
              <Route path="/t/:tid" element={<TournamentHome />} />
              <Route path="/t/:tid/register" element={<Register />} />
              <Route path="/t/:tid/fixtures" element={<Fixtures />} />
              <Route path="/t/:tid/standings/:gid" element={<GroupStandings />} />
              <Route path="/t/:tid/bracket/:cid" element={<Bracket />} />
              <Route path="/t/:tid/qr" element={<QrSheet />} />
              <Route path="/players/:pid" element={<PlayerProfile />} />
              <Route path="*" element={<NotFound />} />
            </Route>

              <Route element={<TvLayout />}>
              <Route path="/tv/:tid" element={<TvBoard />} />
            </Route>

              <Route element={<RefLayout />}>
              <Route path="/ref" element={<RefClaim />} />
              <Route path="/ref/:tid/:courtId" element={<RefCourt />} />
            </Route>

              <Route element={<AdminLayout />}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/team" element={<AdminTeam />} />
              <Route path="/admin/templates" element={<AdminTemplates />} />
              <Route path="/admin/players" element={<AdminPlayers />} />
              <Route path="/admin/t/new" element={<AdminTournamentNew />} />
              <Route path="/admin/t/:tid/edit" element={<AdminTournamentEdit />} />
              <Route path="/admin/t/:tid/entries" element={<AdminEntries />} />
              <Route path="/admin/t/:tid/format" element={<AdminFormat />} />
              <Route path="/admin/t/:tid/draw" element={<AdminDraw />} />
              <Route path="/admin/t/:tid/control" element={<AdminControl />} />
              <Route path="/admin/t/:tid/close" element={<AdminClose />} />
              <Route path="/admin/announcements" element={<AdminAnnouncements />} />
              <Route path="/admin/export" element={<AdminExport />} />
            </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ErrorBoundary>
      </DialogProvider>
    </I18nProvider>
  );
}
