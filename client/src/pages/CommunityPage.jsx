import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MessageSquare,
  ThumbsUp,
  Flag,
  Plus,
  Pin,
  Lock,
  Send,
  ShieldAlert,
  Search
} from 'lucide-react';
import { communityAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useRole } from '../hooks/useRole';
import { formatDateTime } from '../utils/adminFormatters';
import StatusBadge from '../components/ui/StatusBadge';
import LoadingState from '../components/ui/LoadingState';
import EmptyState from '../components/ui/EmptyState';

const CATEGORIES = ['QUESTION', 'DISCUSSION', 'CODE_REVIEW', 'RESOURCE', 'ANNOUNCEMENT'];
const REPORT_REASONS = ['SPAM', 'HARASSMENT', 'OFF_TOPIC', 'PLAGIARISM', 'INAPPROPRIATE', 'OTHER'];

const CommunityPage = () => {
  const { user, activeInstitutionId } = useAuth();
  const { isPlatformAdmin, institutionScopes } = useRole();

  const [posts, setPosts] = useState([]);
  const [selectedPost, setSelectedPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scopeFilter, setScopeFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Create Post form
  const [showComposer, setShowComposer] = useState(false);
  const [postForm, setPostForm] = useState({
    title: '',
    body: '',
    category: 'DISCUSSION',
    scope: 'GLOBAL',
    tagsText: ''
  });
  const [creating, setCreating] = useState(false);

  // Comment & Report state
  const [commentBody, setCommentBody] = useState('');
  const [reportingTarget, setReportingTarget] = useState(null);
  const [reportForm, setReportForm] = useState({ reason: 'SPAM', details: '' });

  const canModerateInst = institutionScopes.some((s) =>
    ['INSTITUTION_ADMIN', 'INSTITUTION_MODERATOR'].includes(s.role)
  );
  const canModerate = isPlatformAdmin || canModerateInst;
  const scopedInstId = activeInstitutionId || institutionScopes[0]?.institutionId || '';

  const loadPosts = useCallback(async () => {
    try {
      const res = await communityAPI.listPosts({
        scope: scopeFilter || undefined,
        category: categoryFilter || undefined,
        q: search.trim() || undefined
      });
      setPosts(res?.data?.posts || []);
      setError('');
    } catch (err) {
      setError(err.message || 'Unable to load community posts.');
    } finally {
      setLoading(false);
    }
  }, [scopeFilter, categoryFilter, search]);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadPosts();
    });
    return () => {
      active = false;
    };
  }, [user, loadPosts]);

  if (!user) {
    return (
      <div className="so-preview-page">
        <h1 style={{ margin: '0 0 0.5rem', fontSize: '1.45rem' }}>SpaceOne Community</h1>
        <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.92rem' }}>
          Sign in to ask technical questions, share code reviews, and join institution discussions.
        </p>
        <div style={{ display: 'flex', gap: '0.65rem', marginTop: '0.85rem' }}>
          <Link to="/login" className="btn btn-primary">Sign In</Link>
          <Link to="/coding" className="btn btn-secondary">Coding Arena</Link>
        </div>
      </div>
    );
  }

  const openPostDetail = async (postId) => {
    setError('');
    try {
      const res = await communityAPI.getPost(postId);
      setSelectedPost(res?.data?.post || null);
      setComments(res?.data?.comments || []);
    } catch (err) {
      setError(err.message || 'Unable to open discussion.');
    }
  };

  const handleCreatePost = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setCreating(true);
    try {
      const res = await communityAPI.createPost({
        title: postForm.title.trim(),
        body: postForm.body.trim(),
        category: postForm.category,
        scope: postForm.scope,
        institutionId: postForm.scope === 'INSTITUTION' ? scopedInstId : undefined,
        tags: postForm.tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      });
      setPostForm({ title: '', body: '', category: 'DISCUSSION', scope: 'GLOBAL', tagsText: '' });
      setShowComposer(false);
      setNotice('Discussion published.');
      await loadPosts();
      if (res?.data?.post?._id) {
        await openPostDetail(res.data.post._id);
      }
    } catch (err) {
      setError(err.message || 'Unable to publish post.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleUpvote = async (postId) => {
    try {
      const res = await communityAPI.toggleUpvote(postId);
      const { upvoteCount, hasUpvoted } = res?.data || {};
      setPosts((prev) =>
        prev.map((p) => (p._id === postId ? { ...p, upvoteCount, hasUpvoted } : p))
      );
      if (selectedPost?._id === postId) {
        setSelectedPost((prev) => (prev ? { ...prev, upvoteCount, hasUpvoted } : prev));
      }
    } catch (err) {
      setError(err.message || 'Unable to toggle upvote.');
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!selectedPost || !commentBody.trim()) return;
    setError('');
    try {
      await communityAPI.addComment(selectedPost._id, { body: commentBody.trim() });
      setCommentBody('');
      await openPostDetail(selectedPost._id);
      await loadPosts();
    } catch (err) {
      setError(err.message || 'Unable to post comment.');
    }
  };

  const handleModerate = async (postId, updates) => {
    setError('');
    setNotice('');
    try {
      await communityAPI.moderatePost(postId, updates);
      setNotice('Moderation action saved.');
      await loadPosts();
      if (selectedPost?._id === postId) {
        await openPostDetail(postId);
      }
    } catch (err) {
      setError(err.message || 'Moderation action failed.');
    }
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!reportingTarget) return;
    setError('');
    setNotice('');
    try {
      await communityAPI.reportContent({
        targetType: reportingTarget.targetType,
        targetId: reportingTarget.targetId,
        reason: reportForm.reason,
        details: reportForm.details.trim()
      });
      setReportingTarget(null);
      setReportForm({ reason: 'SPAM', details: '' });
      setNotice('Report submitted to moderation queue.');
    } catch (err) {
      setError(err.message || 'Unable to submit report.');
    }
  };

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', display: 'grid', gap: '1.1rem' }}>
      <header className="card" style={{ padding: '1.15rem 1.35rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <MessageSquare size={20} />
            <span>SpaceOne Community</span>
          </h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', color: 'var(--color-text-secondary)' }}>
            Technical Q&amp;A, peer code reviews, and campus channels scoped to your memberships.
          </p>
        </div>

        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowComposer((v) => !v)}>
          <Plus size={14} />
          <span>{showComposer ? 'Close Composer' : 'New Discussion'}</span>
        </button>
      </header>

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      {showComposer && (
        <form className="card" onSubmit={handleCreatePost} style={{ padding: '1.15rem 1.35rem', display: 'grid', gap: '0.75rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Start a Discussion</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
            <select
              className="form-input"
              value={postForm.category}
              onChange={(e) => setPostForm((p) => ({ ...p, category: e.target.value }))}
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <select
              className="form-input"
              value={postForm.scope}
              onChange={(e) => setPostForm((p) => ({ ...p, scope: e.target.value }))}
            >
              <option value="GLOBAL">Global Community</option>
              {scopedInstId && <option value="INSTITUTION">My Active Institution</option>}
            </select>
          </div>
          <input
            type="text"
            className="form-input"
            placeholder="Title"
            value={postForm.title}
            onChange={(e) => setPostForm((p) => ({ ...p, title: e.target.value }))}
            required
          />
          <textarea
            rows={4}
            className="form-input"
            placeholder="Share your question, approach, or resource..."
            value={postForm.body}
            onChange={(e) => setPostForm((p) => ({ ...p, body: e.target.value }))}
            required
          />
          <input
            type="text"
            className="form-input"
            placeholder="Tags (comma separated, e.g. dp, react, backend)"
            value={postForm.tagsText}
            onChange={(e) => setPostForm((p) => ({ ...p, tagsText: e.target.value }))}
          />
          <div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={creating}>
              <Send size={14} />
              <span>{creating ? 'Publishing...' : 'Publish Post'}</span>
            </button>
          </div>
        </form>
      )}

      <div className="card" style={{ padding: '0.85rem 1.1rem', display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <select
          className="form-input"
          style={{ width: 'auto' }}
          value={scopeFilter}
          onChange={(e) => setScopeFilter(e.target.value)}
          aria-label="Filter community posts by scope"
        >
          <option value="">All Accessible Scopes</option>
          <option value="GLOBAL">Global</option>
          {scopedInstId && <option value="INSTITUTION">Institution</option>}
        </select>

        <select
          className="form-input"
          style={{ width: 'auto' }}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter community posts by category"
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flex: 1, minWidth: 180 }}>
          <Search size={15} style={{ color: 'var(--color-text-muted)' }} />
          <input
            type="search"
            className="form-input"
            placeholder="Search discussions..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: selectedPost ? 'repeat(auto-fit, minmax(320px, 1fr))' : '1fr', gap: '1rem', alignItems: 'start' }}>
        <section className="card" style={{ padding: '1rem', display: 'grid', gap: '0.65rem' }}>
          {loading ? (
            <LoadingState label="Loading discussions..." />
          ) : posts.length === 0 ? (
            <EmptyState
              title="No discussions yet"
              description="Be the first to start a technical thread or peer code review."
            />
          ) : (
            posts.map((post) => (
              <div
                key={post._id}
                style={{
                  padding: '0.85rem',
                  border: selectedPost?._id === post._id ? '1.5px solid var(--color-accent)' : '1px solid var(--color-border)',
                  borderRadius: 10,
                  display: 'grid',
                  gap: '0.45rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-text-action"
                    style={{ textAlign: 'left', fontWeight: 700, fontSize: '0.96rem', padding: 0 }}
                    onClick={() => openPostDetail(post._id)}
                  >
                    {post.pinned && <Pin size={13} style={{ marginRight: 4 }} />}
                    {post.status === 'LOCKED' && <Lock size={13} style={{ marginRight: 4 }} />}
                    {post.title}
                  </button>
                  <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <StatusBadge status="ACTIVE" label={post.category} />
                    <StatusBadge
                      status={post.scope === 'INSTITUTION' ? 'VERIFIED' : 'PUBLISHED'}
                      label={post.scope === 'INSTITUTION' ? post.institutionId?.name || 'Institution' : 'Global'}
                    />
                  </div>
                </div>

                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                  {post.body.slice(0, 180)}{post.body.length > 180 ? '...' : ''}
                </p>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem', color: 'var(--color-text-muted)', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span>
                    By {post.authorId?.name || 'Member'} • {formatDateTime(post.createdAt)}
                  </span>
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${post.hasUpvoted ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => handleToggleUpvote(post._id)}
                    >
                      <ThumbsUp size={12} />
                      <span>{post.upvoteCount || 0}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openPostDetail(post._id)}
                    >
                      <MessageSquare size={12} />
                      <span>{post.commentCount || 0}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </section>

        {selectedPost && (
          <section className="card" style={{ padding: '1.1rem', display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>{selectedPost.title}</h2>
                <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '0.2rem' }}>
                  {selectedPost.authorId?.name || 'Member'} • {formatDateTime(selectedPost.createdAt)}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setReportingTarget({ targetType: 'POST', targetId: selectedPost._id })}
              >
                <Flag size={13} />
                <span>Report</span>
              </button>
            </div>

            <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '0.9rem', lineHeight: 1.55 }}>
              {selectedPost.body}
            </p>

            {canModerate && (
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', padding: '0.55rem', borderRadius: 8, border: '1px solid var(--color-border)' }}>
                <ShieldAlert size={14} />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleModerate(selectedPost._id, { pinned: !selectedPost.pinned })}
                >
                  {selectedPost.pinned ? 'Unpin' : 'Pin'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    handleModerate(selectedPost._id, {
                      status: selectedPost.status === 'LOCKED' ? 'ACTIVE' : 'LOCKED'
                    })
                  }
                >
                  {selectedPost.status === 'LOCKED' ? 'Unlock' : 'Lock Thread'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleModerate(selectedPost._id, { status: 'HIDDEN', moderationReason: 'Hidden by moderator' })}
                >
                  Hide Post
                </button>
              </div>
            )}

            <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '0.75rem', display: 'grid', gap: '0.6rem' }}>
              <h3 style={{ margin: 0, fontSize: '0.92rem' }}>Comments ({comments.length})</h3>
              {comments.map((c) => (
                <div key={c._id} style={{ padding: '0.6rem 0.75rem', border: '1px solid var(--color-border)', borderRadius: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>
                    <strong>{c.authorId?.name || 'Member'}</strong>
                    <span>{formatDateTime(c.createdAt)}</span>
                  </div>
                  <p style={{ margin: '0.3rem 0 0', fontSize: '0.85rem' }}>{c.body}</p>
                </div>
              ))}

              {selectedPost.status === 'ACTIVE' ? (
                <form onSubmit={handleAddComment} style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Write a helpful reply..."
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    required
                  />
                  <button type="submit" className="btn btn-primary btn-sm">Reply</button>
                </form>
              ) : (
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                  Thread is {selectedPost.status.toLowerCase()}; replies disabled.
                </p>
              )}
            </div>
          </section>
        )}
      </div>

      {reportingTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1050, padding: '1rem' }}>
          <form className="card" onSubmit={handleSubmitReport} style={{ maxWidth: 420, width: '100%', padding: '1.15rem', display: 'grid', gap: '0.75rem', background: 'var(--color-surface, #fff)' }}>
            <h3 style={{ margin: 0 }}>Report Content</h3>
            <select
              className="form-input"
              value={reportForm.reason}
              onChange={(e) => setReportForm((p) => ({ ...p, reason: e.target.value }))}
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <textarea
              rows={3}
              className="form-input"
              placeholder="Optional moderation context..."
              value={reportForm.details}
              onChange={(e) => setReportForm((p) => ({ ...p, details: e.target.value }))}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReportingTarget(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm">Submit Report</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default CommunityPage;
