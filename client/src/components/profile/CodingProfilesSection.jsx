import { useCallback, useEffect, useState } from 'react';
import {
  Code2,
  Plus,
  ExternalLink,
  Pencil,
  Trash2,
  Info,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import { codingPlatformAPI } from '../../services/api';
import { formatDisplayUrl, validateCodingProfileLink } from '../../utils/codingProfileLinks';
import ModalShell from '../ui/ModalShell';
import ConfirmDialog from '../ui/ConfirmDialog';
import EmptyState from '../ui/EmptyState';
import LoadingState from '../ui/LoadingState';

const EMPTY_FORM = { platformName: '', profileUrl: '' };

const CodingProfilesSection = ({ onCountChange }) => {
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await codingPlatformAPI.listMine();
      const items = res?.data?.profiles || res?.data?.links || res?.data || [];
      const list = Array.isArray(items) ? items : [];
      setProfiles(list);
      onCountChange?.(list.length);
    } catch (err) {
      setError(err.message || 'Unable to load coding profile links.');
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadProfiles();
    });
    return () => {
      active = false;
    };
  }, [loadProfiles]);

  const openAddModal = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setError('');
    setNotice('');
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setForm({
      platformName: item.platformName || '',
      profileUrl: item.profileUrl || ''
    });
    setFieldErrors({});
    setError('');
    setNotice('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const validation = validateCodingProfileLink(form);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    setSaving(true);
    setFieldErrors({});
    setError('');
    try {
      const payload = validation.normalized;
      if (editingItem?._id || editingItem?.id) {
        const id = editingItem._id || editingItem.id;
        await codingPlatformAPI.update(id, payload);
        setNotice(`Updated ${payload.platformName} profile link.`);
      } else {
        await codingPlatformAPI.create(payload);
        setNotice(`Added ${payload.platformName} profile link.`);
      }
      setModalOpen(false);
      await loadProfiles();
    } catch (err) {
      setError(err.message || 'Failed to save coding profile link.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget._id || deleteTarget.id;
    setDeleting(true);
    setError('');
    try {
      await codingPlatformAPI.remove(id);
      setNotice(`Removed ${deleteTarget.platformName || 'coding'} profile link.`);
      setDeleteTarget(null);
      await loadProfiles();
    } catch (err) {
      setError(err.message || 'Failed to remove coding profile link.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="card" style={{ padding: '1.5rem' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          flexWrap: 'wrap',
          marginBottom: '1rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <span
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: 'var(--color-primary-light)',
              color: 'var(--color-primary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Code2 size={18} />
          </span>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
              Coding Profiles
            </h2>
            <p style={{ margin: '0.15rem 0 0', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
              User-managed developer &amp; portfolio links displayed on your Career Passport
            </p>
          </div>
        </div>

        <button type="button" className="btn btn-primary btn-sm" onClick={openAddModal}>
          <Plus size={15} />
          <span>Add Profile Link</span>
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.65rem',
          padding: '0.85rem 1rem',
          borderRadius: 'var(--radius-md)',
          background: 'var(--color-surface-subtle)',
          border: '1px solid var(--color-border-subtle)',
          marginBottom: '1rem',
          fontSize: '0.82rem',
          color: 'var(--color-text-secondary)'
        }}
      >
        <Info size={16} style={{ color: 'var(--color-primary)', flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong style={{ color: 'var(--color-text-primary)' }}>Self-Managed External Links:</strong> SpaceOne stores
          only the platform label and URL you enter. No automated scraping, score fetching, or third-party syncing is
          performed.
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        </div>
      )}

      {notice && (
        <div className="alert-banner alert-success" role="status" style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CheckCircle2 size={16} />
            <span>{notice}</span>
          </div>
        </div>
      )}

      {loading ? (
        <LoadingState message="Loading your coding profile links..." />
      ) : profiles.length === 0 ? (
        <EmptyState
          icon={Code2}
          title="No coding profile links yet"
          description="Add any external engineering portfolio, competitive judge, or developer profile link to display on your Career Passport."
          action={
            <button type="button" className="btn btn-primary btn-sm" onClick={openAddModal}>
              <Plus size={14} />
              <span>Add Profile Link</span>
            </button>
          }
        />
      ) : (
        <div className="table-wrap" style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Platform Name</th>
                <th>Profile URL</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((item) => {
                const id = item._id || item.id;
                return (
                  <tr key={id}>
                    <td>
                      <span style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                        {item.platformName}
                      </span>
                    </td>
                    <td>
                      <a
                        href={item.profileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.82rem',
                          color: 'var(--color-primary)',
                          wordBreak: 'break-all'
                        }}
                      >
                        <span>{formatDisplayUrl(item.profileUrl)}</span>
                        <ExternalLink size={13} />
                      </a>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => openEditModal(item)}
                          title="Edit link"
                        >
                          <Pencil size={14} />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--color-error)' }}
                          onClick={() => setDeleteTarget(item)}
                          title="Remove link"
                        >
                          <Trash2 size={14} />
                          <span>Remove</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ModalShell
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingItem ? 'Edit Coding Profile Link' : 'Add Coding Profile Link'}
        subtitle="Enter any platform name and your public HTTP/HTTPS profile URL."
      >
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="cp-platform-name">
              Platform Name
            </label>
            <input
              id="cp-platform-name"
              type="text"
              className="form-input"
              value={form.platformName}
              onChange={(e) => setForm((prev) => ({ ...prev, platformName: e.target.value }))}
              placeholder="e.g. GitHub, Kaggle, University Judge, Portfolio"
              maxLength={80}
              required
              disabled={saving}
            />
            {fieldErrors.platformName && (
              <span style={{ fontSize: '0.78rem', color: 'var(--color-error)', marginTop: '0.25rem', display: 'block' }}>
                {fieldErrors.platformName}
              </span>
            )}
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="cp-profile-url">
              Profile URL
            </label>
            <input
              id="cp-profile-url"
              type="url"
              className="form-input"
              style={{ fontFamily: 'var(--font-mono)' }}
              value={form.profileUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, profileUrl: e.target.value }))}
              placeholder="https://github.com/your-handle"
              required
              disabled={saving}
            />
            {fieldErrors.profileUrl && (
              <span style={{ fontSize: '0.78rem', color: 'var(--color-error)', marginTop: '0.25rem', display: 'block' }}>
                {fieldErrors.profileUrl}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Profile Link'}
            </button>
          </div>
        </form>
      </ModalShell>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove coding profile link?"
        message={`This removes "${deleteTarget?.platformName || ''}" from your Profile and Career Passport. You can add it again anytime.`}
        confirmLabel="Remove Link"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </section>
  );
};

export default CodingProfilesSection;
