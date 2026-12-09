import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { AdminLayout } from './layouts/AdminLayout.jsx';
import { SystemStatusPage } from './pages/SystemStatusPage.jsx';
import { PreferencesPage } from './pages/PreferencesPage.jsx';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage.jsx';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage.jsx';
import { AdminOrganizationsPage } from './pages/admin/AdminOrganizationsPage.jsx';
import { AdminVolunteersPage } from './pages/admin/AdminVolunteersPage.jsx';
import { AuditLogsPage } from './pages/admin/AuditLogsPage.jsx';
import { ReportsModerationPage } from './pages/admin/ReportsModerationPage.jsx';
import { UsersModerationPage } from './pages/admin/UsersModerationPage.jsx';
import { CreateListingWizard } from './pages/animals/CreateListingWizard.jsx';
import { EditListingPage } from './pages/animals/EditListingPage.jsx';
import { LoginPage } from './pages/auth/LoginPage.jsx';
import { RegisterPage } from './pages/auth/RegisterPage.jsx';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage.jsx';
import { ProfileSettingsPage } from './pages/dashboard/ProfileSettingsPage.jsx';
import { SavedAnimalsPage } from './pages/dashboard/SavedAnimalsPage.jsx';
import { UserDashboardPage } from './pages/dashboard/UserDashboardPage.jsx';
import { FosterPortalPage } from './pages/foster/FosterPortalPage.jsx';
import { CreateLostFoundPage } from './pages/lostFound/CreateLostFoundPage.jsx';
import { LostFoundBoardPage } from './pages/lostFound/LostFoundBoardPage.jsx';
import { LostFoundDetailPage } from './pages/lostFound/LostFoundDetailPage.jsx';
import { MessagesPage } from './pages/messages/MessagesPage.jsx';
import { OrganizationsPage } from './pages/organizations/OrganizationsPage.jsx';
import { AnimalDetailsPage } from './pages/public/AnimalDetailsPage.jsx';
import { DiscoverPage } from './pages/public/DiscoverPage.jsx';
import { LandingPage } from './pages/public/LandingPage.jsx';
import { CreateRescuePage } from './pages/rescue/CreateRescuePage.jsx';
import { RescueBoardPage } from './pages/rescue/RescueBoardPage.jsx';
import { RescueDetailPage } from './pages/rescue/RescueDetailPage.jsx';
import { VolunteerPortalPage } from './pages/volunteer/VolunteerPortalPage.jsx';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen bg-off-white text-charcoal">
          <Navbar />
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/discover" element={<DiscoverPage />} />
            <Route path="/animals/:id" element={<AnimalDetailsPage />} />
            <Route path="/rescue" element={<RescueBoardPage />} />
            <Route path="/rescue/:id" element={<RescueDetailPage />} />
            <Route path="/lost-found" element={<LostFoundBoardPage />} />
            <Route path="/organizations" element={<OrganizationsPage />} />
            <Route path="/lost-found/:id" element={<LostFoundDetailPage />} />
            <Route
              path="/lost-found/new"
              element={
                <ProtectedRoute>
                  <CreateLostFoundPage />
                </ProtectedRoute>
              }
            />
            <Route path="/status" element={<SystemStatusPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route
              path="/animals/new"
              element={
                <ProtectedRoute>
                  <CreateListingWizard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/animals/:id/edit"
              element={
                <ProtectedRoute>
                  <EditListingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/rescue/new"
              element={
                <ProtectedRoute>
                  <CreateRescuePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <UserDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/saved"
              element={
                <ProtectedRoute>
                  <SavedAnimalsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings/profile"
              element={
                <ProtectedRoute>
                  <ProfileSettingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/volunteer"
              element={
                <ProtectedRoute>
                  <VolunteerPortalPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/foster"
              element={
                <ProtectedRoute>
                  <FosterPortalPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/messages"
              element={
                <ProtectedRoute>
                  <MessagesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/preferences"
              element={
                <ProtectedRoute>
                  <PreferencesPage />
                </ProtectedRoute>
              }
            />
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboardPage />} />
              <Route path="analytics" element={<AdminAnalyticsPage />} />
              <Route path="users" element={<UsersModerationPage />} />
              <Route path="volunteers" element={<AdminVolunteersPage />} />
              <Route path="organizations" element={<AdminOrganizationsPage />} />
              <Route path="reports" element={<ReportsModerationPage />} />
              <Route path="audit-logs" element={<AuditLogsPage />} />
            </Route>
          </Routes>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
