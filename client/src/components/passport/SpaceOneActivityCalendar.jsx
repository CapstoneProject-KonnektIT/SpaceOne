import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { integrationsAPI } from '../../services/api';
import {
  computeDynamicIntensity,
  filterSubmissionDay,
  formatSubmissionHeading,
  formatSubmissionTime,
  formatSubmissionTooltip,
  formatVerdictLabel
} from '../../utils/githubCalendar';
import ActivityCalendar from './ActivityCalendar';

const ARENA_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'failed', label: 'Failed' }
];

const resolveBrowserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

const SpaceOneActivityCalendar = () => {
  const timeZone = useMemo(() => resolveBrowserTimeZone(), []);
  const [selectedYear, setSelectedYear] = useState('last');
  const [activeFilter, setActiveFilter] = useState('all');
  const [selectedDate, setSelectedDate] = useState(null);
  const [calendar, setCalendar] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchCalendar = useCallback(
    async ({ year = 'last', refresh = false } = {}) => {
      if (refresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg('');

      try {
        const res = await integrationsAPI.getSpaceOneCalendar({
          year,
          tz: timeZone
        });
        setCalendar(res?.data?.calendar || null);
      } catch (err) {
        setErrorMsg(err.message || 'Unable to load SpaceOne Coding Arena activity.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [timeZone]
  );

  useEffect(() => {
    let active = true;
    integrationsAPI
      .getSpaceOneCalendar({ year: 'last', tz: timeZone })
      .then((res) => {
        if (!active) return;
        setCalendar(res?.data?.calendar || null);
        setErrorMsg('');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err.message || 'Unable to load SpaceOne Coding Arena activity.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [timeZone]);

  const weeks = useMemo(
    () => (Array.isArray(calendar?.weeks) ? calendar.weeks : []),
    [calendar]
  );

  const maxFilteredCount = useMemo(() => {
    let maxVal = 0;
    for (const w of weeks) {
      for (const d of w?.contributionDays || []) {
        const { count } = filterSubmissionDay(d, activeFilter, 'spaceone');
        if (count > maxVal) maxVal = count;
      }
    }
    return maxVal;
  }, [weeks, activeFilter]);

  const handleSelectYear = (yearValue) => {
    if (yearValue === selectedYear && !errorMsg) return;
    setSelectedYear(yearValue);
    setSelectedDate(null);
    fetchCalendar({ year: yearValue, refresh: false });
  };

  const handleManualRefresh = () => {
    fetchCalendar({ year: selectedYear, refresh: true });
  };

  const summary = calendar?.summary || null;
  const headingCount =
    activeFilter === 'accepted'
      ? summary?.acceptedSubmissions || 0
      : activeFilter === 'failed'
        ? summary?.failedSubmissions || 0
        : summary?.totalSubmissions || 0;
  const headingLabel =
    activeFilter === 'accepted'
      ? 'accepted Arena submissions'
      : activeFilter === 'failed'
        ? 'failed Arena submissions'
        : 'Arena submissions';

  const heading = calendar
    ? formatSubmissionHeading(headingCount, selectedYear, headingLabel)
    : 'SpaceOne Coding Arena Activity';

  return (
    <ActivityCalendar
      variant="spaceone"
      testId="spaceone-activity-calendar"
      heading={heading}
      subSummary={
        summary ? (
          <div className="so-gh-cal-categories" aria-label="SpaceOne Coding Arena period summary">
            <span>{summary.uniqueSolvedCount ?? 0} unique solved</span>
            <span>•</span>
            <span>{summary.uniqueAttemptedCount ?? 0} attempted</span>
            <span>•</span>
            <span>
              Easy {summary.solvedByDifficulty?.EASY ?? 0} / Med {summary.solvedByDifficulty?.MEDIUM ?? 0} / Hard {summary.solvedByDifficulty?.HARD ?? 0}
            </span>
            {summary.topicActivity?.length > 0 && (
              <>
                <span>•</span>
                <span>
                  Top topics: {summary.topicActivity.slice(0, 3).map((t) => `${t.topic} (${t.uniqueSolved})`).join(', ')}
                </span>
              </>
            )}
          </div>
        ) : null
      }
      weeks={weeks}
      availableYears={Array.isArray(calendar?.availableYears) ? calendar.availableYears : []}
      selectedYear={selectedYear}
      onSelectYear={handleSelectYear}
      filters={ARENA_FILTERS}
      activeFilter={activeFilter}
      onSelectFilter={(nextFilter) => setActiveFilter(nextFilter)}
      onRefresh={handleManualRefresh}
      loading={loading}
      refreshing={refreshing}
      errorMsg={errorMsg}
      emptyNote={
        calendar && (summary?.totalSubmissions ?? 0) === 0
          ? 'No SpaceOne Coding Arena submissions recorded for this period.'
          : ''
      }
      footerLeft="Click any day square to inspect Coding Arena submissions"
      footerRight={calendar ? `Source: ${calendar.source || 'SpaceOne Coding Arena'} (${calendar.timeZone || 'UTC'})` : ''}
      getCellLevel={(day) =>
        computeDynamicIntensity(filterSubmissionDay(day, activeFilter, 'spaceone').count, maxFilteredCount)
      }
      getCellCount={(day) => filterSubmissionDay(day, activeFilter, 'spaceone').count}
      getCellTooltip={(day) => formatSubmissionTooltip(day, 'spaceone')}
      selectedDate={selectedDate}
      onSelectDate={setSelectedDate}
      renderSelectedDayDetails={(day) => {
        const { submissions } = filterSubmissionDay(day, activeFilter, 'spaceone');
        if (submissions.length === 0) {
          return (
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
              No matching Coding Arena submissions on this date for the selected filter.
            </p>
          );
        }
        return (
          <div className="so-gh-cal-details-list">
            {submissions.map((sub) => (
              <div key={sub.id} className="so-gh-cal-detail-row">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <strong>{sub.problemTitle}</strong>
                    {sub.difficulty && sub.difficulty !== 'UNKNOWN' && (
                      <span className="rec-chip">{sub.difficulty}</span>
                    )}
                    <span className={`status-badge ${sub.isAccepted ? 'status-success' : 'status-inactive'}`}>
                      {formatVerdictLabel(sub.verdict)}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--color-text-secondary)', marginTop: '0.18rem' }}>
                    {sub.language}
                    {sub.submittedAt ? ` • ${formatSubmissionTime(sub.submittedAt)}` : ''}
                    {sub.topics?.length > 0 ? ` • ${sub.topics.slice(0, 4).join(', ')}` : ''}
                  </div>
                </div>
                {sub.problemUrl && (
                  <Link to={sub.problemUrl} className="btn btn-outline btn-sm">
                    Problem <ExternalLink size={11} />
                  </Link>
                )}
              </div>
            ))}
          </div>
        );
      }}
    />
  );
};

export default SpaceOneActivityCalendar;
