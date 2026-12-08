import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Send, Users, Check, CheckCheck, ArrowUpRight, Filter } from 'lucide-react';
import { notificationAPI } from '../services/api';
import { formatDateTime } from '../utils/adminFormatters';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import LoadingState from '../components/ui/LoadingState';
import PaginationBar from '../components/ui/PaginationBar';

const RESOURCE_FILTERS = [
  { value: '', label: 'All Types' },
  { value: 'assignment', label: 'Assignments' },
  { value: 'exam', label: 'Exams' },
  { value: 'course', label: 'Courses' },
  { value: 'opportunity', label: 'Opportunities' },
  { value: 'interview', label: 'Interviews' },
  { value: 'institution', label: 'Institution' },
  { value: 'announcement', label: 'Announcements' }
];

const SCOPE_LABELS = {
  PLATFORM: 'Platform-Wide (All Active Users)',
  INSTITUTION: 'Entire Institution',
  DEPARTMENT: 'Department Members',
  COURSE: 'Course Learners',
  BATCH: 'Student Batch',
  SELECTED_USERS: 'Selected Users (Multiple IDs)',
  USER: 'Single User'
};

const NotificationsPage = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('inbox');

  // Inbox state
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [resourceType, setResourceType] = useState('');
  const [page, setPage] = useState(1);
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [inboxError, setInboxError] = useState('');

  // Composer / Dispatches state
  const [composerOptions, setComposerOptions] = useState(null);
  const [dispatches, setDispatches] = useState([]);
  const [targetScope, setTargetScope] = useState('');
  const [institutionId, setInstitutionId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [batch, setBatch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [userIdsInput, setUserIdsInput] = useState('');
  const [priority, setPriority] = useState('NORMAL');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [actionUrl, setActionUrl] = useState('');
  const [previewResult, setPreviewResult] = useState(null);
  const [sending, setSending] = useState(false);
  const [composerNotice, setComposerNotice] = useState('');
  const [composerError, setComposerError] = useState('');

  const loadInbox = useCallback(async () => {
    try {
      const res = await notificationAPI.list({
        page,
        limit: 20,
        unreadOnly: unreadOnly ? 'true' : undefined,
        resourceType: resourceType || undefined
      });
      if (res.success && res.data) {
        setNotifications(res.data.notifications || []);
        setUnreadCount(res.data.unreadCount || 0);
        setMeta(res.data.meta || { page: 1, pages: 1, total: 0 });
      }
      setInboxError('');
    } catch (err) {
      setInboxError(err.message || 'Unable to load notifications.');
    } finally {
      setLoadingInbox(false);
    }
  }, [page, unreadOnly, resourceType]);

  const loadComposerAndHistory = useCallback(async () => {
    try {
      const optRes = await notificationAPI.getComposerOptions();
      const opts = optRes?.data || null;
      setComposerOptions(opts);
      if (opts?.allowedScopes?.length > 0) {
        setTargetScope((prev) => prev || opts.allowedScopes[0]);
        if (opts.institutions?.length === 1) {
          setInstitutionId((prev) => prev || opts.institutions[0].id);
        }
        const histRes = await notificationAPI.listDispatches({ limit: 20 }).catch(() => null);
        if (histRes?.data?.dispatches) {
          setDispatches(histRes.data.dispatches);
        }
      }
    } catch {
      // Optional permissioned feature; swallow gracefully for non-dispatchers
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadInbox();
    })();
    return () => {
      active = false;
    };
  }, [loadInbox]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await loadComposerAndHistory();
    })();
    return () => {
      active = false;
    };
  }, [loadComposerAndHistory]);

  const handleMarkRead = async (notif) => {
    if (!notif.isRead) {
      try {
        const res = await notificationAPI.markAsRead(notif._id);
        setNotifications((prev) =>
          prev.map((n) => (n._id === notif._id ? { ...n, isRead: true } : n))
        );
        if (typeof res?.data?.unreadCount === 'number') {
          setUnreadCount(res.data.unreadCount);
        }
      } catch {
        // Ignore read error during open
      }
    }
    if (notif.actionUrl) {
      navigate(notif.actionUrl);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationAPI.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      setInboxError(err.message || 'Unable to mark all as read.');
    }
  };

  const filteredDepartments = useMemo(() => {
    const list = composerOptions?.departments || [];
    if (!institutionId) return list;
    return list.filter((d) => d.institutionId === institutionId);
  }, [composerOptions, institutionId]);

  const filteredBatches = useMemo(() => {
    const list = composerOptions?.batches || [];
    if (!institutionId) return list;
    return list.filter((b) => b.institutionId === institutionId);
  }, [composerOptions, institutionId]);

  const buildTargetFilters = () => {
    const parsedIds = userIdsInput
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      institutionId: institutionId || undefined,
      departmentId: departmentId || undefined,
      courseId: courseId || undefined,
      batch: batch.trim() || undefined,
      roleFilter: roleFilter.trim() || undefined,
      userIds: parsedIds.length > 0 ? parsedIds : undefined
    };
  };

  const handlePreviewAudience = async () => {
    setComposerError('');
    setComposerNotice('');
    try {
      const res = await notificationAPI.previewAudience({
        targetScope,
        targetFilters: buildTargetFilters()
      });
      setPreviewResult(res?.data || null);
    } catch (err) {
      setPreviewResult(null);
      setComposerError(err.message || 'Unable to preview target audience.');
    }
  };

  const handleSendAnnouncement = async (e) => {
    e.preventDefault();
    setComposerError('');
    setComposerNotice('');
    setSending(true);
    try {
      const res = await notificationAPI.dispatch({
        targetScope,
        targetFilters: buildTargetFilters(),
        priority,
        title: title.trim(),
        message: message.trim(),
        actionUrl: actionUrl.trim() || undefined
      });
      const delivery = res?.data?.delivery || {};
      setComposerNotice(
        `Notification dispatched (${delivery.deliveredCount || 0} delivered, ${delivery.failedCount || 0} failed across ${delivery.chunksProcessed || 0} chunk(s)).`
      );
      setTitle('');
      setMessage('');
      setActionUrl('');
      setPreviewResult(null);
      await loadComposerAndHistory();
    } catch (err) {
      setComposerError(err.message || 'Failed to dispatch notification.');
    } finally {
      setSending(false);
    }
  };

  const canDispatch = Boolean(composerOptions?.allowedScopes?.length > 0);

  return (
    <div style={{ maxWidth: 980, margin: '0 auto', display: 'grid', gap: '1.1rem' }}>
      <header
        className="card"
        style={{
          padding: '1.15rem 1.35rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.85rem'
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Bell size={20} />
            <span>Notification Center</span>
          </h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', color: 'var(--color-text-secondary)' }}>
            {unreadCount > 0 ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}` : 'All caught up'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${activeTab === 'inbox' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('inbox')}
          >
            <Bell size={14} />
            <span>Inbox</span>
          </button>
          {canDispatch && (
            <button
              type="button"
              className={`btn btn-sm ${activeTab === 'compose' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setActiveTab('compose')}
            >
              <Send size={14} />
              <span>Announcements &amp; Dispatch</span>
            </button>
          )}
        </div>
      </header>

      {activeTab === 'inbox' && (
        <section className="card" style={{ padding: '1.15rem 1.35rem', display: 'grid', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <Filter size={15} style={{ color: 'var(--color-text-muted)' }} />
              <select
                className="form-input"
                style={{ width: 'auto', minWidth: 160 }}
                value={resourceType}
                onChange={(e) => {
                  setResourceType(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter notifications by category"
              >
                {RESOURCE_FILTERS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.84rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={unreadOnly}
                  onChange={(e) => {
                    setUnreadOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                <span>Unread only</span>
              </label>
            </div>

            {unreadCount > 0 && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleMarkAllRead}>
                <CheckCheck size={14} />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {inboxError && <div className="alert-error">{inboxError}</div>}

          {loadingInbox ? (
            <LoadingState label="Loading notifications..." />
          ) : notifications.length === 0 ? (
            <EmptyState
              title="No notifications matching filter"
              description="Course updates, assignment grades, exam notices, and interview schedules will appear here."
            />
          ) : (
            <div style={{ display: 'grid', gap: '0.6rem' }}>
              {notifications.map((notif) => (
                <div
                  key={notif._id}
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: 'var(--radius-md, 10px)',
                    border: '1px solid var(--color-border)',
                    background: notif.isRead ? 'transparent' : 'var(--color-accent-subtle, rgba(37, 99, 235, 0.06))',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '0.85rem',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '0.94rem' }}>{notif.title}</strong>
                      <StatusBadge
                        status={notif.isRead ? 'READ' : 'UNREAD'}
                        label={notif.isRead ? 'Read' : 'New'}
                      />
                      {notif.resourceType && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>
                          {notif.resourceType}
                        </span>
                      )}
                    </div>
                    <p style={{ margin: '0.35rem 0 0', fontSize: '0.86rem', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                      {notif.message}
                    </p>
                    <div style={{ marginTop: '0.4rem', fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>
                      {formatDateTime(notif.createdAt)}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    {notif.actionUrl && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleMarkRead(notif)}
                      >
                        <span>Open</span>
                        <ArrowUpRight size={13} />
                      </button>
                    )}
                    {!notif.isRead && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleMarkRead({ ...notif, actionUrl: '' })}
                      >
                        <Check size={13} />
                        <span>Mark read</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {meta.pages > 1 && (
            <PaginationBar
              page={meta.page}
              pages={meta.pages}
              total={meta.total}
              onPageChange={(nextPage) => setPage(nextPage)}
            />
          )}
        </section>
      )}

      {activeTab === 'compose' && canDispatch && (
        <div style={{ display: 'grid', gap: '1.1rem' }}>
          <form className="card" onSubmit={handleSendAnnouncement} style={{ padding: '1.25rem 1.35rem', display: 'grid', gap: '0.85rem' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700 }}>
                Send Targeted Announcement
              </h2>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                Select an authorized scope, preview recipient count, and deliver in tracked batches.
              </p>
            </div>

            {composerError && <div className="alert-error">{composerError}</div>}
            {composerNotice && <div className="alert-success">{composerNotice}</div>}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="notif-scope">Target Scope</label>
                <select
                  id="notif-scope"
                  className="form-input"
                  value={targetScope}
                  onChange={(e) => {
                    setTargetScope(e.target.value);
                    setPreviewResult(null);
                  }}
                >
                  {composerOptions.allowedScopes.map((sc) => (
                    <option key={sc} value={sc}>
                      {SCOPE_LABELS[sc] || sc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="notif-priority">Priority</label>
                <select
                  id="notif-priority"
                  className="form-input"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  <option value="NORMAL">Normal</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
            </div>

            {(targetScope === 'INSTITUTION' ||
              targetScope === 'DEPARTMENT' ||
              targetScope === 'BATCH' ||
              targetScope === 'SELECTED_USERS' ||
              targetScope === 'USER') && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                {composerOptions.institutions.length > 0 && (
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="notif-inst">Institution</label>
                    <select
                      id="notif-inst"
                      className="form-input"
                      value={institutionId}
                      onChange={(e) => {
                        setInstitutionId(e.target.value);
                        setDepartmentId('');
                        setPreviewResult(null);
                      }}
                    >
                      <option value="">Select institution...</option>
                      {composerOptions.institutions.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {targetScope === 'DEPARTMENT' && (
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="notif-dept">Department</label>
                    <select
                      id="notif-dept"
                      className="form-input"
                      value={departmentId}
                      onChange={(e) => {
                        setDepartmentId(e.target.value);
                        setPreviewResult(null);
                      }}
                    >
                      <option value="">Select department...</option>
                      {filteredDepartments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.code})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {targetScope === 'BATCH' && (
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="notif-batch">Batch</label>
                    <input
                      id="notif-batch"
                      type="text"
                      list="notif-batch-suggestions"
                      className="form-input"
                      value={batch}
                      onChange={(e) => setBatch(e.target.value)}
                      placeholder="e.g. 2026"
                    />
                    <datalist id="notif-batch-suggestions">
                      {filteredBatches.map((b) => (
                        <option key={`${b.institutionId}-${b.batch}`} value={b.batch} />
                      ))}
                    </datalist>
                  </div>
                )}

                {(targetScope === 'PLATFORM' || targetScope === 'INSTITUTION') && (
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" htmlFor="notif-role-filter">Role Filter (optional)</label>
                    <input
                      id="notif-role-filter"
                      type="text"
                      className="form-input"
                      value={roleFilter}
                      onChange={(e) => setRoleFilter(e.target.value)}
                      placeholder="e.g. STUDENT or PLACEMENT_HEAD"
                    />
                  </div>
                )}
              </div>
            )}

            {targetScope === 'COURSE' && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="notif-course">Course</label>
                <select
                  id="notif-course"
                  className="form-input"
                  value={courseId}
                  onChange={(e) => {
                    setCourseId(e.target.value);
                    setPreviewResult(null);
                  }}
                >
                  <option value="">Select course...</option>
                  {(composerOptions.courses || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(targetScope === 'SELECTED_USERS' || targetScope === 'USER') && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="notif-user-ids">
                  {targetScope === 'USER' ? 'Target User ID' : 'Target User IDs (comma or newline separated)'}
                </label>
                <input
                  id="notif-user-ids"
                  type="text"
                  className="form-input"
                  value={userIdsInput}
                  onChange={(e) => setUserIdsInput(e.target.value)}
                  placeholder="Enter MongoDB user IDs"
                />
              </div>
            )}

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="notif-title">Announcement Title</label>
              <input
                id="notif-title"
                type="text"
                className="form-input"
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Concise headline for recipients"
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="notif-msg">Message</label>
              <textarea
                id="notif-msg"
                rows={3}
                maxLength={1000}
                className="form-input"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write clear, actionable details..."
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="notif-action-url">Action Link (optional)</label>
              <input
                id="notif-action-url"
                type="text"
                className="form-input"
                value={actionUrl}
                onChange={(e) => setActionUrl(e.target.value)}
                placeholder="/courses or /exams"
              />
            </div>

            {previewResult && (
              <div
                style={{
                  padding: '0.65rem 0.85rem',
                  borderRadius: 'var(--radius-md, 8px)',
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-bg-subtle, rgba(148, 163, 184, 0.08))',
                  fontSize: '0.84rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem'
                }}
              >
                <Users size={15} />
                <span>
                  Estimated audience: <strong>{previewResult.estimatedCount}</strong> recipient(s) ({previewResult.summaryLabel})
                </span>
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary" onClick={handlePreviewAudience} disabled={sending}>
                <Users size={15} />
                <span>Preview Audience</span>
              </button>
              <button type="submit" className="btn btn-primary" disabled={sending}>
                <Send size={15} />
                <span>{sending ? 'Dispatching...' : 'Send Notification'}</span>
              </button>
            </div>
          </form>

          <section className="card" style={{ padding: '1.25rem 1.35rem', display: 'grid', gap: '0.75rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Recent Dispatch History</h2>
            {dispatches.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                No targeted announcements dispatched yet.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: '0.55rem' }}>
                {dispatches.map((d) => (
                  <div
                    key={d._id}
                    style={{
                      padding: '0.75rem 0.9rem',
                      borderRadius: 'var(--radius-md, 8px)',
                      border: '1px solid var(--color-border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                      flexWrap: 'wrap'
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: '0.9rem' }}>{d.title}</strong>
                      <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '0.15rem' }}>
                        Scope: {d.targetScope} • Delivered: {d.delivery?.deliveredCount || 0}/{d.delivery?.totalRecipients || 0} • Failed: {d.delivery?.failedCount || 0} • Chunks: {d.delivery?.chunksProcessed || 0} • {formatDateTime(d.createdAt)}
                      </div>
                    </div>
                    <StatusBadge
                      status={d.delivery?.status || 'PENDING'}
                      label={d.delivery?.status || 'PENDING'}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default NotificationsPage;
