import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import AdminLayout from './layouts/AdminLayout';
import RecruiterLayout from './layouts/RecruiterLayout';
import { AuthLayout, FocusLayout, PublicLayout } from './layouts/ShellLayouts';
import ProtectedRoute from './components/ProtectedRoute';
import LoadingState from './components/ui/LoadingState';
import { PERMISSIONS } from './constants/rbac';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import OAuthCallbackPage from './pages/OAuthCallbackPage';
import ForbiddenPage from './pages/ForbiddenPage';
import UnauthorizedPage from './pages/UnauthorizedPage';

const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));

// Platform Administration Center Pages (Code-Split)
const AdminOverviewPage = lazy(() => import('./pages/admin/AdminOverviewPage'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminUserDetailPage = lazy(() => import('./pages/admin/AdminUserDetailPage'));
const AdminRolesPage = lazy(() => import('./pages/admin/AdminRolesPage'));
const AdminPermissionsPage = lazy(() => import('./pages/admin/AdminPermissionsPage'));
const AdminInstitutionsPage = lazy(() => import('./pages/admin/AdminInstitutionsPage'));
const AdminInstitutionDetailPage = lazy(() => import('./pages/admin/AdminInstitutionDetailPage'));
const AdminMembershipsPage = lazy(() => import('./pages/admin/AdminMembershipsPage'));
const AdminDocumentsPage = lazy(() => import('./pages/admin/AdminDocumentsPage'));
const AdminRecruitmentPage = lazy(() => import('./pages/admin/AdminRecruitmentPage'));
const AdminLearningPage = lazy(() => import('./pages/admin/AdminModulesPages').then((m) => ({ default: m.AdminLearningPage })));
const AdminAssessmentsPage = lazy(() => import('./pages/admin/AdminModulesPages').then((m) => ({ default: m.AdminAssessmentsPage })));
const AdminCodingPage = lazy(() => import('./pages/admin/AdminModulesPages').then((m) => ({ default: m.AdminCodingPage })));
const AdminCodingQuotaPage = lazy(() => import('./pages/admin/AdminModulesPages').then((m) => ({ default: m.AdminCodingQuotaPage })));
const AdminCommunityPage = lazy(() => import('./pages/admin/AdminModulesPages').then((m) => ({ default: m.AdminCommunityPage })));
const AdminHackathonsPage = lazy(() => import('./pages/admin/AdminModulesPages').then((m) => ({ default: m.AdminHackathonsPage })));

// Recruitment & Talent Marketplace Pages (Code-Split)
const RecruiterOnboardingPage = lazy(() => import('./pages/recruitment/RecruiterOnboardingPage'));
const RecruiterOverviewPage = lazy(() => import('./pages/recruitment/RecruiterOverviewPage'));
const RecruiterTalentSearchPage = lazy(() => import('./pages/recruitment/RecruiterTalentSearchPage'));
const RecruiterCandidateProfilePage = lazy(() => import('./pages/recruitment/RecruiterCandidateProfilePage'));
const RecruiterSavedCandidatesPage = lazy(() => import('./pages/recruitment/RecruiterSavedCandidatesPage'));
const RecruiterOpportunitiesPage = lazy(() => import('./pages/recruitment/RecruiterOpportunitiesPage'));
const RecruiterApplicationsPage = lazy(() => import('./pages/recruitment/RecruiterApplicationsPage'));
const RecruiterPipelinePage = lazy(() => import('./pages/recruitment/RecruiterPipelinePage'));
const RecruiterAiSearchPage = lazy(() => import('./pages/recruitment/RecruiterAiSearchPage'));
const RecruiterOrganizationPage = lazy(() => import('./pages/recruitment/RecruiterOrganizationPage'));
const RecruiterSettingsPage = lazy(() => import('./pages/recruitment/RecruiterSettingsPage'));
const CareerOpportunitiesPage = lazy(() => import('./pages/recruitment/CareerOpportunitiesPage'));
const MyApplicationsPage = lazy(() => import('./pages/recruitment/MyApplicationsPage'));
const RecruiterInvitationsPage = lazy(() => import('./pages/recruitment/RecruiterInvitationsPage'));
const CareerVisibilityPage = lazy(() => import('./pages/recruitment/CareerVisibilityPage'));
const AdminSecurityPage = lazy(() => import('./pages/admin/AdminSecurityPages').then((m) => ({ default: m.AdminSecurityPage })));
const AdminSessionsPage = lazy(() => import('./pages/admin/AdminSecurityPages').then((m) => ({ default: m.AdminSessionsPage })));
const AdminAuditLogsPage = lazy(() => import('./pages/admin/AdminAuditLogsPage'));
const AdminIntegrationsPage = lazy(() => import('./pages/admin/AdminConfigPages').then((m) => ({ default: m.AdminIntegrationsPage })));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminConfigPages').then((m) => ({ default: m.AdminSettingsPage })));
const AdminAiUsagePage = lazy(() => import('./pages/admin/AdminAiUsagePage'));
const SpaceOneIntelligencePage = lazy(() => import('./pages/ai/SpaceOneIntelligencePage'));

// Module 2: Learning & Assessment Pages (Code-Split)
const CoursesPage = lazy(() => import('./pages/learning/CoursesPage'));
const CourseDetailPage = lazy(() => import('./pages/learning/CourseDetailPage'));
const CoursePlayerPage = lazy(() => import('./pages/learning/CoursePlayerPage'));
const CourseBuilderPage = lazy(() => import('./pages/learning/CourseBuilderPage'));
const AssignmentDetailPage = lazy(() => import('./pages/learning/AssignmentDetailPage'));
const AssignmentCreatePage = lazy(() => import('./pages/learning/AssignmentCreatePage'));
const ExamsListPage = lazy(() => import('./pages/learning/ExamsListPage'));
const ExamPlayerPage = lazy(() => import('./pages/learning/ExamPlayerPage'));

// Module 3: Coding & Competitive Programming Pages (Code-Split)
const ProblemsPage = lazy(() => import('./pages/coding/ProblemsPage'));
const ProblemWorkspacePage = lazy(() => import('./pages/coding/ProblemWorkspacePage'));
const ProblemBuilderPage = lazy(() => import('./pages/coding/ProblemBuilderPage'));
const CodingProgressPage = lazy(() => import('./pages/coding/CodingProgressPage'));

// Modules 4, 5, 6: Future Capabilities & Career Passport (Code-Split)
const HackathonsPage = lazy(() => import('./pages/HackathonsPage'));
const CommunityPage = lazy(() => import('./pages/CommunityPage'));
const CareerPassportPage = lazy(() => import('./pages/CareerPassportPage'));

import './App.css';
import './styles/designSystem.css';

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
          <Suspense
            fallback={
              <div className="page-container" style={{ paddingTop: '2.5rem' }}>
                <LoadingState label="Loading workspace..." rows={4} />
              </div>
            }
          >
            <Routes>
            {/* 1. Public Marketing Shell */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
            </Route>

            {/* 2. Clean Authentication & Status Shell */}
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
              <Route path="/auth/callback/:provider" element={<OAuthCallbackPage />} />
              <Route path="/forbidden" element={<ForbiddenPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />
            </Route>

            {/* 3. Distraction-Free Focus Player & Coding IDE Shell */}
            <Route element={<FocusLayout />}>
              <Route path="/coding/problems/:idOrSlug" element={<ProblemWorkspacePage />} />
            </Route>
            <Route element={<ProtectedRoute />}>
              <Route element={<FocusLayout />}>
                <Route path="/courses/:courseId/learn" element={<CoursePlayerPage />} />
                <Route path="/exams/:examId/take" element={<ExamPlayerPage />} />
              </Route>
            </Route>

            {/* 4. Main Application Shell */}
            <Route element={<AppLayout />}>
              <Route path="/courses" element={<CoursesPage />} />
              <Route path="/courses/:courseId" element={<CourseDetailPage />} />
              <Route path="/exams" element={<ExamsListPage />} />
              <Route path="/coding" element={<ProblemsPage />} />
              <Route path="/hackathons" element={<HackathonsPage />} />
              <Route path="/community" element={<CommunityPage />} />
              <Route path="/passport" element={<CareerPassportPage />} />

              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/intelligence" element={<SpaceOneIntelligencePage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/settings" element={<ProfilePage />} />
                <Route path="/assignments/:assignmentId" element={<AssignmentDetailPage />} />
                <Route path="/coding/progress" element={<CodingProgressPage />} />

                {/* Student Recruitment Marketplace Routes */}
                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[PERMISSIONS.RECRUITMENT_OPPORTUNITIES_READ]}
                    />
                  }
                >
                  <Route path="/careers/opportunities" element={<CareerOpportunitiesPage />} />
                </Route>
                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[PERMISSIONS.RECRUITMENT_APPLICATIONS_READ_OWN]}
                    />
                  }
                >
                  <Route path="/careers/applications" element={<MyApplicationsPage />} />
                </Route>
                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[PERMISSIONS.RECRUITMENT_INVITATIONS_READ_OWN]}
                    />
                  }
                >
                  <Route path="/careers/invitations" element={<RecruiterInvitationsPage />} />
                </Route>
                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[PERMISSIONS.RECRUITMENT_VISIBILITY_READ_OWN]}
                    />
                  }
                >
                  <Route path="/careers/visibility" element={<CareerVisibilityPage />} />
                </Route>
                <Route path="/recruiter/onboarding" element={<RecruiterOnboardingPage />} />

                {/* Permission-Guarded Authoring Routes */}
                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[
                        PERMISSIONS.LEARNING_CREATE_COURSE,
                        PERMISSIONS.LEARNING_UPDATE_COURSE
                      ]}
                    />
                  }
                >
                  <Route path="/courses/create" element={<CourseBuilderPage />} />
                  <Route path="/courses/:courseId/manage" element={<CourseBuilderPage />} />
                </Route>

                <Route
                  element={<ProtectedRoute requireAnyScope requiredPermissions={[PERMISSIONS.ASSIGNMENTS_CREATE]} />}
                >
                  <Route path="/courses/:courseId/assignments/create" element={<AssignmentCreatePage />} />
                  <Route path="/assignments/create" element={<AssignmentCreatePage />} />
                </Route>

                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[
                        PERMISSIONS.CODING_CREATE_PROBLEM,
                        PERMISSIONS.CODING_UPDATE_PROBLEM
                      ]}
                    />
                  }
                >
                  <Route path="/coding/problems/new" element={<ProblemBuilderPage />} />
                  <Route path="/coding/problems/:problemId/edit" element={<ProblemBuilderPage />} />
                </Route>
              </Route>
            </Route>

            {/* 5. Standalone Platform Administration Center (NEVER nested inside AppLayout) */}
            <Route element={<ProtectedRoute requireAnyScope requiredRoles={ADMIN_CENTER_ROLES} />}>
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
                  <Route path="career" element={<AdminRecruitmentPage />} />
                  <Route path="recruitment" element={<AdminRecruitmentPage />} />
                  <Route path="security" element={<AdminSecurityPage />} />
                  <Route path="sessions" element={<AdminSessionsPage />} />
                  <Route path="audit-logs" element={<AdminAuditLogsPage />} />
                  <Route path="integrations" element={<AdminIntegrationsPage />} />
                  <Route path="ai-usage" element={<AdminAiUsagePage />} />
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

            {/* 6. Standalone Scoped Institution Administration Portal (5 logical entries) */}
            <Route
              element={
                <ProtectedRoute
                  requireAnyScope
                  requiredRoles={[...PLATFORM_ADMIN_ROLES, 'INSTITUTION_ADMIN']}
                />
              }
            >
              <Route path="/institution-admin" element={<AdminLayout mode="institution" />}>
                <Route index element={<AdminInstitutionDetailPage defaultTab="overview" scopedPortal />} />
                <Route path="members" element={<AdminInstitutionDetailPage defaultTab="members" scopedPortal />} />
                <Route path="invitations" element={<AdminInstitutionDetailPage defaultTab="invitations" scopedPortal />} />
                <Route path="documents" element={<AdminInstitutionDetailPage defaultTab="documents" scopedPortal />} />
                <Route path="custom-fields" element={<AdminInstitutionDetailPage defaultTab="customFields" scopedPortal />} />
                <Route path="analytics" element={<AdminInstitutionDetailPage defaultTab="overview" scopedPortal />} />
                <Route path="settings" element={<AdminInstitutionDetailPage defaultTab="settings" scopedPortal />} />
              </Route>
            </Route>

            {/* 7. Standalone Recruiter Portal Shell (NEVER nested inside AppLayout or AdminLayout) */}
            <Route
              element={
                <ProtectedRoute
                  requireAnyScope
                  requiredRecruiterRoles={['RECRUITER', 'RECRUITER_ADMIN']}
                />
              }
            >
              <Route path="/recruiter" element={<RecruiterLayout />}>
                <Route index element={<RecruiterOverviewPage />} />
                <Route path="talent" element={<RecruiterTalentSearchPage />} />
                <Route path="talent/:candidateId" element={<RecruiterCandidateProfilePage />} />
                <Route path="saved" element={<RecruiterSavedCandidatesPage />} />
                <Route path="opportunities" element={<RecruiterOpportunitiesPage />} />
                <Route path="applications" element={<RecruiterApplicationsPage />} />
                <Route path="pipeline" element={<RecruiterPipelinePage />} />
                <Route path="ai-search" element={<RecruiterAiSearchPage />} />
                <Route path="organization" element={<RecruiterOrganizationPage />} />
                <Route path="settings" element={<RecruiterSettingsPage />} />
              </Route>
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
