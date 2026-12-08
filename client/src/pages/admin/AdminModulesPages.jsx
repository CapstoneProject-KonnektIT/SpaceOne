import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminAPI, codingAPI, communityAPI, hackathonAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../constants/rbac';
import PaginationBar from '../../components/ui/PaginationBar';
import {
  AdminConfirmModal,
  AdminSkeleton,
  AdminStatCard,
  AdminToast
} from '../../components/admin/AdminUI';
import { formatDateTime, statusBadgeClass } from '../../utils/adminFormatters';

export const AdminLearningPage = () => {
  const { rbac } = useAuth();
  const { hasPermission } = usePermission();
  const canCreateCourse = hasPermission(PERMISSIONS.LEARNING_CREATE_COURSE);
  const canUpdateCourse = hasPermission(PERMISSIONS.LEARNING_UPDATE_COURSE);
  const canCreateAssignment = hasPermission(PERMISSIONS.ASSIGNMENTS_CREATE);
  const isSuperAdmin = Boolean(rbac?.isPlatformSuperAdmin);

  const [data, setData] = useState(null);
  const [filters, setFilters] = useState({ q: '', status: '', scope: '', page: 1 });
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await adminAPI.getLearningOverview(filters);
        if (!cancelled) setData(res.data);
      } catch (err) {
        if (!cancelled) setToast({ type: 'error', text: err.message || 'Failed to load learning overview' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [filters, reloadKey]);

  const handleStatusChange = async (courseId, nextStatus) => {
    try {
      await adminAPI.updateCourseStatus(courseId, { status: nextStatus });
      setToast({ type: 'success', text: `Course status updated to ${nextStatus}.` });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to update course status' });
    }
  };

  const handleDeleteCourse = async (reason) => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await adminAPI.deleteCourse(deleteTarget._id, { confirm: true, reason });
      setToast({
        type: 'success',
        text:
          res.data?.deletionMode === 'hard'
            ? `Course "${deleteTarget.title}" permanently deleted.`
            : `Course "${deleteTarget.title}" archived to preserve dependent enrollments/assignments.`
      });
      setDeleteTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to delete course' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Learning &amp; Course Administration</h1>
          <p className="adm-page-sub">Course catalog oversight, draft/publish moderation, enrollments, and assignments</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {canCreateAssignment && (
            <Link to="/assignments/create" className="adm-btn">
              + Create Assignment
            </Link>
          )}
          {canCreateCourse && (
            <Link to="/courses/create" className="adm-btn adm-btn-primary">+ Course Builder</Link>
          )}
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {data?.summary && (
        <div className="adm-stat-grid">
          <AdminStatCard label="Total Courses" value={data.summary.totalCourses} subtitle={`${data.summary.published} published • ${data.summary.draft} drafts`} />
          <AdminStatCard label="Enrollments" value={data.summary.totalEnrollments} />
          <AdminStatCard label="Assignments" value={data.summary.totalAssignments} subtitle={`${data.summary.totalAssignmentSubmissions} submissions`} />
          <AdminStatCard label="Course Reviews" value={data.summary.totalReviews} />
        </div>
      )}

      <div className="adm-card">
        <div className="adm-toolbar">
          <input
            className="adm-input"
            style={{ minWidth: '220px', flex: '1 1 220px' }}
            placeholder="Search courses by title..."
            value={filters.q}
            onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value, page: 1 }))}
          />
          <select className="adm-select" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}>
            <option value="">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
          <select className="adm-select" value={filters.scope} onChange={(e) => setFilters((f) => ({ ...f, scope: e.target.value, page: 1 }))}>
            <option value="">All Scopes</option>
            <option value="global">Global</option>
            <option value="institution">Institution</option>
          </select>
        </div>

        {loading ? (
          <AdminSkeleton rows={5} />
        ) : (data?.courses || []).length === 0 ? (
          <div className="adm-empty">No courses matched the current filters.</div>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Scope</th>
                  <th>Creator</th>
                  <th>Status</th>
                  <th>Enrollments / Assignments</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.courses.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <Link to={`/courses/${c._id}`} style={{ fontWeight: 600 }}>{c.title}</Link>
                      <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>
                        {c.institutionId?.name || 'Global Catalog'}
                      </div>
                    </td>
                    <td><span className="adm-badge">{c.scope}</span></td>
                    <td>{c.ownerId?.email || '—'}</td>
                    <td><span className={`adm-badge ${statusBadgeClass(c.status)}`}>{c.status}</span></td>
                    <td>{c.enrollmentCount} / {c.assignmentCount}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {canUpdateCourse && (
                          <Link to={`/courses/${c._id}/manage`} className="adm-btn adm-btn-sm">Manage</Link>
                        )}
                        {canUpdateCourse && c.status !== 'published' && (
                          <button type="button" className="adm-btn adm-btn-sm adm-btn-primary" onClick={() => handleStatusChange(c._id, 'published')}>
                            Publish
                          </button>
                        )}
                        {canUpdateCourse && c.status !== 'archived' && (
                          <button type="button" className="adm-btn adm-btn-sm" onClick={() => setArchiveTarget(c)}>
                            Archive
                          </button>
                        )}
                        {isSuperAdmin && (
                          <button type="button" className="adm-btn adm-btn-sm adm-btn-danger" onClick={() => setDeleteTarget(c)}>
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar
          variant="admin"
          page={data?.meta?.page || filters.page}
          pages={data?.meta?.pages || 1}
          total={data?.meta?.total || 0}
          onPageChange={(nextPage) => setFilters((f) => ({ ...f, page: nextPage }))}
        />
      </div>

      <AdminConfirmModal
        open={Boolean(archiveTarget)}
        title="Archive Course"
        message={archiveTarget ? `Archive "${archiveTarget.title}"? Learners will no longer see it in active listings.` : ''}
        confirmLabel="Archive Course"
        danger
        loading={busy}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={async () => {
          if (!archiveTarget) return;
          setBusy(true);
          await handleStatusChange(archiveTarget._id, 'archived');
          setArchiveTarget(null);
          setBusy(false);
        }}
      />

      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Course"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.title}"? Courses with zero enrollments, assignments, or reviews are permanently removed; otherwise the course is safely archived.`
            : ''
        }
        confirmLabel="Delete Course"
        danger
        requireReason
        loading={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteCourse}
      />
    </div>
  );
};

export const AdminAssessmentsPage = () => {
  const { rbac } = useAuth();
  const { hasPermission } = usePermission();
  const canUpdateExam = hasPermission(PERMISSIONS.ASSESSMENTS_UPDATE);
  const isSuperAdmin = Boolean(rbac?.isPlatformSuperAdmin);

  const [data, setData] = useState(null);
  const [filters, setFilters] = useState({ q: '', status: '', scope: '', page: 1 });
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await adminAPI.getAssessmentsOverview(filters);
        if (!cancelled) setData(res.data);
      } catch (err) {
        if (!cancelled) setToast({ type: 'error', text: err.message || 'Failed to load assessments overview' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [filters, reloadKey]);

  const handleStatusChange = async (examId, nextStatus) => {
    try {
      await adminAPI.updateExamStatus(examId, { status: nextStatus });
      setToast({ type: 'success', text: `Exam status updated to ${nextStatus}.` });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to update exam status' });
    }
  };

  const handleDeleteExam = async (reason) => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await adminAPI.deleteExam(deleteTarget._id, { confirm: true, reason });
      setToast({
        type: 'success',
        text:
          res.data?.deletionMode === 'hard'
            ? `Exam "${deleteTarget.title}" permanently deleted.`
            : `Exam "${deleteTarget.title}" archived to preserve attempt history.`
      });
      setDeleteTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to delete exam' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Assessment &amp; Examination Administration</h1>
          <p className="adm-page-sub">
            Exam oversight, question banks, and attempt/grading telemetry (answer keys are strictly excluded)
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Link to="/exams/studio" className="adm-btn adm-btn-primary">Open Exam Studio</Link>
          <Link to="/exams" className="adm-btn">Open Exam Portal →</Link>
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {data?.summary && (
        <div className="adm-stat-grid">
          <AdminStatCard label="Total Exams" value={data.summary.totalExams} />
          <AdminStatCard label="Question Banks" value={data.summary.questionBanks} subtitle={`${data.summary.questions} questions`} />
          <AdminStatCard label="Total Attempts" value={data.summary.totalAttempts} />
        </div>
      )}

      <div className="adm-card">
        <div className="adm-toolbar">
          <input
            className="adm-input"
            style={{ minWidth: '220px', flex: '1 1 220px' }}
            placeholder="Search exams by title..."
            value={filters.q}
            onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value, page: 1 }))}
          />
          <select className="adm-select" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}>
            <option value="">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        {loading ? (
          <AdminSkeleton rows={5} />
        ) : (data?.exams || []).length === 0 ? (
          <div className="adm-empty">No exams found.</div>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Exam</th>
                  <th>Scope</th>
                  <th>Status</th>
                  <th>Questions / Marks</th>
                  <th>Attempts (Sub / Graded)</th>
                  <th>Created</th>
                  {(canUpdateExam || isSuperAdmin) && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {data.exams.map((ex) => (
                  <tr key={ex._id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{ex.title}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>
                        {ex.ownerId?.email || '—'}
                      </div>
                    </td>
                    <td><span className="adm-badge">{ex.scope}</span></td>
                    <td><span className={`adm-badge ${statusBadgeClass(ex.status)}`}>{ex.status}</span></td>
                    <td>{ex.questionCount} q • {ex.totalMarks ?? '—'} pts</td>
                    <td>
                      {ex.attemptStats.totalAttempts} ({ex.attemptStats.submitted} / {ex.attemptStats.graded})
                    </td>
                    <td>{formatDateTime(ex.createdAt)}</td>
                    {(canUpdateExam || isSuperAdmin) && (
                      <td>
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                          {canUpdateExam && ex.status !== 'published' && (
                            <button type="button" className="adm-btn adm-btn-sm adm-btn-primary" onClick={() => handleStatusChange(ex._id, 'published')}>
                              Publish
                            </button>
                          )}
                          {canUpdateExam && ex.status !== 'archived' && (
                            <button type="button" className="adm-btn adm-btn-sm" onClick={() => setArchiveTarget(ex)}>
                              Archive
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button type="button" className="adm-btn adm-btn-sm adm-btn-danger" onClick={() => setDeleteTarget(ex)}>
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar
          variant="admin"
          page={data?.meta?.page || filters.page}
          pages={data?.meta?.pages || 1}
          total={data?.meta?.total || 0}
          onPageChange={(nextPage) => setFilters((f) => ({ ...f, page: nextPage }))}
        />
      </div>

      <AdminConfirmModal
        open={Boolean(archiveTarget)}
        title="Archive Exam"
        message={archiveTarget ? `Archive "${archiveTarget.title}"? Existing attempt history will be preserved.` : ''}
        confirmLabel="Archive Exam"
        danger
        loading={busy}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={async () => {
          if (!archiveTarget) return;
          setBusy(true);
          await handleStatusChange(archiveTarget._id, 'archived');
          setArchiveTarget(null);
          setBusy(false);
        }}
      />

      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Exam"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.title}"? Exams with zero attempts are permanently removed; otherwise the exam is safely archived.`
            : ''
        }
        confirmLabel="Delete Exam"
        danger
        requireReason
        loading={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteExam}
      />
    </div>
  );
};

export const AdminCodingPage = () => {
  const { rbac } = useAuth();
  const { hasPermission } = usePermission();
  const canCreateProblem = hasPermission(PERMISSIONS.CODING_CREATE_PROBLEM);
  const canUpdateProblem = hasPermission(PERMISSIONS.CODING_UPDATE_PROBLEM);
  const isSuperAdmin = Boolean(rbac?.isPlatformSuperAdmin);

  const [data, setData] = useState(null);
  const [filters, setFilters] = useState({ q: '', status: '', difficulty: '', page: 1 });
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await adminAPI.getCodingOverview(filters);
        if (!cancelled) setData(res.data);
      } catch (err) {
        if (!cancelled) setToast({ type: 'error', text: err.message || 'Failed to load coding overview' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [filters, reloadKey]);

  const handleStatusChange = async (problemId, nextStatus) => {
    try {
      await adminAPI.updateCodingProblemStatus(problemId, { status: nextStatus });
      setToast({ type: 'success', text: `Coding problem status updated to ${nextStatus}.` });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to update coding problem status' });
    }
  };

  const handleDeleteProblem = async (reason) => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await adminAPI.deleteCodingProblem(deleteTarget._id, { confirm: true, reason });
      setToast({
        type: 'success',
        text:
          res.data?.deletionMode === 'hard'
            ? `Problem "${deleteTarget.title}" permanently deleted.`
            : `Problem "${deleteTarget.title}" archived to preserve submission history.`
      });
      setDeleteTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to delete coding problem' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Coding Arena Administration</h1>
          <p className="adm-page-sub">
            Problem bank oversight, submission &amp; verdict statistics (hidden test cases never exposed in listings)
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.45rem' }}>
          {(hasPermission(PERMISSIONS.CODING_MANAGE_QUOTA) || isSuperAdmin) && (
            <Link to="/admin/coding/quota" className="adm-btn">Quota Ledger →</Link>
          )}
          {canCreateProblem && (
            <Link to="/coding/problems/new" className="adm-btn adm-btn-primary">+ New Problem</Link>
          )}
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {data?.summary && (
        <div className="adm-stat-grid">
          <AdminStatCard label="Total Problems" value={data.summary.totalProblems} subtitle={`${data.summary.PUBLISHED} pub • ${data.summary.DRAFT} draft • ${data.summary.ARCHIVED} arch`} />
          <AdminStatCard label="Total Submissions" value={data.summary.totalSubmissions} />
          <AdminStatCard label="Accepted" value={data.summary.verdicts?.ACCEPTED || 0} tone="success" />
          <AdminStatCard label="Wrong Answer" value={data.summary.verdicts?.WRONG_ANSWER || 0} />
        </div>
      )}

      <div className="adm-card">
        <div className="adm-toolbar">
          <input
            className="adm-input"
            style={{ minWidth: '220px', flex: '1 1 220px' }}
            placeholder="Search problem title, slug, or tag..."
            value={filters.q}
            onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value, page: 1 }))}
          />
          <select className="adm-select" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}>
            <option value="">All Statuses</option>
            <option value="PUBLISHED">PUBLISHED</option>
            <option value="DRAFT">DRAFT</option>
            <option value="ARCHIVED">ARCHIVED</option>
          </select>
          <select className="adm-select" value={filters.difficulty} onChange={(e) => setFilters((f) => ({ ...f, difficulty: e.target.value, page: 1 }))}>
            <option value="">All Difficulties</option>
            <option value="EASY">EASY</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="HARD">HARD</option>
          </select>
        </div>

        {loading ? (
          <AdminSkeleton rows={5} />
        ) : (data?.problems || []).length === 0 ? (
          <div className="adm-empty">No coding problems found.</div>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Problem</th>
                  <th>Difficulty</th>
                  <th>Status</th>
                  <th>Creator</th>
                  <th>Submissions (AC / Total)</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.problems.map((p) => (
                  <tr key={p._id}>
                    <td>
                      <Link to={`/coding/problems/${p.slug}`} style={{ fontWeight: 600 }}>{p.title}</Link>
                      <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted)' }}>{p.slug}</div>
                    </td>
                    <td><span className="adm-badge">{p.difficulty}</span></td>
                    <td><span className={`adm-badge ${statusBadgeClass(p.status)}`}>{p.status}</span></td>
                    <td>{p.createdBy?.email || 'Seeded'}</td>
                    <td>
                      {p.submissionStats.acceptedSubmissions} / {p.submissionStats.totalSubmissions}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {canUpdateProblem && (
                          <Link to={`/coding/problems/${p._id}/edit`} className="adm-btn adm-btn-sm">Edit</Link>
                        )}
                        {canUpdateProblem && p.status !== 'PUBLISHED' && (
                          <button type="button" className="adm-btn adm-btn-sm adm-btn-primary" onClick={() => handleStatusChange(p._id, 'PUBLISHED')}>
                            Publish
                          </button>
                        )}
                        {canUpdateProblem && p.status !== 'ARCHIVED' && (
                          <button type="button" className="adm-btn adm-btn-sm" onClick={() => setArchiveTarget(p)}>
                            Archive
                          </button>
                        )}
                        {isSuperAdmin && (
                          <button type="button" className="adm-btn adm-btn-sm adm-btn-danger" onClick={() => setDeleteTarget(p)}>
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationBar
          variant="admin"
          page={data?.meta?.page || filters.page}
          pages={data?.meta?.pages || 1}
          total={data?.meta?.total || 0}
          onPageChange={(nextPage) => setFilters((f) => ({ ...f, page: nextPage }))}
        />
      </div>

      <AdminConfirmModal
        open={Boolean(archiveTarget)}
        title="Archive Coding Problem"
        message={archiveTarget ? `Archive "${archiveTarget.title}"? Historical submissions will be preserved.` : ''}
        confirmLabel="Archive Problem"
        danger
        loading={busy}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={async () => {
          if (!archiveTarget) return;
          setBusy(true);
          await handleStatusChange(archiveTarget._id, 'ARCHIVED');
          setArchiveTarget(null);
          setBusy(false);
        }}
      />

      <AdminConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Coding Problem"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.title}"? Problems with zero submissions are permanently removed; otherwise the problem is safely archived.`
            : ''
        }
        confirmLabel="Delete Problem"
        danger
        requireReason
        loading={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteProblem}
      />
    </div>
  );
};

export const AdminCodingQuotaPage = () => {
  const [quota, setQuota] = useState(null);
  const [reservations, setReservations] = useState([]);
  const [discrepancies, setDiscrepancies] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [confirmAction, setConfirmAction] = useState({ open: false });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [qRes, rRes, dRes] = await Promise.all([
          codingAPI.getAdminQuota(),
          codingAPI.listAdminReservations({ limit: 50 }),
          codingAPI.listAdminDiscrepancies({ status: 'OPEN', limit: 50 })
        ]);
        if (!cancelled) {
          setQuota(qRes.data);
          setReservations(rRes.data?.reservations || []);
          setDiscrepancies(dRes.data?.discrepancies || []);
        }
      } catch (err) {
        if (!cancelled) setToast({ type: 'error', text: err.message || 'Failed to load coding quota ledger' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const executeConfirmedQuotaAction = async (reason) => {
    if (!confirmAction.onExecute) return;
    setBusy(true);
    try {
      await confirmAction.onExecute(reason);
      setConfirmAction({ open: false });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Quota operation failed' });
    } finally {
      setBusy(false);
    }
  };

  const monthlyUsed = quota?.usage?.monthlyRuns ?? quota?.usage?.monthlyUsed ?? 0;
  const dailyUsed = quota?.usage?.dailyRuns ?? quota?.usage?.dailyUsed ?? 0;
  const openDiscCount = quota?.usage?.openDiscrepanciesCount ?? discrepancies.length;

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Coding Execution Quota &amp; Provider Ledger</h1>
          <p className="adm-page-sub">
            Authoritative execution quota usage, uncertain reservation settlement, recovery sweeper, and discrepancies
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.45rem' }}>
          <button type="button" className="adm-btn" onClick={() => setReloadKey((k) => k + 1)}>
            Refresh
          </button>
          <button
            type="button"
            className="adm-btn adm-btn-primary"
            disabled={busy}
            onClick={() =>
              setConfirmAction({
                open: true,
                title: 'Run Quota Recovery Sweep',
                message: 'Scan stale or uncertain execution reservations and reconcile ledger conservation invariants now?',
                confirmLabel: 'Run Recovery Sweep',
                danger: false,
                onExecute: async () => {
                  const res = await codingAPI.triggerQuotaSweep({});
                  const rep = res.data?.report || {};
                  setToast({
                    type: 'success',
                    text: `Sweep completed: scanned ${rep.scannedEntries || 0}, settled ${rep.settled || 0}, purged ${rep.purged || 0}.`
                  });
                }
              })
            }
          >
            {busy ? 'Processing...' : 'Run Recovery Sweep'}
          </button>
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {loading && !quota ? (
        <AdminSkeleton rows={6} />
      ) : (
        <>
          <div className="adm-stat-grid">
            <AdminStatCard
              label="Monthly Usage"
              value={`${monthlyUsed} / ${quota?.limits?.monthlyQuota ?? '—'}`}
              subtitle={quota?.month || quota?.usage?.monthKey || 'Current cycle'}
            />
            <AdminStatCard
              label="Daily Usage"
              value={`${dailyUsed} / ${quota?.limits?.dailyLimit ?? '—'}`}
              subtitle={quota?.date || quota?.limits?.quotaTimezone || 'Asia/Kolkata'}
            />
            <AdminStatCard
              label="In-Flight Reservations"
              value={quota?.usage?.inFlightCount ?? 0}
              subtitle={`${quota?.usage?.ledgerEntryCount ?? 0} ledger entries`}
            />
            <AdminStatCard
              label="Open Discrepancies"
              value={openDiscCount}
              tone={openDiscCount > 0 ? 'warn' : 'success'}
            />
          </div>

          <div className="adm-card">
            <h3 className="adm-card-title">Open &amp; Uncertain Reservations ({reservations.length})</h3>
            {reservations.length === 0 ? (
              <div className="adm-empty">No open or uncertain execution reservations.</div>
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Reservation</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>Reserved Runs</th>
                      <th>Reason</th>
                      <th>Created</th>
                      <th>Settlement</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reservations.map((r) => {
                      const resId = r.reservationId || r._id;
                      const resStatus = r.status || r.state || 'OPEN';
                      const runs = r.reservedRuns ?? r.reservedUnits ?? r.units ?? 0;
                      const canSettle = resStatus === 'UNCERTAIN' || resStatus === 'RESERVED';
                      return (
                        <tr key={resId}>
                          <td><code title={resId}>{String(resId).slice(0, 12)}...</code></td>
                          <td>{r.type || '—'}</td>
                          <td><span className={`adm-badge ${statusBadgeClass(resStatus)}`}>{resStatus}</span></td>
                          <td>{runs}</td>
                          <td>{r.uncertainMeta?.reason || '—'}</td>
                          <td>{formatDateTime(r.createdAt)}</td>
                          <td>
                            {canSettle ? (
                              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn-sm adm-btn-primary"
                                  disabled={busy}
                                  onClick={() =>
                                    setConfirmAction({
                                      open: true,
                                      title: 'Bill All Reserved Runs',
                                      message: `Settle reservation ${String(resId).slice(0, 12)}... as dispatched and bill all ${runs} reserved run(s)?`,
                                      confirmLabel: `Bill All (${runs})`,
                                      danger: true,
                                      requireReason: true,
                                      onExecute: async (note) => {
                                        await codingAPI.adminSettleReservation(resId, {
                                          month: r.month || quota?.month,
                                          billedRuns: runs,
                                          dispatched: true,
                                          note,
                                          resolveConflict: Boolean(r.conflict)
                                        });
                                        setToast({ type: 'success', text: `Settled reservation (billed ${runs} runs).` });
                                      }
                                    })
                                  }
                                >
                                  Bill All ({runs})
                                </button>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn-sm"
                                  disabled={busy}
                                  onClick={() =>
                                    setConfirmAction({
                                      open: true,
                                      title: 'Refund All Reserved Runs',
                                      message: `Settle reservation ${String(resId).slice(0, 12)}... as undispatched and refund all ${runs} run(s)?`,
                                      confirmLabel: 'Refund All',
                                      danger: true,
                                      requireReason: true,
                                      onExecute: async (note) => {
                                        await codingAPI.adminSettleReservation(resId, {
                                          month: r.month || quota?.month,
                                          billedRuns: 0,
                                          dispatched: false,
                                          note,
                                          resolveConflict: Boolean(r.conflict)
                                        });
                                        setToast({ type: 'success', text: 'Reservation refunded (0 runs billed).' });
                                      }
                                    })
                                  }
                                >
                                  Refund All
                                </button>
                              </div>
                            ) : (
                              <span style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted)' }}>Settled</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="adm-card">
            <h3 className="adm-card-title">Open Discrepancies ({discrepancies.length})</h3>
            {discrepancies.length === 0 ? (
              <div className="adm-empty">Zero ledger discrepancies detected. Conservation invariant holds.</div>
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Code / Type</th>
                      <th>Reservation</th>
                      <th>Cycle</th>
                      <th>Recorded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {discrepancies.map((d) => (
                      <tr key={d._id}>
                        <td><strong>{d.code || d.reason || d.type || 'Discrepancy'}</strong></td>
                        <td><code title={d.reservationId}>{d.reservationId ? `${String(d.reservationId).slice(0, 12)}...` : '—'}</code></td>
                        <td>{d.month || '—'}</td>
                        <td>{formatDateTime(d.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <AdminConfirmModal
        open={confirmAction.open}
        title={confirmAction.title}
        message={confirmAction.message}
        confirmLabel={confirmAction.confirmLabel}
        danger={confirmAction.danger}
        requireReason={confirmAction.requireReason}
        loading={busy}
        onConfirm={executeConfirmedQuotaAction}
        onCancel={() => setConfirmAction({ open: false })}
      />
    </div>
  );
};

export const AdminCommunityPage = () => {
  const [reports, setReports] = useState([]);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const loadModeration = useCallback(async () => {
    try {
      const [repRes, postRes] = await Promise.all([
        communityAPI.listReports().catch(() => ({ data: { reports: [] } })),
        communityAPI.listPosts({ includeHidden: 'true', limit: 30 }).catch(() => ({ data: { posts: [] } }))
      ]);
      setReports(repRes?.data?.reports || []);
      setPosts(postRes?.data?.posts || []);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to load community moderation data' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadModeration();
    });
    return () => {
      active = false;
    };
  }, [loadModeration]);

  const handleResolveReport = async (reportId, status, hideContent = false) => {
    try {
      await communityAPI.resolveReport(reportId, {
        status,
        hideContent,
        resolutionNote: hideContent ? 'Content hidden by platform moderation' : `Report marked ${status}`
      });
      setToast({ type: 'success', text: `Report ${status.toLowerCase()}.` });
      await loadModeration();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Unable to update report' });
    }
  };

  const handleModeratePost = async (postId, updates) => {
    try {
      await communityAPI.moderatePost(postId, updates);
      setToast({ type: 'success', text: 'Post moderation updated.' });
      await loadModeration();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Unable to moderate post' });
    }
  };

  const openReportsCount = reports.filter((r) => r.status === 'OPEN').length;

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Community Moderation Center</h1>
          <p className="adm-page-sub">Live report triage queue, thread locking, pinning, and audit-logged moderation</p>
        </div>
        <Link to="/community" className="adm-btn">Open Community →</Link>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      <div className="adm-stat-grid">
        <AdminStatCard label="Tracked Posts" value={posts.length} />
        <AdminStatCard label="Open Reports" value={openReportsCount} />
        <AdminStatCard label="Total Reports" value={reports.length} />
      </div>

      {loading ? (
        <AdminSkeleton />
      ) : (
        <div className="adm-grid-2" style={{ marginTop: '1rem' }}>
          <div className="adm-card">
            <h3 className="adm-card-title">Report Queue ({reports.length})</h3>
            {reports.length === 0 ? (
              <p className="adm-page-sub">No community reports queued.</p>
            ) : (
              <div style={{ display: 'grid', gap: '0.6rem' }}>
                {reports.map((r) => (
                  <div key={r._id} style={{ padding: '0.65rem', border: '1px solid var(--adm-border)', borderRadius: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <strong>{r.postId?.title || r.targetType}</strong>
                      <span className={`adm-badge ${statusBadgeClass(r.status)}`}>{r.status}</span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted)', marginTop: '0.2rem' }}>
                      Reason: {r.reason} • Reporter: {r.reporterId?.name || 'User'} • {formatDateTime(r.createdAt)}
                    </div>
                    {r.status === 'OPEN' && (
                      <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                        <button type="button" className="adm-btn adm-btn-sm adm-btn-primary" onClick={() => handleResolveReport(r._id, 'RESOLVED', true)}>
                          Resolve &amp; Hide
                        </button>
                        <button type="button" className="adm-btn adm-btn-sm" onClick={() => handleResolveReport(r._id, 'DISMISSED', false)}>
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="adm-card">
            <h3 className="adm-card-title">Recent Discussions ({posts.length})</h3>
            <div style={{ display: 'grid', gap: '0.55rem' }}>
              {posts.map((p) => (
                <div key={p._id} style={{ padding: '0.65rem', border: '1px solid var(--adm-border)', borderRadius: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <strong>{p.title}</strong>
                    <span className={`adm-badge ${statusBadgeClass(p.status)}`}>{p.status}</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted)', marginTop: '0.2rem' }}>
                    {p.scope} • {p.category} • Reports: {p.reportCount || 0}
                  </div>
                  <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.45rem', flexWrap: 'wrap' }}>
                    <button type="button" className="adm-btn adm-btn-sm" onClick={() => handleModeratePost(p._id, { pinned: !p.pinned })}>
                      {p.pinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      className="adm-btn adm-btn-sm"
                      onClick={() => handleModeratePost(p._id, { status: p.status === 'LOCKED' ? 'ACTIVE' : 'LOCKED' })}
                    >
                      {p.status === 'LOCKED' ? 'Unlock' : 'Lock'}
                    </button>
                    <button
                      type="button"
                      className="adm-btn adm-btn-sm"
                      onClick={() => handleModeratePost(p._id, { status: p.status === 'HIDDEN' ? 'ACTIVE' : 'HIDDEN' })}
                    >
                      {p.status === 'HIDDEN' ? 'Restore' : 'Hide'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminHackathonsPage = () => {
  const [hackathons, setHackathons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [createForm, setCreateForm] = useState({ title: '', theme: '', summary: '' });

  const loadHackathons = useCallback(async () => {
    try {
      const res = await hackathonAPI.list();
      setHackathons(res?.data?.hackathons || []);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to load hackathons' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadHackathons();
    });
    return () => {
      active = false;
    };
  }, [loadHackathons]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await hackathonAPI.create({
        title: createForm.title.trim(),
        theme: createForm.theme.trim(),
        summary: createForm.summary.trim(),
        scope: 'GLOBAL',
        status: 'REGISTRATION_OPEN'
      });
      setCreateForm({ title: '', theme: '', summary: '' });
      setToast({ type: 'success', text: 'Hackathon launched.' });
      await loadHackathons();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Unable to create hackathon' });
    }
  };

  const handleStatusUpdate = async (id, status) => {
    try {
      await hackathonAPI.update(id, { status });
      setToast({ type: 'success', text: `Hackathon status updated to ${status}.` });
      await loadHackathons();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Unable to update hackathon' });
    }
  };

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Hackathons &amp; Events Administration</h1>
          <p className="adm-page-sub">Launch global sprints, transition event phases, and monitor participant teams</p>
        </div>
        <Link to="/hackathons" className="adm-btn">Open Hackathons →</Link>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      <div className="adm-stat-grid">
        <AdminStatCard label="Total Events" value={hackathons.length} />
        <AdminStatCard label="Open / Active" value={hackathons.filter((h) => ['REGISTRATION_OPEN', 'IN_PROGRESS'].includes(h.status)).length} />
        <AdminStatCard label="Judging" value={hackathons.filter((h) => h.status === 'JUDGING').length} />
      </div>

      <form className="adm-card" onSubmit={handleCreate} style={{ marginTop: '1rem', display: 'grid', gap: '0.65rem' }}>
        <h3 className="adm-card-title">Launch Global Hackathon</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.65rem' }}>
          <input
            className="adm-input"
            placeholder="Event title"
            value={createForm.title}
            onChange={(e) => setCreateForm((p) => ({ ...p, title: e.target.value }))}
            required
          />
          <input
            className="adm-input"
            placeholder="Theme"
            value={createForm.theme}
            onChange={(e) => setCreateForm((p) => ({ ...p, theme: e.target.value }))}
          />
          <input
            className="adm-input"
            placeholder="Short summary"
            value={createForm.summary}
            onChange={(e) => setCreateForm((p) => ({ ...p, summary: e.target.value }))}
          />
        </div>
        <div>
          <button type="submit" className="adm-btn adm-btn-primary">Create Hackathon</button>
        </div>
      </form>

      {loading ? (
        <AdminSkeleton />
      ) : (
        <div className="adm-card" style={{ marginTop: '1rem' }}>
          <h3 className="adm-card-title">Managed Events ({hackathons.length})</h3>
          <div style={{ display: 'grid', gap: '0.55rem' }}>
            {hackathons.map((h) => (
              <div key={h._id} style={{ padding: '0.65rem', border: '1px solid var(--adm-border)', borderRadius: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <strong>{h.title}</strong>
                  <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted)' }}>
                    {h.scope} • Status: {h.status} • Created: {formatDateTime(h.createdAt)}
                  </div>
                </div>
                <select
                  className="adm-select"
                  value={h.status}
                  onChange={(e) => handleStatusUpdate(h._id, e.target.value)}
                  aria-label={`Status for ${h.title}`}
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="REGISTRATION_OPEN">REGISTRATION_OPEN</option>
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                  <option value="JUDGING">JUDGING</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="ARCHIVED">ARCHIVED</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
