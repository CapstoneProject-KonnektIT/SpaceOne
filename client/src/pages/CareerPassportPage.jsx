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
  Edit3,
  Eye,
  Sparkles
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
import '../styles/recruitment.css';

const getInitials = (name = '', email = '') => {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
};

const CareerPassportPage = () => {
  const { user, activeInstitutionId, updateProfile } = useAuth();
  const { accountType, canonicalPlatformRole, institutionScopes } = useRole();

  const [memberships, setMemberships] = useState([]);
  const [codingProgress, setCodingProgress] = useState(null);
  const [profileLinks, setProfileLinks] = useState([]);
  const [enrolledCourses, setEnrolledCourses] = useState([]);
  const [loading, setLoading] = useState(() => Boolean(user));
  const [editOpen, setEditOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [profileForm, setProfileForm] = useState({
    headline: '',
    location: '',
    graduationYear: '',
    experienceYears: 0,
    skillsText: '',
    eduInstitution: '',
    eduDegree: '',
    eduField: '',
    projTitle: '',
    projTech: '',
    projRepo: ''
  });

  const openCareerEditor = () => {
    const cp = user?.careerProfile || {};
    const firstEdu = Array.isArray(cp.education) && cp.education[0] ? cp.education[0] : {};
    const firstProj = Array.isArray(cp.projects) && cp.projects[0] ? cp.projects[0] : {};
    setProfileForm({
      headline: cp.headline || '',
      location: cp.location || '',
      graduationYear: cp.graduationYear || '',
      experienceYears: cp.experienceYears ?? 0,
      skillsText: Array.isArray(cp.skills) ? cp.skills.join(', ') : '',
      eduInstitution: firstEdu.institution || '',
      eduDegree: firstEdu.degree || '',
      eduField: firstEdu.fieldOfStudy || '',
      projTitle: firstProj.title || '',
      projTech: Array.isArray(firstProj.techStack) ? firstProj.techStack.join(', ') : '',
      projRepo: firstProj.repoUrl || ''
    });
    setEditOpen(true);
    setProfileNotice('');
  };

  const handleSaveCareerProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice('');
    try {
      const existingCp = user?.careerProfile || {};
      const nextEducation = profileForm.eduInstitution.trim()
        ? [
            {
              institution: profileForm.eduInstitution.trim(),
              degree: profileForm.eduDegree.trim(),
              fieldOfStudy: profileForm.eduField.trim(),
              endYear: profileForm.graduationYear ? Number(profileForm.graduationYear) : null
            },
            ...(Array.isArray(existingCp.education) ? existingCp.education.slice(1) : [])
          ]
        : existingCp.education || [];
      const nextProjects = profileForm.projTitle.trim()
        ? [
            {
              title: profileForm.projTitle.trim(),
              techStack: profileForm.projTech
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
              repoUrl: profileForm.projRepo.trim()
            },
            ...(Array.isArray(existingCp.projects) ? existingCp.projects.slice(1) : [])
          ]
        : existingCp.projects || [];

      await updateProfile({
        careerProfile: {
          ...existingCp,
          headline: profileForm.headline,
          location: profileForm.location,
          graduationYear: profileForm.graduationYear ? Number(profileForm.graduationYear) : null,
          experienceYears: Number(profileForm.experienceYears) || 0,
          skills: profileForm.skillsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          education: nextEducation,
          projects: nextProjects
        }
      });
      setProfileNotice('Career Passport profile updated.');
      setEditOpen(false);
    } finally {
      setSavingProfile(false);
    }
  };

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
            <button type="button" className="btn btn-primary btn-sm" onClick={openCareerEditor}>
              <Edit3 size={14} />
              <span>Edit Career Profile</span>
            </button>
            <Link to="/careers/visibility" className="btn btn-secondary btn-sm">
              <Eye size={14} />
              <span>Visibility</span>
            </Link>
            <Link to="/profile?tab=coding" className="btn btn-outline btn-sm">
              <ExternalLink size={14} />
              <span>Manage Links</span>
            </Link>
            <Link to="/coding" className="btn btn-outline btn-sm">
              <Code2 size={14} />
              <span>Coding Arena</span>
            </Link>
          </div>
        </div>
      </section>

      {profileNotice && <div className="alert-success">{profileNotice}</div>}

      {editOpen && (
        <form className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }} onSubmit={handleSaveCareerProfile}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Edit Structured Career Profile</h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditOpen(false)}>Cancel</button>
          </div>
          <div className="rec-grid-2">
            <div className="form-group">
              <label>Professional Headline</label>
              <input value={profileForm.headline} onChange={(e) => setProfileForm((p) => ({ ...p, headline: e.target.value }))} placeholder="Final-year CS student specializing in distributed systems" />
            </div>
            <div className="form-group">
              <label>Location</label>
              <input value={profileForm.location} onChange={(e) => setProfileForm((p) => ({ ...p, location: e.target.value }))} placeholder="Bengaluru, India" />
            </div>
          </div>
          <div className="rec-grid-3">
            <div className="form-group">
              <label>Graduation Year</label>
              <input type="number" min="1970" max="2040" value={profileForm.graduationYear} onChange={(e) => setProfileForm((p) => ({ ...p, graduationYear: e.target.value }))} placeholder="2027" />
            </div>
            <div className="form-group">
              <label>Experience (Years)</label>
              <input type="number" step="0.5" min="0" max="60" value={profileForm.experienceYears} onChange={(e) => setProfileForm((p) => ({ ...p, experienceYears: e.target.value }))} />
            </div>
            <div className="form-group">
              <label>Skills (comma-separated)</label>
              <input value={profileForm.skillsText} onChange={(e) => setProfileForm((p) => ({ ...p, skillsText: e.target.value }))} placeholder="Java, Spring Boot, PostgreSQL, React" />
            </div>
          </div>
          <div className="rec-grid-3">
            <div className="form-group">
              <label>Primary Institution / University</label>
              <input value={profileForm.eduInstitution} onChange={(e) => setProfileForm((p) => ({ ...p, eduInstitution: e.target.value }))} />
            </div>
            <div className="form-group">
              <label>Degree</label>
              <input value={profileForm.eduDegree} onChange={(e) => setProfileForm((p) => ({ ...p, eduDegree: e.target.value }))} placeholder="B.Tech" />
            </div>
            <div className="form-group">
              <label>Field of Study</label>
              <input value={profileForm.eduField} onChange={(e) => setProfileForm((p) => ({ ...p, eduField: e.target.value }))} placeholder="Computer Science" />
            </div>
          </div>
          <div className="rec-grid-3">
            <div className="form-group">
              <label>Featured Project Title</label>
              <input value={profileForm.projTitle} onChange={(e) => setProfileForm((p) => ({ ...p, projTitle: e.target.value }))} />
            </div>
            <div className="form-group">
              <label>Project Tech Stack (comma-separated)</label>
              <input value={profileForm.projTech} onChange={(e) => setProfileForm((p) => ({ ...p, projTech: e.target.value }))} />
            </div>
            <div className="form-group">
              <label>Project Repo URL</label>
              <input type="url" value={profileForm.projRepo} onChange={(e) => setProfileForm((p) => ({ ...p, projRepo: e.target.value }))} placeholder="https://github.com/..." />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingProfile}>
              {savingProfile ? 'Saving...' : 'Save Career Profile'}
            </button>
          </div>
        </form>
      )}

      {(user.careerProfile?.headline ||
        (user.careerProfile?.skills || []).length > 0 ||
        (user.careerProfile?.projects || []).length > 0) && (
        <section className="card" style={{ padding: '1.25rem 1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              {user.careerProfile?.headline && (
                <div style={{ fontWeight: 600, fontSize: '0.96rem' }}>{user.careerProfile.headline}</div>
              )}
              <div style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', marginTop: '0.2rem' }}>
                {user.careerProfile?.location || 'Location unspecified'}
                {user.careerProfile?.graduationYear ? ` • Class of ${user.careerProfile.graduationYear}` : ''}
                {user.careerProfile?.experienceYears ? ` • ${user.careerProfile.experienceYears} yr(s) exp` : ''}
              </div>
            </div>
            <Link to="/careers/opportunities" className="btn btn-outline btn-sm">Browse Opportunities</Link>
          </div>
          {(user.careerProfile?.skills || []).length > 0 && (
            <div className="rec-chip-row" style={{ marginTop: '0.75rem' }}>
              {user.careerProfile.skills.map((s) => (
                <span key={s} className="rec-chip rec-chip-accent">{s}</span>
              ))}
            </div>
          )}
          {(user.careerProfile?.projects || []).length > 0 && (
            <div style={{ marginTop: '0.75rem', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
              <strong>Projects:</strong>{' '}
              {user.careerProfile.projects.map((p) => p.title).join(', ')}
            </div>
          )}
        </section>
      )}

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

          {/* Right Column: User-Managed Coding Profiles + AI Career Coach Summary */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', alignSelf: 'start' }}>
          <section className="card" style={{ padding: '1.35rem 1.5rem' }} aria-label="AI Career Coach">
            <div className="dash-panel-header" style={{ marginBottom: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Sparkles size={16} style={{ color: 'var(--color-primary)' }} />
                <h2 className="dash-panel-title" style={{ margin: 0 }}>AI Career Coach</h2>
              </div>
              <Link to="/intelligence" className="btn btn-primary btn-sm">Open Coach</Link>
            </div>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
              Analyze your skills, generate course recommendations, or build a custom learning roadmap on demand.
            </p>
          </section>

          <section className="card" style={{ padding: '1.35rem 1.5rem' }} aria-label="Coding Profiles">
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
        </div>
      )}
    </div>
  );
};

export default CareerPassportPage;
