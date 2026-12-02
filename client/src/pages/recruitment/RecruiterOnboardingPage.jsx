import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, ArrowLeft, ShieldCheck } from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useRole } from '../../hooks/useRole';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatStatusLabel } from '../../utils/formatters';

const RecruiterOnboardingPage = () => {
  const navigate = useNavigate();
  const { refreshSession } = useAuth();
  const { recruiterScopes } = useRole();

  const [form, setForm] = useState({
    companyName: '',
    industry: '',
    website: '',
    headquarters: '',
    organizationSize: '11-50',
    contactEmail: '',
    contactPhone: '',
    description: '',
    businessEmailDomain: '',
    registrationNumber: '',
    verificationNotes: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await recruiterAPI.registerOrganization(form);
      await refreshSession();
      navigate('/recruiter');
    } catch (err) {
      setError(err.message || 'Unable to register recruiter organization.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: 820, margin: '0 auto', padding: '1.5rem 1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <Link to="/dashboard" className="btn btn-secondary btn-sm">
          <ArrowLeft size={15} />
          <span>Back to SpaceOne</span>
        </Link>
        {recruiterScopes.length > 0 && (
          <Link to="/recruiter" className="btn btn-primary btn-sm">
            Open Recruiter Portal
          </Link>
        )}
      </div>

      {recruiterScopes.length > 0 && (
        <div className="card" style={{ padding: '1rem 1.25rem', marginBottom: '1rem' }}>
          <h3 style={{ margin: '0 0 0.65rem', fontSize: '0.95rem' }}>Your Recruiter Organizations</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {recruiterScopes.map((s) => (
              <div key={s.organizationId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <div>
                  <strong>{s.organizationName}</strong>
                  <span style={{ marginLeft: '0.5rem', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                    {s.role === 'RECRUITER_ADMIN' ? 'Recruiter Admin' : 'Recruiter'}
                  </span>
                </div>
                <StatusBadge status={s.verificationStatus} label={formatStatusLabel(s.verificationStatus)} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card" style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.45rem' }}>
          <Building2 size={20} style={{ color: 'var(--color-primary)' }} />
          <h1 style={{ margin: 0, fontSize: '1.35rem' }}>Register Recruiter Organization</h1>
        </div>
        <p style={{ margin: '0 0 1.25rem', fontSize: '0.88rem', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
          Onboard your organization to draft opportunities, collaborate with your hiring team, and submit verification for discoverable talent search.
        </p>

        {error && (
          <div className="alert-error" style={{ marginBottom: '1rem' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="rec-grid-2">
            <div className="form-group">
              <label htmlFor="rec-org-name">Company Name *</label>
              <input
                id="rec-org-name"
                required
                minLength={2}
                value={form.companyName}
                onChange={(e) => setForm((p) => ({ ...p, companyName: e.target.value }))}
                placeholder="Acme Systems Inc."
              />
            </div>
            <div className="form-group">
              <label htmlFor="rec-org-industry">Industry</label>
              <input
                id="rec-org-industry"
                value={form.industry}
                onChange={(e) => setForm((p) => ({ ...p, industry: e.target.value }))}
                placeholder="Cloud Infrastructure / FinTech"
              />
            </div>
          </div>

          <div className="rec-grid-2">
            <div className="form-group">
              <label htmlFor="rec-org-web">Company Website</label>
              <input
                id="rec-org-web"
                type="url"
                value={form.website}
                onChange={(e) => setForm((p) => ({ ...p, website: e.target.value }))}
                placeholder="https://example.com"
              />
            </div>
            <div className="form-group">
              <label htmlFor="rec-org-hq">Headquarters</label>
              <input
                id="rec-org-hq"
                value={form.headquarters}
                onChange={(e) => setForm((p) => ({ ...p, headquarters: e.target.value }))}
                placeholder="Bengaluru, India"
              />
            </div>
          </div>

          <div className="rec-grid-3">
            <div className="form-group">
              <label htmlFor="rec-org-size">Organization Size</label>
              <select
                id="rec-org-size"
                value={form.organizationSize}
                onChange={(e) => setForm((p) => ({ ...p, organizationSize: e.target.value }))}
              >
                <option value="1-10">1-10 employees</option>
                <option value="11-50">11-50 employees</option>
                <option value="51-200">51-200 employees</option>
                <option value="201-500">201-500 employees</option>
                <option value="501-1000">501-1000 employees</option>
                <option value="1000+">1000+ employees</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="rec-org-email">Contact Email</label>
              <input
                id="rec-org-email"
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm((p) => ({ ...p, contactEmail: e.target.value }))}
                placeholder="talent@example.com"
              />
            </div>
            <div className="form-group">
              <label htmlFor="rec-org-domain">Work Email Domain</label>
              <input
                id="rec-org-domain"
                value={form.businessEmailDomain}
                onChange={(e) => setForm((p) => ({ ...p, businessEmailDomain: e.target.value }))}
                placeholder="example.com"
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="rec-org-desc">Company Description</label>
            <textarea
              id="rec-org-desc"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Share what your team builds and the roles you hire for..."
            />
          </div>

          <div className="rec-grid-2">
            <div className="form-group">
              <label htmlFor="rec-org-reg">Registration / Tax ID (Optional)</label>
              <input
                id="rec-org-reg"
                value={form.registrationNumber}
                onChange={(e) => setForm((p) => ({ ...p, registrationNumber: e.target.value }))}
                placeholder="CIN / EIN / Registration reference"
              />
            </div>
            <div className="form-group">
              <label htmlFor="rec-org-notes">Verification Notes (Optional)</label>
              <input
                id="rec-org-notes"
                value={form.verificationNotes}
                onChange={(e) => setForm((p) => ({ ...p, verificationNotes: e.target.value }))}
                placeholder="Links or notes for SpaceOne reviewers"
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', paddingTop: '0.5rem' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
              <ShieldCheck size={15} />
              <span>Initial status is Pending until reviewed by SpaceOne Admins.</span>
            </span>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Create Recruiter Organization'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default RecruiterOnboardingPage;
