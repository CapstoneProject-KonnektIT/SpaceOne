import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, ArrowUpRight, Check } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { notificationAPI } from '../../services/api';

const formatRelativeTime = (isoString) => {
  if (!isoString) return '';
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoString).toLocaleDateString();
};

const NotificationBell = ({ compact = false }) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const anchorRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;

    const load = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res = await notificationAPI.list({ limit: 15 });
        if (!cancelled && res.success && res.data) {
          setNotifications(res.data.notifications || []);
          setUnreadCount(res.data.unreadCount || 0);
        }
      } catch {
        // Ignore transient network failures
      }
    };

    load();
    const timer = window.setInterval(load, 60000);
    const onVisibility = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user]);

  if (!user) return null;

  const handleToggle = async () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      setLoading(true);
      try {
        const res = await notificationAPI.list({ limit: 15 });
        if (res.success && res.data) {
          setNotifications(res.data.notifications || []);
          setUnreadCount(res.data.unreadCount || 0);
        }
      } catch {
        // Keep existing cache
      } finally {
        setLoading(false);
      }
    }
  };

  const handleOpenItem = async (notif) => {
    setOpen(false);
    if (!notif.isRead) {
      try {
        const res = await notificationAPI.markAsRead(notif._id);
        setNotifications((prev) =>
          prev.map((item) => (item._id === notif._id ? { ...item, isRead: true } : item))
        );
        if (res.data && typeof res.data.unreadCount === 'number') {
          setUnreadCount(res.data.unreadCount);
        } else {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
      } catch {
        // Navigate regardless
      }
    }
    if (notif.actionUrl) {
      navigate(notif.actionUrl);
    }
  };

  const handleMarkSingle = async (e, notifId) => {
    e.stopPropagation();
    try {
      const res = await notificationAPI.markAsRead(notifId);
      setNotifications((prev) =>
        prev.map((item) => (item._id === notifId ? { ...item, isRead: true } : item))
      );
      if (res.data && typeof res.data.unreadCount === 'number') {
        setUnreadCount(res.data.unreadCount);
      }
    } catch {
      // Ignore
    }
  };

  const handleMarkAll = async () => {
    try {
      await notificationAPI.markAllAsRead();
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="topbar-popover-anchor" ref={anchorRef}>
      <button
        type="button"
        className={`topbar-icon-btn ${open ? 'active' : ''}`}
        onClick={handleToggle}
        aria-label="Notifications"
        aria-expanded={open}
        data-testid="notif-bell-btn"
        style={{
          position: 'relative',
          width: compact ? '34px' : undefined,
          height: compact ? '34px' : undefined
        }}
      >
        <Bell size={18} strokeWidth={1.9} />
        {unreadCount > 0 && (
          <span className="so-notif-badge" data-testid="notif-unread-badge">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="topbar-dropdown notif-dropdown so-notif-popover" role="region" aria-label="Notifications">
          <div className="notif-dropdown-header">
            <h4>Notifications</h4>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span className="notif-count-pill">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </span>
              {unreadCount > 0 && (
                <button type="button" className="btn-text-action" onClick={handleMarkAll} style={{ fontSize: '0.75rem' }}>
                  Mark all read
                </button>
              )}
            </div>
          </div>

          <div className="notif-dropdown-body">
            {loading && notifications.length === 0 ? (
              <p className="notif-empty-text">Loading notifications...</p>
            ) : notifications.length === 0 ? (
              <p className="notif-empty-text">No notifications yet.</p>
            ) : (
              <div className="so-notif-list">
                {notifications.map((notif) => (
                  <div
                    key={notif._id}
                    role="button"
                    tabIndex={0}
                    className={`so-notif-item ${notif.isRead ? 'is-read' : 'is-unread'}`}
                    onClick={() => handleOpenItem(notif)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenItem(notif);
                      }
                    }}
                  >
                    <div className="so-notif-item-head">
                      <strong className="so-notif-title">
                        {!notif.isRead && <span className="so-notif-dot" aria-hidden="true" />}
                        {notif.title}
                      </strong>
                      <span className="so-notif-time">{formatRelativeTime(notif.createdAt)}</span>
                    </div>
                    <p className="so-notif-message">{notif.message}</p>
                    <div className="so-notif-item-foot">
                      <span className="so-notif-action">
                        {notif.actionUrl ? (
                          <>
                            <span>Open</span>
                            <ArrowUpRight size={13} />
                          </>
                        ) : null}
                      </span>
                      {!notif.isRead && (
                        <button
                          type="button"
                          className="so-notif-read-btn"
                          onClick={(e) => handleMarkSingle(e, notif._id)}
                        >
                          <Check size={12} />
                          <span>Mark read</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div
            style={{
              padding: '0.55rem 0.85rem',
              borderTop: '1px solid var(--color-border)',
              display: 'flex',
              justifyContent: 'center'
            }}
          >
            <button
              type="button"
              className="btn-text-action"
              onClick={() => {
                setOpen(false);
                navigate('/notifications');
              }}
              style={{ fontSize: '0.78rem', fontWeight: 600 }}
            >
              View all notifications
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
