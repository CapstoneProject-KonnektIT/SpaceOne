import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { learningAPI, userAPI, codingAPI } from '../services/api';

const DashboardPage = () => {
  const { user } = useAuth();

  const [memberships, setMemberships] = useState([]);
  const [courses, setCourses] = useState([]);
  const [codingProgress, setCodingProgress] = useState(null);
  const [featuredProblem, setFeaturedProblem] = useState(null);
  const [, setLoading] = useState(true);

  // Time-based greeting
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  };

  useEffect(() => {
    let isMounted = true;

    const fetchDashboardData = async () => {
      try {
        setLoading(true);

        const [membershipsRes, coursesRes, codingProgRes, problemsRes] = await Promise.allSettled([
          userAPI.getMyMemberships(),
          learningAPI.listCourses({ limit: 4 }),
          codingAPI.getMyProgress(),
          codingAPI.listProblems({ limit: 1 })
        ]);

        if (isMounted) {
          if (membershipsRes.status === 'fulfilled' && membershipsRes.value?.success) {
            const mData = membershipsRes.value.data;
            const mList = Array.isArray(mData)
              ? mData
              : Array.isArray(mData?.memberships)
              ? mData.memberships
              : [];
            setMemberships(mList);
          } else {
            setMemberships([]);
          }

          if (coursesRes.status === 'fulfilled' && coursesRes.value?.success) {
            const cData = coursesRes.value.data;
            const cList = Array.isArray(cData)
              ? cData
              : Array.isArray(cData?.courses)
              ? cData.courses
              : [];
            setCourses(cList);
          } else {
            setCourses([]);
          }

          if (codingProgRes.status === 'fulfilled' && codingProgRes.value?.success) {
            setCodingProgress(codingProgRes.value.data || null);
          }

          if (problemsRes.status === 'fulfilled' && problemsRes.value?.success) {
            const pList = problemsRes.value.data?.problems;
            if (Array.isArray(pList) && pList.length > 0) {
              setFeaturedProblem(pList[0]);
            }
          }
        }
      } catch (err) {
        console.error('Failed to load dashboard data:', err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchDashboardData();

    return () => {
      isMounted = false;
    };
  }, []);

  // Safe array guards
  const safeMemberships = Array.isArray(memberships) ? memberships : [];
  const safeCourses = Array.isArray(courses) ? courses : [];

  const activeMembership = safeMemberships.find((m) => m && m.status === 'ACTIVE');
  const institutionName =
    activeMembership?.institutionId?.name ||
    activeMembership?.institution?.name ||
    'Global SpaceOne Member';
  const membershipRole = activeMembership?.role ? ` (${activeMembership.role})` : '';

  // Fallback starter courses if DB has no courses yet
  const displayCourses = safeCourses.length > 0 ? safeCourses : [
    {
      _id: 'sample-1',
      title: 'Full Stack MERN Architecture & Scalability',
      category: 'Computer Science',
      level: 'INTERMEDIATE',
      isSample: true
    },
    {
      _id: 'sample-2',
      title: 'Competitive Programming & Algorithms 101',
      category: 'Algorithms',
      level: 'BEGINNER',
      isSample: true
    },
    {
      _id: 'sample-3',
      title: 'System Security, Auth Tokens & Identity',
      category: 'Security',
      level: 'ADVANCED',
      isSample: true
    }
  ];

  return (
    <div className="dashboard-root">
      {/* 1. Header Profile Banner (Module 1: Identity & Multi-Tenancy) */}
      <section className="dashboard-welcome-banner">
        <div className="welcome-profile-info">
          <div className="profile-avatar-large">
            {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
          </div>
          <div>
            <div className="greeting-row">
              <span className="greeting-text">{getGreeting()},</span>
              <h1 className="user-display-name">{user?.name || 'Developer'}</h1>
            </div>
            <div className="user-badges-strip">
              <span className="badge badge-role">{user?.platformRole || 'STUDENT'}</span>
              <span className="badge badge-institution">
                🏛 {institutionName} {membershipRole}
              </span>
              <span className="user-email-text">{user?.email || 'authenticated'}</span>
            </div>
          </div>
        </div>

        <div className="welcome-banner-actions">
          <Link to="/profile" className="btn-secondary btn-sm">
            ⚙ Profile Settings
          </Link>
          <Link to="/courses" className="btn-primary btn-sm">
            + Explore Content
          </Link>
        </div>
      </section>

      {/* 2. Platform 6-Module Metrics Strip */}
      <section className="dashboard-metrics-strip">
        <div className="metric-box">
          <div className="metric-icon">📚</div>
          <div className="metric-details">
            <span className="metric-value">{safeCourses.length > 0 ? safeCourses.length : 3}</span>
            <span className="metric-label">Courses Active</span>
          </div>
        </div>

        <div className="metric-box">
          <div className="metric-icon">⚡</div>
          <div className="metric-details">
            <span className="metric-value">
              {codingProgress ? codingProgress.totalSolved : 0}
            </span>
            <span className="metric-label">Problems Solved</span>
          </div>
        </div>

        <div className="metric-box">
          <div className="metric-icon">🚀</div>
          <div className="metric-details">
            <span className="metric-value">1</span>
            <span className="metric-label">Active Hackathon</span>
          </div>
        </div>

        <div className="metric-box">
          <div className="metric-icon">🏆</div>
          <div className="metric-details">
            <span className="metric-value">1,450</span>
            <span className="metric-label">Platform XP</span>
          </div>
        </div>
      </section>

      {/* 3. Main Functional Modules Grid */}
      <div className="dashboard-grid-layout">
        {/* Module 2: Learning & Assessments */}
        <div className="dashboard-card module-card-learning">
          <div className="card-header-row">
            <div className="card-title-group">
              <span className="card-mod-badge badge-m2">Module 02</span>
              <h3>Learning & Course Progress</h3>
            </div>
            <Link to="/courses" className="card-action-link">
              Catalogue →
            </Link>
          </div>

          <div className="card-body-content">
            <div className="enrolled-courses-list">
              {displayCourses.slice(0, 3).map((course, idx) => {
                const progressPct = idx === 0 ? 65 : idx === 1 ? 40 : 15;
                return (
                  <div key={course._id} className="dash-course-row">
                    <div className="dash-course-info">
                      <h4>{course.title}</h4>
                      <span className="dash-course-category">
                        {course.category} • {course.level}
                      </span>
                    </div>

                    <div className="dash-progress-box">
                      <div className="dash-bar-bg">
                        <div
                          className="dash-bar-fill"
                          style={{ width: `${progressPct}%` }}
                        ></div>
                      </div>
                      <span className="dash-progress-text">{progressPct}%</span>
                    </div>

                    <Link
                      to={course.isSample ? '/courses' : `/courses/${course._id}`}
                      className="btn-outline-sm"
                    >
                      {course.isSample ? 'View' : 'Resume'} →
                    </Link>
                  </div>
                );
              })}
            </div>

            <div className="upcoming-exams-box">
              <div className="exam-box-header">
                <span>⏱ Timed Assessments Available:</span>
                <Link to="/exams" className="link-text">
                  Exam Arena →
                </Link>
              </div>
              <p className="exam-hint">
                Take official assessments with automated grading and certificate eligibility.
              </p>
            </div>
          </div>
        </div>

        {/* Module 3: Coding & Competitive Programming */}
        <div className="dashboard-card module-card-coding">
          <div className="card-header-row">
            <div className="card-title-group">
              <span className="card-mod-badge badge-m3">Module 03</span>
              <h3>Coding Gym & Online Judge</h3>
            </div>
            <Link to="/coding" className="card-action-link">
              Problem Set →
            </Link>
          </div>

          <div className="card-body-content">
            <div className="daily-challenge-box">
              <div className="challenge-tag">
                {featuredProblem ? 'Featured Challenge' : 'Starter Challenge'}
              </div>
              <h4 className="challenge-title">
                {featuredProblem
                  ? featuredProblem.title
                  : 'Valid Parentheses & Bracket Matching'}
              </h4>
              <p className="challenge-desc">
                {featuredProblem?.description
                  ? `${featuredProblem.description.slice(0, 120)}${
                      featuredProblem.description.length > 120 ? '...' : ''
                    }`
                  : "Given a string s containing just characters '(', ')', '{', '}', '[' and ']', determine if the input string is valid."}
              </p>
              <div className="challenge-meta">
                <span className="badge badge-level badge-easy">
                  {featuredProblem?.difficulty || 'EASY'}
                </span>
                <span className="meta-acceptance">
                  Acceptance: {featuredProblem?.stats?.acceptanceRate ?? 0}%
                </span>
                <Link
                  to={
                    featuredProblem?.slug
                      ? `/coding/problems/${featuredProblem.slug}`
                      : '/coding'
                  }
                  className="btn-outline-sm"
                >
                  Solve →
                </Link>
              </div>
            </div>

            <div className="coding-stats-summary">
              <div className="stat-pill">
                <span className="dot dot-green"></span> Easy:{' '}
                <strong>{codingProgress?.solvedByDifficulty?.EASY ?? 0}</strong>
              </div>
              <div className="stat-pill">
                <span className="dot dot-amber"></span> Med:{' '}
                <strong>{codingProgress?.solvedByDifficulty?.MEDIUM ?? 0}</strong>
              </div>
              <div className="stat-pill">
                <span className="dot dot-red"></span> Hard:{' '}
                <strong>{codingProgress?.solvedByDifficulty?.HARD ?? 0}</strong>
              </div>
            </div>

            <div className="contest-announcement-pill">
              <Link to="/coding/progress" className="link-text">
                📊 View My Coding Submissions & Mastery Analytics →
              </Link>
            </div>
          </div>
        </div>

        {/* Module 4: Hackathons & Team Innovation */}
        <div className="dashboard-card module-card-hackathons">
          <div className="card-header-row">
            <div className="card-title-group">
              <span className="card-mod-badge badge-m4">Module 04</span>
              <h3>Hackathons & Project Teams</h3>
            </div>
            <span className="badge badge-purple">Registered</span>
          </div>

          <div className="card-body-content">
            <div className="hackathon-status-card">
              <h4>SpaceOne Campus Innovation Sprint 2026</h4>
              <p className="hackathon-sub">Theme: AI-Driven Campus Operating Systems</p>

              <div className="team-info-box">
                <span className="team-label">Team: <strong>CloudPioneers</strong></span>
                <span className="team-size">3 of 4 Members</span>
              </div>

              <div className="milestone-status">
                <span className="milestone-dot"></span>
                <span>Milestone 2: Prototype Architecture (Due Friday)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Module 5: Events & Campus Social */}
        <div className="dashboard-card module-card-social">
          <div className="card-header-row">
            <div className="card-title-group">
              <span className="card-mod-badge badge-m5">Module 05</span>
              <h3>Campus Discussions & Social Feed</h3>
            </div>
            <span className="badge badge-indigo">Community</span>
          </div>

          <div className="card-body-content">
            <div className="discussions-list">
              <div className="discussion-item">
                <span className="discussion-avatar">💬</span>
                <div className="discussion-details">
                  <h5>Best practices for state management in React 19?</h5>
                  <span className="discussion-author">Posted by @dev_sarah • 14 replies</span>
                </div>
              </div>

              <div className="discussion-item">
                <span className="discussion-avatar">📢</span>
                <div className="discussion-details">
                  <h5>Campus Career & Internship Fair this Wednesday</h5>
                  <span className="discussion-author">Placement Cell • Pinned</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Module 6: Gamification, Recognition & XP */}
        <div className="dashboard-card module-card-gamification full-width-card">
          <div className="card-header-row">
            <div className="card-title-group">
              <span className="card-mod-badge badge-m6">Module 06</span>
              <h3>Gamification, Badges & Verifiable Credentials</h3>
            </div>
            <span className="xp-tier-badge">Level 4 Innovator</span>
          </div>

          <div className="card-body-content">
            {/* XP Progress Bar */}
            <div className="xp-bar-container">
              <div className="xp-labels">
                <span>XP Progress to Level 5</span>
                <strong>1,450 / 2,000 XP</strong>
              </div>
              <div className="xp-track">
                <div className="xp-fill" style={{ width: '72.5%' }}></div>
              </div>
            </div>

            {/* Badges showcase */}
            <div className="badges-showcase-row">
              <div className="badge-showcase-item">
                <span className="badge-emoji">🎯</span>
                <span className="badge-name">First Lesson Completed</span>
              </div>
              <div className="badge-showcase-item">
                <span className="badge-emoji">⚡</span>
                <span className="badge-name">Rapid Solver</span>
              </div>
              <div className="badge-showcase-item">
                <span className="badge-emoji">🛡️</span>
                <span className="badge-name">Identity Verified</span>
              </div>
              <div className="badge-showcase-item">
                <span className="badge-emoji">🏅</span>
                <span className="badge-name">Assessment Honors</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
