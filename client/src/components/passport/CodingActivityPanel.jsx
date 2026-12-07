import { Code2, ExternalLink, GitBranch, Trophy } from 'lucide-react';
import StatusBadge from '../ui/StatusBadge';
import EmptyState from '../ui/EmptyState';
import { formatDate } from '../../utils/formatters';
import { isSafeExternalUrl } from '../../utils/codingProfileLinks';
import { formatProvenanceLabel } from '../../utils/profileIntegrations';
import GitHubContributionCalendar from './GitHubContributionCalendar';
import CodeforcesSubmissionCalendar from './CodeforcesSubmissionCalendar';
import SpaceOneActivityCalendar from './SpaceOneActivityCalendar';

const CodingActivityPanel = ({ codingProgress, normalizedProfile }) => {
  const connected = normalizedProfile?.codingProfiles || [];
  const githubProfile = connected.find((p) => p.provider === 'github');
  const codeforcesProfile = connected.find((p) => p.provider === 'codeforces');
  const manualProfiles = connected.filter((p) => p.connectionMethod === 'MANUAL_URL');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
        Each platform’s activity is reported separately with its provenance source and timestamped records (incomparable metrics are never merged across platforms).
      </p>

      {/* 1. GitHub Contributions */}
      <section className="card" style={{ padding: '1.2rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
            marginBottom: '0.65rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <GitBranch size={16} />
            <strong style={{ fontSize: '0.95rem' }}>GitHub Contributions &amp; Public Repositories</strong>
          </div>
          {githubProfile && (
            <StatusBadge status="ACTIVE" label={formatProvenanceLabel(githubProfile.provenance)} />
          )}
        </div>

        {!githubProfile ? (
          <EmptyState
            icon={GitBranch}
            title="GitHub not connected"
            description="Connect GitHub (public read-only scope) under Connected Profiles to display your contribution calendar, repositories, and languages."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
              <strong>@{githubProfile.username}</strong> • {githubProfile.metrics?.publicRepoCount || 0} public repo(s) • ★ {githubProfile.metrics?.totalStars || 0} total stars • Last synced {formatDate(githubProfile.lastSyncedAt)}
            </div>
            <GitHubContributionCalendar
              username={githubProfile.username}
              initialCalendar={githubProfile.metrics?.contributionCalendar || null}
            />
            {Object.keys(githubProfile.metrics?.languageRepoCounts || {}).length > 0 && (
              <div className="rec-chip-row">
                {Object.entries(githubProfile.metrics.languageRepoCounts)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 8)
                  .map(([lang, count]) => (
                    <span key={lang} className="rec-chip rec-chip-accent">
                      {lang} ({count} repo{count === 1 ? '' : 's'})
                    </span>
                  ))}
              </div>
            )}
            {(githubProfile.selectedRepositories?.length > 0
              ? githubProfile.selectedRepositories
              : (githubProfile.repositories || []).slice(0, 4)
            ).map((repo) => (
              <div
                key={repo.repoId || repo.name}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '0.75rem',
                  paddingTop: '0.55rem',
                  borderTop: '1px solid var(--color-border-subtle)'
                }}
              >
                <div>
                  <strong style={{ fontSize: '0.86rem' }}>{repo.name}</strong>
                  {repo.language && (
                    <span style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}> • {repo.language}</span>
                  )}
                  {repo.description && (
                    <div style={{ fontSize: '0.79rem', color: 'var(--color-text-secondary)', marginTop: '0.15rem' }}>
                      {repo.description}
                    </div>
                  )}
                </div>
                {isSafeExternalUrl(repo.htmlUrl) && (
                  <a href={repo.htmlUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                    Repo <ExternalLink size={12} />
                  </a>
                )}
              </div>
            ))}
            <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>
              Note: GitHub contribution totals and repository language metadata reflect public activity only and do not measure code quality.
            </p>
          </div>
        )}
      </section>

      {/* 2. Codeforces Submissions */}
      <section className="card" style={{ padding: '1.2rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
            marginBottom: '0.65rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Trophy size={16} />
            <strong style={{ fontSize: '0.95rem' }}>Codeforces Submissions</strong>
          </div>
          {codeforcesProfile && (
            <StatusBadge status="ACTIVE" label={formatProvenanceLabel(codeforcesProfile.provenance)} />
          )}
        </div>
        {!codeforcesProfile ? (
          <EmptyState
            icon={Trophy}
            title="Codeforces not connected"
            description="Connect your Codeforces handle under Connected Profiles to view your official submission calendar, rating, and unique solved problems."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
              <strong>{codeforcesProfile.username}</strong> • Rating:{' '}
              <strong style={{ color: 'var(--color-text-primary)' }}>
                {codeforcesProfile.metrics?.currentRating ?? 'Unrated'}
              </strong>
              {codeforcesProfile.metrics?.maxRating ? ` (Max ${codeforcesProfile.metrics.maxRating})` : ''}
              {` • Contests: ${codeforcesProfile.metrics?.contestCount ?? 0}`}
              {` • ${codeforcesProfile.metrics?.uniqueSolvedCount ?? 0} unique solved (${codeforcesProfile.metrics?.acceptedSubmissionCount ?? 0} total AC)`}
            </div>
            <CodeforcesSubmissionCalendar handle={codeforcesProfile.username} />
            {Object.keys(codeforcesProfile.metrics?.tagSolvedCounts || {}).length > 0 && (
              <div className="rec-chip-row">
                {Object.entries(codeforcesProfile.metrics.tagSolvedCounts)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 8)
                  .map(([tag, cnt]) => (
                    <span key={tag} className="rec-chip">
                      {tag} ({cnt})
                    </span>
                  ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. SpaceOne Coding Arena Activity */}
      <section className="card" style={{ padding: '1.2rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
            marginBottom: '0.65rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Code2 size={16} />
            <strong style={{ fontSize: '0.95rem' }}>SpaceOne Coding Arena Activity</strong>
          </div>
          <StatusBadge status="ACTIVE" label={formatProvenanceLabel('SPACEONE_INTERNAL')} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <div style={{ fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
            <strong style={{ color: 'var(--color-text-primary)' }}>{codingProgress?.totalSolved || 0}</strong> unique solved
            {' • '}
            {codingProgress?.totalSubmissions || 0} lifetime submission(s)
            {' • '}
            Easy {codingProgress?.difficultyBreakdown?.EASY || 0} / Med {codingProgress?.difficultyBreakdown?.MEDIUM || 0} / Hard {codingProgress?.difficultyBreakdown?.HARD || 0}
          </div>
          <SpaceOneActivityCalendar />
        </div>
      </section>

      {/* 4. Manual Links */}
      {manualProfiles.length > 0 && (
        <section className="card" style={{ padding: '1.15rem' }}>
          <h3 style={{ margin: '0 0 0.65rem', fontSize: '0.92rem' }}>Manual Competitive Coding Profiles</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {manualProfiles.map((mp) => (
              <div
                key={mp.provider}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                  fontSize: '0.84rem'
                }}
              >
                <div>
                  <strong style={{ textTransform: 'capitalize' }}>{mp.provider}</strong>: {mp.username || mp.profileUrl}
                  {mp.manualStats?.reportedSolvedCount != null && (
                    <span style={{ color: 'var(--color-text-secondary)' }}>
                      {' '}• Reported solved: {mp.manualStats.reportedSolvedCount} ({formatProvenanceLabel('USER_REPORTED')})
                    </span>
                  )}
                </div>
                {isSafeExternalUrl(mp.profileUrl) && (
                  <a href={mp.profileUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                    Open <ExternalLink size={12} />
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default CodingActivityPanel;
