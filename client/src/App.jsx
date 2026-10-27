import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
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

import './App.css';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="spaceone-app">
          <Navbar />
          <main className="main-content">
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

              {/* Protected Learner & Instructor Routes */}
              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/profile" element={<ProfilePage />} />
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
          </main>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
