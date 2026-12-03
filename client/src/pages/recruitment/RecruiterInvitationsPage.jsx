import { useEffect, useState } from 'react';
import { Check, Mail, Send, X } from 'lucide-react';
import { recruitmentAPI } from '../../services/api';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDate, formatStatusLabel } from '../../utils/formatters';
import '../../styles/recruitment.css';

const RecruiterInvitationsPage = () => {
  const [tab, setTab] = useState('invitations'); // 'invitations' | 'contact'
  const [invitations, setInvitations] = useState([]);
  const [contactRequests, setContactRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = async () => {
    const [invRes, contactRes] = await Promise.all([
      recruitmentAPI.listMyInvitations(),
      recruitmentAPI.listMyContactRequests()
    ]);
    if (invRes.success) setInvitations(invRes.data?.invitations || []);
    if (contactRes.success) setContactRequests(contactRes.data?.requests || []);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await loadAll();
      } catch (err) {
        if (active) setError(err.message || 'Unable to load invitations.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleRespondInvitation = async (invitationId, action) => {
    setError('');
    setNotice('');
    try {
      await recruitmentAPI.respondToInvitation(invitationId, { action });
      setNotice(`Invitation ${action.toLowerCase()}.`);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Unable to respond to invitation.');
    }
  };

  const handleRespondContact = async (requestId, action) => {
    setError('');
    setNotice('');
    try {
      await recruitmentAPI.respondToContactRequest(requestId, { action });
      setNotice(`Contact request ${action.toLowerCase()}.`);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Unable to update contact request.');
    }
  };

  if (loading) return <LoadingState message="Loading invitations and contact requests..." />;

  return (
    <div className="so-profile-shell" style={{ maxWidth: 1040 }}>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Recruiter Invitations</h1>
          <p className="adm-page-sub">
            Respond to direct opportunity invitations and manage recruiter contact permissions.
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <button
          type="button"
          className={`btn btn-sm ${tab === 'invitations' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setTab('invitations')}
        >
          <Send size={14} /> Opportunity Invitations ({invitations.length})
        </button>
        <button
          type="button"
          className={`btn btn-sm ${tab === 'contact' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setTab('contact')}
        >
          <Mail size={14} /> Contact Requests ({contactRequests.length})
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      {tab === 'invitations' ? (
        invitations.length === 0 ? (
          <EmptyState
            title="No recruiter invitations yet"
            description="When recruiters invite you to apply for an opportunity, it will appear here."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            {invitations.map((inv) => (
              <div key={inv._id} className="card" style={{ padding: '1.15rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <h3 style={{ margin: 0, fontSize: '1.04rem' }}>
                        {inv.opportunityId?.title || 'Opportunity Invitation'}
                      </h3>
                      <StatusBadge status={inv.status} label={formatStatusLabel(inv.status)} />
                    </div>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                      From <strong>{inv.organizationId?.companyName || 'Recruiter Organization'}</strong> •{' '}
                      Received {formatDate(inv.createdAt)}
                    </p>
                  </div>

                  {inv.status === 'PENDING' && (
                    <div style={{ display: 'flex', gap: '0.45rem' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleRespondInvitation(inv._id, 'ACCEPTED')}
                      >
                        <Check size={14} /> Accept
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleRespondInvitation(inv._id, 'DECLINED')}
                      >
                        <X size={14} /> Decline
                      </button>
                    </div>
                  )}
                </div>
                {inv.message && (
                  <p style={{ margin: '0.65rem 0 0', fontSize: '0.86rem', color: 'var(--color-text-secondary)' }}>
                    {inv.message}
                  </p>
                )}
              </div>
            ))}
          </div>
        )
      ) : contactRequests.length === 0 ? (
        <EmptyState
          title="No contact requests"
          description="Your email and phone stay private unless you explicitly accept a recruiter's contact request."
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {contactRequests.map((req) => (
            <div key={req._id} className="card" style={{ padding: '1.15rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
                      {req.organizationId?.companyName || 'Recruiter Organization'}
                    </h3>
                    <StatusBadge status={req.status} label={formatStatusLabel(req.status)} />
                  </div>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                    Requested {formatDate(req.createdAt)}
                    {req.opportunityId?.title ? ` • Role: ${req.opportunityId.title}` : ''}
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  {req.status === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleRespondContact(req._id, 'ACCEPTED')}
                      >
                        Approve Contact
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleRespondContact(req._id, 'REJECTED')}
                      >
                        Decline
                      </button>
                    </>
                  )}
                  {req.status === 'ACCEPTED' && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleRespondContact(req._id, 'REVOKED')}
                    >
                      Revoke Contact Access
                    </button>
                  )}
                </div>
              </div>
              {req.message && (
                <p style={{ margin: '0.6rem 0 0', fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
                  {req.message}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default RecruiterInvitationsPage;
