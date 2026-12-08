import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  AlertCircle,
  MailCheck,
  Search,
  Send
} from 'lucide-react';
import { institutionAPI } from '../services/api';
import BrandMark from '../components/ui/BrandMark';

const ORG_TYPES = [
  { value: 'UNIVERSITY', label: 'University' },
  { value: 'COLLEGE', label: 'College' },
  { value: 'HIGH_SCHOOL', label: 'High School' },
  { value: 'ORGANIZATION', label: 'Organization / Training Institute' },
  { value: 'OTHER', label: 'Other' }
];

const OrganizationApplyPage = () => {
  const [activeTab, setActiveTab] = useState('apply');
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

  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [submittedApp, setSubmittedApp] = useState(null);

  const [statusEmail, setStatusEmail] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [statusResult, setStatusResult] = useState(null);
  const [responseNote, setResponseNote] = useState('');
  const [responseBusy, setResponseBusy] = useState(false);
  const [responseSuccess, setResponseSuccess] = useState('');

  const handleChange = (field) => (e) => {
    const nextVal = e.target.value;
    setForm((prev) => ({ ...prev, [field]: nextVal }));
    if (field === 'officialEmail') {
      setOtpVerified(false);
    }
  };

  const handleSendOtp = async () => {
    setError('');
    setInfoMsg('');
    if (!form.officialEmail.trim()) {
      setError('Enter your official organization email first.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await institutionAPI.sendApplicationOtp({
        officialEmail: form.officialEmail.trim(),
        organizationName: form.organizationName.trim() || 'Your Institution'
      });
      setOtpSent(true);
      setOtpVerified(false);
      setDevOtpHint(res?.data?.devOtp || '');
      setInfoMsg(`Verification code sent to ${res?.data?.officialEmail || form.officialEmail.trim()}.`);
    } catch (err) {
      setError(err?.message || 'Unable to send OTP to official email.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError('');
    setInfoMsg('');
    if (!otpCode.trim()) {
      setError('Enter the 6-digit OTP code sent to your official email.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await institutionAPI.verifyApplicationOtp({
        officialEmail: form.officialEmail.trim(),
        otp: otpCode.trim()
      });
      if (res?.data?.verified) {
        setOtpVerified(true);
        setInfoMsg('Official organization email verified. Complete and submit your application below.');
      }
    } catch (err) {
      setError(err?.message || 'OTP verification failed.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    if (!otpVerified) {
      setError('Please verify your official organization email via OTP before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...form,
        contactNumber: form.contactPhone,
        expectedUserCount: form.expectedUserCount ? Number(form.expectedUserCount) : undefined
      };
      const res = await institutionAPI.submitApplication(payload);
      if (res.success) {
        setSubmittedApp(
          res.data?.application || {
            organizationName: form.organizationName,
            officialEmail: form.officialEmail,
            status: 'PENDING'
          }
        );
      }
    } catch (err) {
      setError(err?.message || 'Unable to submit organization application.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckStatus = async (e) => {
    e.preventDefault();
    setStatusError('');
    setResponseSuccess('');
    if (!statusEmail.trim()) {
      setStatusError('Enter the official email used on the application.');
      return;
    }
    setStatusBusy(true);
    try {
      const res = await institutionAPI.getApplicationStatus({ officialEmail: statusEmail.trim() });
      setStatusResult(res.data?.application || null);
    } catch (err) {
      setStatusResult(null);
      setStatusError(err?.message || 'Unable to find application status.');
    } finally {
      setStatusBusy(false);
    }
  };

  const handleSubmitAdditionalInfo = async (e) => {
    e.preventDefault();
    if (!statusResult?._id) return;
    setStatusError('');
    setResponseSuccess('');
    setResponseBusy(true);
    try {
      const res = await institutionAPI.respondToAdditionalInfo(statusResult._id, {
        officialEmail: statusResult.officialEmail || statusEmail.trim(),
        responseNote: responseNote.trim()
      });
      setStatusResult(res.data?.application || statusResult);
      setResponseNote('');
      setResponseSuccess('Additional information submitted. Your application is back under review.');
    } catch (err) {
      setStatusError(err?.message || 'Failed to submit response.');
    } finally {
      setResponseBusy(false);
    }
  };

  return (
    <div className="so-auth-container" style={{ maxWidth: '660px', width: '100%' }}>
      <div className="so-auth-card" style={{ maxWidth: '660px' }}>
        <div className="so-auth-hairline" />

        <div className="so-auth-top">
          <div style={{ marginBottom: '0.85rem' }}>
            <BrandMark />
          </div>
          <h1 className="auth-title" style={{ marginTop: 0, display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            <Building2 size={22} /> Apply for Organization Workspace
          </h1>
          <p className="auth-subtitle">
            Verify your institutional email and submit workspace details for Super Admin approval before tenant provisioning.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'apply'}
            className={`btn btn-sm ${activeTab === 'apply' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('apply')}
          >
            Submit Application
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'status'}
            className={`btn btn-sm ${activeTab === 'status' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('status')}
          >
            Check Status &amp; Respond
          </button>
        </div>

        {activeTab === 'apply' && (
          <>
            {error && (
              <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AlertCircle size={16} />
                  <span>{error}</span>
                </div>
              </div>
            )}

            {infoMsg && (
              <div
                style={{
                  marginBottom: '1rem',
                  padding: '0.75rem 0.9rem',
                  borderRadius: '10px',
                  border: '1px solid rgba(59, 130, 246, 0.35)',
                  background: 'rgba(59, 130, 246, 0.08)',
                  fontSize: '0.86rem'
                }}
              >
                {infoMsg}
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
                  Your onboarding request for <strong>{submittedApp.organizationName}</strong> is queued for SpaceOne Super Admin review. Track progress anytime on the Status tab using <strong>{submittedApp.officialEmail}</strong>.
                </p>
                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setStatusEmail(submittedApp.officialEmail || form.officialEmail);
                      setActiveTab('status');
                    }}
                  >
                    Track Application Status
                  </button>
                  <Link to="/login" className="btn btn-primary btn-sm" style={{ display: 'inline-flex' }}>
                    Return to Sign In
                  </Link>
                </div>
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
                        <option key={type.value} value={type.value}>
                          {type.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Official Email OTP Verification */}
                <div
                  style={{
                    padding: '0.9rem',
                    borderRadius: '10px',
                    border: '1px solid var(--color-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.7rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.9rem' }}>
                    <MailCheck size={16} />
                    <span>Official Organization Email Verification *</span>
                    {otpVerified && (
                      <span style={{ color: '#10b981', fontSize: '0.8rem', marginLeft: 'auto' }}>
                        Verified
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                    <input
                      id="org-official-email"
                      type="email"
                      className="form-input"
                      style={{ flex: 1, minWidth: '210px' }}
                      value={form.officialEmail}
                      onChange={handleChange('officialEmail')}
                      placeholder="admin@institution.edu"
                      required
                      disabled={submitting}
                    />
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={handleSendOtp}
                      disabled={otpBusy || submitting}
                    >
                      {otpBusy ? 'Sending...' : otpSent ? 'Resend OTP' : 'Send OTP'}
                    </button>
                  </div>

                  {otpSent && !otpVerified && (
                    <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', alignItems: 'center' }}>
                      <input
                        id="org-official-otp"
                        type="text"
                        className="form-input"
                        style={{ maxWidth: '170px' }}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="6-digit OTP"
                        maxLength={6}
                        disabled={otpBusy || submitting}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={handleVerifyOtp}
                        disabled={otpBusy || submitting}
                      >
                        Verify OTP
                      </button>
                      {devOtpHint && (
                        <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                          Dev OTP: <strong>{devOtpHint}</strong>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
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
          </>
        )}

        {activeTab === 'status' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <form onSubmit={handleCheckStatus} style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
              <input
                id="org-status-email"
                type="email"
                className="form-input"
                style={{ flex: 1, minWidth: '220px' }}
                value={statusEmail}
                onChange={(e) => setStatusEmail(e.target.value)}
                placeholder="Enter official email (e.g. admin@institution.edu)"
                required
              />
              <button type="submit" className="btn btn-primary" disabled={statusBusy}>
                <Search size={15} />
                <span>{statusBusy ? 'Checking...' : 'Check Status'}</span>
              </button>
            </form>

            {statusError && (
              <div className="alert-banner alert-error" role="alert">
                {statusError}
              </div>
            )}

            {responseSuccess && (
              <div
                style={{
                  padding: '0.75rem 0.9rem',
                  borderRadius: '10px',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  background: 'rgba(16, 185, 129, 0.08)',
                  fontSize: '0.86rem'
                }}
              >
                {responseSuccess}
              </div>
            )}

            {statusResult && (
              <div
                style={{
                  padding: '1rem',
                  borderRadius: '12px',
                  border: '1px solid var(--color-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.65rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <strong>{statusResult.organizationName}</strong>
                  <span className="status-badge status-primary">{statusResult.status}</span>
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                  Official Email: {statusResult.officialEmail} • Domain: {statusResult.officialDomain || '—'}
                </div>
                {statusResult.reviewDecisionReason && (
                  <div style={{ fontSize: '0.85rem', color: 'var(--color-error)' }}>
                    Decision Note: {statusResult.reviewDecisionReason}
                  </div>
                )}
                {statusResult.additionalInfoRequestNote && (
                  <div
                    style={{
                      padding: '0.75rem',
                      borderRadius: '8px',
                      border: '1px solid rgba(245, 158, 11, 0.35)',
                      background: 'rgba(245, 158, 11, 0.08)',
                      fontSize: '0.86rem'
                    }}
                  >
                    <strong>Requested by Platform Admin:</strong>
                    <p style={{ margin: '0.3rem 0 0' }}>{statusResult.additionalInfoRequestNote}</p>
                  </div>
                )}
                {statusResult.status === 'NEEDS_INFO' && (
                  <form onSubmit={handleSubmitAdditionalInfo} style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    <label className="form-label" htmlFor="org-info-response">
                      Submit Requested Details
                    </label>
                    <textarea
                      id="org-info-response"
                      rows={3}
                      className="form-input"
                      value={responseNote}
                      onChange={(e) => setResponseNote(e.target.value)}
                      placeholder="Provide accreditation details, domain verification notes, or administrative contact info..."
                      required
                      minLength={5}
                    />
                    <button type="submit" className="btn btn-primary btn-sm" disabled={responseBusy}>
                      {responseBusy ? 'Submitting Response...' : 'Send Additional Information'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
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
