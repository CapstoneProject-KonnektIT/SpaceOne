import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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
  Sparkles,
  Link2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRole } from '../hooks/useRole';
import { codingAPI, codingPlatformAPI, integrationsAPI, learningAPI, userAPI } from '../services/api';
import { formatDisplayUrl, isSafeExternalUrl } from '../utils/codingProfileLinks';
import { formatRoleLabel, resolveDisplayRole } from '../utils/formatters';
import StatCard from '../components/ui/StatCard';
import StatusBadge from '../components/ui/StatusBadge';
import EmptyState from '../components/ui/EmptyState';
import LoadingState from '../components/ui/LoadingState';
import ConnectedProfilesPanel from '../components/passport/ConnectedProfilesPanel';
import ProfessionalProfilePanel from '../components/passport/ProfessionalProfilePanel';
import CodingActivityPanel from '../components/passport/CodingActivityPanel';
import SkillIntelligencePanel from '../components/passport/SkillIntelligencePanel';
import PersonalizedRoadmapPanel from '../components/passport/PersonalizedRoadmapPanel';
import '../styles/recruitment.css';

const PASSPORT_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'connections', label: 'Connected Profiles' },
  { id: 'professional', label: 'Professional Profile' },
  { id: 'activity', label: 'Coding Activity' },
  { id: 'intelligence', label: 'AI Skill Intelligence' },
  { id: 'roadmap', label: 'Roadmap' }
];

const OAUTH_PROVIDER_LABELS = {
  github: 'GitHub',
  linkedin: 'LinkedIn'
};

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
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = PASSPORT_TABS.some((t) => t.id === searchParams.get('tab'))
    ? searchParams.get('tab')
    : searchParams.get('integration')
      ? 'connections'
      : 'overview';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [memberships, setMemberships] = useState([]);
  const [codingProgress, setCodingProgress] = useState(null);
  const [profileLinks, setProfileLinks] = useState([]);
  const [enrolledCourses, setEnrolledCourses] = useState([]);
  const [providers, setProviders] = useState([]);
  const [normalizedProfile, setNormalizedProfile] = useState(null);
  const [professionalProfile, setProfessionalProfile] = useState(null);
  const [skillAnalysis, setSkillAnalysis] = useState(null);
  const [analysisHistory, setAnalysisHistory] = useState([]);
  const [reanalysisStatus, setReanalysisStatus] = useState(null);
  const [roadmaps, setRoadmaps] = useState([]);
  const [loading, setLoading] = useState(() => Boolean(user));
  const [analyzing, setAnalyzing] = useState(false);
  const [generatingRoadmap, setGeneratingRoadmap] = useState(false);
  const [oauthBanner] = useState(() => {
    const provider = searchParams.get('integration');
    const status = searchParams.get('status');
    const msg = searchParams.get('message');
    if (!provider || !status) return null;
    const providerLabel = OAUTH_PROVIDER_LABELS[provider] || provider;
    return {
      type: status === 'connected' ? 'success' : 'error',
      text:
        status === 'connected'
          ? `${providerLabel} account connected and synchronized.`
          : msg || `Could not complete ${providerLabel} connection.`
    };
  });

  useEffect(() => {
    if (!searchParams.get('integration') && !searchParams.get('status') && !searchParams.get('message')) {
      return;
    }
    const next = new URLSearchParams(searchParams);
    if (!next.get('tab') && next.get('integration')) {
      next.set('tab', 'connections');
    }
    next.delete('integration');
    next.delete('status');
    next.delete('message');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const refreshIntegrations = useCallback(async () => {
    const [provRes, normRes, profRes, latestRes, histRes, rmRes] = await Promise.allSettled([
      integrationsAPI.listProviders(),
      integrationsAPI.getNormalizedProfile(),
      integrationsAPI.getProfessionalProfile(),
      integrationsAPI.getLatestSkillAnalysis(),
      integrationsAPI.getSkillAnalysisHistory({ limit: 5 }),
      integrationsAPI.listRoadmaps()
    ]);

    if (provRes.status === 'fulfilled' && provRes.value?.success) {
      setProviders(provRes.value.data?.providers || []);
    }
    if (normRes.status === 'fulfilled' && normRes.value?.success) {
      setNormalizedProfile(normRes.value.data?.normalized || null);
    }
    if (profRes.status === 'fulfilled' && profRes.value?.success) {
      setProfessionalProfile(profRes.value.data?.profile || null);
    }
    if (latestRes.status === 'fulfilled' && latestRes.value?.success) {
      setSkillAnalysis(latestRes.value.data?.analysis || null);
      setReanalysisStatus(latestRes.value.data?.reanalysisStatus || null);
    }
    if (histRes.status === 'fulfilled' && histRes.value?.success) {
      setAnalysisHistory(histRes.value.data?.analyses || []);
    }
    if (rmRes.status === 'fulfilled' && rmRes.value?.success) {
      setRoadmaps(rmRes.value.data?.roadmaps || []);
    }
  }, []);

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
      await refreshIntegrations();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user, refreshIntegrations]);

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

  const selectTab = (tabId) => {
    setActiveTab(tabId);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tabId);
    next.delete('integration');
    next.delete('status');
    next.delete('message');
    setSearchParams(next, { replace: true });
  };

  const handleInitiateOAuth = async (providerId) => {
    const res = await integrationsAPI.initiateOAuth(providerId);
    if (res?.data?.authUrl) {
      window.location.assign(res.data.authUrl);
    }
  };

  const handleConnectPublicHandle = async (username) => {
    await integrationsAPI.connectPublicHandle(username);
    await refreshIntegrations();
  };

  const handleStartChallenge = async () => {
    await integrationsAPI.startHandleChallenge();
    await refreshIntegrations();
  };

  const handleVerifyOwnership = async () => {
    const res = await integrationsAPI.verifyHandleOwnership();
    await refreshIntegrations();
    return res?.data;
  };

  const handleSaveManual = async (providerId, body) => {
    await integrationsAPI.upsertManualProfile(providerId, body);
    await refreshIntegrations();
  };

  const handleSyncProvider = async (providerId) => {
    await integrationsAPI.syncProvider(providerId);
    await refreshIntegrations();
  };

  const handleDisconnectProvider = async (providerId) => {
    await integrationsAPI.disconnectProvider(providerId);
    await refreshIntegrations();
  };

  const handleVisibilityChange = async (providerId, visibility) => {
    await integrationsAPI.updateVisibility(providerId, visibility);
    await refreshIntegrations();
  };

  const handleSaveGitHubRepos = async (repoIds) => {
    await integrationsAPI.updateGitHubRepositories(repoIds);
    await refreshIntegrations();
  };

  const handleSaveProfessionalProfile = async (payload) => {
    const res = await integrationsAPI.updateProfessionalProfile(payload);
    if (res?.data?.profile) setProfessionalProfile(res.data.profile);
    await refreshIntegrations();
  };

  const handleRunSkillAnalysis = async (triggerReason = 'MANUAL_REQUEST') => {
    setAnalyzing(true);
    try {
      const res = await integrationsAPI.runSkillAnalysis({ triggerReason });
      if (res?.data?.analysis) setSkillAnalysis(res.data.analysis);
      if (res?.data?.reanalysisStatus) setReanalysisStatus(res.data.reanalysisStatus);
      await refreshIntegrations();
    } finally {
      setAnalyzing(false);
    }
  };

  const handleGenerateRoadmap = async ({ objective = '', regenerateId = null } = {}) => {
    setGeneratingRoadmap(true);
    try {
      await integrationsAPI.generateRoadmap({ objective, regenerateId });
      await refreshIntegrations();
      setActiveTab('roadmap');
    } finally {
      setGeneratingRoadmap(false);
    }
  };

  const handleToggleRoadmapTask = async (roadmapId, taskId, completed) => {
    const res = await integrationsAPI.updateRoadmapProgress(roadmapId, { taskId, completed });
    if (res?.data?.roadmap) {
      setRoadmaps((prev) =>
        prev.map((rm) => (rm._id === roadmapId ? res.data.roadmap : rm))
      );
    }
  };

  if (!user) {
    return (
      <div className="so-preview-page">
        <StatusBadge status="ACTIVE" label="Career Passport" />
        <h1 style={{ margin: '0.75rem 0 0.45rem', fontSize: '1.5rem' }}>
          SpaceOne Career Passport
        </h1>
        <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.92rem', lineHeight: 1.6 }}>
          Sign in to view your verified SpaceOne academic standing, enrolled courses, Coding Arena progress, connected developer profiles, and AI skill intelligence.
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
  const connectedCount = providers.filter((p) => Boolean(p.connection)).length;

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
            <strong>SpaceOne Career Passport</strong> — Unified developer &amp; career portfolio combining SpaceOne telemetry with connected external accounts.
          </span>
        </div>
        <span className="status-badge status-neutral">
          {user.isEmailVerified ? 'Verified Account' : 'Email Unverified'}
        </span>
      </div>

      {oauthBanner && (
        <div className={oauthBanner.type === 'success' ? 'alert-success' : 'alert-error'}>
          {oauthBanner.text}
        </div>
      )}

      {/* Hero Editorial Card */}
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
                {professionalProfile?.headline || user.careerProfile?.headline || user.bio || user.email}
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
            <button type="button" className="btn btn-primary btn-sm" onClick={() => selectTab('professional')}>
              <Edit3 size={14} />
              <span>Edit Profile</span>
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => selectTab('connections')}>
              <Link2 size={14} />
              <span>Connect Accounts</span>
            </button>
            <Link to="/careers/visibility" className="btn btn-secondary btn-sm">
              <Eye size={14} />
              <span>Visibility</span>
            </Link>
            <Link to="/coding" className="btn btn-outline btn-sm">
              <Code2 size={14} />
              <span>Coding Arena</span>
            </Link>
          </div>
        </div>

        {/* Clean Tab Bar */}
        <div
          role="tablist"
          aria-label="Career Passport Sections"
          style={{
            display: 'flex',
            gap: '0.45rem',
            flexWrap: 'wrap',
            marginTop: '1.15rem',
            paddingTop: '1rem',
            borderTop: '1px solid var(--color-border-subtle)'
          }}
        >
          {PASSPORT_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={isActive ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                onClick={() => selectTab(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {loading ? (
        <LoadingState message="Assembling your Career Passport..." />
      ) : (
        <>
          {activeTab === 'overview' && (
            <>
              {/* 4 Live Verified Metrics */}
              <section className="dash-stat-cards-grid">
                <StatCard
                  label="Arena Solved"
                  value={totalSolved}
                  subtitle={`Easy ${diff.EASY || 0} • Med ${diff.MEDIUM || 0} • Hard ${diff.HARD || 0}`}
                  icon={Code2}
                />
                <StatCard
                  label="Arena Submissions"
                  value={totalSubmissions}
                  subtitle={
                    codingProgress?.acceptanceRate != null
                      ? `${codingProgress.acceptanceRate}% acceptance rate`
                      : 'SpaceOne judge telemetry'
                  }
                  icon={Award}
                />
                <StatCard
                  label="Enrolled Courses"
                  value={enrolledCourses.length}
                  subtitle={`${enrolledCourses.filter((c) => Number(c.myProgress?.percent) >= 100).length} completed`}
                  icon={BookOpen}
                />
                <StatCard
                  label="Connected Platforms"
                  value={connectedCount}
                  subtitle={`${profileLinks.length} custom link(s) stored`}
                  icon={Link2}
                />
              </section>

              <div className="dash-two-col-layout">
                {/* Left Column */}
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

                {/* Right Column */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', alignSelf: 'start' }}>
                  <section className="card" style={{ padding: '1.35rem 1.5rem' }} aria-label="AI Skill Intelligence">
                    <div className="dash-panel-header" style={{ marginBottom: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <Sparkles size={16} style={{ color: 'var(--color-primary)' }} />
                        <h2 className="dash-panel-title" style={{ margin: 0 }}>AI Skill Intelligence</h2>
                      </div>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => selectTab('intelligence')}>
                        Open Analysis
                      </button>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                      {skillAnalysis?.summary ||
                        'Analyze your external coding profiles, SpaceOne Coding Arena activity, courses, and career history on demand.'}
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
                        title="No custom profile links yet"
                        description="Add custom developer URLs in Profile settings or connect official platforms under Connected Profiles."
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
            </>
          )}

          {activeTab === 'connections' && (
            <ConnectedProfilesPanel
              providers={providers}
              onInitiateOAuth={handleInitiateOAuth}
              onConnectPublicHandle={handleConnectPublicHandle}
              onStartCfChallenge={handleStartChallenge}
              onVerifyCfOwnership={handleVerifyOwnership}
              onSaveManual={handleSaveManual}
              onSync={handleSyncProvider}
              onDisconnect={handleDisconnectProvider}
              onVisibilityChange={handleVisibilityChange}
              onSaveGitHubRepos={handleSaveGitHubRepos}
            />
          )}

          {activeTab === 'professional' && (
            <ProfessionalProfilePanel
              profile={professionalProfile}
              onSave={handleSaveProfessionalProfile}
            />
          )}

          {activeTab === 'activity' && (
            <CodingActivityPanel
              codingProgress={codingProgress}
              normalizedProfile={normalizedProfile}
            />
          )}

          {activeTab === 'intelligence' && (
            <SkillIntelligencePanel
              analysis={skillAnalysis}
              history={analysisHistory}
              reanalysisStatus={reanalysisStatus}
              analyzing={analyzing}
              onRunAnalysis={handleRunSkillAnalysis}
              onGenerateRoadmap={() => handleGenerateRoadmap()}
            />
          )}

          {activeTab === 'roadmap' && (
            <PersonalizedRoadmapPanel
              roadmaps={roadmaps}
              generating={generatingRoadmap}
              onGenerate={handleGenerateRoadmap}
              onToggleTask={handleToggleRoadmapTask}
            />
          )}
        </>
      )}
    </div>
  );
};

export default CareerPassportPage;
