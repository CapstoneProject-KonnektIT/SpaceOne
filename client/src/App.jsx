import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import AdminLayout from './layouts/AdminLayout';
import ProtectedRoute from './components/ProtectedRoute';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import ProfilePage from './pages/ProfilePage';
import DashboardPage from './pages/DashboardPage';
import OAuthCallbackPage from './pages/OAuthCallbackPage';
import ForbiddenPage from './pages/ForbiddenPage';
import UnauthorizedPage from './pages/UnauthorizedPage';

// Platform Administration Center Pages
import AdminOverviewPage from './pages/admin/AdminOverviewPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminUserDetailPage from './pages/admin/AdminUserDetailPage';
import AdminRolesPage from './pages/admin/AdminRolesPage';
import AdminPermissionsPage from './pages/admin/AdminPermissionsPage';
import AdminInstitutionsPage from './pages/admin/AdminInstitutionsPage';
import AdminInstitutionDetailPage from './pages/admin/AdminInstitutionDetailPage';
import AdminMembershipsPage from './pages/admin/AdminMembershipsPage';
import AdminDocumentsPage from './pages/admin/AdminDocumentsPage';
import {
  AdminLearningPage,
  AdminAssessmentsPage,
  AdminCodingPage,
  AdminCodingQuotaPage,
  AdminCommunityPage,
  AdminHackathonsPage,
  AdminCareerPage
} from './pages/admin/AdminModulesPages';
import { AdminSecurityPage, AdminSessionsPage } from './pages/admin/AdminSecurityPages';
import AdminAuditLogsPage from './pages/admin/AdminAuditLogsPage';
import { AdminIntegrationsPage, AdminSettingsPage } from './pages/admin/AdminConfigPages';

// Module 2: Learning & Assessment Pages
import CoursesPage from './pages/learning/CoursesPage';
import CourseDetailPage from './pages/learning/CourseDetailPage';
import CoursePlayerPage from './pages/learning/CoursePlayerPage';
import CourseBuilderPage from './pages/learning/CourseBuilderPage';
import AssignmentDetailPage from './pages/learning/AssignmentDetailPage';
import AssignmentCreatePage from './pages/learning/AssignmentCreatePage';
import ExamsListPage from './pages/learning/ExamsListPage';
import ExamPlayerPage from './pages/learning/ExamPlayerPage';

// Module 3: Coding & Competitive Programming Pages
import ProblemsPage from './pages/coding/ProblemsPage';
import ProblemWorkspacePage from './pages/coding/ProblemWorkspacePage';
import ProblemBuilderPage from './pages/coding/ProblemBuilderPage';
import CodingProgressPage from './pages/coding/CodingProgressPage';

// Modules 4, 5, 6: Future Capabilities
import HackathonsPage from './pages/HackathonsPage';
import CommunityPage from './pages/CommunityPage';
import CareerPassportPage from './pages/CareerPassportPage';

import './App.css';

const PLATFORM_STAFF_ROLES = ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT'];
const PLATFORM_ADMIN_ROLES = ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN'];
const ADMIN_CENTER_ROLES = [
  'PLATFORM_SUPER_ADMIN',
  'PLATFORM_ADMIN',
  'PLATFORM_SUPPORT',
  'INSTITUTION_ADMIN',
  'INSTITUTION_MODERATOR'
];

function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
        <AppLayout>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
            <Route path="/auth/callback/:provider" element={<OAuthCallbackPage />} />
            <Route path="/forbidden" element={<ForbiddenPage />} />
            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            <Route path="/courses" element={<CoursesPage />} />
            <Route path="/courses/:courseId" element={<CourseDetailPage />} />
            <Route path="/exams" element={<ExamsListPage />} />
            <Route path="/coding" element={<ProblemsPage />} />
            <Route path="/coding/problems/:idOrSlug" element={<ProblemWorkspacePage />} />

            {/* Modules 4, 5, 6 Previews */}
            <Route path="/hackathons" element={<HackathonsPage />} />
            <Route path="/community" element={<CommunityPage />} />
            <Route path="/passport" element={<CareerPassportPage />} />

            {/* Protected Learner & Instructor Routes */}
            <Route element={<ProtectedRoute />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/settings" element={<ProfilePage />} />
              <Route path="/courses/:courseId/learn" element={<CoursePlayerPage />} />
              <Route path="/courses/create" element={<CourseBuilderPage />} />
              <Route path="/courses/:courseId/manage" element={<CourseBuilderPage />} />
              <Route path="/courses/:courseId/assignments/create" element={<AssignmentCreatePage />} />
              <Route path="/assignments/create" element={<AssignmentCreatePage />} />
              <Route path="/assignments/:assignmentId" element={<AssignmentDetailPage />} />
              <Route path="/exams/:examId/take" element={<ExamPlayerPage />} />
              <Route path="/coding/problems/new" element={<ProblemBuilderPage />} />
              <Route path="/coding/problems/:problemId/edit" element={<ProblemBuilderPage />} />
              <Route path="/coding/progress" element={<CodingProgressPage />} />
            </Route>

            {/* Platform Administration Center */}
            <Route element={<ProtectedRoute requiredRoles={ADMIN_CENTER_ROLES} />}>
              <Route path="/admin" element={<AdminLayout mode="platform" />}>
                <Route element={<ProtectedRoute requiredPlatformRoles={PLATFORM_STAFF_ROLES} />}>
                  <Route index element={<AdminOverviewPage />} />
                  <Route path="users" element={<AdminUsersPage />} />
                  <Route path="users/:userId" element={<AdminUserDetailPage />} />
                  <Route path="institutions" element={<AdminInstitutionsPage />} />
                  <Route path="memberships" element={<AdminMembershipsPage />} />
                  <Route path="learning" element={<AdminLearningPage />} />
                  <Route path="assessments" element={<AdminAssessmentsPage />} />
                  <Route path="coding" element={<AdminCodingPage />} />
                  <Route path="community" element={<AdminCommunityPage />} />
                  <Route path="hackathons" element={<AdminHackathonsPage />} />
                  <Route path="career" element={<AdminCareerPage />} />
                  <Route path="security" element={<AdminSecurityPage />} />
                  <Route path="sessions" element={<AdminSessionsPage />} />
                  <Route path="audit-logs" element={<AdminAuditLogsPage />} />
                  <Route path="integrations" element={<AdminIntegrationsPage />} />
                </Route>

                <Route element={<ProtectedRoute requiredPlatformRoles={PLATFORM_ADMIN_ROLES} />}>
                  <Route path="coding/quota" element={<AdminCodingQuotaPage />} />
                  <Route path="settings" element={<AdminSettingsPage />} />
                </Route>

                <Route
                  element={
                    <ProtectedRoute
                      requiredRoles={[...PLATFORM_STAFF_ROLES, 'INSTITUTION_ADMIN']}
                    />
                  }
                >
                  <Route path="roles" element={<AdminRolesPage />} />
                  <Route path="permissions" element={<AdminPermissionsPage />} />
                  <Route path="institutions/:institutionId" element={<AdminInstitutionDetailPage />} />
                </Route>

                <Route path="documents" element={<AdminDocumentsPage />} />
              </Route>
            </Route>

            {/* Scoped Institution Administration Portal */}
            <Route
              element={
                <ProtectedRoute
                  requiredRoles={[...PLATFORM_ADMIN_ROLES, 'INSTITUTION_ADMIN']}
                />
              }
            >
              <Route path="/institution-admin" element={<AdminLayout mode="institution" />}>
                <Route index element={<AdminInstitutionDetailPage defaultTab="overview" scopedPortal />} />
                <Route path="members" element={<AdminInstitutionDetailPage defaultTab="members" scopedPortal />} />
                <Route path="invitations" element={<AdminInstitutionDetailPage defaultTab="invitations" scopedPortal />} />
                <Route path="documents" element={<AdminInstitutionDetailPage defaultTab="documents" scopedPortal />} />
                <Route path="analytics" element={<AdminInstitutionDetailPage defaultTab="analytics" scopedPortal />} />
                <Route path="settings" element={<AdminInstitutionDetailPage defaultTab="settings" scopedPortal />} />
              </Route>
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppLayout>
      </AuthProvider>
    </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
