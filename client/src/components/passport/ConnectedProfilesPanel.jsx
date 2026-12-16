import { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlink
} from 'lucide-react';
import StatusBadge from '../ui/StatusBadge';
import LoadingState from '../ui/LoadingState';
import { formatDate } from '../../utils/formatters';
import { formatDisplayUrl, isSafeExternalUrl } from '../../utils/codingProfileLinks';
import {
  formatOwnershipLabel,
  formatProvenanceLabel,
  validateManualProfileUrlClient
} from '../../utils/profileIntegrations';

const VISIBILITY_OPTIONS = [
  { value: 'PRIVATE', label: 'Private (Only Me)' },
  { value: 'INSTITUTION', label: 'My Institution' },
  { value: 'RECRUITERS', label: 'Verified Recruiters' },
  { value: 'PUBLIC', label: 'Public Passport' }
];

const ConnectedProfilesPanel = ({
  providers = [],
  loading = false,
  onInitiateOAuth,
  onConnectPublicHandle,
  onStartCfChallenge,
  onVerifyCfOwnership,
  onSaveManual,
  onSync,
  onDisconnect,
  onVisibilityChange,
  onSaveGitHubRepos
}) => {
  const [cfHandle, setCfHandle] = useState('');
  const [manualEditing, setManualEditing] = useState(null);
  const [manualForm, setManualForm] = useState({
    username: '',
    profileUrl: '',
    reportedSolvedCount: '',
    reportedRating: '',
    notes: ''
  });
  const [repoModalOpen, setRepoModalOpen] = useState(false);
  const [selectedRepoIds, setSelectedRepoIds] = useState([]);
  const [busyId, setBusyId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  if (loading) {
    return <LoadingState message="Loading connected external platforms..." />;
  }

  const runAction = async (key, fn) => {
    setBusyId(key);
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await fn();
    } catch (err) {
      setErrorMsg(err.message || 'Integration action failed.');
    } finally {
      setBusyId('');
    }
  };

  const openManualEditor = (item) => {
    const conn = item.connection;
    setManualEditing(item.id);
    setManualForm({
      username: conn?.username || '',
      profileUrl: conn?.profileUrl || '',
      reportedSolvedCount: conn?.manualStats?.reportedSolvedCount ?? '',
      reportedRating: conn?.manualStats?.reportedRating ?? '',
      notes: conn?.manualStats?.notes || ''
    });
    setErrorMsg('');
  };

  const handleManualSubmit = async (e, providerId) => {
    e.preventDefault();
    const check = validateManualProfileUrlClient({
      provider: providerId,
      username: manualForm.username,
      profileUrl: manualForm.profileUrl
    });
    if (!check.valid) {
      setErrorMsg(check.message);
      return;
    }

    const hasStats =
      manualForm.reportedSolvedCount !== '' ||
      manualForm.reportedRating !== '' ||
      manualForm.notes.trim() !== '';

    await runAction(`manual:${providerId}`, async () => {
      await onSaveManual(providerId, {
        username: manualForm.username.trim(),
        profileUrl: manualForm.profileUrl.trim(),
        manualStats: hasStats
          ? {
              reportedSolvedCount:
                manualForm.reportedSolvedCount === '' ? null : Number(manualForm.reportedSolvedCount),
              reportedRating:
                manualForm.reportedRating === '' ? null : Number(manualForm.reportedRating),
              notes: manualForm.notes.trim()
            }
          : null
      });
      setManualEditing(null);
      setNoticeMsg('Manual profile link saved cleanly (marked as user-provided).');
    });
  };

  const ghProvider = providers.find((p) => p.id === 'github');
  const ghRepos = ghProvider?.latestSnapshot?.repositories || [];

  const openRepoSelector = () => {
    const existingIds = (ghProvider?.connection?.selectedRepositories || []).map((r) => String(r.repoId));
    setSelectedRepoIds(existingIds);
    setRepoModalOpen((prev) => !prev);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 className="dash-panel-title" style={{ margin: 0 }}>Connected Coding &amp; Professional Profiles</h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
            Automatic OAuth/public API syncs keep private data excluded; manual links are clearly labeled without scraping.
          </p>
        </div>
      </div>

      {errorMsg && <div className="alert-error">{errorMsg}</div>}
      {noticeMsg && <div className="alert-success">{noticeMsg}</div>}

      <div className="rec-grid-2">
        {providers.map((item) => {
          const conn = item.connection;
          const isConnected = Boolean(conn && conn.connectionStatus !== 'DISCONNECTED');
          const isOAuth = item.connectionMethod === 'OAUTH';
          const isManual = item.connectionMethod === 'MANUAL_URL';
          const isCodeforces = item.id === 'codeforces';
          const awaitingCreds = isOAuth && !item.configured;
          const isVerified = conn?.ownershipStatus?.startsWith('VERIFIED');

          return (
            <section
              key={item.id}
              className="card"
              style={{
                padding: '1.15rem 1.25rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '0.85rem'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1rem', color: 'var(--color-text-primary)' }}>
                        {item.displayName}
                      </strong>
                      <StatusBadge
                        status={isConnected ? 'ACTIVE' : awaitingCreds ? 'PENDING' : 'INACTIVE'}
                        label={
                          isConnected
                            ? 'Connected'
                            : awaitingCreds
                              ? 'Awaiting Credentials'
                              : 'Not Connected'
                        }
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.35rem', fontSize: '0.76rem', color: 'var(--color-text-secondary)' }}>
                      <span>{item.supportsAutoSync ? 'Automatic API Sync' : 'Manual Profile Link'}</span>
                      <span>•</span>
                      <span>{formatProvenanceLabel(item.defaultProvenance)}</span>
                      {isConnected && (
                        <>
                          <span>•</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            {isVerified ? <ShieldCheck size={12} style={{ color: 'var(--color-success)' }} /> : <ShieldAlert size={12} />}
                            {formatOwnershipLabel(conn.ownershipStatus)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {isConnected && (
                    <select
                      className="adm-select"
                      aria-label={`${item.displayName} visibility`}
                      value={conn.visibility || 'PRIVATE'}
                      onChange={(e) =>
                        runAction(`vis:${item.id}`, () => onVisibilityChange(item.id, e.target.value))
                      }
                      disabled={busyId === `vis:${item.id}`}
                      style={{ fontSize: '0.76rem', padding: '0.28rem 0.5rem' }}
                    >
                      {VISIBILITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {isConnected ? (
                  <div style={{ marginTop: '0.65rem', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong style={{ color: 'var(--color-text-primary)' }}>
                        {conn.username || formatDisplayUrl(conn.profileUrl)}
                      </strong>
                      {isSafeExternalUrl(conn.profileUrl) && (
                        <a
                          href={conn.profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.8rem' }}
                        >
                          <span>View profile</span>
                          <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                    <div style={{ marginTop: '0.25rem', fontSize: '0.78rem' }}>
                      {conn.lastSyncedAt
                        ? `Last synced: ${formatDate(conn.lastSyncedAt)}`
                        : isManual
                          ? 'Manual link only (no live auto-sync)'
                          : 'Synced status pending'}
                    </div>
                    {conn.lastError && (
                      <p className="alert-error" style={{ marginTop: '0.45rem', padding: '0.45rem 0.65rem', fontSize: '0.78rem' }}>
                        {conn.lastError}
                      </p>
                    )}
                  </div>
                ) : (
                  <p style={{ margin: '0.6rem 0 0', fontSize: '0.82rem', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                    {(item.limitations && item.limitations[0]) || 'Connect this profile to include its evidence in Career Passport.'}
                  </p>
                )}

                {/* Codeforces connect / challenge UI */}
                {isCodeforces && !isConnected && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!cfHandle.trim()) return;
                      runAction('cf:connect', async () => {
                        await onConnectPublicHandle(cfHandle.trim());
                        setCfHandle('');
                        setNoticeMsg('Codeforces handle connected and synced via public API.');
                      });
                    }}
                    style={{ display: 'flex', gap: '0.5rem', marginTop: '0.7rem' }}
                  >
                    <input
                      className="adm-input"
                      placeholder="Codeforces handle (e.g. tourist)"
                      value={cfHandle}
                      onChange={(e) => setCfHandle(e.target.value)}
                      style={{ flex: 1 }}
                    />
                    <button type="submit" className="btn btn-primary btn-sm" disabled={busyId === 'cf:connect' || !cfHandle.trim()}>
                      {busyId === 'cf:connect' ? 'Connecting...' : 'Connect'}
                    </button>
                  </form>
                )}

                {isCodeforces && isConnected && conn.ownershipStatus !== 'VERIFIED_CHALLENGE' && (
                  <div style={{ marginTop: '0.65rem', padding: '0.6rem 0.75rem', borderRadius: 'var(--radius-md)', background: 'var(--color-surface-subtle)', fontSize: '0.8rem' }}>
                    {conn.verificationChallenge?.token ? (
                      <>
                        <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>Verification Token: <code>{conn.verificationChallenge.token}</code></div>
                        <p style={{ margin: '0 0 0.5rem', color: 'var(--color-text-secondary)' }}>
                          {conn.verificationChallenge.instructions}
                        </p>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() =>
                            runAction('cf:verify', async () => {
                              const res = await onVerifyCfOwnership();
                              setNoticeMsg(res?.message || 'Verification checked.');
                            })
                          }
                          disabled={busyId === 'cf:verify'}
                        >
                          <CheckCircle2 size={13} />
                          <span>{busyId === 'cf:verify' ? 'Checking...' : 'Verify Ownership Now'}</span>
                        </button>
                      </>
                    ) : (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span style={{ color: 'var(--color-text-secondary)' }}>Verify ownership via temporary handle bio/name token.</span>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => runAction('cf:challenge', () => onStartCfChallenge())}
                          disabled={busyId === 'cf:challenge'}
                        >
                          Start Challenge
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Manual profile link editor */}
                {isManual && manualEditing === item.id && (
                  <form
                    onSubmit={(e) => handleManualSubmit(e, item.id)}
                    style={{ marginTop: '0.75rem', padding: '0.75rem', borderRadius: 'var(--radius-md)', background: 'var(--color-surface-subtle)', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}
                  >
                    <input
                      className="adm-input"
                      placeholder={`${item.displayName} username/handle`}
                      value={manualForm.username}
                      onChange={(e) => setManualForm((p) => ({ ...p, username: e.target.value }))}
                    />
                    <input
                      className="adm-input"
                      placeholder={`https://... (${item.displayName} profile URL)`}
                      value={manualForm.profileUrl}
                      onChange={(e) => setManualForm((p) => ({ ...p, profileUrl: e.target.value }))}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                      <input
                        className="adm-input"
                        type="number"
                        min="0"
                        placeholder="Solved (user-reported)"
                        value={manualForm.reportedSolvedCount}
                        onChange={(e) => setManualForm((p) => ({ ...p, reportedSolvedCount: e.target.value }))}
                      />
                      <input
                        className="adm-input"
                        type="number"
                        min="0"
                        placeholder="Rating (user-reported)"
                        value={manualForm.reportedRating}
                        onChange={(e) => setManualForm((p) => ({ ...p, reportedRating: e.target.value }))}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '0.45rem', justifyContent: 'flex-end' }}>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setManualEditing(null)}>
                        Cancel
                      </button>
                      <button type="submit" className="btn btn-primary btn-sm" disabled={busyId === `manual:${item.id}`}>
                        {busyId === `manual:${item.id}` ? 'Saving...' : 'Save Link'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Action bar */}
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', paddingTop: '0.5rem', borderTop: '1px solid var(--color-border-subtle)' }}>
                {isOAuth && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={awaitingCreds || busyId === `oauth:${item.id}`}
                    onClick={() => runAction(`oauth:${item.id}`, () => onInitiateOAuth(item.id))}
                    title={awaitingCreds ? 'OAuth client credentials not configured yet' : ''}
                  >
                    <Link2 size={13} />
                    <span>
                      {awaitingCreds
                        ? 'Credentials Needed'
                        : isConnected
                          ? `Reconnect ${item.displayName}`
                          : `Connect ${item.displayName}`}
                    </span>
                  </button>
                )}

                {item.id === 'github' && isConnected && ghRepos.length > 0 && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={openRepoSelector}>
                    Select Repos ({(conn.selectedRepositories || []).length})
                  </button>
                )}

                {isManual && manualEditing !== item.id && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => openManualEditor(item)}>
                    <Link2 size={13} />
                    <span>{isConnected ? 'Edit Link / Notes' : `Add ${item.displayName} Link`}</span>
                  </button>
                )}

                {isConnected && item.supportsAutoSync && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busyId === `sync:${item.id}`}
                    onClick={() =>
                      runAction(`sync:${item.id}`, async () => {
                        await onSync(item.id);
                        setNoticeMsg(`${item.displayName} profile synchronized.`);
                      })
                    }
                  >
                    <RefreshCw size={13} />
                    <span>{busyId === `sync:${item.id}` ? 'Syncing...' : 'Sync'}</span>
                  </button>
                )}

                {isConnected && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busyId === `disc:${item.id}`}
                    onClick={() =>
                      runAction(`disc:${item.id}`, async () => {
                        await onDisconnect(item.id);
                        setNoticeMsg(`${item.displayName} disconnected and synced snapshots removed.`);
                      })
                    }
                  >
                    {isManual ? <Trash2 size={13} /> : <Unlink size={13} />}
                    <span>{isManual ? 'Remove' : 'Disconnect'}</span>
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Featured GitHub Repositories Picker */}
      {repoModalOpen && ghRepos.length > 0 && (
        <section className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '0.96rem' }}>Select Featured Public GitHub Repositories (max 6)</h3>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
                Chosen public repositories highlight practical work in your Career Passport.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busyId === 'gh:repos'}
              onClick={() =>
                runAction('gh:repos', async () => {
                  await onSaveGitHubRepos(selectedRepoIds);
                  setRepoModalOpen(false);
                  setNoticeMsg('Featured GitHub repositories updated.');
                })
              }
            >
              Save Selection
            </button>
          </div>
          <div className="rec-grid-2">
            {ghRepos.slice(0, 14).map((repo) => {
              const id = String(repo.repoId);
              const checked = selectedRepoIds.includes(id);
              return (
                <label
                  key={id}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.55rem',
                    padding: '0.6rem 0.75rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--color-border-subtle)',
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      if (e.target.checked) {
                        if (selectedRepoIds.length < 6) setSelectedRepoIds((prev) => [...prev, id]);
                      } else {
                        setSelectedRepoIds((prev) => prev.filter((x) => x !== id));
                      }
                    }}
                  />
                  <div style={{ fontSize: '0.82rem' }}>
                    <strong>{repo.name}</strong> {repo.language ? `• ${repo.language}` : ''} • {repo.stargazersCount || 0} stars
                    {repo.description && (
                      <div style={{ color: 'var(--color-text-secondary)', fontSize: '0.76rem', marginTop: '0.15rem' }}>
                        {repo.description}
                      </div>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

export default ConnectedProfilesPanel;
