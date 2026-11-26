import { BrowserRouter, Route, Routes } from 'react-router';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { I18nProvider } from './i18n/index.tsx';
import { AdminLayout } from './layouts/AdminLayout.tsx';
import { PublicLayout } from './layouts/PublicLayout.tsx';
import { RefLayout } from './layouts/RefLayout.tsx';
import { TvLayout } from './layouts/TvLayout.tsx';
import { NotFound } from './routes/NotFound.tsx';
import { AdminClose } from './routes/admin/AdminClose.tsx';
import { AdminControl } from './routes/admin/AdminControl.tsx';
import { AdminDashboard } from './routes/admin/AdminDashboard.tsx';
import { AdminDraw } from './routes/admin/AdminDraw.tsx';
import { AdminEntries } from './routes/admin/AdminEntries.tsx';
import { AdminExport } from './routes/admin/AdminExport.tsx';
import { AdminPlayers } from './routes/admin/AdminPlayers.tsx';
import { AdminTeam } from './routes/admin/AdminTeam.tsx';
import { AdminTemplates } from './routes/admin/AdminTemplates.tsx';
import { AdminTournamentNew } from './routes/admin/AdminTournamentNew.tsx';
import { Bracket } from './routes/public/Bracket.tsx';
import { ClubHome } from './routes/public/ClubHome.tsx';
import { Fixtures } from './routes/public/Fixtures.tsx';
import { GroupStandings } from './routes/public/GroupStandings.tsx';
import { PlayerProfile } from './routes/public/PlayerProfile.tsx';
import { QrSheet } from './routes/public/QrSheet.tsx';
import { Register } from './routes/public/Register.tsx';
import { TournamentHome } from './routes/public/TournamentHome.tsx';
import { RefClaim } from './routes/ref/RefClaim.tsx';
import { RefCourt } from './routes/ref/RefCourt.tsx';
import { TvBoard } from './routes/tv/TvBoard.tsx';

/**
 * Every route in ARCHITECTURE.md section 4, grouped by audience. The four layouts give
 * each audience its theme: public and admin follow the system setting, TV and referee are
 * fixed high-contrast dark (UI_SPEC.md).
 *
 * Routes are loaded eagerly. Splitting them per audience is worth doing for the 4G and
 * kiosk cases, but that is a Phase 5 measurement, not a guess made here.
 */
export function App() {
  return (
    <I18nProvider>
      <ErrorBoundary>
        <BrowserRouter>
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
              <Route path="/admin/t/:tid/entries" element={<AdminEntries />} />
              <Route path="/admin/t/:tid/draw" element={<AdminDraw />} />
              <Route path="/admin/t/:tid/control" element={<AdminControl />} />
              <Route path="/admin/t/:tid/close" element={<AdminClose />} />
              <Route path="/admin/export" element={<AdminExport />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ErrorBoundary>
    </I18nProvider>
  );
}
