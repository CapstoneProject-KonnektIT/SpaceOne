import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { integrationsAPI } from '../../services/api';
import { isSafeExternalUrl } from '../../utils/codingProfileLinks';
import {
  computeDynamicIntensity,
  filterSubmissionDay,
  formatSubmissionHeading,
  formatSubmissionTime,
  formatSubmissionTooltip,
  formatVerdictLabel
} from '../../utils/githubCalendar';
import ActivityCalendar from './ActivityCalendar';

const CF_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'unsuccessful', label: 'Unsuccessful' }
];

const resolveBrowserTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
};

const CodeforcesSubmissionCalendar = ({ handle }) => {
  const timeZone = useMemo(() => resolveBrowserTimeZone(), []);
  const [selectedYear, setSelectedYear] = useState('last');
  const [activeFilter, setActiveFilter] = useState('all');
  const [selectedDate, setSelectedDate] = useState(null);
  const [calendar, setCalendar] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(handle));
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchCalendar = useCallback(
    async ({ year = 'last', refresh = false } = {}) => {
      if (!handle) return;
      if (refresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg('');

      try {
        const res = await integrationsAPI.getCodeforcesCalendar({
          year,
          tz: timeZone,
          ...(refresh ? { refresh: 'true' } : {})
        });
        setCalendar(res?.data?.calendar || null);
      } catch (err) {
        setErrorMsg(err.message || 'Unable to load Codeforces submission activity.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [handle, timeZone]
  );

  useEffect(() => {
    if (!handle) return undefined;
    let active = true;
    integrationsAPI
      .getCodeforcesCalendar({ year: 'last', tz: timeZone })
      .then((res) => {
        if (!active) return;
        setCalendar(res?.data?.calendar || null);
        setErrorMsg('');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err.message || 'Unable to load Codeforces submission activity.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [handle, timeZone]);

  const weeks = useMemo(
    () => (Array.isArray(calendar?.weeks) ? calendar.weeks : []),
    [calendar]
  );

  const maxFilteredCount = useMemo(() => {
    let maxVal = 0;
    for (const w of weeks) {
      for (const d of w?.contributionDays || []) {
        const { count } = filterSubmissionDay(d, activeFilter, 'codeforces');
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
      : activeFilter === 'unsuccessful'
        ? summary?.unsuccessfulSubmissions || 0
        : summary?.totalSubmissions || 0;
  const headingLabel =
    activeFilter === 'accepted'
      ? 'accepted submissions'
      : activeFilter === 'unsuccessful'
        ? 'unsuccessful submissions'
        : 'submissions';

  const heading = calendar
    ? formatSubmissionHeading(headingCount, selectedYear, headingLabel)
    : 'Codeforces Submission Activity';

  return (
    <ActivityCalendar
      variant="codeforces"
      testId="codeforces-submission-calendar"
      heading={heading}
      subSummary={
        summary ? (
          <div className="so-gh-cal-categories" aria-label="Codeforces submission period summary">
            <span>{summary.totalSubmissions ?? 0} total submissions</span>
            <span>•</span>
            <span>{summary.acceptedSubmissions ?? 0} accepted</span>
            <span>•</span>
            <span>{summary.uniqueSolvedCount ?? 0} unique solved</span>
          </div>
        ) : null
      }
      weeks={weeks}
      availableYears={Array.isArray(calendar?.availableYears) ? calendar.availableYears : []}
      selectedYear={selectedYear}
      onSelectYear={handleSelectYear}
      filters={CF_FILTERS}
      activeFilter={activeFilter}
      onSelectFilter={(nextFilter) => setActiveFilter(nextFilter)}
      onRefresh={handleManualRefresh}
      loading={loading}
      refreshing={refreshing}
      errorMsg={errorMsg}
      emptyNote={
        calendar && (summary?.totalSubmissions ?? 0) === 0
          ? 'No Codeforces submissions recorded for this period.'
          : ''
      }
      historyNotice={
        calendar && calendar.historyComplete === false
          ? `Showing latest ${calendar.sampledSubmissionCount} Codeforces submissions from the public API; earlier submissions beyond this sample window are not included.`
          : ''
      }
      footerLeft="Click any day square to inspect Codeforces submissions"
      footerRight={calendar ? `Source: ${calendar.source || 'Codeforces Public API'} (${calendar.timeZone || 'UTC'})` : ''}
      getCellLevel={(day) =>
        computeDynamicIntensity(filterSubmissionDay(day, activeFilter, 'codeforces').count, maxFilteredCount)
      }
      getCellCount={(day) => filterSubmissionDay(day, activeFilter, 'codeforces').count}
      getCellTooltip={(day) => formatSubmissionTooltip(day, 'codeforces')}
      selectedDate={selectedDate}
      onSelectDate={setSelectedDate}
      renderSelectedDayDetails={(day) => {
        const { submissions } = filterSubmissionDay(day, activeFilter, 'codeforces');
        if (submissions.length === 0) {
          return (
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
              No matching submissions on this date for the selected filter.
            </p>
          );
        }
        return (
          <div className="so-gh-cal-details-list">
            {submissions.map((sub) => (
              <div key={sub.id} className="so-gh-cal-detail-row">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <strong>
                      {sub.problemIndex ? `${sub.problemIndex}. ` : ''}
                      {sub.problemName}
                    </strong>
                    {sub.rating != null && (
                      <span className="rec-chip">Rating {sub.rating}</span>
                    )}
                    <span className={`status-badge ${sub.isAccepted ? 'status-success' : 'status-inactive'}`}>
                      {formatVerdictLabel(sub.verdict)}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--color-text-secondary)', marginTop: '0.18rem' }}>
                    {sub.language}
                    {sub.submittedAt ? ` • ${formatSubmissionTime(sub.submittedAt)}` : ''}
                    {sub.tags?.length > 0 ? ` • ${sub.tags.slice(0, 4).join(', ')}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  {isSafeExternalUrl(sub.problemUrl) && (
                    <a
                      href={sub.problemUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-ghost btn-sm"
                    >
                      Problem <ExternalLink size={11} />
                    </a>
                  )}
                  {isSafeExternalUrl(sub.submissionUrl) && (
                    <a
                      href={sub.submissionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-outline btn-sm"
                    >
                      Submission <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        );
      }}
    />
  );
};

export default CodeforcesSubmissionCalendar;
