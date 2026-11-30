import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Building2,
  BookOpen,
  Code2,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Edit3
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRole } from '../hooks/useRole';
import { codingAPI, codingPlatformAPI, learningAPI, userAPI } from '../services/api';
import { formatDisplayUrl, isSafeExternalUrl } from '../utils/codingProfileLinks';
import { formatRoleLabel, resolveDisplayRole } from '../utils/formatters';
import StatCard from '../components/ui/StatCard';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import LoadingState from '../components/ui/LoadingState';

const getInitials = (name = '', email = '') => {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
};

const CareerPassportPage = () => {
  const { user, activeInstitutionId } = useAuth();
  const { accountType, canonicalPlatformRole, institutionScopes } = useRole();

  const [memberships, setMemberships] = useState([]);
  const [codingProgress, setCodingProgress] = useState(null);
  const [profileLinks, setProfileLinks] = useState([]);
  const [enrolledCourses, setEnrolledCourses] = useState([]);
  const [loading, setLoading] = useState(() => Boolean(user));

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [memRes, progRes, linksRes, coursesRes] = await Promise.allSettled([
        userAPI.getMyMemberships(),
        codingAPI.getMyProgress(),
        codingPlatformAPI.listMine(),
        learningAPI.listCourses({ limit: 8 })
      ]);
      if (cancelled) return;

      if (memRes.status === 'fulfilled' && memRes.value?.success) {
        const rows = memRes.value.data?.memberships || memRes.value.data || [];
        setMemberships(Array.isArray(rows) ? rows : []);
      }
      if (progRes.status === 'fulfilled' && progRes.value?.success) {
        setCodingProgress(progRes.value.data || null);
      }
      if (linksRes.status === 'fulfilled' && linksRes.value?.success) {
        const items =
          linksRes.value.data?.platforms ||
          linksRes.value.data?.profiles ||
          linksRes.value.data?.links ||
          [];
        setProfileLinks(Array.isArray(items) ? items : []);
      }
      if (coursesRes.status === 'fulfilled' && coursesRes.value?.success) {
        const rawCourses =
          coursesRes.value.data?.courses ||
          (Array.isArray(coursesRes.value.data) ? coursesRes.value.data : []);
        setEnrolledCourses(rawCourses.filter((c) => Boolean(c.myProgress?.enrolled)));
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const roleLabel = useMemo(
    () =>
      resolveDisplayRole({
        canonicalPlatformRole,
        accountType,
        institutionScopes,
        activeInstitutionId
      }),
    [canonicalPlatformRole, accountType, institutionScopes, activeInstitutionId]
  );

  if (!user) {
    return (
      <div className="so-preview-page">
        <StatusBadge status="ACTIVE" label="Career Passport" />
        <h1 style={{ margin: '0.75rem 0 0.45rem', fontSize: '1.5rem' }}>
          SpaceOne Career Passport
        </h1>
        <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.92rem', lineHeight: 1.6 }}>
          Sign in to view your verified SpaceOne academic standing, enrolled courses, Coding Arena progress, and self-managed Coding Profiles.
        </p>
        <div style={{ display: 'flex', gap: '0.65rem', marginTop: '1.25rem', flexWrap: 'wrap' }}>
          <Link to="/login" className="btn btn-primary">
            Sign in
          </Link>
          <Link to="/register" className="btn btn-outline">
            Create account
          </Link>
        </div>
      </div>
    );
  }

  const totalSolved = codingProgress?.totalSolved || 0;
  const totalSubmissions = codingProgress?.totalSubmissions || 0;
  const diff = codingProgress?.difficultyBreakdown || codingProgress?.solvedByDifficulty || {};
  const activeMemberships = memberships.filter((m) => m.status === 'ACTIVE');

  return (
    <div className="so-profile-shell" style={{ maxWidth: 1120 }}>
      {/* Provenance Strip */}
      <div
        className="card"
        style={{
          padding: '0.75rem 1.15rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          background: 'var(--color-surface-subtle)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.84rem' }}>
          <ShieldCheck size={16} style={{ color: 'var(--color-primary)' }} />
          <span>
            <strong>SpaceOne Career Passport</strong> — Live academic &amp; technical portfolio derived from your verified platform records.
          </span>
        </div>
        <span className="status-badge status-neutral">
          {user.isEmailVerified ? 'Verified Account' : 'Email Unverified'}
        </span>
      </div>

      {/* Hero Editorial Card (career_passport_2) */}
      <section className="card" style={{ padding: '1.5rem 1.75rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '1.25rem',
            flexWrap: 'wrap'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1.15rem', minWidth: 0 }}>
            <div className="profile-avatar-large" style={{ width: 68, height: 68, fontSize: '1.25rem' }}>
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  style={{ width: '100%', height: '100%', borderRadius: 'inherit', objectFit: 'cover' }}
                />
              ) : (
                getInitials(user.name, user.email)
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  {user.name}
                </h1>
                <span className="status-badge status-primary">{roleLabel}</span>
                {user.isEmailVerified && (
                  <span className="status-badge status-success">
                    <CheckCircle2 size={12} />
                    <span>Verified</span>
                  </span>
                )}
              </div>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.9rem', color: 'var(--color-text-secondary)', maxWidth: 640 }}>
                {user.bio || user.email}
              </p>
              {activeMemberships.length > 0 && (
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.6rem' }}>
                  {activeMemberships.map((m) => (
                    <span key={m._id || m.institutionId} className="status-badge status-neutral">
                      <Building2 size={12} />
                      <span>{m.institution?.name || m.institutionId?.name || 'Institution'}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Link to="/profile?tab=coding" className="btn btn-outline btn-sm">
              <Edit3 size={14} />
              <span>Manage Links</span>
            </Link>
            <Link to="/coding" className="btn btn-primary btn-sm">
              <Code2 size={14} />
              <span>Coding Arena</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 4 Live Verified Metrics */}
      <section className="dash-stat-cards-grid">
        <StatCard
          label="Coding Solved"
          value={loading ? '—' : totalSolved}
          subtitle={
            loading
              ? ''
              : `Easy ${diff.EASY || 0} • Med ${diff.MEDIUM || 0} • Hard ${diff.HARD || 0}`
          }
          icon={Code2}
        />
        <StatCard
          label="Arena Submissions"
          value={loading ? '—' : totalSubmissions}
          subtitle={
            codingProgress?.acceptanceRate != null
              ? `${codingProgress.acceptanceRate}% acceptance rate`
              : 'SpaceOne judge telemetry'
          }
          icon={Award}
        />
        <StatCard
          label="Enrolled Courses"
          value={loading ? '—' : enrolledCourses.length}
          subtitle={`${enrolledCourses.filter((c) => Number(c.myProgress?.percent) >= 100).length} completed`}
          icon={BookOpen}
        />
        <StatCard
          label="Coding Profiles"
          value={loading ? '—' : profileLinks.length}
          subtitle="Self-managed external URLs"
          icon={ExternalLink}
        />
      </section>

      {loading ? (
        <LoadingState message="Assembling your Career Passport..." />
      ) : (
        /* 2-Column Career Passport Body (career_passport_2) */
        <div className="dash-two-col-layout">
          {/* Left Column: SpaceOne Verified Activity */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <section className="card" style={{ padding: '1.35rem 1.5rem' }}>
              <div className="dash-panel-header" style={{ marginBottom: '0.85rem' }}>
                <h2 className="dash-panel-title" style={{ margin: 0 }}>
                  SpaceOne Verified Learning
                </h2>
                <Link to="/courses" className="btn btn-ghost btn-sm">
                  Catalog
                </Link>
              </div>
              {enrolledCourses.length === 0 ? (
                <EmptyState
                  icon={BookOpen}
                  title="No enrolled courses recorded"
                  description="Completed and active SpaceOne courses will appear here automatically."
                />
              ) : (
                <div>
                  {enrolledCourses.map((course) => {
                    const pct = Number(course.myProgress?.percent) || 0;
                    return (
                      <div key={course._id} className="so-section-list-row">
                        <div style={{ minWidth: 0 }}>
                          <Link
                            to={`/courses/${course._id}`}
                            style={{ fontWeight: 600, color: 'var(--color-text-primary)', display: 'block' }}
                          >
                            {course.title}
                          </Link>
                          <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                            {course.category || 'Course'} • {pct}% complete
                          </div>
                        </div>
                        <StatusBadge
                          status={pct >= 100 ? 'COMPLETED' : 'ACTIVE'}
                          label={pct >= 100 ? 'Completed' : `${pct}%`}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="card" style={{ padding: '1.35rem 1.5rem' }}>
              <div className="dash-panel-header" style={{ marginBottom: '0.85rem' }}>
                <h2 className="dash-panel-title" style={{ margin: 0 }}>
                  Education &amp; Institutions
                </h2>
              </div>
              {memberships.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--color-text-secondary)' }}>
                  No institutional affiliations linked to this account yet.
                </p>
              ) : (
                memberships.map((m) => (
                  <div key={m.id || m._id || m.institutionId} className="so-section-list-row">
                    <div>
                      <strong style={{ fontSize: '0.92rem', color: 'var(--color-text-primary)' }}>
                        {m.institution?.name || m.institutionId?.name || 'Institution'}
                      </strong>
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                        {formatRoleLabel(m.role)}
                      </div>
                    </div>
                    <StatusBadge status={m.status} />
                  </div>
                ))
              )}
            </section>
          </div>

          {/* Right Column: User-Managed Coding Profiles */}
          <section className="card" style={{ padding: '1.35rem 1.5rem', alignSelf: 'start' }} aria-label="Coding Profiles">
            <div className="dash-panel-header" style={{ marginBottom: '0.85rem' }}>
              <div>
                <h2 className="dash-panel-title" style={{ margin: 0 }}>
                  Coding Profiles
                </h2>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                  User-managed external developer links
                </p>
              </div>
              <Link to="/profile?tab=coding" className="btn btn-outline btn-sm">
                Manage Links
              </Link>
            </div>

            {profileLinks.length === 0 ? (
              <EmptyState
                icon={ExternalLink}
                title="No coding profile links yet"
                description="Add your external engineering or competitive programming links in your Profile settings."
                action={
                  <Link to="/profile?tab=coding" className="btn btn-primary btn-sm">
                    Add Profile Link
                  </Link>
                }
              />
            ) : (
              <div className="so-cp-list">
                {profileLinks.map((item) => {
                  const safeHref = isSafeExternalUrl(item.profileUrl) ? item.profileUrl : '#';
                  return (
                    <a
                      key={item._id || item.id}
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="so-cp-passport-row"
                    >
                      <div className="so-cp-meta">
                        <span className="so-cp-name">{item.platformName}</span>
                        <span className="so-cp-link-text">{formatDisplayUrl(item.profileUrl)}</span>
                      </div>
                      <span className="so-cp-ext-indicator">
                        Visit
                        <ExternalLink size={13} />
                      </span>
                    </a>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

export default CareerPassportPage;
