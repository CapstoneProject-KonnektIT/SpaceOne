import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import AdminLayout from './layouts/AdminLayout';
import RecruiterLayout from './layouts/RecruiterLayout';
import { AuthLayout, FocusLayout, PublicLayout } from './layouts/ShellLayouts';
import ProtectedRoute from './components/ProtectedRoute';
import { PERMISSIONS } from './constants/rbac';
import LandingPage from './pages/landing/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import SetupAccountPage from './pages/SetupAccountPage';
import OrganizationApplyPage from './pages/OrganizationApplyPage';
import EmployerRegisterPage from './pages/EmployerRegisterPage';
import AcceptEmployerInvitePage from './pages/AcceptEmployerInvitePage';
import ProfilePage from './pages/ProfilePage';
import NotificationsPage from './pages/NotificationsPage';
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
import AdminOrgApplicationsPage from './pages/admin/AdminOrgApplicationsPage';
import AdminGlobalDataPage from './pages/admin/AdminGlobalDataPage';
import AdminMembershipsPage from './pages/admin/AdminMembershipsPage';
import AdminDocumentsPage from './pages/admin/AdminDocumentsPage';
import AdminRecruitmentPage from './pages/admin/AdminRecruitmentPage';
import {
  AdminLearningPage,
  AdminAssessmentsPage,
  AdminCodingPage,
  AdminCodingQuotaPage,
  AdminCommunityPage,
  AdminHackathonsPage
} from './pages/admin/AdminModulesPages';

// Recruitment & Talent Marketplace Pages
import RecruiterOnboardingPage from './pages/recruitment/RecruiterOnboardingPage';
import RecruiterOverviewPage from './pages/recruitment/RecruiterOverviewPage';
import RecruiterTalentSearchPage from './pages/recruitment/RecruiterTalentSearchPage';
import RecruiterCandidateProfilePage from './pages/recruitment/RecruiterCandidateProfilePage';
import RecruiterSavedCandidatesPage from './pages/recruitment/RecruiterSavedCandidatesPage';
import RecruiterOpportunitiesPage from './pages/recruitment/RecruiterOpportunitiesPage';
import RecruiterApplicationsPage from './pages/recruitment/RecruiterApplicationsPage';
import RecruiterPipelinePage from './pages/recruitment/RecruiterPipelinePage';
import RecruiterAiSearchPage from './pages/recruitment/RecruiterAiSearchPage';
import RecruiterOrganizationPage from './pages/recruitment/RecruiterOrganizationPage';
import RecruiterSettingsPage from './pages/recruitment/RecruiterSettingsPage';
import CareerOpportunitiesPage from './pages/recruitment/CareerOpportunitiesPage';
import MyApplicationsPage from './pages/recruitment/MyApplicationsPage';
import RecruiterInvitationsPage from './pages/recruitment/RecruiterInvitationsPage';
import CareerVisibilityPage from './pages/recruitment/CareerVisibilityPage';
import { AdminSecurityPage, AdminSessionsPage } from './pages/admin/AdminSecurityPages';
import AdminAuditLogsPage from './pages/admin/AdminAuditLogsPage';
import { AdminIntegrationsPage, AdminSettingsPage } from './pages/admin/AdminConfigPages';
import AdminAiUsagePage from './pages/admin/AdminAiUsagePage';
import SpaceOneIntelligencePage from './pages/ai/SpaceOneIntelligencePage';

// Module 2: Learning & Assessment Pages
import CoursesPage from './pages/learning/CoursesPage';
import CourseDetailPage from './pages/learning/CourseDetailPage';
import CoursePlayerPage from './pages/learning/CoursePlayerPage';
import CourseBuilderPage from './pages/learning/CourseBuilderPage';
import AssignmentDetailPage from './pages/learning/AssignmentDetailPage';
import AssignmentCreatePage from './pages/learning/AssignmentCreatePage';
import ExamsListPage from './pages/learning/ExamsListPage';
import ExamPlayerPage from './pages/learning/ExamPlayerPage';
import ExamBuilderPage from './pages/learning/ExamBuilderPage';

// Module 3: Coding & Competitive Programming Pages
import ProblemsPage from './pages/coding/ProblemsPage';
import ProblemWorkspacePage from './pages/coding/ProblemWorkspacePage';
import ProblemBuilderPage from './pages/coding/ProblemBuilderPage';
import CodingProgressPage from './pages/coding/CodingProgressPage';

// Modules 4, 5, 6: Future Capabilities & Career Passport
import HackathonsPage from './pages/HackathonsPage';
import CommunityPage from './pages/CommunityPage';
import CareerPassportPage from './pages/CareerPassportPage';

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
          <Routes>
            {/* 1. Public Marketing Shell */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
            </Route>

            {/* 2. Clean Authentication & Status Shell */}
            <Route element={<AuthLayout />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/setup-account" element={<SetupAccountPage />} />
              <Route path="/organizations/apply" element={<OrganizationApplyPage />} />
              <Route path="/employer/register" element={<EmployerRegisterPage />} />
              <Route path="/employer/invitations/accept" element={<AcceptEmployerInvitePage />} />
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
                <Route path="/notifications" element={<NotificationsPage />} />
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
                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[
                        PERMISSIONS.RECRUITMENT_ACCESS,
                        PERMISSIONS.RECRUITMENT_MANAGE_ALL,
                        PERMISSIONS.RECRUITER_ORGANIZATION_UPDATE
                      ]}
                    />
                  }
                >
                  <Route path="/recruiter/onboarding" element={<RecruiterOnboardingPage />} />
                </Route>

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
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[
                        PERMISSIONS.ASSESSMENTS_CREATE,
                        PERMISSIONS.ASSESSMENTS_UPDATE,
                        PERMISSIONS.ASSESSMENTS_MANAGE_QUESTION_BANK
                      ]}
                    />
                  }
                >
                  <Route path="/exams/studio" element={<ExamBuilderPage />} />
                  <Route path="/exams/:examId/edit" element={<ExamBuilderPage />} />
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
                  <Route path="recruitment" element={<AdminRecruitmentPage />} />
                  <Route path="security" element={<AdminSecurityPage />} />
                  <Route path="sessions" element={<AdminSessionsPage />} />
                  <Route path="audit-logs" element={<AdminAuditLogsPage />} />
                  <Route path="integrations" element={<AdminIntegrationsPage />} />
                  <Route path="ai-usage" element={<AdminAiUsagePage />} />
                </Route>

                <Route element={<ProtectedRoute requiredPlatformRoles={PLATFORM_ADMIN_ROLES} />}>
                  <Route path="organization-applications" element={<AdminOrgApplicationsPage />} />
                  <Route path="coding/quota" element={<AdminCodingQuotaPage />} />
                  <Route path="settings" element={<AdminSettingsPage />} />
                </Route>

                <Route element={<ProtectedRoute requiredPlatformRoles={['PLATFORM_SUPER_ADMIN']} />}>
                  <Route path="data" element={<AdminGlobalDataPage />} />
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

            {/* 6. Standalone Scoped Institution Administration Portal */}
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
                <Route path="departments" element={<AdminInstitutionDetailPage defaultTab="departments" scopedPortal />} />
                <Route path="invitations" element={<AdminInstitutionDetailPage defaultTab="invitations" scopedPortal />} />
                <Route path="analytics" element={<AdminInstitutionDetailPage defaultTab="overview" scopedPortal />} />
                <Route path="settings" element={<AdminInstitutionDetailPage defaultTab="settings" scopedPortal />} />
              </Route>
            </Route>

            {/* 7. Standalone Recruiter & Placement Portal Shell (NEVER nested inside AppLayout or AdminLayout) */}
            <Route
              element={
                <ProtectedRoute
                  requireAnyScope
                  requiredPermissions={[
                    PERMISSIONS.RECRUITMENT_ACCESS,
                    PERMISSIONS.RECRUITMENT_MANAGE_ALL,
                    PERMISSIONS.RECRUITER_ORGANIZATION_READ
                  ]}
                />
              }
            >
              <Route path="/recruiter" element={<RecruiterLayout />}>
                <Route index element={<RecruiterOverviewPage />} />
                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[
                        PERMISSIONS.RECRUITER_CANDIDATES_SEARCH,
                        PERMISSIONS.CAREER_VIEW_TALENT_POOL,
                        PERMISSIONS.RECRUITMENT_MANAGE_ALL
                      ]}
                    />
                  }
                >
                  <Route path="talent" element={<RecruiterTalentSearchPage />} />
                  <Route path="talent/:candidateId" element={<RecruiterCandidateProfilePage />} />
                </Route>
                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[
                        PERMISSIONS.RECRUITER_CANDIDATES_SAVE,
                        PERMISSIONS.RECRUITMENT_MANAGE_ALL
                      ]}
                    />
                  }
                >
                  <Route path="saved" element={<RecruiterSavedCandidatesPage />} />
                </Route>
                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[
                        PERMISSIONS.RECRUITMENT_VIEW,
                        PERMISSIONS.RECRUITER_OPPORTUNITIES_READ,
                        PERMISSIONS.RECRUITMENT_MANAGE_ALL
                      ]}
                    />
                  }
                >
                  <Route path="opportunities" element={<RecruiterOpportunitiesPage />} />
                </Route>
                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[
                        PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS,
                        PERMISSIONS.RECRUITER_APPLICATIONS_READ,
                        PERMISSIONS.RECRUITMENT_MANAGE_ALL
                      ]}
                    />
                  }
                >
                  <Route path="applications" element={<RecruiterApplicationsPage />} />
                </Route>
                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[
                        PERMISSIONS.RECRUITER_PIPELINE_MANAGE,
                        PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS,
                        PERMISSIONS.RECRUITMENT_MANAGE_ALL
                      ]}
                    />
                  }
                >
                  <Route path="pipeline" element={<RecruiterPipelinePage />} />
                </Route>
                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[
                        PERMISSIONS.RECRUITER_AI_SEARCH,
                        PERMISSIONS.AI_RECRUITER_INTELLIGENCE,
                        PERMISSIONS.RECRUITMENT_MANAGE_ALL
                      ]}
                    />
                  }
                >
                  <Route path="ai-search" element={<RecruiterAiSearchPage />} />
                </Route>
                <Route
                  element={
                    <ProtectedRoute
                      requireAnyScope
                      requiredPermissions={[
                        PERMISSIONS.EMPLOYER_ORGANIZATION_VIEW,
                        PERMISSIONS.EMPLOYER_TEAM_VIEW,
                        PERMISSIONS.RECRUITMENT_MANAGE_ALL
                      ]}
                    />
                  }
                >
                  <Route path="organization" element={<RecruiterOrganizationPage />} />
                  <Route path="settings" element={<RecruiterSettingsPage />} />
                </Route>
              </Route>
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
