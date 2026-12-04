import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Code2,
  ClipboardList,
  Award,
  Plus,
  ArrowRight,
  Building2,
  ShieldCheck,
  FileCheck2,
  Layers,
  Clock,
  CheckCircle2,
  PlayCircle,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRole } from '../hooks/useRole';
import { usePermission } from '../hooks/usePermission';
import { INSTITUTION_ROLES, PERMISSIONS } from '../constants/rbac';
import { learningAPI, userAPI, codingAPI } from '../services/api';
import { formatDate, formatStatusLabel, getWelcomeName, resolveDisplayRole } from '../utils/formatters';
import StatCard from '../components/ui/StatCard';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import LoadingState from '../components/ui/LoadingState';

const DashboardPage = () => {
  const navigate = useNavigate();
  const { user, activeInstitutionId } = useAuth();
  const {
    accountType,
    canonicalPlatformRole,
    institutionScopes,
    isPlatformPrivileged,
    hasInstitutionRole
  } = useRole();
  const { hasPermission } = usePermission();

  const canCreateCourse = hasPermission(PERMISSIONS.LEARNING_CREATE_COURSE);
  const canCreateAssignment = hasPermission(PERMISSIONS.ASSIGNMENTS_CREATE);
  const isTeacherRole =
    hasInstitutionRole([INSTITUTION_ROLES.INSTITUTION_TEACHER]) ||
    institutionScopes.some((s) => s.role === INSTITUTION_ROLES.INSTITUTION_TEACHER);
  const isInstAdminOrMod = institutionScopes.some(
    (s) =>
      s.role === INSTITUTION_ROLES.INSTITUTION_ADMIN ||
      s.role === INSTITUTION_ROLES.INSTITUTION_MODERATOR
  );
  const canManageLearning = canCreateCourse || canCreateAssignment || isTeacherRole || isInstAdminOrMod || isPlatformPrivileged;

  const [viewMode, setViewMode] = useState(
    isTeacherRole && !isPlatformPrivileged ? 'teacher' : 'learner'
  );
  const [memberships, setMemberships] = useState([]);
  const [allCourses, setAllCourses] = useState([]);
  const [enrolledCourses, setEnrolledCourses] = useState([]);
  const [myAssignments, setMyAssignments] = useState([]);
  const [managedAssignments, setManagedAssignments] = useState([]);
  const [codingProgress, setCodingProgress] = useState(null);
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [aiPrompt, setAiPrompt] = useState('');

  const handleQuickPromptSubmit = (e) => {
    e.preventDefault();
    const q = aiPrompt.trim();
    navigate(q ? `/intelligence?prompt=${encodeURIComponent(q)}` : '/intelligence');
  };

  useEffect(() => {
    let isMounted = true;

    const fetchDashboardRealData = async () => {
      try {
        setLoading(true);
        setError(null);

        const requests = [
          userAPI.getMyMemberships(),
          learningAPI.listCourses({ limit: 12 }),
          codingAPI.getMyProgress(),
          learningAPI.listExams({ limit: 8 }),
          learningAPI.getMyAssignments(),
          canManageLearning
            ? learningAPI.getManagedAssignments({ limit: 8 }).catch(() => ({ success: false, data: [] }))
            : Promise.resolve({ success: false, data: [] })
        ];

        const [
          membershipsRes,
          coursesRes,
          codingProgRes,
          examsRes,
          assignmentsRes,
          managedAssignRes
        ] = await Promise.allSettled(requests);

        if (!isMounted) return;

        if (assignmentsRes.status === 'fulfilled' && assignmentsRes.value?.success) {
          const list = Array.isArray(assignmentsRes.value.data)
            ? assignmentsRes.value.data
            : assignmentsRes.value.data?.assignments || [];
          setMyAssignments(list);
        }

        if (managedAssignRes.status === 'fulfilled' && managedAssignRes.value?.success) {
          const mAssign = managedAssignRes.value.data;
          setManagedAssignments(
            Array.isArray(mAssign) ? mAssign : mAssign?.assignments || []
          );
        }

        if (membershipsRes.status === 'fulfilled' && membershipsRes.value?.success) {
          const mData = membershipsRes.value.data;
          const mList = Array.isArray(mData)
            ? mData
            : Array.isArray(mData?.memberships)
            ? mData.memberships
            : [];
          setMemberships(mList);
        }

        if (codingProgRes.status === 'fulfilled' && codingProgRes.value?.success) {
          setCodingProgress(codingProgRes.value.data || null);
        }

        if (examsRes.status === 'fulfilled' && examsRes.value?.success) {
          const eData = examsRes.value.data;
          const eList = Array.isArray(eData)
            ? eData
            : Array.isArray(eData?.exams)
            ? eData.exams
            : [];
          setExams(eList);
        }

        if (coursesRes.status === 'fulfilled' && coursesRes.value?.success) {
          const rawCourses = Array.isArray(coursesRes.value.data)
            ? coursesRes.value.data
            : Array.isArray(coursesRes.value.data?.courses)
            ? coursesRes.value.data.courses
            : [];
          setAllCourses(rawCourses);

          const enrolledList = rawCourses
            .filter((c) => Boolean(c.myProgress?.enrolled))
            .map((c) => ({
              ...c,
              progressPercent: Number(c.myProgress?.percent) || 0,
              completedCount: Number(c.myProgress?.completedCount) || 0,
              enrolledAt: c.myProgress?.enrolledAt || null
            }));
          setEnrolledCourses(enrolledList);
        }
      } catch (err) {
        if (isMounted) {
          setError(err.message || 'Failed to load dashboard data');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchDashboardRealData();
    return () => {
      isMounted = false;
    };
  }, [canManageLearning]);

  const authoredCourses = useMemo(() => {
    const uid = String(user?._id || user?.id || '');
    if (!uid) return [];
    return allCourses.filter((c) => {
      const owner = String(c.ownerId?._id || c.ownerId || '');
      const instructors = Array.isArray(c.instructors)
        ? c.instructors.map((i) => String(i?._id || i || ''))
        : [];
      return owner === uid || instructors.includes(uid);
    });
  }, [allCourses, user]);

  const stats = useMemo(() => {
    const totalSolved = codingProgress?.totalSolved || 0;
    const totalSubmissions = codingProgress?.totalSubmissions || 0;
    const diff = codingProgress?.difficultyBreakdown || {};
    const solvedDetail =
      totalSolved > 0
        ? `Easy ${diff.EASY || 0} • Med ${diff.MEDIUM || 0} • Hard ${diff.HARD || 0}`
        : 'Start solving in Coding Arena';

    const totalEnrolled = enrolledCourses.length;
    const avgLearningPct =
      totalEnrolled > 0
        ? Math.round(
            enrolledCourses.reduce((acc, c) => acc + (Number(c.progressPercent) || 0), 0) /
              totalEnrolled
          )
        : 0;

    const pendingAssignments = myAssignments.filter(
      (a) => !a.mySubmission && a.status === 'published'
    ).length;

    return {
      totalSolved,
      totalSubmissions,
      solvedDetail,
      totalEnrolled,
      avgLearningPct,
      totalExams: exams.length,
      pendingAssignments
    };
  }, [codingProgress, enrolledCourses, exams, myAssignments]);

  const activeMembership = memberships.find((m) => m && m.status === 'ACTIVE');
  const institutionName =
    activeMembership?.institutionId?.name ||
    activeMembership?.institution?.name ||
    institutionScopes?.[0]?.institutionName ||
    '';

  const displayRole = resolveDisplayRole({
    canonicalPlatformRole,
    accountType,
    institutionScopes,
    activeInstitutionId
  });

  const firstName = getWelcomeName(user?.name);

  return (
    <div className="dash-container">
      {/* Admin / Institution Portal Quick-Access Banner */}
      {(isPlatformPrivileged || isInstAdminOrMod) && (
        <div
          className="card"
          style={{
            padding: '0.9rem 1.15rem',
            marginBottom: '1.15rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.85rem',
            flexWrap: 'wrap',
            background: 'var(--color-primary-light)',
            borderColor: 'var(--color-primary)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            {isPlatformPrivileged ? (
              <ShieldCheck size={18} style={{ color: 'var(--color-primary)' }} />
            ) : (
              <Building2 size={18} style={{ color: 'var(--color-primary)' }} />
            )}
            <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-text-primary)' }}>
              {isPlatformPrivileged
                ? 'Platform governance access enabled — open the Administration Center for platform analytics and moderation.'
                : 'Institution management access enabled — open the Institution Portal to manage members and documents.'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {isPlatformPrivileged && (
              <Link to="/admin" className="btn btn-primary btn-sm">
                Platform Admin Center
                <ArrowRight size={14} />
              </Link>
            )}
            {isInstAdminOrMod && (
              <Link to="/institution" className="btn btn-outline btn-sm">
                Institution Portal
                <ArrowRight size={14} />
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Workspace Header */}
      <section className="dash-header-strip">
        <div className="dash-welcome-meta">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <h1 className="dash-welcome-title" style={{ margin: 0 }}>
              Welcome back, {firstName}
            </h1>
            <span className="status-badge status-primary">{displayRole}</span>
            {institutionName && <StatusBadge status="ACTIVE" label={institutionName} />}
            {user && user.isEmailVerified === false && (
              <Link to="/verify-email" state={{ email: user.email || '' }}>
                <StatusBadge status="PENDING" label="Verify Email" />
              </Link>
            )}
          </div>
          <p className="dash-welcome-subtitle" style={{ marginTop: '0.3rem' }}>
            {viewMode === 'teacher'
              ? 'Manage your authored courses, published assignments, and student evaluation queues.'
              : 'Track active courses, assignments, assessments, and coding problem solutions.'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {canManageLearning && (
            <div className="so-tabs-strip" role="tablist" aria-label="Dashboard perspective">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'learner'}
                className={`so-tab-btn ${viewMode === 'learner' ? 'active' : ''}`}
                onClick={() => setViewMode('learner')}
              >
                My Learning
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'teacher'}
                className={`so-tab-btn ${viewMode === 'teacher' ? 'active' : ''}`}
                onClick={() => setViewMode('teacher')}
              >
                Teaching Studio
              </button>
            </div>
          )}

          {viewMode === 'teacher' ? (
            <>
              {canCreateCourse && (
                <Link to="/courses/create" className="btn btn-outline btn-sm">
                  <Plus size={15} />
                  <span>New Course</span>
                </Link>
              )}
              {canCreateAssignment && (
                <Link to="/assignments/create" className="btn btn-primary btn-sm">
                  <Plus size={15} />
                  <span>New Assignment</span>
                </Link>
              )}
            </>
          ) : (
            <>
              <Link to="/passport" className="btn btn-outline btn-sm">
                <Award size={15} />
                <span>Career Passport</span>
              </Link>
              <Link to="/coding" className="btn btn-primary btn-sm">
                <Code2 size={15} />
                <span>Practice Coding</span>
              </Link>
            </>
          )}
        </div>
      </section>

      {error && (
        <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
          {error}
        </div>
      )}

      {loading ? (
        <LoadingState message="Loading your SpaceOne workspace..." />
      ) : viewMode === 'teacher' ? (
        /* ================= TEACHER / AUTHORING WORKSPACE ================= */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section className="dash-stat-cards-grid">
            <StatCard
              label="Authored Courses"
              value={authoredCourses.length}
              subtitle={`${authoredCourses.filter((c) => c.status === 'published').length} published`}
              icon={BookOpen}
            />
            <StatCard
              label="Managed Assignments"
              value={managedAssignments.length}
              subtitle={`${managedAssignments.filter((a) => a.status === 'published').length} active`}
              icon={ClipboardList}
            />
            <StatCard
              label="Available Exams"
              value={exams.length}
              subtitle="Across your catalog"
              icon={FileCheck2}
            />
            <StatCard
              label="Problems Solved"
              value={stats.totalSolved}
              subtitle={`${stats.totalSubmissions} personal submissions`}
              icon={Code2}
            />
          </section>

          <div className="dash-two-col-layout">
            {/* Managed Assignments Queue */}
            <section className="card" style={{ padding: '1.25rem' }}>
              <div className="dash-panel-header" style={{ marginBottom: '0.85rem' }}>
                <h2 className="dash-panel-title" style={{ margin: 0 }}>
                  Managed Assignments Queue
                </h2>
                {canCreateAssignment && (
                  <Link to="/assignments/create" className="btn btn-outline btn-sm">
                    <Plus size={14} />
                    <span>Create</span>
                  </Link>
                )}
              </div>

              {managedAssignments.length === 0 ? (
                <EmptyState
                  icon={ClipboardList}
                  title="No managed assignments yet"
                  description="Create and publish an assignment inside one of your courses to collect student submissions."
                  action={
                    canCreateAssignment && (
                      <Link to="/assignments/create" className="btn btn-primary btn-sm">
                        Create Assignment
                      </Link>
                    )
                  }
                />
              ) : (
                <div>
                  {managedAssignments.slice(0, 6).map((ass) => (
                    <div key={ass._id} className="so-section-list-row">
                      <div style={{ minWidth: 0 }}>
                        <Link
                          to={`/assignments/${ass._id}`}
                          style={{
                            fontWeight: 600,
                            color: 'var(--color-text-primary)',
                            display: 'block'
                          }}
                        >
                          {ass.title}
                        </Link>
                        <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: '0.15rem' }}>
                          {ass.courseId?.title || 'Course'} • Due {formatDate(ass.dueAt)}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <StatusBadge status={ass.status} />
                        <Link to={`/assignments/${ass._id}`} className="btn btn-ghost btn-sm">
                          Open
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Authored Courses Studio List */}
            <section className="card" style={{ padding: '1.25rem' }}>
              <div className="dash-panel-header" style={{ marginBottom: '0.85rem' }}>
                <h2 className="dash-panel-title" style={{ margin: 0 }}>
                  Your Authored Courses
                </h2>
                <Link to="/courses" className="btn btn-ghost btn-sm">
                  View Catalog
                </Link>
              </div>

              {authoredCourses.length === 0 ? (
                <EmptyState
                  icon={Layers}
                  title="No authored courses yet"
                  description="Build structured modules and lessons in Course Studio."
                  action={
                    canCreateCourse && (
                      <Link to="/courses/create" className="btn btn-primary btn-sm">
                        Create Course
                      </Link>
                    )
                  }
                />
              ) : (
                <div>
                  {authoredCourses.slice(0, 6).map((course) => (
                    <div key={course._id} className="so-section-list-row">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                          {course.title}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: '0.15rem' }}>
                          {formatStatusLabel(course.scope)} • {course.category || 'General'}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <StatusBadge status={course.status} />
                        <Link to={`/courses/${course._id}/manage`} className="btn btn-outline btn-sm">
                          Manage
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        /* ================= STUDENT / LEARNER WORKSPACE ================= */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section className="so-dash-ai-bar" aria-label="SpaceOne Intelligence quick prompt">
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span className="so-stat-icon" style={{ width: 38, height: 38, borderRadius: 12 }} aria-hidden="true">
                <Sparkles size={18} />
              </span>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--color-text-primary)' }}>
                  Ask SpaceOne Intelligence
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                  Generate a study plan, walk through an algorithm, or prepare for an exam.
                </div>
              </div>
            </div>
            <form className="so-dash-ai-form" onSubmit={handleQuickPromptSubmit}>
              <input
                type="text"
                className="so-dash-ai-input"
                placeholder="Ask a question or describe what you're practicing..."
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                aria-label="Prompt SpaceOne Intelligence"
              />
              <button type="submit" className="btn btn-primary btn-sm" style={{ borderRadius: 10 }}>
                <span>Open Intelligence</span>
                <ArrowRight size={14} />
              </button>
            </form>
          </section>

          <section className="dash-stat-cards-grid">
            <StatCard
              label="Courses in Progress"
              value={stats.totalEnrolled}
              subtitle={
                stats.totalEnrolled > 0
                  ? `${stats.avgLearningPct}% average completion`
                  : 'Browse course catalog'
              }
              icon={BookOpen}
            />
            <StatCard
              label="Coding Solved"
              value={stats.totalSolved}
              subtitle={stats.solvedDetail}
              icon={Code2}
            />
            <StatCard
              label="Pending Assignments"
              value={stats.pendingAssignments}
              subtitle={`${myAssignments.length} total assigned`}
              icon={ClipboardList}
            />
            <StatCard
              label="Available Exams"
              value={stats.totalExams}
              subtitle="Assessments ready"
              icon={FileCheck2}
            />
          </section>

          <div className="dash-two-col-layout">
            {/* Continue Learning */}
            <section className="card" style={{ padding: '1.25rem' }}>
              <div className="dash-panel-header" style={{ marginBottom: '0.85rem' }}>
                <h2 className="dash-panel-title" style={{ margin: 0 }}>
                  Continue Learning
                </h2>
                <Link to="/courses" className="btn btn-ghost btn-sm">
                  Browse All
                </Link>
              </div>

              {enrolledCourses.length === 0 ? (
                <EmptyState
                  icon={BookOpen}
                  title="No active enrollments yet"
                  description="Enroll in a published course to track lesson completion and unlock assignments."
                  action={
                    <Link to="/courses" className="btn btn-primary btn-sm">
                      Explore Courses
                    </Link>
                  }
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {enrolledCourses.slice(0, 4).map((course) => (
                    <div
                      key={course._id}
                      style={{
                        padding: '0.9rem 1rem',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--color-border-subtle)',
                        background: 'var(--color-surface-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.55rem'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <div style={{ minWidth: 0, flex: '1 1 180px' }}>
                          <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                            {course.title}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)', marginTop: 2 }}>
                            {course.category || 'Course'} • {course.progressPercent}% completed
                          </div>
                        </div>
                        <Link to={`/courses/${course._id}/learn`} className="btn btn-primary btn-sm">
                          <PlayCircle size={14} />
                          <span>Resume</span>
                        </Link>
                      </div>
                      <div
                        style={{
                          height: 6,
                          borderRadius: 999,
                          background: 'var(--color-border)',
                          overflow: 'hidden'
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.min(100, Math.max(0, course.progressPercent))}%`,
                            height: '100%',
                            background: 'var(--color-primary)'
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Right Column: Assignments + Exams */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <section className="card" style={{ padding: '1.25rem' }}>
                <div className="dash-panel-header" style={{ marginBottom: '0.85rem' }}>
                  <h2 className="dash-panel-title" style={{ margin: 0 }}>
                    Upcoming Assignments
                  </h2>
                </div>

                {myAssignments.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--color-text-secondary)' }}>
                    No assignments published for your enrolled courses yet.
                  </p>
                ) : (
                  <div>
                    {myAssignments.slice(0, 4).map((ass) => (
                      <div key={ass._id} className="so-section-list-row">
                        <div style={{ minWidth: 0 }}>
                          <Link
                            to={`/assignments/${ass._id}`}
                            style={{ fontWeight: 600, color: 'var(--color-text-primary)', display: 'block' }}
                          >
                            {ass.title}
                          </Link>
                          <div style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.15rem' }}>
                            <Clock size={12} />
                            <span>Due {formatDate(ass.dueAt)}</span>
                          </div>
                        </div>
                        {ass.mySubmission ? (
                          <span className="status-badge status-success">
                            <CheckCircle2 size={12} />
                            <span>{formatStatusLabel(ass.mySubmission.status || 'SUBMITTED')}</span>
                          </span>
                        ) : (
                          <Link to={`/assignments/${ass._id}`} className="btn btn-outline btn-sm">
                            Submit
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="card" style={{ padding: '1.25rem' }}>
                <div className="dash-panel-header" style={{ marginBottom: '0.85rem' }}>
                  <h2 className="dash-panel-title" style={{ margin: 0 }}>
                    Assessments &amp; Quick Links
                  </h2>
                  <Link to="/exams" className="btn btn-ghost btn-sm">
                    All Exams
                  </Link>
                </div>

                {exams.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--color-text-secondary)' }}>
                    No published exams available right now.
                  </p>
                ) : (
                  <div>
                    {exams.slice(0, 3).map((exam) => (
                      <div key={exam._id} className="so-section-list-row">
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                            {exam.title}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
                            {exam.durationMinutes} min • Passing {exam.passingPercentage ?? 50}%
                          </div>
                        </div>
                        <Link to="/exams" className="btn btn-outline btn-sm">
                          Open
                        </Link>
                      </div>
                    ))}
                  </div>
                )}

                <div
                  style={{
                    marginTop: '0.9rem',
                    paddingTop: '0.9rem',
                    borderTop: '1px solid var(--color-border-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.5rem'
                  }}
                >
                  <span style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                    <strong>{stats.totalSubmissions}</strong> Coding Arena submissions
                  </span>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <Link to="/coding/progress" className="btn btn-ghost btn-sm">
                      Submission History
                    </Link>
                    <Link to="/passport" className="btn btn-ghost btn-sm">
                      Career Passport
                    </Link>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DashboardPage;
