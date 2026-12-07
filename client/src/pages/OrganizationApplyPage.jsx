import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, CheckCircle2, AlertCircle, Send } from 'lucide-react';
import { institutionAPI } from '../services/api';
import BrandMark from '../components/ui/BrandMark';

const ORG_TYPES = ['COLLEGE', 'UNIVERSITY', 'SCHOOL', 'TRAINING_INSTITUTE', 'CORPORATE'];

const OrganizationApplyPage = () => {
  const [form, setForm] = useState({
    organizationName: '',
    organizationType: 'UNIVERSITY',
    officialEmail: '',
    officialDomain: '',
    website: '',
    contactPersonName: '',
    contactEmail: '',
    contactPhone: '',
    country: '',
    address: '',
    expectedUserCount: '',
    description: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedApp, setSubmittedApp] = useState(null);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const payload = {
        ...form,
        expectedUserCount: form.expectedUserCount ? Number(form.expectedUserCount) : undefined
      };
      const res = await institutionAPI.submitApplication(payload);
      if (res.success) {
        setSubmittedApp(res.data?.application || { organizationName: form.organizationName, status: 'PENDING' });
      }
    } catch (err) {
      setError(err?.message || 'Unable to submit organization application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="so-auth-container" style={{ maxWidth: '640px', width: '100%' }}>
      <div className="so-auth-card" style={{ maxWidth: '640px' }}>
        <div className="so-auth-hairline" />

        <div className="so-auth-top">
          <div style={{ marginBottom: '0.85rem' }}>
            <BrandMark />
          </div>
          <h1 className="auth-title" style={{ marginTop: 0, display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            <Building2 size={22} /> Apply for Organization Workspace
          </h1>
          <p className="auth-subtitle">
            Submit your institution or company details for Super Admin verification before tenant provisioning.
          </p>
        </div>

        {error && (
          <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          </div>
        )}

        {submittedApp ? (
          <div
            style={{
              padding: '1.25rem',
              borderRadius: '12px',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              background: 'rgba(16, 185, 129, 0.08)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', fontWeight: 700 }}>
              <CheckCircle2 size={18} color="#10b981" /> Application Submitted ({submittedApp.status || 'PENDING'})
            </div>
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.9rem', color: 'var(--color-text-muted)' }}>
              Your onboarding request for <strong>{submittedApp.organizationName}</strong> is queued for SpaceOne Super Admin review. Once approved, your organization tenant will be provisioned and your primary contact will receive an administrator setup invitation.
            </p>
            <Link to="/login" className="btn btn-primary" style={{ display: 'inline-flex' }}>
              Return to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="org-name">
                  Organization Name *
                </label>
                <input
                  id="org-name"
                  className="form-input"
                  value={form.organizationName}
                  onChange={handleChange('organizationName')}
                  placeholder="e.g. Massachusetts Institute of Tech"
                  required
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="org-type">
                  Organization Type *
                </label>
                <select
                  id="org-type"
                  className="form-input"
                  value={form.organizationType}
                  onChange={handleChange('organizationType')}
                  disabled={submitting}
                >
                  {ORG_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type.replaceAll('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="org-official-email">
                  Official Email *
                </label>
                <input
                  id="org-official-email"
                  type="email"
                  className="form-input"
                  value={form.officialEmail}
                  onChange={handleChange('officialEmail')}
                  placeholder="admin@institution.edu"
                  required
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="org-domain">
                  Official Domain
                </label>
                <input
                  id="org-domain"
                  className="form-input"
                  value={form.officialDomain}
                  onChange={handleChange('officialDomain')}
                  placeholder="institution.edu"
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="org-contact-name">
                  Primary Contact Name *
                </label>
                <input
                  id="org-contact-name"
                  className="form-input"
                  value={form.contactPersonName}
                  onChange={handleChange('contactPersonName')}
                  placeholder="Dean / IT Director"
                  required
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="org-contact-email">
                  Contact Person Email *
                </label>
                <input
                  id="org-contact-email"
                  type="email"
                  className="form-input"
                  value={form.contactEmail}
                  onChange={handleChange('contactEmail')}
                  placeholder="director@institution.edu"
                  required
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="org-phone">
                  Contact Phone
                </label>
                <input
                  id="org-phone"
                  className="form-input"
                  value={form.contactPhone}
                  onChange={handleChange('contactPhone')}
                  placeholder="+1-555-0199"
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="org-country">
                  Country
                </label>
                <input
                  id="org-country"
                  className="form-input"
                  value={form.country}
                  onChange={handleChange('country')}
                  placeholder="India / United States"
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="org-website">
                  Website
                </label>
                <input
                  id="org-website"
                  type="url"
                  className="form-input"
                  value={form.website}
                  onChange={handleChange('website')}
                  placeholder="https://institution.edu"
                  disabled={submitting}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="org-users-est">
                  Estimated Seats / Users
                </label>
                <input
                  id="org-users-est"
                  type="number"
                  min="1"
                  className="form-input"
                  value={form.expectedUserCount}
                  onChange={handleChange('expectedUserCount')}
                  placeholder="500"
                  disabled={submitting}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="org-address">
                Address
              </label>
              <input
                id="org-address"
                className="form-input"
                value={form.address}
                onChange={handleChange('address')}
                placeholder="Campus / corporate headquarters address"
                disabled={submitting}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="org-desc">
                Program &amp; Onboarding Notes
              </label>
              <textarea
                id="org-desc"
                rows={3}
                className="form-input"
                value={form.description}
                onChange={handleChange('description')}
                placeholder="Tell us about the courses, coding labs, or cohort programs you plan to run."
                disabled={submitting}
              />
            </div>

            <button type="submit" className="btn btn-primary btn-auth-submit" disabled={submitting}>
              <Send size={16} />
              <span>{submitting ? 'Submitting application...' : 'Submit Organization Application'}</span>
            </button>
          </form>
        )}

        <div className="so-auth-footer">
          Already have an active workspace?{' '}
          <Link to="/login" className="auth-link">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
};

export default OrganizationApplyPage;
