import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  MailCheck,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Search,
  Send,
  ArrowLeft
} from 'lucide-react';
import { employerOnboardingAPI } from '../services/api';
import BrandMark from '../components/ui/BrandMark';

const COMPANY_SIZE_OPTIONS = ['1-10', '11-50', '51-200', '201-1000', '1000+'];

const EmployerRegisterPage = () => {
  const [activeTab, setActiveTab] = useState('apply');
  const [form, setForm] = useState({
    organizationName: '',
    officialEmail: '',
    website: '',
    logoUrl: '',
    industry: '',
    companySize: '11-50',
    headquarters: '',
    description: '',
    contactPersonName: '',
    contactDesignation: '',
    contactEmail: '',
    contactNumber: '',
    documentUrl: '',
    directEmployerConfirmed: false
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

  const [statusQuery, setStatusQuery] = useState('');
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [statusResult, setStatusResult] = useState(null);

  const setField = (key) => (e) => {
    const val = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((prev) => ({ ...prev, [key]: val }));
    if (key === 'officialEmail') {
      setOtpVerified(false);
    }
  };

  const handleSendOtp = async () => {
    setError('');
    setInfoMsg('');
    if (!form.officialEmail.trim()) {
      setError('Enter your official company email first.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await employerOnboardingAPI.sendOtp({
        officialEmail: form.officialEmail.trim(),
        companyName: form.organizationName.trim() || 'Your Company'
      });
      setOtpSent(true);
      setOtpVerified(false);
      setDevOtpHint(res?.data?.devOtp || '');
      setInfoMsg(`Verification code issued for ${res?.data?.officialEmail || form.officialEmail}.`);
    } catch (err) {
      setError(err?.message || 'Unable to send OTP to company email.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError('');
    setInfoMsg('');
    if (!otpCode.trim()) {
      setError('Enter the 6-digit verification code sent to your company email.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await employerOnboardingAPI.verifyOtp({
        officialEmail: form.officialEmail.trim(),
        otp: otpCode.trim()
      });
      if (res?.data?.verified) {
        setOtpVerified(true);
        setInfoMsg('Official company email verified. Complete the company profile to submit.');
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
      setError('Please verify your official company email via OTP before submitting.');
      return;
    }
    if (!form.directEmployerConfirmed) {
      setError(
        'Confirm that your organization is a direct employer and not a third-party recruitment agency.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        organizationType: 'EMPLOYER',
        organizationName: form.organizationName.trim(),
        officialEmail: form.officialEmail.trim(),
        website: form.website.trim(),
        logoUrl: form.logoUrl.trim(),
        industry: form.industry.trim(),
        companySize: form.companySize,
        headquarters: form.headquarters.trim(),
        country: form.headquarters.trim(),
        description: form.description.trim(),
        contactPersonName: form.contactPersonName.trim(),
        contactDesignation: form.contactDesignation.trim(),
        contactEmail: (form.contactEmail || form.officialEmail).trim(),
        contactNumber: form.contactNumber.trim(),
        verificationDocuments: form.documentUrl.trim()
          ? [{ name: 'Company Registration / Website Proof', url: form.documentUrl.trim() }]
          : []
      };

      const res = await employerOnboardingAPI.submitApplication(payload);
      setSubmittedApp(res?.data?.application || { organizationName: form.organizationName, status: 'PENDING' });
    } catch (err) {
      setError(err?.message || 'Unable to submit employer onboarding application.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookupStatus = async (e) => {
    e.preventDefault();
    setStatusError('');
    setStatusResult(null);
    if (!statusQuery.trim()) {
      setStatusError('Enter your official email or application ID.');
      return;
    }
    setStatusBusy(true);
    try {
      const clean = statusQuery.trim();
      const params = clean.includes('@') ? { email: clean } : { applicationId: clean };
      const res = await employerOnboardingAPI.getApplicationStatus(params);
      setStatusResult(res?.data?.application || null);
    } catch (err) {
      setStatusError(err?.message || 'No matching employer application found.');
    } finally {
      setStatusBusy(false);
    }
  };

  if (submittedApp) {
    return (
      <div className="so-auth-container so-auth-wide">
        <div className="so-auth-card" style={{ maxWidth: '580px' }}>
          <div className="so-auth-hairline" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: 'var(--success, #22c55e)' }}>
              <CheckCircle2 size={24} />
              <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Employer Application Submitted</h2>
            </div>
            <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              <strong>{submittedApp.organizationName}</strong> has been queued for Platform
              Administration review. No employer workspace is activated automatically until an
              administrator verifies your direct employer details.
            </p>
            <div className="alert-banner" style={{ width: '100%' }}>
              <div style={{ fontSize: '0.88rem' }}>
                <div>
                  <strong>Application ID:</strong> {submittedApp._id || 'Pending assignment'}
                </div>
                <div>
                  <strong>Current Status:</strong> {submittedApp.status || 'PENDING'}
                </div>
                <div>
                  <strong>Official Email Verified:</strong> Yes
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <Link to="/login" className="btn btn-primary" style={{ textDecoration: 'none' }}>
                Go to Sign In
              </Link>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setSubmittedApp(null);
                  setActiveTab('status');
                  setStatusQuery(form.officialEmail);
                }}
              >
                Check Status
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="so-auth-container so-auth-wide">
      <div className="so-auth-card" style={{ maxWidth: '720px' }}>
        <div className="so-auth-hairline" />

        <div className="so-auth-top" style={{ marginBottom: '1rem' }}>
          <div style={{ marginBottom: '0.75rem' }}>
            <BrandMark />
          </div>
          <h1 className="auth-title" style={{ marginTop: 0 }}>
            Direct Employer Registration
          </h1>
          <p className="auth-subtitle">
            For direct hiring companies (IT, Product, Software, Finance, Consulting) only
          </p>
        </div>

        <div className="alert-banner" style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
            <Briefcase size={17} style={{ marginTop: '0.15rem', flexShrink: 0 }} />
            <div style={{ fontSize: '0.85rem', lineHeight: 1.5 }}>
              <strong>Direct Employers Only:</strong> SpaceOne prohibits third-party recruitment
              agencies, staffing vendors, and manpower consultancies. All applications require
              official email OTP verification and manual platform admin approval.
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.15rem' }}>
          <button
            type="button"
            className={`btn ${activeTab === 'apply' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('apply')}
          >
            New Company Application
          </button>
          <button
            type="button"
            className={`btn ${activeTab === 'status' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('status')}
          >
            Check Application Status
          </button>
        </div>

        {activeTab === 'status' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <form onSubmit={handleLookupStatus} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="form-input"
                style={{ flex: 1, minWidth: '240px' }}
                placeholder="Official company email or application ID"
                value={statusQuery}
                onChange={(e) => setStatusQuery(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={statusBusy}>
                <Search size={15} />
                <span>{statusBusy ? 'Checking...' : 'Check Status'}</span>
              </button>
            </form>

            {statusError && (
              <div className="alert-banner alert-error">
                <AlertCircle size={15} /> {statusError}
              </div>
            )}

            {statusResult && (
              <div className="alert-banner" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.45rem' }}>
                <div style={{ fontWeight: 700, fontSize: '1rem' }}>{statusResult.organizationName}</div>
                <div style={{ fontSize: '0.88rem' }}>
                  <strong>Status:</strong> {statusResult.status} &bull;{' '}
                  <strong>Domain:</strong> {statusResult.officialDomain || '—'}
                </div>
                {statusResult.additionalInfoRequestNote && (
                  <div style={{ fontSize: '0.86rem', color: 'var(--warning, #f59e0b)' }}>
                    <strong>Admin Info Request:</strong> {statusResult.additionalInfoRequestNote}
                  </div>
                )}
                {statusResult.rejectionReason && (
                  <div style={{ fontSize: '0.86rem', color: 'var(--danger, #ef4444)' }}>
                    <strong>Rejection Reason:</strong> {statusResult.rejectionReason}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {error && (
              <div className="alert-banner alert-error" role="alert">
                <AlertCircle size={16} /> <span>{error}</span>
              </div>
            )}
            {infoMsg && (
              <div className="alert-banner" style={{ borderColor: 'rgba(34, 197, 94, 0.35)' }}>
                <ShieldCheck size={16} /> <span>{infoMsg}</span>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
              <div>
                <label className="form-label" htmlFor="emp-company">
                  Company Name *
                </label>
                <input
                  id="emp-company"
                  type="text"
                  className="form-input"
                  value={form.organizationName}
                  onChange={setField('organizationName')}
                  placeholder="Acme Software Systems Pvt Ltd"
                  required
                />
              </div>
              <div>
                <label className="form-label" htmlFor="emp-industry">
                  Industry *
                </label>
                <input
                  id="emp-industry"
                  type="text"
                  className="form-input"
                  value={form.industry}
                  onChange={setField('industry')}
                  placeholder="Product Engineering / Fintech"
                  required
                />
              </div>
            </div>

            <div
              style={{
                padding: '0.9rem',
                borderRadius: '10px',
                border: '1px solid var(--border-color, rgba(255,255,255,0.12))',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, fontSize: '0.9rem' }}>
                <MailCheck size={16} />
                <span>Step 1: Verify Official Company Email *</span>
                {otpVerified && (
                  <span style={{ color: 'var(--success, #22c55e)', fontSize: '0.8rem', marginLeft: 'auto' }}>
                    Verified
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                <input
                  id="emp-official-email"
                  type="email"
                  className="form-input"
                  style={{ flex: 1, minWidth: '220px' }}
                  value={form.officialEmail}
                  onChange={setField('officialEmail')}
                  placeholder="talent@company.com"
                  required
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleSendOtp}
                  disabled={otpBusy}
                >
                  {otpBusy ? 'Sending...' : otpSent ? 'Resend OTP' : 'Send OTP'}
                </button>
              </div>

              {otpSent && !otpVerified && (
                <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="text"
                    className="form-input"
                    style={{ maxWidth: '180px' }}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="6-digit OTP"
                    maxLength={8}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleVerifyOtp}
                    disabled={otpBusy}
                  >
                    Verify OTP
                  </button>
                  {devOtpHint && (
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      Dev OTP: <strong>{devOtpHint}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
              <div>
                <label className="form-label" htmlFor="emp-website">
                  Company Website
                </label>
                <input
                  id="emp-website"
                  type="url"
                  className="form-input"
                  value={form.website}
                  onChange={setField('website')}
                  placeholder="https://company.com"
                />
              </div>
              <div>
                <label className="form-label" htmlFor="emp-size">
                  Company Size
                </label>
                <select
                  id="emp-size"
                  className="form-input"
                  value={form.companySize}
                  onChange={setField('companySize')}
                >
                  {COMPANY_SIZE_OPTIONS.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz} employees
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor="emp-hq">
                  Headquarters *
                </label>
                <input
                  id="emp-hq"
                  type="text"
                  className="form-input"
                  value={form.headquarters}
                  onChange={setField('headquarters')}
                  placeholder="Bengaluru, India"
                  required
                />
              </div>
              <div>
                <label className="form-label" htmlFor="emp-logo">
                  Company Logo URL
                </label>
                <input
                  id="emp-logo"
                  type="url"
                  className="form-input"
                  value={form.logoUrl}
                  onChange={setField('logoUrl')}
                  placeholder="https://company.com/logo.png"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
              <div>
                <label className="form-label" htmlFor="emp-contact-name">
                  Contact Person Name *
                </label>
                <input
                  id="emp-contact-name"
                  type="text"
                  className="form-input"
                  value={form.contactPersonName}
                  onChange={setField('contactPersonName')}
                  placeholder="Priya Nair"
                  required
                />
              </div>
              <div>
                <label className="form-label" htmlFor="emp-contact-role">
                  Designation
                </label>
                <input
                  id="emp-contact-role"
                  type="text"
                  className="form-input"
                  value={form.contactDesignation}
                  onChange={setField('contactDesignation')}
                  placeholder="VP Engineering / Talent Lead"
                />
              </div>
              <div>
                <label className="form-label" htmlFor="emp-contact-email">
                  Admin Account Email
                </label>
                <input
                  id="emp-contact-email"
                  type="email"
                  className="form-input"
                  value={form.contactEmail}
                  onChange={setField('contactEmail')}
                  placeholder="Defaults to official email"
                />
              </div>
              <div>
                <label className="form-label" htmlFor="emp-contact-phone">
                  Phone Number
                </label>
                <input
                  id="emp-contact-phone"
                  type="tel"
                  className="form-input"
                  value={form.contactNumber}
                  onChange={setField('contactNumber')}
                  placeholder="+91 98xxxxxx00"
                />
              </div>
            </div>

            <div>
              <label className="form-label" htmlFor="emp-doc">
                Verification Proof / LinkedIn / Registry Link (Optional)
              </label>
              <input
                id="emp-doc"
                type="url"
                className="form-input"
                value={form.documentUrl}
                onChange={setField('documentUrl')}
                placeholder="https://linkedin.com/company/acme"
              />
            </div>

            <div>
              <label className="form-label" htmlFor="emp-desc">
                Company Overview &amp; Direct Hiring Scope
              </label>
              <textarea
                id="emp-desc"
                rows={3}
                className="form-input"
                value={form.description}
                onChange={setField('description')}
                placeholder="Briefly describe your products/services and the roles your company hires for directly."
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem', fontSize: '0.86rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={form.directEmployerConfirmed}
                onChange={setField('directEmployerConfirmed')}
                style={{ marginTop: '0.2rem' }}
              />
              <span>
                I confirm we are a <strong>direct employer</strong> hiring for our own
                organization and not a third-party recruitment or staffing agency.
              </span>
            </label>

            <button
              type="submit"
              className="btn btn-primary btn-auth-submit"
              disabled={submitting || !otpVerified}
            >
              <Send size={15} />
              <span>{submitting ? 'Submitting Application...' : 'Submit Employer Application'}</span>
            </button>
          </form>
        )}

        <div className="so-auth-footer" style={{ marginTop: '1.1rem' }}>
          <Link to="/register" className="auth-link" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <ArrowLeft size={14} />
            <span>Back to Registration Options</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default EmployerRegisterPage;
