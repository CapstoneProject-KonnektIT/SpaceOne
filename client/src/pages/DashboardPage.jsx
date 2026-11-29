import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import { PERMISSIONS } from '../constants/rbac';
import { learningAPI, userAPI, codingAPI } from '../services/api';

const DashboardPage = () => {
  const { user } = useAuth();
  const { hasPermission } = usePermission();
  const canCreateAssignment = hasPermission(PERMISSIONS.ASSIGNMENTS_CREATE);
  const [today] = useState(() => new Date());

  const [memberships, setMemberships] = useState([]);
  const [enrolledCourses, setEnrolledCourses] = useState([]);
  const [myAssignments, setMyAssignments] = useState([]);
  const [codingProgress, setCodingProgress] = useState(null);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Dynamic formatted date e.g. "Wed, Jan 29, 2025"
  const formattedDate = useMemo(() => {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }).format(today);
  }, [today]);

  useEffect(() => {
    let isMounted = true;

    const fetchDashboardRealData = async () => {
      try {
        setLoading(true);
        setError(null);

        // Fetch user memberships, published courses, assignments, coding progress, and exams in parallel
        const [membershipsRes, coursesRes, codingProgRes, examsRes, assignmentsRes] = await Promise.allSettled([
          userAPI.getMyMemberships(),
          learningAPI.listCourses({ limit: 8 }),
          codingAPI.getMyProgress(),
          learningAPI.listExams({ limit: 10 }),
          learningAPI.getMyAssignments()
        ]);

        if (!isMounted) return;

        if (assignmentsRes.status === 'fulfilled' && assignmentsRes.value?.success) {
          setMyAssignments(Array.isArray(assignmentsRes.value.data) ? assignmentsRes.value.data : []);
        }

        // 1. Real Memberships
        if (membershipsRes.status === 'fulfilled' && membershipsRes.value?.success) {
          const mData = membershipsRes.value.data;
          const mList = Array.isArray(mData)
            ? mData
            : Array.isArray(mData?.memberships)
            ? mData.memberships
            : [];
          setMemberships(mList);
        }

        // 2. Real Coding Progress
        if (codingProgRes.status === 'fulfilled' && codingProgRes.value?.success) {
          setCodingProgress(codingProgRes.value.data || null);
        }

        // 3. Real Assessments
        if (examsRes.status === 'fulfilled' && examsRes.value?.success) {
          const eData = examsRes.value.data;
          const eList = Array.isArray(eData)
            ? eData
            : Array.isArray(eData?.exams)
            ? eData.exams
            : [];
          setExams(eList);
        }

        // 4. Real Enrolled Courses & Real Progress Percentages
        if (coursesRes.status === 'fulfilled' && coursesRes.value?.success) {
          const rawCourses = Array.isArray(coursesRes.value.data)
            ? coursesRes.value.data
            : Array.isArray(coursesRes.value.data?.courses)
            ? coursesRes.value.data.courses
            : [];

          if (rawCourses.length > 0) {
            // Check real enrollment & progress for each course
            const progressChecks = await Promise.allSettled(
              rawCourses.map((c) => learningAPI.getMyProgress(c._id))
            );

            if (!isMounted) return;

            const enrolledList = [];
            progressChecks.forEach((res, idx) => {
              if (res.status === 'fulfilled' && res.value?.success && res.value.data) {
                const prog = res.value.data.progress;
                enrolledList.push({
                  ...rawCourses[idx],
                  progressPercent: Number(prog?.percent) || 0,
                  completedCount: prog?.completedLessonIds?.length || 0,
                  enrolledAt: res.value.data.enrollment?.enrolledAt
                });
              }
            });

            setEnrolledCourses(enrolledList);
          } else {
            setEnrolledCourses([]);
          }
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || 'Failed to load dashboard data');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchDashboardRealData();

    return () => {
      isMounted = false;
    };
  }, []);

  // Compute strictly REAL progress metrics based on database records
  const stats = useMemo(() => {
    const totalSolved = codingProgress?.totalSolved || 0;
    // 20 problems in official bank
    const codingPct = Math.min(100, Math.round((totalSolved / 20) * 100));

    // Real enrolled courses count and average progress
    const totalEnrolled = enrolledCourses.length;
    let learningPct = 0;
    if (totalEnrolled > 0) {
      const sumPercent = enrolledCourses.reduce(
        (acc, c) => acc + (Number(c.progressPercent) || 0),
        0
      );
      learningPct = Math.round(sumPercent / totalEnrolled);
    }

    // Assessments available
    const totalExams = exams.length;
    const assessmentPct = 0; // Completed exams calculation when attempts API returns results

    // Real participation based on verified activity submissions
    const totalSubmissions = codingProgress?.totalSubmissions || 0;
    const participationPct = totalSubmissions > 0
      ? Math.min(100, Math.round((totalSubmissions * 10) + (totalEnrolled * 15)))
      : 0;

    // Overall weighted calculation based strictly on real activity
    const components = [];
    if (totalSolved > 0) components.push({ val: codingPct, w: 0.5 });
    if (totalEnrolled > 0) components.push({ val: learningPct, w: 0.5 });

    let overallPct = 0;
    if (components.length > 0) {
      const totalWeight = components.reduce((sum, c) => sum + c.w, 0);
      overallPct = Math.round(
        components.reduce((sum, c) => sum + c.val * c.w, 0) / totalWeight
      );
    }

    return {
      totalSolved,
      totalEnrolled,
      totalExams,
      totalSubmissions,
      codingPct,
      learningPct,
      assessmentPct,
      participationPct,
      overallPct: Math.max(overallPct, 0)
    };
  }, [codingProgress, enrolledCourses, exams]);

  const activeMembership = memberships.find((m) => m && m.status === 'ACTIVE');
  const institutionName =
    activeMembership?.institutionId?.name ||
    activeMembership?.institution?.name ||
    '';

  // SVG Circular progress math
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (stats.overallPct / 100) * circumference;

  return (
    <div className="dash-container">
      {/* 1. Header Welcome Strip */}
      <section className="dash-header-strip">
        <div className="dash-welcome-meta">
          <h1 className="dash-welcome-title">
            Welcome back, {user?.name || 'Developer'} 👋
          </h1>
          <p className="dash-welcome-subtitle">
            Continue learning, practice coding, take assessments and build your career.
            {institutionName && (
              <span className="dash-institution-pill">
                🏛 {institutionName}
              </span>
            )}
          </p>
        </div>

        <div className="dash-header-date-badge">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
          <span>{formattedDate}</span>
        </div>
      </section>

      {user && user.isEmailVerified === false && (
        <div
          className="banner"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            marginBottom: '1rem',
            backgroundColor: '#FFFBEB',
            border: '1px solid #FDE68A',
            color: '#92400E',
            padding: '0.85rem 1.15rem',
            borderRadius: '12px'
          }}
        >
          <span>
            Please verify your email address (<strong>{user.email}</strong>) using the 6-digit OTP sent to your inbox.
          </span>
          <Link
            to={`/verify-email?email=${encodeURIComponent(user.email || '')}`}
            className="btn btn-primary"
            style={{ whiteSpace: 'nowrap' }}
          >
            Verify Email →
          </Link>
        </div>
      )}

      {error && (
        <div className="dash-alert-error">
          <span>{error}</span>
        </div>
      )}

      {/* 2. Four Stat Cards Strip */}
      <section className="dash-stat-cards-grid">
        {/* Card 1: Courses in Progress */}
        <div className="dash-stat-card">
          <div className="dash-stat-icon-box stat-icon-blue">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            </svg>
          </div>
          <div className="dash-stat-info">
            <span className="dash-stat-number">{stats.totalEnrolled}</span>
            <span className="dash-stat-label">Courses In Progress</span>
          </div>
        </div>

        {/* Card 2: Problems Solved */}
        <div className="dash-stat-card">
          <div className="dash-stat-icon-box stat-icon-mint">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          </div>
          <div className="dash-stat-info">
            <div className="dash-stat-num-row">
              <span className="dash-stat-number">{stats.totalSolved}</span>
              {stats.totalSolved > 0 && (
                <span className="dash-stat-sub-pill">
                  ▲ {stats.totalSolved} solved
                </span>
              )}
            </div>
            <span className="dash-stat-label">Problems Solved</span>
          </div>
        </div>

        {/* Card 3: Assessments Available */}
        <div className="dash-stat-card">
          <div className="dash-stat-icon-box stat-icon-purple">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
              <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
              <polyline points="9 13 11 15 15 10" />
            </svg>
          </div>
          <div className="dash-stat-info">
            <span className="dash-stat-number">{stats.totalExams}</span>
            <span className="dash-stat-label">Assessments Available</span>
          </div>
        </div>

        {/* Card 4: Events / Hackathons (Module 5 - Verified Coming Soon) */}
        <div className="dash-stat-card">
          <div className="dash-stat-icon-box stat-icon-pink">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
          </div>
          <div className="dash-stat-info">
            <div className="dash-stat-num-row">
              <span className="dash-stat-number">—</span>
              <span className="dash-soon-pill">Coming Soon</span>
            </div>
            <span className="dash-stat-label">Hackathons & Events</span>
          </div>
        </div>
      </section>

      {/* 3. Main Two-Column Layout */}
      <section className="dash-two-col-layout">
        {/* Left Column: Continue Learning */}
        <div className="dash-card-panel dash-col-learning">
          <div className="dash-panel-header">
            <h2 className="dash-panel-title">Continue Learning</h2>
            <Link to="/courses" className="dash-view-all-link">
              View All →
            </Link>
          </div>

          <div className="dash-panel-body">
            {loading ? (
              <div className="dash-loading-placeholder">
                <span className="dash-spinner" />
                <p>Loading course enrollments...</p>
              </div>
            ) : enrolledCourses.length === 0 ? (
              <div className="dash-empty-learning">
                <div className="dash-empty-icon">📖</div>
                <h4>No courses enrolled yet</h4>
                <p>Browse the course catalogue to enroll in Computer Science, Full Stack, and Algorithm tracks.</p>
                <Link to="/courses" className="dash-primary-btn">
                  Explore Course Catalogue
                </Link>
              </div>
            ) : (
              <div className="dash-courses-list">
                {enrolledCourses.slice(0, 3).map((course, idx) => {
                  const moduleLabel =
                    course.modules?.[0]?.title ||
                    `${course.category || 'Computer Science'} • ${course.level || 'BEGINNER'}`;

                  return (
                    <div key={course._id} className="dash-course-item">
                      {/* Gradient Course Icon / Thumbnail */}
                      <div className={`dash-course-thumb thumb-grad-${(idx % 3) + 1}`}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2">
                          <polygon points="12 2 2 7 12 12 22 7 12 2" />
                          <polyline points="2 17 12 22 22 17" />
                          <polyline points="2 12 12 17 22 12" />
                        </svg>
                      </div>

                      {/* Course Details & Progress */}
                      <div className="dash-course-details">
                        <div className="dash-course-meta-top">
                          <h4 className="dash-course-name">{course.title}</h4>
                          <span className="dash-course-pct">{course.progressPercent}%</span>
                        </div>
                        <p className="dash-course-sub">{moduleLabel}</p>

                        <div className="dash-progress-track">
                          <div
                            className="dash-progress-fill"
                            style={{ width: `${course.progressPercent}%` }}
                          />
                        </div>
                      </div>

                      {/* Resume / Play Button */}
                      <Link
                        to={`/courses/${course._id}/learn`}
                        className="dash-course-play-btn"
                        title={`Resume ${course.title}`}
                        aria-label={`Resume ${course.title}`}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                          <polygon points="5 3 19 12 5 21 5 3" />
                        </svg>
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Your Progress (Real-time SVG Doughnut & Breakdown) */}
        <div className="dash-card-panel dash-col-progress">
          <div className="dash-panel-header">
            <h2 className="dash-panel-title">Your Progress</h2>
          </div>

          <div className="dash-panel-body dash-progress-panel-body">
            {/* Circular Progress Ring */}
            <div className="dash-doughnut-wrapper">
              <svg className="dash-doughnut-svg" width="130" height="130" viewBox="0 0 130 130">
                {/* Background Ring */}
                <circle
                  cx="65"
                  cy="65"
                  r={radius}
                  fill="transparent"
                  stroke="#EAEAFF"
                  strokeWidth="11"
                />
                {/* Active Progress Ring */}
                <circle
                  cx="65"
                  cy="65"
                  r={radius}
                  fill="transparent"
                  stroke="url(#dashDoughnutGradient)"
                  strokeWidth="11"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  transform="rotate(-90 65 65)"
                  style={{ transition: 'strokeDashoffset 0.8s cubic-bezier(0.16, 1, 0.3, 1)' }}
                />
                <defs>
                  <linearGradient id="dashDoughnutGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#815CF4" />
                    <stop offset="100%" stopColor="#6338E8" />
                  </linearGradient>
                </defs>
              </svg>

              <div className="dash-doughnut-center">
                <span className="dash-center-number">{stats.overallPct}%</span>
                <span className="dash-center-label">Overall</span>
              </div>
            </div>

            {/* Breakdown Legend */}
            <div className="dash-legend-list">
              <div className="dash-legend-row">
                <div className="dash-legend-label">
                  <span className="dash-legend-dot dot-purple" />
                  <span>Learning</span>
                </div>
                <span className="dash-legend-value">{stats.learningPct}%</span>
              </div>

              <div className="dash-legend-row">
                <div className="dash-legend-label">
                  <span className="dash-legend-dot dot-mint" />
                  <span>Coding</span>
                </div>
                <span className="dash-legend-value">{stats.codingPct}%</span>
              </div>

              <div className="dash-legend-row">
                <div className="dash-legend-label">
                  <span className="dash-legend-dot dot-amber" />
                  <span>Assessments</span>
                </div>
                <span className="dash-legend-value">{stats.assessmentPct}%</span>
              </div>

              <div className="dash-legend-row">
                <div className="dash-legend-label">
                  <span className="dash-legend-dot dot-blue" />
                  <span>Participation</span>
                </div>
                <span className="dash-legend-value">{stats.participationPct}%</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. My Assignments Strip */}
      <section className="dash-card-panel" style={{ marginTop: '1.25rem' }}>
        <div className="dash-panel-header">
          <h2 className="dash-panel-title">Assignments</h2>
          <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
            {canCreateAssignment && (
              <Link to="/assignments/create" className="btn-primary" style={{ padding: '0.4rem 0.85rem', fontSize: '0.82rem' }}>
                + Create Assignment
              </Link>
            )}
            <Link to="/courses" className="dash-view-all-link">
              Courses →
            </Link>
          </div>
        </div>
        <div className="dash-panel-body">
          {myAssignments.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              No published assignments assigned to your enrolled courses right now.
            </p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.85rem' }}>
              {myAssignments.slice(0, 6).map((ass) => (
                <Link
                  key={ass._id}
                  to={`/assignments/${ass._id}`}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                    padding: '0.9rem',
                    borderRadius: '12px',
                    border: '1px solid var(--border-color)',
                    textDecoration: 'none',
                    color: 'inherit'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <strong style={{ fontSize: '0.92rem' }}>{ass.title}</strong>
                    <span className="badge" style={{ fontSize: '0.7rem' }}>
                      {ass.mySubmission ? 'Submitted' : ass.status === 'cancelled' ? 'Cancelled' : 'Pending'}
                    </span>
                  </div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    {ass.courseId?.title || 'Course'} • Max {ass.maxScore} pts
                  </span>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Due: {new Date(ass.dueAt).toLocaleString()}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default DashboardPage;
