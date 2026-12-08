import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, UserCheck } from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useRole } from '../../hooks/useRole';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import ConfirmDialog from '../../components/ui/ConfirmDialog';

const RecruiterSavedCandidatesPage = () => {
  const { activeRecruiterOrgId } = useAuth();
  const { isPlatformSuperAdmin, isPlatformAdmin, recruiterScopes } = useRole();
  const needsOrgSelection =
    (isPlatformSuperAdmin || isPlatformAdmin) &&
    recruiterScopes.length === 0 &&
    !activeRecruiterOrgId;
  const [shortlists, setShortlists] = useState([]);
  const [loading, setLoading] = useState(() => !needsOrgSelection);
  const [error, setError] = useState('');
  const [removeTarget, setRemoveTarget] = useState(null);

  useEffect(() => {
    if (needsOrgSelection) {
      return undefined;
    }
    let active = true;
    (async () => {
      try {
        const res = await recruiterAPI.listShortlists();
        if (active && res.success) {
          setShortlists(res.data?.shortlists || []);
        }
      } catch (err) {
        if (active) setError(err.message || 'Unable to load saved candidates.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeRecruiterOrgId, needsOrgSelection]);

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    try {
      await recruiterAPI.removeShortlist(removeTarget.candidate.id);
      setShortlists((prev) => prev.filter((item) => item.id !== removeTarget.id));
      setRemoveTarget(null);
    } catch (err) {
      setError(err.message || 'Unable to remove candidate.');
    }
  };

  if (loading) return <LoadingState message="Loading saved candidates..." />;
  if (needsOrgSelection) {
    return (
      <div className="rec-shell-page">
        <div className="card" style={{ padding: '1.5rem' }}>
          <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem' }}>Select an Employer Organization</h2>
          <p style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: '0.88rem' }}>
            Use the Active Employer Organization selector in the top bar to view shortlists saved by a specific employer organization.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rec-shell-page">
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Saved Candidates</h1>
          <p className="adm-page-sub">Shortlisted talent organized across your recruiter team.</p>
        </div>
        <Link to="/recruiter/talent" className="btn btn-primary btn-sm">
          Discover More Talent
        </Link>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {shortlists.length === 0 ? (
        <EmptyState
          title="No saved candidates yet"
          description="Save discoverable candidates from Find Talent or AI Talent Search to track them here."
        />
      ) : (
        <div className="rec-grid-3">
          {shortlists.map((item) => (
            <div key={item.id} className="rec-candidate-card">
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: '0.96rem' }}>{item.candidate.name}</h3>
                  <span className="rec-chip">{item.listName}</span>
                </div>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                  {item.candidate.headline || 'SpaceOne Candidate'}
                </p>
                <div className="rec-chip-row" style={{ marginTop: '0.6rem' }}>
                  {(item.candidate.skills || []).slice(0, 5).map((sk) => (
                    <span key={sk} className="rec-chip">{sk}</span>
                  ))}
                </div>
                {item.privateNotes && (
                  <p style={{ margin: '0.6rem 0 0', fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                    <strong>Note:</strong> {item.privateNotes}
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <Link to={`/recruiter/talent/${item.candidate.id}`} className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                  <UserCheck size={14} />
                  <span>View Profile</span>
                </Link>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setRemoveTarget(item)}
                  aria-label="Remove saved candidate"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove from Saved Candidates?"
        message={`Remove ${removeTarget?.candidate?.name || 'this candidate'} from your organization shortlist?`}
        confirmLabel="Remove"
        danger
        onConfirm={handleConfirmRemove}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
};

export default RecruiterSavedCandidatesPage;
