import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import ProtectedRoute from './components/ProtectedRoute';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProfilePage from './pages/ProfilePage';
import DashboardPage from './pages/DashboardPage';

// Module 2: Learning & Assessment Pages
import CoursesPage from './pages/learning/CoursesPage';
import CourseDetailPage from './pages/learning/CourseDetailPage';
import CoursePlayerPage from './pages/learning/CoursePlayerPage';
import CourseBuilderPage from './pages/learning/CourseBuilderPage';
import AssignmentDetailPage from './pages/learning/AssignmentDetailPage';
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

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppLayout>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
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
              <Route path="/assignments/:assignmentId" element={<AssignmentDetailPage />} />
              <Route path="/exams/:examId/take" element={<ExamPlayerPage />} />
              <Route path="/coding/problems/new" element={<ProblemBuilderPage />} />
              <Route path="/coding/problems/:problemId/edit" element={<ProblemBuilderPage />} />
              <Route path="/coding/progress" element={<CodingProgressPage />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppLayout>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
